import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Card } from '../ui/Card';
import { FIMHeatmap } from '../FIMHeatmap';
import { ResultsExportControl } from '../ResultsExportDialog';
import { createStructuredAnalysisResultsExportDescriptor } from '../../services/resultsExport';
import { formatValue } from '../../src/utils/formatValue';

export interface Bng3FimResult {
  paramNames: string[];
  rank: number;
  conditionNumber: number;
  regularizedConditionNumber?: number;
  determinant?: number;
  eigenvalues: number[];
  paramStdErrors: (number | null)[];
  settings: { logarithmicParameters: boolean; simulation: { method: string; t_end: number; n_steps: number } };
  identifiableParams: string[];
  unidentifiableParams: string[];
  nullspaceDim: number;
  fisherMatrix?: number[][];
  correlationMatrix?: number[][];
  covarianceMatrix?: number[][];
  vif?: number[];
}

function downloadSquareMatrixCsv(matrix: number[][], paramNames: string[], filename: string): void {
  const header = ['Parameter', ...paramNames].join(',');
  const rows = matrix.map((row, idx) =>
    [paramNames[idx] ?? `p${idx}`, ...row.map((v) => (Number.isFinite(v) ? String(v) : ''))].join(','),
  );
  const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

interface FIMEigenvalueTooltipEntry {
  value?: number | string;
}

interface FIMEigenvalueTooltipProps {
  active?: boolean;
  payload?: FIMEigenvalueTooltipEntry[];
  label?: number | string;
}

const FIMEigenvalueTooltip: React.FC<FIMEigenvalueTooltipProps> = ({ active, payload, label }) => {
  if (!active || !payload || payload.length === 0) return null;
  const raw = payload[0]?.value;
  const num = typeof raw === 'number' ? raw : Number(raw);
  return (
    <div
      data-testid="fim-eigenvalue-tooltip"
      className="rounded-md border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-800/95 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 shadow-lg"
    >
      <div className="mb-1 font-semibold text-slate-900 dark:text-slate-100">Index {String(label ?? '')}</div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-slate-600 dark:text-slate-300">Eigenvalue:</span>
        <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
          {Number.isFinite(num) ? num.toExponential(3) : String(raw ?? '—')}
        </span>
      </div>
    </div>
  );
};

interface FIMResultsViewProps {
  result: Bng3FimResult;
  modelParameters: Record<string, number>;
  completedModelSource: string | null;
}

const FIMResultsView: React.FC<FIMResultsViewProps> = ({
  result,
  modelParameters,
  completedModelSource,
}) => {
  const [showCorrelationHeatmap, setShowCorrelationHeatmap] = useState(true);
  const [showFIMHeatmap, setShowFIMHeatmap] = useState(false);

  const eigenvalueData = useMemo(
    () => result.eigenvalues.map((ev, i) => ({ index: i + 1, eigenvalue: ev })),
    [result.eigenvalues],
  );

  const exportDescriptor = useMemo(() => {
    const rows = result.paramNames.map((name, idx) => ({
      parameter: name,
      nominal_value: modelParameters[name] ?? null,
      cramer_rao_std_error: result.paramStdErrors[idx] ?? null,
      identifiable: result.unidentifiableParams.includes(name)
        ? false
        : result.identifiableParams.includes(name) || null,
    }));
    const headers = ['parameter', 'nominal_value', 'cramer_rao_std_error', 'identifiable'];
    return createStructuredAnalysisResultsExportDescriptor({
      analysisType: 'Fisher information matrix analysis',
      filenamePrefix: 'fim',
      result,
      resultFileName: 'fim-result',
      resultLabel: 'BNG3 FIM eigen-spectrum and parameter identifiability',
      resultDescription:
        'Fisher Information Matrix eigenvalues, condition numbers, Cramer-Rao standard errors, and identifiability status.',
      modelSource: completedModelSource,
      settings: {
        selectedParameters: result.paramNames,
        ...result.settings,
      },
      fullTable: {
        path: 'data/fim-parameters.csv',
        label: 'Parameter identifiability and standard errors',
        description: 'Per-parameter nominal values, Cramer-Rao standard errors, and identifiability classification.',
        rows,
        headers,
      },
      currentTable: {
        path: 'data/current-view.csv',
        label: 'Current FIM summary',
        description: 'Per-parameter summary table.',
        rows,
        headers,
      },
    });
  }, [completedModelSource, modelParameters, result]);

  return (
    <>
      <Card className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold">BNG3 FIM Results</h3>
            <div className="text-sm text-slate-600 dark:text-slate-300">
              Rank: <strong>{result.rank}</strong> / {result.paramNames.length} · Nullspace Dim: <strong>{result.nullspaceDim}</strong>
              {result.determinant !== undefined && ` · Determinant: ${formatValue(result.determinant)}`}
            </div>
          </div>
          <ResultsExportControl descriptor={exportDescriptor} className="px-3 py-1.5 text-xs" />
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-slate-50 dark:bg-slate-800 rounded p-3">
            <div className="text-2xl font-bold text-red-700 dark:text-red-300">{result.unidentifiableParams.length}</div>
            <div className="text-xs text-slate-600 dark:text-slate-300 uppercase">Zero sensitivity</div>
          </div>
          <div className="bg-slate-50 dark:bg-slate-800 rounded p-3">
            <div className="text-2xl font-bold text-green-700 dark:text-green-300">{result.identifiableParams.length}</div>
            <div className="text-xs text-slate-600 dark:text-slate-300 uppercase">Identifiable</div>
          </div>
          <div className="bg-slate-50 dark:bg-slate-800 rounded p-3">
            <div className="text-2xl font-bold text-orange-700 dark:text-orange-300">{formatValue(result.conditionNumber)}</div>
            <div className="text-xs text-slate-600 dark:text-slate-300 uppercase">Condition Number</div>
          </div>
          <div className="bg-slate-50 dark:bg-slate-800 rounded p-3">
            <div className="text-2xl font-bold text-purple-700 dark:text-purple-300">
              {result.regularizedConditionNumber !== undefined ? formatValue(result.regularizedConditionNumber) : '—'}
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-300 uppercase">Reg. Condition #</div>
          </div>
        </div>

        {eigenvalueData.length > 0 && (
          <div>
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200 mb-2">FIM Eigenvalue Spectrum</p>
            <div className="text-slate-700 dark:text-slate-200" style={{ width: '100%', height: 150 }}>
              <ResponsiveContainer>
                <LineChart
                  data={eigenvalueData}
                  margin={{ top: 5, right: 15, left: 10, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.2} />
                  <XAxis dataKey="index" stroke="currentColor" tick={{ fontSize: 10, fill: 'currentColor' }} />
                  <YAxis stroke="currentColor" tick={{ fontSize: 10, fill: 'currentColor' }} tickFormatter={(v) => Number(v).toExponential(1)} />
                  <Tooltip content={<FIMEigenvalueTooltip />} />
                  <Line type="monotone" dataKey="eigenvalue" stroke="#7c3aed" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {result.rank < result.paramNames.length && (
          <p className="text-sm text-amber-800 dark:text-amber-300">
            Rank deficient. Individual estimates may be confounded. Unresolved entries have no reported standard error.
          </p>
        )}
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700">
                <th scope="col" className="px-2 py-1 text-left">Parameter</th>
                <th scope="col" className="px-2 py-1 text-left">Nominal Value</th>
                <th scope="col" className="px-2 py-1 text-left">Std error ({result.settings.logarithmicParameters ? 'ln p' : 'p'})</th>
                <th scope="col" className="px-2 py-1 text-left">Identifiable</th>
              </tr>
            </thead>
            <tbody>
              {result.paramNames.map((name, idx) => {
                const val = modelParameters[name] ?? 0;
                const se = result.paramStdErrors[idx];
                const isIdent = result.identifiableParams.includes(name);
                return (
                  <tr key={name} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="px-2 py-1 font-mono text-xs">{name}</td>
                    <td className="px-2 py-1 font-mono text-xs">{val.toExponential(3)}</td>
                    <td className="px-2 py-1 font-mono text-xs">{typeof se === 'number' && Number.isFinite(se) ? se.toExponential(3) : '—'}</td>
                    <td className="px-2 py-1 text-xs font-medium">
                      {isIdent ? (
                        <span className="text-green-700 dark:text-green-300">✓ Yes</span>
                      ) : result.unidentifiableParams.includes(name) ? (
                        <span className="text-red-700 dark:text-red-300">✗ No</span>
                      ) : (
                        <span>Unresolved</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {result.correlationMatrix && (
        <Card className="space-y-3">
          <div className="border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
            <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-800/70">
              <button
                type="button"
                onClick={() => setShowCorrelationHeatmap((prev) => !prev)}
                aria-expanded={showCorrelationHeatmap}
                aria-controls="fim-correlation-heatmap-panel"
                className="flex items-center gap-2 text-left font-semibold text-slate-800 dark:text-slate-100"
              >
                <span>Parameter Correlation Matrix (heatmap)</span>
                <span className="text-xs font-normal text-slate-600 dark:text-slate-300" aria-hidden="true">
                  {showCorrelationHeatmap ? '▾' : '▸'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => downloadSquareMatrixCsv(result.correlationMatrix!, result.paramNames, 'fim-correlation-matrix.csv')}
                className="text-xs text-blue-700 dark:text-blue-300 hover:underline"
              >
                Export CSV
              </button>
            </div>
            {showCorrelationHeatmap && (
              <div id="fim-correlation-heatmap-panel" className="p-4 overflow-x-auto bg-white dark:bg-slate-900">
                <FIMHeatmap
                  correlations={result.correlationMatrix}
                  paramNames={result.paramNames}
                  ariaLabel="Parameter correlation matrix heatmap"
                />
              </div>
            )}
          </div>
        </Card>
      )}

      {result.fisherMatrix && (
        <Card className="space-y-3">
          <div className="border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
            <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-800/70">
              <button
                type="button"
                onClick={() => setShowFIMHeatmap((prev) => !prev)}
                aria-expanded={showFIMHeatmap}
                aria-controls="fim-matrix-heatmap-panel"
                className="flex items-center gap-2 text-left font-semibold text-slate-800 dark:text-slate-100"
              >
                <span>Fisher Information Matrix (heatmap)</span>
                <span className="text-xs font-normal text-slate-600 dark:text-slate-300" aria-hidden="true">
                  {showFIMHeatmap ? '▾' : '▸'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => downloadSquareMatrixCsv(result.fisherMatrix!, result.paramNames, 'fim-matrix.csv')}
                className="text-xs text-blue-700 dark:text-blue-300 hover:underline"
              >
                Export CSV
              </button>
            </div>
            {showFIMHeatmap && (
              <div id="fim-matrix-heatmap-panel" className="p-4 overflow-x-auto bg-white dark:bg-slate-900">
                <FIMHeatmap
                  correlations={result.fisherMatrix}
                  paramNames={result.paramNames}
                  ariaLabel="Fisher Information Matrix heatmap"
                  normalizeScale
                />
              </div>
            )}
          </div>
        </Card>
      )}
    </>
  );
};

export default FIMResultsView;
