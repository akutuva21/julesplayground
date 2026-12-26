// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ParameterEstimationTab } from '../../components/tabs/ParameterEstimationTab';
import type { ResultsExportDescriptor } from '../../services/resultsExport';
import type { BNGLModel } from '../../types';

const analyze = vi.fn();
let exported: ResultsExportDescriptor;
vi.mock('../../services/bnglService', () => ({
  bnglService: {
    analyze: (...args: unknown[]) => analyze(...args),
    getParameterOverridesForSource: () => ({}),
    runActions: async () => ({ data: [{ time: 0, A: 10 }, { time: 1, A: 6 }] }),
  },
}));
vi.mock('../../components/charts/TimeSeriesChart', () => ({ TimeSeriesChart: () => null }));
vi.mock('../../components/ResultsExportDialog', () => ({
  ResultsExportControl: ({ descriptor }: { descriptor: ResultsExportDescriptor }) => {
    exported = descriptor;
    return <span>Export ready</span>;
  },
}));

const model: BNGLModel = {
  name: 'Decay', parameters: { k: 1 }, moleculeTypes: [], species: [],
  observables: [{ name: 'A', type: 'Molecules', pattern: 'A()' }],
  reactions: [], reactionRules: [],
};

beforeEach(() => {
  vi.stubGlobal('Worker', class {});
  analyze.mockReset().mockResolvedValue({
    result: { bestParams: [0.5], bestCost: 0, converged: true, evaluations: 20 },
  });
  render(<ParameterEstimationTab model={model} bnglText="decay" />);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const run = () => fireEvent.click(screen.getByRole('button', { name: 'Run Estimation' }));

it('identifies unmatched columns and exports only measurements sent to the optimizer', async () => {
  fireEvent.change(screen.getByLabelText('Experimental data CSV'), {
    target: { value: 'time,A,Typo\n0,10,99\n1,6,88' },
  });
  expect(screen.getByRole('alert').textContent).toContain('Typo');
  run();
  await screen.findByText('Export ready');
  expect(analyze.mock.calls[0][1].analysisOptions.observed_values).toEqual([[10], [6]]);
  const artifact = exported.fullResult?.artifacts.find(item => item.id === 'experimental-data');
  const files = await artifact?.build('csv');
  expect(String(files?.[0].content).split('\n')[0]).toBe('time,A');
  expect(files?.[0].content).not.toContain('99');
});
