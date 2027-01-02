import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { parseBNGL } from '../../services/parseBNGL';
import { materializeSimulationResult } from '../../services/workerResultTransport';

// Finite 4-molecule linear assembly chain:
// With maxAgg=2: 4 monomers + 3 dimers = 7 species.
// With maxAgg=4: 4 monomers + 3 dimers + 2 trimers + 1 tetramer = 10 species.
const FINITE_CHAIN_MODEL = `begin model
begin parameters
  kf 0.1
end parameters
begin molecule types
  A(x)
  B(x,y)
  C(y,z)
  D(z)
end molecule types
begin seed species
  A(x) 10
  B(x,y) 10
  C(y,z) 10
  D(z) 10
end seed species
begin observables
  Molecules A_tot A()
end observables
begin reaction rules
  A(x) + B(x) -> A(x!1).B(x!1) kf
  B(y) + C(y) -> B(y!1).C(y!1) kf
  C(z) + D(z) -> C(z!1).D(z!1) kf
end reaction rules
end model
`;

// Unbounded polymerizing model without authored generate_network.
const UNBOUNDED_POLYMER_MODEL = `begin model
begin parameters
  kf 0.01
  kr 0.1
end parameters
begin molecule types
  A(l,r)
end molecule types
begin seed species
  A(l,r) 100
end seed species
begin observables
  Molecules A_tot A()
end observables
begin reaction rules
  A(r) + A(l) <-> A(r!1).A(l!1) kf, kr
end reaction rules
end model
`;

describe('bnglWorker persistent session expansion limits and bng3_export_text networkOptions', () => {
  let mockPostMessage: ReturnType<typeof vi.fn>;
  let mockAddEventListener: ReturnType<typeof vi.fn>;
  let messageListener: (event: unknown) => Promise<void>;

  beforeEach(async () => {
    vi.resetModules();
    mockPostMessage = vi.fn();
    mockAddEventListener = vi.fn();
    (globalThis as unknown as { self: unknown }).self = {
      postMessage: mockPostMessage,
      addEventListener: mockAddEventListener,
      location: { origin: '' },
    };
    await import('../../services/bnglWorker');
    const call = mockAddEventListener.mock.calls.find((c) => c[0] === 'message');
    if (!call) throw new Error('Worker did not register a message listener');
    messageListener = call[1];
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    delete (globalThis as unknown as { self?: unknown }).self;
  });

  async function sendWorkerMessage(msg: { id: number; type: string; payload: unknown }) {
    await messageListener({ origin: '', data: msg });
    await vi.waitFor(
      () => {
        const hit = mockPostMessage.mock.calls.find(([res]) => res?.id === msg.id && res?.type !== 'progress');
        if (!hit) throw new Error(`Waiting for response to id=${msg.id}`);
      },
      { timeout: 10_000 },
    );
    return mockPostMessage.mock.calls.find(([res]) => res?.id === msg.id && res?.type !== 'progress')![0];
  }

  it('re-expands cached model when maxAgg changes across repeated simulations (does not reuse stale truncated network)', async () => {
    const model = parseBNGL(FINITE_CHAIN_MODEL);
    const cacheResp = await sendWorkerMessage({
      id: 1,
      type: 'cache_model',
      payload: { model, source: FINITE_CHAIN_MODEL },
    });
    expect(cacheResp.type).toBe('cache_model_success');
    const modelId = cacheResp.payload.modelId as number;

    const sim1Resp = await sendWorkerMessage({
      id: 2,
      type: 'simulate',
      payload: {
        modelId,
        options: {
          method: 'ode',
          t_end: 1,
          n_steps: 2,
          includeSpeciesData: true,
          maxAgg: 2,
        },
      },
    });
    expect(sim1Resp.type).toBe('simulate_success');
    const res1 = materializeSimulationResult(sim1Resp.payload);
    expect(res1.speciesHeaders).toHaveLength(7);

    const sim2Resp = await sendWorkerMessage({
      id: 3,
      type: 'simulate',
      payload: {
        modelId,
        options: {
          method: 'ode',
          t_end: 1,
          n_steps: 2,
          includeSpeciesData: true,
          maxAgg: 4,
        },
      },
    });
    expect(sim2Resp.type).toBe('simulate_success');
    const res2 = materializeSimulationResult(sim2Resp.payload);
    expect(res2.speciesHeaders).toHaveLength(10);

    await sendWorkerMessage({ id: 4, type: 'release_model', payload: { modelId } });
  });

  it('forwards cached model.networkOptions limits in bng3_export_text for network-dependent formats', async () => {
    const model = parseBNGL(FINITE_CHAIN_MODEL);
    model.networkOptions = { maxAgg: 2, maxSpecies: 20 };

    const cacheResp = await sendWorkerMessage({
      id: 10,
      type: 'cache_model',
      payload: { model, source: FINITE_CHAIN_MODEL },
    });
    expect(cacheResp.type).toBe('cache_model_success');
    const modelId = cacheResp.payload.modelId as number;

    const exportResp = await sendWorkerMessage({
      id: 11,
      type: 'bng3_export_text',
      payload: { modelId, format: 'net' },
    });
    expect(exportResp.type).toBe('bng3_export_text_success');
    const netText = String(exportResp.payload.text);
    const speciesBlock = netText.match(/begin species([\s\S]*?)end species/i)?.[1] ?? '';
    const speciesLines = speciesBlock
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => /^\d+\s+/.test(l));
    expect(speciesLines).toHaveLength(7);

    await sendWorkerMessage({ id: 12, type: 'release_model', payload: { modelId } });
  });

  it('simulates cached unbounded polymer model with maxAgg without hanging in baseline saveConcentrations', async () => {
    const model = parseBNGL(UNBOUNDED_POLYMER_MODEL);
    model.networkOptions = { maxAgg: 3, maxSpecies: 20 };

    const cacheResp = await sendWorkerMessage({
      id: 20,
      type: 'cache_model',
      payload: { model, source: UNBOUNDED_POLYMER_MODEL },
    });
    expect(cacheResp.type).toBe('cache_model_success');
    const modelId = cacheResp.payload.modelId as number;

    const simResp = await sendWorkerMessage({
      id: 21,
      type: 'simulate',
      payload: {
        modelId,
        options: {
          method: 'ode',
          t_end: 1,
          n_steps: 2,
          includeSpeciesData: true,
        },
      },
    });
    expect(simResp.type).toBe('simulate_success');
    const res = materializeSimulationResult(simResp.payload);
    expect(res.speciesHeaders).toHaveLength(3);

    await sendWorkerMessage({ id: 22, type: 'release_model', payload: { modelId } });
  });
});
