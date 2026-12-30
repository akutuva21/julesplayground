// @vitest-environment jsdom
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { BNGLModel } from '../../types';

const tracker = vi.hoisted(() => ({
  exportTextMock: vi.fn(),
  buildRuleOverlaysMock: vi.fn(() => []),
  computeInfluenceGraphMock: vi.fn(() => ({
    nodes: [{ ruleIndex: 0, ruleName: 'LocalRule', ruleExpression: 'A -> B' }],
    edges: [],
  })),
  viewerMountCount: 0,
  viewerGraphs: [] as Array<{ nodes: number; edges: number }>,
}));

vi.mock('../../services/bnglService', () => ({
  bnglService: {
    exportText: (...args: unknown[]) => tracker.exportTextMock(...args),
  },
}));

vi.mock('../../services/visualization/buildRuleOverlays', () => ({
  buildRuleOverlays: (...args: unknown[]) => tracker.buildRuleOverlaysMock(...args),
}));

vi.mock('../../services/visualization/computeInfluence', () => ({
  computeInfluenceGraph: (...args: unknown[]) => tracker.computeInfluenceGraphMock(...args),
}));

vi.mock('../../components/InfluenceGraphViewer', () => ({
  InfluenceGraphViewer: ({ graphData }: { graphData: { nodes: unknown[]; edges: unknown[] } }) => {
    React.useEffect(() => {
      tracker.viewerMountCount += 1;
    }, []);
    tracker.viewerGraphs.push({ nodes: graphData.nodes.length, edges: graphData.edges.length });
    return (
      <div data-testid="mock-influence-viewer">
        {graphData.nodes.length} rules, {graphData.edges.length} edges
      </div>
    );
  },
}));

import { InfluenceGraphTab } from '../../components/tabs/InfluenceGraphTab';

const SAMPLE_MODEL: BNGLModel = {
  name: 'test_rinf',
  parameters: { k1: 1, k2: 1 },
  moleculeTypes: [{ name: 'A', components: ['b'] }, { name: 'B', components: ['a'] }],
  species: [{ name: 'A(b)', initialConcentration: 10 }],
  observables: [{ name: 'A_obs', type: 'Molecules', pattern: 'A()' }],
  reactionRules: [
    { name: 'R1', reactants: ['A(b)', 'B(a)'], products: ['A(b!1).B(a!1)'], rate: 'k1', isBidirectional: false },
    { name: 'R2', reactants: ['A(b!1).B(a!1)'], products: ['A(b)', 'B(a)'], rate: 'k2', isBidirectional: false },
  ],
};

describe('InfluenceGraphTab BNG3-first single-mount optimization', () => {
  const originalWorker = globalThis.Worker;

  beforeEach(() => {
    tracker.exportTextMock.mockReset();
    tracker.buildRuleOverlaysMock.mockClear();
    tracker.computeInfluenceGraphMock.mockClear();
    tracker.viewerMountCount = 0;
    tracker.viewerGraphs = [];
    (globalThis as unknown as { Worker: unknown }).Worker = function MockWorker() {};
  });

  afterEach(() => {
    (globalThis as unknown as { Worker: unknown }).Worker = originalWorker;
  });

  it('waits for BNG3 rinf without loading local builders or double-mounting the viewer', async () => {
    let resolveBng3!: (value: { text: string }) => void;
    tracker.exportTextMock.mockReturnValue(
      new Promise<{ text: string }>((resolve) => {
        resolveBng3 = resolve;
      }),
    );

    render(<InfluenceGraphTab model={SAMPLE_MODEL} bnglCode="begin model\nend model" />);

    expect(screen.getByText('Computing Influence Graph...')).toBeTruthy();
    expect(tracker.viewerMountCount).toBe(0);
    expect(tracker.buildRuleOverlaysMock).not.toHaveBeenCalled();
    expect(tracker.computeInfluenceGraphMock).not.toHaveBeenCalled();

    resolveBng3({
      text: JSON.stringify({
        nodes: [
          { id: 0, label: 'R1' },
          { id: 1, label: 'R2' },
        ],
        edges: [{ sourceRule: 0, targetRule: 1, mediatingSpecies: 'A(b!1).B(a!1)' }],
      }),
    });

    await waitFor(() => {
      expect(screen.getByTestId('mock-influence-viewer').textContent).toContain('2 rules, 1 edges');
    });

    expect(tracker.viewerMountCount).toBe(1);
    expect(tracker.buildRuleOverlaysMock).not.toHaveBeenCalled();
    expect(tracker.computeInfluenceGraphMock).not.toHaveBeenCalled();
  });

  it('falls back cleanly to lazy local influence computation when BNG3 rinf fails', async () => {
    tracker.exportTextMock.mockRejectedValue(new Error('rinf unavailable'));

    render(<InfluenceGraphTab model={SAMPLE_MODEL} bnglCode="begin model\nend model" />);

    await waitFor(() => {
      expect(screen.getByTestId('mock-influence-viewer').textContent).toContain('1 rules, 0 edges');
    });

    expect(tracker.viewerMountCount).toBe(1);
    expect(tracker.buildRuleOverlaysMock).toHaveBeenCalledTimes(1);
    expect(tracker.computeInfluenceGraphMock).toHaveBeenCalledTimes(1);
  });
});
