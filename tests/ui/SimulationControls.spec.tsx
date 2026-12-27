/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi } from 'vitest';
import {
  SimulationControls,
  resolveSimulationControlDefaults,
  sanitizeSimulationControlOptions,
  validateSimulationControlOptions,
} from '../../components/SimulationControls';

describe('SimulationControls helpers', () => {
  it('falls back to sane defaults when model phase settings are missing or invalid', () => {
    const model = {
      simulationOptions: { t_end: 100, n_steps: 100 },
      simulationPhases: [{ method: 'ode', t_start: 0, t_end: 0, n_steps: 0 }],
    };

    expect(resolveSimulationControlDefaults(model, 'ode')).toEqual({
      tStart: '0',
      tEnd: '100',
      nSteps: '100',
    });
  });

  it('sanitizes empty or invalid user input before simulation', () => {
    expect(
      sanitizeSimulationControlOptions(
        { tEnd: '', nSteps: '0' },
        { t_end: 100, n_steps: 100 }
      )
    ).toEqual({ t_end: 100, n_steps: 100 });
  });

  it('preserves valid positive user input', () => {
    expect(
      sanitizeSimulationControlOptions(
        { tEnd: '250', nSteps: '400' },
        { t_end: 100, n_steps: 100 }
      )
    ).toEqual({ t_end: 250, n_steps: 400 });
  });

  it('validates T End > 0 and integer Steps >= 1', () => {
    expect(validateSimulationControlOptions({ tEnd: '10.5', nSteps: '100' })).toEqual({
      tEndError: null,
      nStepsError: null,
      isValid: true,
    });
    expect(validateSimulationControlOptions({ tEnd: '-10', nSteps: '50' }).isValid).toBe(false);
    expect(validateSimulationControlOptions({ tEnd: '0', nSteps: '50' }).tEndError).toMatch(/greater than 0/i);
    expect(validateSimulationControlOptions({ tEnd: '10', nSteps: '0' }).nStepsError).toMatch(/at least 1/i);
    expect(validateSimulationControlOptions({ tEnd: '10', nSteps: '2.5' }).nStepsError).toMatch(/whole number/i);
    expect(validateSimulationControlOptions({ tEnd: '', nSteps: '' }).isValid).toBe(false);
  });

  it('blocks Run and reveals inline validation errors instead of silently succeeding on invalid options', () => {
    const onRun = vi.fn();
    render(
      <SimulationControls
        onRun={onRun}
        isSimulating={false}
        modelExists={true}
        simulationMethod="default"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Configure simulation options' }));
    const tEndInput = screen.getByLabelText('T End');
    const stepsInput = screen.getByLabelText('Steps');

    fireEvent.change(tEndInput, { target: { value: '-10' } });
    fireEvent.change(stepsInput, { target: { value: '0' } });

    expect(screen.getByText(/end time greater than 0/i)).toBeInTheDocument();
    expect(screen.getByText(/whole number of steps/i)).toBeInTheDocument();

    // Close popover, then click Run: should reopen popover and NOT invoke onRun
    fireEvent.click(screen.getByRole('button', { name: 'Configure simulation options' }));
    expect(screen.queryByRole('dialog', { name: 'Simulation options' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Run simulation' }));
    expect(onRun).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Simulation options' })).toBeInTheDocument();
    expect(screen.getByText(/end time greater than 0/i)).toBeInTheDocument();
  });

  it('hydrates and retains saved project controls across model reparse without resetting to 100/100', () => {
    const onRun = vi.fn();
    const onControlsChange = vi.fn();
    const ligonModel = {
      simulationPhases: [{ method: 'nf', t_end: 108000, n_steps: 300, suffix: 'nf' }],
    };

    const { rerender } = render(
      <SimulationControls
        onRun={onRun}
        isSimulating={false}
        modelExists={true}
        model={null}
        savedControls={{ method: 'nf', tEnd: '108000', nSteps: '300' }}
        controlsScopeKey="ws1:Ligon_2014.bngl"
        onControlsChange={onControlsChange}
        hasProjectPersistence={true}
      />,
    );

    // Re-render when reopened file finishes parsing asynchronously
    rerender(
      <SimulationControls
        onRun={onRun}
        isSimulating={false}
        modelExists={true}
        model={ligonModel}
        savedControls={{ method: 'nf', tEnd: '108000', nSteps: '300' }}
        controlsScopeKey="ws1:Ligon_2014.bngl"
        onControlsChange={onControlsChange}
        hasProjectPersistence={true}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Run simulation' }));
    expect(onRun).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'nf',
        t_end: 108000,
        n_steps: 300,
      }),
    );

    // Switching to another file with no saved controls resets cleanly to Auto + model defaults
    rerender(
      <SimulationControls
        onRun={onRun}
        isSimulating={false}
        modelExists={true}
        model={{ simulationPhases: [{ method: 'ode', t_end: 50, n_steps: 25 }] }}
        savedControls={null}
        controlsScopeKey="ws1:other.bngl"
        onControlsChange={onControlsChange}
        hasProjectPersistence={true}
      />,
    );

    onRun.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Run simulation' }));
    expect(onRun).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'default',
        t_end: 50,
        n_steps: 25,
      }),
    );
  });
});

describe('stochastic simulation options', () => {
  it.each([
    ['ssa', 'ssa-seed', { seed: 2000 }],
    ['pla', 'pla-seed', { seed: 2000 }],
    ['psa', 'psa-seed', { seed: 2000, poplevel: 100 }],
    ['nf', 'nfsim-seed', { seed: 2000, utl: 1000, gml: 1000000 }],
  ] as const)('submits complete numeric values for %s', async (method, seedId, expected) => {
    const onRun = vi.fn();
    render(<SimulationControls onRun={onRun} isSimulating={false} modelExists simulationMethod={method} />);
    fireEvent.click(screen.getByLabelText('Configure simulation options'));
    const seed = await screen.findByLabelText('Seed');
    expect(seed.id).toBe(`sim-${seedId}`);
    fireEvent.change(seed, { target: { value: '2e3' } });
    if (method === 'psa') {
      fireEvent.change(screen.getByLabelText('Pop Level'), { target: { value: '1e2' } });
    }
    if (method === 'nf') {
      fireEvent.change(screen.getByLabelText('UTL'), { target: { value: '1e3' } });
      fireEvent.change(screen.getByLabelText(/^GML/), { target: { value: '1e6' } });
    }
    fireEvent.click(screen.getByLabelText('Run simulation'));
    expect(onRun).toHaveBeenCalledWith(expect.objectContaining({ method, ...expected }));
  });

  it.each([
    ['ssa', 'Seed', '7.9'],
    ['pla', 'Seed', '-1'],
    ['psa', 'Pop Level', '0'],
    ['nf', 'UTL', '2.5'],
    ['nf', 'GML', '-10'],
    ['nf', 'Equilibrate', '-1'],
  ] as const)('blocks invalid %s %s and allows correction', async (method, label, invalid) => {
    const onRun = vi.fn();
    render(<SimulationControls onRun={onRun} isSimulating={false} modelExists simulationMethod={method} />);
    const toggle = screen.getByLabelText('Configure simulation options');
    fireEvent.click(toggle);
    fireEvent.change(await screen.findByLabelText(new RegExp(`^${label}`)), { target: { value: invalid } });
    fireEvent.click(toggle);
    fireEvent.click(screen.getByLabelText('Run simulation'));
    expect(onRun).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(label);
    fireEvent.change(screen.getByLabelText(new RegExp(`^${label}`)), { target: { value: '' } });
    fireEvent.click(screen.getByLabelText('Run simulation'));
    expect(onRun).toHaveBeenCalledOnce();
    expect(onRun.mock.calls[0][0].seed).toBeUndefined();
    if (method === 'psa') expect(onRun.mock.calls[0][0].poplevel).toBe(100);
  });
});

describe('simulation seed lifetime', () => {
  it('keeps per-method seeds until Reset clears all four overrides', async () => {
    const onRun = vi.fn();
    render(<SimulationControls onRun={onRun} isSimulating={false} modelExists />);
    fireEvent.click(screen.getByLabelText('Configure simulation options'));
    const methods = ['SSA', 'PLA', 'PSA', 'NFsim'];
    const select = async (method: string) => {
      fireEvent.click(screen.getByLabelText(`Select ${method} method`));
      return screen.findByLabelText('Seed');
    };
    for (const [index, method] of methods.entries()) {
      fireEvent.change(await select(method), { target: { value: String(42 + index) } });
    }
    expect(await select('SSA')).toHaveValue(42);
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    for (const method of methods) {
      expect(await select(method)).toHaveValue(null);
      fireEvent.click(screen.getByLabelText('Run simulation'));
      expect(onRun.mock.lastCall?.[0].seed).toBeUndefined();
    }
    expect(onRun).toHaveBeenCalledTimes(4);
  });

  it('clears a temporary seed when changing files, but keeps it across reparses', async () => {
    const controls = (file: string) => (
      <SimulationControls
        onRun={vi.fn()} isSimulating={false} modelExists controlsScopeKey={file}
        simulationMethod="ssa" savedControls={{ method: 'ssa', tEnd: '10', nSteps: '20' }}
        model={{ simulationOptions: { t_end: 10, n_steps: 20 } }}
      />
    );
    const { rerender } = render(controls('first.bngl'));
    fireEvent.click(screen.getByLabelText('Configure simulation options'));
    fireEvent.change(await screen.findByLabelText('Seed'), { target: { value: '123' } });
    rerender(controls('first.bngl'));
    expect(screen.getByLabelText('Seed')).toHaveValue(123);
    rerender(controls('second.bngl'));
    expect(screen.getByLabelText('Seed')).toHaveValue(null);
  });
});

describe('ODE tolerance overrides', () => {
  it.each([
    ['atol', '1e-6mM'], ['rtol', '1e-'], ['rtol', '0'], ['atol', '-1'],
    ['rtol', 'Infinity'], ['atol', '0x10'], ['rtol', '1e999'],
  ])('rejects invalid %s = %s', async (label, value) => {
    const onRun = vi.fn();
    render(<SimulationControls onRun={onRun} isSimulating={false} modelExists simulationMethod="ode" />);
    fireEvent.click(screen.getByLabelText('Configure simulation options'));
    fireEvent.change(await screen.findByLabelText(label), { target: { value } });
    fireEvent.click(screen.getByLabelText('Run simulation'));
    expect(onRun).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(label);
  });

  it('keeps ODE overrides editable without leaking them into Auto or stochastic runs', async () => {
    const onRun = vi.fn();
    render(<SimulationControls onRun={onRun} isSimulating={false} modelExists defaultMethod="ode" />);
    fireEvent.click(screen.getByLabelText('Configure simulation options'));
    fireEvent.change(await screen.findByLabelText('atol'), { target: { value: ' 1e-7 ' } });
    fireEvent.change(screen.getByLabelText('rtol'), { target: { value: '2E-4' } });
    for (const method of ['Auto', 'SSA', 'PLA', 'PSA', 'NFsim']) {
      fireEvent.click(screen.getByLabelText(`Select ${method} method`));
      fireEvent.click(screen.getByLabelText('Run simulation'));
      expect(onRun.mock.lastCall?.[0].atol).toBeUndefined();
      expect(onRun.mock.lastCall?.[0].rtol).toBeUndefined();
    }
    fireEvent.click(screen.getByLabelText('Select ODE method'));
    fireEvent.click(screen.getByLabelText('Run simulation'));
    expect(onRun).toHaveBeenCalledTimes(6);
    expect(onRun).toHaveBeenLastCalledWith(expect.objectContaining({ atol: 1e-7, rtol: 2e-4 }));
  });
});

it.each(['ssa', 'pla', 'psa', 'nf'] as const)('checks the BNG3 uint32 seed boundary for %s', async method => {
  const onRun = vi.fn();
  render(<SimulationControls onRun={onRun} isSimulating={false} modelExists simulationMethod={method} />);
  fireEvent.click(screen.getByLabelText('Configure simulation options'));
  const seed = await screen.findByLabelText('Seed');
  fireEvent.change(seed, { target: { value: '4294967296' } });
  fireEvent.click(screen.getByLabelText('Run simulation'));
  expect(onRun).not.toHaveBeenCalled();
  expect(screen.getByRole('alert')).toHaveTextContent(/Seed.*4294967295/);
  fireEvent.change(screen.getByLabelText('Seed'), { target: { value: '4294967295' } });
  fireEvent.click(screen.getByLabelText('Run simulation'));
  expect(onRun).toHaveBeenCalledWith(expect.objectContaining({ method, seed: 4294967295 }));
});
