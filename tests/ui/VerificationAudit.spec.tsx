// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { BNGLModel } from '../../types';
import { VerificationTab } from '../../components/tabs/VerificationTab';

vi.mock('../../components/ResultsExportDialog', () => ({
  ResultsExportControl: () => <button>Export</button>,
}));

afterEach(cleanup);

const model: BNGLModel = {
  name: 'Binding', parameters: {}, moleculeTypes: [], species: [], reactions: [], reactionRules: [],
  observables: [{ name: 'FreeA', type: 'Molecules', pattern: 'A(b)' }],
};
const results = {
  headers: ['time', 'FreeA'],
  data: [{ time: 0, FreeA: 100 }, { time: 1e-8, FreeA: 99.999992 }],
};
const add = () => fireEvent.click(screen.getByRole('button', { name: '+ Add Constraint' }));
const change = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText('Constraint ' + label), { target: { value } });

function renderConstant() {
  render(<VerificationTab model={model} results={results} />);
  add();
  change('operator', 'constant');
}

it.each(['1e', '-', '1e500', '0x10'])('blocks verification and export for tolerance %s', (draft) => {
  renderConstant();
  change('tolerance', draft);
  expect(screen.getByRole('alert').textContent).toContain('Tolerance');
  expect(screen.getByLabelText('Constraint tolerance').getAttribute('aria-invalid')).toBe('true');
  expect(screen.getByRole('button', { name: 'Run Verification' }).hasAttribute('disabled')).toBe(true);
  expect(screen.queryByText('Export')).toBeNull();
  expect(screen.queryByText(/Verification Summary/)).toBeNull();
  change('tolerance', '1e-9');
  expect(screen.getByText(/1 failed/)).toBeTruthy();
  change('tolerance', '');
  expect(screen.getByText(/1 passed/)).toBeTruthy();
  expect(screen.getByText('Export')).toBeTruthy();
});
