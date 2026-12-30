import React from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { CHART_COLORS } from '../../src/utils/chartColors';
import { formatYAxisTick } from './InteractiveLegend';
import { formatValue } from '../../src/utils/formatValue';

export interface SteadyStateDatum {
  name: string;
  value: number;
}

interface SteadyStateBarChartProps {
  data: SteadyStateDatum[];
  height: number;
}

interface SteadyStateTooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: Array<{ value?: number | string }>;
}

const SteadyStateTooltip: React.FC<SteadyStateTooltipProps> = ({ active, label, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const rawVal = payload[0]?.value;
  const numVal = typeof rawVal === 'number' ? rawVal : Number(rawVal ?? 0);
  return (
    <div className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs shadow-md">
      <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">{String(label ?? '')}</div>
      <div className="text-slate-700 dark:text-slate-200">
        Concentration: <span className="font-mono font-bold text-teal-700 dark:text-teal-300">{formatValue(numVal)}</span>
      </div>
    </div>
  );
};

const SteadyStateBarChart: React.FC<SteadyStateBarChartProps> = ({ data, height }) => (
  <div className="w-full text-slate-700 dark:text-slate-200" style={{ height: `${height}px` }}>
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={data}
        layout="vertical"
        margin={{ top: 5, right: 30, left: 40, bottom: 5 }}
      >
        <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={true} stroke="currentColor" strokeOpacity={0.2} />
        <XAxis
          type="number"
          tickFormatter={formatYAxisTick}
          tick={{ fill: 'currentColor', fontSize: 11 }}
          axisLine={{ stroke: 'currentColor', strokeOpacity: 0.45 }}
          tickLine={{ stroke: 'currentColor', strokeOpacity: 0.45 }}
          label={{ value: 'Concentration', position: 'insideBottom', offset: -5, fill: 'currentColor', fontSize: 13, fontWeight: 'bold' }}
        />
        <YAxis
          dataKey="name"
          type="category"
          width={120}
          tick={{ fill: 'currentColor', fontSize: 11 }}
          axisLine={{ stroke: 'currentColor', strokeOpacity: 0.45 }}
          tickLine={{ stroke: 'currentColor', strokeOpacity: 0.45 }}
        />
        <Tooltip
          cursor={{ fill: 'currentColor', fillOpacity: 0.08 }}
          content={<SteadyStateTooltip />}
        />
        <Bar dataKey="value" name="Concentration" radius={[0, 4, 4, 0]}>
          {data.map((_entry, index) => (
            <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  </div>
);

export default SteadyStateBarChart;
