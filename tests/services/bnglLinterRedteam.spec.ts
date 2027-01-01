import { describe, expect, it } from 'vitest';
import { parseBNGL } from '../../services/parseBNGL';
import { lintBNGL } from '../../services/bnglLinter';

describe('bnglLinter red-team regressions', () => {
  it('does not report false DIVISION_BY_ZERO errors on decimal divisors < 1, while still catching true zero divisors in forward and reverse rates', () => {
    const validCode = `
      begin parameters
        kf 1.0
        kr 0.5
      end parameters
      begin molecule types
        A(b)
      end molecule types
      begin seed species
        A(b) 100
      end seed species
      begin reaction rules
        R1: A(b) <-> A(b) kf / 0.5, kr / 0.05
        R2: A(b) -> A(b) kf / (0 + 1)
      end reaction rules
    `;
    const validResult = lintBNGL(parseBNGL(validCode), {}, validCode);
    expect(validResult.diagnostics.filter((d) => d.code === 'DIVISION_BY_ZERO')).toEqual([]);

    const badCode = `
      begin parameters
        kf 1.0
        kr 0.5
      end parameters
      begin molecule types
        A(b)
      end molecule types
      begin seed species
        A(b) 100
      end seed species
      begin reaction rules
        R_fwd: A(b) -> A(b) kf / 0.0
        R_rev: A(b) <-> A(b) kf, kr / (0)
      end reaction rules
    `;
    const badResult = lintBNGL(parseBNGL(badCode), {}, badCode);
    const divZero = badResult.diagnostics.filter((d) => d.code === 'DIVISION_BY_ZERO');
    expect(divZero).toHaveLength(2);
  });

  it('parses @Comp:: double-colon compartments and $ fixed-species prefixes across molecule, component, and state checks', () => {
    const cleanCode = `
      begin parameters
        kf 0.1
      end parameters
      begin compartments
        EC 3 1.0
      end compartments
      begin molecule types
        A(b)
        B(a)
      end molecule types
      begin seed species
        @EC::A(b) 100
        @EC:$B(a) 50
      end seed species
      begin observables
        Molecules FreeA @EC::A(b)
      end observables
      begin reaction rules
        @EC::A(b) + @EC::B(a) -> @EC::A(b!1).B(a!1) kf
      end reaction rules
    `;
    const cleanResult = lintBNGL(parseBNGL(cleanCode), {}, cleanCode);
    expect(cleanResult.diagnostics.filter((d) => d.code === 'UNUSED_MOLECULE_TYPE')).toEqual([]);
    expect(cleanResult.summary.errors).toBe(0);

    const badCode = `
      begin compartments
        EC 3 1.0
      end compartments
      begin molecule types
        A(b~u~p)
      end molecule types
      begin seed species
        @EC::A(badComp~badState) 10
        $GhostMol(x) 5
      end seed species
    `;
    const badResult = lintBNGL(parseBNGL(badCode), {}, badCode);
    expect(badResult.diagnostics.some((d) => d.code === 'UNDEFINED_COMPONENT' && d.message.includes("'badComp'"))).toBe(true);
    expect(badResult.diagnostics.some((d) => d.code === 'UNDEFINED_MOLECULE_TYPE' && d.message.includes("'GhostMol'"))).toBe(true);
  });

  it('recognizes parameters referenced in derived parameter expressions and compartment sizes', () => {
    const code = `
      begin parameters
        k_base 0.1
        kf 2 * k_base
        V_ec 2.0
      end parameters
      begin compartments
        EC 3 V_ec
      end compartments
      begin molecule types
        A(b)
      end molecule types
      begin seed species
        @EC::A(b) 100
      end seed species
      begin reaction rules
        @EC::A(b) -> 0 kf
      end reaction rules
    `;
    const result = lintBNGL(parseBNGL(code), {}, code);
    const unused = result.diagnostics.filter((d) => d.code === 'UNUSED_PARAMETER');
    expect(unused).toEqual([]);
  });

  it('reports UNDEFINED_COMPARTMENT even when no compartments block is declared', () => {
    const code = `
      begin molecule types
        A(b)
      end molecule types
      begin seed species
        @PM:A(b) 100
      end seed species
    `;
    const result = lintBNGL(parseBNGL(code), {}, code);
    expect(result.diagnostics.some((d) => d.code === 'UNDEFINED_COMPARTMENT' && d.message.includes("'PM'"))).toBe(true);
  });
});
