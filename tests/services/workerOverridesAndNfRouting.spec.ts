import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { parseBNGL } from '../../services/parseBNGL';
import { materializeSimulationResult } from '../../services/workerResultTransport';

const DECAY_WITH_SPECIES = `begin model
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
simulate_ode({t_end=>2, n_steps=>4})
`;

const COMPARTMENT_MODEL = `begin model
begin parameters
  kf 0.1
  V_cell 2.0
end parameters
begin compartments
  EC 3 1.0
  PM 2 1.0 EC
  CP 3 V_cell PM
end compartments
begin molecule types
  A(b)
  B(a)
end molecule types
begin seed species
  @CP:A(b) 100
  @CP:B(a) 100
end seed species
begin observables
  Molecules AB @CP:A(b!1).B(a!1)
end observables
begin reaction rules
  @CP:A(b) + @CP:B(a) -> @CP:A(b!1).B(a!1) kf
end reaction rules
end model
generate_network({overwrite=>1})
simulate_ode({t_end=>2, n_steps=>4})
`;

describe('bnglWorker compartment session isolation, override partitioning, and NFsim run_actions routing', () => {
  let mockPostMessage: ReturnType<typeof vi.fn>;
  let mockAddEventListener: ReturnType<typeof vi.fn>;
  let messageListener: (event: unknown) => Promise<void>;
  let Bng3HostClientCtor: typeof import('../../services/bng3Loader').Bng3HostClient;
  let getBng3ClientFn: typeof import('../../services/bng3Loader').getBng3Client;

  beforeEach(async () => {
    vi.resetModules();
    mockPostMessage = vi.fn();
    mockAddEventListener = vi.fn();
    (globalThis as any).self = {
      postMessage: mockPostMessage,
      addEventListener: mockAddEventListener,
      location: { origin: '' },
    };
    const loaderMod = await import('../../services/bng3Loader');
    Bng3HostClientCtor = loaderMod.Bng3HostClient;
    getBng3ClientFn = loaderMod.getBng3Client;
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

  it('does not leak compartment_overrides into a persistent BNG3 session across subsequent runs', async () => {
    const updateSpy = vi.spyOn(Bng3HostClientCtor.prototype, 'sessionUpdate');
    const openSpy = vi.spyOn(Bng3HostClientCtor.prototype, 'sessionOpen');

    const model = parseBNGL(COMPARTMENT_MODEL);
    const cacheResp = await sendWorkerMessage({
      id: 1,
      type: 'cache_model',
      payload: { model, source: COMPARTMENT_MODEL },
    });
    expect(cacheResp.type).toBe('cache_model_success');
    const modelId = cacheResp.payload.modelId as number;

    // 1. Baseline run creates the persistent session
    const baseline = await sendWorkerMessage({
      id: 2,
      type: 'simulate',
      payload: {
        modelId,
        options: { method: 'ode', solver: 'cvode', t_end: 2, n_steps: 4 },
      },
    });
    expect(baseline.type).toBe('simulate_success');

    // Capture the persistent session handle created in run 1
    const persistentHandle = openSpy.mock.results[0]?.value?.session_handle as number;
    expect(persistentHandle).toBeGreaterThan(0);

    // 2. Run with a direct compartment override (CP = 10)
    const compRun = await sendWorkerMessage({
      id: 3,
      type: 'simulate',
      payload: {
        modelId,
        parameterOverrides: { CP: 10 },
        options: { method: 'ode', solver: 'cvode', t_end: 2, n_steps: 4 },
      },
    });
    expect(compRun.type).toBe('simulate_success');

    // 3. Subsequent baseline run on the same cached model must NOT have CP stuck at 10
    const afterBaseline = await sendWorkerMessage({
      id: 4,
      type: 'simulate',
      payload: {
        modelId,
        options: { method: 'ode', solver: 'cvode', t_end: 2, n_steps: 4 },
      },
    });
    expect(afterBaseline.type).toBe('simulate_success');

    const client = await getBng3ClientFn('bng3_finite');
    const exported = client.sessionExportText({ session_handle: persistentHandle, format: 'bngl' });
    const exportedText = String(exported.buffers.get('text') ?? exported.response.text ?? '');
    const cpLine = exportedText.split(/\r?\n/).find((line) => /\bCP\b/.test(line));
    expect(cpLine).toBeDefined();
    expect(cpLine).not.toMatch(/\b10\b/);

    // Persistent session must NOT have been mutated by compartment_overrides
    const mutatedPersistent = updateSpy.mock.calls.some(
      ([req]) => req.session_handle === persistentHandle && req.compartment_overrides !== undefined,
    );
    expect(mutatedPersistent).toBe(false);

    // One-shot sessionOpen must have received the compartment override
    const isolatedOpenWithComp = openSpy.mock.calls.some(
      ([req]) => req.compartment_overrides?.CP === 10,
    );
    expect(isolatedOpenWithComp).toBe(true);

    await sendWorkerMessage({ id: 5, type: 'release_model', payload: { modelId } });
  });

  it('partitions seed-species overrides across run_actions, bng3_eval_observable, bng3_parameter_scan, bng3_export_text, and bng3_interchange_export', async () => {
    const evalResp = await sendWorkerMessage({
      id: 10,
      type: 'bng3_eval_observable',
      payload: {
        source: DECAY_WITH_SPECIES,
        pattern: 'A()',
        observableType: 'Molecules',
        parameterOverrides: { 'A()': 250 },
      },
    });
    expect(evalResp.type).toBe('bng3_eval_observable_success');
    expect(evalResp.payload.value).toBeCloseTo(250, 5);

    const scanResp = await sendWorkerMessage({
      id: 11,
      type: 'bng3_parameter_scan',
      payload: {
        source: DECAY_WITH_SPECIES,
        mode: 'one_phase',
        phaseOptions: { method: 'ode', solver: 'cvode', t_end: 2, n_steps: 4 },
        parameters: [{ name: 'k', values: [0.5, 1.0] }],
        parameterOverrides: { 'A()': 200 },
      },
    });
    expect(scanResp.type).toBe('bng3_parameter_scan_success');
    expect(scanResp.payload.points[0].observables.Atot).toBeCloseTo(200 * Math.exp(-1), 3);
    expect(scanResp.payload.points[1].observables.Atot).toBeCloseTo(200 * Math.exp(-2), 3);

    const exportTextResp = await sendWorkerMessage({
      id: 12,
      type: 'bng3_export_text',
      payload: {
        source: DECAY_WITH_SPECIES,
        format: 'net',
        parameterOverrides: { 'A()': 300 },
      },
    });
    expect(exportTextResp.type).toBe('bng3_export_text_success');
    expect(exportTextResp.payload.text).toContain('300');

    const runActionsResp = await sendWorkerMessage({
      id: 13,
      type: 'run_actions',
      payload: {
        source: DECAY_WITH_SPECIES,
        mode: 'one_phase',
        phaseOptions: { method: 'ode', solver: 'cvode', t_end: 2, n_steps: 4 },
        parameterOverrides: { 'A()': 250, k: 0.5 },
      },
    });
    expect(runActionsResp.type).toBe('run_actions_success');
    const runActionsRes = materializeSimulationResult(runActionsResp.payload);
    expect(runActionsRes.data[0].Atot).toBeCloseTo(250, 5);
    expect(runActionsRes.data.at(-1)?.Atot).toBeCloseTo(250 * Math.exp(-1), 3);

    const sbmlResp = await sendWorkerMessage({
      id: 14,
      type: 'bng3_interchange_export',
      payload: {
        source: DECAY_WITH_SPECIES,
        format: 'sbml',
        parameterOverrides: { 'A()': 250 },
      },
    });
    expect(sbmlResp.type).toBe('bng3_interchange_export_success');
    expect(sbmlResp.payload.text).toContain('250');

    // Unknown override keys must still fail explicitly
    const badEval = await sendWorkerMessage({
      id: 15,
      type: 'bng3_eval_observable',
      payload: {
        source: DECAY_WITH_SPECIES,
        pattern: 'A()',
        observableType: 'Molecules',
        parameterOverrides: { nonexistent_override_key: 1 },
      },
    });
    expect(badEval.type).toBe('bng3_eval_observable_error');
    expect(badEval.payload.message).toMatch(/Unknown parameter override/i);
  });

  it('routes one_phase run_actions with method="nf" to bng3_nf instead of returning 0 rows from bng3_finite', async () => {
    const resp = await sendWorkerMessage({
      id: 20,
      type: 'run_actions',
      payload: {
        source: DECAY_WITH_SPECIES,
        mode: 'one_phase',
        phaseOptions: { method: 'nf', t_end: 2, n_steps: 4, seed: 42 },
        parameterOverrides: { 'A()': 200, k: 0.5 },
      },
    });
    expect(resp.type).toBe('run_actions_success');
    const res = materializeSimulationResult(resp.payload);
    expect(res.provenance?.module).toBe('bng3_nf');
    expect(res.provenance?.network_free).toBe(true);
    expect(res.data).toHaveLength(5);
    expect(res.data[0].Atot).toBeCloseTo(200, 5);
  });
});
