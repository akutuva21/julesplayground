import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { BNGLModel } from '../../types';
import { bnglService } from '../../services/bnglService';
import { getRegisteredModelSource } from '../../services/modelSourceRegistry';
import { toggleArrayMember } from '../../services/collections';
import type { Bng3FimResult } from '../charts/FIMResultsView';

const LazyFIMResultsView = lazy(() => import('../charts/FIMResultsView'));

interface FIMTabProps {
  model: BNGLModel | null;
  bnglText?: string;
}

function isSquareMatrix(value: unknown, size: number): value is number[][] {
  return (
    Array.isArray(value) &&
    value.length === size &&
    size > 0 &&
    value.every((row) => Array.isArray(row) && row.length === size)
  );
}

export const FIMTab: React.FC<FIMTabProps> = ({ model, bnglText }) => {
  const parameterNames = useMemo(() => (model ? Object.keys(model.parameters) : []), [model]);
  const [selected, setSelected] = useState<string[]>(() => []);
  const [isComputing, setIsComputing] = useState(false);
  const [result, setResult] = useState<Bng3FimResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const runGenerationRef = useRef(0);
  const [useLogParams, setUseLogParams] = useState(true);
  const [completedModelSource, setCompletedModelSource] = useState<string | null>(null);
  const [analysisConfig, setAnalysisConfig] = useState<{ method: 'ode' | 'ssa'; t_end: number; n_steps: number }>(() => {
    const simOpts = model?.simulationOptions;
    return {
      method: 'ode',
      t_end: simOpts?.t_end ?? 100,
      n_steps: simOpts?.n_steps ?? 100,
    };
  });

  const paramRuleMap = useMemo(() => {
    if (!model) return {} as Record<string, string[]>;
    const mapping: Record<string, string[]> = {};
    (model.reactionRules ?? []).forEach((rule, index) => {
      const label = rule.name ?? `Rule ${index + 1}`;
      const register = (paramName?: string) => {
        if (!paramName) return;
        if (!mapping[paramName]) mapping[paramName] = [];
        if (!mapping[paramName].includes(label)) mapping[paramName].push(label);
      };
      register(rule.rate);
      register(rule.reverseRate);
    });
    Object.values(mapping).forEach((rules) => rules.sort());
    return mapping;
  }, [model]);

  useEffect(() => {
    return () => {
      runGenerationRef.current += 1;
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
    };
  }, [model]);

  const [prevModel, setPrevModel] = useState<BNGLModel | null>(null);
  if (model !== prevModel) {
    setPrevModel(model);
    setResult(null);
    setError(null);
    setIsComputing(false);
    setCompletedModelSource(null);
    if (!model) {
      setSelected([]);
    } else {
      const simOpts = model.simulationOptions;
      const nextT = simOpts?.t_end ?? 100;
      const nextN = simOpts?.n_steps ?? 100;
      setAnalysisConfig((prev) =>
        prev.t_end === nextT && prev.n_steps === nextN ? prev : { ...prev, t_end: nextT, n_steps: nextN },
      );
      setSelected(parameterNames.length <= 20 ? parameterNames.slice() : parameterNames.slice(0, 20));
    }
  }

  const toggleParam = (p: string) => {
    setSelected((prev) => toggleArrayMember(prev, p));
  };

  const handleCompute = useCallback(async (overrideConfig?: { method?: 'ode' | 'ssa'; t_end: number; n_steps: number }) => {
    if (!model) {
      setError('No model loaded');
      return;
    }
    if (!selected || selected.length === 0) {
      setError('Select at least one parameter');
      return;
    }
    if (selected.length > 80) {
      setError('Please select fewer parameters (<=80) to keep computation reasonable.');
      return;
    }

    abortControllerRef.current?.abort();
    const runId = ++runGenerationRef.current;
    setError(null);
    setResult(null);
    setCompletedModelSource(null);
    setIsComputing(true);
    const c = new AbortController();
    abortControllerRef.current = c;

    const config = overrideConfig
      ? {
          method: overrideConfig.method ?? analysisConfig.method,
          t_end: overrideConfig.t_end,
          n_steps: overrideConfig.n_steps,
        }
      : analysisConfig;
    setAnalysisConfig(config);

    try {
      const source = bnglText || getRegisteredModelSource(model);
      if (!source || typeof Worker === 'undefined' || typeof bnglService?.analyze !== 'function') {
        throw new Error('FIM analysis requires the loaded BNGL source and BNG3 WASM worker.');
      }

      if (useLogParams && selected.some(name => !(model.parameters[name] > 0))) {
        throw new Error('Log sensitivities require positive nominal parameters. Uncheck log sensitivities to use linear values.');
      }
      const { result: bng3Fim } = await bnglService.analyze<{
        parameterNames?: string[];
        rank?: number;
        conditionNumber?: number;
        regularizedConditionNumber?: number;
        determinant?: number;
        eigenvalues?: number[];
        paramStdErrors?: number[];
        unidentifiableParameters?: string[];
        nullspaceDim?: number;
        fisherMatrix?: number[][];
        correlationMatrix?: number[][];
        covarianceMatrix?: number[][];
        vif?: number[];
      }>('fim', {
        bnglSource: source,
        analysisOptions: {
          parameter_names: selected,
          observable_names: model.observables.map((o) => o.name),
          ode_options: { t_end: config.t_end, n_steps: config.n_steps },
          log_parameters: useLogParams,
        },
      }, { signal: c.signal });

      const paramNamesOut = bng3Fim.parameterNames;
      const rank = bng3Fim.rank;
      if (!Array.isArray(paramNamesOut) || paramNamesOut.length !== selected.length ||
          new Set(paramNamesOut).size !== selected.length || paramNamesOut.some(name => !selected.includes(name)) ||
          rank === undefined || !Number.isInteger(rank) || rank < 0 || rank > selected.length ||
          !Array.isArray(bng3Fim.unidentifiableParameters)) {
        throw new Error('Invalid Fisher matrix dimensions or rank.');
      }
      // The host lists zero columns only. It omits the nullspace vectors
      // needed to localize dependencies among nonzero sensitivity columns.
      const unidentifiableSet = new Set(bng3Fim.unidentifiableParameters);
      const independent = rank === paramNamesOut.length - unidentifiableSet.size && (bng3Fim.nullspaceDim ?? 0) <= unidentifiableSet.size;
      const identifiableParams = independent ? paramNamesOut.filter(p => !unidentifiableSet.has(p)) : [];

      if (runGenerationRef.current !== runId || c.signal.aborted) return;

      setResult({
        paramNames: paramNamesOut,
        settings: { logarithmicParameters: useLogParams, simulation: config },
        rank,
        conditionNumber: Number(bng3Fim.conditionNumber ?? Infinity),
        regularizedConditionNumber:
          typeof bng3Fim.regularizedConditionNumber === 'number' ? bng3Fim.regularizedConditionNumber : undefined,
        determinant: typeof bng3Fim.determinant === 'number' ? bng3Fim.determinant : undefined,
        eigenvalues: Array.isArray(bng3Fim.eigenvalues) ? bng3Fim.eigenvalues : [],
        paramStdErrors: paramNamesOut.map((name, i) => {
          const se = bng3Fim.paramStdErrors?.[i];
          return identifiableParams.includes(name) && Number.isFinite(se) ? se ?? null : null;
        }),
        identifiableParams,
        unidentifiableParams: Array.from(unidentifiableSet),
        nullspaceDim: Number(bng3Fim.nullspaceDim ?? (paramNamesOut.length - rank)),
        fisherMatrix: isSquareMatrix(bng3Fim.fisherMatrix, paramNamesOut.length) ? bng3Fim.fisherMatrix : undefined,
        correlationMatrix: isSquareMatrix(bng3Fim.correlationMatrix, paramNamesOut.length) ? bng3Fim.correlationMatrix : undefined,
        covarianceMatrix: isSquareMatrix(bng3Fim.covarianceMatrix, paramNamesOut.length) ? bng3Fim.covarianceMatrix : undefined,
        vif: Array.isArray(bng3Fim.vif) ? bng3Fim.vif : undefined,
      });
      setCompletedModelSource(bnglText || source);
    } catch (err) {
      if (runGenerationRef.current !== runId) return;
      if (err instanceof DOMException && err.name === 'AbortError') {
        setError('Computation cancelled');
      } else {
        setError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      if (abortControllerRef.current === c) {
        abortControllerRef.current = null;
      }
      if (runGenerationRef.current === runId) {
        setIsComputing(false);
      }
    }
  }, [analysisConfig, bnglText, model, selected, useLogParams]);

  const handleCancel = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  const selectionSummary = useMemo(() => {
    const coverage = new Set<string>();
    const uncovered: string[] = [];
    const exampleRules: string[] = [];
    selected.forEach((param) => {
      const rules = paramRuleMap[param] ?? [];
      if (rules.length === 0) {
        uncovered.push(param);
        return;
      }
      rules.forEach((rule) => coverage.add(rule));
      if (exampleRules.length < 4) exampleRules.push(rules[0] ?? '');
    });
    return {
      selectedCount: selected.length,
      totalParameters: parameterNames.length,
      coveredRules: coverage.size,
      uncovered,
      exampleRules: Array.from(new Set(exampleRules.filter(Boolean))),
    };
  }, [parameterNames, paramRuleMap, selected]);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-indigo-400/60 bg-gradient-to-r from-slate-900 via-indigo-900 to-slate-800 text-indigo-50 shadow-lg">
        <div className="flex flex-col gap-6 p-6 md:flex-row md:items-center md:justify-between">
          <div className="space-y-3 max-w-2xl">
            <div className="flex items-center gap-3">
              <h2 className="text-xl font-semibold">Fisher Information Matrix &amp; Collinearity</h2>
              <span className="text-xs inline-flex items-center rounded bg-slate-800/50 px-2 py-0.5 text-slate-300">BNG3 WASM</span>
            </div>
            <p className="text-sm text-indigo-100/90">
              Computes local Fisher information eigenvalues, condition number, nullspace dimension, and parameter standard errors inside BNG3.
            </p>
            <div className="grid gap-3 text-sm sm:grid-cols-2">
              <div className="rounded-lg border border-indigo-500/40 bg-indigo-900/40 p-3">
                <div className="text-xs uppercase tracking-wide text-indigo-200/80">Parameters Selected</div>
                <div className="text-lg font-semibold">{selectionSummary.selectedCount} / {selectionSummary.totalParameters}</div>
              </div>
              <div className="rounded-lg border border-indigo-500/40 bg-indigo-900/40 p-3">
                <div className="text-xs uppercase tracking-wide text-indigo-200/80">Rules Touched</div>
                <div className="text-lg font-semibold">{selectionSummary.coveredRules}</div>
                {selectionSummary.exampleRules.length > 0 && (
                  <div className="mt-1 text-xs text-indigo-200/80">e.g. {selectionSummary.exampleRules.join(', ')}</div>
                )}
              </div>
            </div>
            {selectionSummary.uncovered.length > 0 && (
              <div className="rounded-lg border border-rose-400/50 bg-rose-900/40 p-3 text-xs text-rose-100">
                {selectionSummary.uncovered.length} parameter{selectionSummary.uncovered.length === 1 ? '' : 's'} lack a direct rule mapping: {selectionSummary.uncovered.slice(0, 5).join(', ')}
                {selectionSummary.uncovered.length > 5 && ' …'}
              </div>
            )}
          </div>
          <div className="flex w-full max-w-xs flex-col gap-2">
            <div className="flex gap-2">
              <Button
                onClick={() => void handleCompute()}
                disabled={isComputing || !model || selected.length === 0}
                className="w-full"
              >
                {isComputing ? 'Computing...' : '🎯 Run Local Sensitivity Analysis'}
              </Button>
              {isComputing && (
                <Button variant="danger" onClick={handleCancel}>
                  Cancel
                </Button>
              )}
            </div>
            {model && selected.length === 0 && (
              <p className="text-xs text-amber-200" role="status">
                Select at least one parameter below to run Local Sensitivity Analysis.
              </p>
            )}
            <div className="rounded-lg border border-indigo-500/30 bg-indigo-900/30 p-3 text-xs text-indigo-200/80">
              Method: {analysisConfig.method.toUpperCase()} | t_end = {analysisConfig.t_end} | steps = {analysisConfig.n_steps}
            </div>
          </div>
        </div>
      </div>

      <Card>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <div className="flex items-center justify-between">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Parameters</label>
              <div className="flex gap-3">
                <button type="button" onClick={() => setSelected(parameterNames.slice())} className="text-xs text-blue-600 dark:text-blue-400 hover:underline">
                  Select all
                </button>
                <button type="button" onClick={() => setSelected([])} className="text-xs text-blue-600 dark:text-blue-400 hover:underline">
                  Clear
                </button>
              </div>
            </div>
            <div
              role="group"
              aria-label="Parameters to include"
              className="mt-1 h-40 overflow-auto rounded border border-slate-300 dark:border-slate-600 p-1 bg-white dark:bg-slate-900"
            >
              {parameterNames.map((p) => (
                <label key={p} className="flex items-center gap-2 px-2 py-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer text-sm text-slate-700 dark:text-slate-200">
                  <input type="checkbox" checked={selected.includes(p)} onChange={() => toggleParam(p)} />
                  <span className="truncate">{p}</span>
                </label>
              ))}
            </div>
            <div className="mt-2 text-xs text-slate-600 dark:text-slate-300">Selected: {selected.length} / {parameterNames.length}</div>
          </div>
          <div className="flex flex-col gap-3">
            <div className="text-sm text-slate-600 dark:text-slate-300">
              Compute the Fisher Information Matrix (FIM) inside BNG3 across all simulated time points and observables.
            </div>
            <label className="mt-2 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={useLogParams} onChange={(e) => setUseLogParams(e.target.checked)} />
              <span className="text-sm text-slate-600 dark:text-slate-300">Use log-parameter sensitivities (d/d ln p)</span>
            </label>
            <div className="flex gap-2">
              <Button onClick={() => void handleCompute()} disabled={isComputing || !model || selected.length === 0}>
                {isComputing ? 'Computing...' : 'Run Local Sensitivity Analysis'}
              </Button>
              {isComputing && <Button variant="danger" onClick={handleCancel}>Cancel</Button>}
            </div>
            {error && <div className="text-sm text-red-700 dark:text-red-300" role="alert">{error}</div>}
          </div>
        </div>
      </Card>

      {result && (
        <Suspense
          fallback={(
            <Card className="p-6 flex items-center justify-center min-h-[240px] text-sm text-slate-600 dark:text-slate-300">
              Loading FIM results…
            </Card>
          )}
        >
          <LazyFIMResultsView
            result={result}
            modelParameters={model?.parameters ?? {}}
            completedModelSource={completedModelSource}
          />
        </Suspense>
      )}
    </div>
  );
};

export default FIMTab;
