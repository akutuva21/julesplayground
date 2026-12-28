import React from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { formatValue } from '../../src/utils/formatValue';

interface ABCSMCChartDatum {
  name: string;
  mean: number;
  priorMin: number;
  priorMax: number;
}

interface ABCSMCResultsChartProps {
  data: ABCSMCChartDatum[];
}

interface ChartTooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: Array<{ value?: number | string }>;
}

const PosteriorTooltip: React.FC<ChartTooltipProps> = ({ active, label, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const rawVal = payload[0]?.value;
  const numVal = typeof rawVal === 'number' ? rawVal : Number(rawVal ?? 0);
  return (
    <div className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs shadow-md">
      <div className="font-mono font-semibold text-slate-800 dark:text-slate-100">{String(label ?? '')}</div>
      <div className="text-slate-700 dark:text-slate-200">
        Posterior Mean: <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300">{formatValue(numVal)}</span>
      </div>
    </div>
  );
};

const ABCSMCResultsChart: React.FC<ABCSMCResultsChartProps> = ({ data }) => (
  <div className="h-[300px] w-full mt-4 text-slate-700 dark:text-slate-200">
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 10, right: 16, left: 10, bottom: 20 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" strokeOpacity={0.18} />
        <XAxis
          dataKey="name"
          tick={{ fill: 'currentColor', fontSize: 11 }}
          axisLine={{ stroke: 'currentColor', strokeOpacity: 0.4 }}
          tickLine={{ stroke: 'currentColor', strokeOpacity: 0.4 }}
        />
        <YAxis
          tick={{ fill: 'currentColor', fontSize: 11 }}
          axisLine={{ stroke: 'currentColor', strokeOpacity: 0.4 }}
          tickLine={{ stroke: 'currentColor', strokeOpacity: 0.4 }}
          tickFormatter={(v) => formatValue(v)}
        />
        <Tooltip content={<PosteriorTooltip />} />
        <Bar dataKey="mean" fill="#6366f1" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  </div>
);

export default ABCSMCResultsChart;
