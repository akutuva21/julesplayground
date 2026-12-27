import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { parseBNGL } from '../../services/parseBNGL';
import { materializeSimulationResult } from '../../services/workerResultTransport';

const MIXED_ODE_SSA_MODEL = `begin model
begin parameters
  kf 0.01
  kr 0.1
end parameters
begin molecule types
  A(b)
  B(a)
end molecule types
begin seed species
  A(b) 100
  B(a) 100
end seed species
begin observables
  Molecules A_free A(b)
end observables
begin reaction rules
  A(b) + B(a) <-> A(b!1).B(a!1) kf, kr
end reaction rules
end model
generate_network({overwrite=>1})
simulate({method=>"ode", t_end=>5, n_steps=>5})
simulate({method=>"ssa", t_end=>10, n_steps=>5, continue=>1, seed=>42})
`;

const SINGLE_PHASE_WITH_FUNCTIONS = `begin model
begin parameters
  k 0.1
end parameters
begin molecule types
  A()
end molecule types
begin seed species
  A() 100
end seed species
begin observables
  Molecules A_obs A()
end observables
begin functions
  double_A() = 2 * A_obs
end functions
begin reaction rules
  A() -> 0 k
end reaction rules
end model
generate_network({overwrite=>1})
simulate({method=>"ode", t_end=>5, n_steps=>5})
`;

describe('bnglWorker method dispatch and single-phase Auto option overrides', () => {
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

  it('routes explicit method="nf" on a mixed-method model to bng3_nf instead of bng3_finite', async () => {
    const model = parseBNGL(MIXED_ODE_SSA_MODEL);
    const resp = await sendWorkerMessage({
      id: 1,
      type: 'simulate',
      payload: {
        model: { ...model, bnglSource: MIXED_ODE_SSA_MODEL },
        options: { method: 'nf', t_end: 3, n_steps: 3, seed: 42 },
      },
    });

    expect(resp.type).toBe('simulate_success');
    const res = materializeSimulationResult(resp.payload);
    expect(res.provenance?.module).toBe('bng3_nf');
    expect(res.provenance?.network_free).toBe(true);
    expect(res.data).toHaveLength(4);
    expect(res.data.at(-1)?.time).toBeCloseTo(3, 6);
  });

  it('honors sparse=true in Auto mode on single-phase ODE models via cvode_sparse', async () => {
    const model = parseBNGL(SINGLE_PHASE_WITH_FUNCTIONS);
    const resp = await sendWorkerMessage({
      id: 2,
      type: 'simulate',
      payload: {
        model: { ...model, bnglSource: SINGLE_PHASE_WITH_FUNCTIONS },
        options: { method: 'default', t_end: 5, n_steps: 5, sparse: true },
      },
    });

    expect(resp.type).toBe('simulate_success');
    const res = materializeSimulationResult(resp.payload);
    expect(res.provenance?.solver).toBe('cvode_sparse');
  });

  it('honors print_functions=true in Auto mode on single-phase models without authored print_functions', async () => {
    const model = parseBNGL(SINGLE_PHASE_WITH_FUNCTIONS);
    const resp = await sendWorkerMessage({
      id: 3,
      type: 'simulate',
      payload: {
        model: { ...model, bnglSource: SINGLE_PHASE_WITH_FUNCTIONS },
        options: { method: 'default', t_end: 5, n_steps: 5, print_functions: true },
      },
    });

    expect(resp.type).toBe('simulate_success');
    const res = materializeSimulationResult(resp.payload);
    expect(res.headers).toEqual(['time', 'A_obs', 'double_A']);
    expect(res.data.at(-1)?.double_A).toBeCloseTo(200 * Math.exp(-0.5), 4);
  });
});
