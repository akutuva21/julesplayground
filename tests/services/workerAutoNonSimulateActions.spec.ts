import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { parseBNGL } from '../../services/parseBNGL';
import { materializeSimulationResult } from '../../services/workerResultTransport';

const GENERATE_ONLY_MODEL = `begin model
begin parameters
  k 0.5
end parameters
begin molecule types
  A()
  B()
end molecule types
begin seed species
  A() 100
  B() 0
end seed species
begin observables
  Molecules Atot A()
  Molecules Btot B()
end observables
begin reaction rules
  A() -> B() k
end reaction rules
end model
generate_network({overwrite=>1})
`;

const GENERATE_AND_SET_PARAM_ONLY_MODEL = `begin model
begin parameters
  k 0.5
end parameters
begin molecule types
  A()
  B()
end molecule types
begin seed species
  A() 100
  B() 0
end seed species
begin observables
  Molecules Atot A()
end observables
begin reaction rules
  A() -> B() k
end reaction rules
end model
generate_network({overwrite=>1})
setParameter("k", 2.0)
`;

describe('bnglWorker Auto mode with non-simulate authored actions', () => {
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

  it('simulates generate_network-only models in Auto mode instead of returning 0 rows', async () => {
    const model = parseBNGL(GENERATE_ONLY_MODEL);
    const resp = await sendWorkerMessage({
      id: 1,
      type: 'simulate',
      payload: {
        model: { ...model, bnglSource: GENERATE_ONLY_MODEL },
        options: { method: 'default', t_end: 4, n_steps: 8 },
      },
    });

    expect(resp.type).toBe('simulate_success');
    const res = materializeSimulationResult(resp.payload);
    expect(res.data).toHaveLength(9);
    expect(res.data[0].Atot).toBeCloseTo(100, 5);
    expect(res.data.at(-1)?.time).toBeCloseTo(4, 6);
    expect(res.data.at(-1)?.Atot).toBeCloseTo(100 * Math.exp(-2), 3);
  });

  it('simulates models with setParameter + generate_network but no simulate action in Auto mode', async () => {
    const model = parseBNGL(GENERATE_AND_SET_PARAM_ONLY_MODEL);
    const resp = await sendWorkerMessage({
      id: 2,
      type: 'simulate',
      payload: {
        model: { ...model, bnglSource: GENERATE_AND_SET_PARAM_ONLY_MODEL },
        options: { method: 'default', t_end: 2, n_steps: 4 },
      },
    });

    expect(resp.type).toBe('simulate_success');
    const res = materializeSimulationResult(resp.payload);
    expect(res.data).toHaveLength(5);
    expect(res.data.at(-1)?.time).toBeCloseTo(2, 6);
    expect(res.data.at(-1)?.Atot).toBeCloseTo(100 * Math.exp(-1), 3);
  });
});
