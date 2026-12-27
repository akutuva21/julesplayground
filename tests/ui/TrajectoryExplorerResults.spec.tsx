// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { BNGLModel, SimulationResults } from '../../types';
import type { ResultsExportDescriptor } from '../../services/resultsExport';
import { TrajectoryExplorerTab } from '../../components/tabs/TrajectoryExplorerTab';

const random = vi.fn(() => 0.25);
vi.mock('../../src/utils/secureRandom', () => ({ secureRandom: () => random() }));
const runEnsemble = vi.fn();
vi.mock('../../services/BnglWorkerPool', () => ({
  bnglWorkerPool: { runEnsemble: (...args: unknown[]) => runEnsemble(...args) },
  isSharedEnsembleResultsHandle: () => false,
}));
vi.mock('../../components/ResultsExportDialog', () => ({
  ResultsExportControl: ({ descriptor }: { descriptor: ResultsExportDescriptor }) =>
    <output data-testid="settings">{JSON.stringify(descriptor.settings)}</output>,
}));

vi.mock('umap-js', () => ({
  UMAP: class {
    fit(matrix: number[][]) { return matrix.map((_, i) => [i, i]); }
  },
}));
vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: React.PropsWithChildren) => <>{children}</>,
  ScatterChart: ({ children }: React.PropsWithChildren) => <svg>{children}</svg>,
  CartesianGrid: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  Scatter: ({ data, shape }: {
    data: unknown[];
    shape: (props: { payload: unknown }) => React.ReactElement;
  }) => <>{data.map(payload => shape({ payload }))}</>,
}));
vi.mock('../../components/charts/TimeSeriesChart', () => ({
  TimeSeriesChart: ({ data }: { data: SimulationResults['data'] }) => <span>Final A = {data[1].A}</span>,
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
  random.mockClear();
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

it('numbers map points like exported GDAT files while selecting the matching array index', async () => {
  setup(5);
  await run();
  const points = screen.getAllByRole('button', { name: /^Run #/ });
  expect(points[0].getAttribute('aria-label')).toMatch(/^Run #1:/);
  expect(points[4].getAttribute('aria-label')).toMatch(/^Run #5:/);
  fireEvent.keyDown(points[1], { key: 'Enter' });
  expect(screen.getByText(/Trajectory Overview: Run #2/)).toBeTruthy();
  expect(screen.getByText('Final A = 8')).toBeTruthy();
});

it('draws a fresh positive base seed for each blank submission and preserves explicit seeds', async () => {
  setup(3);
  random.mockReturnValueOnce(0).mockReturnValueOnce(0.75);
  await run();
  await run();
  change('Seed', '149');
  await run();
  const seeds = runEnsemble.mock.calls.map(([, options]) => options.seed);
  expect(seeds[0]).toBeGreaterThan(0);
  expect(seeds[1]).toBeGreaterThan(seeds[0]);
  expect(seeds[1] + 2).toBeLessThan(2 ** 31);
  expect(seeds[2]).toBe(149);
  expect(random).toHaveBeenCalledTimes(2);
});

it.each([1, 3])('lets users inspect all %i runs without a UMAP', async count => {
  setup(count);
  await run();
  expect(screen.getByText(/needs at least four completed runs/)).toBeTruthy();
  expect(screen.queryByText(/Click a point in the cluster map/)).toBeNull();
  change('Trajectory run', String(count - 1));
  expect(screen.getByText('Final A = ' + (10 - count))).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Clear selected run' }));
  expect((screen.getByLabelText('Trajectory run') as HTMLSelectElement).value).toBe('');
});

it('reserves a distinct uint32 seed for every run before sending the ensemble', async () => {
  setup(5);
  change('Seed', '4294967292');
  const button = screen.getByRole('button', { name: /Run Ensemble/ });
  fireEvent.click(button);
  expect(runEnsemble).not.toHaveBeenCalled();
  expect(screen.getByRole('alert').textContent).toContain('4294967291');
  change('Ensemble Size', '4');
  await run();
  expect(runEnsemble.mock.calls[0][1].seed).toBe(4294967292);
  change('Seed', '9007199254740992');
  fireEvent.click(button);
  expect(runEnsemble).toHaveBeenCalledTimes(1);
});

it('distinguishes edited simulation settings from live map controls and the exported run', async () => {
  setup(5);
  change('Seed', '149');
  await run();
  const notice = /previous ensemble/i;
  change('Scaling', 'raw');
  change('Seed', '1.49e2');
  expect(screen.queryByText(notice)).toBeNull();
  change('Ensemble Size', '50');
  expect(screen.getByText(notice).textContent).toMatch(/5.*SSA/);
  expect(JSON.parse(screen.getByTestId('settings').textContent!).ensemble.ensembleSize).toBe(5);
  change('Ensemble Size', '5');
  expect(screen.queryByText(notice)).toBeNull();
  change('Seed', '');
  expect(screen.getByText(notice)).toBeTruthy();
  change('Seed', '149');
  change('Simulation Method', 'psa');
  expect(screen.getByText(notice)).toBeTruthy();
  await run();
  expect(screen.queryByText(notice)).toBeNull();
  change('Pop Level', '32');
  expect(screen.getByText(notice)).toBeTruthy();
});
