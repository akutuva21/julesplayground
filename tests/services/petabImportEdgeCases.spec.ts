import { describe, it, expect } from 'vitest';
import { parsePEtab, parsePEtabCombined } from '../../services/bngl/petabImport';

describe('PEtab TSV parsing and spec default handling', () => {
  it('preserves column alignment when leading TSV columns are empty (e.g., preequilibrationConditionId or parameterName)', () => {
    const files = new Map<string, string>([
      [
        'parameters.tsv',
        [
          'parameterName\tparameterId\tparameterScale\tlowerBound\tupperBound\tnominalValue\testimate',
          '\tk1\tlin\t0.1\t10\t1\t1',
          '\tk2\t\t0.01\t5\t0.5\t1',
        ].join('\r\n'),
      ],
      [
        'measurements.tsv',
        [
          'preequilibrationConditionId\tsimulationConditionId\tobservableId\ttime\tmeasurement',
          '\tc1\tA_tot\t0\t100',
          '\tc1\tA_tot\t5\t42.5',
        ].join('\r\n'),
      ],
    ]);

    const problem = parsePEtab(files);
    expect(problem.paramBounds).toEqual([
      { name: 'k1', initial: 1, min: 0.1, max: 10 },
      { name: 'k2', initial: 0.5, min: 0.01, max: 5 },
    ]);
    expect(problem.measurements).toEqual([
      { time: 0, values: { A_tot: 100 } },
      { time: 5, values: { A_tot: 42.5 } },
    ]);
  });

  it('applies PEtab defaults for blank optional observable columns instead of rejecting valid tables', () => {
    const files = new Map<string, string>([
      [
        'parameters.tsv',
        'parameterId\tparameterScale\tlowerBound\tupperBound\tnominalValue\testimate\nk1\t\t0.1\t10\t1\t1\n',
      ],
      [
        'measurements.tsv',
        'observableId\tsimulationConditionId\ttime\tmeasurement\nA_tot\tc1\t0\t100\n',
      ],
      [
        'observables.tsv',
        'observableId\tobservableFormula\tobservableTransformation\tnoiseFormula\tnoiseDistribution\nA_tot\t\t\t\t\n',
      ],
    ]);

    const problem = parsePEtab(files);
    expect(problem.observables).toEqual([
      {
        observableId: 'A_tot',
        observableFormula: 'A_tot',
        observableTransformation: 'lin',
        noiseFormula: '1',
        noiseDistribution: 'normal',
      },
    ]);
    expect(problem.parameters[0].parameterScale).toBe('lin');
  });

  it('preserves leading empty TSV columns in parsePEtabCombined and still rejects unsupported non-default transforms', () => {
    const combined = [
      '[parameters]',
      'parameterId\tparameterScale\tlowerBound\tupperBound\tnominalValue\testimate',
      'k1\tlin\t0.1\t10\t1\t1',
      '[measurements]',
      'preequilibrationConditionId\tsimulationConditionId\tobservableId\ttime\tmeasurement',
      '\tc1\tA_tot\t0\t10',
      '[observables]',
      'observableId\tobservableFormula\tobservableTransformation\tnoiseFormula\tnoiseDistribution',
      'A_tot\tA_tot\t\t1\t',
    ].join('\n');

    const problem = parsePEtabCombined(combined);
    expect(problem.measurements).toEqual([{ time: 0, values: { A_tot: 10 } }]);

    const logObs = combined.replace('A_tot\tA_tot\t\t1\t', 'A_tot\tA_tot\tlog10\t1\tnormal');
    expect(() => parsePEtabCombined(logObs)).toThrow(/unweighted least squares/);
  });
});
