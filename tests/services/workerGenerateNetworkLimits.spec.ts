import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { parseBNGL } from '../../services/parseBNGL';
import * as bng3Loader from '../../services/bng3Loader';

const POLYMER_MODEL = `begin model
begin parameters
  kf 0.1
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
  A(r) + A(l) -> A(r!1).A(l!1) kf
end reaction rules
end model
`;

describe('bnglWorker generate_network and get_prepared_network limit propagation', () => {
  let mockPostMessage: ReturnType<typeof vi.fn>;
  let mockAddEventListener: ReturnType<typeof vi.fn>;
  let messageListener: (event: unknown) => Promise<void>;

  beforeEach(async () => {
    vi.resetModules();
    mockPostMessage = vi.fn();
    mockAddEventListener = vi.fn();
    (globalThis as any).self = {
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
    delete (globalThis as any).self;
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

  it('honors maxAgg in generate_network without exploding during .net export', async () => {
    const model = parseBNGL(POLYMER_MODEL);
    const resp = await sendWorkerMessage({
      id: 1,
      type: 'generate_network',
      payload: {
        model: { ...model, bnglSource: POLYMER_MODEL },
        options: { maxAgg: 3, maxIterations: 10, maxSpecies: 20 },
      },
    });

    expect(resp.type).toBe('generate_network_success');
    expect(resp.payload.species).toHaveLength(3);
    expect(resp.payload.reactions).toHaveLength(2);
  });

  it('forwards model.networkOptions.maxAgg in get_prepared_network', async () => {
    const model = parseBNGL(POLYMER_MODEL);
    model.networkOptions = { maxAgg: 3, maxIter: 10, maxSpecies: 20 };

    const cacheResp = await sendWorkerMessage({
      id: 10,
      type: 'cache_model',
      payload: { model, source: POLYMER_MODEL },
    });
    expect(cacheResp.type).toBe('cache_model_success');
    const modelId = cacheResp.payload.modelId as number;

    const netResp = await sendWorkerMessage({
      id: 11,
      type: 'get_prepared_network',
      payload: { modelId },
    });

    expect(netResp.type).toBe('get_prepared_network_success');
    expect(netResp.payload.species).toHaveLength(3);
    expect(netResp.payload.reactions).toHaveLength(2);

    await sendWorkerMessage({ id: 12, type: 'release_model', payload: { modelId } });
  });

  it('forwards maxAgg in exportTextWithBng3 when generating .net', async () => {
    const netText = await bng3Loader.exportTextWithBng3({
      bnglSource: POLYMER_MODEL,
      format: 'net',
      generateNetwork: true,
      maxAgg: 3,
      maxIterations: 10,
      maxSpecies: 20,
    });

    const speciesLines = netText
      .split(/\r?\n/)
      .filter((line) => /^\s*\d+\s+A\(/.test(line));
    expect(speciesLines).toHaveLength(3);
  });

  it('expands multi-site rule models in get_prepared_network even when parseBNGL populated unexpanded rule reactions', async () => {
    const multisiteSource = `begin model
begin parameters
  k1 0.1
  k2 0.2
end parameters
begin molecule types
  A(x~u~p,y~u~p)
end molecule types
begin seed species
  A(x~u,y~u) 100
end seed species
begin observables
  Molecules Ap A(x~p)
end observables
begin reaction rules
  A(x~u) -> A(x~p) k1
  A(y~u) -> A(y~p) k2
end reaction rules
end model
`;
    const model = parseBNGL(multisiteSource);
    expect(model.reactions?.length).toBeGreaterThan(0);

    const cacheResp = await sendWorkerMessage({
      id: 20,
      type: 'cache_model',
      payload: { model, source: multisiteSource },
    });
    const modelId = cacheResp.payload.modelId as number;

    const netResp = await sendWorkerMessage({
      id: 21,
      type: 'get_prepared_network',
      payload: { modelId },
    });
    expect(netResp.type).toBe('get_prepared_network_success');
    expect(netResp.payload.species).toHaveLength(4);
    expect(netResp.payload.reactions).toHaveLength(4);

    await sendWorkerMessage({ id: 22, type: 'release_model', payload: { modelId } });
  });
});
