// @vitest-environment jsdom

import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import type { BNGLModel, SimulationResults } from '../../types';

const simulateWithSourceOverridesMock = vi.fn();
const parseMock = vi.fn();
const simulateMock = vi.fn();

vi.mock('../../services/bnglService', () => ({
  bnglService: {
    getModelSource: vi.fn(() => 'begin model\nend model'),
    simulateWithSourceOverrides: (...args: unknown[]) => simulateWithSourceOverridesMock(...args),
    simulatePreparedWithOverrides: vi.fn(),
    parse: (...args: unknown[]) => parseMock(...args),
    simulate: (...args: unknown[]) => simulateMock(...args),
  },
}));

vi.mock('../../components/charts/TimeSeriesChart', () => ({
  TimeSeriesChart: ({ series }: { series: Array<{ name: string }> }) => (
    <div data-testid="mock-comparison-chart">{series.map((s) => s.name).join(' | ')}</div>
  ),
}));

import { ComparisonPanel } from '../../components/ComparisonPanel';
import { TemporalAnalysisTab } from '../../components/tabs/TemporalAnalysisTab';
import { VersionHistoryTab } from '../../components/tabs/VersionHistoryTab';
import {
  clearModelVersionDAG,
  getVersionHistoryKey,
  recordModelSnapshot,
} from '../../services/versionHistoryStore';
import { bisectBehavior, createVersionDAG, recordVersion } from '../../services/historical';

const MODEL_ZERO_PARAM: BNGLModel = {
  name: 'ZeroParamModel',
  parameters: { basal: 0, kf: 0.1 },
  moleculeTypes: [],
  species: [],
  observables: [{ type: 'Molecules', name: 'A', pattern: 'A()' }],
  reactions: [],
  reactionRules: [],
  simulationPhases: [{ method: 'nf', t_end: 10, n_steps: 20 }],
};

const BASE_RESULTS: SimulationResults = {
  headers: ['time', 'A'],
  data: [
    { time: 0, A: 10 },
    { time: 10, A: 5 },
  ],
};

beforeEach(() => {
  simulateWithSourceOverridesMock.mockReset();
  parseMock.mockReset();
  simulateMock.mockReset();
  localStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe('Beginner UX guards across ComparisonPanel, TemporalAnalysisTab, and VersionHistoryTab', () => {
  it('explains disabled Compare button, warns on zero-valued parameters, and cancels in-flight comparisons', async () => {
    let capturedSignal: AbortSignal | undefined;
    simulateWithSourceOverridesMock.mockImplementation((_src, _ov, _opts, reqOpts?: { signal?: AbortSignal }) => {
      capturedSignal = reqOpts?.signal;
      return new Promise(() => {
        // Pending promise to test Cancel
      });
    });

    render(
      <ComparisonPanel model={MODEL_ZERO_PARAM} baseResults={BASE_RESULTS} bnglText="begin model\nend model" />,
    );

    const compareBtn = screen.getByRole('button', { name: /^Compare$/i });
    expect(compareBtn).toBeDisabled();
    expect(compareBtn.getAttribute('title')).toMatch(/Select a parameter/i);

    fireEvent.change(screen.getByLabelText(/Parameter to modify/i), { target: { value: 'basal' } });
    expect(screen.getByRole('status').textContent).toMatch(/currently 0/i);

    fireEvent.change(screen.getByLabelText(/Parameter to modify/i), { target: { value: 'kf' } });
    fireEvent.click(compareBtn);

    const cancelBtn = await screen.findByRole('button', { name: /^Cancel$/i });
    fireEvent.click(cancelBtn);
    expect(capturedSignal?.aborted).toBe(true);
    expect(screen.queryByRole('button', { name: /^Cancel$/i })).toBeNull();
  });

  it('provides disabled guidance on TemporalAnalysisTab Step 2 and notes NFsim models', () => {
    render(
      <TemporalAnalysisTab
        model={MODEL_ZERO_PARAM}
        results={BASE_RESULTS}
        onSimulate={vi.fn()}
        onCancelSimulation={vi.fn()}
        isSimulating={false}
      />,
    );

    const analyzeBtn = screen.getByRole('button', { name: /2\. Analyze Information Flow/i });
    expect(analyzeBtn).toBeDisabled();
    expect(analyzeBtn.getAttribute('title')).toMatch(/Run Step 1/i);
    expect(screen.getByText(/Run Step 1 first/i)).toBeTruthy();
    expect(screen.getByRole('status').textContent).toMatch(/network-free \(NFsim\)/i);
  });

  it('uses inline Clear confirmation, validates raw bisection threshold, and reports transitionFound honestly', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockImplementation(() => {
      throw new Error('window.confirm must not be called');
    });

    const key = getVersionHistoryKey('ux_vh_model', null);
    clearModelVersionDAG(key);
    const v1 = 'begin model\nbegin parameters\n  kf 0.1\nend parameters\nend model';
    const v2 = 'begin model\nbegin parameters\n  kf 0.2\nend parameters\nend model';
    const v3 = 'begin model\nbegin parameters\n  kf 0.3\nend parameters\nend model';
    recordModelSnapshot(key, v1, 'V1', { force: true });
    recordModelSnapshot(key, v2, 'V2', { force: true });
    recordModelSnapshot(key, v3, 'V3', { force: true });

    parseMock.mockResolvedValue(MODEL_ZERO_PARAM);
    simulateMock.mockResolvedValue({
      headers: ['time', 'A'],
      data: [{ time: 0, A: 10 }, { time: 100, A: 10 }],
    });

    render(
      <VersionHistoryTab
        model={MODEL_ZERO_PARAM}
        bnglCode={v3}
        modelName="ux_vh_model"
        modelId={null}
        onCodeChange={vi.fn()}
        results={null}
        onSimulate={vi.fn()}
        isSimulating={false}
      />,
    );

    const saveBtn = screen.getByRole('button', { name: /Save Version/i });
    expect(saveBtn).toBeDisabled();
    expect(saveBtn.getAttribute('title')).toMatch(/No unsaved edits/i);

    // Clear threshold does NOT snap to 0 and disables Find Causing Edit with an alert
    const thresholdInput = screen.getByLabelText(/Threshold/i) as HTMLInputElement;
    fireEvent.change(thresholdInput, { target: { value: '' } });
    expect(thresholdInput.value).toBe('');
    expect(thresholdInput.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('alert').textContent).toMatch(/Enter a numeric threshold/i);

    // Run bisection where all versions have A=10 < threshold 50 -> transitionFound=false
    fireEvent.change(thresholdInput, { target: { value: '50' } });
    fireEvent.change(screen.getByLabelText(/Observable/i), { target: { value: 'A' } });
    fireEvent.click(screen.getByRole('button', { name: /Find Causing Edit/i }));

    await waitFor(() => {
      expect(screen.getByText(/No behavioral transition detected/i)).toBeTruthy();
    });

    // Clear uses inline confirmation rather than window.confirm
    fireEvent.click(screen.getByRole('button', { name: /^Clear$/i }));
    expect(screen.getByText(/Clear all saved version history/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Confirm Clear/i }));
    expect(screen.getByText(/Version history cleared/i)).toBeTruthy();
    expect(confirmSpy).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });

  it('sets transitionFound=false in bisectBehavior when root and head match', async () => {
    let dag = createVersionDAG('v1', 'Root');
    dag = recordVersion(dag, 'v2', { label: 'Mid' });
    dag = recordVersion(dag, 'v3', { label: 'Head' });

    const res = await bisectBehavior(
      dag,
      { type: 'observable_value', observableName: 'A', timePoint: 10, predicate: 'above', threshold: 50 },
      async () => ({ headers: ['time', 'A'], data: [{ time: 10, A: 5 }] }),
    );
    expect(res.transitionFound).toBe(false);
    expect(res.rootMatched).toBe(false);
    expect(res.headMatched).toBe(false);
  });
});
