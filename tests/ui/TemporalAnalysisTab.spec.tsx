// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { TemporalAnalysisTab } from '../../components/tabs/TemporalAnalysisTab';
import type { BNGLModel, SimulationResults } from '../../types';

const analyze = vi.fn();
vi.mock('../../services/bnglService', () => ({
  bnglService: { analyze: (...args: unknown[]) => analyze(...args) },
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderLog(indices: number[], reactionCount = 1) {
  const model: BNGLModel = {
    name: 'Loss', parameters: { k: 1 }, moleculeTypes: [], species: [], observables: [], reactionRules: [],
    reactions: Array.from({ length: reactionCount }, (_, i) => ({
      name: `loss${i}`, reactants: [`S${i}()`], products: [], rate: 'k', rateConstant: 1,
    })),
  };
  const results: SimulationResults = {
    headers: ['time'], data: [],
    firingLog: indices.map((reactionIndex, index) => ({ time: index + 1, reactionIndex, propensity: 2 })),
  };
  render(<TemporalAnalysisTab model={model} results={results} modelSource="loss"
    onSimulate={vi.fn()} onCancelSimulation={vi.fn()} isSimulating={false} />);
}

it.each([
  { indices: [0, 1], expected: ['loss0', 'loss1'] },
  { indices: [0], expected: ['loss0', 'loss1'] },
  { indices: [0, 3], expected: ['loss0', 'loss1', 'R3', 'R4'] },
])('sends the channel count covering declared and fired reactions $indices', async ({ indices, expected }) => {
  vi.stubGlobal('Worker', class {});
  analyze.mockResolvedValueOnce({ result: { numChannels: expected.length, numBins: 20 } });
  renderLog(indices, 2);
  fireEvent.click(screen.getByRole('button', { name: /Analyze Information Flow/ }));
  await waitFor(() => expect(screen.getByText('Active Channels')).toBeTruthy());
  expect(analyze.mock.lastCall?.[1].analysisOptions.channel_names).toEqual(expected);
});

it('counts and draws every firing in a sparse window of a dense channel', () => {
  renderLog(Array(4000).fill(0));
  const svg = screen.getByRole('img', { name: /piano roll/i });
  const ticks = () => svg.querySelectorAll('line[stroke-width="1.25"]').length;
  expect(ticks()).toBeLessThanOrEqual(3000);
  fireEvent.change(screen.getByLabelText(/window end time/), { target: { value: '8' } });
  expect(ticks()).toBe(8);
  expect(svg.querySelector('rect + text')?.textContent).toBe('8');
  fireEvent.change(screen.getByLabelText(/window start time/), { target: { value: '4' } });
  expect(ticks()).toBe(5);
  expect(svg.querySelector('rect + text')?.textContent).toBe('5');
  fireEvent.click(screen.getByRole('button', { name: /Reset zoom/ }));
  expect(svg.querySelector('rect + text')?.textContent).toBe((4000).toLocaleString());
});
