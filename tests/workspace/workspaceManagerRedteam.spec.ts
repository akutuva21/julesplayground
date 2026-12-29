import { describe, it, expect } from 'vitest';
import { WorkspaceManager } from '../../services/workspace/workspaceManager';
import { InMemoryProvider } from '../../services/workspace/providers/inMemoryProvider';

describe('WorkspaceManager save, directory rename, and async race regressions', () => {
  it('saves dirty edits via saveNow() even when autoSaveEnabled is false and after a transient write error', async () => {
    const provider = new InMemoryProvider({
      initialFiles: { 'model.bngl': 'v1' },
    });
    const mgr = new WorkspaceManager({ autoSaveDebounceMs: 25, pollIntervalMs: 60_000 });
    await mgr.attachProvider(provider);

    mgr.updateSettings({ autoSaveEnabled: false });
    mgr.updateActiveContent('v2-manual');
    expect(mgr.getActiveTab()?.saveState).toBe('dirty');

    await mgr.saveNow();
    expect((await provider.readFile('model.bngl')).content).toBe('v2-manual');
    expect(mgr.getActiveTab()?.saveState).toBe('saved');

    // Simulate a transient write error followed by a manual save retry
    const origWrite = provider.writeFile.bind(provider);
    let failOnce = true;
    provider.writeFile = async (path, content) => {
      if (failOnce) {
        failOnce = false;
        throw new Error('EACCES transient');
      }
      return origWrite(path, content);
    };

    mgr.updateActiveContent('v3-retry');
    await mgr.saveNow();
    expect(mgr.getActiveTab()?.saveState).toBe('error');

    await mgr.saveNow();
    expect((await provider.readFile('model.bngl')).content).toBe('v3-retry');
    expect(mgr.getActiveTab()?.saveState).toBe('saved');

    mgr.dispose();
  });

  it('flushes nested open tabs and remaps expandedDirs when renaming a directory', async () => {
    const provider = new InMemoryProvider({
      initialFiles: {
        'dirA/sub.bngl': 'sub-v1',
        'dirA/nested/inner.bngl': 'inner-v1',
      },
    });
    const mgr = new WorkspaceManager({ autoSaveDebounceMs: 40, pollIntervalMs: 60_000 });
    await mgr.attachProvider(provider);

    await mgr.expandDirectory('dirA');
    await mgr.expandDirectory('dirA/nested');
    const subTab = await mgr.openFile('dirA/sub.bngl');
    expect(subTab).not.toBeNull();

    // Queue a debounced auto-save on a child file, then immediately rename the parent directory
    mgr.updateTabContent(subTab!.id, 'sub-v2-pending');
    await mgr.renameEntry('dirA', 'dirB');

    // Wait longer than the old debounce timer to prove no stale write resurrects dirA/sub.bngl
    await new Promise((r) => setTimeout(r, 80));

    expect(await provider.statFile('dirA/sub.bngl')).toBeNull();
    expect((await provider.readFile('dirB/sub.bngl')).content).toBe('sub-v2-pending');
    expect(mgr.getSnapshot().expandedDirs).toContain('dirB');
    expect(mgr.getSnapshot().expandedDirs).toContain('dirB/nested');
    expect(mgr.getSnapshot().expandedDirs).not.toContain('dirA');

    await mgr.deleteEntry('dirB');
    expect(mgr.getSnapshot().expandedDirs).not.toContain('dirB');
    expect(mgr.getSnapshot().expandedDirs).not.toContain('dirB/nested');

    mgr.dispose();
  });

  it('does not clobber local edits typed while checkActiveFileExternalChange readFile is in flight', async () => {
    let now = 10_000;
    const provider = new InMemoryProvider({
      initialFiles: { 'model.bngl': 'v1' },
      clock: () => (now += 100),
    });
    const mgr = new WorkspaceManager({ autoSaveDebounceMs: 500, pollIntervalMs: 60_000 });
    await mgr.attachProvider(provider);

    // External change arrives on disk while the buffer is still clean
    provider.simulateExternalEdit('model.bngl', 'v2-external', now + 1000);

    // Pause readFile mid-flight to simulate user typing before readFile resolves
    const origRead = provider.readFile.bind(provider);
    let releaseRead!: () => void;
    const readStarted = new Promise<void>((resolve) => {
      provider.readFile = async (path, maxBytes) => {
        resolve();
        await new Promise<void>((r) => {
          releaseRead = r;
        });
        return origRead(path, maxBytes);
      };
    });

    const checkPromise = mgr.checkActiveFileExternalChange();
    await readStarted;

    // User edits the file while external-change read is in flight
    mgr.updateActiveContent('v2-local-typed-during-poll');
    releaseRead();
    await checkPromise;

    // Must raise a conflict preserving local edits, NOT silently overwrite with v2-external
    expect(mgr.getActiveTab()?.content).toBe('v2-local-typed-during-poll');
    expect(mgr.getActiveTab()?.saveState).toBe('conflict');
    expect(mgr.getActiveTab()?.conflict?.diskContent).toBe('v2-external');

    mgr.dispose();
  });

  it('deduplicates concurrent openFile calls for the same path', async () => {
    const provider = new InMemoryProvider({
      initialFiles: { 'first.bngl': 'a', 'second.bngl': 'b' },
    });
    const origRead = provider.readFile.bind(provider);
    provider.readFile = async (path, maxBytes) => {
      await new Promise((r) => setTimeout(r, 15));
      return origRead(path, maxBytes);
    };

    const mgr = new WorkspaceManager({ autoSaveDebounceMs: 25, pollIntervalMs: 60_000 });
    await mgr.attachProvider(provider);

    const [t1, t2] = await Promise.all([
      mgr.openFile('second.bngl'),
      mgr.openFile('second.bngl'),
    ]);

    expect(t1?.id).toBe(t2?.id);
    expect(mgr.getSnapshot().openTabs.filter((t) => t.path === 'second.bngl')).toHaveLength(1);

    mgr.dispose();
  });
});
