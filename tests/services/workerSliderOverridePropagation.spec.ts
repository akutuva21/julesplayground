import { describe, it, expect, vi, afterEach } from 'vitest';
import { parseBNGL } from '../../services/parseBNGL';
import type { BNGLModel, SimulationResults } from '../../types';

const DECAY_MODEL = `begin model
begin parameters
  A0 100
  k 0.5
end parameters
begin molecule types
  A()
  B()
end molecule types
begin seed species
  A() A0
end seed species
begin observables
  Molecules A_tot A()
end observables
begin reaction rules
  R1: A() -> B() k
end reaction rules
end model
`;

/**
 * Create a Worker constructor backed by the real bnglWorker.ts module so
 * BnglService and BnglWorkerPool execute real BNG3 WASM end-to-end.
 */
async function createRealWorkerClass() {
  vi.resetModules();
  const mockPostMessage = vi.fn();
  const mockAddEventListener = vi.fn();
  (globalThis as unknown as { self: unknown }).self = {
    postMessage: mockPostMessage,
    addEventListener: mockAddEventListener,
    location: { origin: '' },
  };
  await import('../../services/bnglWorker');
  const messageHandler = mockAddEventListener.mock.calls.find((c) => c[0] === 'message')?.[1] as (
    event: { origin: string; data: unknown },
  ) => Promise<void>;

  return class RealBnglWorker {
    private listeners: Array<(event: { data: unknown }) => void> = [];
    addEventListener = vi.fn((type: string, listener: (event: { data: unknown }) => void) => {
      if (type === 'message') this.listeners.push(listener);
    });
    removeEventListener = vi.fn((type: string, listener: (event: { data: unknown }) => void) => {
      if (type === 'message') this.listeners = this.listeners.filter((l) => l !== listener);
    });
    terminate = vi.fn();
    postMessage = vi.fn((msg: { id: number; type: string; payload?: unknown }) => {
      const startIndex = mockPostMessage.mock.calls.length;
      void messageHandler({ origin: '', data: msg }).then(async () => {
        if (msg.type === 'cancel') return;
        await vi.waitFor(
          () => {
            const match = mockPostMessage.mock.calls
              .slice(startIndex)
              .find(([res]) => res?.id === msg.id && res?.type !== 'progress');
            if (!match) throw new Error(`waiting for worker response id=${msg.id}`);
          },
          { timeout: 10_000 },
        );
        const match = mockPostMessage.mock.calls
          .slice(startIndex)
          .find(([res]) => res?.id === msg.id && res?.type !== 'progress')![0];
        this.listeners.forEach((l) => l({ data: match }));
      });
    });
  };
}

describe('slider and inferred parameter override propagation across worker APIs', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    delete (globalThis as unknown as { self?: unknown }).self;
  });

  it('applies retained slider overrides in bnglService.parameterScan and inferred overrides in generateNetwork', async () => {
    const RealWorker = await createRealWorkerClass();
    vi.stubGlobal('Worker', RealWorker);

    const { bnglService } = await import('../../services/bnglService');
    const parsed = await bnglService.parse(DECAY_MODEL);

    // Simulate a slider edit changing k from 0.5 to 2.0 via simulatePreparedWithOverrides
    const baseSim = await bnglService.simulatePreparedWithOverrides(
      { k: 2.0 },
      { method: 'ode', t_end: 1, n_steps: 2 },
    );
    expect(baseSim.data[baseSim.data.length - 1].A_tot).toBeCloseTo(100 * Math.exp(-2.0), 2);

    // Parameter scan on A0 without explicit parameterOverrides must inherit k = 2.0
    const scan = await bnglService.parameterScan({
      bnglSource: DECAY_MODEL,
      parameters: [{ name: 'A0', values: [50, 200] }],
      mode: 'one_phase',
      phaseOptions: { method: 'ode', t_end: 1, n_steps: 2 },
    });
    expect(scan.points[0].observables.A_tot).toBeCloseTo(50 * Math.exp(-2.0), 2);
    expect(scan.points[1].observables.A_tot).toBeCloseTo(200 * Math.exp(-2.0), 2);

    // generateNetwork on slider-updated model clone must emit k = 2.0 in generated reaction rates
    const modifiedModel: BNGLModel = {
      ...parsed,
      parameters: { ...parsed.parameters, k: 2.0 },
    };
    const expanded = await bnglService.generateNetwork(modifiedModel);
    expect(expanded.reactions?.[0]?.rateConstant).toBeCloseTo(2.0, 6);

    bnglService.terminate('test cleanup');
  });

  it('propagates inferred slider overrides in BnglWorkerPool.simulate, runEnsemble, and runParameterSweep', async () => {
    const RealWorker = await createRealWorkerClass();
    vi.stubGlobal('Worker', RealWorker);

    const { registerModelSource } = await import('../../services/modelSourceRegistry');
    const {
      BnglWorkerPool,
      isSharedEnsembleResultsHandle,
      materializeSharedSimulationResult,
    } = await import('../../services/BnglWorkerPool');

    const parsed = parseBNGL(DECAY_MODEL);
    registerModelSource(parsed, DECAY_MODEL);

    // Clone with slider edit k = 2.0 (same pattern as App.tsx applyParameterPatch)
    const modifiedModel: BNGLModel = {
      ...parsed,
      parameters: { ...parsed.parameters, k: 2.0 },
    };

    const pool = new BnglWorkerPool(1);

    // 1. pool.simulate
    const single = await pool.simulate(modifiedModel, { method: 'ode', t_end: 1, n_steps: 2 });
    expect(single.data[single.data.length - 1].A_tot).toBeCloseTo(100 * Math.exp(-2.0), 2);

    // 2. pool.runEnsemble (using ODE so expected value is exact)
    const ensemble = await pool.runEnsemble(modifiedModel, { method: 'ode', t_end: 1, n_steps: 2 }, 2);
    const run0: SimulationResults = isSharedEnsembleResultsHandle(ensemble)
      ? materializeSharedSimulationResult(ensemble, 0)
      : ensemble[0];
    const run1: SimulationResults = isSharedEnsembleResultsHandle(ensemble)
      ? materializeSharedSimulationResult(ensemble, 1)
      : ensemble[1];
    expect(run0.data[run0.data.length - 1].A_tot).toBeCloseTo(100 * Math.exp(-2.0), 2);
    expect(run1.data[run1.data.length - 1].A_tot).toBeCloseTo(100 * Math.exp(-2.0), 2);

    // 3. pool.runParameterSweep scanning A0 while keeping baseline slider k = 2.0, and explicitly overriding k on point 2
    const sweep = await pool.runParameterSweep(
      modifiedModel,
      [{ A0: 50 }, { A0: 50, k: 0.1 }],
      { method: 'ode', t_end: 1, n_steps: 2 },
    );
    expect(sweep[0].data[sweep[0].data.length - 1].A_tot).toBeCloseTo(50 * Math.exp(-2.0), 2);
    expect(sweep[1].data[sweep[1].data.length - 1].A_tot).toBeCloseTo(50 * Math.exp(-0.1), 2);

    pool.terminate();
  });
});
