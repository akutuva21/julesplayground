import { describe, it, expect } from 'vitest';
import { computeDynamicObservable, validateObservablePattern } from '../../services/bngl/dynamicObservable';
import type { SimulationResults } from '../../types';

describe('dynamicObservable math functions and tight binary operators', () => {
  const speciesNames = ['A(b~p)', 'A(b~u)', 'B(a)'];
  const results: SimulationResults = {
    headers: ['time', 'A_tot', 'B_tot'],
    data: [
      { time: 0, A_tot: 16, B_tot: 4 },
      { time: 2, A_tot: 25, B_tot: 9 },
    ],
    speciesHeaders: speciesNames,
    speciesData: [
      { 'A(b~p)': 16, 'A(b~u)': 0, 'B(a)': 4 },
      { 'A(b~p)': 9, 'A(b~u)': 16, 'B(a)': 9 },
    ],
  };
  const parameters = new Map<string, number>([['kd', 0.5]]);

  it('validates and evaluates math function calls wrapping observables, parameters, and BNGL patterns', () => {
    expect(validateObservablePattern('sqrt(A_tot)')).toBeNull();
    expect(validateObservablePattern('log(A(b~p))')).toBeNull();
    expect(validateObservablePattern('exp(-kd * time) * A(b~p)')).toBeNull();
    expect(validateObservablePattern('max(A(b~p), B(a))')).toBeNull();
    expect(validateObservablePattern('log(A(b~p)')).not.toBeNull();

    const sqrtRes = computeDynamicObservable(
      { name: 'sqrtA', pattern: 'sqrt(A_tot)', type: 'molecules' },
      results,
      speciesNames,
      parameters,
    );
    expect(sqrtRes.values).toEqual([4, 5]);

    const logRes = computeDynamicObservable(
      { name: 'logAp', pattern: 'log(A(b~p))', type: 'molecules' },
      results,
      speciesNames,
      parameters,
    );
    expect(logRes.values[0]).toBeCloseTo(Math.log(16), 8);
    expect(logRes.values[1]).toBeCloseTo(Math.log(9), 8);

    const decayRes = computeDynamicObservable(
      { name: 'decayedAp', pattern: 'exp(-kd * time) * A(b~p)', type: 'molecules' },
      results,
      speciesNames,
      parameters,
    );
    expect(decayRes.values[0]).toBeCloseTo(16, 8);
    expect(decayRes.values[1]).toBeCloseTo(Math.exp(-1) * 9, 8);

    const maxRes = computeDynamicObservable(
      { name: 'maxAB', pattern: 'max(A(b~p), B(a))', type: 'molecules' },
      results,
      speciesNames,
      parameters,
    );
    expect(maxRes.values).toEqual([16, 9]);
  });

  it('validates and evaluates tight binary operators without surrounding spaces', () => {
    expect(validateObservablePattern('A(b~p)-1')).toBeNull();
    expect(validateObservablePattern('A_tot*2+B_tot-1')).toBeNull();
    expect(validateObservablePattern('A(b~p)*B(a)')).toBeNull();

    const tightSub = computeDynamicObservable(
      { name: 'tightSub', pattern: 'A(b~p)-1', type: 'molecules' },
      results,
      speciesNames,
      parameters,
    );
    expect(tightSub.values).toEqual([15, 8]);

    const tightMul = computeDynamicObservable(
      { name: 'tightMul', pattern: 'A_tot*2+B_tot-1', type: 'molecules' },
      results,
      speciesNames,
      parameters,
    );
    expect(tightMul.values).toEqual([35, 58]);

    const prod = computeDynamicObservable(
      { name: 'prod', pattern: 'A(b~p)*B(a)', type: 'molecules' },
      results,
      speciesNames,
      parameters,
    );
    expect(prod.values).toEqual([64, 81]);
  });
});
