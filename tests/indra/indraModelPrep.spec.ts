import { describe, expect, it } from 'vitest';
import {
  ensureDefaultActions,
  ensureDefaultObservables,
  sanitizeObservableName,
} from '../../services/bngl/indraModelPrep';

describe('indraModelPrep', () => {
  it('sanitizes observable names safely', () => {
    expect(sanitizeObservableName('__ERK-1/2__')).toBe('ERK_1_2');
    expect(sanitizeObservableName('123abc')).toBe('obs_123abc');
    expect(sanitizeObservableName('---')).toBe('obs');
  });

  it('adds molecule-type and seed-species observables without importing parseBNGL', () => {
    const bngl = [
      'begin model',
      'begin parameters',
      '  EGFR_0 100',
      'end parameters',
      'begin molecule types',
      '  EGFR(l,r,Y~u~p) # receptor',
      '  EGF(r)',
      'end molecule types',
      'begin seed species',
      '  1 EGFR() EGFR_0',
      '  EGF(r) 50',
      '  $EGFR(l!1,r,Y~p).EGF(r!1) EGFR_0',
      'end seed species',
      'end model',
    ].join('\n');

    const prepared = ensureDefaultObservables(bngl);
    expect(prepared).toContain('begin observables');
    expect(prepared).toContain('  Molecules EGFR_total EGFR()');
    expect(prepared).toContain('  Molecules EGF_total EGF()');
    expect(prepared).toContain('  Molecules EGFR_0 EGFR(l,r,Y~u)');
    expect(prepared).toContain('  Molecules EGF_r__species_2 EGF(r)');
    expect(prepared).toContain('  Molecules EGFR_0_2 $EGFR(l!1,r,Y~p).EGF(r!1)');
    expect(prepared).toContain('end observables\nend model');
  });

  it('preserves existing observables block and appends missing default actions', () => {
    const bngl = [
      'begin model',
      'begin molecule types',
      '  A()',
      'end molecule types',
      'begin observables',
      '  Molecules CustomA A()',
      'end observables',
      'end model',
    ].join('\n');

    const prepared = ensureDefaultActions(bngl);
    expect((prepared.match(/begin observables/g) ?? []).length).toBe(1);
    expect(prepared).toContain('Molecules CustomA A()');
    expect(prepared).toContain('generate_network({overwrite=>1})');
    expect(prepared).toContain('simulate({method=>"ode", t_end=>100, n_steps=>100})');
  });
});
