// @vitest-environment jsdom
/**
 * Regression: InfluenceGraphViewer keyed node selection by `ruleIndex`, which
 * the forward and reverse nodes of a reversible rule share. Tapping one
 * direction highlighted both nodes and all of their edges.
 */
import React from 'react';
import { render, act } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Core } from 'cytoscape';
import type { InfluenceGraphData } from '../../services/visualization/influenceGraph';

const captured: { cy: Core | null } = { cy: null };

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

vi.mock('cytoscape', async (importOriginal) => {
  const real = ((await importOriginal()) as any).default;
  const factory = (opts: Record<string, unknown>) => {
    const cy = real({ ...opts, container: undefined, headless: true, styleEnabled: true });
    captured.cy = cy;
    return cy;
  };
  Object.assign(factory, real);
  return { default: factory };
});

vi.mock('../../hooks/useTheme', () => ({ useTheme: () => ['light', vi.fn()] }));

import { InfluenceGraphViewer } from '../../components/InfluenceGraphViewer';

const GRAPH: InfluenceGraphData = {
  nodes: [
    { ruleIndex: 0, ruleName: 'Bind', ruleExpression: 'A(b) + B(a) -> A(b!1).B(a!1)' },
    { ruleIndex: 0, ruleName: 'Bind (rev)', ruleExpression: 'A(b!1).B(a!1) -> A(b) + B(a)' },
    { ruleIndex: 1, ruleName: 'Phos', ruleExpression: 'A(b!1,s~U).B(a!1) -> A(b!1,s~P).B(a!1)' },
  ],
  edges: [
    { sourceRuleIndex: 0, targetRuleIndex: 2, activation: 1, inhibition: -1, reasons: ['creates bond'] },
    { sourceRuleIndex: 1, targetRuleIndex: 2, activation: -1, inhibition: 1, reasons: ['breaks bond'] },
  ],
};

describe('InfluenceGraphViewer selection', () => {
  afterEach(() => {
    captured.cy = null;
  });

  it('selects only the tapped direction of a reversible rule', () => {
    render(<InfluenceGraphViewer graphData={GRAPH} />);
    const cy = captured.cy!;
    expect(cy).not.toBeNull();

    act(() => {
      cy.getElementById('rule-0').emit('tap');
    });

    const selected = cy.nodes('.selected').map((n) => n.id());
    expect(selected).toEqual(['rule-0']);
    expect(cy.getElementById('rule-1').hasClass('influence-dimmed')).toBe(true);
    expect(cy.getElementById('influence-1').hasClass('influence-dimmed')).toBe(true);
    expect(cy.getElementById('influence-0').hasClass('influence-dimmed')).toBe(false);
  });
});
