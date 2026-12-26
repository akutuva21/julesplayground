
import React, { useMemo, useState } from 'react';
import { BNGLModel, SimulationResults } from '../../types';
import { ResultsChart } from '../ResultsChart';
import { buildRegulatoryInsights } from '../../services/visualization/regulatoryInsights';
import { classifyRuleChanges } from '../../services/ruleAnalysis/ruleChangeClassifier';
import type { RuleChangeSummary } from '../../services/ruleAnalysis/ruleChangeTypes';
import { RuleChangeBadges, renderHumanSummary } from '../RuleChangeBadges';
import { getRuleId } from '../../services/ruleIdentity';

interface RulesTabProps {
  model: BNGLModel | null;
  results: SimulationResults | null;
  selectedRuleId?: string | null;
  onSelectRule?: (ruleId: string) => void;
  simulationMethod?: 'ode' | 'ssa' | 'pla' | 'psa' | 'nf' | 'nfsim';
}

// For unnamed rules (or parser-generated names like _R1), show the 1-indexed number
const getRuleLabel = (rule: { name?: string }, index: number): string => {
  const name = rule.name;
  if (!name) return `${index + 1}`;
  // If name matches _R followed by digits, extract just the number
  const match = name.match(/^_R(\d+)$/);
  if (match) return match[1];
  return name;
};

export const RulesTab: React.FC<RulesTabProps> = ({ model, results, selectedRuleId, onSelectRule, simulationMethod }) => {
  const [selectedAtomId, setSelectedAtomId] = useState<string | null>(null);
  const [overlaySpecies, setOverlaySpecies] = useState<Set<string>>(() =>
    results ? new Set(results.headers.filter((header) => header !== 'time')) : new Set(),
  );
  const [prevResults, setPrevResults] = useState<SimulationResults | null>(results);

  if (results !== prevResults) {
    setPrevResults(results);
    setOverlaySpecies(
      results ? new Set(results.headers.filter((header) => header !== 'time')) : new Set(),
    );
  }

  const insights = useMemo(() => buildRegulatoryInsights(model), [model]);
  const reactionRules = useMemo(() => model?.reactionRules ?? [], [model]);

  const ruleClassifications = useMemo(() => {
    if (!model) {
      return {} as Record<string, RuleChangeSummary>;
    }
    return reactionRules.reduce((acc, rule, index) => {
      const ruleId = getRuleId(rule, index);
      const ruleName = getRuleLabel(rule, index);
      try {
        acc[ruleId] = classifyRuleChanges(rule, { ruleId, ruleName });
      } catch (error) {
        console.warn('Failed to classify rule', ruleId, error);
      }
      return acc;
    }, {} as Record<string, RuleChangeSummary>);
  }, [model, reactionRules]);

  const effectiveRuleId = useMemo(() => {
    if (reactionRules.length === 0) return null;
    if (selectedRuleId && reactionRules.some((r, i) => getRuleId(r, i) === selectedRuleId)) {
      return selectedRuleId;
    }
    return getRuleId(reactionRules[0], 0);
  }, [reactionRules, selectedRuleId]);

  const effectiveAtomId = useMemo(() => {
    if (!insights || !effectiveRuleId) return null;
    const impact = insights.ruleImpacts[effectiveRuleId];
    if (!impact) return null;
    const priority = [...impact.produces, ...impact.modifies, ...impact.consumes];
    if (priority.length === 0) return null;
    if (selectedAtomId && priority.includes(selectedAtomId)) {
      return selectedAtomId;
    }
    return priority[0];
  }, [insights, effectiveRuleId, selectedAtomId]);

  const atomObservables = useMemo(() => {
    if (!insights || !effectiveAtomId) {
      return [] as string[];
    }
    return insights.atomToObservables[effectiveAtomId] ?? [];
  }, [insights, effectiveAtomId]);

  const highlightedSeries = useMemo(
    () => (results ? atomObservables : []),
    [results, atomObservables],
  );

  const effectiveOverlaySpecies = useMemo(() => {
    if (!results) return new Set<string>();
    const valid = new Set(Array.from(overlaySpecies).filter((name) => name !== 'time' && results.headers.includes(name)));
    atomObservables.forEach((observable) => {
      if (results.headers.includes(observable)) {
        valid.add(observable);
      }
    });
    return valid;
  }, [results, overlaySpecies, atomObservables]);

  const selectedRuleImpact = effectiveRuleId && insights ? insights.ruleImpacts[effectiveRuleId] : null;
  const selectedRuleClassification = effectiveRuleId ? ruleClassifications[effectiveRuleId] : null;
  const selectedRuleComment = effectiveRuleId && model ? reactionRules.find((r, i) => getRuleId(r, i) === effectiveRuleId)?.comment : null;
  const selectedAtomMeta = effectiveAtomId && insights ? insights.atomMetadata[effectiveAtomId] : null;
  const atomSpecies = effectiveAtomId && insights ? insights.atomToSpecies[effectiveAtomId] ?? [] : [];
  const atomUsage = effectiveAtomId && insights ? insights.atomRuleUsage[effectiveAtomId] : undefined;

  if (!model) {
    return <div className="text-slate-500 dark:text-slate-400">Parse a model to inspect rules.</div>;
  }

  if (reactionRules.length === 0) {
    return <div className="text-slate-500 dark:text-slate-400">This model has no reaction rules.</div>;
  }

  const renderAtomList = (atoms: string[], label: string, accent: string) => (
    <div>
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</div>
      <div className="mt-1 flex flex-wrap gap-2">
        {atoms.map((atom) => (
          <button
            key={atom}
            type="button"
            onClick={() => setSelectedAtomId(atom)}
            className={`rounded-full border px-3 py-1 text-xs transition-colors ${effectiveAtomId === atom
              ? `${accent} border-transparent text-white`
              : 'border-slate-200 dark:border-slate-700 bg-white text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:border-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
              }`}
          >
            {insights?.atomMetadata[atom]?.label ?? atom}
          </button>
        ))}
        {atoms.length === 0 && <span className="text-xs text-slate-400">—</span>}
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      {/* Rule Selector - Horizontal Top Bar */}
      <div className="flex items-center gap-3 shrink-0 bg-slate-50/50 dark:bg-slate-900/30 p-2 rounded-lg border border-slate-100 dark:border-slate-800">
        <label htmlFor="rules-select" className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider shrink-0">
          Rule:
        </label>
        <select
          id="rules-select"
          value={effectiveRuleId || ''}
          onChange={(e) => onSelectRule?.(e.target.value)}
          className="flex-1 max-w-md px-3 py-1.5 text-sm border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
        >
          <option value="" disabled>Select a rule ({reactionRules.length} available)</option>
          {reactionRules.map((rule, index) => {
            const id = getRuleId(rule, index);
            const label = getRuleLabel(rule, index);
            // Build reaction representation from reactants/products if reactionString not available
            const reactionDisplay = rule.reactionString
              || `${rule.reactants.join(' + ')} → ${rule.products.join(' + ')}`;
            return (
              <option key={id} value={id}>
                {label} — {reactionDisplay}
              </option>
            );
          })}
        </select>
        {effectiveRuleId && (
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {(() => {
              const rule = reactionRules.find((r, i) => getRuleId(r, i) === effectiveRuleId);
              if (!rule) return '';
              return rule.reactionString || `${rule.reactants.join(' + ')} → ${rule.products.join(' + ')}`;
            })()}
          </span>
        )}
      </div>

      {/* Main Content Area - Full Width */}
      <div className="flex flex-col gap-4">
        <section className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm">
          <div className="flex flex-col gap-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                {selectedRuleImpact ? selectedRuleImpact.label : 'Select a rule'}
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Follow how a rule manipulates structural atoms, then inspect their time courses.
              </p>
              {selectedRuleClassification && (
                <div className="mt-2 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-2 text-xs text-slate-600 dark:text-slate-300">
                  <RuleChangeBadges summary={selectedRuleClassification} size="xs" />
                  <p className="mt-1 text-[11px] leading-4 text-slate-600 dark:text-slate-300">
                    {renderHumanSummary(selectedRuleClassification)}
                  </p>
                </div>
              )}
              {selectedRuleComment && (
                <div className="mt-2 text-xs italic text-slate-500 dark:text-slate-400">{selectedRuleComment}</div>
              )}
            </div>
          </div>

          {selectedRuleImpact && (
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              {renderAtomList(selectedRuleImpact.produces, 'Produces', 'bg-emerald-500')}
              {renderAtomList(selectedRuleImpact.modifies, 'Context', 'bg-sky-500')}
              {renderAtomList(selectedRuleImpact.consumes, 'Consumes', 'bg-amber-500')}
            </div>
          )}

          {selectedAtomMeta && (
            <div className="mt-4 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-3 text-xs">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="font-semibold text-slate-700 dark:text-slate-200">Focused atom:</span>
                <span className="rounded bg-sky-100 px-2 py-0.5 font-mono text-[11px] text-sky-700 dark:bg-sky-900/40 dark:text-sky-200">
                  {selectedAtomMeta.label}
                </span>
                {atomSpecies.length > 0 && (
                  <span className="text-slate-500 dark:text-slate-400">Seen in {atomSpecies.length} species</span>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-600 dark:text-slate-300">
                {atomObservables.length > 0 ? (
                  <span>
                    Linked observables:{' '}
                    {atomObservables.map((obs) => (
                      <span key={obs} className="ml-1 rounded bg-indigo-100 px-2 py-0.5 font-medium text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-200">
                        {obs}
                      </span>
                    ))}
                  </span>
                ) : (
                  <span>No observables track this atom yet.</span>
                )}
                {atomUsage && (
                  <span>
                    Influenced by rules:{' '}
                    {[...atomUsage.produces, ...atomUsage.modifies, ...atomUsage.consumes]
                      .slice(0, 6)
                      .map((ruleId) => (
                        <button
                          key={ruleId}
                          type="button"
                          onClick={() => onSelectRule?.(ruleId)}
                          className="ml-1 rounded border border-slate-300 dark:border-slate-600 px-2 py-0.5 font-medium text-slate-600 dark:text-slate-400 hover:border-slate-400 dark:text-slate-200 dark:hover:border-slate-500"
                        >
                          {insights?.ruleImpacts[ruleId]?.label ?? ruleId}
                        </button>
                      ))}
                  </span>
                )}
              </div>
            </div>
          )}
        </section>

        <section className="p-4 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700 h-[600px]">
          {results ? (
            <ResultsChart
              results={results}
              model={model}
              isNFsim={simulationMethod === 'nf'}
              visibleSpecies={effectiveOverlaySpecies}
              onVisibleSpeciesChange={setOverlaySpecies}
              highlightedSeries={highlightedSeries}
            />
          ) : (
            <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-300 dark:border-slate-600 text-sm text-slate-500 dark:text-slate-400 dark:border-slate-700 dark:text-slate-400">
              Run a simulation to enable the time-course overlay.
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
