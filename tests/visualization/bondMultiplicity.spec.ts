/**
 * Regression: a rule that adds or removes a second bond of a bond type already
 * present on that side (FceRI-style receptor crosslinking) must still report the
 * bind/unbind in the compact rule and in the contact-map rule overlay.
 */
import { describe, expect, it } from 'vitest';
import { buildCompactRule } from '../../services/visualization/compactRuleBuilder';
import { buildRuleOverlays } from '../../services/visualization/buildRuleOverlays';
import type { ReactionRule } from '../../types';

const crosslink: ReactionRule = {
  name: 'crosslink',
  reactants: ['Lig(l!1,l).Rec(a!1)', 'Rec(a)'],
  products: ['Lig(l!1,l!2).Rec(a!1).Rec(a!2)'],
  rate: 'kp2',
  isBidirectional: false,
};

const uncrosslink: ReactionRule = {
  ...crosslink,
  name: 'uncrosslink',
  reactants: crosslink.products,
  products: crosslink.reactants,
};

describe('bond multiplicity in rule visualizations', () => {
  it('compact rule reports binding a second same-type bond', () => {
    const ops = buildCompactRule(crosslink).operations;
    expect(ops.filter(op => op.type === 'bind')).toHaveLength(1);
    expect(ops.filter(op => op.type === 'unbind')).toHaveLength(0);
  });

  it('compact rule reports unbinding one of two same-type bonds', () => {
    const ops = buildCompactRule(uncrosslink).operations;
    expect(ops.filter(op => op.type === 'unbind')).toHaveLength(1);
    expect(ops.filter(op => op.type === 'bind')).toHaveLength(0);
  });

  it('rule overlay puts the added/removed same-type bond in the reaction center', () => {
    const [forward, reverse] = buildRuleOverlays([crosslink, uncrosslink]);
    expect(forward.center.bondsAdded).toHaveLength(1);
    expect(forward.center.bondsAdded[0]).toEqual(expect.arrayContaining(['Lig.l', 'Rec.a']));
    expect(forward.center.bondsRemoved).toHaveLength(0);
    expect(reverse.center.bondsRemoved).toHaveLength(1);
    expect(reverse.center.bondsAdded).toHaveLength(0);
  });
});
