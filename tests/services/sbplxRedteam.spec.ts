import { describe, it, expect } from 'vitest';
import { sbplx } from '../../services/analysis/optimization/sbplx';

describe('sbplx step-shrink convergence and abort regressions', () => {
  it('continues shrinking oversized initial steps instead of falsely converging on an unimproved cycle', async () => {
    // 5D quadratic basin of radius 1 centered at 0.05 with a steep outer penalty.
    // With initialStep=1e4, cycle 0 cannot improve in one subspace budget and must shrink step sizes.
    const narrowBasin = async (x: number[]): Promise<number> => {
      const d2 = x.reduce((s, xi) => s + (xi - 0.05) ** 2, 0);
      return d2 < 1.0 ? d2 : 100 + d2;
    };

    const result = await sbplx(narrowBasin, [0, 0, 0, 0, 0], {
      initialStep: 1e4,
      maxEval: 2500,
      ftol: 1e-8,
      xtol: 1e-8,
    });

    expect(result.iterations).toBeGreaterThan(1);
    expect(result.value).toBeLessThan(1e-4);
    for (const coord of result.x) {
      expect(Math.abs(coord - 0.05)).toBeLessThan(0.02);
    }
  });

  it('does not invoke the objective when passed a pre-aborted AbortSignal', async () => {
    const controller = new AbortController();
    controller.abort();

    let evalCount = 0;
    const result = await sbplx(
      async (x) => {
        evalCount++;
        return x.reduce((s, xi) => s + xi * xi, 0);
      },
      [5, -3, 1, -2],
      { maxEval: 100, signal: controller.signal },
    );

    expect(evalCount).toBe(0);
    expect(result.nEval).toBe(0);
    expect(result.stopReason).toBe('aborted');
    expect(result.converged).toBe(false);
  });

  it('reports stopReason aborted without firing onProgress when aborted at maxEval boundary', async () => {
    const controller = new AbortController();
    let calls = 0;
    let progressAfterAbort = false;

    const result = await sbplx(
      async (x) => {
        calls++;
        if (calls === 5) controller.abort();
        return x[0] * x[0] + x[1] * x[1];
      },
      [5, 5],
      {
        maxEval: 5,
        signal: controller.signal,
        onProgress: () => {
          if (controller.signal.aborted) progressAfterAbort = true;
        },
      },
    );

    expect(result.stopReason).toBe('aborted');
    expect(result.converged).toBe(false);
    expect(progressAfterAbort).toBe(false);
  });
});
