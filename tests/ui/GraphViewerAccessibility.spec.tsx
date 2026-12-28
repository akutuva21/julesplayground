// @vitest-environment jsdom
import React from 'react';
import { render, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeAll } from 'vitest';

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

vi.mock('cytoscape', () => {
  const mockLayout = () => ({
    run: vi.fn(),
    on: vi.fn(),
    stop: vi.fn(),
  });
  const mockCollection = () => ({
    removeClass: vi.fn().mockReturnThis(),
    addClass: vi.fn().mockReturnThis(),
    removeStyle: vi.fn().mockReturnThis(),
    style: vi.fn().mockReturnThis(),
    connectedEdges: vi.fn().mockReturnThis(),
    connectedNodes: vi.fn().mockReturnThis(),
    nonempty: () => false,
    forEach: vi.fn(),
  });
  const mockCy = () => ({
    on: vi.fn(),
    off: vi.fn(),
    ready: vi.fn(),
    fit: vi.fn(),
    resize: vi.fn(),
    destroy: vi.fn(),
    destroyed: () => false,
    layout: mockLayout,
    elements: mockCollection,
    nodes: mockCollection,
    edges: mockCollection,
    getElementById: mockCollection,
    style: vi.fn().mockReturnValue({ update: vi.fn() }),
    png: vi.fn().mockReturnValue(new Blob()),
    batch: vi.fn((fn: () => void) => fn()),
  });
  const cytoscape = vi.fn(mockCy) as unknown as {
    (...args: unknown[]): ReturnType<typeof mockCy>;
    use: ReturnType<typeof vi.fn>;
  };
  cytoscape.use = vi.fn();
  return { default: cytoscape };
});

vi.mock('../../services/visualization/cytoscapeLayouts', () => ({
  ensureCytoscapeLayout: vi.fn(async () => {}),
  markCytoscapeLayoutRegistered: vi.fn(),
}));

import { ContactMapViewer } from '../../components/ContactMapViewer';
import { ARGraphViewer } from '../../components/ARGraphViewer';
import { InfluenceGraphViewer, getInfluenceGraphNodeStyles } from '../../components/InfluenceGraphViewer';

describe('Graph viewer layout switcher accessibility', () => {
  it('exposes role="group" and aria-pressed state on ContactMapViewer layout controls', () => {
    const { container } = render(
      <ContactMapViewer
        contactMap={{
          nodes: [{ id: 'mol_A', label: 'A', type: 'molecule' }],
          edges: [],
        }}
      />,
    );

    const group = within(container).getByRole('group', { name: 'Graph layout' });
    const buttons = within(group).getAllByRole('button');
    expect(buttons.length).toBe(7);
    const pressed = buttons.filter((b) => b.getAttribute('aria-pressed') === 'true');
    const unpressed = buttons.filter((b) => b.getAttribute('aria-pressed') === 'false');
    expect(pressed).toHaveLength(1);
    expect(unpressed).toHaveLength(6);
  });

  it('exposes role="group" and aria-pressed state on ARGraphViewer layout controls', () => {
    const { container } = render(
      <ARGraphViewer
        arGraph={{
          nodes: [
            { id: 'r1', label: 'Rule1', type: 'rule' },
            { id: 'a1', label: 'A(b)', type: 'atom' },
          ],
          edges: [{ from: 'r1', to: 'a1', edgeType: 'modifies' }],
        }}
      />,
    );

    const group = within(container).getByRole('group', { name: 'Graph layout' });
    const buttons = within(group).getAllByRole('button');
    expect(buttons.length).toBe(6);
    const pressed = buttons.filter((b) => b.getAttribute('aria-pressed') === 'true');
    expect(pressed).toHaveLength(1);
    expect(buttons.every((b) => b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-pressed') === 'false')).toBe(true);
  });

  it('exposes role="group" and aria-pressed state on InfluenceGraphViewer layout controls', () => {
    const { container } = render(
      <InfluenceGraphViewer
        graphData={{
          nodes: [{ ruleIndex: 0, ruleName: 'R1', ruleExpression: 'A() -> B()' }],
          edges: [],
        }}
      />,
    );

    const group = within(container).getByRole('group', { name: 'Graph layout' });
    const buttons = within(group).getAllByRole('button');
    expect(buttons.length).toBe(7);
    const pressed = buttons.filter((b) => b.getAttribute('aria-pressed') === 'true');
    expect(pressed).toHaveLength(1);
    expect(buttons.every((b) => b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-pressed') === 'false')).toBe(true);
  });

  it('avoids deprecated Cytoscape "label" width/height in InfluenceGraphViewer node styles', () => {
    for (const isDark of [false, true]) {
      const nodeRule = getInfluenceGraphNodeStyles(isDark);
      const style = nodeRule.style as Record<string, unknown>;
      expect(style.width).not.toBe('label');
      expect(style.height).not.toBe('label');
      expect(typeof style.width).toBe('function');
      expect(typeof style.height).toBe('function');
      const fakeEle = { data: () => 'Bind_A_B' };
      expect((style.width as (e: typeof fakeEle) => number)(fakeEle)).toBeGreaterThanOrEqual(56);
      expect((style.height as (e: typeof fakeEle) => number)(fakeEle)).toBeGreaterThanOrEqual(32);
    }
  });
});
