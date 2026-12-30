import React, { useMemo, useState, useEffect, useRef } from 'react';
import {
  countNonNumericParameters,
  parseParameters,
  updateParameterInCode,
  type Parameter,
} from '../src/utils/bnglManipulation';

interface ParameterPanelProps {
  code: string;
  onCodeChange: (newCode: string, options?: { immediate?: boolean }) => void;
}

interface LocalParameterState extends Parameter {
  initialValue: number; // The "anchor" value when the slider initialized
  sliderValue: number;  // Slider position: [-1, 1] for non-zero params, [0, 1] for zero params
}

function computeSliderValue(initialValue: number, sliderPos: number): number {
  if (initialValue === 0) {
    return Number(Math.max(0, sliderPos).toPrecision(4));
  }
  const exponent = initialValue < 0 ? -sliderPos : sliderPos;
  return Number((initialValue * Math.pow(10, exponent)).toPrecision(4));
}

function formatBoundLabel(initialValue: number, side: 'min' | 'max'): string {
  if (initialValue === 0) {
    return side === 'min' ? '0' : '1';
  }
  if (initialValue < 0) {
    return (side === 'min' ? initialValue * 10 : initialValue / 10).toPrecision(2);
  }
  return (side === 'min' ? initialValue / 10 : initialValue * 10).toPrecision(2);
}

export const ParameterPanel: React.FC<ParameterPanelProps> = ({ code, onCodeChange }) => {
  const parsedParams = useMemo(() => parseParameters(code), [code]);
  const expressionParamCount = useMemo(() => countNonNumericParameters(code), [code]);

  const [localParams, setLocalParams] = useState<LocalParameterState[]>(() =>
    parsedParams.map((p) => ({
      ...p,
      initialValue: p.value,
      sliderValue: 0,
    }))
  );

  const isEditingRef = useRef(false);
  // Newest code emitted by a slider, so concurrent slider moves never build on a stale prop
  // and our own echoes never reset anchors while external model/editor edits always resync.
  const latestCodeRef = useRef(code);
  const lastEmittedCodeRef = useRef<string | null>(null);

  useEffect(() => {
    latestCodeRef.current = code;
  }, [code]);

  useEffect(() => {
    const release = () => {
      isEditingRef.current = false;
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    return () => {
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
    };
  }, []);

  useEffect(() => {
    const isOwnEcho = lastEmittedCodeRef.current !== null && code === lastEmittedCodeRef.current;
    if (isEditingRef.current && isOwnEcho) {
      return;
    }

    if (!isOwnEcho) {
      isEditingRef.current = false;
    }

    setLocalParams((prev) => {
      const prevMap = new Map<string, LocalParameterState>();
      for (const entry of prev) {
        prevMap.set(entry.name, entry);
      }

      return parsedParams.map((p) => {
        const existing = prevMap.get(p.name);
        let isDifferent = true;
        if (existing) {
          const diff = Math.abs(p.value - existing.value);
          if (p.value === 0) {
            isDifferent = diff > 1e-9;
          } else {
            isDifferent = diff / Math.abs(p.value) > 1e-3;
          }
        }

        if (isDifferent || !existing) {
          return {
            ...p,
            initialValue: p.value,
            sliderValue: 0,
          };
        }

        return {
          ...existing,
          lineIndex: p.lineIndex,
          value: p.value,
        };
      });
    });
  }, [parsedParams, code]);

  const emitParameterUpdates = (updates: Array<{ name: string; value: number }>) => {
    let nextCode = latestCodeRef.current;
    for (const update of updates) {
      const baseParams = parseParameters(nextCode);
      const target = baseParams.find((p) => p.name === update.name);
      if (!target) continue;
      nextCode = updateParameterInCode(nextCode, target, update.value);
    }

    if (nextCode === latestCodeRef.current) return;
    latestCodeRef.current = nextCode;
    lastEmittedCodeRef.current = nextCode;
    onCodeChange(nextCode, { immediate: true });
  };

  const handleSliderChange = (index: number, newSliderValue: number) => {
    const param = localParams[index];
    if (!param || !Number.isFinite(newSliderValue)) return;

    isEditingRef.current = true;
    const value = computeSliderValue(param.initialValue, newSliderValue);

    setLocalParams((prev) => {
      const next = [...prev];
      if (!next[index]) return prev;
      next[index] = { ...next[index], sliderValue: newSliderValue, value };
      return next;
    });

    emitParameterUpdates([{ name: param.name, value }]);
  };

  const handleResetAll = () => {
    isEditingRef.current = false;
    const modified = localParams.filter((p) => p.sliderValue !== 0 || p.value !== p.initialValue);
    if (modified.length === 0) return;

    setLocalParams((prev) =>
      prev.map((p) => ({
        ...p,
        sliderValue: 0,
        value: p.initialValue,
      }))
    );

    emitParameterUpdates(modified.map((p) => ({ name: p.name, value: p.initialValue })));
  };

  const endSliderEdit = () => {
    isEditingRef.current = false;
  };

  if (localParams.length === 0) {
    return (
      <div
        role="status"
        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-3 text-xs text-slate-600 dark:text-slate-300"
      >
        {expressionParamCount > 0 ? (
          <>
            No numeric literal parameters available for sliders ({expressionParamCount} formula-defined parameter
            {expressionParamCount === 1 ? '' : 's'} found — edit expressions directly in the BNGL editor).
          </>
        ) : (
          <>
            No adjustable numeric parameters found in <code className="font-mono">begin parameters</code>. Add a
            numeric parameter (for example, <code className="font-mono">ka 0.01</code>) to use sliders.
          </>
        )}
      </div>
    );
  }

  const hasModifiedSliders = localParams.some((p) => p.sliderValue !== 0);

  return (
    <div className="flex flex-col gap-2 p-3 mt-4 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 rounded-lg" aria-label="Parameter controls">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
          Parameter Sliders (Log Scale)
        </h3>
        {hasModifiedSliders && (
          <button
            type="button"
            onClick={handleResetAll}
            className="text-xs font-medium text-teal-700 hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300 underline"
            title="Restore all sliders to their initial values"
          >
            Reset sliders
          </button>
        )}
      </div>
      <div className="flex flex-col gap-3 max-h-48 overflow-y-auto pr-2" role="region" aria-label="Parameter sliders">
        {localParams.map((param, i) => (
          <div key={`${param.name}-${i}`} className="flex flex-col gap-1">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-200">{param.name}</span>
              <span className="font-mono text-slate-600 dark:text-slate-300">{param.value}</span>
            </div>
            <input
              type="range"
              min={param.initialValue === 0 ? 0 : -1}
              max={1}
              step={0.01}
              value={param.sliderValue}
              onChange={(e) => handleSliderChange(i, parseFloat(e.target.value))}
              onKeyUp={endSliderEdit}
              onBlur={endSliderEdit}
              className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer dark:bg-slate-700 accent-primary-500"
              aria-label={param.name}
            />
            <div className="flex justify-between text-[10px] text-slate-600 dark:text-slate-300 px-1">
              <span>{formatBoundLabel(param.initialValue, 'min')}</span>
              <span>{param.initialValue} (Initial)</span>
              <span>{formatBoundLabel(param.initialValue, 'max')}</span>
            </div>
          </div>
        ))}
      </div>
      {expressionParamCount > 0 && (
        <p className="text-[11px] text-slate-600 dark:text-slate-300">
          {expressionParamCount} formula-defined parameter{expressionParamCount === 1 ? '' : 's'} omitted from sliders — edit expressions directly in code.
        </p>
      )}
    </div>
  );
};
