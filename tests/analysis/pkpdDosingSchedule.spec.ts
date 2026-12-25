import { describe, it, expect } from 'vitest';
import { generatePKModel } from '../../services/analysis/pkpd/PKTemplates';
import { validatePKPDConfig } from '../../components/tabs/PKPDTab';
import { runFiniteActionsWithBng3 } from '../../services/bng3Loader';

describe('PK/PD dosing schedules and routes', () => {
  it('emits multi-dose addConcentration actions for QD x 7 and produces repeated peaks in BNG3 WASM', async () => {
    const dosingEvents = Array.from({ length: 3 }, (_, i) => ({ time: i * 24, amount: 100 }));
    const res = generatePKModel({
      type: 'one_compartment_iv',
      drugName: 'Drug',
      route: 'iv_bolus',
      parameters: { Dose: 100 },
      dosingEvents,
      tEnd: 72,
    });

    expect(res.bnglCode).toContain('begin actions');
    expect(res.bnglCode).toContain('addConcentration("@central:Drug()","Dose/V_central")');
    expect(res.bnglCode).toContain('continue=>1');

    const sim = await runFiniteActionsWithBng3({
      bnglSource: res.bnglCode,
      sourceName: 'pk_qd3.bngl',
      mode: 'authored',
    });
    const rows = sim.data;
    const beforeDose2 = rows.find((r) => Math.abs(r.time - 24) < 1e-6);
    const afterDose2 = rows.find((r) => r.time > 24 && r.time < 25.5);
    const afterDose3 = rows.find((r) => r.time > 48 && r.time < 49.5);

    expect(beforeDose2).toBeDefined();
    expect(afterDose2).toBeDefined();
    expect(afterDose3).toBeDefined();
    // Trough before dose 2 decays to ~0.61 mg/L, then jumps back above 25 mg/L right after dose 2 & dose 3
    expect(beforeDose2!.C_plasma).toBeLessThan(2);
    expect(afterDose2!.C_plasma).toBeGreaterThan(25);
    expect(afterDose3!.C_plasma).toBeGreaterThan(25);
  });

  it('models IV infusion with zero-order k_inf and matches analytical Cmax at t = T_inf in BNG3 WASM', async () => {
    const res = generatePKModel({
      type: 'one_compartment_iv',
      drugName: 'Drug',
      route: 'iv_infusion',
      parameters: { Dose: 100 },
      dosingEvents: [
        { time: 0, amount: 100, duration: 2 },
        { time: 24, amount: 100, duration: 2 },
      ],
      tEnd: 48,
    });

    expect(res.bnglCode).toContain('T_inf 2');
    expect(res.bnglCode).toContain('0 -> @central:Drug() k_inf');
    expect(res.bnglCode).toContain('setParameter("k_inf",0)');
    expect(res.bnglCode).toContain('setParameter("k_inf","k_inf_rate")');

    const sim = await runFiniteActionsWithBng3({
      bnglSource: res.bnglCode,
      sourceName: 'pk_infusion.bngl',
      mode: 'authored',
    });
    const rows = sim.data;
    const atT0 = rows[0];
    const atT2 = rows.find((r) => Math.abs(r.time - 2) < 1e-6);
    const atT24 = rows.find((r) => Math.abs(r.time - 24) < 1e-6);
    const atT26 = rows.find((r) => Math.abs(r.time - 26) < 1e-6);

    // Analytical 1-comp IV infusion: C(t) = (k_inf / ke) * (1 - exp(-ke * t))
    const ke = 0.5 / 3.0;
    const kInf = (100 / 3.0) / 2.0;
    const expectedAtT2 = (kInf / ke) * (1 - Math.exp(-ke * 2));

    expect(atT0.C_plasma).toBeCloseTo(0, 6);
    expect(atT2?.C_plasma).toBeCloseTo(expectedAtT2, 3);
    expect(atT24?.C_plasma).toBeLessThan(2);
    // Second infusion accumulates slightly above first infusion peak
    expect(atT26!.C_plasma).toBeGreaterThan(atT2!.C_plasma);
  });

  it('adds an absorption depot when subcutaneous route is chosen on TMDD', async () => {
    const res = generatePKModel({
      type: 'tmdd',
      drugName: 'Drug',
      route: 'subcutaneous',
      parameters: { Dose: 100 },
      dosingEvents: [{ time: 0, amount: 100 }],
      tEnd: 48,
    });

    expect(res.bnglCode).toContain('depot 3 1.0');
    expect(res.bnglCode).toContain('@depot:Drug(r) -> @central:Drug(r) ka');

    const sim = await runFiniteActionsWithBng3({
      bnglSource: res.bnglCode,
      sourceName: 'pk_tmdd_sc.bngl',
      mode: 'authored',
    });
    expect(sim.data.length).toBeGreaterThan(10);
    expect(sim.data[0].C_drug_free).toBeCloseTo(0, 6);
    expect(Math.max(...sim.data.map((r) => r.C_drug_free))).toBeGreaterThan(0);
  });

  it('rejects infusion duration >= dosing interval on repeated IV infusions', () => {
    const invalid = validatePKPDConfig({
      drugName: 'Drug',
      dose: '100',
      route: 'iv_infusion',
      infusionDuration: '24',
      dosingInterval: 24,
      nDoses: 7,
      therapeuticMin: '',
      therapeuticMax: '',
    });
    expect(invalid.infusionDuration).toMatch(/shorter than the dosing interval/i);

    const valid = validatePKPDConfig({
      drugName: 'Drug',
      dose: '100',
      route: 'iv_infusion',
      infusionDuration: '2',
      dosingInterval: 24,
      nDoses: 7,
      therapeuticMin: '',
      therapeuticMax: '',
    });
    expect(valid.infusionDuration).toBeUndefined();
  });
});
