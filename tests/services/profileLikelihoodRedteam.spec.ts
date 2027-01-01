import { describe, expect, it } from 'vitest';
import { profileLikelihood } from '../../services/analysis/ProfileLikelihood';

describe('ProfileLikelihood red-team regressions', () => {
  it('does not let out-of-bounds penalties undercut high-SSR models or misclassify identifiable parameters', async () => {
    // High-count biological model with measurement noise giving baselineSSR = 4.5e7 (> 1e6).
    const times = [0, 1, 2, 3, 4];
    const expData = times.map((t) => ({
      time: t,
      values: {
        Y: 1e5 * Math.exp(-0.5 * t) + 1e4 * 1.0 + (t % 2 === 0 ? 3000 : -3000),
      },
    }));

    const simulate = async (overrides: Record<string, number>) => ({
      data: times.map((t) => ({
        time: t,
        Y: 1e5 * Math.exp(-overrides.k1 * t) + 1e4 * overrides.k2,
      })),
    });

    const result = await profileLikelihood({
      simulate,
      parameters: { k1: 0.5, k2: 1.0 },
      parameterNames: ['k1'],
      nuisanceParameterNames: ['k1', 'k2'],
      experimentalData: expData,
      nGrid: 9,
      bounds: { k1: { min: 0.1, max: 2.0 }, k2: { min: 0.1, max: 5.0 } },
      maxReoptEval: 80,
    });

    const profile = result.profiles.k1;
    expect(result.baselineSSR).toBeCloseTo(4.5e7, -2);
    // True constrained SSR cannot drop far below the noise floor (~4.5e7),
    // whereas the old hardcoded 1e6 out-of-bounds penalty returned minSSR = 1e6.
    expect(profile.minSSR).toBeGreaterThan(4e7);
    expect(profile.ciStatus).toBe('bounded');
    expect(profile.identifiability).toBe('identifiable');
    expect(profile.ci).not.toBeNull();
    expect(profile.ci!.lower).toBeLessThan(0.5);
    expect(profile.ci!.upper).toBeGreaterThan(0.5);
  });

  it('does not inject finite 1e12 failure sentinels during crossing bisection', async () => {
    const expData = [
      { time: 0, values: { Y: 10 } },
      { time: 1, values: { Y: 10 * Math.exp(-1.0) } },
    ];

    const result = await profileLikelihood({
      simulate: async (overrides) => {
        if (overrides.k1 > 1.2) {
          throw new Error('CVODE diverged');
        }
        return {
          data: [
            { time: 0, Y: 10 },
            { time: 1, Y: 10 * Math.exp(-(overrides.k1 + overrides.k2)) },
          ],
        };
      },
      parameters: { k1: 0.5, k2: 0.5 },
      parameterNames: ['k1'],
      nuisanceParameterNames: ['k1', 'k2'],
      experimentalData: expData,
      nGrid: 7,
      bounds: { k1: { min: 0.1, max: 2.0 }, k2: { min: 0.45, max: 0.55 } },
      maxReoptEval: 40,
    });

    const finiteCosts = result.profiles.k1.ssr.filter(Number.isFinite);
    expect(Math.max(...finiteCosts)).toBeLessThan(1e5);
  });

  it('does not overcount optimizer evaluations for single-parameter profiles in workload validation', async () => {
    let calls = 0;
    const result = await profileLikelihood({
      simulate: async (overrides) => {
        calls++;
        return {
          data: [
            { time: 0, Y: 10 },
            { time: 1, Y: 10 * Math.exp(-overrides.k) },
          ],
        };
      },
      parameters: { k: 0.5 },
      parameterNames: ['k'],
      experimentalData: [
        { time: 0, values: { Y: 10 } },
        { time: 1, values: { Y: 10 * Math.exp(-0.5) } },
      ],
      nGrid: 500,
      maxReoptEval: 50,
      crossingBisectionSteps: 0,
    });

    // Only 1 baseline + 500 grid evaluations actually run (no nuisance re-optimization).
    expect(calls).toBeLessThanOrEqual(505);
    expect(result.profiles.k.grid.length).toBeGreaterThanOrEqual(500);
  });

  it('handles nuisance parameters initialized directly at their upper bounds without collapsing', async () => {
    const times = [0, 1, 2];
    const expData = times.map((t) => ({
      time: t,
      values: { Y: 100 * Math.exp(-(0.5 + 0.3 + 0.2) * t) },
    }));

    const result = await profileLikelihood({
      simulate: async (overrides) => ({
        data: times.map((t) => ({
          time: t,
          Y: 100 * Math.exp(-(overrides.k1 + overrides.k2 + overrides.k3) * t),
        })),
      }),
      parameters: { k1: 0.5, k2: 0.3, k3: 0.2 },
      parameterNames: ['k1'],
      nuisanceParameterNames: ['k1', 'k2', 'k3'],
      experimentalData: expData,
      nGrid: 7,
      // Initialize both nuisance parameters k2 and k3 at their exact upper bounds.
      bounds: {
        k1: { min: 0.1, max: 1.5 },
        k2: { min: 0.05, max: 0.3 },
        k3: { min: 0.05, max: 0.2 },
      },
      maxReoptEval: 80,
    });

    // For k1 > 0.5, k2 and k3 must move inward (< upper bound) to compensate k1 + k2 + k3 = 1.0.
    // At k1 = 0.7, k2 + k3 = 0.3 is achievable inside [0.05, 0.3] x [0.05, 0.2], so SSR stays ~0.
    expect(result.profiles.k1.ciGridRange!.upper).toBeGreaterThan(0.85);
  });
});
