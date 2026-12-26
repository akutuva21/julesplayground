// @vitest-environment jsdom

import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { NetworkAnalysisTab } from '../../components/tabs/NetworkAnalysisTab';
import type { BNGLModel, IgraphAnalysisResult } from '../../types';

const { analyseNetwork, exportText, generateNetwork } = vi.hoisted(() => ({
  analyseNetwork: vi.fn(),
  exportText: vi.fn(),
  generateNetwork: vi.fn(),
}));

vi.mock('../../services/bnglService', () => ({
  bnglService: { analyseNetwork, exportText, generateNetwork },
}));

vi.mock('cytoscape', () => ({
  default: vi.fn(() => ({
    ready: vi.fn(),
    destroy: vi.fn(),
    destroyed: () => false,
    resize: vi.fn(),
    fit: vi.fn(),
    layout: vi.fn(() => ({ on: vi.fn(), run: vi.fn() })),
  })),
}));

vi.mock('recharts', async (importOriginal) => ({
  ...await importOriginal<typeof import('recharts')>(),
  ResponsiveContainer: () => null,
}));

function makeResult(graphType: 'molecular' | 'regulatory' | 'reaction', labels: string[]): IgraphAnalysisResult {
  return {
    graphType,
    nodeCount: labels.length,
    edgeCount: 1,
    nodeLabels: labels,
    degree: labels.map(() => 1),
    inDegree: labels.map(() => 1),
    outDegree: labels.map(() => 1),
    betweenness: labels.map(() => 0),
    closeness: labels.map(() => 0.5),
    pagerank: labels.map(() => 1 / labels.length),
    localClustering: labels.map(() => 0),
    globalClustering: 0,
    communityIds: labels.map(() => 0),
    communityCount: 1,
    modularity: 0,
    diameter: 1,
    avgPathLength: 1,
    density: 0.5,
    connectedComponents: 1,
  };
}

const modelA: BNGLModel = {
  name: 'ModelA',
  parameters: { k: 1 },
  moleculeTypes: [{ name: 'Alpha', components: [] }, { name: 'Beta', components: [] }],
  species: [{ name: 'Alpha()', initialConcentration: 10 }],
  observables: [],
  reactions: [],
  reactionRules: [{ name: 'R1', reactants: ['Alpha()'], products: ['Beta()'], rate: 'k', isBidirectional: false }],
};

const modelB: BNGLModel = {
  name: 'ModelB',
  parameters: { k: 1 },
  moleculeTypes: [{ name: 'Gamma', components: [] }, { name: 'Delta', components: [] }],
  species: [{ name: 'Gamma()', initialConcentration: 10 }],
  observables: [],
  reactions: [],
  reactionRules: [{ name: 'R2', reactants: ['Gamma()'], products: ['Delta()'], rate: 'k', isBidirectional: false }],
};

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    disconnect() {}
  });
  analyseNetwork.mockReset();
  exportText.mockReset();
  generateNetwork.mockReset();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('aborts stale analysis requests and ignores late results after switching graph type or model', async () => {
  const resolvers: Array<{
    resolve: (v: IgraphAnalysisResult) => void;
    signal?: AbortSignal;
  }> = [];

  analyseNetwork.mockImplementation((_payload: unknown, reqOpts?: { signal?: AbortSignal }) => {
    return new Promise<IgraphAnalysisResult>((resolve) => {
      resolvers.push({ resolve, signal: reqOpts?.signal });
    });
  });

  const { rerender } = render(<NetworkAnalysisTab model={modelA} bnglText="modelA" />);
  expect(resolvers).toHaveLength(1);
  const firstRequest = resolvers[0];
  expect(firstRequest.signal).toBeInstanceOf(AbortSignal);

  // Switch graph type from molecular -> regulatory while first request is still pending
  fireEvent.click(screen.getByRole('button', { name: /Regulatory/i }));
  expect(resolvers).toHaveLength(2);
  expect(firstRequest.signal?.aborted).toBe(true);

  const secondRequest = resolvers[1];
  // Switch to modelB before either completes
  rerender(<NetworkAnalysisTab model={modelB} bnglText="modelB" />);
  expect(resolvers).toHaveLength(3);
  expect(secondRequest.signal?.aborted).toBe(true);

  const thirdRequest = resolvers[2];
  // ModelB resolves first with Gamma / Delta
  await act(async () => {
    thirdRequest.resolve(makeResult('regulatory', ['Gamma', 'Delta']));
  });
  expect(await screen.findByText('Gamma')).toBeTruthy();

  // Stale first request from ModelA resolves late — must NOT overwrite ModelB's table!
  await act(async () => {
    firstRequest.resolve(makeResult('molecular', ['Alpha', 'Beta']));
  });

  expect(screen.queryByText('Alpha')).toBeNull();
  expect(screen.getByText('Gamma')).toBeTruthy();
});
