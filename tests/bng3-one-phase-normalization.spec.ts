import { describe, expect, it } from 'vitest';
import {
  normalizeBnglSourceForFiniteOnePhase,
  parameterScanWithBng3,
  runFiniteActionsWithBng3,
} from '../services/bng3Loader';

const DECAY_MODEL_BASE = `begin model
  begin parameters
    k 0.1
  end parameters
  begin molecule types
    A()
  end molecule types
  begin seed species
    A() 100
  end seed species
  begin observables
    Molecules A A()
  end observables
  begin reaction rules
    A() -> 0 k
  end reaction rules
end model`;

describe('normalizeBnglSourceForFiniteOnePhase', () => {
  it('prepends generate_network before a leading simulate action outside end model', () => {
    const src = `${DECAY_MODEL_BASE}\n\nsimulate({method=>"ode",t_end=>10,n_steps=>100})\n`;
    const normalized = normalizeBnglSourceForFiniteOnePhase(src);
    expect(normalized).toContain('generate_network({overwrite=>1})\nsimulate({method=>"ode",t_end=>10,n_steps=>100})');
  });

  it('prepends generate_network inside begin actions when simulate is first', () => {
    const src = `${DECAY_MODEL_BASE}\nbegin actions\n  simulate_ode({t_end=>10,n_steps=>100})\nend actions\n`;
    const normalized = normalizeBnglSourceForFiniteOnePhase(src);
    expect(normalized).toContain('  generate_network({overwrite=>1})\n  simulate_ode({t_end=>10,n_steps=>100})');
  });

  it('ignores commented-out generate_network lines before simulate', () => {
    const src = `${DECAY_MODEL_BASE}\n# generate_network({overwrite=>1})\nsimulate({method=>"ode",t_end=>10,n_steps=>100})\n`;
    const normalized = normalizeBnglSourceForFiniteOnePhase(src);
    expect(normalized).toContain('generate_network({overwrite=>1})\nsimulate({method=>"ode",t_end=>10,n_steps=>100})');
  });

  it('leaves source unchanged when generate_network or another action already precedes simulate', () => {
    const withGen = `${DECAY_MODEL_BASE}\ngenerate_network({overwrite=>1})\nsimulate({method=>"ode",t_end=>10,n_steps=>100})\n`;
    expect(normalizeBnglSourceForFiniteOnePhase(withGen)).toBe(withGen);

    const withSetConc = `${DECAY_MODEL_BASE}\nbegin actions\nsetConcentration("A()", 50)\nsimulate({method=>"ode",t_end=>10,n_steps=>100})\nend actions\n`;
    expect(normalizeBnglSourceForFiniteOnePhase(withSetConc)).toBe(withSetConc);

    expect(normalizeBnglSourceForFiniteOnePhase(DECAY_MODEL_BASE)).toBe(DECAY_MODEL_BASE);
  });

  it('honors phaseOptions t_end, n_steps, and sample_times in BNG3 WASM when authored model omits generate_network', async () => {
    const src = `${DECAY_MODEL_BASE}\n\nsimulate({method=>"ode",t_end=>10,n_steps=>100})\n`;
    const expectedAt50 = 100 * Math.exp(-0.1 * 50);

    const resSteps = await runFiniteActionsWithBng3({
      bnglSource: src,
      mode: 'one_phase',
      phaseOptions: { method: 'ode', t_start: 0, t_end: 50, n_steps: 50 },
    });
    expect(resSteps.data.length).toBe(51);
    expect(resSteps.data.at(-1)?.time).toBeCloseTo(50, 6);
    expect(resSteps.data.at(-1)?.A).toBeCloseTo(expectedAt50, 3);

    const sampleTimes = [0, 10, 20, 30, 50];
    const resSamples = await runFiniteActionsWithBng3({
      bnglSource: src,
      mode: 'one_phase',
      phaseOptions: { method: 'ode', t_start: 0, t_end: 50, sample_times: sampleTimes },
    });
    expect(resSamples.data.map((r) => r.time)).toEqual(sampleTimes);
    expect(resSamples.data.at(-1)?.A).toBeCloseTo(expectedAt50, 3);

    const scanRes = await parameterScanWithBng3({
      bnglSource: src,
      parameters: [{ name: 'k', values: [0.1] }],
      mode: 'one_phase',
      phaseOptions: { method: 'ode', t_start: 0, t_end: 50, n_steps: 50 },
    });
    expect(scanRes.points[0]?.observables.A).toBeCloseTo(expectedAt50, 3);
  });
});
