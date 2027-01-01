import { describe, expect, it } from 'vitest';
import { BioParser } from '../../services/grammar/parser';
import { BNGLGenerator } from '../../services/grammar/generator';
import { parseBNGL } from '../../services/parseBNGL';

describe('Designer BioParser & BNGLGenerator red-team regressions', () => {
  it('parses "at site <X>" and scientific notation rates with + exponents', () => {
    const sentences = BioParser.parseDocument([
      'Kinase phosphorylates Substrate at site Y with rate 1e+2',
      'Protease cuts Target at site S with rate 2.5E-3',
      'A binds B with rate 1e+3, 1e-2',
    ].join('\n'));

    expect(sentences.every((s) => s.isValid)).toBe(true);
    const [phos, cleave, bind] = sentences;
    expect(phos.type === 'INTERACTION' && phos.site).toBe('Y');
    expect(phos.type === 'INTERACTION' && phos.rate).toBe('1e+2');
    expect(cleave.type === 'INTERACTION' && cleave.site).toBe('S');
    expect(cleave.type === 'INTERACTION' && cleave.rate).toBe('2.5E-3');
    expect(bind.type === 'INTERACTION' && bind.rate).toBe('1e+3');
    expect(bind.type === 'INTERACTION' && bind.reverseRate).toBe('1e-2');

    const bngl = BNGLGenerator.generate(sentences);
    // Numeric scientific-notation rates must NOT be emitted as parameter names.
    expect(bngl).not.toMatch(/^\s*1e\+2\b/m);
    expect(bngl).not.toMatch(/^\s*1e\+3\b/m);
    expect(bngl).toContain('Substrate(Y~u~p)');
    expect(bngl).toContain('Target(S~i~c)');
  });

  it('strips trailing "molecules"/"copies" in initializations and parses scientific-notation counts', () => {
    const sentences = BioParser.parseDocument([
      'Kinase phosphorylates Substrate at site Y',
      'Initialize 50 Substrate molecules',
      'Start with 1e+3 copies of Kinase',
    ].join('\n'));

    expect(sentences.every((s) => s.isValid)).toBe(true);
    const bngl = BNGLGenerator.generate(sentences);
    expect(bngl).toContain('Substrate(Y~u) 50');
    expect(bngl).toContain('Kinase() 1e+3');

    const parsed = parseBNGL(bngl);
    expect(parsed.species.length).toBe(2);
  });

  it('emits begin compartments for valid COMPARTMENT sentences', () => {
    const sentences = BioParser.parseDocument([
      'Define compartment cytoplasm with volume 2 dim 3',
      'Define compartment membrane dim 2',
      'A binds B',
    ].join('\n'));

    const bngl = BNGLGenerator.generate(sentences);
    expect(bngl).toContain('begin compartments');
    expect(bngl).toMatch(/^\s*cytoplasm\s+3\s+2\b/m);
    expect(bngl).toMatch(/^\s*membrane\s+2\s+1\b/m);
    expect(bngl).toContain('end compartments');
    expect(bngl).toContain('@cytoplasm:A(b) 100');

    const parsed = parseBNGL(bngl);
    expect(parsed.compartments?.map((c) => c.name)).toEqual(['cytoplasm', 'membrane']);
  });

  it('translates natural-language observable modifiers into valid BNGL patterns', () => {
    const sentences = BioParser.parseDocument([
      'Kinase phosphorylates Substrate at site Y',
      'Track phosphorylated Substrate as pSub',
      'Monitor total Kinase as totKin',
    ].join('\n'));

    const bngl = BNGLGenerator.generate(sentences);
    expect(bngl).toContain('Molecules pSub Substrate(Y~p)');
    expect(bngl).toContain('Molecules totKin Kinase()');
    expect(bngl).not.toContain('phosphorylated Substrate()');
    expect(bngl).not.toContain('totKin total Kinase()');

    const parsed = parseBNGL(bngl);
    expect(parsed.observables.find((o) => o.name === 'pSub')?.pattern).toBe('Substrate(Y~p)');
    expect(parsed.observables.find((o) => o.name === 'totKin')?.pattern).toBe('Kinase()');
  });

  it('emits single-letter rate parameter "e" rather than misclassifying it as numeric', () => {
    const sentences = BioParser.parseDocument('A binds B with rate e, k_off');
    expect(sentences[0].isValid).toBe(true);
    const bngl = BNGLGenerator.generate(sentences);
    expect(bngl).toMatch(/^\s*e\s+/m);
    expect(bngl).toMatch(/^\s*k_off\s+/m);
  });
});
