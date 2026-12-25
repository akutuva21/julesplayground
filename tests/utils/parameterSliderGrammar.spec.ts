import { describe, expect, it } from 'vitest';
import { parseParameters, updateParameterInCode } from '../../src/utils/bnglManipulation';

// BNG2 ParamList::readString grammar: [index] [label:] name[=]Expression [# comment]
const model = [
  'begin parameters',
  '  kf 0.5',
  '  kr 2*kf',
  '  kd 1e-3/60',
  '  kon = 3',
  '  koff=0.25 # per second',
  '  1 kcat 4',
  '  lbl: Km 7e2',
  'end parameters',
].join('\n');

describe('parameter slider grammar (BNG2 ParamList)', () => {
  it('only exposes numeric-literal parameters, with BNG2 name/value syntax', () => {
    expect(parseParameters(model)).toEqual([
      { name: 'kf', value: 0.5, lineIndex: 1 },
      { name: 'kon', value: 3, lineIndex: 4 },
      { name: 'koff', value: 0.25, lineIndex: 5 },
      { name: 'kcat', value: 4, lineIndex: 6 },
      { name: 'Km', value: 700, lineIndex: 7 },
    ]);
  });

  it('never rewrites a coefficient inside an expression-valued parameter', () => {
    const kr = { name: 'kr', value: 2, lineIndex: 2 };
    expect(updateParameterInCode(model, kr, 5)).toBe(model);
  });

  it('rewrites only the literal for assignment, indexed and labelled forms', () => {
    const params = parseParameters(model);
    const byName = (name: string) => params.find(p => p.name === name)!;
    let code = updateParameterInCode(model, byName('kon'), 9);
    code = updateParameterInCode(code, byName('koff'), 0.5);
    code = updateParameterInCode(code, byName('kcat'), 8);
    code = updateParameterInCode(code, byName('Km'), 1e-7);
    const lines = code.split('\n');
    expect(lines[4]).toBe('  kon = 9');
    expect(lines[5]).toBe('  koff=0.5 # per second');
    expect(lines[6]).toBe('  1 kcat 8');
    expect(lines[7]).toBe('  lbl: Km 1e-7');
  });
});
