// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { BNGLModel } from '../../types';
import type { ResultsExportDescriptor } from '../../services/resultsExport';
import { ProfileLikelihoodTab } from '../../components/tabs/ProfileLikelihoodTab';
import { ABCSMCTab } from '../../components/tabs/ABCSMCTab';

const { analyze, profile, simulate } = vi.hoisted(() => ({
  analyze: vi.fn(), profile: vi.fn(), simulate: vi.fn(),
}));
vi.mock('../../services/bnglService', () => ({
  bnglService: { analyze, simulate, getParameterOverridesForSource: () => ({}) },
}));
vi.mock('../../services/analysis/ProfileLikelihood', () => ({ profileLikelihood: profile }));
vi.mock('../../hooks/useTheme', () => ({ useTheme: () => ['light', vi.fn()] }));
vi.mock('recharts', () => ({ ResponsiveContainer: () => null, LineChart: 'div', Line: 'div',
  ReferenceLine: 'div', XAxis: 'div', YAxis: 'div', CartesianGrid: 'div', Tooltip: 'div',
  BarChart: 'div', Bar: 'div' }));

let descriptor: ResultsExportDescriptor;
vi.mock('../../components/ResultsExportDialog', () => ({
  ResultsExportControl: (props: { descriptor: ResultsExportDescriptor }) => {
    descriptor = props.descriptor;
    return <button>Export</button>;
  },
}));

const model: BNGLModel = {
  name: 'Binding', parameters: { ka: 1 }, moleculeTypes: [], species: [],
  observables: [{ type: 'Molecules', name: 'A', pattern: 'A()' }],
  reactions: [], reactionRules: [],
};
const csv = 'time,Typo,A\n0,999,100\n1,888,75';
const edit = (value: string) => fireEvent.change(screen.getByRole('textbox'), { target: { value } });
const click = (name: RegExp) => fireEvent.click(screen.getAllByRole('button', { name })[0]);

beforeEach(() => {
  vi.stubGlobal('Worker', class {});
  profile.mockResolvedValue({
    baselineSSR: 1, threshold: 4.84,
    profiles: { ka: { grid: [1], ssr: [1], ci: { lower: 0.5, upper: 2 }, ciStatus: 'bounded' } },
  });
  analyze.mockResolvedValue({ result: { bestParams: [1], bestCost: 1, converged: true } });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

async function checkMeasurements() {
  await screen.findByText('Export');
  expect(analyze.mock.calls[0][1].analysisOptions).toMatchObject({
    observable_names: ['A'], observed_values: [[100], [75]],
  });
  const artifact = descriptor.fullResult?.artifacts.find(item => item.id.endsWith('-input-data'));
  const files = await artifact?.build('csv');
  expect(files?.[0].content).toMatch(/^time,A\r?\n/);
  expect(files?.[0].content).not.toContain('999');
}

it('uses the baseline fit columns for profiling and export and identifies excluded names', async () => {
  render(<ProfileLikelihoodTab model={model} bnglText="binding" />);
  edit(csv);
  expect(screen.getByText(/excluded.*Typo/i)).toBeTruthy();
  click(/Start Analysis/);
  await checkMeasurements();
  expect(profile.mock.calls[0][0].experimentalData).toEqual([
    { time: 0, values: { A: 100 } }, { time: 1, values: { A: 75 } },
  ]);
});

it('names ignored ABC columns and exports only the measurements submitted to BNG3', async () => {
  analyze.mockResolvedValue({ result: { numParticles: 10, totalEvaluations: 20, posteriorMean: [1] } });
  render(<ABCSMCTab model={model} bnglText="binding" />);
  edit(csv);
  click(/Start Inference/);
  await checkMeasurements();
  expect(screen.getByText(/excluded.*Typo/i)).toBeTruthy();
});

for (const Tab of [ABCSMCTab, ProfileLikelihoodTab]) {
  it(`${Tab.name} locks all measurement edits during an analysis`, () => {
    analyze.mockReturnValue(new Promise(() => {}));
    render(<Tab model={model} bnglText="binding" />);
    click(Tab === ABCSMCTab ? /Start Inference/ : /Start Analysis/);
    expect(analyze).toHaveBeenCalledOnce();
    for (const name of ['Clear', 'Auto-Generate']) {
      expect(screen.getByRole<HTMLButtonElement>('button', { name }).disabled).toBe(true);
    }
    click(/Cancel/);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Clear' }).disabled).toBe(false);
  });

  it(`${Tab.name} prevents cancelled or replaced generation from overwriting measurements`, async () => {
    let finish!: () => void;
    const pending = new Promise(resolve => {
      finish = () => resolve({ data: [{ time: 0, A: 5 }, { time: 1, A: 4 }] });
    });
    simulate.mockReturnValue(pending);
    const { rerender } = render(<Tab model={model} bnglText="binding" />);
    click(/Auto-Generate/);
    expect(screen.getByRole<HTMLTextAreaElement>('textbox').disabled).toBe(true);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Clear' }).disabled).toBe(true);
    click(/Cancel/);
    expect(simulate.mock.calls[0][2].signal.aborted).toBe(true);
    click(/Auto-Generate/);
    rerender(<Tab model={{ ...model, name: 'Next' }} bnglText="next" />);
    expect(simulate.mock.calls[1][2].signal.aborted).toBe(true);
    edit(csv);
    await act(async () => finish());
    expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toBe(csv);
  });
}

it('accepts a completed generation and retains the draft on simulation failure', async () => {
  simulate.mockResolvedValueOnce({ data: [{ time: 0, A: 0 }, { time: 1, A: 0 }] })
    .mockRejectedValueOnce(new Error('Solver unavailable'));
  render(<ABCSMCTab model={model} bnglText="binding" />);
  await act(async () => { click(/Auto-Generate/); });
  const input = screen.getByRole<HTMLTextAreaElement>('textbox');
  expect(input.value).toBe('time, A\n0, 0\n1, 0\n');
  click(/Auto-Generate/);
  expect(await screen.findByText(/Failed to generate synthetic data: Solver unavailable/)).toBeTruthy();
  expect(input.value).toBe('time, A\n0, 0\n1, 0\n');
});

it('keeps the ABC export tied to the previous run across edits to data, priors and counts', async () => {
  analyze.mockResolvedValue({ result: { numParticles: 10, totalEvaluations: 20, posteriorMean: [1] } });
  render(<ABCSMCTab model={model} bnglText="binding" />);
  edit(csv);
  click(/Start Inference/);
  await checkMeasurements();
  const notice = () => screen.queryByText(/previous run/i);
  expect(notice()).toBeNull();
  edit(csv.replace('75', '76'));
  expect(notice()?.textContent).toMatch(/export/i);
  await checkMeasurements();
  edit(csv);
  expect(notice()).toBeNull();
  const prior = screen.getByRole('checkbox', { name: 'ka' });
  fireEvent.click(prior);
  expect(notice()).toBeTruthy();
  fireEvent.click(prior);
  expect(notice()).toBeNull();
  fireEvent.change(document.getElementById('abc-smc-particles')!, { target: { value: '300' } });
  expect(notice()).toBeTruthy();
  expect(descriptor.settings?.analysis).toMatchObject({ particles: 200 });
  click(/Start Inference/);
  await checkMeasurements();
  expect(notice()).toBeNull();
  expect(descriptor.settings?.analysis).toMatchObject({ particles: 300 });
});

it('distinguishes previous profiles after grid, parameter and nuisance changes', async () => {
  render(<ProfileLikelihoodTab model={model} bnglText="binding" />);
  edit(csv);
  click(/Start Analysis/);
  await checkMeasurements();
  const notice = () => screen.queryByText(/previous run/i);
  expect(notice()).toBeNull();
  for (const name of [/Re-optimize/, /ka/]) {
    const box = screen.getByRole('checkbox', { name });
    fireEvent.click(box);
    expect(notice()?.textContent).toMatch(/export/i);
    fireEvent.click(box);
    expect(notice()).toBeNull();
  }
  fireEvent.change(document.getElementById('pl-grid-resolution')!, { target: { value: '' } });
  expect(notice()).toBeTruthy();
  expect(descriptor.settings?.analysis).toMatchObject({ gridPoints: 15 });
});
