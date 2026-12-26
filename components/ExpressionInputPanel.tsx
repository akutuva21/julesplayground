import React, { useState, useCallback, useMemo } from 'react';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { CHART_COLORS } from '../src/utils/chartColors';
import { evaluateExpressionText } from '../services/bngl/expressionEval';
import { registerExpressionMath } from '../services/bngl/expressionEvaluatorCache';
import { compileChartMathExpression } from '../src/utils/chartMathCompiler';
import { isSafeObjectKey } from '../services/bngl/safeObjectKey';

export interface CustomExpression {
  id: string;
  name: string;
  expression: string;
  color: string;
  type: 'math' | 'bngl';  // math = computed from observable values, bngl = computed from species patterns
}

export interface ExpressionInputPanelProps {
  expressions: CustomExpression[];
  onExpressionsChange: (expressions: CustomExpression[]) => void;
  observableNames: string[];
  parameterNames?: string[];
  speciesNames?: string[];
  hasSpeciesData?: boolean;  // Whether species-level data is available for BNGL patterns
  onRequestSpeciesData?: () => Promise<void>;
  initialExpanded?: boolean;
}


/**
 * Evaluate a mathematical expression with complex entity names (including BNGL patterns).
 */
export function evaluateExpression(expression: string, variables: Record<string, number>): number | null {
  const variablesMap = new Map<string, number>();
  for (const [name, val] of Object.entries(variables)) {
    variablesMap.set(name, val);
  }

  const result = evaluateExpressionText(expression, variablesMap, new Set());
  return Number.isFinite(result) ? result : null;
}

/**
 * Parse a custom expression line, supporting optional `Name = Expression` assignment
 * without misinterpreting comparison operators (`>=`, `<=`, `==`, `!=`) as assignments.
 */
export function parseCustomExpressionLine(
  line: string,
  fallbackName: string,
): { name: string; expression: string } {
  const trimmedLine = line.trim();
  const assignmentMatch = trimmedLine.match(/^([A-Za-z_][A-Za-z0-9_ ]*)\s*=(?!=)\s*(.+)$/);
  if (assignmentMatch) {
    return {
      name: assignmentMatch[1].trim(),
      expression: assignmentMatch[2].trim(),
    };
  }
  return {
    name: fallbackName.trim(),
    expression: trimmedLine,
  };
}

function buildProbeVariables(
  observableNames: string[],
  parameterNames: string[],
  speciesNames: string[],
  seedOffset: number,
): Record<string, number> {
  const vars = new Map<string, number>();
  vars.set('time', 1.25 + seedOffset * 0.73);
  let idx = 1;
  const assign = (names: string[]) => {
    for (const name of names) {
      if (isSafeObjectKey(name) && !vars.has(name)) {
        // Distinct positive non-integer values prevent accidental A - B === 0 singularities
        vars.set(name, Number((1.37 + idx * 1.19 + seedOffset * 0.61).toFixed(4)));
        idx += 1;
      }
    }
  };
  assign(observableNames);
  assign(parameterNames);
  assign(speciesNames);
  return Object.fromEntries(vars.entries());
}

registerExpressionMath({
  evaluateExpressionText,
  evaluateExpression,
  compileChartMathExpression,
});

export const ExpressionInputPanel: React.FC<ExpressionInputPanelProps> = ({
  expressions,
  onExpressionsChange,
  observableNames,
  parameterNames = [],
  speciesNames = [],
  hasSpeciesData = false,
  onRequestSpeciesData,
  initialExpanded = false,
}) => {
  const [isExpanded, setIsExpanded] = useState(initialExpanded);
  const [newExprName, setNewExprName] = useState('');
  const [newExpr, setNewExpr] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'math' | 'bngl'>('math');
  const [isLoadingSpecies, setIsLoadingSpecies] = useState(false);

  // Autocomplete state
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestionFilter, setSuggestionFilter] = useState('');
  const [cursorPos, setCursorPos] = useState(0);

  const suggestions = useMemo(() => {
    if (!suggestionFilter && !showSuggestions) return [];

    const all = [
      ...observableNames.map(name => ({ name, type: 'observable' })),
      ...parameterNames.map(name => ({ name, type: 'parameter' })),
      ...speciesNames.map(name => ({ name, type: 'species' })),
      { name: 'time', type: 'variable' }
    ];

    return all
      .filter(s => s.name.toLowerCase().includes(suggestionFilter.toLowerCase()))
      .slice(0, 10);
  }, [suggestionFilter, showSuggestions, observableNames, parameterNames, speciesNames]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    const pos = e.target.selectionStart || 0;
    setNewExpr(value);
    setCursorPos(pos);
    if (error) setError(null);

    // Trigger autocomplete after '@' or just by typing characters if in math mode
    const lastWordMatch = value.substring(0, pos).match(/([A-Za-z0-9_()*!.]+?)$/);
    if (lastWordMatch) {
      setSuggestionFilter(lastWordMatch[1]);
      setShowSuggestions(true);
    } else {
      setShowSuggestions(false);
    }
  };

  const applySuggestion = (suggestion: string) => {
    const before = newExpr.substring(0, cursorPos - suggestionFilter.length);
    const after = newExpr.substring(cursorPos);
    setNewExpr(before + suggestion + after);
    setShowSuggestions(false);
  };

  const addExpression = useCallback(async () => {
    const input = newExpr.trim();
    if (!input) {
      setError('Provide an expression.');
      return;
    }

    const validatePatternFn = mode === 'bngl'
      ? (await import('../services/bngl/core/SpeciesGraphParser')).validatePattern
      : null;

    // Split input by newlines to support bulk add
    const lines = input.split('\n').filter(line => line.trim());
    const newExpressions: CustomExpression[] = [...expressions];
    const probeSets = [
      buildProbeVariables(observableNames, parameterNames, speciesNames, 0),
      buildProbeVariables(observableNames, parameterNames, speciesNames, 1),
    ];
    const observableSet = new Set(observableNames);
    const existingNames = new Set(expressions.map((e) => e.name));

    let addedCount = 0;
    let lastError: string | null = null;

    for (const line of lines) {
      const { name, expression } = parseCustomExpressionLine(line, newExprName);

      if (!name) {
        lastError = `Missing name for expression "${expression}". Enter a name in the Name field or write "Name = ${expression}".`;
        continue;
      }

      if (name === 'time') {
        lastError = 'Name "time" is reserved for the simulation time axis. Choose a different name.';
        continue;
      }

      if (observableSet.has(name)) {
        lastError = `Name "${name}" is already used by a model observable. Choose a distinct name.`;
        continue;
      }

      if (existingNames.has(name)) {
        lastError = `A custom expression named "${name}" already exists. Choose a unique name.`;
        continue;
      }

      if (!expression) {
        lastError = `Missing expression for name: ${name}`;
        continue;
      }

      if (mode === 'math') {
        const testResult = probeSets
          .map((vars) => evaluateExpression(expression, vars))
          .find((val) => val !== null);
        if (testResult === undefined) {
          lastError = `Invalid math expression: ${expression}`;
          continue;
        }
      } else {
        const validationError = validatePatternFn?.(expression);
        if (validationError) {
          lastError = `Invalid BNGL pattern "${expression}": ${validationError}`;
          continue;
        }
      }

      const newId = `expr_${Date.now()}_${addedCount}`;
      const colorIndex = (newExpressions.length + observableNames.length) % CHART_COLORS.length;

      newExpressions.push({
        id: newId,
        name,
        expression,
        color: CHART_COLORS[colorIndex],
        type: mode,
      });
      existingNames.add(name);
      addedCount++;
    }

    if (addedCount > 0) {
      onExpressionsChange(newExpressions);
      setNewExprName('');
      setNewExpr('');
      setError(lastError); // Show any partial errors
    } else if (lastError) {
      setError(lastError);
    }
  }, [newExprName, newExpr, observableNames, parameterNames, speciesNames, expressions, onExpressionsChange, mode]);

  const removeExpression = useCallback((id: string) => {
    onExpressionsChange(expressions.filter((e) => e.id !== id));
  }, [expressions, onExpressionsChange]);

  return (
    <div className="border-t border-slate-200 dark:border-slate-700 dark:border-slate-700 pt-3 mt-3">
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        aria-expanded={isExpanded}
        aria-controls="custom-expressions-panel"
        aria-label="Toggle custom expressions panel"
        className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400 hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 rounded"
      >
        <span className={`transform transition-transform ${isExpanded ? 'rotate-90' : ''}`}>▶</span>
        <span className="font-medium">Custom Expressions</span>
        {expressions.length > 0 && (
          <span className="bg-primary/10 text-primary px-2 py-0.5 rounded-full text-xs">
            {expressions.length}
          </span>
        )}
      </button>

      {isExpanded && (
        <div id="custom-expressions-panel" className="mt-3 space-y-3 pl-4">
          {/* Mode toggle */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">Mode:</span>
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 dark:border-slate-700 text-xs">
              <button
                onClick={() => {
                  setMode('math');
                  if (error) setError(null);
                }}
                aria-pressed={mode === 'math'}
                aria-label="Set mode to math"
                className={`px-2.5 py-1 rounded-l-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:z-10 ${mode === 'math'
                    ? 'bg-primary text-white'
                    : 'bg-white dark:bg-slate-900 dark:bg-slate-800 hover:bg-slate-50 dark:bg-slate-900/50 dark:hover:bg-slate-700'
                  }`}
              >
                Math
              </button>
              <button
                onClick={() => {
                  setMode('bngl');
                  if (error) setError(null);
                }}
                disabled={!hasSpeciesData}
                title={hasSpeciesData ? 'Define observable using BNGL pattern' : 'Requires species-level simulation data'}
                aria-label="Set mode to BNGL pattern"
                aria-pressed={mode === 'bngl'}
                className={`px-2.5 py-1 rounded-r-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:z-10 ${mode === 'bngl'
                    ? 'bg-primary text-white'
                    : 'bg-white dark:bg-slate-900 dark:bg-slate-800 hover:bg-slate-50 dark:bg-slate-900/50 dark:hover:bg-slate-700'
                  } ${!hasSpeciesData ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                BNGL Pattern
              </button>
            </div>
            {!hasSpeciesData && onRequestSpeciesData && (
              <button
                type="button"
                disabled={isLoadingSpecies}
                onClick={() => {
                  setIsLoadingSpecies(true);
                  setError(null);
                  void onRequestSpeciesData()
                    .catch((cause) => setError(cause instanceof Error ? cause.message : String(cause)))
                    .finally(() => setIsLoadingSpecies(false));
                }}
                className="rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-wait dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                {isLoadingSpecies ? 'Loading species…' : 'Load species trajectories'}
              </button>
            )}
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            {mode === 'math' ? (
              <>
                Compute from observables: {' '}
                {observableNames.slice(0, 3).map((n, i) => (
                  <code key={n} className="bg-slate-100 dark:bg-slate-800/50 dark:bg-slate-700 text-slate-700 dark:text-slate-200 px-1 rounded text-xs">
                    {n}{i < 2 && observableNames.length > i + 1 ? ', ' : ''}
                  </code>
                ))}
                {observableNames.length > 3 && '...'}
              </>
            ) : (
              <>Define a BNGL observable pattern like <code className="bg-slate-100 dark:bg-slate-800/50 dark:bg-slate-700 text-slate-700 dark:text-slate-200 px-1 rounded">A(b!+)</code> or <code className="bg-slate-100 dark:bg-slate-800/50 dark:bg-slate-700 text-slate-700 dark:text-slate-200 px-1 rounded">A.B</code></>
            )}
          </p>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[7rem_minmax(0,1fr)_auto] sm:items-end">
            <Input
              value={newExprName}
              onChange={(e) => {
                setNewExprName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Name"
              aria-label="Expression name"
              className="w-full text-sm"
            />
            <div className="relative min-w-0">
              <Input
                value={newExpr}
                onChange={handleInputChange}
                onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
                placeholder={mode === 'math' ? 'e.g., A / (A + B)' : 'e.g., A(b!+)'}
                aria-label="Expression pattern or formula"
                aria-invalid={error ? 'true' : undefined}
                className="w-full text-sm"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') addExpression();
                  if (e.key === 'Escape') setShowSuggestions(false);
                }}
              />

              {showSuggestions && suggestions.length > 0 && (
                <div className="absolute bottom-full left-0 w-full mb-1 bg-white dark:bg-slate-900 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 dark:border-slate-700 rounded-md shadow-lg z-50 max-h-48 overflow-y-auto">
                  {suggestions.map((s, i) => (
                    <button
                      key={i}
                      onClick={() => applySuggestion(s.name)}
                      aria-label={`Apply suggestion ${s.name}`}
                      className="w-full text-left px-3 py-1.5 text-xs hover:bg-slate-50 dark:bg-slate-900/50 dark:hover:bg-slate-700 flex items-center justify-between border-b border-slate-50 dark:border-slate-700 last:border-0"
                    >
                      <span className="font-mono truncate mr-2">{s.name}</span>
                      <span className="text-[10px] uppercase text-slate-600 dark:text-slate-300 font-bold shrink-0">{s.type}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <Button onClick={addExpression} className="w-full text-sm py-1 px-3 sm:w-auto">Add</Button>
          </div>

          {error && (
            <div role="alert" className="text-xs text-red-700 dark:text-red-400">{error}</div>
          )}

          {expressions.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {expressions.map((expr) => (
                <div
                  key={expr.id}
                  className="flex items-center gap-1.5 px-2 py-1 rounded-full text-xs border"
                  style={{ borderColor: expr.color, backgroundColor: `${expr.color}15` }}
                >
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: expr.color }} />
                  <span className="font-medium">{expr.name}</span>
                  <span className="text-slate-600 dark:text-slate-300">
                    {expr.type === 'bngl' && '📦 '}
                    = {expr.expression}
                  </span>
                  <button
                    onClick={() => removeExpression(expr.id)}
                    className="ml-1 text-slate-600 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400"
                    aria-label={`Remove expression ${expr.name}`}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
