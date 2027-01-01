// @vitest-environment jsdom

import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CartoonTab } from '../../components/tabs/CartoonTab';
import type { BNGLModel } from '../../types';

afterEach(() => {
  cleanup();
});

const MODEL: BNGLModel = {
  name: 'CompartmentAndSynthDeg',
  parameters: { k_syn: 10, k_deg: 0.5, k_in: 1 },
  moleculeTypes: [
    { name: 'A', components: [] },
    { name: 'TF', components: ['s~u~p'] },
  ],
  species: [
    { name: 'A()@CP', initialConcentration: 10 },
    { name: 'TF(s~u)@CP', initialConcentration: 100 },
  ],
  observables: [{ type: 'Molecules', name: 'TF_nuc', pattern: 'TF()@NU' }],
  reactions: [],
  reactionRules: [
    {
      name: 'SynA',
      reactants: [],
      products: ['A()@CP'],
      rate: 'k_syn',
      isBidirectional: false,
      comment: 'Basal synthesis in cytoplasm',
    },
    {
      name: 'DegA',
      reactants: ['A()@CP'],
      products: [],
      rate: 'k_deg',
      isBidirectional: false,
    },
    {
      name: 'ImportTF',
      reactants: ['TF()@CP'],
      products: ['TF()@NU'],
      rate: 'k_in',
      isBidirectional: false,
    },
  ],
};

describe('CartoonTab & Compact Rules regression checks', () => {
  it('renders empty-set badges without Dissoc/Assoc mislabels and preserves compartments in Rule Cartoons', () => {
    render(<CartoonTab model={MODEL} />);

    // Synthesis and degradation must NOT show contradictory Dissoc / Assoc badges
    expect(screen.queryByText(/Dissoc \(irreversible\)/i)).toBeNull();
    expect(screen.queryByText(/Assoc \(irreversible\)/i)).toBeNull();

    // Empty sides render explicit ∅ (0) badges
    expect(screen.getByLabelText(/Nothing \(0\), synthesis source/i)).toBeTruthy();
    expect(screen.getByLabelText(/Nothing \(0\), degradation sink/i)).toBeTruthy();

    // Compartment transport rule is classified as Translocation and displays @CP / @NU
    expect(screen.getByText('Translocation')).toBeTruthy();
    expect(screen.getByText(/translocates \(TF: @CP→@NU\)/i)).toBeTruthy();
    expect(screen.queryByText(/No structural changes detected/i)).toBeNull();
    expect(screen.getAllByText('@CP').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('@NU')).toBeTruthy();
  });

  it('shows translocation operations, keeps synthesis comments, and does not leak stray 0 in Compact Rules', () => {
    render(<CartoonTab model={MODEL} />);
    fireEvent.click(screen.getByRole('tab', { name: /Compact Rules/i }));

    // Synthesis rule comment is rendered without leaking a stray "0" node
    expect(screen.getByText('Basal synthesis in cytoplasm')).toBeTruthy();
    expect(screen.queryByText(/^0$/)).toBeNull();

    // Compartment transport shows explicit Translocate operation instead of "No net change detected."
    expect(screen.getByText(/Moves TF from @CP to @NU/i)).toBeTruthy();
    expect(screen.queryByText(/No net change detected/i)).toBeNull();
  });
});
