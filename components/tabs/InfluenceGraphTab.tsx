import React, { useEffect, useMemo, useState } from 'react';
import { BNGLModel } from '../../types';
import type { InfluenceEdge, InfluenceGraphData } from '../../services/visualization/influenceGraph';
import { InfluenceGraphViewer } from '../InfluenceGraphViewer';
import { LoadingSpinner } from '../ui/LoadingSpinner';
import { bnglService } from '../../services/bnglService';
import { getRegisteredModelSource } from '../../services/modelSourceRegistry';

interface InfluenceGraphTabProps {
  model: BNGLModel | null;
  bnglCode?: string;
}

interface RawBng3InfluencePayload {
  nodes?: Array<{ id: number; label?: string }>;
  edges?: Array<{
    sourceRule?: number;
    targetRule?: number;
    source?: number;
    target?: number;
    mediatingSpecies?: string;
  }>;
}

function parseBng3InfluenceGraph(
  text: string,
  reactionRules: NonNullable<BNGLModel['reactionRules']>,
): InfluenceGraphData | null {
  if (!text.trim()) return null;
  const raw = JSON.parse(text) as RawBng3InfluencePayload;
  if (!Array.isArray(raw?.nodes) || !Array.isArray(raw?.edges) || raw.nodes.length === 0) {
    return null;
  }

  const nodes = raw.nodes.map((n, idx) => {
    const ruleIndex = Number(n.id ?? idx);
    const rule = reactionRules[ruleIndex];
    const expr = rule
      ? `${(rule.reactants ?? []).join(' + ') || '0'} -> ${(rule.products ?? []).join(' + ') || '0'}`
      : String(n.label ?? `Rule_${ruleIndex + 1}`);
    return {
      ruleIndex,
      ruleName: String(n.label ?? rule?.name ?? `Rule_${ruleIndex + 1}`),
      ruleExpression: expr,
    };
  });

  const grouped = new Map<string, InfluenceEdge>();
  for (const e of raw.edges) {
    const sourceRuleIndex = Number(e.sourceRule ?? e.source ?? 0);
    const targetRuleIndex = Number(e.targetRule ?? e.target ?? 0);
    const key = `${sourceRuleIndex}->${targetRuleIndex}`;
    const reason = e.mediatingSpecies ? `Mediating species: ${e.mediatingSpecies}` : 'Rule influence';
    const existing = grouped.get(key);
    if (existing) {
      if (!existing.reasons.includes(reason)) existing.reasons.push(reason);
    } else {
      grouped.set(key, {
        sourceRuleIndex,
        targetRuleIndex,
        activation: 1,
        inhibition: -1,
        reasons: [reason],
      });
    }
  }

  return { nodes, edges: Array.from(grouped.values()) };
}

export const InfluenceGraphTab: React.FC<InfluenceGraphTabProps> = ({ model, bnglCode }) => {
  const reactionRules = useMemo(() => model?.reactionRules ?? [], [model?.reactionRules]);

  const bng3Source = useMemo(() => {
    if (!model || reactionRules.length === 0) return null;
    if (typeof Worker === 'undefined' || typeof bnglService?.exportText !== 'function') {
      return null;
    }
    return bnglCode || getRegisteredModelSource(model) || null;
  }, [model, bnglCode, reactionRules.length]);

  const requestKey = useMemo(() => {
    if (!model || !bng3Source) return null;
    return `${model.name ?? ''}:${bng3Source.length}:${reactionRules.length}`;
  }, [model, bng3Source, reactionRules.length]);

  const [bng3State, setBng3State] = useState<{
    key: string;
    data: InfluenceGraphData | null;
  } | null>(null);

  useEffect(() => {
    if (!requestKey || !bng3Source) return;
    let cancelled = false;
    void bnglService
      .exportText('rinf', { outputFormat: 'json', description: 'BNG3 Rule Influence Graph' }, bng3Source)
      .then(({ text }) => {
        if (cancelled) return;
        let parsed: InfluenceGraphData | null;
        try {
          parsed = parseBng3InfluenceGraph(text, reactionRules);
        } catch {
          parsed = null;
        }
        setBng3State({ key: requestKey, data: parsed });
      })
      .catch(() => {
        if (!cancelled) {
          setBng3State({ key: requestKey, data: null });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [requestKey, bng3Source, reactionRules]);

  const bng3Resolved = Boolean(requestKey && bng3State?.key === requestKey);
  const isBng3Pending = Boolean(requestKey) && !bng3Resolved;
  const bng3Data = bng3Resolved ? bng3State!.data : null;

  const needsLocalFallback = Boolean(model) && reactionRules.length > 0 && !isBng3Pending && !bng3Data;
  const localKey = needsLocalFallback && model ? `${model.name ?? ''}:${reactionRules.length}` : null;

  const [localState, setLocalState] = useState<{
    key: string;
    data: InfluenceGraphData;
  } | null>(null);

  useEffect(() => {
    if (!localKey || !needsLocalFallback) return;
    let cancelled = false;
    void Promise.all([
      import('../../services/visualization/buildRuleOverlays'),
      import('../../services/visualization/computeInfluence'),
    ])
      .then(([{ buildRuleOverlays }, { computeInfluenceGraph }]) => {
        if (cancelled) return;
        const overlays = buildRuleOverlays(reactionRules);
        setLocalState({
          key: localKey,
          data: computeInfluenceGraph(overlays, reactionRules),
        });
      })
      .catch(() => {
        if (!cancelled) {
          setLocalState({ key: localKey, data: { nodes: [], edges: [] } });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [localKey, needsLocalFallback, reactionRules]);

  const localResolved = Boolean(localKey && localState?.key === localKey);
  const isPending = isBng3Pending || (needsLocalFallback && !localResolved);

  const graphData: InfluenceGraphData = bng3Data ?? (localResolved ? localState!.data : { nodes: [], edges: [] });

  if (!model || reactionRules.length === 0) {
    return (
      <div className="flex items-center justify-center h-full text-slate-600 dark:text-slate-300">
        No influence data. Parse a model with rules to generate the influence graph.
      </div>
    );
  }

  if (isPending) {
    return (
      <div className="flex h-full flex-col items-center justify-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg min-h-[500px]">
        <LoadingSpinner className="w-8 h-8 text-[#0ea5e9]" />
        <span className="mt-3 text-sm font-medium text-slate-600 dark:text-slate-300">Computing Influence Graph...</span>
      </div>
    );
  }

  return <InfluenceGraphViewer graphData={graphData} />;
};
