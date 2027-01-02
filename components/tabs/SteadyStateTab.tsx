import React, { useMemo, useState } from 'react';
import { BNGLModel, SimulationOptions, SimulationResults } from '../../types';
import { Button } from '../ui/Button';
import { LoadingSpinner } from '../ui/LoadingSpinner';
import { InfoIcon } from '../icons/InfoIcon';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { CHART_COLORS } from '../../src/utils/chartColors';
import { formatYAxisTick } from '../charts/InteractiveLegend';
import { formatValue } from '../../src/utils/formatValue';
import { Card } from '../ui/Card';
import { ResultsExportControl } from '../ResultsExportDialog';
import { createSimulationResultsExportDescriptor } from '../../services/resultsExport';

export interface SteadyStateAssessment {
  fromSteadyStateRun: boolean;
  settled: boolean;
  maxRelativeSlope: number | null;
  lastTime: number;
  summary: string;
}

export function assessSteadyStateConvergence(
  results: SimulationResults | null,
  simulationOptions?: SimulationOptions | null,
): SteadyStateAssessment | null {
  if (!results || !results.data || results.data.length === 0) return null;
  const rows = results.data;
  const lastRow = rows[rows.length - 1];
  const lastTime = Number(lastRow?.time ?? lastRow?.Time ?? 0);
  const fromSteadyStateRun = Boolean(simulationOptions?.steadyState);
  const tolerance = simulationOptions?.steadyStateTolerance ?? 1e-6;
  const configuredTEnd = simulationOptions?.t_end;

  if (!fromSteadyStateRun) {
    return {
      fromSteadyStateRun: false,
      settled: false,
      maxRelativeSlope: null,
      lastTime,
      summary: `Showing the final point from your regular simulation (t = ${formatValue(lastTime)}). Click "Run to Steady State" to integrate forward until concentrations settle.`,
    };
  }

  // If the solver stopped appreciably before t_end, the steady-state derivative criterion triggered.
  const stoppedEarly =
    typeof configuredTEnd === 'number' &&
    Number.isFinite(configuredTEnd) &&
    configuredTEnd > 0 &&
    lastTime < configuredTEnd * 0.999;

  // Estimate trailing relative rate of change across the final window as an independent check.
  const windowSize = Math.min(rows.length - 1, Math.max(2, Math.min(12, simulationOptions?.steadyStateWindow ?? 12)));
  let maxRelativeSlope: number | null = null;
  if (windowSize >= 1) {
    const startIdx = Math.max(0, rows.length - 1 - windowSize);
    let maxSlope = 0;
    let foundFinite = false;
    const obsKeys = Object.keys(lastRow).filter((k) => k !== 'time' && k !== 'Time');
    for (let i = startIdx + 1; i < rows.length; i++) {
      const prev = rows[i - 1];
      const curr = rows[i];
      const dt = Number(curr.time ?? curr.Time ?? 0) - Number(prev.time ?? prev.Time ?? 0);
      if (!Number.isFinite(dt) || dt <= 0) continue;
      for (const key of obsKeys) {
        const y0 = Number(prev[key]);
        const y1 = Number(curr[key]);
        if (!Number.isFinite(y0) || !Number.isFinite(y1)) continue;
        const scale = Math.max(1, Math.abs(y0), Math.abs(y1));
        const relSlope = Math.abs(y1 - y0) / (dt * scale);
        if (relSlope > maxSlope) maxSlope = relSlope;
        foundFinite = true;
      }
    }
    if (foundFinite) maxRelativeSlope = maxSlope;
  }

  const settled = stoppedEarly || (maxRelativeSlope !== null && maxRelativeSlope <= Math.max(tolerance * 10, 1e-5));
  if (settled) {
    return {
      fromSteadyStateRun: true,
      settled: true,
      maxRelativeSlope,
      lastTime,
      summary: `Numerical steady state reached at t = ${formatValue(lastTime)}.`,
    };
  }

  return {
    fromSteadyStateRun: true,
    settled: false,
    maxRelativeSlope,
    lastTime,
    summary: `Did not reach steady state by t = ${formatValue(lastTime)} — observables were still changing. The model may oscillate or need a longer time horizon.`,
  };
}

interface SteadyStateTabProps {
  model: BNGLModel | null;
  results: SimulationResults | null;
  onSimulate: (options: SimulationOptions) => void;
  onCancelSimulation: () => void;
  isSimulating: boolean;
  modelSource?: string | null;
  simulationOptions?: SimulationOptions | null;
}

const DEFAULT_STEADY_STATE_MAX_TIME = 2000;
const MAX_STEADY_STATE_TIME = 1e7;

export function resolveSteadyStateDefaults(model: BNGLModel | null): {
  maxTime: string;
  tolerance: string;
} {
  let authoredMax = 0;
  const optTEnd = model?.simulationOptions?.t_end;
  if (typeof optTEnd === 'number' && Number.isFinite(optTEnd) && optTEnd > 0) {
    authoredMax = Math.max(authoredMax, optTEnd);
  }
  for (const phase of model?.simulationPhases ?? []) {
    if (typeof phase.t_end === 'number' && Number.isFinite(phase.t_end) && phase.t_end > 0) {
      authoredMax = Math.max(authoredMax, phase.t_end);
    }
  }
  const defaultMaxTime = Math.min(
    MAX_STEADY_STATE_TIME,
    Math.max(DEFAULT_STEADY_STATE_MAX_TIME, authoredMax),
  );
  return {
    maxTime: String(defaultMaxTime),
    tolerance: '1e-6',
  };
}

export function validateSteadyStateConfig(raw: {
  maxTime: string;
  tolerance: string;
}): { maxTimeError: string | null; toleranceError: string | null; isValid: boolean } {
  const trimmedTime = raw.maxTime.trim();
  const parsedTime = Number(trimmedTime);
  const maxTimeError =
    !trimmedTime || !Number.isFinite(parsedTime) || parsedTime <= 0
      ? 'Enter a positive Max Time (e.g. 2000).'
      : null;

  const trimmedTol = raw.tolerance.trim();
  const parsedTol = Number(trimmedTol);
  const toleranceError =
    !trimmedTol || !Number.isFinite(parsedTol) || parsedTol <= 0 || parsedTol >= 1
      ? 'Enter a Tolerance between 0 and 1 (e.g. 1e-6).'
      : null;

  return {
    maxTimeError,
    toleranceError,
    isValid: maxTimeError === null && toleranceError === null,
  };
}

export const SteadyStateTab: React.FC<SteadyStateTabProps> = ({ model, results, onSimulate, onCancelSimulation, isSimulating, modelSource, simulationOptions }) => {
  const initialDefaults = resolveSteadyStateDefaults(model);
  const [maxTimeInput, setMaxTimeInput] = useState(initialDefaults.maxTime);
  const [toleranceInput, setToleranceInput] = useState(initialDefaults.tolerance);
  const [prevModel, setPrevModel] = useState<BNGLModel | null>(model);

  if (prevModel !== model) {
    setPrevModel(model);
    const nextDefaults = resolveSteadyStateDefaults(model);
    setMaxTimeInput(nextDefaults.maxTime);
    setToleranceInput(nextDefaults.tolerance);
  }

  const configValidation = useMemo(
    () => validateSteadyStateConfig({ maxTime: maxTimeInput, tolerance: toleranceInput }),
    [maxTimeInput, toleranceInput],
  );

  const finalStateData = useMemo(() => {
    if (!results || !results.data || results.data.length === 0) return null;

    const lastPoint = results.data[results.data.length - 1];
    if (!lastPoint) return null;

    const observableData = Object.entries(lastPoint)
      .filter(([key]) => key !== 'time' && key !== 'Time')
      .map(([name, value]) => ({ name, value: Number(value) }))
      .filter((entry) => Number.isFinite(entry.value))
      .sort((a, b) => b.value - a.value);

    return {
      time: Number(lastPoint.time ?? lastPoint.Time ?? 0),
      data: observableData,
    };
  }, [results]);

  const assessment = useMemo(
    () => assessSteadyStateConvergence(results, simulationOptions),
    [results, simulationOptions],
  );

  const isNfsimModel = useMemo(
    () => Boolean(model?.simulationPhases?.some((phase) => phase.method === 'nf')),
    [model],
  );

  const exportDescriptor = useMemo(() => {
    if (!results || !finalStateData) return null;
    return createSimulationResultsExportDescriptor({
      results,
      modelSource,
      simulationOptions,
      analysisType: 'Steady-state analysis',
      filenamePrefix: 'steady-state',
      currentRows: finalStateData.data.map(({ name, value }) => ({ observable: name, value })),
      currentHeaders: ['observable', 'value'],
    });
  }, [finalStateData, modelSource, results, simulationOptions]);

  if (!model) {
    return <div className="text-slate-500 dark:text-slate-400">Parse a model to run a steady-state analysis.</div>;
  }

  const handleRun = () => {
    if (!configValidation.isValid) return;
    onSimulate({
      method: 'ode',
      solver: 'cvode',
      t_end: Number(maxTimeInput.trim()),
      n_steps: 800,
      steadyState: true,
      steadyStateTolerance: Number(toleranceInput.trim()),
      steadyStateWindow: 12,
    });
  };

  const runDisabledReason = !configValidation.isValid
    ? (configValidation.maxTimeError ?? configValidation.toleranceError ?? 'Enter valid steady-state settings.')
    : undefined;

  const chartHeight = finalStateData
    ? Math.max(320, Math.min(900, finalStateData.data.length * 28 + 80))
    : 420;

  return (
    <div className="space-y-4 h-full flex flex-col">
      <div className="p-4 rounded-md bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-200 flex items-start gap-3 shrink-0">
        <InfoIcon className="w-5 h-5 mt-0.5 flex-shrink-0" />
        <p className="text-sm">
          <b>Steady-state finder:</b> Runs an ODE simulation and stops when the derivative norm falls below the configured tolerance. This checks numerical settling; it does not test stability with eigenvalues or a Jacobian. Compare the last reported concentrations with the Time Courses tab.
        </p>
      </div>

      {isNfsimModel && (
        <div
          role="status"
          className="p-3 rounded-md border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/20 text-amber-900 dark:text-amber-200 text-xs"
        >
          This model uses network-free (NFsim) simulation by default. Steady-state analysis runs deterministic ODE network generation instead, which may fail or be slow for combinatorial models.
        </div>
      )}

      <div className="flex flex-wrap items-end gap-3 shrink-0">
        <div>
          <label htmlFor="ss-max-time" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Max Time (t_end)
          </label>
          <input
            id="ss-max-time"
            type="number"
            min="0"
            step="any"
            value={maxTimeInput}
            aria-invalid={Boolean(configValidation.maxTimeError)}
            aria-describedby={configValidation.maxTimeError ? 'ss-max-time-error' : undefined}
            onChange={(e) => setMaxTimeInput(e.target.value)}
            className={`w-32 px-2.5 py-1.5 text-sm rounded border bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 ${
              configValidation.maxTimeError
                ? 'border-red-500 focus:outline-none focus:ring-1 focus:ring-red-500'
                : 'border-slate-300 dark:border-slate-600'
            }`}
          />
        </div>
        <div>
          <label htmlFor="ss-tolerance" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Tolerance
          </label>
          <input
            id="ss-tolerance"
            type="text"
            value={toleranceInput}
            aria-invalid={Boolean(configValidation.toleranceError)}
            aria-describedby={configValidation.toleranceError ? 'ss-tolerance-error' : undefined}
            onChange={(e) => setToleranceInput(e.target.value)}
            placeholder="1e-6"
            className={`w-28 px-2.5 py-1.5 text-sm rounded border bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 ${
              configValidation.toleranceError
                ? 'border-red-500 focus:outline-none focus:ring-1 focus:ring-red-500'
                : 'border-slate-300 dark:border-slate-600'
            }`}
          />
        </div>
        <div className="flex items-center gap-2">
          <Button
            onClick={handleRun}
            disabled={isSimulating || !configValidation.isValid}
            title={runDisabledReason}
          >
            {isSimulating && <LoadingSpinner className="w-4 h-4 mr-2" />}
            {isSimulating ? 'Running…' : 'Run to Steady State'}
          </Button>
          {isSimulating && (
            <Button variant="danger" onClick={onCancelSimulation}>
              Cancel
            </Button>
          )}
        </div>
      </div>

      {!configValidation.isValid && (
        <div role="alert" className="text-xs text-red-600 dark:text-red-400 space-y-0.5 shrink-0">
          {configValidation.maxTimeError && <p id="ss-max-time-error">{configValidation.maxTimeError}</p>}
          {configValidation.toleranceError && <p id="ss-tolerance-error">{configValidation.toleranceError}</p>}
        </div>
      )}

      {finalStateData && assessment && (
        <Card className="flex-1 min-h-0 flex flex-col p-4">
          <div
            role="status"
            className={`mb-4 rounded-md border px-3 py-2 text-xs ${
              assessment.fromSteadyStateRun && assessment.settled
                ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-900 dark:text-emerald-200'
                : 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/20 text-amber-900 dark:text-amber-200'
            }`}
          >
            {assessment.summary}
          </div>

          <div className="mb-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold text-slate-800 dark:text-slate-100">
                  {assessment.fromSteadyStateRun ? 'Steady-State Observable Levels' : 'Latest Simulation Endpoint'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Last reported time point: t = {formatValue(finalStateData.time)}
                </p>
              </div>
              {exportDescriptor && <ResultsExportControl descriptor={exportDescriptor} className="px-3 py-1.5 text-xs" />}
            </div>
          </div>

          <div className="w-full" style={{ height: `${chartHeight}px` }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={finalStateData.data}
                layout="vertical"
                margin={{ top: 5, right: 30, left: 40, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={true} stroke="rgba(128, 128, 128, 0.2)" />
                <XAxis
                  type="number"
                  tickFormatter={formatYAxisTick}
                  label={{ value: 'Concentration', position: 'insideBottom', offset: -5, fill: '#334155', fontSize: 13, fontWeight: 'bold' }}
                />
                <YAxis
                  dataKey="name"
                  type="category"
                  width={120}
                  tick={{ fontSize: 11 }}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(0,0,0,0.05)' }}
                  formatter={(value) => [formatValue(Number(value)), 'Concentration']}
                />
                <Bar dataKey="value" name="Concentration" radius={[0, 4, 4, 0]}>
                  {finalStateData.data.map((_entry, index) => (
                    <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 text-center text-xs text-slate-500 dark:text-slate-400">
            Showing {finalStateData.data.length} observable{finalStateData.data.length === 1 ? '' : 's'}, sorted by abundance.
          </div>
        </Card>
      )}
    </div>
  );
};
