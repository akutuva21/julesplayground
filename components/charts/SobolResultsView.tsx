import React, { useMemo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Cell,
  ReferenceLine,
} from 'recharts';
import { Card } from '../ui/Card';
import { ResultsExportControl } from '../ResultsExportDialog';
import { createStructuredAnalysisResultsExportDescriptor } from '../../services/resultsExport';
import type { SobolResult } from '../../services/analysis/SobolSensitivity';
import { formatValue } from '../../src/utils/formatValue';

export type SobolSummary = Pick<SobolResult, 'observable' | 'nSimulations' | 'totalVariance'> & {
  rows: Array<{ name: string; S1: number; ST: number }>;
  settings: {
    baseSamples: number;
    endTime: number;
    parameterBounds: Array<{ name: string; min: number; max: number }>;
  };
};

interface SobolTooltipEntry {
  name?: string;
  value?: number | string;
  color?: string;
}

interface SobolTooltipProps {
  active?: boolean;
  payload?: SobolTooltipEntry[];
  label?: string | number;
}

const SobolTooltip: React.FC<SobolTooltipProps> = ({ active, payload, label }) => {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div
      data-testid="sobol-chart-tooltip"
      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-800/95 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 shadow-lg"
    >
      <div className="mb-1.5 font-mono font-bold text-slate-900 dark:text-slate-100">{String(label ?? '')}</div>
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div key={`${entry.name ?? 'series'}-${idx}`} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
              <span
                className="inline-block h-2.5 w-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: entry.color }}
                aria-hidden="true"
              />
              {entry.name ?? 'Index'}
            </span>
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
              {formatValue(typeof entry.value === 'number' ? entry.value : Number(entry.value ?? 0))}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

interface SobolResultsViewProps {
  results: SobolSummary;
  completedModelSource: string | null;
}

const SobolResultsView: React.FC<SobolResultsViewProps> = ({ results, completedModelSource }) => {
  const chartData = results.rows;

  const topS1 = useMemo(
    () => [...chartData].sort((a, b) => b.S1 - a.S1).slice(0, 3),
    [chartData],
  );

  const topInteractions = useMemo(
    () => [...chartData].sort((a, b) => (b.ST - b.S1) - (a.ST - a.S1)).slice(0, 3),
    [chartData],
  );

  const exportDescriptor = useMemo(() => {
    const rows = results.rows.map(({ name, S1, ST }) => ({
      observable: results.observable,
      parameter: name,
      S1,
      ST,
    }));
    const headers = ['observable', 'parameter', 'S1', 'ST'];

    return createStructuredAnalysisResultsExportDescriptor({
      analysisType: 'Sobol sensitivity analysis',
      filenamePrefix: 'sobol-sensitivity',
      result: results,
      resultFileName: 'sobol-indices',
      resultLabel: 'Sobol indices',
      resultDescription: 'First-order and total-order point estimates with output variance and evaluation count.',
      modelSource: completedModelSource,
      settings: { ...results.settings, sampling: 'uniform', focusObservable: results.observable },
      fullTable: {
        path: 'data/sobol-indices.csv',
        label: 'Complete Sobol index table',
        description: 'CSV table preserving parameter labels and point estimates.',
        rows,
        headers,
      },
      currentTable: {
        path: 'data/current-view.csv',
        label: 'Current Sobol view',
        description: 'Sobol indices for the currently focused observable.',
        rows,
        headers,
      },
    });
  }, [completedModelSource, results]);

  return (
    <div className="space-y-6 pb-6">
      <Card className="p-6 shadow-xl border-t-4 border-t-amber-500 overflow-hidden relative">
        <div className="absolute -top-10 -right-10 w-40 h-40 bg-amber-500/5 rounded-full blur-3xl" aria-hidden="true" />
        <div className="flex flex-wrap items-center justify-between gap-3 mb-8">
          <div>
            <h3 className="text-xl font-black text-slate-800 dark:text-white uppercase tracking-tight">Sobol Indices</h3>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Observable:</span>
              <span className="text-xs font-mono font-black text-amber-800 dark:text-amber-300">
                {results.observable} at t = {results.settings.endTime}
              </span>
            </div>
          </div>
          <div className="text-[10px] font-bold bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-full text-slate-700 dark:text-slate-200">
            N = {formatValue(results.settings.baseSamples)} · {results.nSimulations} evaluations
          </div>
          <ResultsExportControl descriptor={exportDescriptor} className="px-3 py-1.5 text-xs" />
        </div>

        <div className="h-[450px] min-h-[350px] min-w-0 w-full bg-slate-50 dark:bg-slate-900/40 text-slate-700 dark:text-slate-200 rounded-2xl p-4 sm:p-6 border border-slate-200 dark:border-slate-800">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 60 }} barGap={0}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" strokeOpacity={0.18} />
              <ReferenceLine y={0} stroke="currentColor" strokeOpacity={0.45} strokeWidth={1} />
              <XAxis
                dataKey="name"
                angle={-45}
                textAnchor="end"
                interval={0}
                fontSize={11}
                stroke="currentColor"
                tick={{ fill: 'currentColor', fontSize: 11, fontWeight: 'bold' }}
              />
              <YAxis
                domain={[0, 1.1]}
                fontSize={11}
                stroke="currentColor"
                tick={{ fill: 'currentColor', fontSize: 11, fontWeight: 'bold' }}
                tickFormatter={(v) => Number(v).toFixed(2)}
                label={{ value: 'Index Magnitude', angle: -90, position: 'insideLeft', fontSize: 10, fill: 'currentColor', fontWeight: 'bold' }}
              />
              <Tooltip
                cursor={{ fill: 'currentColor', fillOpacity: 0.08 }}
                content={<SobolTooltip />}
              />
              <Legend
                verticalAlign="top"
                align="right"
                wrapperStyle={{ paddingBottom: '30px', fontSize: '11px', fontWeight: 'bold' }}
              />
              <Bar dataKey="S1" name="First-order (S1)" fill="#D97706" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                {chartData.map((_entry, index) => (
                  <Cell key={`cell-s1-${index}`} fillOpacity={0.92} />
                ))}
              </Bar>
              <Bar dataKey="ST" name="Total-order (ST)" fill="#64748B" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                {chartData.map((_entry, index) => (
                  <Cell key={`cell-st-${index}`} fillOpacity={0.55} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="p-6 bg-amber-50/40 dark:bg-amber-950/20 border-l-4 border-l-amber-500">
          <h4 className="font-black text-amber-800 dark:text-amber-300 mb-3 uppercase tracking-widest text-xs">First-Order Analysis (S1)</h4>
          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
            Measures the <strong>direct contribution</strong> of each parameter to the variance of the observable.
            High S1 indicates a &quot;dominant&quot; parameter. If the sum of all S1 is close to 1, the model is predominantly additive.
          </p>
          <div className="mt-4 space-y-2">
            {topS1.map((d) => (
              <div key={d.name} className="flex justify-between items-center bg-white dark:bg-slate-800 p-2 rounded border border-amber-200 dark:border-amber-900/50">
                <span className="font-mono text-[10px] font-bold text-slate-800 dark:text-slate-100">{d.name}</span>
                <span className="text-[10px] font-black text-amber-800 dark:text-amber-300">{formatValue(d.S1)}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-6 bg-slate-50 dark:bg-slate-800/50 border-l-4 border-l-slate-400">
          <h4 className="font-black text-slate-800 dark:text-slate-200 mb-3 uppercase tracking-widest text-xs">Interaction Analysis (ST - S1)</h4>
          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
            Total-order (ST) includes S1 <strong>plus all interaction effects</strong>.
            A large gap between ST and S1 suggests the parameter influences the model through non-linear coupling with other variables.
          </p>
          <div className="mt-4 space-y-2">
            {topInteractions.map((d) => (
              <div key={d.name} className="flex justify-between items-center bg-white dark:bg-slate-800 p-2 rounded border border-slate-200 dark:border-slate-700">
                <span className="font-mono text-[10px] font-bold text-slate-800 dark:text-slate-100">{d.name}</span>
                <span className="text-[10px] font-black text-slate-700 dark:text-slate-300">Δ {formatValue(d.ST - d.S1)}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
};

export default SobolResultsView;
