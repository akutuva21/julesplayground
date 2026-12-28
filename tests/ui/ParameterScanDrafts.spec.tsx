// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ParameterScanTab } from '../../components/tabs/ParameterScanTab';
import type { BNGLModel } from '../../types';

const model: BNGLModel = {
  parameters: { A0: 100, B0: 80, kf: 0.1, kr: 0.05 },
  species: [
    { name: 'A', initialConcentration: 100, initialExpression: 'A0' },
    { name: 'B', initialConcentration: 80, initialExpression: 'B0' },
  ],
  observables: [{ type: 'Molecules', name: 'FreeA', pattern: 'A()' }],
  reactionRules: [],
  reactions: [],
  moleculeTypes: [],
};

function openScan() {
  render(<ParameterScanTab model={model} />);
  fireEvent.click(screen.getByRole('radio', { name: '2D Scan' }));
  return screen.getByRole<HTMLButtonElement>('button', { name: 'Run Scan' });
}

afterEach(cleanup);

describe('Parameter scan drafts', () => {
  it.each(['Start value', 'End value'])('distinguishes a malformed %s from an empty default on either axis', label => {
    const run = openScan();
    for (const field of screen.getAllByLabelText<HTMLInputElement>(label)) {
      // Browsers expose an incomplete exponent as value="" with badInput=true.
      Object.defineProperty(field, 'validity', { configurable: true, value: { badInput: true } });
      fireEvent.input(field);
      expect(run.disabled).toBe(true);
      expect(field.getAttribute('aria-invalid')).toBe('true');
      expect(screen.getByRole('alert').textContent).toContain('valid number');

      Reflect.deleteProperty(field, 'validity');
      fireEvent.input(field);
      expect(run.disabled).toBe(false);
      fireEvent.change(field, { target: { value: '1e-2' } });
      expect(field.value).toBe('1e-2');
      expect(run.disabled).toBe(false);
    }
  });

  it.each([true, false])('preserves the second range on an axis collision (explicit selection %s)', explicit => {
    const run = openScan();
    const first = screen.getByLabelText<HTMLSelectElement>('Parameter or species amount');
    const second = screen.getByLabelText<HTMLSelectElement>('Second parameter or species amount');
    const start = screen.getAllByLabelText<HTMLInputElement>('Start value')[1];
    if (explicit) fireEvent.change(second, { target: { value: 'kr' } });
    const original = second.value;
    fireEvent.change(start, { target: { value: '0.005' } });
    fireEvent.change(first, { target: { value: original } });
    expect(second.value).toBe(original);
    expect(start.value).toBe('0.005');
    expect(run.disabled).toBe(true);
    expect(screen.getByRole('alert').textContent).toContain('two different parameters');

    fireEvent.change(first, { target: { value: 'kf' } });
    expect(run.disabled).toBe(false);
    expect(second.value).toBe(original);
    expect(start.value).toBe('0.005');
    fireEvent.change(second, { target: { value: 'kf' } });
    expect(run.disabled).toBe(true);
  });
});
