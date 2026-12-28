import { describe, it, expect } from 'vitest';
import cytoscape from 'cytoscape';
import { parseBNGL } from '../../services/parseBNGL';
import {
  extractBindingRequirements,
  extractMoleculeNames,
  parseMoleculeTokens,
} from '../../services/bngl/patternTokens';
import {
  buildMolecularGraph,
  buildRegulatoryGraph,
} from '../../services/networkGraphPayload';
import { buildContactMap } from '../../services/visualization/contactMapBuilder';
import { buildRuleOverlays } from '../../services/visualization/buildRuleOverlays';
import { applyCytoscapeRuleOverlay } from '../../services/visualization/applyCytoscapeRuleOverlay';

describe('patternTokens, networkGraphPayload, and applyCytoscapeRuleOverlay', () => {
  it('parses BNG2 double-colon compartments, fixed-species $, and bond-before-state component syntax', () => {
    expect(extractMoleculeNames('@PM::$A(b!1~P).@CP::B(a!1)')).toEqual(['A', 'B']);
    expect(extractMoleculeNames('$Lig(l)@EC')).toEqual(['Lig']);
    expect(parseMoleculeTokens('A(s!1~P)')).toEqual([
      { name: 'A', components: [{ name: 's', state: 'P', bondLabel: '1' }] },
    ]);
    expect(extractBindingRequirements('@PM::$A(b!1~P).@CP::B(a!1)')).toEqual([
      { mol1: 'A', comp1: 'b', mol2: 'B', comp2: 'a' },
    ]);
  });

  it('emits both directions for bidirectional rules and handles @Comp:: and $ prefixes in graph payloads', () => {
    const model = parseBNGL(`
begin model
begin molecule types
  A(b)
  B(a)
end molecule types
begin seed species
  @PM::$A(b) 10
  @PM::B(a) 10
end seed species
begin reaction rules
  rev: @PM::$A(b) <-> @PM::B(a) 1, 2
end reaction rules
end model
`);
    const reg = buildRegulatoryGraph(model);
    expect(reg.nodeLabels).toEqual(['A', 'B']);
    expect(reg.edges).toEqual([
      { from: 0, to: 1 },
      { from: 1, to: 0 },
    ]);

    const mol = buildMolecularGraph(model);
    expect(mol.nodeLabels).toEqual(['A', 'B']);
    expect(mol.edges).toEqual([{ from: 0, to: 1 }]);
  });

  it('does not collide state nodes or compartmentalized molecules with Mol.Comp keys in applyCytoscapeRuleOverlay', () => {
    // Collision 1: state "u" of component "y" on untouched molecule "R" vs component "u" on molecule "y"
    const model1 = parseBNGL(`
begin model
begin molecule types
  R(y~u~p)
  y(u)
  X(a)
end molecule types
begin reaction rules
  touch_yX: @EC:y(u) + @EC:X(a) -> @EC:y(u!1).X(a!1) 1
  phosph_R: @EC:R(y~u) -> @EC:R(y~p) 1
end reaction rules
end model
`);
    const cm1 = buildContactMap(model1.reactionRules, model1.moleculeTypes);
    const cy1 = cytoscape({
      headless: true,
      elements: [
        ...cm1.nodes.map((n) => ({ data: { id: n.id, label: n.label, type: n.type, parent: n.parent } })),
        ...cm1.edges.map((e, i) => ({ data: { id: `e${i}`, source: e.from, target: e.to } })),
      ],
    });
    applyCytoscapeRuleOverlay(cy1, buildRuleOverlays(model1.reactionRules)[0]);

    const centerNodes1 = cy1.nodes('.rule-center').map((n) => ({
      type: n.data('type'),
      label: n.data('label'),
      parent: n.parent().data('label'),
    }));
    expect(centerNodes1).toEqual([
      { type: 'component', label: 'a', parent: 'X' },
      { type: 'component', label: 'u', parent: 'y' },
    ]);
    const rMol = cy1.nodes().filter((n) => n.data('type') === 'molecule' && n.data('label') === 'R');
    expect(rMol.hasClass('rule-dimmed')).toBe(true);
    expect(cy1.nodes('[type = "compartment"]').hasClass('rule-dimmed')).toBe(false);

    // Collision 2: molecule "R" inside compartment "EC" vs component "R" on molecule "EC"
    const model2 = parseBNGL(`
begin model
begin molecule types
  EC(R)
  R(x)
  Z(a)
end molecule types
begin reaction rules
  bind_ECR: @EC:EC(R) + @EC:Z(a) -> @EC:EC(R!1).Z(a!1) 1
  noop_R: @EC:R(x) -> @EC:R(x) 1
end reaction rules
end model
`);
    const cm2 = buildContactMap(model2.reactionRules, model2.moleculeTypes);
    const cy2 = cytoscape({
      headless: true,
      elements: [
        ...cm2.nodes.map((n) => ({ data: { id: n.id, label: n.label, type: n.type, parent: n.parent } })),
        ...cm2.edges.map((e, i) => ({ data: { id: `e${i}`, source: e.from, target: e.to } })),
      ],
    });
    applyCytoscapeRuleOverlay(cy2, buildRuleOverlays(model2.reactionRules)[0]);

    const centerNodes2 = cy2.nodes('.rule-center').map((n) => ({
      type: n.data('type'),
      label: n.data('label'),
      parent: n.parent().data('label'),
    }));
    expect(centerNodes2).toEqual([
      { type: 'component', label: 'R', parent: 'EC' },
      { type: 'component', label: 'a', parent: 'Z' },
    ]);
    const untouchedR = cy2.nodes().filter((n) => n.data('type') === 'molecule' && n.data('label') === 'R');
    expect(untouchedR.hasClass('rule-dimmed')).toBe(true);
  });
});
