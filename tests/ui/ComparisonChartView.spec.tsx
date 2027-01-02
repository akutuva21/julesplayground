// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ComparisonPanel } from '../../components/ComparisonPanel';
import type { ResultsExportDescriptor } from '../../services/resultsExport';
import { TimeSeriesChart } from '../../components/charts/TimeSeriesChart';

interface ChartProps {
  children: React.ReactNode;
  onMouseDown: (event: { activeLabel: number }) => void;
  onMouseMove: (event: { activeLabel: number }) => void;
  onMouseUp: () => void;
}

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: React.PropsWithChildren) => children,
  ComposedChart: ({ children, onMouseDown, onMouseMove, onMouseUp }: ChartProps) => (
    <div>
      {[0, 0.0001, 0.0003, 1, 2].map(x => (
        <button key={x} onMouseDown={() => onMouseDown({ activeLabel: x })}
          onMouseMove={() => onMouseMove({ activeLabel: x })} onMouseUp={onMouseUp}>{x}</button>
      ))}
      {children}
    </div>
  ),
  XAxis: ({ domain }: { domain: number[] }) => <output data-testid="x">{domain.join(',')}</output>,
  YAxis: ({ domain }: { domain: number[] }) => <output data-testid="y">{domain.join(',')}</output>,
  Line: () => null,
  Tooltip: () => null,
  ReferenceArea: () => null,
}));

afterEach(cleanup);

function drag(start: number, end: number) {
  fireEvent.mouseDown(screen.getByText(String(start)));
  fireEvent.mouseMove(screen.getByText(String(end)));
  fireEvent.mouseUp(screen.getByText(String(end)));
}

it.each([[0, 1], [1, 0], [0.0001, 0.0003]])('zooms between distinct samples %s and %s', (start, end) => {
  render(<TimeSeriesChart data={[0, 0.0001, 0.0003, 1, 2].map(time => ({ time }))} series={[]} />);
  drag(start, start);
  expect(screen.queryByText('Reset View')).toBeNull();
  drag(start, end);
  expect(screen.getByTestId('x').textContent).toBe([Math.min(start, end), Math.max(start, end)].join(','));
  fireEvent.click(screen.getByText('Reset View'));
  expect(screen.getByTestId('x').textContent).toBe('0,2');
});

it('scales log Y to positive samples of visible series, including after isolation', () => {
  const data = [
    { time: 0, Free: 0.001, Product: 0 },
    { time: 1, Free: 0.01, Product: 10 },
    { time: 2, Free: 1, Product: 100 },
  ];
  const series = [{ name: 'Free', color: 'blue' }, { name: 'Product', color: 'green' }];
  const { rerender } = render(<TimeSeriesChart data={data} series={series} />);
  fireEvent.click(screen.getByLabelText(/Switch Y-axis/));
  expect(screen.getByTestId('y').textContent).toBe('-3,2');
  rerender(<TimeSeriesChart data={data} series={series} visibleSeries={new Set(['Product'])} />);
  expect(screen.getByTestId('y').textContent).toBe('1,2');
});

const trajectory = {
  headers: ['time', 'Free'],
  data: [0, 1, 10, 100].map(time => ({ time, Free: 100 - time })),
};
vi.mock('../../services/bnglService', () => ({
  bnglService: { simulateWithSourceOverrides: async () => trajectory },
}));

let descriptor: ResultsExportDescriptor;
vi.mock('../../components/ResultsExportDialog', () => ({
  ResultsExportControl: (props: { descriptor: ResultsExportDescriptor }) => {
    descriptor = props.descriptor;
    return null;
  },
}));

async function times(scope: 'currentView' | 'fullResult' = 'currentView') {
  const artifact = descriptor[scope]!.artifacts.find(({ id }) =>
    id === (scope === 'currentView' ? 'current-view-table' : 'analysis-table'))!;
  const [file] = await artifact.build('csv');
  return String(file.content).trim().split('\n').slice(1).map(row => Number(row.split(',')[0]));
}

it('exports the What-If X range in original time units without trimming the full table', async () => {
  render(<ComparisonPanel
    model={{
      name: 'Binding', parameters: { kf: 1 }, species: [], moleculeTypes: [], reactions: [], reactionRules: [],
      observables: [{ name: 'Free', type: 'Molecules', pattern: 'A()' }],
    }}
    baseResults={trajectory}
    bnglText="begin model\nend model"
    simulationOptions={{ method: 'ode', t_end: 100, n_steps: 3 }}
  />);
  fireEvent.change(screen.getByLabelText('Parameter to modify'), { target: { value: 'kf' } });
  fireEvent.click(screen.getByText('Compare'));
  await screen.findByText('Base Model');
  drag(0, 1);
  expect(await times()).toEqual([0, 1]);
  fireEvent.click(screen.getByLabelText(/Switch X-axis/));
  expect(await times()).toEqual([1, 10, 100]);
  drag(2, 1);
  expect(await times()).toEqual([10, 100]);
  expect(await times('fullResult')).toEqual([0, 1, 10, 100]);
  fireEvent.click(screen.getByText('Reset View'));
  expect(await times()).toEqual([1, 10, 100]);
  fireEvent.click(screen.getByLabelText(/Switch X-axis/));
  expect(await times()).toEqual([0, 1, 10, 100]);
});
