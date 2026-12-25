import { describe, it, expect } from 'vitest';
import { formatBNGL } from '../../src/utils/formatBNGL';

const AB_WITH_COMMENTS = `# AB reversible binding model
begin model
  begin parameters
    A0 100  # Initial number of A molecules
    B0 100  # Initial number of B molecules
    ka 0.01 # A-B association rate constant (1/molecule 1/s)
    kd 1    # A-B dissociation rate constant (1/s)
  end parameters


  begin molecule types
    # Simple single-site molecules
    A(b)
    B(a)
  end molecule types
  begin seed species
    A(b) A0
    B(a) B0
  end seed species
  begin observables
    Molecules A A(b)
    Molecules B B(a)
    Molecules C A(b!1).B(a!1)
  end observables
  begin reaction rules
    A(b) + B(a) <-> A(b!1).B(a!1) ka, kd
  end reaction rules
end model
begin actions
  setOption("NumberPerQuantityUnit", 1)
  simulate({method=>"ode", t_end=>10, n_steps=>200})
end actions
`;

describe('formatBNGL', () => {
  it('preserves standalone and inline # comments and nested block indentation', () => {
    const formatted = formatBNGL(AB_WITH_COMMENTS);

    expect(formatted).toContain('# AB reversible binding model');
    expect(formatted).toContain('# Initial number of A molecules');
    expect(formatted).toContain('# Initial number of B molecules');
    expect(formatted).toContain('# A-B association rate constant (1/molecule 1/s)');
    expect(formatted).toContain('# A-B dissociation rate constant (1/s)');
    expect(formatted).toContain('    # Simple single-site molecules');

    // Nested blocks inside begin model must be indented by 2 spaces, contents by 4 spaces
    expect(formatted).toContain('\n  begin parameters\n    A0 100  # Initial number of A molecules\n');
    expect(formatted).toContain('\n  end parameters\n\n  begin molecule types\n');
    expect(formatted).toContain('\nend model\nbegin actions\n');

    // Single-line setOption must NOT increase indentation for subsequent lines
    expect(formatted).toContain('  setOption("NumberPerQuantityUnit", 1)\n  simulate({method=>"ode", t_end=>10, n_steps=>200})\nend actions\n');
  });

  it('preserves # characters and spaces inside quoted strings', () => {
    const src = 'begin actions\n  setModelName("model #1   with  spaces")   # keep me\nend actions';
    const formatted = formatBNGL(src);
    expect(formatted).toBe('begin actions\n  setModelName("model #1   with  spaces")  # keep me\nend actions\n');
  });

  it('returns an empty string for blank or whitespace-only input', () => {
    expect(formatBNGL('')).toBe('');
    expect(formatBNGL('   \n\t\n  ')).toBe('');
  });
});
