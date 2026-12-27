import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { parseBNGL } from '../../services/parseBNGL';

const EXPRESSION_RATE_AND_CONST_MODEL = `begin model
begin parameters
  k1 0.1
  k2 0.3
  A0 50 + 50
end parameters
begin molecule types
  A(b)
  B(a)
end molecule types
begin seed species
  $A(b) A0
  B(a) 100
end seed species
begin observables
  Molecules B_free B(a)
end observables
begin reaction rules
  A(b) + B(a) -> A(b!1).B(a!1) k1+k2
  A(b!1).B(a!1) -> A(b) + B(a) (k1+k2)*0.5
end reaction rules
end model
`;

describe('bnglWorker .net parameter/rateLaw evaluation and constant-species preservation', () => {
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

  it('resolves BNG3 synthetic rateLawN parameters and preserves $ constant species in generate_network', async () => {
    const model = parseBNGL(EXPRESSION_RATE_AND_CONST_MODEL);
    const resp = await sendWorkerMessage({
      id: 1,
      type: 'generate_network',
      payload: {
        model: { ...model, bnglSource: EXPRESSION_RATE_AND_CONST_MODEL },
        options: {},
      },
    });

    expect(resp.type).toBe('generate_network_success');
    const expanded = resp.payload;
    expect(expanded.reactions).toHaveLength(2);
    expect(expanded.reactions[0].rateConstant).toBeCloseTo(0.4, 6);
    expect(expanded.reactions[1].rateConstant).toBeCloseTo(0.2, 6);

    const constSpecies = expanded.species.find((s: any) => s.name.includes('A(b)'));
    expect(constSpecies).toBeDefined();
    expect(constSpecies.isConstant).toBe(true);
    expect(constSpecies.initialConcentration).toBeCloseTo(100, 6);
  });

  it('re-evaluates BNG3 synthetic rateLawN under parameterOverrides in get_prepared_network', async () => {
    const model = parseBNGL(EXPRESSION_RATE_AND_CONST_MODEL);
    const cacheResp = await sendWorkerMessage({
      id: 10,
      type: 'cache_model',
      payload: { model, source: EXPRESSION_RATE_AND_CONST_MODEL },
    });
    const modelId = cacheResp.payload.modelId as number;

    const netResp = await sendWorkerMessage({
      id: 11,
      type: 'get_prepared_network',
      payload: { modelId, parameterOverrides: { k1: 0.7 } },
    });

    expect(netResp.type).toBe('get_prepared_network_success');
    // With k1=0.7 and k2=0.3: k1+k2 = 1.0, (k1+k2)*0.5 = 0.5
    expect(netResp.payload.reactions).toHaveLength(2);
    expect(netResp.payload.reactions[0].rateConstant).toBeCloseTo(1.0, 6);
    expect(netResp.payload.reactions[1].rateConstant).toBeCloseTo(0.5, 6);

    await sendWorkerMessage({ id: 12, type: 'release_model', payload: { modelId } });
  });
});
