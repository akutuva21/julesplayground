import { describe, it, expect } from 'vitest';
import { projectedNM } from '../../services/analysis/optimization/projectedNM';

describe('projectedNM regression tests', () => {
  it('escapes a starting point placed on the upper bound instead of collapsing the simplex', async () => {
    const f1d = async (x: number[]): Promise<number> => (x[0] - 2) ** 2;

    const result = await projectedNM(f1d, [10], {
      maxEval: 200,
      ftol: 1e-10,
      lowerBounds: [0],
      upperBounds: [10],
    });

    expect(Math.abs(result.x[0] - 2)).toBeLessThan(0.05);
    expect(result.value).toBeLessThan(0.01);
  });

  it('repels solutions away from bounds rather than rewarding exact boundary points when barrierStrength > 0', async () => {
    // True unconstrained minimum is at x = 0, below lb = 1.
    // With a positive log-barrier, the exact boundary x = 1 must be penalized
    // infinitely rather than given zero barrier penalty, so the optimum stays strictly interior.
    const f1d = async (x: number[]): Promise<number> => x[0] * x[0];

    const result = await projectedNM(f1d, [5], {
      maxEval: 300,
      ftol: 1e-10,
      lowerBounds: [1],
      upperBounds: [10],
      barrierStrength: 0.5,
    });

    expect(result.x[0]).toBeGreaterThan(1.01);
    expect(result.x[0]).toBeLessThan(3);
  });

  it('does not return an unevaluated 0 fitness when aborted during initial simplex evaluation', async () => {
    const controller = new AbortController();
    let calls = 0;
    const positiveObjective = async (x: number[]): Promise<number> => {
      calls++;
      if (calls === 1) {
        controller.abort();
      }
      return 100 + x[0] * x[0] + x[1] * x[1];
    };

    const result = await projectedNM(positiveObjective, [2, 3], {
      maxEval: 100,
      signal: controller.signal,
    });

    expect(result.stopReason).toBe('aborted');
    expect(result.nEval).toBe(1);
    expect(result.value).toBeGreaterThanOrEqual(100);
  });

  it('stops promptly during shrink when AbortSignal fires', async () => {
    const controller = new AbortController();
    let calls = 0;
    // Construct an objective that forces a shrink step (worst point stays worst on reflection and contraction)
    const objective = async (x: number[]): Promise<number> => {
      calls++;
      if (calls === 7) {
        // Abort after initial simplex (4 evals for 3D) + reflection + contraction + first shrink vertex
        controller.abort();
      }
      // Make [0,0,0] best (10), everything else huge so contraction fails and shrink runs
      const dist = x[0] * x[0] + x[1] * x[1] + x[2] * x[2];
      return dist < 1e-12 ? 10 : 1000 - Math.min(dist, 500);
    };

    const result = await projectedNM(objective, [0, 0, 0], {
      maxEval: 100,
      initialStep: 1,
      signal: controller.signal,
    });

    expect(result.stopReason).toBe('aborted');
    expect(result.nEval).toBe(calls);
    expect(calls).toBeLessThanOrEqual(7);
  });
});
