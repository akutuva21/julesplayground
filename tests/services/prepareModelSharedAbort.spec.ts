import { describe, it, expect, vi, afterEach } from 'vitest';
import type { BNGLModel } from '../../types';

const MODEL: BNGLModel = {
  name: 'Shared',
  parameters: { k: 1 },
  moleculeTypes: [],
  species: [],
  observables: [],
  reactions: [],
  reactionRules: [],
};

describe('bnglService.prepareModel shared cache request cancellation', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('does not reject a second caller when the first caller aborts the shared cache_model request', async () => {
    vi.resetModules();
    const posted: any[] = [];
    let worker: { emit: (data: unknown) => void } | undefined;
    class MockWorker {
      listeners = new Map<string, Array<(e: unknown) => void>>();
      constructor() { worker = { emit: (data) => (this.listeners.get('message') ?? []).forEach((fn) => fn({ data })) }; }
      addEventListener(type: string, fn: (e: unknown) => void) {
        this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]);
      }
      removeEventListener() {}
      postMessage(msg: any) { posted.push(msg); }
      terminate() {}
    }
    vi.stubGlobal('Worker', MockWorker);
    const { bnglService } = await import('../../services/bnglService');
    try {
      const first = new AbortController();
      const firstRun = bnglService.simulate(MODEL, { method: 'ode', t_end: 1, n_steps: 1 }, { signal: first.signal });
      const secondRun = bnglService.simulatePreparedWithOverrides(
        { k: 2 },
        { method: 'ode', t_end: 1, n_steps: 1 },
        { signal: new AbortController().signal },
        MODEL,
      );
      await Promise.resolve();
      first.abort();
      await expect(firstRun).rejects.toMatchObject({ name: 'AbortError' });

      // The surviving caller must still get a cached model and a simulation.
      for (let i = 0; i < 20 && !posted.some((m) => m.type === 'simulate'); i++) {
        const cache = [...posted].reverse().find((m) => m.type === 'cache_model');
        if (cache && !cache.answered) {
          cache.answered = true;
          worker!.emit({ id: cache.id, type: 'cache_model_success', payload: { modelId: 7 } });
        }
        await new Promise((r) => setTimeout(r, 0));
      }
      const sim = posted.find((m) => m.type === 'simulate');
      expect(sim?.payload).toMatchObject({ modelId: 7, parameterOverrides: { k: 2 } });
      worker!.emit({ id: sim.id, type: 'simulate_success', payload: { headers: ['time'], data: [{ time: 0 }] } });
      await expect(secondRun).resolves.toMatchObject({ headers: ['time'] });
    } finally {
      bnglService.terminate();
    }
  });
});
