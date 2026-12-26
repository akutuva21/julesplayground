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

it('shows the PEtab bounds actually sent to the optimizer and preserves CSV drafts', async () => {
  const max = () => document.getElementById('pe-max-k') as HTMLInputElement | null;
  fireEvent.change(max()!, { target: { value: '7' } });
  const petab = screen.getByLabelText('Set import mode to PEtab');
  fireEvent.click(petab);
  fireEvent.change(screen.getByLabelText('PEtab combined input'), {
    target: { value: '[parameters]\nparameterId\tlowerBound\tupperBound\tnominalValue\testimate\tparameterScale\nk\t0.4\t0.8\t0.6\t1\tlin\n\n[measurements]\nobservableId\ttime\tmeasurement\nA\t0\t10\nA\t1\t6' },
  });
  expect(max()).toBeNull();
  expect(screen.getByText('k: 0.6 (0.4 – 0.8)')).toBeTruthy();
  analyze.mockRejectedValueOnce(new Error('Retry fit'));
  run();
  await screen.findByText(/Retry fit/);
  expect(analyze.mock.calls[0][1].analysisOptions).toMatchObject({
    parameter_names: ['k'], lower_bounds: [0.4], upper_bounds: [0.8], initial_guess: [0.6],
  });
  fireEvent.click(screen.getByLabelText('Set import mode to CSV / GDAT'));
  expect(max()?.value).toBe('7');
});

it('locks measurement edits during a fit and unlocks them after cancellation', async () => {
  analyze.mockImplementationOnce((_kind, _args, { signal }: { signal: AbortSignal }) =>
    new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new DOMException('Stopped', 'AbortError')));
    }));
  const input = screen.getByLabelText<HTMLTextAreaElement>('Experimental data CSV');
  fireEvent.change(input, { target: { value: 'time,A\n0,10\n1,6' } });
  run();
  expect(input.matches(':disabled')).toBe(true);
  for (const name of ['Clear', 'Auto-Generate', 'Set import mode to PEtab']) {
    expect(screen.getByRole('button', { name }).matches(':disabled')).toBe(true);
  }
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  await screen.findByText(/Estimation cancelled/);
  expect(input.matches(':disabled')).toBe(false);
  expect(input.value).toBe('time,A\n0,10\n1,6');
});

it('keeps budget overruns and changed settings tied to the completed fit', async () => {
  analyze.mockResolvedValueOnce({
    result: { bestParams: [0.5], bestCost: 0, converged: false, evaluations: 51 },
  });
  fireEvent.change(screen.getByLabelText('Experimental data CSV'), {
    target: { value: 'time,A\n0,10\n1,6' },
  });
  const budget = screen.getByLabelText('Evaluation budget');
  fireEvent.change(budget, { target: { value: '50' } });
  run();
  await screen.findByText('Export ready');
  expect(screen.getByText(/exceeded the requested budget of 50/)).toBeTruthy();
  expect(screen.queryByText(/previous fit/)).toBeNull();
  for (const [input, changed, original] of [
    [budget, '500', '50'],
    [screen.getByLabelText('Algorithm'), 'de', 'nelder-mead'],
    [screen.getByLabelText('Max'), '3', '10'],
  ] as const) {
    fireEvent.change(input, { target: { value: changed } });
    expect(screen.getByText(/previous fit/)).toBeTruthy();
    expect(screen.getByText(/exceeded the requested budget of 50/)).toBeTruthy();
    expect(exported.settings?.analysis).toMatchObject({ requestedEvaluations: 50 });
    fireEvent.change(input, { target: { value: original } });
    expect(screen.queryByText(/previous fit/)).toBeNull();
  }
});
