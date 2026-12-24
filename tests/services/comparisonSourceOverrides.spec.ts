import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { getSimulationOptionsFromParsedModel } from '../../services/bngl/simulationOptions';

const PROTOCOL_SOURCE = `begin model
begin parameters
  k 0.2
end parameters
begin molecule types
  A()
end molecule types
begin seed species
  A() 10
end seed species
begin observables
  Molecules A_tot A()
end observables
begin reaction rules
  A() -> 0 k
end reaction rules
end model
begin actions
generate_network({overwrite=>1})
simulate({method=>"ode",t_end=>5,n_steps=>5})
setConcentration("A()",100)
simulate({method=>"ode",t_start=>5,t_end=>10,n_steps=>5,continue=>1})
end actions
`;

describe('bnglService.simulateWithSourceOverrides follows the same protocol as the base run', () => {
  let workerMessageListener: ((event: any) => Promise<void>) | undefined;
  let activeAdapters: Set<{ emit: (data: any) => void }>;

  beforeEach(async () => {
    vi.resetModules();
    activeAdapters = new Set();
    (globalThis as any).self = {
      postMessage: vi.fn((msg: any) => {
        for (const adapter of activeAdapters) adapter.emit(msg);
      }),
      addEventListener: vi.fn((type: string, cb: (event: any) => Promise<void>) => {
        if (type === 'message') workerMessageListener = cb;
      }),
      location: { origin: '' },
    };
    await import('../../services/bnglWorker');
    if (!workerMessageListener) throw new Error('bnglWorker did not register a message listener');

    class InProcessWorker {
      private listeners = new Map<string, Array<(e: any) => void>>();
      private adapter = {
        emit: (data: any) => {
          queueMicrotask(() => {
            for (const fn of this.listeners.get('message') ?? []) fn({ data });
          });
        },
      };
      constructor() { activeAdapters.add(this.adapter); }
      addEventListener(type: string, fn: (e: any) => void) {
        this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]);
      }
      removeEventListener(type: string, fn: (e: any) => void) {
        this.listeners.set(type, (this.listeners.get(type) ?? []).filter((f) => f !== fn));
      }
      postMessage(data: any) { void workerMessageListener!({ origin: '', data }); }
      terminate() { activeAdapters.delete(this.adapter); }
    }
    vi.stubGlobal('Worker', InProcessWorker);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    delete (globalThis as any).self;
  });

  it('replays authored multi-phase actions for an unchanged comparison parameter', async () => {
    const { bnglService } = await import('../../services/bnglService');
    try {
      const model = await bnglService.parse(PROTOCOL_SOURCE);
      const options = getSimulationOptionsFromParsedModel(model, 'default');
      const base = await bnglService.simulate(model, options);
      const comparison = await bnglService.simulateWithSourceOverrides(PROTOCOL_SOURCE, { k: 0.2 }, options);

      const series = (r: { data: Array<Record<string, number>> }) =>
        r.data.map((row) => [row.time, Number(row.A_tot.toFixed(6))]);
      expect(base.data.at(-1)?.time).toBeCloseTo(10, 9);
      expect(series(comparison)).toEqual(series(base));

      const doubled = await bnglService.simulateWithSourceOverrides(PROTOCOL_SOURCE, { k: 0.4 }, options);
      expect(doubled.data).toHaveLength(base.data.length);
      expect(doubled.data.at(-1)?.A_tot).toBeCloseTo(100 * Math.exp(-0.4 * 5), 3);
      // A what-if point must not become the retained slider state used by exports.
      expect(bnglService.getParameterOverridesForSource(PROTOCOL_SOURCE)).toBeUndefined();
    } finally {
      bnglService.terminate();
    }
  });
});
