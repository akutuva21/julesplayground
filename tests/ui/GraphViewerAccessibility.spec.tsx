// @vitest-environment jsdom
import React from 'react';
import { render, within, waitFor } from '@testing-library/react';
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

const cyTracker = vi.hoisted(() => ({
  styleCalls: [] as unknown[][],
  updateCalls: 0,
  instanceCount: 0,
}));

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
  const mockCy = () => {
    cyTracker.instanceCount += 1;
    return {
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
      style: vi.fn((...args: unknown[]) => {
        cyTracker.styleCalls.push(args);
        return {
          update: vi.fn(() => {
            cyTracker.updateCalls += 1;
          }),
        };
      }),
      png: vi.fn().mockReturnValue(new Blob()),
      batch: vi.fn((fn: () => void) => fn()),
    };
  };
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

import { readFileSync } from 'fs';
import { resolve } from 'path';
import { ContactMapViewer } from '../../components/ContactMapViewer';
import { ARGraphViewer, getARGraphStyles } from '../../components/ARGraphViewer';
import {
  InfluenceGraphViewer,
  getInfluenceGraphNodeStyles,
  getInfluenceGraphStyles,
} from '../../components/InfluenceGraphViewer';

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

  it('restyles ARGraphViewer in place on live light/dark toggle and uses accessible legend badges', async () => {
    document.documentElement.classList.remove('dark');
    cyTracker.styleCalls.length = 0;
    cyTracker.updateCalls = 0;
    cyTracker.instanceCount = 0;

    const { container, unmount } = render(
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

    expect(cyTracker.instanceCount).toBe(1);
    const arrowSpans = Array.from(container.querySelectorAll('span')).filter((el) => el.textContent === '→');
    expect(arrowSpans).toHaveLength(2);
    expect(arrowSpans[0].className).toContain('bg-slate-900');
    expect(arrowSpans[0].className).toContain('dark:bg-slate-200');
    expect(arrowSpans[1].className).toContain('bg-slate-600');
    expect(arrowSpans.every((el) => el.getAttribute('aria-hidden') === 'true')).toBe(true);

    document.documentElement.classList.add('dark');
    try {
      await waitFor(() => {
        expect(cyTracker.updateCalls).toBeGreaterThanOrEqual(1);
      });
      // Must restyle in place without destroying/recreating Cytoscape
      expect(cyTracker.instanceCount).toBe(1);
      const lastStyles = cyTracker.styleCalls.at(-1)?.[0] as Array<{ selector?: string; style?: Record<string, unknown> }>;
      const darkNode = lastStyles?.find((s) => s.selector === 'node');
      expect(darkNode?.style?.color).toBe('#ffffff');
    } finally {
      document.documentElement.classList.remove('dark');
      unmount();
    }

    const lightNode = getARGraphStyles(false).find((s) => s.selector === 'node');
    const darkNode = getARGraphStyles(true).find((s) => s.selector === 'node');
    expect((lightNode?.style as Record<string, unknown>)?.color).toBe('#0f172a');
    expect((darkNode?.style as Record<string, unknown>)?.color).toBe('#ffffff');
  });

  it('restyles InfluenceGraphViewer in place on live theme toggle and aligns Clear selection accessible name', async () => {
    localStorage.setItem('theme', 'light');
    document.documentElement.classList.remove('dark');
    document.documentElement.classList.add('light');
    cyTracker.styleCalls.length = 0;
    cyTracker.updateCalls = 0;
    cyTracker.instanceCount = 0;

    const { unmount } = render(
      <InfluenceGraphViewer
        graphData={{
          nodes: [{ ruleIndex: 0, ruleName: 'R1', ruleExpression: 'A() -> B()' }],
          edges: [],
        }}
      />,
    );

    expect(cyTracker.instanceCount).toBe(1);

    document.documentElement.classList.remove('light');
    document.documentElement.classList.add('dark');
    try {
      await waitFor(() => {
        expect(cyTracker.updateCalls).toBeGreaterThanOrEqual(1);
      });
      // Must restyle in place without destroying/recreating Cytoscape
      expect(cyTracker.instanceCount).toBe(1);
      const lastStyles = cyTracker.styleCalls.at(-1)?.[0] as Array<{ selector?: string; style?: Record<string, unknown> }>;
      const darkNode = lastStyles?.find((s) => s.selector === 'node');
      expect(darkNode?.style?.['background-color']).toBe('#334155');
      expect(darkNode?.style?.color).toBe('#e2e8f0');
    } finally {
      document.documentElement.classList.remove('dark');
      localStorage.removeItem('theme');
      unmount();
    }

    const lightNode = getInfluenceGraphStyles(false).find((s) => s.selector === 'node');
    const darkNode = getInfluenceGraphStyles(true).find((s) => s.selector === 'node');
    expect((lightNode?.style as Record<string, unknown>)?.['background-color']).toBe('#f1f5f9');
    expect((darkNode?.style as Record<string, unknown>)?.['background-color']).toBe('#334155');

    const viewerSource = readFileSync(resolve(process.cwd(), 'components/InfluenceGraphViewer.tsx'), 'utf8');
    expect(viewerSource).toContain('aria-label="Clear selection of rule node"');
    expect(viewerSource).not.toContain('aria-label="Clear node selection"');
  });
});
