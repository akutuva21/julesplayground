import React, { useState, useCallback, useMemo } from 'react';
import { BNGLModel, SimulationOptions, SimulationResults } from '../../types';
import { bnglService } from '../../services/bnglService';
import { Button } from '../ui/Button';
import { Select } from '../ui/Select';
import { Card } from '../ui/Card';
import { InfoIcon } from '../icons/InfoIcon';
import { CHART_COLORS } from '../../src/utils/chartColors';
import { CHART_GRID, CHART_AXIS_LINE, CHART_TICK_LINE, CHART_TICK, CHART_AXIS_LABEL_STYLE, CHART_TOOLTIP_CURSOR, CHART_MARGIN } from '../../src/utils/chartStyle';
import { formatValue } from '../../src/utils/formatValue';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  ReferenceLine, ReferenceArea
} from 'recharts';
import { ResultsExportControl } from '../ResultsExportDialog';
import { createStructuredAnalysisResultsExportDescriptor } from '../../services/resultsExport';

export interface PKGeneration {
  source: string;
  modelType: PKModelType;
  route: RouteType;
  drugName: string;
  doseInput: string;
  dosingInterval: number;
  nDoses: number;
  infusionDurationInput: string;
}

interface PKPDTabProps {
  initialGeneration?: PKGeneration | null;
  onGenerated?: (generation: PKGeneration) => void;
  model: BNGLModel | null;
  results: SimulationResults | null;
  onSimulate: (options: SimulationOptions, modelOverride?: BNGLModel, modelSourceOverride?: string) => void;
  onCodeChange: (code: string) => void;
  isSimulating: boolean;
  modelSource?: string | null;
}

type PKModelType = 'one_compartment_iv' | 'one_compartment_oral' | 'two_compartment_iv' | 'two_compartment_oral' | 'tmdd';
type RouteType = 'iv_bolus' | 'iv_infusion' | 'oral' | 'subcutaneous';

interface PKMetricsUI {
  Cmax: number;
  Tmax: number;
  AUC_0_t: number;
  AUC_0_inf: number;
  halfLife: number;
  clearance: number;
  Vss: number;
  MRT: number;
}

interface DosingEventUI {
  time: number;
  amount: number;
  duration?: number;
}

const MODEL_OPTIONS = [
  { value: 'one_compartment_iv', label: '1-Compartment IV' },
  { value: 'one_compartment_oral', label: '1-Compartment Oral' },
  { value: 'two_compartment_iv', label: '2-Compartment IV' },
  { value: 'two_compartment_oral', label: '2-Compartment Oral' },
  { value: 'tmdd', label: 'TMDD (Target-Mediated)' },
];

const ROUTE_OPTIONS = [
  { value: 'iv_bolus', label: 'IV Bolus' },
  { value: 'iv_infusion', label: 'IV Infusion' },
  { value: 'oral', label: 'Oral' },
  { value: 'subcutaneous', label: 'Subcutaneous' },
];

const DOSING_PRESETS = [
  { name: 'Single dose', interval: 0, nDoses: 1 },
  { name: 'QD × 7', interval: 24, nDoses: 7 },
  { name: 'BID × 7', interval: 12, nDoses: 14 },
  { name: 'TID × 5', interval: 8, nDoses: 15 },
  { name: 'Weekly × 4', interval: 168, nDoses: 4 },
];

export interface PKPDValidation {
  drugName?: string;
  dose?: string;
  infusionDuration?: string;
  therapeuticWindow?: string;
}

const VALID_BNGL_IDENTIFIER = /^[A-Za-z][A-Za-z0-9_]*$/;

export function validatePKPDConfig(input: {
  drugName: string;
  dose: string;
  route: RouteType;
  infusionDuration: string;
  dosingInterval?: number;
  nDoses?: number;
  therapeuticMin: string;
  therapeuticMax: string;
}): PKPDValidation {
  const errors: PKPDValidation = {};

  const trimmedName = input.drugName.trim();
  if (!trimmedName || !VALID_BNGL_IDENTIFIER.test(trimmedName)) {
    errors.drugName = 'Drug Name must start with a letter and use only letters, numbers, and underscores (e.g., Drug).';
  }

  const trimmedDose = input.dose.trim();
  const parsedDose = Number(trimmedDose);
  if (!trimmedDose || !Number.isFinite(parsedDose) || parsedDose <= 0) {
    errors.dose = 'Enter a positive Dose in mg (greater than 0, e.g., 100).';
  }

  if (input.route === 'iv_infusion') {
    const trimmedDuration = input.infusionDuration.trim();
    const parsedDuration = Number(trimmedDuration);
    if (!trimmedDuration || !Number.isFinite(parsedDuration) || parsedDuration <= 0) {
      errors.infusionDuration = 'Enter an Infusion Duration greater than 0 hr (e.g., 1).';
    } else if (
      typeof input.nDoses === 'number' &&
      input.nDoses > 1 &&
      typeof input.dosingInterval === 'number' &&
      input.dosingInterval > 0 &&
      parsedDuration >= input.dosingInterval
    ) {
      errors.infusionDuration = `Infusion Duration must be shorter than the dosing interval (${input.dosingInterval} hr).`;
    }
  }

  const trimmedMin = input.therapeuticMin.trim();
  const trimmedMax = input.therapeuticMax.trim();
  const hasMin = trimmedMin !== '';
  const hasMax = trimmedMax !== '';
  const parsedMin = hasMin ? Number(trimmedMin) : null;
  const parsedMax = hasMax ? Number(trimmedMax) : null;
  if (hasMin && (!Number.isFinite(parsedMin) || (parsedMin as number) < 0)) {
    errors.therapeuticWindow = 'Therapeutic window Min must be 0 or greater.';
  } else if (hasMax && (!Number.isFinite(parsedMax) || (parsedMax as number) <= 0)) {
    errors.therapeuticWindow = 'Therapeutic window Max must be greater than 0.';
  } else if (hasMin && hasMax && (parsedMin as number) >= (parsedMax as number)) {
    errors.therapeuticWindow = 'Therapeutic window Min must be less than Max.';
  }

  return errors;
}

export const PKPDTab: React.FC<PKPDTabProps> = ({
  results: simulation, onSimulate, onCodeChange, isSimulating, modelSource, initialGeneration, onGenerated,
}) => {
  const [generated, setGenerated] = useState(initialGeneration);
  const [modelType, setModelType] = useState<PKModelType>(initialGeneration?.modelType ?? 'one_compartment_iv');
  const [route, setRoute] = useState<RouteType>(initialGeneration?.route ?? 'iv_bolus');
  const [drugName, setDrugName] = useState(initialGeneration?.drugName ?? 'Drug');
  const [doseInput, setDoseInput] = useState(initialGeneration?.doseInput ?? '100');
  const [dosingInterval, setDosingInterval] = useState(initialGeneration?.dosingInterval ?? 0);
  const [nDoses, setNDoses] = useState(initialGeneration?.nDoses ?? 1);
  const [infusionDurationInput, setInfusionDurationInput] = useState(initialGeneration?.infusionDurationInput ?? '1');
  const [analysis, setAnalysis] = useState<{
    results: SimulationResults;
    metrics?: PKMetricsUI;
    error?: string;
  } | null>(null);
  const [logScale, setLogScale] = useState(true);
  const [therapeuticMinInput, setTherapeuticMinInput] = useState('');
  const [therapeuticMaxInput, setTherapeuticMaxInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleModelTypeChange = useCallback((nextType: PKModelType) => {
    setModelType(nextType);
    if ((nextType === 'one_compartment_oral' || nextType === 'two_compartment_oral') && (route === 'iv_bolus' || route === 'iv_infusion')) {
      setRoute('oral');
    } else if ((nextType === 'one_compartment_iv' || nextType === 'two_compartment_iv') && (route === 'oral' || route === 'subcutaneous')) {
      setRoute('iv_bolus');
    }
  }, [route]);

  const handleRouteChange = useCallback((nextRoute: RouteType) => {
    setRoute(nextRoute);
    if (nextRoute === 'oral' || nextRoute === 'subcutaneous') {
      if (modelType === 'one_compartment_iv') setModelType('one_compartment_oral');
      else if (modelType === 'two_compartment_iv') setModelType('two_compartment_oral');
    } else if (nextRoute === 'iv_bolus' || nextRoute === 'iv_infusion') {
      if (modelType === 'one_compartment_oral') setModelType('one_compartment_iv');
      else if (modelType === 'two_compartment_oral') setModelType('two_compartment_iv');
    }
  }, [modelType]);

  // The shared simulation may belong to any tab or gallery model. Only the
  // completed source can establish which dosing schedule produced these rows.
  const sourceMatches = generated && generated.source === modelSource;
  const scheduleDirty = sourceMatches && (
    generated.modelType !== modelType || generated.route !== route ||
    generated.drugName !== drugName.trim() || generated.doseInput !== doseInput ||
    generated.dosingInterval !== dosingInterval || generated.nDoses !== nDoses ||
    (route === 'iv_infusion' && generated.infusionDurationInput !== infusionDurationInput)
  );
  const results = sourceMatches && !scheduleDirty && !isSimulating ? simulation : null;

  const validationErrors = useMemo(
    () => validatePKPDConfig({
      drugName,
      dose: doseInput,
      route,
      infusionDuration: infusionDurationInput,
      dosingInterval,
      nDoses,
      therapeuticMin: therapeuticMinInput,
      therapeuticMax: therapeuticMaxInput,
    }),
    [drugName, doseInput, route, infusionDurationInput, dosingInterval, nDoses, therapeuticMinInput, therapeuticMaxInput],
  );
  const generationErrors = useMemo(
    () => [
      validationErrors.drugName,
      validationErrors.dose,
      validationErrors.infusionDuration,
    ].filter((msg): msg is string => Boolean(msg)),
    [validationErrors],
  );
  const hasGenerationError = generationErrors.length > 0;

  const dose = useMemo(() => {
    const parsed = Number(doseInput.trim());
    return doseInput.trim() !== '' && Number.isFinite(parsed) && parsed > 0 ? parsed : Number.NaN;
  }, [doseInput]);

  const infusionDuration = useMemo(() => {
    const parsed = Number(infusionDurationInput.trim());
    return infusionDurationInput.trim() !== '' && Number.isFinite(parsed) && parsed > 0 ? parsed : Number.NaN;
  }, [infusionDurationInput]);

  const therapeutic_min = useMemo(() => {
    if (validationErrors.therapeuticWindow || therapeuticMinInput.trim() === '') return null;
    return Number(therapeuticMinInput.trim());
  }, [therapeuticMinInput, validationErrors.therapeuticWindow]);

  const therapeutic_max = useMemo(() => {
    if (validationErrors.therapeuticWindow || therapeuticMaxInput.trim() === '') return null;
    return Number(therapeuticMaxInput.trim());
  }, [therapeuticMaxInput, validationErrors.therapeuticWindow]);

  const dosingEvents = useMemo<DosingEventUI[]>(() => {
    const amount = Number.isFinite(dose) ? dose : 0;
    const duration = route === 'iv_infusion' && Number.isFinite(infusionDuration) ? infusionDuration : undefined;
    return Array.from({ length: Math.max(1, nDoses) }, (_, i) => ({
      time: i * (dosingInterval || 0),
      amount,
      duration,
    }));
  }, [dose, dosingInterval, infusionDuration, nDoses, route]);

  // Generate dosing events from preset
  const applyDosingPreset = useCallback((preset: typeof DOSING_PRESETS[0]) => {
    setDosingInterval(preset.interval);
    setNDoses(preset.nDoses);
  }, []);

  // Generate PK model
  const handleGenerateModel = useCallback(async () => {
    if (hasGenerationError || !Number.isFinite(dose)) {
      setError(generationErrors[0] ?? 'Enter valid PK model parameters before generating.');
      return;
    }
    setError(null);
    try {
      const { generatePKModel } = await import('../../services/analysis/pkpd/PKTemplates');
      if (generatePKModel) {
        const tEnd = dosingEvents.length > 1
          ? dosingEvents[dosingEvents.length - 1].time + (dosingInterval || 24) * 2
          : 48;
        const result = generatePKModel({
          type: modelType,
          drugName: drugName.trim(),
          route,
          parameters: { Dose: dose },
          dosingEvents,
          tEnd,
        });

        if (!result?.bnglCode?.trim()) {
          throw new Error('PK model generator returned empty BNGL output.');
        }

        const parsedModel = await bnglService.parse(result.bnglCode, {
          description: 'Parse generated PK model',
        });

        onCodeChange(result.bnglCode);
        const generation = {
          source: result.bnglCode, modelType, route, drugName: drugName.trim(),
          doseInput, dosingInterval, nDoses, infusionDurationInput,
        };
        setGenerated(generation);
        onGenerated?.(generation);

        // Auto-simulate after generating model so charts populate using the authored dosing actions.
        onSimulate({ method: 'ode', t_end: tEnd, n_steps: 500 }, parsedModel, result.bnglCode);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Model generation failed');
    }
  }, [hasGenerationError, generationErrors, modelType, drugName, route, dose, onCodeChange, onSimulate, dosingEvents, dosingInterval, doseInput, nDoses, infusionDurationInput, onGenerated]);

  // Compute PK metrics from results via BNG3 NCA when Worker/bnglService available
  React.useEffect(() => {
    // BNG3 NCA accepts a single dose, not a sequence of timed doses.
    if (!results?.data.length || nDoses !== 1 || !Number.isFinite(dose) || dose <= 0) return;
    const obsName = modelType === 'tmdd' ? 'C_drug_free' : 'C_plasma';
    const times = results.data.map(d => d.time);
    const concs = results.data.map(d => d[obsName]);
    let cancelled = false;

    void Promise.resolve().then(async () => {
      if (cancelled) return;
      if (!results.headers.includes(obsName) || !concs.every(Number.isFinite)) {
        setAnalysis({ results, error: `Missing concentration data for ${obsName}. Click Generate Model to run again.` });
        return;
      }
      if (typeof Worker === 'undefined' || typeof bnglService?.analyze !== 'function') {
        setAnalysis({ results, error: 'BNG3 NCA requires the Web Worker BNG3 analyzer.' });
        return;
      }

      try {
        const { result: nca } = await bnglService.analyze<{
          cmax: number;
          tmax: number;
          auc0Last: number;
          auc0Inf: number;
          tHalf: number;
          clF: number;
          vss: number;
          mrt: number;
        }>('nca', {
          ...(modelSource ? { bnglSource: modelSource } : {}),
          analysisOptions: {
            times,
            concentrations: concs,
            dose,
            observable: obsName,
          },
        });
        if (cancelled) return;
        const metrics = {
          Cmax: Number(nca.cmax ?? 0),
          Tmax: Number(nca.tmax ?? 0),
          AUC_0_t: Number(nca.auc0Last ?? 0),
          AUC_0_inf: Number(nca.auc0Inf ?? 0),
          halfLife: Number.isFinite(nca.tHalf) && nca.tHalf > 0 ? nca.tHalf : Infinity,
          clearance: Number(nca.clF ?? 0),
          Vss: Number(nca.vss ?? 0),
          MRT: Number(nca.mrt ?? 0),
        };
        setAnalysis({ results, metrics });
      } catch (err) {
        if (cancelled) return;
        setAnalysis({ results, error: err instanceof Error ? err.message : String(err) });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [results, dose, modelSource, modelType, nDoses]);

  // Chart data
  const chartData = useMemo(() => {
    if (!results?.data) return [];
    return results.data.map(d => {
      const point: Record<string, number> = { time: d.time };
      for (const key of results.headers) {
        if (key === 'time') continue;
        point[key] = logScale ? Math.max(1e-10, d[key] || 0) : (d[key] || 0);
      }
      return point;
    });
  }, [results, logScale]);

  const observableNames = useMemo(() =>
    results?.headers?.filter(h => h !== 'time') || [], [results]);

  const currentAnalysis = analysis?.results === results ? analysis : null;
  const displayedPkMetrics = currentAnalysis?.metrics ?? null;
  const visibleError = error ?? currentAnalysis?.error;

  const exportDescriptor = useMemo(() => {
    if (!results || results.data.length === 0) return null;
    return createStructuredAnalysisResultsExportDescriptor({
      analysisType: 'PK/PD analysis',
      filenamePrefix: 'pkpd-analysis',
      result: {
        simulation: results,
        pkMetrics: displayedPkMetrics,
        dosingEvents,
        modelType,
        route,
        dose,
        therapeuticWindow: { min: therapeutic_min, max: therapeutic_max },
      },
      resultFileName: 'pkpd-result',
      resultLabel: 'Simulation and pharmacokinetic result',
      resultDescription: 'Completed concentration trajectories, computed PK metrics, and dosing configuration.',
      modelSource,
      settings: {
        modelType,
        route,
        dose,
        dosingInterval,
        infusionDuration,
        logScale,
      },
      fullTable: {
        path: 'data/concentration-time.csv',
        label: 'Complete concentration-time data',
        description: 'All completed simulation rows and observable columns used by the PK/PD analysis.',
        rows: results.data,
        headers: results.headers,
      },
      currentTable: {
        path: 'data/current-view.csv',
        label: 'Current concentration-time view',
        description: 'The concentration-time data currently displayed in the PK/PD chart.',
        rows: results.data,
        headers: results.headers,
      },
    });
  }, [dose, dosingEvents, dosingInterval, displayedPkMetrics, infusionDuration, logScale, modelSource, modelType, results, route, therapeutic_max, therapeutic_min]);

  return (
    <div className="space-y-4 h-full flex flex-col overflow-auto p-2">
      <div className="p-3 rounded-md bg-green-100 dark:bg-green-900/50 text-green-800 dark:text-green-200 flex items-start gap-3 shrink-0">
        <InfoIcon className="w-5 h-5 mt-0.5 flex-shrink-0" />
        <p className="text-sm">
          <b>PK/PD Framework (Experimental):</b> Generate pharmacokinetic models from templates (1-comp, 2-comp,
          TMDD, PBPK) and compute Non-Compartmental Analysis (NCA) PK metrics (Cmax, AUC, t½, CL/F, Vss, MRT)
          via BNG3. BNGL rules naturally describe drug-target binding — the TMDD model demonstrates this.
        </p>
      </div>

      {/* Template Selector */}
      <Card className="p-4 shrink-0">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <div>
            <label htmlFor="pkpd-model" className="text-xs font-medium text-slate-600 dark:text-slate-300 mb-1 block">PK Model</label>
            <Select id="pkpd-model" value={modelType} onChange={e => handleModelTypeChange(e.target.value as PKModelType)}>
              {MODEL_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </Select>
          </div>
          <div>
            <label htmlFor="pkpd-route" className="text-xs font-medium text-slate-600 dark:text-slate-300 mb-1 block">Route</label>
            <Select id="pkpd-route" value={route} onChange={e => handleRouteChange(e.target.value as RouteType)}>
              {ROUTE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </Select>
          </div>
          <div>
            <label htmlFor="pkpd-drug-name" className="text-xs font-medium text-slate-600 dark:text-slate-300 mb-1 block">Drug Name</label>
            <input
              id="pkpd-drug-name"
              value={drugName}
              onChange={e => setDrugName(e.target.value)}
              aria-invalid={Boolean(validationErrors.drugName) || undefined}
              className={`w-full px-2 py-1.5 rounded border bg-white dark:bg-slate-800 text-sm ${
                validationErrors.drugName ? 'border-red-400 dark:border-red-600' : 'border-slate-300 dark:border-slate-600'
              }`}
            />
          </div>
          <div>
            <label htmlFor="pkpd-dose" className="text-xs font-medium text-slate-600 dark:text-slate-300 mb-1 block">Dose (mg)</label>
            <input
              id="pkpd-dose"
              type="number"
              min={0}
              value={doseInput}
              onChange={e => setDoseInput(e.target.value)}
              aria-invalid={Boolean(validationErrors.dose) || undefined}
              className={`w-full px-2 py-1.5 rounded border bg-white dark:bg-slate-800 text-sm ${
                validationErrors.dose ? 'border-red-400 dark:border-red-600' : 'border-slate-300 dark:border-slate-600'
              }`}
              step="any"
            />
          </div>
          <div className="flex items-end">
            <Button
              onClick={handleGenerateModel}
              disabled={hasGenerationError}
              title={hasGenerationError ? generationErrors[0] : undefined}
            >
              Generate Model
            </Button>
          </div>
        </div>
        {hasGenerationError && (
          <div
            role="alert"
            className="mt-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-300"
          >
            {generationErrors.join(' ')}
          </div>
        )}
        {!hasGenerationError && scheduleDirty && (
          <div
            role="status"
            className="mt-3 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-200"
          >
            PK settings or dosing schedule changed — click <strong>Generate Model</strong> to regenerate and simulate.
          </div>
        )}
      </Card>

      {simulation && !sourceMatches && !isSimulating && (
        <p role="status" className="text-sm text-slate-700 dark:text-slate-300">
          These results don’t match a PK model generated here. Choose your settings and click Generate Model
          to replace the editor contents and run the PK model.
        </p>
      )}
      {visibleError && (
        <div role="alert" className="p-2 rounded bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 text-xs">{visibleError}</div>
      )}

      {/* Responsive layout: full-width chart above Dosing+Metrics in split panes, 3-column on 2xl */}
      <div className="flex flex-col 2xl:flex-row gap-4 flex-1 min-w-0">
        {/* Concentration-Time Curve (primary) */}
        <div className="order-1 2xl:order-2 flex-1 flex flex-col min-w-0">
          <Card className="flex-1 p-3 min-h-[280px] flex flex-col overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2 shrink-0">
              <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Concentration-Time Curve
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                {exportDescriptor && <ResultsExportControl descriptor={exportDescriptor} className="px-2.5 py-1 text-xs" />}
                <button onClick={() => setLogScale(!logScale)}
                  className="text-xs px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 shrink-0">
                  {logScale ? 'Semi-Log' : 'Linear'}
                </button>
              </div>
            </div>
            {chartData.length > 0 ? (
              <div className="flex-1 min-h-0 flex flex-col">
                <div className="flex-1 min-h-[200px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData} margin={{ ...CHART_MARGIN, bottom: 35 }}>
                    <CartesianGrid {...CHART_GRID} />
                    <XAxis dataKey="time" type="number" tickCount={10}
                      domain={['dataMin', 'dataMax']}
                      axisLine={CHART_AXIS_LINE} tickLine={CHART_TICK_LINE} tick={CHART_TICK}
                      tickFormatter={(v: number) => formatValue(v)}
                      label={{ value: 'Time (hr)', position: 'insideBottom', offset: -12, ...CHART_AXIS_LABEL_STYLE }} />
                    <YAxis
                      scale={logScale ? 'log' : 'auto'}
                      domain={logScale ? ['auto', 'auto'] : [0, 'auto']}
                      axisLine={CHART_AXIS_LINE} tickLine={CHART_TICK_LINE} tick={CHART_TICK}
                      tickFormatter={(v: number) => formatValue(v)}
                      label={{ value: 'Concentration', angle: -90, position: 'insideLeft', offset: -10, ...CHART_AXIS_LABEL_STYLE, style: { textAnchor: 'middle' } }}
                      allowDataOverflow
                    />
                    <Tooltip cursor={CHART_TOOLTIP_CURSOR} formatter={(v) => (typeof v === 'number' ? v.toPrecision(4) : String(v ?? ''))} />
                    {therapeutic_min !== null && therapeutic_max !== null && therapeutic_min < therapeutic_max && (
                      <ReferenceArea
                        y1={logScale ? Math.max(1e-10, therapeutic_min) : therapeutic_min}
                        y2={logScale ? Math.max(1e-10, therapeutic_max) : therapeutic_max}
                        fill="#10b98120"
                      />
                    )}
                    {dosingEvents.map((ev, i) => (
                      <ReferenceLine key={i} x={ev.time} stroke="#ef444480" strokeDasharray="3 3" />
                    ))}
                    {observableNames.map((name, i) => (
                      <Line key={name} type="monotone" dataKey={name}
                        stroke={CHART_COLORS[i % CHART_COLORS.length]} strokeWidth={2.25} dot={false} />
                    ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                {/* External legend — matches TimeSeriesChart pattern */}
                <div className="flex flex-wrap justify-center items-center gap-x-3 gap-y-1 pt-3 pb-1 shrink-0 border-t border-slate-100 dark:border-slate-800/20">
                  {observableNames.map((name, i) => (
                    <span key={name} className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                      <span className="w-3 h-3 rounded-sm" style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }} />
                      {name}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center text-slate-600 dark:text-slate-300 text-sm">
                Generate a model and run simulation to see results.
              </div>
            )}
          </Card>
        </div>

        {/* Dosing Schedule & PK Metrics */}
        <div className="order-2 2xl:order-1 grid grid-cols-1 sm:grid-cols-2 2xl:contents gap-4">
          {/* Dosing Schedule (left on 2xl) */}
          <Card className="2xl:order-1 2xl:w-52 2xl:shrink-0 p-3 overflow-auto">
            <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2 uppercase tracking-wide">
              Dosing Schedule
            </h3>
            <div className="space-y-1 mb-3">
              {DOSING_PRESETS.map(preset => {
                const isSelected = dosingInterval === preset.interval && nDoses === preset.nDoses;
                return (
                  <button
                    key={preset.name}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => applyDosingPreset(preset)}
                    className={`w-full text-left px-2 py-1 text-xs rounded border transition-colors ${
                      isSelected
                        ? 'bg-primary/10 border-primary text-primary font-semibold dark:bg-primary/20 dark:text-primary-200'
                        : 'border-transparent hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {preset.name}
                  </button>
                );
              })}
            </div>
            {route === 'iv_infusion' && (
              <div className="mb-3">
                <label htmlFor="pkpd-infusion-duration" className="text-xs text-slate-600 dark:text-slate-300 block mb-1">Infusion Duration (hr)</label>
                <input
                  id="pkpd-infusion-duration"
                  type="number"
                  min={0}
                  value={infusionDurationInput}
                  onChange={e => setInfusionDurationInput(e.target.value)}
                  aria-invalid={Boolean(validationErrors.infusionDuration) || undefined}
                  className={`w-full px-2 py-1 rounded border bg-white dark:bg-slate-800 text-xs ${
                    validationErrors.infusionDuration ? 'border-red-400 dark:border-red-600' : 'border-slate-300 dark:border-slate-600'
                  }`}
                  step="0.1"
                />
              </div>
            )}
            <div className="space-y-1">
              <p className="text-xs text-slate-600 dark:text-slate-300">{dosingEvents.length} dose(s)</p>
              {dosingEvents.slice(0, 10).map((ev, i) => (
                <div key={i} className="text-xs bg-slate-50 dark:bg-slate-800 p-1 rounded flex justify-between">
                  <span>t={ev.time}h</span>
                  <span>{ev.amount}mg</span>
                </div>
              ))}
              {dosingEvents.length > 10 && (
                <p className="text-xs text-slate-600 dark:text-slate-300">...and {dosingEvents.length - 10} more</p>
              )}
            </div>
          </Card>

          {/* PK Metrics (right on 2xl) */}
          <Card className="2xl:order-3 2xl:w-52 2xl:shrink-0 p-3 overflow-auto">
            <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2 uppercase tracking-wide">
              PK Metrics
            </h3>
            {displayedPkMetrics ? (
              <div className="space-y-2">
                {([
                  ['Cmax', displayedPkMetrics.Cmax, 'mg/L'],
                  ['Tmax', displayedPkMetrics.Tmax, 'hr'],
                  ['AUC₀₋ₜ', displayedPkMetrics.AUC_0_t, 'mg·hr/L'],
                  ['AUC₀₋∞', displayedPkMetrics.AUC_0_inf, 'mg·hr/L'],
                  ['t½', displayedPkMetrics.halfLife, 'hr'],
                  ['CL', displayedPkMetrics.clearance, 'L/hr'],
                  ['Vss', displayedPkMetrics.Vss, 'L'],
                  ['MRT', displayedPkMetrics.MRT, 'hr'],
                ] as [string, number, string][]).map(([label, value, unit]) => (
                  <div key={label} className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="text-slate-600 dark:text-slate-300 shrink-0">{label}</span>
                    <span className="font-mono text-slate-700 dark:text-slate-200 text-right truncate">
                      {isFinite(value) ? value.toPrecision(4) : '—'} <span className="text-slate-600 dark:text-slate-300">{unit}</span>
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {results && nDoses > 1
                  ? 'Single-dose metrics do not apply to this schedule. View or export the curve, or select Single dose and click Generate Model.'
                  : currentAnalysis?.error
                    ? 'Metrics are unavailable for this run.'
                    : results || isSimulating
                      ? 'Waiting for metrics from the simulation.'
                      : 'Click Generate Model to run the simulation.'}
              </p>
            )}
            <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-700">
              <h4 className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Therapeutic Window</h4>
              <div className="space-y-1">
                <div className="flex items-center gap-1">
                  <label htmlFor="pkpd-therapeutic-min" className="text-[10px] text-slate-600 dark:text-slate-300 w-10 shrink-0">Min:</label>
                  <input
                    id="pkpd-therapeutic-min"
                    type="number"
                    min={0}
                    placeholder="Cmin_eff"
                    value={therapeuticMinInput}
                    onChange={e => setTherapeuticMinInput(e.target.value)}
                    aria-invalid={Boolean(validationErrors.therapeuticWindow) || undefined}
                    className={`flex-1 min-w-0 px-1 py-0.5 rounded border bg-white dark:bg-slate-800 text-xs ${
                      validationErrors.therapeuticWindow ? 'border-red-400 dark:border-red-600' : 'border-slate-300 dark:border-slate-600'
                    }`}
                    step="any"
                  />
                </div>
                <div className="flex items-center gap-1">
                  <label htmlFor="pkpd-therapeutic-max" className="text-[10px] text-slate-600 dark:text-slate-300 w-10 shrink-0">Max:</label>
                  <input
                    id="pkpd-therapeutic-max"
                    type="number"
                    min={0}
                    placeholder="Cmax_tox"
                    value={therapeuticMaxInput}
                    onChange={e => setTherapeuticMaxInput(e.target.value)}
                    aria-invalid={Boolean(validationErrors.therapeuticWindow) || undefined}
                    className={`flex-1 min-w-0 px-1 py-0.5 rounded border bg-white dark:bg-slate-800 text-xs ${
                      validationErrors.therapeuticWindow ? 'border-red-400 dark:border-red-600' : 'border-slate-300 dark:border-slate-600'
                    }`}
                    step="any"
                  />
                </div>
                {validationErrors.therapeuticWindow && (
                  <p role="alert" className="text-[11px] text-red-600 dark:text-red-400 pt-1">
                    {validationErrors.therapeuticWindow}
                  </p>
                )}
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
