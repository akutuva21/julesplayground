import React, { useEffect, useMemo, useState } from 'react';
import { BNGLModel } from '../../types';
import type { AtomRuleGraph } from '../../types/visualization';
import { ARGraphViewer } from '../ARGraphViewer';
import { LoadingSpinner } from '../ui/LoadingSpinner';
import { bnglService } from '../../services/bnglService';
import { getRegisteredModelSource } from '../../services/modelSourceRegistry';

interface RegulatoryTabProps {
  model: BNGLModel | null;
  selectedRuleId?: string | null;
  onSelectRule?: (ruleId: string | null) => void;
  /**
   * Value forwarded to internal ARGraphViewer to force a fit when changed.
   */
  forceFitTrigger?: any;
}


export const RegulatoryTab: React.FC<RegulatoryTabProps> = ({ model, selectedRuleId, onSelectRule, forceFitTrigger }) => {
  const [bng3State, setBng3State] = useState<{
    model: BNGLModel;
    arGraph: AtomRuleGraph | null;
    error: string | null;
  } | null>(null);

  const bng3Source = useMemo(() => {
    if (!model || typeof Worker === 'undefined' || typeof bnglService?.exportText !== 'function') {
      return null;
    }
    return getRegisteredModelSource(model) ?? null;
  }, [model]);

  useEffect(() => {
    if (!model || !bng3Source) {
      return;
    }
    let cancelled = false;
    void bnglService
      .exportText('regulatory', { outputFormat: 'json', description: 'BNG3 Regulatory Graph' }, bng3Source)
      .then(({ text }) => {
        if (cancelled) return;
        if (!text.trim()) {
          setBng3State({ model, arGraph: null, error: null });
          return;
        }
        const raw = JSON.parse(text) as {
          nodes?: Array<{ id: string; label?: string; type?: string }>;
          edges?: Array<{ source: string; target: string; effect?: number; label?: string }>;
        };
        if (!Array.isArray(raw?.nodes) || !Array.isArray(raw?.edges)) {
          setBng3State({ model, arGraph: null, error: null });
          return;
        }
        setBng3State({
          model,
          arGraph: {
            nodes: raw.nodes.map((n) => ({
              id: String(n.id),
              type: n.type === 'rule' ? 'rule' : 'atom',
              label: String(n.label ?? n.id),
            })),
            edges: raw.edges.map((e) => ({
              from: String(e.source),
              to: String(e.target),
              edgeType: (e.effect ?? 0) >= 0 ? 'produces' : 'consumes',
            })),
          },
          error: null,
        });
      })
      .catch((err) => {
        if (!cancelled) {
          setBng3State({
            model,
            arGraph: null,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [model, bng3Source]);

  const bng3ResolvedForModel = Boolean(bng3State && bng3State.model === model);
  const isBng3Pending = Boolean(bng3Source) && !bng3ResolvedForModel;
  const bng3RegGraph = bng3ResolvedForModel ? bng3State!.arGraph : null;
  const bng3Error = bng3ResolvedForModel ? bng3State!.error : null;

  const needsLocalFallback = Boolean(model) && (model?.reactionRules?.length ?? 0) > 0 && !isBng3Pending && !bng3RegGraph;
  const [localState, setLocalState] = useState<{
    model: BNGLModel;
    arGraph: AtomRuleGraph;
  } | null>(null);

  useEffect(() => {
    if (!needsLocalFallback || !model) {
      return;
    }
    let cancelled = false;
    void Promise.all([
      import('../../services/visualization/arGraphBuilder'),
      import('../../services/ruleIdentity'),
    ]).then(([{ buildAtomRuleGraph }, { getRuleId, getRuleLabel }]) => {
      if (cancelled) return;
      const reactionRules = model.reactionRules ?? [];
      const built = buildAtomRuleGraph(reactionRules, {
        getRuleId,
        getRuleLabel,
        observables: model.observables.map(o => ({ name: o.name, pattern: o.pattern })),
        functions: model.functions?.map(f => ({ name: f.name, expression: f.expression })),
        includeRateLawDeps: false,  // we don't show parameters like ka/kd in regulatory view
        atomization: 'bng2',        // strict BNG2 atomic-pattern parity
      });
      setLocalState({ model, arGraph: built });
    });
    return () => {
      cancelled = true;
    };
  }, [needsLocalFallback, model]);

  const localResolvedForModel = Boolean(localState && localState.model === model);
  const isGraphPending = isBng3Pending || (needsLocalFallback && !localResolvedForModel);
  const arGraph: AtomRuleGraph = bng3RegGraph ?? (localResolvedForModel ? localState!.arGraph : { nodes: [], edges: [] });

  if (!model) {
    return <div className="text-slate-500 dark:text-slate-400">Parse a model to inspect regulatory structure.</div>;
  }

  if ((model.reactionRules ?? []).length === 0) {
    return <div className="text-slate-500 dark:text-slate-400">This model has no reaction rules to analyse.</div>;
  }

  return (
    <div className="flex flex-col h-full gap-2">
      {bng3Error && (
        <div className="text-xs text-red-700 bg-red-50 dark:text-red-200 dark:bg-red-900/30 border border-red-200 dark:border-red-800 rounded px-3 py-2" role="alert">
          BNG3 regulatory graph failed: {bng3Error}
        </div>
      )}
      {isGraphPending ? (
        <div className="flex h-full flex-col items-center justify-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg min-h-[500px]">
          <LoadingSpinner className="w-8 h-8 text-[#0ea5e9]" />
          <span className="mt-3 text-sm font-medium text-slate-600 dark:text-slate-300">Computing Regulatory Graph...</span>
        </div>
      ) : arGraph.nodes.length > 0 ? (
        <ARGraphViewer arGraph={arGraph} selectedRuleId={selectedRuleId} onSelectRule={onSelectRule} forceFitTrigger={forceFitTrigger} />
      ) : (
        <div className="flex h-full items-center justify-center text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg min-h-[500px]">
          No graph nodes generated. Check if rules are parsed correctly.
        </div>
      )}
    </div>
  );
};
