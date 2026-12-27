import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { parseBNGL } from '../../services/parseBNGL';
import { runFiniteActionsWithBng3 } from '../../services/bng3Loader';
import { materializeSimulationResult } from '../../services/workerResultTransport';

const PRINT_FUNCTIONS_MODEL = `begin model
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
  shifted_A() = A_obs + 5
end functions
begin reaction rules
  A() -> 0 k
end reaction rules
end model
generate_network({overwrite=>1})
simulate({method=>"ode", t_end=>5, n_steps=>5, print_functions=>1})
`;

const NO_PRINT_FUNCTIONS_MODEL = PRINT_FUNCTIONS_MODEL.replace(
  'simulate({method=>"ode", t_end=>5, n_steps=>5, print_functions=>1})',
  '# simulate({method=>"ode", t_end=>5, n_steps=>5, print_functions=>1})\nsimulate({method=>"ode", t_end=>5, n_steps=>5})',
);

const SUFFIXED_PRINT_FUNCTIONS_MODEL = `begin model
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
simulate({suffix=>"phase1", method=>"ode", t_end=>2, n_steps=>2, print_functions=>1})
`;

describe('BNG3 print_functions column preservation', () => {
  it('includes evaluated function columns matching native BNG3 when print_functions=>1 is authored', async () => {
    const res = await runFiniteActionsWithBng3({
      bnglSource: PRINT_FUNCTIONS_MODEL,
      mode: 'authored',
    });

    expect(res.headers).toEqual(['time', 'A_obs', 'double_A', 'shifted_A']);
    expect(res.data).toHaveLength(6);
    expect(res.data[0].double_A).toBeCloseTo(200, 6);
    expect(res.data[0].shifted_A).toBeCloseTo(105, 6);
    // Native BNG3 oracle at t=5: A_obs = 60.6530626, double_A = 121.3061252
    expect(res.data[5].A_obs).toBeCloseTo(100 * Math.exp(-0.5), 4);
    expect(res.data[5].double_A).toBeCloseTo(200 * Math.exp(-0.5), 4);
    expect(res.data[5].shifted_A).toBeCloseTo(100 * Math.exp(-0.5) + 5, 4);
  });

  it('omits function columns when print_functions is not enabled (even if commented out)', async () => {
    const res = await runFiniteActionsWithBng3({
      bnglSource: NO_PRINT_FUNCTIONS_MODEL,
      mode: 'authored',
    });

    expect(res.headers).toEqual(['time', 'A_obs']);
    expect(res.data[0]).not.toHaveProperty('double_A');
  });

  it('includes function columns in one_phase mode when phaseOptions.print_functions is true', async () => {
    const res = await runFiniteActionsWithBng3({
      bnglSource: NO_PRINT_FUNCTIONS_MODEL,
      mode: 'one_phase',
      phaseOptions: {
        method: 'ode',
        t_end: 5,
        n_steps: 5,
        print_functions: true,
      },
    });

    expect(res.headers).toEqual(['time', 'A_obs', 'double_A', 'shifted_A']);
    expect(res.data[5].double_A).toBeCloseTo(200 * Math.exp(-0.5), 4);
  });

  it('preserves function columns inside dataBySuffix for suffixed phases', async () => {
    const res = await runFiniteActionsWithBng3({
      bnglSource: SUFFIXED_PRINT_FUNCTIONS_MODEL,
      mode: 'authored',
    });

    expect(res.headers).toEqual(['time', 'A_obs', 'double_A']);
    expect(res.dataBySuffix?.phase1).toHaveLength(3);
    expect(res.dataBySuffix?.phase1[0].double_A).toBeCloseTo(200, 6);
    expect(res.dataBySuffix?.phase1[2].double_A).toBeCloseTo(200 * Math.exp(-0.2), 4);
  });
});

describe('bnglWorker print_functions end-to-end', () => {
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

  it('returns function columns through worker simulate when authored print_functions=>1 is set', async () => {
    const model = parseBNGL(PRINT_FUNCTIONS_MODEL);
    const resp = await sendWorkerMessage({
      id: 1,
      type: 'simulate',
      payload: {
        model: { ...model, bnglSource: PRINT_FUNCTIONS_MODEL },
        options: { method: 'default' },
      },
    });
    expect(resp.type).toBe('simulate_success');
    const res = materializeSimulationResult(resp.payload);
    expect(res.headers).toEqual(['time', 'A_obs', 'double_A', 'shifted_A']);
    expect(res.data[5].double_A).toBeCloseTo(200 * Math.exp(-0.5), 4);
  });
});
