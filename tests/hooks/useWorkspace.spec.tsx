// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';

const mockInitialize = vi.fn().mockResolvedValue(undefined);
const mockOpenScratchTab = vi.fn();
let mockSnapshot = {
  workspace: null,
  pendingReconnect: null,
  recentWorkspaces: [] as Array<{ id: string }>,
  tree: [],
  expandedDirs: [],
  openTabs: [] as Array<{ id: string; title: string }>,
  activeTabId: null as string | null,
  recoveryDrafts: [],
  isLoadingTree: false,
  settings: { autoSaveEnabled: true, notifyOnSave: false },
  simulationControlsByPath: {},
};
const snapshotListeners = new Set<(snap: typeof mockSnapshot) => void>();

const mockWorkspaceManager = {
  subscribe: vi.fn((listener: (snap: typeof mockSnapshot) => void) => {
    snapshotListeners.add(listener);
    return () => snapshotListeners.delete(listener);
  }),
  onNotice: vi.fn(() => () => {}),
  getSnapshot: vi.fn(() => mockSnapshot),
  initialize: mockInitialize,
  openScratchTab: vi.fn((params: { title?: string | null }) => {
    mockOpenScratchTab(params);
    mockSnapshot = {
      ...mockSnapshot,
      openTabs: [{ id: 'scratch-1', title: params.title ?? 'Untitled.bngl' }],
      activeTabId: 'scratch-1',
    };
    snapshotListeners.forEach((listener) => listener(mockSnapshot));
  }),
  hasUnsavedDiskChanges: vi.fn(() => false),
  getActiveTab: vi.fn(() => null),
};

vi.mock('../../services/workspace/workspaceManager', () => ({
  workspaceManager: mockWorkspaceManager,
}));

describe('useWorkspace deferred cold-load hydration', () => {
  const originalIndexedDB = globalThis.indexedDB;

  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    localStorage.clear();
    snapshotListeners.clear();
    mockSnapshot = {
      workspace: null,
      pendingReconnect: null,
      recentWorkspaces: [],
      tree: [],
      expandedDirs: [],
      openTabs: [],
      activeTabId: null,
      recoveryDrafts: [],
      isLoadingTree: false,
      settings: { autoSaveEnabled: true, notifyOnSave: false },
      simulationControlsByPath: {},
    };
  });

  afterEach(() => {
    cleanup();
    Object.defineProperty(globalThis, 'indexedDB', {
      value: originalIndexedDB,
      configurable: true,
      writable: true,
    });
  });

  it('skips loading workspaceManager on cold mount when no persisted workspace exists, then hydrates on first action', async () => {
    Object.defineProperty(globalThis, 'indexedDB', {
      value: { databases: vi.fn().mockResolvedValue([]) },
      configurable: true,
      writable: true,
    });

    const { useWorkspace } = await import('../../src/hooks/useWorkspace');
    let managerRef: ReturnType<typeof useWorkspace>['manager'] | null = null;

    const Harness: React.FC = () => {
      const ws = useWorkspace();
      managerRef = ws.manager;
      return <div data-testid="active-tab">{ws.activeTab?.title ?? 'none'}</div>;
    };

    render(<Harness />);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 220));
    });

    expect(mockInitialize).not.toHaveBeenCalled();
    expect(screen.getByTestId('active-tab').textContent).toBe('none');

    // First user action loads workspaceManager, initializes it, and attaches live snapshots.
    act(() => {
      managerRef?.openScratchTab({ title: 'Demo.bngl', content: 'begin model\nend model' });
    });

    await waitFor(() => {
      expect(mockInitialize).toHaveBeenCalledTimes(1);
      expect(mockOpenScratchTab).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('active-tab').textContent).toBe('Demo.bngl');
    });
  });

  it('hydrates workspaceManager on mount when bng-playground-workspace-db exists', async () => {
    Object.defineProperty(globalThis, 'indexedDB', {
      value: {
        databases: vi.fn().mockResolvedValue([{ name: 'bng-playground-workspace-db', version: 1 }]),
      },
      configurable: true,
      writable: true,
    });

    const { useWorkspace } = await import('../../src/hooks/useWorkspace');

    const Harness: React.FC = () => {
      const ws = useWorkspace();
      return <div data-testid="tabs-count">{ws.snapshot.openTabs.length}</div>;
    };

    render(<Harness />);

    await waitFor(() => {
      expect(mockInitialize).toHaveBeenCalledTimes(1);
    });
  });
});
