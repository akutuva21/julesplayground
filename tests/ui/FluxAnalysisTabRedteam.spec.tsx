// @vitest-environment jsdom

import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FluxAnalysisTab } from '../../components/tabs/FluxAnalysisTab';
import type { BNGLModel, BNGLReaction, SimulationResults } from '../../types';

const { analyze } = vi.hoisted(() => ({ analyze: vi.fn() }));
vi.mock('../../services/bnglService', () => ({ bnglService: { analyze } }));
vi.mock('recharts', async (importOriginal) => ({
  ...await importOriginal<typeof import('recharts')>(),
  ResponsiveContainer: () => null,
}));

const model: BNGLModel = {
  name: 'MultiSiteFlux',
  parameters: { kp: 0.2 },
  moleculeTypes: [],
  observables: [],
  species: [{ name: 'A(x~u,y~u)', initialConcentration: 100 }],
  reactions: [],
  reactionRules: [],
};

const multiRuleReactions: BNGLReaction[] = [
  { name: 'PhosX', reactants: ['A(x~u,y~u)'], products: ['A(x~p,y~u)'], rate: 'kp', rateConstant: 0.2 },
  { name: 'PhosX', reactants: ['A(x~u,y~p)'], products: ['A(x~p,y~p)'], rate: 'kp', rateConstant: 0.2 },
  { name: 'PhosY', reactants: ['A(x~u,y~u)'], products: ['A(x~u,y~p)'], rate: 'kp', rateConstant: 0.2 },
];

beforeEach(() => {
  vi.stubGlobal('Worker', class {});
  analyze.mockReset();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('includes generated product species from expanded reactions in Focus Species selector', async () => {
  const results: SimulationResults = {
    headers: ['time'],
    data: [{ time: 0 }, { time: 5 }],
    expandedReactions: multiRuleReactions,
  };
  analyze.mockImplementation(async (kind: string) => ({
    result: kind === 'flux' ? { integratedReactionFlux: [40, 20, 35] } : {},
  }));

  render(<FluxAnalysisTab model={model} results={results} modelSource="source" />);
  await screen.findByText('Flux Details');

  const focusSelect = screen.getByLabelText(/Focus Species/) as HTMLSelectElement;
  const options = Array.from(focusSelect.options).map((o) => o.value);
  expect(options).toContain('A(x~u,y~u)');
  expect(options).toContain('A(x~p,y~u)');
  expect(options).toContain('A(x~u,y~p)');
  expect(options).toContain('A(x~p,y~p)');
});

it('does not emit duplicate React key warnings when multiple concrete reactions share a rule name', async () => {
  const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  const results: SimulationResults = {
    headers: ['time'],
    data: [{ time: 0 }, { time: 5 }],
    expandedReactions: multiRuleReactions,
  };
  analyze.mockImplementation(async (kind: string) => ({
    result: kind === 'flux' ? { integratedReactionFlux: [40, 20, 35] } : {},
  }));

  render(<FluxAnalysisTab model={model} results={results} modelSource="source" />);
  await screen.findByText('Flux Details');

  const duplicateKeyCalls = errorSpy.mock.calls.filter((args) =>
    args.some((arg) => typeof arg === 'string' && arg.includes('same key')),
  );
  expect(duplicateKeyCalls).toHaveLength(0);
});

it('still renders flux results when optional CRNT analysis fails and aborts in-flight calls on change', async () => {
  const signals: Array<AbortSignal | undefined> = [];
  const results: SimulationResults = {
    headers: ['time'],
    data: [{ time: 0 }, { time: 1 }, { time: 5 }],
    expandedReactions: multiRuleReactions,
  };
  analyze.mockImplementation(async (kind: string, _opts: unknown, reqOpts?: { signal?: AbortSignal }) => {
    signals.push(reqOpts?.signal);
    if (kind === 'crnt') {
      throw new Error('CRNT unsupported for functional rate');
    }
    return { result: { integratedReactionFlux: [40, 20, 35] } };
  });

  render(<FluxAnalysisTab model={model} results={results} modelSource="source" />);
  await screen.findByText('Flux Details');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(signals.every((sig) => sig instanceof AbortSignal)).toBe(true);

  const firstSignals = [...signals];
  fireEvent.change(screen.getByLabelText('Time Point'), { target: { value: '1' } });
  await screen.findByText('Flux Details');
  expect(firstSignals.every((sig) => sig?.aborted)).toBe(true);
});
