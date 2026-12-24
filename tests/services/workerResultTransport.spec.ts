import { describe, expect, it } from 'vitest';
import type { SimulationResults } from '../../types';
import {
  getCompactTransferables,
  materializeSimulationResult,
  toCompactSimulationResult,
} from '../../services/workerResultTransport';

describe('worker result matrix transport', () => {
  it('round-trips ordered numeric rows through a transferable matrix', () => {
    const source: SimulationResults = {
      headers: ['time', 'A'],
      data: [{ time: 0, A: 2 }, { time: 1, A: 3 }],
      terminationReason: 'completed',
    };
    const compact = toCompactSimulationResult(source);
    expect(compact).not.toBeNull();
    expect(compact?.values).toBeInstanceOf(ArrayBuffer);
    expect(getCompactTransferables(compact!)).toEqual([compact!.values]);
    expect(materializeSimulationResult(compact!)).toEqual(source);
  });

  it('keeps multi-suffix rows on object transport', () => {
    const source: SimulationResults = {
      headers: ['time', 'A'],
      data: [{ time: 0, A: 2 }],
      dataBySuffix: { cell: [{ time: 0, A: 2 }] },
    };
    expect(toCompactSimulationResult(source)).toBeNull();
  });

  it('reconstructs a single default suffix without cloning duplicate object rows', () => {
    const rows = [{ time: 0, A: 2 }, { time: 1, A: 3 }];
    const source: SimulationResults = {
      headers: ['time', 'A'],
      data: rows,
      dataBySuffix: { __default__: rows },
    };
    const compact = toCompactSimulationResult(source);
    expect(compact?.dataBySuffixKey).toBe('__default__');
    const materialized = materializeSimulationResult(compact!);
    expect(materialized.dataBySuffix?.__default__).toBe(materialized.data);
  });

  it('packs speciesData into a second transferable Float64Array and preserves speciesDataBySuffix identity', () => {
    const obsRows = [{ time: 0, TotA: 10 }, { time: 1, TotA: 8 }];
    const spRows = [
      { 'A(b)': 10, 'A(b!1).B(a!1)': 0 },
      { 'A(b)': 6, 'A(b!1).B(a!1)': 2 },
    ];
    const source: SimulationResults = {
      headers: ['time', 'TotA'],
      data: obsRows,
      speciesHeaders: ['A(b)', 'A(b!1).B(a!1)'],
      speciesData: spRows,
      speciesDataBySuffix: { __default__: spRows },
    };
    const compact = toCompactSimulationResult(source);
    expect(compact).not.toBeNull();
    expect(compact?.speciesValues).toBeInstanceOf(ArrayBuffer);
    expect(compact?.metadata.speciesData).toBeUndefined();
    expect(getCompactTransferables(compact!)).toEqual([compact!.values, compact!.speciesValues]);

    const materialized = materializeSimulationResult(compact!);
    expect(materialized).toEqual(source);
    expect(materialized.speciesDataBySuffix?.__default__).toBe(materialized.speciesData);
  });

  it('round-trips speciesData rows that include a leading time column', () => {
    const source: SimulationResults = {
      headers: ['time', 'TotA'],
      data: [{ time: 0, TotA: 10 }, { time: 5, TotA: 4 }],
      speciesHeaders: ['S1', 'S2'],
      speciesData: [
        { time: 0, S1: 10, S2: 0 },
        { time: 5, S1: 4, S2: 6 },
      ],
    };
    const compact = toCompactSimulationResult(source);
    expect(compact?.speciesValues).toBeInstanceOf(ArrayBuffer);
    expect(materializeSimulationResult(compact!)).toEqual(source);
  });
});
