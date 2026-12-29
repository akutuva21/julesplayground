import { useEffect, useRef, useState } from 'react';
import { bnglService } from '../../services/bnglService';
import type { BNGLModel } from '../../types';
import { secureRandom } from '../utils/secureRandom';

/** Keep an ODE-generated draft scoped to the active inference editor and model. */
export function useSyntheticMeasurements(
  model: BNGLModel | null,
  setData: (csv: string) => void,
  setError: (message: string | null) => void,
) {
  const current = useRef<AbortController | null>(null);
  const [generatingFor, setGeneratingFor] = useState<BNGLModel | null>(null);
  if (generatingFor && generatingFor !== model) setGeneratingFor(null);

  useEffect(() => {
    return () => {
      current.current?.abort();
      current.current = null;
    };
  }, [model]);

  function cancelGeneration() {
    current.current?.abort();
    current.current = null;
    setGeneratingFor(null);
  }

  async function generate() {
    if (!model || current.current) return;
    const controller = new AbortController();
    current.current = controller;
    setGeneratingFor(model);
    setError(null);
    try {
      const { data } = await bnglService.simulate(model, {
        method: 'ode',
        t_end: model.simulationOptions?.t_end || 10,
        n_steps: model.simulationOptions?.n_steps || 100,
      }, { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (data.length < 2) throw new Error('Expected at least two simulation times.');
      const names = model.observables.map(o => o.name);
      if (!names.length) throw new Error('Define an observable before generating data.');
      const last = data.length - 1;
      const step = Math.max(1, Math.floor(last / 9));
      const indices: number[] = [];
      for (let i = 0; i <= last; i += step) indices.push(i);
      if (indices.at(-1) !== last) {
        if (indices.length >= 10) indices.pop();
        indices.push(last);
      }

      const lines = [['time', ...names].join(', ')];
      for (const index of indices) {
        const row = data[index];
        const values = names.map(name => {
          const exact = row[name];
          if (!Number.isFinite(exact)) throw new Error(`Missing simulated value for ${name}.`);
          return exact * (1 + (secureRandom() - 0.5) * 0.05);
        });
        lines.push([row.time, ...values].join(', '));
      }
      setData(lines.join('\n') + '\n');
    } catch (error) {
      if (!controller.signal.aborted) {
        setError('Failed to generate synthetic data: ' + (error instanceof Error ? error.message : String(error)));
      }
    } finally {
      if (current.current === controller) {
        current.current = null;
        setGeneratingFor(null);
      }
    }
  }

  return { generating: generatingFor !== null, generate, cancelGeneration };
}
