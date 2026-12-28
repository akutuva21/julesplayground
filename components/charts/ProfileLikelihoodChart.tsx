import React, { useMemo } from 'react';
import {
  LineChart,
  Line,
  ReferenceLine,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { formatValue } from '../../src/utils/formatValue';

interface ProfileLikelihoodChartProps {
  name: string;
  grid: number[];
  ssr: number[];
  threshold: number;
  estimate: number;
}

interface ProfileTooltipProps {
  active?: boolean;
  label?: number | string;
  payload?: Array<{ value?: number | string }>;
  paramName: string;
}

const ProfileTooltip: React.FC<ProfileTooltipProps> = ({ active, label, payload, paramName }) => {
  if (!active || !payload || payload.length === 0) return null;
  const labelNum = typeof label === 'number' ? label : Number(label ?? 0);
  const ssrVal = payload[0]?.value;
  const ssrNum = typeof ssrVal === 'number' ? ssrVal : Number(ssrVal ?? 0);
  return (
    <div className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs shadow-md">
      <div className="font-mono font-semibold text-slate-800 dark:text-slate-100">
        {paramName} = {formatValue(labelNum)}
      </div>
      <div className="text-slate-700 dark:text-slate-200">
        SSR: <span className="font-mono font-bold text-teal-700 dark:text-teal-300">{formatValue(ssrNum)}</span>
      </div>
    </div>
  );
};

const ProfileLikelihoodChart: React.FC<ProfileLikelihoodChartProps> = ({
  name,
  grid,
  ssr,
  threshold,
  estimate,
}) => {
  const data = useMemo(
    () =>
      grid.map((val, idx) => ({
        val,
        ssr: Number.isFinite(ssr[idx]) ? Math.min(ssr[idx], threshold * 5) : null,
      })),
    [grid, ssr, threshold],
  );

  return (
    <div className="h-[160px] w-full mt-1 bg-white dark:bg-slate-900 rounded-lg p-2 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 20, left: 10, bottom: 10 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.18} vertical={false} />
          <XAxis
            dataKey="val"
            type="number"
            domain={['dataMin', 'dataMax']}
            tick={{ fill: 'currentColor', fontSize: 10 }}
            axisLine={{ stroke: 'currentColor', strokeOpacity: 0.4 }}
            tickLine={{ stroke: 'currentColor', strokeOpacity: 0.4 }}
            tickFormatter={(v) => formatValue(v)}
          />
          <YAxis
            tick={{ fill: 'currentColor', fontSize: 10 }}
            axisLine={{ stroke: 'currentColor', strokeOpacity: 0.4 }}
            tickLine={{ stroke: 'currentColor', strokeOpacity: 0.4 }}
            tickFormatter={(v) => formatValue(v)}
          />
          <Tooltip content={<ProfileTooltip paramName={name} />} />
          <ReferenceLine y={threshold} stroke="#ef4444" strokeDasharray="4 4" />
          <ReferenceLine x={estimate} stroke="#0d9488" strokeDasharray="2 2" />
          <Line type="monotone" dataKey="ssr" stroke="#21808D" strokeWidth={2} dot={{ r: 2 }} connectNulls={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};

export default ProfileLikelihoodChart;
