/**
 * Regression: BNG3 `rinf` nodes are numbered in first-firing order, omit rules
 * that never fire, and split reversible rules into `R<n>` / `_reverse__R<n>`.
 * The Influence view used to treat node ids as authored rule indices, attaching
 * the wrong rule expression (and selection index) to every node.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mapBng3RuleInfluenceGraph } from '../../services/visualization/influenceGraph';

const SOURCE = `begin model
begin parameters
  k1 1
  k2 1
end parameters
begin molecule types
  A(b,s~U~P)
  B(a)
  C()
end molecule types
begin seed species
  A(b,s~U) 100
  B(a) 50
end seed species
begin reaction rules
  Phos: A(b!1,s~U).B(a!1) -> A(b!1,s~P).B(a!1) k1
  NeverFires: C() -> 0 k1
  A(b) + B(a) <-> A(b!1).B(a!1) k1, k2
  Dephos: A(s~P) -> A(s~U) k2
end reaction rules
end model`;

const RULES = [
  { name: 'Phos', reactants: ['A(b!1,s~U).B(a!1)'], products: ['A(b!1,s~P).B(a!1)'] },
  { name: 'NeverFires', reactants: ['C()'], products: ['0'] },
  { reactants: ['A(b)', 'B(a)'], products: ['A(b!1).B(a!1)'] },
  { name: 'Dephos', reactants: ['A(s~P)'], products: ['A(s~U)'] },
];

async function exportRinfWithRealBng3(source: string): Promise<string> {
  const postMessage = vi.fn();
  const addEventListener = vi.fn();
  (globalThis as any).self = { postMessage, addEventListener, location: { origin: '' } };
  vi.resetModules();
  await import('../../services/bnglWorker');
  const listener = addEventListener.mock.calls.find((c: any[]) => c[0] === 'message')![1];
  await listener({ origin: '', data: { id: 1, type: 'bng3_export_text', payload: { source, format: 'rinf', outputFormat: 'json' } } });
  const terminal = () => postMessage.mock.calls.map((c: any[]) => c[0]).find((m: any) => m?.id === 1 && /_success$|_error$/.test(m?.type));
  await vi.waitFor(() => expect(terminal()).toBeDefined(), { timeout: 20000 });
  const msg = terminal();
  expect(msg.type).toBe('bng3_export_text_success');
  return msg.payload.text as string;
}

describe('mapBng3RuleInfluenceGraph', () => {
  afterEach(() => {
    delete (globalThis as any).self;
  });

  it('maps real BNG3 rinf node labels onto the authored rules they came from', async () => {
    const text = await exportRinfWithRealBng3(SOURCE);
    const raw = JSON.parse(text);
    // Sanity: BNG3 really does reorder/split/omit rule nodes for this model.
    expect(raw.nodes.map((n: any) => n.label)).not.toEqual(['R1', 'R2', 'R3', 'R4']);

    const graph = mapBng3RuleInfluenceGraph(raw, RULES)!;
    expect(graph).not.toBeNull();

    const byName = new Map(graph.nodes.map((n) => [n.ruleName, n]));
    expect(byName.get('Phos')).toMatchObject({ ruleIndex: 0, ruleExpression: 'A(b!1,s~U).B(a!1) -> A(b!1,s~P).B(a!1)' });
    expect(byName.get('R3')).toMatchObject({ ruleIndex: 2, ruleExpression: 'A(b) + B(a) -> A(b!1).B(a!1)' });
    expect(byName.get('R3 (rev)')).toMatchObject({ ruleIndex: 2, ruleExpression: 'A(b!1).B(a!1) -> A(b) + B(a)' });
    expect(byName.get('Dephos')).toMatchObject({ ruleIndex: 3, ruleExpression: 'A(s~P) -> A(s~U)' });
    // A rule that never fires has no network reactions and must not be invented.
    expect(graph.nodes.some((n) => n.ruleIndex === 1)).toBe(false);
    expect(graph.nodes).toHaveLength(4);

    // Edges stay keyed by graph node position: the binding rule produces the
    // complex that Phos consumes.
    const nodeIdx = (name: string) => graph.nodes.findIndex((n) => n.ruleName === name);
    expect(graph.edges).toContainEqual(expect.objectContaining({
      sourceRuleIndex: nodeIdx('R3'),
      targetRuleIndex: nodeIdx('Phos'),
      activation: 1,
    }));
  }, 30000);

  it('drops edges that reference unknown node ids instead of re-pointing them at node 0', () => {
    const graph = mapBng3RuleInfluenceGraph(
      { nodes: [{ id: 0, label: 'R1' }, { id: 1, label: 'R2' }], edges: [{ source: 1, target: 0 }, { source: 7, target: 1 }, { target: 1 }] },
      [{ reactants: ['A()'], products: ['B()'] }, { reactants: ['B()'], products: ['A()'] }],
    )!;
    expect(graph.edges).toEqual([expect.objectContaining({ sourceRuleIndex: 1, targetRuleIndex: 0 })]);
  });
});
