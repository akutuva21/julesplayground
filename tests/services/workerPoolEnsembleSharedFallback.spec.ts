import { describe, it, expect, vi, afterEach } from 'vitest';
import { BnglWorkerPool, isSharedEnsembleResultsHandle } from '../../services/BnglWorkerPool';
import { parseBNGL } from '../../services/parseBNGL';
import type { SimulationResults } from '../../types';

describe('BnglWorkerPool.runEnsemble shared-output rich payload and variable-length safeguards', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('preserves speciesData and firingLog instead of silently discarding them via SharedEnsembleResultsHandle', async () => {
    const workerRequests: Array<{ type: string; sharedOutput?: unknown }> = [];

    class RichPayloadWorker {
      handlers: Array<(event: { data: unknown }) => void> = [];
      addEventListener = vi.fn((event: string, handler: (event: { data: unknown }) => void) => {
        if (event === 'message') this.handlers.push(handler);
      });
      removeEventListener = vi.fn((event: string, handler: (event: { data: unknown }) => void) => {
        if (event === 'message') this.handlers = this.handlers.filter((h) => h !== handler);
      });
      terminate = vi.fn();
      postMessage = vi.fn((request: { id: number; type: string; payload?: Record<string, unknown> }) => {
        workerRequests.push({ type: request.type, sharedOutput: request.payload?.sharedOutput });
        if (request.type === 'cache_model') {
          queueMicrotask(() => this.emit({ id: request.id, type: 'cache_model_success', payload: { modelId: 1 } }));
        } else if (request.type === 'simulate') {
          const seed = Number((request.payload?.options as { seed?: number } | undefined)?.seed ?? 0);
          queueMicrotask(() => {
            if (request.payload?.sharedOutput) {
              const desc = request.payload.sharedOutput as {
                slot: number;
                valuesBuffer: SharedArrayBuffer;
                completionBuffer: SharedArrayBuffer;
              };
              const values = new Float64Array(desc.valuesBuffer);
              const completion = new Int32Array(desc.completionBuffer);
              values[desc.slot * 2] = 0;
              values[desc.slot * 2 + 1] = seed;
              Atomics.store(completion, desc.slot, 1);
              this.emit({ id: request.id, type: 'simulate_shared_success', payload: { slot: desc.slot } });
              return;
            }
            this.emit({
              id: request.id,
              type: 'simulate_success',
              payload: {
                headers: ['time', 'A_tot'],
                data: [{ time: 0, A_tot: seed }],
                speciesHeaders: ['A()'],
                speciesData: [{ 'A()': seed }],
                firingLog: [{ time: 0.5, reactionIndex: 0, ruleName: 'R1', propensity: 1 }],
              } satisfies SimulationResults,
            });
          });
        } else if (request.type === 'release_model') {
          queueMicrotask(() => this.emit({ id: request.id, type: 'release_model_success', payload: { modelId: 1 } }));
        }
      });
      emit(data: unknown) {
        this.handlers.forEach((h) => h({ data }));
      }
    }

    vi.stubGlobal('Worker', RichPayloadWorker);
    const pool = new BnglWorkerPool(2);
    const results = await pool.runEnsemble(
      {} as never,
      { method: 'ssa', t_end: 1, n_steps: 1, includeSpeciesData: true, recordFirings: true },
      4,
    );

    expect(isSharedEnsembleResultsHandle(results)).toBe(false);
    expect(Array.isArray(results)).toBe(true);
    if (!Array.isArray(results)) throw new Error('Expected SimulationResults[]');
    expect(results).toHaveLength(4);
    expect(results[3].speciesHeaders).toEqual(['A()']);
    expect(results[3].speciesData).toEqual([{ 'A()': 3 }]);
    expect(results[3].firingLog).toHaveLength(1);
    expect(workerRequests.every((r) => r.sharedOutput === undefined)).toBe(true);
  });

  it('does not crash when a real BNG3 worker receives a late variable-length trajectory during a shared ensemble', async () => {
    vi.resetModules();
    const stopModel = `begin model
begin parameters
  k 1.0
end parameters
begin molecule types
  A()
  B()
end molecule types
begin seed species
  A() 5
end seed species
begin observables
  Molecules A_tot A()
end observables
begin reaction rules
  R1: A() -> B() k
end reaction rules
end model`;
    const parsedModel = parseBNGL(stopModel);

    // Bridge real bnglWorker into a Worker class so BnglWorkerPool runs real BNG3 WASM
    const workerMessages = new Map<object, Array<(ev: { data: unknown }) => void>>();
    const mockPostMessage = vi.fn();
    const mockAddEventListener = vi.fn();
    (globalThis as unknown as { self: unknown }).self = {
      postMessage: mockPostMessage,
      addEventListener: mockAddEventListener,
      location: { origin: '' },
    };
    await import('../../services/bnglWorker');
    const workerOnMessage = mockAddEventListener.mock.calls.find((c) => c[0] === 'message')?.[1] as (
      ev: { origin: string; data: unknown },
    ) => Promise<void>;

    class RealSingleWorkerBridge {
      handlers: Array<(ev: { data: unknown }) => void> = [];
      constructor() {
        workerMessages.set(this, this.handlers);
      }
      addEventListener = vi.fn((event: string, handler: (ev: { data: unknown }) => void) => {
        if (event === 'message') this.handlers.push(handler);
      });
      removeEventListener = vi.fn((event: string, handler: (ev: { data: unknown }) => void) => {
        if (event === 'message') this.handlers = this.handlers.filter((h) => h !== handler);
      });
      terminate = vi.fn();
      postMessage = vi.fn((req: { id: number; type: string; payload?: Record<string, unknown> }) => {
        const beforeCount = mockPostMessage.mock.calls.length;
        // Simulate a late unexpected truncation (e.g., maxEvents hit on run 2 while runs 0..1 had full length)
        void workerOnMessage({ origin: '', data: req }).then(async () => {
          await vi.waitFor(() => {
            const matching = mockPostMessage.mock.calls
              .slice(beforeCount)
              .find(([res]) => res?.id === req.id && res?.type !== 'progress');
            if (!matching) throw new Error(`waiting for ${req.id}`);
          });
          const matching = mockPostMessage.mock.calls
            .slice(beforeCount)
            .find(([res]) => res?.id === req.id && res?.type !== 'progress')![0];
          this.handlers.forEach((h) => h({ data: matching }));
        });
      });
    }

    // Use a worker that produces matching lengths on runs 0..1 (initial wave on 2 workers)
    // and a shorter early-stopped trajectory on run 2 (post-pilot shared slot).
    let simCallIndex = 0;
    class LateMismatchWorker {
      handlers: Array<(ev: { data: unknown }) => void> = [];
      addEventListener = vi.fn((event: string, handler: (ev: { data: unknown }) => void) => {
        if (event === 'message') this.handlers.push(handler);
      });
      removeEventListener = vi.fn((event: string, handler: (ev: { data: unknown }) => void) => {
        if (event === 'message') this.handlers = this.handlers.filter((h) => h !== handler);
      });
      terminate = vi.fn();
      postMessage = vi.fn((req: { id: number; type: string; payload?: Record<string, unknown> }) => {
        if (req.type === 'cache_model') {
          queueMicrotask(() => this.emit({ id: req.id, type: 'cache_model_success', payload: { modelId: 10 } }));
        } else if (req.type === 'simulate') {
          const callIdx = simCallIndex++;
          const seed = Number((req.payload?.options as { seed?: number } | undefined)?.seed ?? callIdx);
          queueMicrotask(() => {
            const isShort = callIdx === 2;
            const rows = isShort
              ? [{ time: 0, A_tot: 5 }, { time: 1, A_tot: 0 }]
              : [{ time: 0, A_tot: 5 }, { time: 1, A_tot: 3 }, { time: 2, A_tot: 1 }];
            const sharedOutput = req.payload?.sharedOutput as
              | { slot: number; rowCount: number; columnCount: number; headers: string[]; valuesBuffer: SharedArrayBuffer; completionBuffer: SharedArrayBuffer }
              | undefined;
            if (sharedOutput && rows.length === sharedOutput.rowCount) {
              const values = new Float64Array(sharedOutput.valuesBuffer);
              const completion = new Int32Array(sharedOutput.completionBuffer);
              let off = sharedOutput.slot * sharedOutput.rowCount * sharedOutput.columnCount;
              for (const row of rows) {
                values[off++] = row.time;
                values[off++] = row.A_tot;
              }
              Atomics.store(completion, sharedOutput.slot, 1);
              this.emit({ id: req.id, type: 'simulate_shared_success', payload: { slot: sharedOutput.slot } });
            } else {
              this.emit({
                id: req.id,
                type: 'simulate_success',
                payload: { headers: ['time', 'A_tot'], data: rows, seed },
              });
            }
          });
        } else if (req.type === 'release_model') {
          queueMicrotask(() => this.emit({ id: req.id, type: 'release_model_success', payload: { modelId: 10 } }));
        }
      });
      emit(data: unknown) {
        this.handlers.forEach((h) => h({ data }));
      }
    }

    // 1. Test real bnglWorker graceful fallback when sharedOutput rowCount mismatches real BNG3 output
    const bridge = new RealSingleWorkerBridge();
    const responses: Array<{ id: number; type: string; payload: unknown }> = [];
    bridge.addEventListener('message', (ev) => {
      responses.push(ev.data as { id: number; type: string; payload: unknown });
    });
    const sendAndWait = async (msg: { id: number; type: string; payload: Record<string, unknown> }) => {
      bridge.postMessage(msg);
      await vi.waitFor(() => {
        if (!responses.some((r) => r.id === msg.id)) throw new Error('wait');
      });
      return responses.find((r) => r.id === msg.id)!;
    };

    const cacheRes = await sendAndWait({
      id: 1,
      type: 'cache_model',
      payload: { model: parsedModel, source: stopModel },
    });
    const modelId = (cacheRes.payload as { modelId: number }).modelId;
    const sharedBuf = new SharedArrayBuffer(Float64Array.BYTES_PER_ELEMENT * 1 * 99 * 2);
    const compBuf = new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT * 1);
    const mismatchRes = await sendAndWait({
      id: 2,
      type: 'simulate',
      payload: {
        modelId,
        options: { method: 'ssa', t_end: 2, n_steps: 2, seed: 1 },
        sharedOutput: {
          slot: 0,
          runCount: 1,
          rowCount: 99,
          columnCount: 2,
          headers: ['time', 'A_tot'],
          valuesBuffer: sharedBuf,
          completionBuffer: compBuf,
        },
      },
    });
    expect(mismatchRes.type).toBe('simulate_success');
    expect(Atomics.load(new Int32Array(compBuf), 0)).toBe(0);
    await sendAndWait({ id: 3, type: 'release_model', payload: { modelId } });
    delete (globalThis as unknown as { self?: unknown }).self;

    // 2. Test BnglWorkerPool seamlessly falling back from shared handle to SimulationResults[]
    vi.stubGlobal('Worker', LateMismatchWorker);
    const pool = new BnglWorkerPool(2);
    const results = await pool.runEnsemble({} as never, { method: 'ssa', t_end: 2, n_steps: 2 }, 4);
    expect(isSharedEnsembleResultsHandle(results)).toBe(false);
    expect(Array.isArray(results)).toBe(true);
    if (!Array.isArray(results)) throw new Error('Expected SimulationResults[]');
    expect(results).toHaveLength(4);
    expect(results[0].data).toHaveLength(3);
    expect(results[1].data).toHaveLength(3);
    expect(results[2].data).toHaveLength(2);
    expect(results[3].data).toHaveLength(3);
  });
});
