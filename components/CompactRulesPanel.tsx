import React, { useMemo } from 'react';
import type { ReactionRule } from '../types';
import { CompactRuleVisualization } from './CompactRuleVisualization';
import { buildCompactRule } from '../services/visualization/compactRuleBuilder';
import type { RuleChangeSummary } from '../services/ruleAnalysis/ruleChangeTypes';

interface CompactRuleEntry {
  id: string;
  displayName: string;
  rule: ReactionRule;
  classification: RuleChangeSummary | null;
}

interface CompactRulesPanelProps {
  rules: CompactRuleEntry[];
  selectedRuleId?: string | null;
  onSelectRule?: (ruleId: string) => void;
}

export const CompactRulesPanel: React.FC<CompactRulesPanelProps> = ({
  rules,
  selectedRuleId,
  onSelectRule,
}) => {
  const compactRules = useMemo(
    () =>
      rules.map((entry) => ({
        id: entry.id,
        displayName: entry.displayName,
        classification: entry.classification,
        compact: buildCompactRule(entry.rule, entry.displayName),
      })),
    [rules],
  );

  return (
    <div className="max-h-[60vh] space-y-4 overflow-y-auto pr-2">
      {compactRules.map((entry) => (
        <CompactRuleVisualization
          key={entry.id}
          rule={entry.compact}
          ruleId={entry.id}
          displayName={entry.displayName}
          isSelected={entry.id === selectedRuleId}
          onSelect={onSelectRule}
          classification={entry.classification}
        />
      ))}
    </div>
  );
};
