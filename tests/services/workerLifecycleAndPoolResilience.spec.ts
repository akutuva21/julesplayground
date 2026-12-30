import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { BnglWorkerPool } from '../../services/BnglWorkerPool';
import type { BNGLModel } from '../../types';

const makeModel = (name: string): BNGLModel => ({
  name,
  parameters: { k: 1 },
  moleculeTypes: [],
  species: [{ name: 'A()', initialConcentration: 10 }],
  observables: [{ type: 'Molecules', name: 'Atot', pattern: 'A()' }],
  reactions: [],
  reactionRules: [],
});

const flushMicrotasks = async (rounds = 4) => {
  for (let i = 0; i < rounds; i++) {
    await Promise.resolve();
  }
};

describe('BnglService prepareModel restart race & stale modelId guard', () => {
  let workers: Array<{
    posted: any[];
    terminated: boolean;
    emit: (data: any) => void;
  }>;

  beforeEach(() => {
    vi.resetModules();
    workers = [];

    class MockWorker {
      handlers = new Map<string, Array<(e: any) => void>>();
      posted: any[] = [];
      terminated = false;

      constructor() {
        workers.push(this);
      }

      addEventListener(ev: string, cb: (e: any) => void) {
        const list = this.handlers.get(ev) ?? [];
        list.push(cb);
        this.handlers.set(ev, list);
      }

      removeEventListener(ev: string, cb: (e: any) => void) {
        this.handlers.set(ev, (this.handlers.get(ev) ?? []).filter((f) => f !== cb));
      }

      postMessage(msg: any) {
        this.posted.push(msg);
      }

      emit(data: any) {
        for (const cb of this.handlers.get('message') ?? []) {
          cb({ data });
        }
      }

      terminate() {
        this.terminated = true;
      }
    }

    vi.stubGlobal('Worker', MockWorker);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('does not leak a stale cache_model onto a restarted worker when restart() fires during release_model', async () => {
    const { bnglService } = await import('../../services/bnglService');
    const w0 = workers[0];

    const modelA = makeModel('A');
    const modelB = makeModel('B');

    // Cache model A on w0
    const prepA = bnglService.prepareModel(modelA);
    await flushMicrotasks();
    const cacheA = w0.posted.find((m) => m.type === 'cache_model');
    expect(cacheA).toBeDefined();
    w0.emit({ id: cacheA.id, type: 'cache_model_success', payload: { modelId: 1 } });
    await expect(prepA).resolves.toBe(1);

    // Start preparing model B (which first posts release_model(1) to w0)
    const prepB = bnglService.prepareModel(modelB);
    await flushMicrotasks();
    const relA = w0.posted.find((m) => m.type === 'release_model');
    expect(relA).toBeDefined();

    // Restart worker while release_model is in flight
    bnglService.restart();
    expect(w0.terminated).toBe(true);
    expect(workers).toHaveLength(2);
    const w1 = workers[1];

    // prepB must reject rather than posting a leaked cache_model to the brand-new w1
    await expect(prepB).rejects.toThrow(/restart/i);
    await flushMicrotasks();
    expect(w1.posted.filter((m) => m.type === 'cache_model')).toHaveLength(0);

    bnglService.terminate('cleanup');
  });

  it('omits stale lastCachedModelId when exporting/evaluating an explicit different bnglSource or after parsing a new model', async () => {
    const { bnglService } = await import('../../services/bnglService');
    const w0 = workers[0];

    // 1. Parse and cache Model A
    const parseA = bnglService.parse('begin model # A\nend model');
    await flushMicrotasks();
    const parseReqA = w0.posted.find((m) => m.type === 'parse');
    const modelA = makeModel('A');
    w0.emit({ id: parseReqA.id, type: 'parse_success', payload: modelA });
    await parseA;

    const prepA = bnglService.prepareModel(modelA);
    await flushMicrotasks();
    const cacheReqA = w0.posted.find((m) => m.type === 'cache_model');
    w0.emit({ id: cacheReqA.id, type: 'cache_model_success', payload: { modelId: 7 } });
    await prepA;

    // 2. Call exportText with an explicit different BNGL source -> must NOT send stale modelId=7
    const expExplicit = bnglService.exportText('net', undefined, 'begin model # OTHER\nend model');
    await flushMicrotasks();
    const expReq1 = w0.posted.find((m) => m.type === 'bng3_export_text');
    expect(expReq1.payload.source).toBe('begin model # OTHER\nend model');
    expect(expReq1.payload.modelId).toBeUndefined();
    w0.emit({ id: expReq1.id, type: 'bng3_export_text_success', payload: { format: 'net', text: '' } });
    await expExplicit;

    // 3. Parse a new Model B without caching it -> evalObservable must NOT send Model A's modelId=7
    const parseB = bnglService.parse('begin model # B\nend model');
    await flushMicrotasks();
    const parseReqB = w0.posted.filter((m) => m.type === 'parse')[1];
    const modelB = makeModel('B');
    w0.emit({ id: parseReqB.id, type: 'parse_success', payload: modelB });
    await parseB;

    const evalB = bnglService.evalObservable('A()');
    await flushMicrotasks();
    const evalReq = w0.posted.find((m) => m.type === 'bng3_eval_observable');
    expect(evalReq.payload.source).toBe('begin model # B\nend model');
    expect(evalReq.payload.modelId).toBeUndefined();
    w0.emit({ id: evalReq.id, type: 'bng3_eval_observable_success', payload: { ok: true, value: 10 } });
    await evalB;

    bnglService.terminate('cleanup');
  });
});

describe('BnglWorkerPool fail-fast and workerIdx initialization', () => {
  let spawnedWorkers: Array<{
    posted: any[];
    terminate: ReturnType<typeof vi.fn>;
    trigger: (data: any) => void;
  }>;

  beforeEach(() => {
    spawnedWorkers = [];

    class MockPoolWorker {
      private listeners = new Map<string, Array<(e: any) => void>>();
      posted: any[] = [];
      terminate = vi.fn();

      constructor() {
        spawnedWorkers.push(this);
      }

      addEventListener(ev: string, cb: (e: any) => void) {
        const list = this.listeners.get(ev) ?? [];
        list.push(cb);
        this.listeners.set(ev, list);
      }

      removeEventListener(ev: string, cb: (e: any) => void) {
        this.listeners.set(ev, (this.listeners.get(ev) ?? []).filter((f) => f !== cb));
      }

      postMessage(msg: any) {
        this.posted.push(msg);
      }

      trigger(data: any) {
        for (const cb of this.listeners.get('message') ?? []) {
          cb({ data });
        }
      }
    }

    vi.stubGlobal('Worker', MockPoolWorker);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('stops dispatching queued sweep points on sibling workers after one worker fails', async () => {
    const pool = new BnglWorkerPool(2);
    const overrides = Array.from({ length: 10 }, (_, i) => ({ k: i + 1 }));
    const sweepPromise = pool.runParameterSweep(makeModel('sweep'), overrides, { method: 'ode', t_end: 1, n_steps: 2 });

    await vi.waitFor(() => expect(spawnedWorkers).toHaveLength(2));
    const [w0, w1] = spawnedWorkers;

    // Complete cache_model on both workers
    for (let i = 0; i < 2; i++) {
      const c = spawnedWorkers[i].posted.find((m) => m.type === 'cache_model');
      spawnedWorkers[i].trigger({ id: c.id, type: 'cache_model_success', payload: { modelId: i + 1 } });
    }

    await vi.waitFor(() => {
      expect(w0.posted.some((m) => m.type === 'simulate')).toBe(true);
      expect(w1.posted.some((m) => m.type === 'simulate')).toBe(true);
    });

    // Fail job 0 on worker 0, succeed job 1 on worker 1
    const s0 = w0.posted.find((m) => m.type === 'simulate');
    const s1 = w1.posted.find((m) => m.type === 'simulate');
    w0.trigger({ id: s0.id, type: 'simulate_error', payload: { message: 'boom on point 0' } });
    w1.trigger({
      id: s1.id,
      type: 'simulate_success',
      payload: { headers: ['time', 'Atot'], data: [{ time: 0, Atot: 10 }] },
    });

    // Release models so withPreparedModels completes
    await vi.waitFor(() => {
      expect(w0.posted.some((m) => m.type === 'release_model')).toBe(true);
      expect(w1.posted.some((m) => m.type === 'release_model')).toBe(true);
    });
    for (const w of [w0, w1]) {
      const rel = w.posted.find((m) => m.type === 'release_model');
      w.trigger({ id: rel.id, type: 'release_model_success', payload: { modelId: rel.payload.modelId } });
    }

    await expect(sweepPromise).rejects.toThrow('boom on point 0');

    // Sibling worker w1 must NOT have dispatched jobs 2..9 after w0 failed!
    const totalSimDispatches =
      w0.posted.filter((m) => m.type === 'simulate').length +
      w1.posted.filter((m) => m.type === 'simulate').length;
    expect(totalSimDispatches).toBe(2);
    pool.terminate();
  });

  it('lazily initializes up to requested workerIdx in simulate() instead of failing with Worker is not initialized', async () => {
    const pool = new BnglWorkerPool(4);
    const simPromise = pool.simulate(makeModel('indexed'), { method: 'ode', t_end: 1, n_steps: 2 }, 2);

    await vi.waitFor(() => expect(spawnedWorkers).toHaveLength(3));
    const w2 = spawnedWorkers[2];
    const req = w2.posted.find((m) => m.type === 'simulate');
    expect(req).toBeDefined();
    w2.trigger({
      id: req.id,
      type: 'simulate_success',
      payload: { headers: ['time', 'Atot'], data: [{ time: 0, Atot: 10 }] },
    });

    await expect(simPromise).resolves.toMatchObject({ headers: ['time', 'Atot'] });
    await expect(pool.simulate(makeModel('oob'), { method: 'ode', t_end: 1, n_steps: 2 }, 99)).rejects.toThrow(RangeError);
    pool.terminate();
  });
});
