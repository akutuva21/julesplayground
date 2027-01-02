// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import type { BNGLModel } from '../../types';
import { bnglService } from '../../services/bnglService';
import { SobolSensitivityTab } from '../../components/tabs/SobolSensitivityTab';
import { BifurcationTab } from '../../components/tabs/BifurcationTab';
import { FIMTab } from '../../components/tabs/FIMTab';
import { ExampleGalleryModal } from '../../components/ExampleGalleryModal';

vi.mock('../../services/modelCatalog', () => ({
  loadModelCatalog: vi.fn(async () => ({
    examples: [
      {
        id: 'fceri_gamma2',
        name: 'Mitra 2019',
        description: 'FcεRI receptor signaling model',
        path: 'Published/Mitra2019/fceri_gamma2.bngl',
        tags: ['signaling'],
        category: 'published',
        visible: true,
        bng2Compatible: true,
      },
      {
        id: 'egfr_nf',
        name: 'Mitra 2019',
        description: 'EGFR network-free model',
        path: 'Published/Mitra2019/egfr_nf.bngl',
        tags: ['nfsim'],
        category: 'published',
        visible: true,
        bng2Compatible: true,
      },
    ],
    visibleExamples: [],
    categories: [
      {
        id: 'published',
        name: 'Published Models',
        description: 'Published RuleHub models',
        models: [
          {
            id: 'fceri_gamma2',
            name: 'Mitra 2019',
            description: 'FcεRI receptor signaling model',
            path: 'Published/Mitra2019/fceri_gamma2.bngl',
            tags: ['signaling'],
            category: 'published',
            visible: true,
            bng2Compatible: true,
          },
          {
            id: 'egfr_nf',
            name: 'Mitra 2019',
            description: 'EGFR network-free model',
            path: 'Published/Mitra2019/egfr_nf.bngl',
            tags: ['nfsim'],
            category: 'published',
            visible: true,
            bng2Compatible: true,
          },
        ],
      },
    ],
    defaultModelId: 'fceri_gamma2',
  })),
}));

vi.mock('../../services/bioModelsImport', () => ({
  fetchBioModelsSbml: vi.fn(async () => {
    throw new Error('Network unavailable in unit test');
  }),
}));

vi.mock('../../components/SemanticSearchInput', () => ({
  SemanticSearchInput: ({ onResults, onQueryChange }: {
    onResults: (r: Array<{ id: string; filename: string; path: string; category: string; preview: string; score: number }>) => void;
    onQueryChange?: (q: string) => void;
  }) => (
    <button
      type="button"
      data-testid="mock-semantic-search"
      onClick={() => {
        onQueryChange?.('signaling');
        onResults([
          { id: 'fceri_gamma2', filename: 'fceri_gamma2.bngl', path: 'Published/Mitra2019/fceri_gamma2.bngl', category: 'published', preview: '', score: 0.9 },
        ]);
      }}
    >
      Trigger semantic search
    </button>
  ),
}));

vi.mock('../../components/BioModelsSearch', () => ({
  BioModelsSearch: ({ onImportById }: { onImportById: (id: string) => Promise<void> }) => (
    <button type="button" onClick={() => void onImportById('BIOMD0000000001')}>
      Import BIOMD0000000001
    </button>
  ),
}));

const SAMPLE_MODEL: BNGLModel = {
  name: 'AB_model',
  parameters: { kf: 1.0, kr: 0.2 },
  moleculeTypes: [{ name: 'A', components: [] }, { name: 'B', components: [] }],
  species: [{ name: 'A()', initialConcentration: 10 }],
  observables: [{ type: 'Molecules', name: 'A_obs', pattern: 'A()' }],
  reactions: [],
  reactionRules: [
    { name: 'R1', reactants: ['A()'], products: ['B()'], rate: 'kf', reverseRate: 'kr', isBidirectional: true },
  ],
  simulationOptions: { t_end: 10, n_steps: 50, method: 'ode' },
};

const withFakeWorker = async (fn: () => Promise<void>) => {
  const originalWorker = globalThis.Worker;
  Object.defineProperty(globalThis, 'Worker', {
    value: class FakeWorker {},
    configurable: true,
  });
  try {
    await fn();
  } finally {
    Object.defineProperty(globalThis, 'Worker', {
      value: originalWorker,
      configurable: true,
    });
  }
};

describe('Perf & UX/a11y regressions (2027-01-02)', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('lazy-loads SobolResultsView with WCAG AA contrast classes after Sobol analysis completes', async () => {
    vi.spyOn(bnglService, 'analyze').mockResolvedValue({
      result: {
        totalEvaluations: 256,
        outputVariance: 1.25,
        s1: [0.65, 0.25],
        sT: [0.72, 0.31],
      },
      warnings: [],
    });

    await withFakeWorker(async () => {
      render(<SobolSensitivityTab model={SAMPLE_MODEL} bnglText="begin model\nend model" />);
      expect(screen.queryByRole('heading', { name: /Sobol Indices/i })).not.toBeInTheDocument();

      fireEvent.click(screen.getAllByRole('button', { name: /Start Analysis/i })[0]);

      const heading = await screen.findByRole('heading', { name: /Sobol Indices/i });
      expect(heading).toBeInTheDocument();
      const obsLabel = screen.getByText(/A_obs at t = 10/i);
      expect(obsLabel.className).toContain('text-amber-800');
      expect(obsLabel.className).not.toContain('text-amber-600');

      const evalBadge = screen.getByText(/256 evaluations/i);
      expect(evalBadge.className).toContain('text-slate-700');
      expect(evalBadge.className).not.toContain('text-slate-500');
    });
  });

  it('lazy-loads BifurcationResultsView with accessible bifurcation attribution and export control', async () => {
    vi.spyOn(bnglService, 'analyze').mockImplementation(async (kind) => {
      if (kind === 'conservation_laws') {
        return { result: { numLaws: 0 }, warnings: [] };
      }
      return {
        result: {
          parameterName: 'kf',
          hasBistability: false,
          hasHopf: false,
          hasSaddleNode: true,
          bifurcations: [{ type: 'saddle-node', paramValue: 2.5 }],
        },
        warnings: [],
      };
    });
    vi.spyOn(bnglService, 'parameterScan').mockResolvedValue({
      mode: 'one_phase',
      observableNames: ['A_obs'],
      oneD: {
        parameterName: 'kf',
        values: [
          { parameterValue: 0.1, observables: { A_obs: 1.2 } },
          { parameterValue: 2.5, observables: { A_obs: 4.8 } },
          { parameterValue: 5.0, observables: { A_obs: 9.1 } },
        ],
      },
    } as Awaited<ReturnType<typeof bnglService.parameterScan>>);

    await withFakeWorker(async () => {
      render(
        <BifurcationTab
          model={SAMPLE_MODEL}
          results={null}
          onSimulate={vi.fn()}
          onCancelSimulation={vi.fn()}
          isSimulating={false}
          bnglText="begin model\nend model"
        />,
      );

      expect(screen.queryByRole('heading', { name: /Bifurcation Diagram/i })).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Run Continuation/i }));

      expect(await screen.findByRole('heading', { name: /Bifurcation Diagram — kf/i })).toBeInTheDocument();
      const bifChip = screen.getByRole('button', { name: /saddle-node/i });
      fireEvent.click(bifChip);
      expect(await screen.findByRole('heading', { name: /Bifurcation Attribution/i })).toBeInTheDocument();
    });
  });

  it('lazy-loads FIMResultsView with accessible identifiability badge contrast classes', async () => {
    vi.spyOn(bnglService, 'analyze').mockResolvedValue({
      result: {
        parameterNames: ['kf', 'kr'],
        rank: 1,
        conditionNumber: 12.3,
        determinant: 0.0,
        eigenvalues: [4.2, 0.0],
        paramStdErrors: [0.05, Number.NaN],
        unidentifiableParameters: ['kr'],
        nullspaceDim: 1,
      },
      warnings: [],
    });

    await withFakeWorker(async () => {
      render(<FIMTab model={SAMPLE_MODEL} bnglText="begin model\nend model" />);
      expect(screen.queryByRole('heading', { name: /BNG3 FIM Results/i })).not.toBeInTheDocument();

      fireEvent.click(screen.getAllByRole('button', { name: /Run Local Sensitivity Analysis/i })[0]);

      expect(await screen.findByRole('heading', { name: /BNG3 FIM Results/i })).toBeInTheDocument();
      const yesBadge = screen.getByText('✓ Yes');
      const noBadge = screen.getByText('✗ No');
      expect(yesBadge.className).toContain('text-green-700');
      expect(yesBadge.className).toContain('dark:text-green-300');
      expect(noBadge.className).toContain('text-red-700');
      expect(noBadge.className).toContain('dark:text-red-300');
    });
  });

  it('aligns ExampleGalleryModal accessible names with visible labels (WCAG 2.5.3) and lazy-loads BioModels panel', async () => {
    render(<ExampleGalleryModal isOpen={true} onClose={vi.fn()} onSelect={vi.fn()} />);

    const loadButtons = await screen.findAllByRole('button', { name: /Load Model: Mitra 2019/i });
    expect(loadButtons).toHaveLength(2);
    for (const btn of loadButtons) {
      expect(btn.textContent?.trim()).toBe('Load Model');
      expect(btn.getAttribute('aria-label')?.toLowerCase()).toContain('load model');
    }

    const catButton = screen.getByRole('button', { name: /Published Models \(2\)/i });
    expect(catButton).toHaveAttribute('type', 'button');
    expect(catButton).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByTestId('mock-semantic-search'));
    const clearBtn = await screen.findByRole('button', { name: /Clear & browse categories/i });
    expect(clearBtn).toHaveAttribute('type', 'button');
    expect(clearBtn.getAttribute('aria-label')?.toLowerCase()).toContain('clear & browse categories');

    // Switch to BioModels Repository tab -> lazily mounts BioModels panel and surfaces alert on error
    fireEvent.click(screen.getByRole('tab', { name: /BioModels Repository/i }));
    const importBtn = await screen.findByRole('button', { name: /Import BIOMD0000000001/i });
    fireEvent.click(importBtn);
    await waitFor(() => {
      const alert = screen.getByRole('alert');
      expect(alert).toHaveTextContent(/Network unavailable in unit test/i);
      expect(alert.className).toContain('text-red-700');
    });
  });
});
