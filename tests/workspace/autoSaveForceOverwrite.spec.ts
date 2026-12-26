import { describe, it, expect, vi } from 'vitest';
import { AutoSaveController } from '../../services/workspace/autoSaveController';
import { InMemoryProvider } from '../../services/workspace/providers/inMemoryProvider';
import { hashContent, type ConflictInfo } from '../../services/workspace/types';

describe('AutoSaveController forceOverwrite queuing', () => {
  it('preserves forceOverwrite when called while a conflicting write is already in flight', async () => {
    let now = 40_000;
    const provider = new InMemoryProvider({
      initialFiles: { 'model.bngl': 'v0' },
      clock: () => (now += 100),
    });
    const initialRead = await provider.readFile('model.bngl');
    let baseline = { lastKnownMtime: initialRead.stat.lastModified, lastKnownHash: initialRead.hash };

    // Simulate external disk modification
    provider.simulateExternalEdit('model.bngl', 'external-v1', now + 5000);

    // Pause statFile inside the first in-flight check so forceOverwrite arrives while inFlight.has(path) is true
    let releaseStat!: () => void;
    const statPaused = new Promise<void>((resolve) => {
      releaseStat = resolve;
    });
    const origStat = provider.statFile.bind(provider);
    let statCalls = 0;
    vi.spyOn(provider, 'statFile').mockImplementation(async (path) => {
      statCalls++;
      if (statCalls === 1) {
        await statPaused;
      }
      return origStat(path);
    });

    const conflicts: ConflictInfo[] = [];
    const controller = new AutoSaveController(
      {
        getProvider: () => provider,
        getBaseline: () => baseline,
        onSaving: () => {},
        onSaved: (_path, _content, stat, hash) => {
          baseline = { lastKnownMtime: stat.lastModified, lastKnownHash: hash };
        },
        onConflict: (c) => conflicts.push(c),
        onError: (_p, msg) => {
          throw new Error(msg);
        },
      },
      { debounceMs: 10 },
    );

    // Start an ordinary flush that will hit the external conflict
    controller.schedule('model.bngl', 'local-draft-1');
    const firstFlush = controller.flush('model.bngl');

    // Wait a tick so performSingleWrite is awaiting statFile
    await Promise.resolve();

    // User clicks "Keep Mine" (forceOverwrite) while the first write is still in flight
    const forced = controller.forceOverwrite('model.bngl', 'local-forced-v2');

    // Now let the first in-flight statFile resolve and detect the conflict
    releaseStat();
    await Promise.all([firstFlush, forced]);

    // The explicit forceOverwrite MUST NOT be silently dropped or downgraded to non-forced
    expect((await provider.readFile('model.bngl')).content).toBe('local-forced-v2');
    expect(baseline.lastKnownHash).toBe(hashContent('local-forced-v2'));
    controller.dispose();
  });
});
