// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ResultsChart } from '../../components/ResultsChart';
import { loadExpressionMath } from '../../services/bngl/expressionEvaluatorCache';
import { SteadyStateTab } from '../../components/tabs/SteadyStateTab';
import type { ResultsExportDescriptor } from '../../services/resultsExport';

let getExport: () => Promise<ResultsExportDescriptor>;
vi.mock('../../components/ResultsExportDialog', () => ({
  ResultsExportControl: ({ descriptor, getDescriptor }: {
    descriptor?: ResultsExportDescriptor;
    getDescriptor?: () => Promise<ResultsExportDescriptor>;
  }) => {
    getExport = async () => descriptor ?? getDescriptor!();
    return null;
  },
}));

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const results = {
  headers: ['time', 'Free', 'Bound'],
  data: [
    { time: 0, Free: 10, Bound: 0 },
    { time: 0.5, Free: 5, Bound: 5 },
    { time: 1, Free: 2, Bound: 8 },
  ],
};

async function currentData(format: string) {
  const descriptor = await getExport();
  const artifact = descriptor.currentView!.artifacts.find(({ kind }) => kind === 'data')!;
  const [file] = await artifact.build(format);
  return file.content;
}

it('exports the endpoint as one timed GDAT row while keeping ranked CSV rows', async () => {
  render(<SteadyStateTab
    model={{ name: 'binding', parameters: {}, moleculeTypes: [], species: [], observables: [], reactions: [], reactionRules: [] }}
    results={results}
    onSimulate={vi.fn()}
    onCancelSimulation={vi.fn()}
    isSimulating={false}
  />);
  expect(await currentData('gdat')).toBe('# time\tBound\tFree\n1\t8\t2\n');
  expect(String(await currentData('csv')).trim()).toBe('observable,value\nBound,8\nFree,2');
});

const rate = { id: 'rate', name: 'Rate', expression: 'Free / time', type: 'math' as const, color: 'blue' };

async function renderChart() {
  await loadExpressionMath();
  render(<ResultsChart
    model={null}
    results={results}
    expressions={[rate]}
    visibleSpecies={new Set(['Free', 'Bound', 'Rate'])}
    onVisibleSpeciesChange={vi.fn()}
  />);
}

it('keeps undefined formula samples distinct from real zeros in both export formats', async () => {
  await renderChart();
  expect(await currentData('gdat')).toBe('# time\tFree\tBound\tRate\n0\t10\t0\tNaN\n0.5\t5\t5\t10\n1\t2\t8\t2\n');
  expect(String(await currentData('csv')).split('\n')[1]).toMatch(/,10,0,$/);
  expect(screen.getByText(/undefined values.*Rate/i)).toBeTruthy();
});

it('exports only positive times on log X, with original units and the complete linear view on return', async () => {
  await renderChart();
  const toggle = screen.getByTitle(/X-axis scale/);
  const linear = await currentData('gdat');
  fireEvent.click(toggle);
  expect(await currentData('gdat')).toBe('# time\tFree\tBound\tRate\n0.5\t5\t5\t10\n1\t2\t8\t2\n');
  fireEvent.click(toggle);
  expect(await currentData('gdat')).toBe(linear);
});
