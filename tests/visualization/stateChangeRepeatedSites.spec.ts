/**
 * Regression: molecules with repeated (symmetric) component names, e.g.
 * R(Y~0~P,Y~0~P), must report state changes on any copy of the site, not only
 * the last one.
 */
import { describe, expect, it } from 'vitest';
import { buildCompactRule } from '../../services/visualization/compactRuleBuilder';
import { buildRuleOverlays } from '../../services/visualization/buildRuleOverlays';
import type { ReactionRule } from '../../types';

const phosphorylateFirstCopy: ReactionRule = {
  name: 'phos',
  reactants: ['R(Y~0,Y~0)'],
  products: ['R(Y~P,Y~0)'],
  rate: 'kp',
  isBidirectional: false,
};

describe('state changes on repeated component names', () => {
  it('compact rule reports the change on the first copy', () => {
    const changes = buildCompactRule(phosphorylateFirstCopy).operations.filter(op => op.type === 'state_change');
    expect(changes).toEqual([{ type: 'state_change', target: 'R.Y', from: '0', to: 'P' }]);
  });

  it('rule overlay records the transition in the reaction center', () => {
    const [overlay] = buildRuleOverlays([phosphorylateFirstCopy]);
    expect(overlay.center.stateTransitions).toEqual([{ key: 'R.Y', fromState: '0', toState: 'P' }]);
  });

  it('ignores reordering identical copies when nothing changes', () => {
    const rule = { ...phosphorylateFirstCopy, reactants: ['R(Y~P,Y~0)'], products: ['R(Y~P,Y~0)'] };
    expect(buildCompactRule(rule).operations.filter(op => op.type === 'state_change')).toEqual([]);
  });
});
