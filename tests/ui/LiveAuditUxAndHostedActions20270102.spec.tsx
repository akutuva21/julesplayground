// @vitest-environment jsdom

import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import type { BNGLModel } from '../../types';
import {
  stripHostedUnsupportedExportActions,
  formatSkippedExportActionsWarning,
} from '../../services/bng3Loader';
import { formatSimulationErrorMessage } from '../../services/simulationErrorFormatter';
import {
  SimulationControls,
  validateSimulationMethodOptions,
} from '../../components/SimulationControls';
import {
  SteadyStateTab,
  resolveSteadyStateDefaults,
  validateSteadyStateConfig,
} from '../../components/tabs/SteadyStateTab';
import { FIMTab } from '../../components/tabs/FIMTab';
import { bnglService } from '../../services/bnglService';

const originalWorker = (globalThis as Record<string, unknown>).Worker;

beforeEach(() => {
  (globalThis as Record<string, unknown>).Worker = class MockWorker {};
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  if (originalWorker === undefined) {
    delete (globalThis as Record<string, unknown>).Worker;
  } else {
    (globalThis as Record<string, unknown>).Worker = originalWorker;
  }
});

describe('Hosted browser action sanitization (writeMfile / visualize / writeSBML)', () => {
  it('comments out single-line and multi-line desktop export actions when runnable actions exist', () => {
    const src = [
      'begin model',
      'begin parameters',
      '  k1 0.1',
      'end parameters',
      'begin molecule types',
      '  A()',
      'end molecule types',
      'begin seed species',
      '  A() 100',
      'end seed species',
      'begin observables',
      '  Molecules A_tot A()',
      'end observables',
      'begin reaction rules',
      '  A() -> 0 k1',
      'end reaction rules',
      'end model',
      'begin actions',
      '  generate_network({overwrite=>1})',
      '  writeMfile()',
      '  visualize({',
      '    type=>"contactmap",',
      '    suffix=>"cm"',
      '  })',
      '  simulate({method=>"ode",t_end=>10,n_steps=>20})',
      'end actions',
    ].join('\n');

    const { source, skippedActions } = stripHostedUnsupportedExportActions(src);
    expect(skippedActions).toEqual(['writeMfile(...)', 'visualize(...)']);
    expect(source).toContain('# [hosted-browser skipped] writeMfile()');
    expect(source).toContain('# [hosted-browser skipped] visualize({');
    expect(source).toContain('generate_network({overwrite=>1})');
    expect(source).toContain('simulate({method=>"ode",t_end=>10,n_steps=>20})');
    expect(formatSkippedExportActionsWarning(skippedActions)).toMatch(
      /Skipped desktop-only export actions \(writeMfile\(\.\.\.\), visualize\(\.\.\.\)\)/,
    );
  });

  it('never strips readFile(...) and preserves models with zero runnable actions', () => {
    const withReadFile = [
      'begin model',
      'end model',
      'readFile({file=>"external.net"})',
      'simulate({method=>"ode",t_end=>10,n_steps=>10})',
    ].join('\n');
    expect(stripHostedUnsupportedExportActions(withReadFile)).toEqual({
      source: withReadFile,
      skippedActions: [],
    });

    const visualizeOnly = [
      'begin model',
      'end model',
      'visualize({type=>"contactmap"})',
    ].join('\n');
    expect(stripHostedUnsupportedExportActions(visualizeOnly)).toEqual({
      source: visualizeOnly,
      skippedActions: [],
    });
  });

  it('translates raw unsupported in-memory action errors into plain English', () => {
    const formatted = formatSimulationErrorMessage(
      '[SIMULATION_ERROR] (simulation) Unknown or unsupported in-memory action: visualize',
    );
    expect(formatted).toContain("visualize(...)");
    expect(formatted).toContain('not supported in browser simulation');
    expect(formatted).not.toContain('SIMULATION_ERROR');

    const bifFormatted = formatSimulationErrorMessage(
      '[SIMULATION_ERROR] (simulation) Unknown or unsupported in-memory action: bifurcate',
    );
    expect(bifFormatted).toContain("bifurcate(...)");
    expect(bifFormatted).toContain('Analysis → Bifurcation Analysis');
  });
});

describe('SimulationControls method-specific validation and seed reset', () => {
  it('validates active method options and ignores inactive method drafts', () => {
    expect(
      validateSimulationMethodOptions('ode', { atol: 'abc', rtol: '-1', seed: '-99' }),
    ).toEqual(
      expect.objectContaining({
        atolError: expect.stringMatching(/positive number/i),
        rtolError: expect.stringMatching(/positive number/i),
        seedError: null,
        isValid: false,
      }),
    );

    expect(
      validateSimulationMethodOptions('psa', { poplevel: '0', seed: '3.14' }),
    ).toEqual(
      expect.objectContaining({
        poplevelError: expect.stringMatching(/whole number of at least 1/i),
        seedError: expect.stringMatching(/whole number between 0/i),
        isValid: false,
      }),
    );

    expect(
      validateSimulationMethodOptions('nf', { utl: '-5', gml: '0', equilibrate: '-2', seed: '42' }),
    ).toEqual(
      expect.objectContaining({
        utlError: expect.stringMatching(/whole number of at least 1/i),
        gmlError: expect.stringMatching(/whole number of at least 1/i),
        equilibrateError: expect.stringMatching(/0 or greater/i),
        seedError: null,
        isValid: false,
      }),
    );

    expect(
      validateSimulationMethodOptions('default', { atol: 'abc', rtol: '-1', poplevel: '-5' }).isValid,
    ).toBe(true);
  });

  it('blocks Run on invalid ODE tolerances and clears stochastic seed on Reset', async () => {
    const onRun = vi.fn();
    render(
      <SimulationControls
        onRun={onRun}
        isSimulating={false}
        modelExists={true}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Configure simulation options' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select ODE method' }));

    const atolInput = await screen.findByLabelText('atol');
    const rtolInput = screen.getByLabelText('rtol');
    fireEvent.change(atolInput, { target: { value: 'abc' } });
    fireEvent.change(rtolInput, { target: { value: '-1' } });

    expect(screen.getByText(/atol must be a positive number/i)).toBeInTheDocument();
    expect(screen.getByText(/rtol must be a positive number/i)).toBeInTheDocument();

    // Close popover and try clicking Run -> must not invoke onRun and must reopen popover
    fireEvent.click(screen.getByRole('button', { name: 'Configure simulation options' }));
    fireEvent.click(screen.getByRole('button', { name: 'Run simulation' }));
    expect(onRun).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Simulation options' })).toBeInTheDocument();

    // Switch to SSA, enter seed, click Reset, then return to SSA -> seed must be cleared
    fireEvent.click(screen.getByRole('button', { name: 'Select SSA method' }));
    const seedInput = await screen.findByLabelText('Seed');
    fireEvent.change(seedInput, { target: { value: '42' } });
    expect((seedInput as HTMLInputElement).value).toBe('42');

    fireEvent.click(screen.getByRole('button', { name: /^Reset$/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Select SSA method' }));
    const resetSeedInput = await screen.findByLabelText('Seed');
    expect((resetSeedInput as HTMLInputElement).value).toBe('');
  });
});

describe('SteadyStateTab model-aware defaults and editable horizon/tolerance controls', () => {
  const shortModel: BNGLModel = {
    name: 'AB',
    parameters: { ka: 0.1 },
    moleculeTypes: [],
    species: [],
    observables: [{ type: 'Molecules', name: 'A', pattern: 'A()' }],
    reactions: [],
    reactionRules: [],
    simulationPhases: [{ method: 'ode', t_end: 10, n_steps: 200 }],
  };

  const longModel: BNGLModel = {
    ...shortModel,
    name: 'Repressilator',
    simulationPhases: [{ method: 'ode', t_end: 40000, n_steps: 400 }],
  };

  it('derives default Max Time >= model authored t_end and validates inputs', () => {
    expect(resolveSteadyStateDefaults(shortModel)).toEqual({ maxTime: '2000', tolerance: '1e-6' });
    expect(resolveSteadyStateDefaults(longModel)).toEqual({ maxTime: '40000', tolerance: '1e-6' });
    expect(validateSteadyStateConfig({ maxTime: '0', tolerance: '1e-6' }).isValid).toBe(false);
    expect(validateSteadyStateConfig({ maxTime: '5000', tolerance: '2' }).isValid).toBe(false);
    expect(validateSteadyStateConfig({ maxTime: '5000', tolerance: '1e-5' }).isValid).toBe(true);
  });

  it('forwards custom Max Time and Tolerance, blocks invalid values, and resets on model switch', () => {
    const onSimulate = vi.fn();
    const { rerender } = render(
      <SteadyStateTab
        model={longModel}
        results={null}
        onSimulate={onSimulate}
        onCancelSimulation={vi.fn()}
        isSimulating={false}
      />,
    );

    const maxTimeInput = screen.getByLabelText(/Max Time/i) as HTMLInputElement;
    const tolInput = screen.getByLabelText(/Tolerance/i) as HTMLInputElement;
    expect(maxTimeInput.value).toBe('40000');
    expect(tolInput.value).toBe('1e-6');

    // Invalid input disables button and shows alert
    fireEvent.change(maxTimeInput, { target: { value: '-5' } });
    expect(screen.getByRole('button', { name: /Run to Steady State/i })).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent(/positive Max Time/i);

    // Valid custom input passes through to onSimulate
    fireEvent.change(maxTimeInput, { target: { value: '75000' } });
    fireEvent.change(tolInput, { target: { value: '1e-5' } });
    fireEvent.click(screen.getByRole('button', { name: /Run to Steady State/i }));
    expect(onSimulate).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'ode',
        t_end: 75000,
        steadyState: true,
        steadyStateTolerance: 1e-5,
      }),
    );

    // Model switch resets defaults cleanly
    rerender(
      <SteadyStateTab
        model={shortModel}
        results={null}
        onSimulate={onSimulate}
        onCancelSimulation={vi.fn()}
        isSimulating={false}
      />,
    );
    expect((screen.getByLabelText(/Max Time/i) as HTMLInputElement).value).toBe('2000');
  });
});

describe('FIMTab zero-observable guard, non-positive param hint, and stale-settings notice', () => {
  it('disables Run with clear guidance when the model has no observables', () => {
    const noObsModel: BNGLModel = {
      name: 'NoObs',
      parameters: { kf: 0.1 },
      moleculeTypes: [],
      species: [],
      observables: [],
      reactions: [],
      reactionRules: [],
    };
    render(<FIMTab model={noObsModel} bnglText="begin model\nend model" />);
    const buttons = screen.getAllByRole('button', { name: /Run Local Sensitivity Analysis/i });
    buttons.forEach((btn) => expect(btn).toBeDisabled());
    expect(screen.getByRole('status')).toHaveTextContent(/no observables/i);
  });

  it('names non-positive parameters proactively and flags stale results after setting changes', async () => {
    const modelWithZero: BNGLModel = {
      name: 'ZeroParam',
      parameters: { kf: 0.1, k_off: 0 },
      moleculeTypes: [],
      species: [],
      observables: [{ type: 'Molecules', name: 'A', pattern: 'A()' }],
      reactions: [],
      reactionRules: [],
    };

    vi.spyOn(bnglService, 'analyze').mockResolvedValue({
      result: {
        parameterNames: ['kf', 'k_off'],
        rank: 2,
        conditionNumber: 12,
        eigenvalues: [10, 0.8],
        paramStdErrors: [0.01, 0.02],
        unidentifiableParameters: [],
        nullspaceDim: 0,
      },
    } as never);

    render(<FIMTab model={modelWithZero} bnglText="begin model\nend model" />);

    // Proactive hint names k_off=0 before clicking Run
    expect(screen.getByText(/k_off=0/i)).toBeInTheDocument();

    // Uncheck log sensitivities and run
    const logCheckbox = screen.getByLabelText(/Use log-parameter sensitivities/i);
    fireEvent.click(logCheckbox);
    fireEvent.click(screen.getAllByRole('button', { name: /Run Local Sensitivity Analysis/i })[0]);

    await waitFor(() => {
      expect(screen.getByText(/BNG3 FIM Results/i)).toBeInTheDocument();
    });

    // Toggling log sensitivities back after run must show stale-results notice
    fireEvent.click(logCheckbox);
    expect(
      screen.getByText(/Parameter selection or log-sensitivity scale has changed since this run/i),
    ).toBeInTheDocument();
  });
});
