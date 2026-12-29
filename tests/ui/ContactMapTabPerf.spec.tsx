// @vitest-environment jsdom
import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { BNGLModel, SimulationResults } from '../../types';

const mocks = vi.hoisted(() => ({
  buildContactMap: vi.fn(() => ({
    nodes: [{ id: '0', label: 'A', type: 'molecule' as const }],
    edges: [],
  })),
  buildContactMapSnapshots: vi.fn(() => [
    {
      time: 0,
      moleculeAbundance: new Map([['A', 100]]),
      stateFractions: new Map(),
      bondOccupancy: new Map(),
    },
  ]),
  buildRuleOverlays: vi.fn((rules: Array<{ name?: string }>) =>
    rules.map((rule, i) => ({
      ruleIndex: i,
      ruleName: rule.name ?? `Rule ${i + 1}`,
      ruleExpression: 'A() -> B()',
      center: {
        stateChanges: new Set<string>(),
        stateTransitions: [],
        bondsAdded: [],
        bondsRemoved: [],
        moleculesAdded: new Set<string>(),
        moleculesRemoved: new Set<string>(),
      },
      context: {
        testedComponents: new Set<string>(),
        requiredBonds: [],
        testedStates: new Set<string>(),
      },
      productContext: {
        testedComponents: new Set<string>(),
        requiredBonds: [],
        testedStates: new Set<string>(),
      },
    })),
  ),
  buildAtomRuleGraph: vi.fn(() => ({
    nodes: [{ id: 'r0', label: 'R1', type: 'rule' as const }],
    edges: [],
  })),
  exportText: vi.fn(),
  getRegisteredModelSource: vi.fn<(_model: BNGLModel) => string | null>(() => null),
  contactMapViewerMountCount: 0,
  arGraphViewerMountCount: 0,
}));

vi.mock('../../services/visualization/contactMapBuilder', () => ({
  buildContactMap: mocks.buildContactMap,
}));

vi.mock('../../services/visualization/dynamicContactMap', () => ({
  buildContactMapSnapshots: mocks.buildContactMapSnapshots,
}));

vi.mock('../../services/visualization/buildRuleOverlays', () => ({
  buildRuleOverlays: mocks.buildRuleOverlays,
}));

vi.mock('../../services/visualization/arGraphBuilder', () => ({
  buildAtomRuleGraph: mocks.buildAtomRuleGraph,
}));

vi.mock('../../services/bnglService', () => ({
  bnglService: {
    exportText: mocks.exportText,
  },
}));

vi.mock('../../services/modelSourceRegistry', () => ({
  getRegisteredModelSource: mocks.getRegisteredModelSource,
}));

vi.mock('../../components/ContactMapViewer', () => ({
  ContactMapViewer: ({ contactMap }: { contactMap: { nodes: unknown[] } }) => {
    mocks.contactMapViewerMountCount += 1;
    return <div data-testid="cm-viewer-mock" data-nodes={contactMap.nodes.length} />;
  },
}));

vi.mock('../../components/ARGraphViewer', () => ({
  ARGraphViewer: ({ arGraph }: { arGraph: { nodes: unknown[] } }) => {
    mocks.arGraphViewerMountCount += 1;
    return <div data-testid="ar-viewer-mock" data-nodes={arGraph.nodes.length} />;
  },
}));

import { ContactMapTab } from '../../components/tabs/ContactMapTab';
import { RegulatoryTab } from '../../components/tabs/RegulatoryTab';

const MODEL: BNGLModel = {
  parameters: { k: 1 },
  moleculeTypes: [{ name: 'A', components: ['b'] }],
  species: [{ name: 'A(b)', initialConcentration: 100 }],
  observables: [{ type: 'Molecules', name: 'A_tot', pattern: 'A()' }],
  reactionRules: [
    { name: 'R1', reactants: ['A(b)'], products: ['A(b)'], rate: 'k', isBidirectional: false },
    { name: 'R2', reactants: ['A(b)'], products: ['A(b)'], rate: 'k', isBidirectional: false },
  ],
};

const RESULTS: SimulationResults = {
  headers: ['time', 'A_tot'],
  data: [{ time: 0, A_tot: 100 }],
  speciesHeaders: ['A(b)'],
  speciesData: [{ time: 0, 'A(b)': 100 }],
};

describe('ContactMapTab and RegulatoryTab single-layout & lazy overlay performance', () => {
  const originalWorker = globalThis.Worker;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.contactMapViewerMountCount = 0;
    mocks.arGraphViewerMountCount = 0;
    mocks.getRegisteredModelSource.mockReturnValue(null);
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'Worker', {
      configurable: true,
      writable: true,
      value: originalWorker,
    });
  });

  it('defers buildContactMapSnapshots and buildRuleOverlays until Dynamic mode or a Rule Overlay is selected', async () => {
    const { getByLabelText } = render(<ContactMapTab model={MODEL} results={RESULTS} />);

    expect(mocks.buildContactMapSnapshots).not.toHaveBeenCalled();
    expect(mocks.buildRuleOverlays).not.toHaveBeenCalled();

    fireEvent.click(getByLabelText('Dynamic'));
    await waitFor(() => {
      expect(mocks.buildContactMapSnapshots).toHaveBeenCalledTimes(1);
    });

    fireEvent.change(getByLabelText('Rule Overlay'), { target: { value: '1' } });
    await waitFor(() => {
      expect(mocks.buildRuleOverlays).toHaveBeenCalledTimes(1);
    });
    expect(mocks.buildRuleOverlays).toHaveBeenCalledWith([MODEL.reactionRules[1]]);
  });

  it('waits for BNG3 contact map before mounting ContactMapViewer to avoid double layout', async () => {
    Object.defineProperty(globalThis, 'Worker', {
      configurable: true,
      writable: true,
      value: function MockWorker() {},
    });
    mocks.getRegisteredModelSource.mockReturnValue('begin model\nend model');

    let resolveExport!: (value: { text: string }) => void;
    mocks.exportText.mockReturnValue(
      new Promise<{ text: string }>((resolve) => {
        resolveExport = resolve;
      }),
    );

    const { queryByTestId, findByTestId } = render(<ContactMapTab model={MODEL} results={RESULTS} />);

    expect(queryByTestId('cm-viewer-mock')).toBeNull();
    expect(mocks.buildContactMap).not.toHaveBeenCalled();
    expect(mocks.contactMapViewerMountCount).toBe(0);

    resolveExport({
      text: JSON.stringify({
        nodes: [{ id: '0', label: 'A', type: 'molecule' }],
        edges: [],
      }),
    });

    const viewer = await findByTestId('cm-viewer-mock');
    expect(viewer.getAttribute('data-nodes')).toBe('1');
    expect(mocks.contactMapViewerMountCount).toBe(1);
    expect(mocks.buildContactMap).not.toHaveBeenCalled();
  });

  it('waits for BNG3 regulatory graph before mounting ARGraphViewer to avoid double layout', async () => {
    Object.defineProperty(globalThis, 'Worker', {
      configurable: true,
      writable: true,
      value: function MockWorker() {},
    });
    mocks.getRegisteredModelSource.mockReturnValue('begin model\nend model');

    let resolveExport!: (value: { text: string }) => void;
    mocks.exportText.mockReturnValue(
      new Promise<{ text: string }>((resolve) => {
        resolveExport = resolve;
      }),
    );

    const { queryByTestId, findByTestId } = render(<RegulatoryTab model={MODEL} />);

    expect(queryByTestId('ar-viewer-mock')).toBeNull();
    expect(mocks.buildAtomRuleGraph).not.toHaveBeenCalled();
    expect(mocks.arGraphViewerMountCount).toBe(0);

    resolveExport({
      text: JSON.stringify({
        nodes: [{ id: 'r0', label: 'R1', type: 'rule' }],
        edges: [],
      }),
    });

    await waitFor(async () => {
      const viewer = await findByTestId('ar-viewer-mock');
      expect(viewer.getAttribute('data-nodes')).toBe('1');
    });
    expect(mocks.arGraphViewerMountCount).toBe(1);
    expect(mocks.buildAtomRuleGraph).not.toHaveBeenCalled();
  });
});
