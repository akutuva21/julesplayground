import { describe, it, expect } from 'vitest';
import { runFiniteActionsWithBng3 } from '../../services/bng3Loader';

const BASE_MODEL_BODY = `begin model
begin parameters
  k 0.5
end parameters
begin molecule types
  A()
  B()
end molecule types
begin seed species
  A() 100
end seed species
begin observables
  Molecules A_tot A()
  Molecules B_tot B()
end observables
begin reaction rules
  R1: A() -> B() k
end reaction rules
end model`;

describe('BNG3 YIELD_NF_PHASE splicing and continuation handoff', () => {
  it('executes ODE -> NF (continue=>1) without UNSUPPORTED_OPTION and splices both phases in order', async () => {
    const source = `${BASE_MODEL_BODY}
begin actions
  generate_network({overwrite=>1})
  simulate({method=>"ode", t_end=>2, n_steps=>4, suffix=>"equil"})
  simulate({method=>"nf", t_end=>4, n_steps=>4, continue=>1, seed=>42, suffix=>"prod"})
end actions`;

    const res = await runFiniteActionsWithBng3({
      bnglSource: source,
      mode: 'authored',
    });

    expect(res.data).toHaveLength(10);
    expect(res.data.map((r) => r.time)).toEqual([0, 0.5, 1, 1.5, 2, 2, 2.5, 3, 3.5, 4]);
    expect(res.phases).toHaveLength(2);
    expect(res.phases?.[0]).toMatchObject({ phase_index: 0, suffix: 'equil', row_start: 0, row_count: 5 });
    expect(res.phases?.[1]).toMatchObject({ phase_index: 1, suffix: 'prod', continue: true, row_start: 5, row_count: 5 });
    expect(res.dataBySuffix?.equil).toHaveLength(5);
    expect(res.dataBySuffix?.prod).toHaveLength(5);
    // NF continuation phase starts from rounded ODE terminal state (~37 A, ~63 B) at t = 2
    expect(res.dataBySuffix?.prod?.[0]?.time).toBe(2);
    expect(res.dataBySuffix?.prod?.[0]?.A_tot).toBeCloseTo(37, 0);
    expect(res.dataBySuffix?.prod?.[0]?.B_tot).toBeCloseTo(63, 0);
    // Conservation holds at the end of the NF phase
    const last = res.data[res.data.length - 1];
    expect(last.time).toBe(4);
    expect(last.A_tot + last.B_tot).toBe(100);
    expect(last.A_tot).toBeLessThan(37);
    expect(res.lastValidTime).toBe(4);
    expect(res.phasesExecuted).toBe(2);
  });

  it('splices NF -> ODE phases in chronological phase_index order', async () => {
    const source = `${BASE_MODEL_BODY}
begin actions
  simulate({method=>"nf", t_end=>2, n_steps=>4, seed=>42, suffix=>"nf_first"})
  generate_network({overwrite=>1})
  simulate({method=>"ode", t_end=>3, n_steps=>3, suffix=>"ode_second"})
end actions`;

    const res = await runFiniteActionsWithBng3({
      bnglSource: source,
      mode: 'authored',
    });

    expect(res.data).toHaveLength(9);
    expect(res.phases).toHaveLength(2);
    expect(res.phases?.[0]).toMatchObject({ phase_index: 0, suffix: 'nf_first', row_start: 0, row_count: 5 });
    expect(res.phases?.[1]).toMatchObject({ phase_index: 1, suffix: 'ode_second', row_start: 5, row_count: 4 });
    expect(res.dataBySuffix?.nf_first?.map((r) => r.time)).toEqual([0, 0.5, 1, 1.5, 2]);
    expect(res.dataBySuffix?.ode_second?.map((r) => r.time)).toEqual([0, 1, 2, 3]);
    expect(res.lastValidTime).toBe(3);
  });

  it('returns NF trajectory rows for NF-only authored protocols executed via runFiniteActionsWithBng3', async () => {
    const source = `${BASE_MODEL_BODY}
begin actions
  simulate({method=>"nf", t_end=>4, n_steps=>4, seed=>42})
end actions`;

    const res = await runFiniteActionsWithBng3({
      bnglSource: source,
      mode: 'authored',
    });

    expect(res.data).toHaveLength(5);
    expect(res.data.map((r) => r.time)).toEqual([0, 1, 2, 3, 4]);
    expect(res.data[0].A_tot).toBe(100);
    expect(res.data[4].A_tot + res.data[4].B_tot).toBe(100);
    expect(res.data[4].A_tot).toBeLessThan(100);
    expect(res.lastValidTime).toBe(4);
    expect(res.phases).toHaveLength(1);
    expect(res.phasesExecuted).toBe(1);
  });
});
