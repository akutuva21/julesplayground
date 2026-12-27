// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import {
  formatRemoteFetchError,
  validateAndNormalizeModelUrl,
  validateRemoteModelResponse,
} from '../../src/utils/remoteModelUrl';
import { formatExportErrorMessage } from '../../services/simulationErrorFormatter';
import { FileNavigator } from '../../components/workspace/FileNavigator';
import { BifurcationTab } from '../../components/tabs/BifurcationTab';
import { FIMTab } from '../../components/tabs/FIMTab';
import { ParameterScanTab } from '../../components/tabs/ParameterScanTab';
import type { BNGLModel } from '../../types';
import type { WorkspaceSnapshot } from '../../services/workspace/workspaceManager';

afterEach(() => {
  cleanup();
});

const EMPTY_SNAPSHOT: WorkspaceSnapshot = {
  workspace: null,
  tree: [],
  expandedDirs: [],
  openTabs: [],
  activeTabId: null,
  recentWorkspaces: [],
  recoveryDrafts: [],
  settings: {
    autoSave: true,
    autoSaveDelayMs: 800,
    confirmBeforeDelete: true,
  },
  isScanning: false,
  error: null,
};

const ZERO_PARAM_MODEL: BNGLModel = {
  name: 'ZeroParam',
  parameters: {},
  moleculeTypes: [{ name: 'A', components: [] }, { name: 'B', components: [] }],
  species: [
    { name: 'A()', initialConcentration: 100 },
    { name: 'B()', initialConcentration: 0 },
  ],
  observables: [
    { type: 'Molecules', name: 'A_tot', pattern: 'A()' },
    { type: 'Molecules', name: 'B_tot', pattern: 'B()' },
  ],
  reactions: [],
  reactionRules: [
    {
      name: 'R1',
      reactants: ['A()'],
      products: ['B()'],
      rate: '0.1',
      isBidirectional: false,
    },
  ],
};

function makeFileNavigatorProps(
  overrides: Partial<React.ComponentProps<typeof FileNavigator>> = {},
): React.ComponentProps<typeof FileNavigator> {
  return {
    snapshot: EMPTY_SNAPSHOT,
    capabilities: { localDirectory: false, opfs: true },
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
    onOpenFromUrl: vi.fn(async () => undefined),
    onUpdateSettings: vi.fn(),
    ...overrides,
  };
}

describe('Live Audit 2026-12-27: remoteModelUrl helpers', () => {
  it('rejects empty, malformed, and non-http(s) URLs with beginner-friendly errors', () => {
    expect(validateAndNormalizeModelUrl('   ').ok).toBe(false);

    const malformed = validateAndNormalizeModelUrl('not-a-valid-url');
    expect(malformed.ok).toBe(false);
    if (!malformed.ok) {
      expect(malformed.error).toMatch(/https?:\/\//i);
    }

    const ftp = validateAndNormalizeModelUrl('ftp://example.com/model.bngl');
    expect(ftp.ok).toBe(false);
    if (!ftp.ok) {
      expect(ftp.error).toMatch(/only http:\/\/ and https:\/\//i);
    }
  });

  it('normalizes GitHub blob links to raw.githubusercontent.com', () => {
    const res = validateAndNormalizeModelUrl(
      'https://github.com/RuleWorld/rulehub/blob/main/Contributed/AB/AB.bngl',
    );
    expect(res).toEqual({
      ok: true,
      url: 'https://raw.githubusercontent.com/RuleWorld/rulehub/main/Contributed/AB/AB.bngl',
      fileName: 'AB.bngl',
      normalizedFromGitHubBlob: true,
    });
  });

  it('rejects HTML responses and empty payloads', () => {
    expect(validateRemoteModelResponse('text/plain', '   ').ok).toBe(false);
    const htmlByHeader = validateRemoteModelResponse('text/html; charset=utf-8', 'begin model\nend model');
    expect(htmlByHeader.ok).toBe(false);
    const htmlByBody = validateRemoteModelResponse('text/plain', '<!DOCTYPE html><html><body>404</body></html>');
    expect(htmlByBody.ok).toBe(false);
    expect(validateRemoteModelResponse('text/plain', 'begin model\nend model').ok).toBe(true);
  });

  it('explains network/CORS fetch TypeErrors plainly', () => {
    const msg = formatRemoteFetchError(new TypeError('Failed to fetch'));
    expect(msg).toMatch(/CORS|network/i);
  });
});

describe('Live Audit 2026-12-27: FileNavigator Open From URL UX', () => {
  it('shows inline role="alert" and preserves input on malformed URL without calling onOpenFromUrl', async () => {
    const onOpenFromUrl = vi.fn(async () => undefined);
    render(<FileNavigator {...makeFileNavigatorProps({ onOpenFromUrl })} />);

    const input = screen.getByLabelText(/open from url/i) as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'not-a-valid-url' } });
    fireEvent.click(screen.getByRole('button', { name: /^open$/i }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/valid url/i);
    expect(input.value).toBe('not-a-valid-url');
    expect(onOpenFromUrl).not.toHaveBeenCalled();
  });

  it('preserves user URL and shows inline alert when onOpenFromUrl returns an error', async () => {
    const onOpenFromUrl = vi.fn(async () => 'HTTP 404 fetching URL');
    render(<FileNavigator {...makeFileNavigatorProps({ onOpenFromUrl })} />);

    const input = screen.getByLabelText(/open from url/i) as HTMLInputElement;
    const badUrl = 'https://example.com/missing.bngl';
    fireEvent.change(input, { target: { value: badUrl } });
    fireEvent.click(screen.getByRole('button', { name: /^open$/i }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('HTTP 404 fetching URL');
    expect(input.value).toBe(badUrl);
  });

  it('clears input only when onOpenFromUrl succeeds', async () => {
    const onOpenFromUrl = vi.fn(async () => undefined);
    render(<FileNavigator {...makeFileNavigatorProps({ onOpenFromUrl })} />);

    const input = screen.getByLabelText(/open from url/i) as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'https://example.com/model.bngl' } });
    fireEvent.click(screen.getByRole('button', { name: /^open$/i }));

    await waitFor(() => {
      expect(input.value).toBe('');
    });
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('Live Audit 2026-12-27: Export error formatting', () => {
  it('surfaces real engine error messages instead of "Check console for details"', () => {
    const err = new Error('[EXPORT_ERROR] Network generation exhausted memory (std::bad_alloc). Consider setting max_iter.');
    const formatted = formatExportErrorMessage('ODE file', err);
    expect(formatted).toContain('Failed to export ODE file:');
    expect(formatted).toContain('Network generation exhausted memory');
    expect(formatted.toLowerCase()).not.toContain('check console');
  });

  it('handles empty or non-Error values gracefully', () => {
    expect(formatExportErrorMessage('SBML', new Error(''))).toBe('Failed to export SBML.');
    expect(formatExportErrorMessage('NET file', 'custom reason')).toBe('Failed to export NET file: custom reason');
  });
});

describe('Live Audit 2026-12-27: Zero-parameter & disabled-button beginner guidance', () => {
  it('BifurcationTab explains why Run Continuation is disabled on zero-parameter models', () => {
    render(
      <BifurcationTab
        model={ZERO_PARAM_MODEL}
        results={null}
        onSimulate={vi.fn()}
        onCancelSimulation={vi.fn()}
        isSimulating={false}
      />,
    );

    const runBtn = screen.getByRole('button', { name: /run continuation/i }) as HTMLButtonElement;
    expect(runBtn.disabled).toBe(true);
    expect(runBtn.getAttribute('title')).toMatch(/no named parameters/i);

    const alert = screen.getByRole('alert');
    expect(alert.textContent).toMatch(/no named parameters/i);
  });

  it('FIMTab explains zero-parameter models and provides tooltips on both Run buttons', () => {
    render(<FIMTab model={ZERO_PARAM_MODEL} />);

    const runBtns = screen.getAllByRole('button', { name: /run local sensitivity analysis/i }) as HTMLButtonElement[];
    expect(runBtns.length).toBe(2);
    for (const btn of runBtns) {
      expect(btn.disabled).toBe(true);
      expect(btn.getAttribute('title')).toMatch(/no named parameters/i);
    }

    const status = screen.getByRole('status');
    expect(status.textContent).toMatch(/no named parameters/i);

    const paramGroup = screen.getByRole('group', { name: /parameters to include/i });
    expect(paramGroup.textContent).toMatch(/begin parameters/i);
  });

  it('ParameterScanTab exposes validation error as title tooltip on disabled Run Scan button', () => {
    render(<ParameterScanTab model={ZERO_PARAM_MODEL} />);

    const stepsInput = screen.getByLabelText(/scan points/i);
    fireEvent.change(stepsInput, { target: { value: '0' } });

    const runBtn = screen.getByRole('button', { name: /run scan/i }) as HTMLButtonElement;
    expect(runBtn.disabled).toBe(true);
    expect(runBtn.getAttribute('title')).toMatch(/whole number between 1 and 400/i);
  });
});
