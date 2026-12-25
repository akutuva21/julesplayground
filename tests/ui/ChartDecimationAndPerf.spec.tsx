// @vitest-environment jsdom
import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_MAX_CHART_POINTS,
  decimateChartData,
  sliceDataByXDomain,
} from '../../src/utils/chartDecimation';
import { compileChartMathExpression } from '../../src/utils/chartMathCompiler';
import { evaluateExpression } from '../../components/ExpressionInputPanel';

const composedChartPropsSpy = vi.fn();
const linePropsSpy = vi.fn();

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  ComposedChart: ({ data, children }: { data: unknown[]; children?: React.ReactNode }) => {
    composedChartPropsSpy(data);
    return <svg data-testid="mock-composed-chart" data-points={data.length}>{children}</svg>;
  },
  Line: (props: { name: string; isAnimationActive?: boolean }) => {
    linePropsSpy(props);
    return null;
  },
  Scatter: () => null,
  XAxis: () => null,
  YAxis: () => null,
  CartesianGrid: () => null,
  Tooltip: () => null,
  ReferenceArea: () => null,
}));

import { TimeSeriesChart } from '../../components/charts/TimeSeriesChart';

afterEach(() => {
  cleanup();
  composedChartPropsSpy.mockClear();
  linePropsSpy.mockClear();
});

describe('chartDecimation and compiled chart expressions', () => {
  it('returns the original array reference untouched when rows <= maxPoints', () => {
    const data = Array.from({ length: 500 }, (_, i) => ({ time: i, A: i * 2 }));
    const result = decimateChartData(data, 'time', ['A'], DEFAULT_MAX_CHART_POINTS);
    expect(result).toBe(data);
  });

  it('preserves exact endpoints, chronological order, and narrow spikes on low-amplitude series', () => {
    const n = 10000;
    const data = Array.from({ length: n }, (_, i) => ({
      time: i * 0.01,
      BigSeries: 1000 + 200 * Math.sin(i * 0.01),
      TinySeries: 1.0,
    }));
    // Inject narrow sharp spikes in TinySeries that a naive uniform decimation would drop
    data[3333].TinySeries = 9.5;
    data[6666].TinySeries = 0.05;

    const decimated = decimateChartData(data, 'time', ['BigSeries', 'TinySeries'], 800);

    expect(decimated.length).toBeLessThanOrEqual(800);
    expect(decimated[0]).toBe(data[0]);
    expect(decimated[decimated.length - 1]).toBe(data[n - 1]);

    // Chronological order preserved
    for (let i = 1; i < decimated.length; i++) {
      expect(decimated[i].time).toBeGreaterThan(decimated[i - 1].time);
    }

    // Both spikes on the low-amplitude series must survive decimation
    expect(decimated.some((row) => row.TinySeries === 9.5)).toBe(true);
    expect(decimated.some((row) => row.TinySeries === 0.05)).toBe(true);
  });

  it('recovers full un-decimated resolution when zoomed into a small window of a large trajectory', () => {
    const data = Array.from({ length: 10000 }, (_, i) => ({ time: i, A: Math.sin(i * 0.1) }));
    const sliced = sliceDataByXDomain(data, 'time', 2000, 2050);
    // 51 in-range points + 1 boundary point on each edge = 53 points
    expect(sliced.length).toBe(53);
    expect(sliced[0].time).toBe(1999);
    expect(sliced[sliced.length - 1].time).toBe(2051);

    const zoomed = decimateChartData(data, 'time', ['A'], 1200, [2000, 2050]);
    expect(zoomed.length).toBe(53);
    expect(zoomed[0]).toBe(data[1999]);
    expect(zoomed[zoomed.length - 1]).toBe(data[2051]);
  });

  it('compiles custom math expressions with exact parity to evaluateExpression (including BNGL species names)', () => {
    const variables: Record<string, number> = {
      time: 2.5,
      k_on: 0.25,
      ObsA: 42,
      ObsB: 18,
      'A(b!1).B(a!1)': 15,
    };
    const varNames = Object.keys(variables);

    const exprs = [
      '(ObsA + ObsB) / (ObsA + ObsB + k_on)',
      'log10(ObsA + 1) + sin(time) * 2',
      'A(b!1).B(a!1) / (ObsA + A(b!1).B(a!1))',
    ];

    for (const expr of exprs) {
      const compiled = compileChartMathExpression(expr, varNames);
      expect(compiled).not.toBeNull();
      const fastVal = compiled!(variables);
      const refVal = evaluateExpression(expr, variables);
      expect(fastVal).toBeCloseTo(refVal!, 12);
    }

    // Uncompilable expression returns null cleanly so caller falls back safely
    expect(compileChartMathExpression('ObsA + ???', varNames)).toBeNull();
  });

  it('decimates dense line-only trajectories and disables SVG animation in TimeSeriesChart', () => {
    const data = Array.from({ length: 5000 }, (_, i) => ({
      time: i * 0.01,
      A: 50 + 20 * Math.sin(i * 0.05),
      B: 25 + 10 * Math.cos(i * 0.03),
    }));
    render(
      <TimeSeriesChart
        data={data}
        series={[
          { name: 'A', color: '#2563eb' },
          { name: 'B', color: '#dc2626' },
        ]}
        visibleSeries={new Set(['A', 'B'])}
      />,
    );
    const plotted = composedChartPropsSpy.mock.calls[0]?.[0] as Array<Record<string, number>>;
    expect(plotted.length).toBeLessThanOrEqual(DEFAULT_MAX_CHART_POINTS);
    expect(plotted[0]).toBe(data[0]);
    expect(plotted[plotted.length - 1]).toBe(data[data.length - 1]);
    expect(linePropsSpy).toHaveBeenCalled();
    for (const [props] of linePropsSpy.mock.calls) {
      expect(props.isAnimationActive).toBe(false);
    }
  });

  it('preserves full data points in TimeSeriesChart when scatter observations are present', () => {
    const data = Array.from({ length: 1500 }, (_, i) => ({
      time: i,
      Fit: i * 0.5,
      Exp: i % 100 === 0 ? i * 0.52 : undefined,
    }));
    render(
      <TimeSeriesChart
        data={data}
        series={[
          { name: 'Fit', color: '#2563eb', type: 'line' },
          { name: 'Exp', color: '#dc2626', type: 'scatter' },
        ]}
      />,
    );
    const plotted = composedChartPropsSpy.mock.calls[0]?.[0] as unknown[];
    expect(plotted.length).toBe(1500);
  });
});
