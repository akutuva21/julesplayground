// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { FileNavigator } from '../../components/workspace/FileNavigator';
import { BioModelsSearch } from '../../components/BioModelsSearch';
import { TrajectoryExplorerTab } from '../../components/tabs/TrajectoryExplorerTab';
import { VerificationTab } from '../../components/tabs/VerificationTab';
import { ParameterEstimationTab } from '../../components/tabs/ParameterEstimationTab';
import { bnglWorkerPool } from '../../services/BnglWorkerPool';
import type { BNGLModel } from '../../types';
import type { WorkspaceSnapshot } from '../../services/workspace/workspaceManager';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const ACTIVE_OPFS_SNAPSHOT: WorkspaceSnapshot = {
  workspace: { id: 'proj-opfs', name: 'TestProj', kind: 'opfs', readOnly: false },
  pendingReconnect: null,
  recentWorkspaces: [],
  tree: [
    { name: 'AB.bngl', path: 'AB.bngl', kind: 'file' },
    { name: 'other.bngl', path: 'other.bngl', kind: 'file' },
  ],
  expandedDirs: [],
  openTabs: [],
  activeTabId: null,
  recoveryDrafts: [],
  isLoadingTree: false,
  settings: { autoSaveEnabled: true, notifyOnSave: false },
  simulationControlsByPath: {},
};

function makeFileNavigatorProps(
  overrides: Partial<React.ComponentProps<typeof FileNavigator>> = {},
): React.ComponentProps<typeof FileNavigator> {
  return {
    snapshot: ACTIVE_OPFS_SNAPSHOT,
    capabilities: { localDirectory: true, opfs: true },
    onCloseSidebar: vi.fn(),
    onOpenLocalFolder: vi.fn(async () => false),
    onCreateBrowserProject: vi.fn(async () => false),
    onReconnectWorkspace: vi.fn(async () => false),
    onRemoveRecent: vi.fn(async () => {}),
    onCloseWorkspace: vi.fn(async () => {}),
    onRefreshTree: vi.fn(async () => {}),
    onToggleDirectory: vi.fn(async () => {}),
    onOpenFile: vi.fn(async () => {}),
    onCreateFile: vi.fn(async () => {}),
    onCreateFolder: vi.fn(async () => {}),
    onRenameEntry: vi.fn(async () => {}),
    onDeleteEntry: vi.fn(async () => {}),
    onExportZip: vi.fn(async () => {}),
    onImportZip: vi.fn(async () => {}),
    onApplyRecoveryDraft: vi.fn(async () => {}),
    onDismissRecoveryDraft: vi.fn(async () => {}),
    onOpenFromUrl: vi.fn(async () => {}),
    onUpdateSettings: vi.fn(),
    ...overrides,
  };
}

const ZERO_OBS_MODEL: BNGLModel = {
  name: 'ZeroObs',
  parameters: { kf: 0.1 },
  moleculeTypes: [{ name: 'A', components: [] }],
  species: [{ name: 'A()', initialConcentration: 100 }],
  observables: [],
  reactions: [],
  reactionRules: [{ name: 'R1', reactants: ['A()'], products: [], rate: 'kf', isBidirectional: false }],
};

const ZERO_PARAM_MODEL: BNGLModel = {
  name: 'ZeroParam',
  parameters: {},
  moleculeTypes: [{ name: 'A', components: [] }],
  species: [{ name: 'A()', initialConcentration: 100 }],
  observables: [{ type: 'Molecules', name: 'A_tot', pattern: 'A()' }],
  reactions: [],
  reactionRules: [{ name: 'R1', reactants: ['A()'], products: [], rate: '0.1', isBidirectional: false }],
};

const SIMPLE_MODEL: BNGLModel = {
  name: 'SimpleAB',
  parameters: { ka: 0.1, kd: 0.05 },
  moleculeTypes: [{ name: 'A', components: [] }],
  species: [{ name: 'A()', initialConcentration: 100 }],
  observables: [{ type: 'Molecules', name: 'A_tot', pattern: 'A()' }],
  reactions: [],
  reactionRules: [{ name: 'R1', reactants: ['A()'], products: [], rate: 'ka', isBidirectional: false }],
};

describe('Live Audit 2026-12-29: FileNavigator mutation error handling', () => {
  it('catches duplicate file creation errors inline without rejecting or clearing input', async () => {
    const onCreateFile = vi.fn(async () => {
      throw new Error('File already exists: AB.bngl');
    });
    render(<FileNavigator {...makeFileNavigatorProps({ onCreateFile })} />);

    fireEvent.click(screen.getByRole('button', { name: 'New file' }));
    const input = screen.getByLabelText('New file name') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'AB.bngl' } });
    fireEvent.submit(input.closest('form')!);

    expect(await screen.findByRole('alert')).toHaveTextContent('File already exists: AB.bngl');
    expect((screen.getByLabelText('New file name') as HTMLInputElement).value).toBe('AB.bngl');
  });

  it('catches rename failures inline and keeps the rename input open', async () => {
    const onRenameEntry = vi.fn(async () => {
      throw new Error('Target already exists: other.bngl');
    });
    render(<FileNavigator {...makeFileNavigatorProps({ onRenameEntry })} />);

    fireEvent.click(screen.getByRole('button', { name: 'Rename AB.bngl' }));
    const input = screen.getByLabelText('New name for AB.bngl') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'other.bngl' } });
    fireEvent.submit(input.closest('form')!);

    expect(await screen.findByRole('alert')).toHaveTextContent('Target already exists: other.bngl');
    expect((screen.getByLabelText('New name for AB.bngl') as HTMLInputElement).value).toBe('other.bngl');
  });

  it('catches delete errors and renders a dismissible alert banner', async () => {
    const onDeleteEntry = vi.fn(async () => {
      throw new Error('Permission denied removing AB.bngl');
    });
    render(<FileNavigator {...makeFileNavigatorProps({ onDeleteEntry })} />);

    fireEvent.click(screen.getByRole('button', { name: 'Delete AB.bngl' }));
    fireEvent.click(screen.getByRole('button', { name: /^Delete$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Permission denied removing AB.bngl');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss workspace error' }));
    expect(screen.queryByText(/Permission denied removing AB.bngl/i)).not.toBeInTheDocument();
  });
});

describe('Live Audit 2026-12-29: BioModelsSearch timeout, cancel, and error UX', () => {
  it('shows a tooltip when Search is disabled and allows cancelling a slow search', async () => {
    let capturedSignal: AbortSignal | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        capturedSignal = init?.signal ?? undefined;
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      }),
    );

    render(<BioModelsSearch onImportById={vi.fn()} timeoutMs={10_000} />);
    const searchBtn = screen.getByRole('button', { name: /^Search$/i });
    expect(searchBtn).toBeDisabled();
    expect(searchBtn.getAttribute('title')).toMatch(/keyword/i);

    fireEvent.change(screen.getByLabelText(/Search BioModels repository/i), { target: { value: 'MAPK' } });
    fireEvent.click(searchBtn);

    const cancelBtn = await screen.findByRole('button', { name: /^Cancel$/i });
    fireEvent.click(cancelBtn);

    expect(capturedSignal?.aborted).toBe(true);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^Search$/i })).not.toBeDisabled();
    });
  });

  it('times out hung BioModels requests with beginner-friendly recovery guidance', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      }),
    );

    render(<BioModelsSearch onImportById={vi.fn()} timeoutMs={40} />);
    fireEvent.change(screen.getByLabelText(/Search BioModels repository/i), { target: { value: 'MAPK' } });
    fireEvent.click(screen.getByRole('button', { name: /^Search$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/timed out/i);
  });

  it('rejects HTML responses with a plain-English error instead of raw JSON parse noise', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        headers: { get: (k: string) => (k.toLowerCase() === 'content-type' ? 'text/html; charset=utf-8' : null) },
        json: async () => {
          throw new SyntaxError('Unexpected token <');
        },
      })),
    );

    render(<BioModelsSearch onImportById={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/Search BioModels repository/i), { target: { value: 'EGFR' } });
    fireEvent.click(screen.getByRole('button', { name: /^Search$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/HTML page instead of JSON/i);
  });
});

describe('Live Audit 2026-12-29: Zero-observable & disabled-button beginner guidance', () => {
  it('blocks TrajectoryExplorerTab Run Ensemble on 0-observable models with clear notice and tooltip', () => {
    const runSpy = vi.spyOn(bnglWorkerPool, 'runEnsemble');
    render(<TrajectoryExplorerTab model={ZERO_OBS_MODEL} />);

    const runBtn = screen.getByRole('button', { name: /Run Ensemble/i });
    expect(runBtn).toBeDisabled();
    expect(runBtn.getAttribute('title')).toMatch(/no observables/i);
    expect(screen.getByRole('status')).toHaveTextContent(/no observables defined/i);

    fireEvent.click(runBtn);
    expect(runSpy).not.toHaveBeenCalled();
  });

  it('provides explanatory tooltips on VerificationTab disabled buttons', () => {
    const { rerender } = render(<VerificationTab model={ZERO_OBS_MODEL} results={null} />);
    const addBtn = screen.getByRole('button', { name: /\+ Add Constraint/i });
    expect(addBtn).toBeDisabled();
    expect(addBtn.getAttribute('title')).toMatch(/begin observables/i);

    rerender(<VerificationTab model={SIMPLE_MODEL} results={null} />);
    fireEvent.click(screen.getByRole('button', { name: /\+ Add Constraint/i }));
    const verifyBtn = screen.getByRole('button', { name: /Run Verification/i });
    expect(verifyBtn).toBeDisabled();
    expect(verifyBtn.getAttribute('title')).toMatch(/Run a simulation first/i);
  });

  it('explains disabled Run Estimation and Auto-Generate states in ParameterEstimationTab', () => {
    const { rerender } = render(<ParameterEstimationTab model={SIMPLE_MODEL} />);
    const runBtn = screen.getByRole('button', { name: /Run Estimation/i });
    expect(runBtn).toBeDisabled();
    expect(runBtn.getAttribute('title')).toMatch(/Auto-Generate|paste experimental CSV/i);

    rerender(<ParameterEstimationTab model={ZERO_PARAM_MODEL} />);
    expect(screen.getByRole('button', { name: /Run Estimation/i }).getAttribute('title')).toMatch(/no named parameters/i);
    expect(screen.getAllByRole('status').some((el) => /no named parameters/i.test(el.textContent ?? ''))).toBe(true);

    rerender(<ParameterEstimationTab model={ZERO_OBS_MODEL} />);
    const autoBtn = screen.getByRole('button', { name: /Auto-Generate/i });
    expect(autoBtn).toBeDisabled();
    expect(autoBtn.getAttribute('title')).toMatch(/begin observables/i);
    expect(screen.getByRole('button', { name: /Run Estimation/i }).getAttribute('title')).toMatch(/no observables/i);
  });
});
