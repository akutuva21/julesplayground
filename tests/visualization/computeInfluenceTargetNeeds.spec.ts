/**
 * Regression: the local (structural) influence graph ignored what a target rule
 * consumes as part of its own reaction center, and never matched component-less
 * molecules (`A()`), so simple synthesis/degradation and bind/unbind models
 * produced an influence graph with no edges at all.
 */
import { describe, expect, it } from 'vitest';
import { buildRuleOverlays } from '../../services/visualization/buildRuleOverlays';
import { computeInfluenceGraph } from '../../services/visualization/computeInfluence';
import type { ReactionRule } from '../../types';

const rule = (name: string, reactants: string[], products: string[], isBidirectional = false): ReactionRule =>
  ({ name, reactants, products, rate: 'k', isBidirectional }) as ReactionRule;

function edgeBetween(rules: ReactionRule[], source: string, target: string) {
  const graph = computeInfluenceGraph(buildRuleOverlays(rules), rules);
  const s = graph.nodes.findIndex((n) => n.ruleName === source);
  const t = graph.nodes.findIndex((n) => n.ruleName === target);
  return graph.edges.find((e) => e.sourceRuleIndex === s && e.targetRuleIndex === t);
}

describe('computeInfluenceGraph target needs', () => {
  it('links synthesis, conversion and degradation of component-less molecules', () => {
    const rules = [
      rule('Syn', ['0'], ['A()']),
      rule('Bind', ['A()', 'B()'], ['C()']),
      rule('Deg', ['C()'], ['0']),
    ];
    expect(edgeBetween(rules, 'Syn', 'Bind')?.activation).toBe(1);
    expect(edgeBetween(rules, 'Bind', 'Deg')?.activation).toBe(1);
  });

  it('marks degradation of a component-less catalyst as inhibiting the rule it catalyses', () => {
    const rules = [
      rule('SynL', ['0'], ['L()']),
      rule('Cat', ['L()', 'R(x~U)'], ['L()', 'R(x~P)']),
      rule('DegL', ['L()'], ['0']),
    ];
    expect(edgeBetween(rules, 'SynL', 'Cat')?.activation).toBe(1);
    expect(edgeBetween(rules, 'DegL', 'Cat')?.inhibition).toBe(1);
    // Synthesis feeds degradation even though Deg removes L as its own center.
    expect(edgeBetween(rules, 'SynL', 'DegL')?.activation).toBe(1);
  });

  it('treats a bond created by one rule and broken by another as definite activation', () => {
    const rules = [
      rule('Bind', ['A(b)', 'B(a)'], ['A(b!1).B(a!1)']),
      rule('Unbind', ['A(b!1).B(a!1)'], ['A(b)', 'B(a)']),
      rule('Strip', ['A(b!1).B(a!1)'], ['A(b)', 'B(a)']),
    ];
    expect(edgeBetween(rules, 'Bind', 'Unbind')?.activation).toBe(1);
    // A competing unbinding rule destroys the bond Unbind consumes.
    expect(edgeBetween(rules, 'Strip', 'Unbind')?.inhibition).toBe(1);
  });

  it('gives the forward binding of a reversible rule a definite edge to its reverse', () => {
    const rules = [rule('Rev', ['A(b)', 'B(a)'], ['A(b!1).B(a!1)'], true)];
    expect(edgeBetween(rules, 'Rev', 'Rev (rev)')?.activation).toBe(1);
  });
});
