// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { BNGLModel, SimulationResults } from '../../types';
import type { ResultsExportDescriptor } from '../../services/resultsExport';
import { TrajectoryExplorerTab } from '../../components/tabs/TrajectoryExplorerTab';

const runEnsemble = vi.fn();
vi.mock('../../services/BnglWorkerPool', () => ({
  bnglWorkerPool: { runEnsemble: (...args: unknown[]) => runEnsemble(...args) },
  isSharedEnsembleResultsHandle: () => false,
}));
vi.mock('../../components/ResultsExportDialog', () => ({
  ResultsExportControl: ({ descriptor }: { descriptor: ResultsExportDescriptor }) =>
    <output data-testid="settings">{JSON.stringify(descriptor.settings)}</output>,
}));

const model: BNGLModel = {
  name: 'Decay', parameters: { k: 0.1 }, moleculeTypes: [], species: [],
  observables: [{ name: 'A', type: 'Molecules', pattern: 'A()' }],
  reactions: [], reactionRules: [],
};

function setup(count: number) {
  const results: SimulationResults[] = Array.from({ length: count }, (_, i) => ({
    headers: ['time', 'A'], data: [{ time: 0, A: 10 }, { time: 1, A: 9 - i }],
  }));
  runEnsemble.mockResolvedValue(results);
  render(<TrajectoryExplorerTab model={model} simulationMethod="ssa" />);
  change('Ensemble Size', String(count));
}

function change(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

async function run() {
  fireEvent.click(screen.getByRole('button', { name: /Run Ensemble/ }));
  await screen.findByText('UMAP inputs');
}

afterEach(() => {
  cleanup();
  runEnsemble.mockReset();
});

it.each([
  ['psa', 'Pop Level', '1e2', 'poplevel', 100],
  ['nf', 'UTL', '1e3', 'utl', 1000],
] as const)('keeps the submitted %s threshold in the completed export', async (method, label, value, key, expected) => {
  setup(2);
  change('Simulation Method', method);
  change(label, value);
  await run();
  expect(runEnsemble.mock.calls[0][1][key]).toBe(expected);
  change(label, '42');
  const settings = JSON.parse(screen.getByTestId('settings').textContent!);
  expect(settings.ensemble[key]).toBe(expected);
});
