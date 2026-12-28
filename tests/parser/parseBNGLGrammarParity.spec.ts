import { describe, it, expect } from 'vitest';
import { parseBNGL } from '../../services/parseBNGL';

describe('parseBNGL BNG2 grammar parity', () => {
  it('parses BNG2 parameter assignments, indices, labels, forward references, and ^ exponentiation', () => {
    const model = parseBNGL(`
begin model
begin parameters
  derived 2*kon
  kon = 3
  koff=0.25
  1 kcat 4
  lbl: km 0.5
  a -2
  b a^2
  c -a
  d 2^3
  e 10^-3
  f 2**4
end parameters
end model
`);
    expect(model.parameters).toEqual({
      derived: 6,
      kon: 3,
      koff: 0.25,
      kcat: 4,
      km: 0.5,
      a: -2,
      b: 4,
      c: 2,
      d: 8,
      e: 0.001,
      f: 16,
    });
  });

  it('evaluates parameterized and expression compartment sizes with parent compartments', () => {
    const model = parseBNGL(`
begin model
begin parameters
  V_ec 100
  V_pm 10
  V_cp 2*V_ec
end parameters
begin compartments
  EC 3 V_ec
  PM 2 V_pm EC
  CP 3 2 * V_ec PM
  ER 3 V_cp / 4 CP
end compartments
end model
`);
    expect(model.compartments).toEqual([
      { name: 'EC', dimension: 3, size: 100, parent: undefined },
      { name: 'PM', dimension: 2, size: 10, parent: 'EC' },
      { name: 'CP', dimension: 3, size: 200, parent: 'PM' },
      { name: 'ER', dimension: 3, size: 50, parent: 'CP' },
    ]);
  });

  it('strips optional = separator and leading numeric index in begin functions', () => {
    const model = parseBNGL(`
begin model
begin parameters
  kon 3
end parameters
begin observables
  Molecules Atot A()
end observables
begin functions
  f_eq() = kon * Atot
  1 f_idx(x) = x + 1
  f_plain() kon * 2
end functions
end model
`);
    expect(model.functions).toEqual([
      { name: 'f_eq', args: [], expression: 'kon * Atot' },
      { name: 'f_idx', args: ['x'], expression: 'x + 1' },
      { name: 'f_plain', args: [], expression: 'kon * 2' },
    ]);
  });

  it('parses exclude_products, include_products, MoveConnected, and TotalRate rule modifiers without corrupting products or rates', () => {
    const model = parseBNGL(`
begin model
begin parameters
  kon 3
  koff 0.25
  kcat 4
  TotalRate_k 7
end parameters
begin molecule types
  A(b,y~u~p)
  B(a)
end molecule types
begin seed species
  A(b,y~u) 10
  B(a) 10
end seed species
begin reaction rules
  R1: A(b) + B(a) -> A(b!1).B(a!1) kon exclude_products(1,A(y~p))
  R2: A(b!1).B(a!1) -> A(b) + B(a) koff MoveConnected
  R3: A(y~u) -> A(y~p) kcat include_products(1,A(y~p)) TotalRate
  R4: A(y~p) -> A(y~u) TotalRate_k
end reaction rules
end model
`);
    expect(model.reactionRules).toHaveLength(4);
    expect(model.reactionRules[0]).toMatchObject({
      name: 'R1',
      reactants: ['A(b)', 'B(a)'],
      products: ['A(b!1).B(a!1)'],
      rate: 'kon',
      constraints: ['exclude_products(1,A(y~p))'],
    });
    expect(model.reactionRules[1]).toMatchObject({
      name: 'R2',
      reactants: ['A(b!1).B(a!1)'],
      products: ['A(b)', 'B(a)'],
      rate: 'koff',
      moveConnected: true,
    });
    expect(model.reactionRules[2]).toMatchObject({
      name: 'R3',
      reactants: ['A(y~u)'],
      products: ['A(y~p)'],
      rate: 'kcat',
      constraints: ['include_products(1,A(y~p))'],
      totalRate: true,
    });
    expect(model.reactionRules[3]).toMatchObject({
      name: 'R4',
      rate: 'TotalRate_k',
      totalRate: false,
    });
    expect(model.reactions.map((r) => ({ name: r.name, rateConstant: r.rateConstant }))).toEqual([
      { name: 'R1', rateConstant: 3 },
      { name: 'R2', rateConstant: 0.25 },
      { name: 'R3', rateConstant: 4 },
      { name: 'R4', rateConstant: 7 },
    ]);
  });
});
