import { describe, it, expect } from 'vitest';
import { computeSemanticDiff } from '../../services/historical/ModelVersionTracker';

describe('ModelVersionTracker semantic diff regressions', () => {
  it('classifies reversible, multi-token, and modifier-annotated rule rate edits as rate changes', () => {
    const v1 = `begin model
begin reaction rules
  A(b) + B(a) <-> A(b!1).B(a!1) kf, kr
  R1: A(b) + B(a) <-> A(b!1).B(a!1) kf, kr
  A(b!1).B(a!1) -> A(b) + B(a) 2 * koff DeleteMolecules
end reaction rules
end model`;

    const v2 = `begin model
begin reaction rules
  A(b) + B(a) <-> A(b!1).B(a!1) kf2, kr
  R1: A(b) + B(a) <-> A(b!1).B(a!1) kf2, kr
  A(b!1).B(a!1) -> A(b) + B(a) 5 * koff DeleteMolecules
end reaction rules
end model`;

    const diff = computeSemanticDiff(v1, v2);
    expect(diff.changes).toHaveLength(3);
    for (const change of diff.changes) {
      expect(change.section).toBe('rules');
      expect(change.type).toBe('modified');
      expect(change.detail).toBe('rate change');
    }

    const unnamedBinding = diff.changes.find((c) => c.name === 'A(b) + B(a) <-> A(b!1).B(a!1)');
    expect(unnamedBinding).toBeDefined();
    const namedBinding = diff.changes.find((c) => c.name === 'R1');
    expect(namedBinding).toBeDefined();
    const unbinding = diff.changes.find((c) => c.name === 'A(b!1).B(a!1) -> A(b) + B(a)');
    expect(unbinding).toBeDefined();
  });

  it('detects changes in compartments, functions, indexed parameters, and sections with inline comments', () => {
    const v1 = `begin model
begin parameters # rate constants
  1 kf 0.1
  kr = 0.01
end parameters # done
begin compartments # volumes
  EC 3 100
end compartments
begin functions # rate laws
  f_rate() = kf * 2
end functions
end model`;

    const v2 = `begin model
begin parameters # rate constants
  1 kf 0.5
  kr = 0.01
end parameters # done
begin compartments # volumes
  EC 3 250
end compartments
begin functions # rate laws
  f_rate() = kf * 5
end functions
end model`;

    const diff = computeSemanticDiff(v1, v2);
    expect(diff.sectionsAffected).toEqual(expect.arrayContaining(['parameters', 'compartments', 'functions']));
    expect(diff.changes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ section: 'parameters', type: 'modified', name: 'kf', oldValue: '0.1', newValue: '0.5' }),
        expect.objectContaining({ section: 'compartments', type: 'modified', name: 'EC' }),
        expect.objectContaining({ section: 'functions', type: 'modified', name: 'f_rate' }),
      ]),
    );
  });

  it('still classifies genuine rule pattern edits as pattern changes', () => {
    const v1 = `begin model
begin reaction rules
  R1: A(b~u) -> A(b~p) kcat
end reaction rules
end model`;
    const v2 = `begin model
begin reaction rules
  R1: A(b~u,c) -> A(b~p,c) kcat
end reaction rules
end model`;

    const diff = computeSemanticDiff(v1, v2);
    expect(diff.changes).toHaveLength(1);
    expect(diff.changes[0]).toMatchObject({
      section: 'rules',
      type: 'modified',
      name: 'R1',
      detail: 'pattern change',
    });
  });
});
