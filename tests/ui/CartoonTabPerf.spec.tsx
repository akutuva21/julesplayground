// @vitest-environment jsdom
import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { BNGLModel } from '../../types';

const mocks = vi.hoisted(() => ({
  buildCompactRule: vi.fn((_rule: unknown, displayName?: string) => ({
    name: displayName ?? 'Rule',
    rate: 'k1',
    context: [],
    operations: [{ type: 'bind' as const, target: 'A.b-B.a', bondLabel: '!1' }],
  })),
}));

vi.mock('../../services/visualization/compactRuleBuilder', () => ({
  buildCompactRule: mocks.buildCompactRule,
}));

import { CartoonTab } from '../../components/tabs/CartoonTab';

const MODEL: BNGLModel = {
  parameters: { k1: 0.1 },
  moleculeTypes: [
    { name: 'A', components: ['b'] },
    { name: 'B', components: ['a'] },
  ],
  species: [
    { name: 'A(b)', initialConcentration: 100 },
    { name: 'B(a)', initialConcentration: 100 },
  ],
  observables: [{ type: 'Molecules', name: 'AB', pattern: 'A(b!1).B(a!1)' }],
  reactionRules: [
    {
      name: 'Bind_AB',
      reactants: ['A(b)', 'B(a)'],
      products: ['A(b!1).B(a!1)'],
      rate: 'k1',
      isBidirectional: false,
    },
    {
      name: 'Unbind_AB',
      reactants: ['A(b!1).B(a!1)'],
      products: ['A(b)', 'B(a)'],
      rate: 'k1',
      isBidirectional: false,
    },
  ],
};

describe('CartoonTab lazy Compact Rules performance', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('defers buildCompactRule until the Compact Rules sub-tab is activated', async () => {
    const { getByRole, findByText } = render(<CartoonTab model={MODEL} />);

    expect(mocks.buildCompactRule).not.toHaveBeenCalled();

    fireEvent.click(getByRole('tab', { name: 'Compact Rules' }));

    await waitFor(() => {
      expect(mocks.buildCompactRule).toHaveBeenCalledTimes(2);
    });
    expect(await findByText('Bind_AB')).toBeTruthy();
  });
});
