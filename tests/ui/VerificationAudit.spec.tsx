// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { BNGLModel } from '../../types';
import type { ResultsExportDescriptor } from '../../services/resultsExport';
import { VerificationTab } from '../../components/tabs/VerificationTab';

let descriptor: ResultsExportDescriptor;
vi.mock('../../components/ResultsExportDialog', () => ({
  ResultsExportControl: (props: { descriptor: ResultsExportDescriptor }) => {
    descriptor = props.descriptor;
    return <button>Export</button>;
  },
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

it('keeps ignored drafts out of constant and inequality displays and exported settings', async () => {
  render(<VerificationTab model={model} results={results} />);
  add();
  change('value', 'typo');
  change('operator', 'constant');
  change('tolerance', '');
  expect(screen.getByLabelText<HTMLInputElement>('Constraint value').value).toBe('Initial(FreeA)');
  change('operator', '==');
  expect(screen.getByLabelText<HTMLInputElement>('Constraint value').value).toBe('typo');
  change('operator', 'constant');
  add();
  const json = descriptor.fullResult?.artifacts.find(item => item.id === 'analysis-result');
  const content = (await json!.build('json'))[0].content;
  const { constraints } = JSON.parse(String(content));
  expect(constraints[0]).toMatchObject({ operator: 'constant', value: 'Initial(FreeA)', tolerance: 0.01 });
  expect(constraints[1]).not.toHaveProperty('tolerance');
  for (const scope of [descriptor.fullResult, descriptor.currentView]) {
    const table = scope?.artifacts.find(item => item.id.endsWith('-table'));
    const csv = (await table!.build('csv'))[0].content;
    expect(csv).toContain(',constant,Initial(FreeA),0.01,true,');
    expect(csv).toContain(',<,100,,false,');
    expect(csv).not.toContain('typo');
  }
});

it('retains small time points and differences in failed checks and exported diagnostics', async () => {
  renderConstant();
  change('tolerance', '0');
  const message = 'Failed at t=1e-8: FreeA = 99.999992, expected constant (initial = 100.0000)';
  expect(screen.getByText(message, { exact: false })).toBeTruthy();
  const table = descriptor.fullResult?.artifacts.find(item => item.id === 'analysis-table');
  expect((await table!.build('csv'))[0].content).toContain(message);
  change('operator', '==');
  expect(screen.getByText(/FreeA = 99\.999992, expected == 100/)).toBeTruthy();
});
