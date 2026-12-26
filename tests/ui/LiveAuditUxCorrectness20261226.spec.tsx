/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import {
  ExampleGalleryModal,
  filterGalleryModels,
  MIN_SEMANTIC_SIMILARITY_SCORE,
} from '../../components/ExampleGalleryModal';
import { SemanticSearchInput } from '../../components/SemanticSearchInput';
import {
  ExpressionInputPanel,
  parseCustomExpressionLine,
} from '../../components/ExpressionInputPanel';
import { SobolSensitivityTab } from '../../components/tabs/SobolSensitivityTab';
import { RulesTab } from '../../components/tabs/RulesTab';
import { loadModelCatalog, type CatalogExample } from '../../services/modelCatalog';
import { semanticSearch } from '../../services/semanticSearch';
import { bnglService } from '../../services/bnglService';
import type { BNGLModel } from '../../types';

vi.mock('../../services/modelCatalog', () => ({
  loadModelCatalog: vi.fn(),
}));

vi.mock('../../services/modelLoader', () => ({
  getManifestDebugInfo: vi.fn(() => ({ candidates: [], resolved: null })),
  loadModelCode: vi.fn(async () => 'begin model\nend model'),
}));

vi.mock('../../services/semanticSearch', () => ({
  semanticSearch: vi.fn(),
  preloadEmbeddingModel: vi.fn(),
}));

vi.mock('../../components/BioModelsSearch', () => ({
  BioModelsSearch: () => null,
}));

vi.mock('../../services/bnglService', () => ({
  bnglService: {
    analyze: vi.fn(),
  },
}));

const MOCK_EXAMPLES: CatalogExample[] = [
  {
    id: 'mitra_2019',
    name: 'Mitra 2019',
    description: 'Unrelated first published model',
    tags: ['published'],
    category: 'Published',
    visible: true,
    bng2Compatible: true,
  },
  {
    id: 'kocieniewski_2012',
    name: 'Kocieniewski 2012',
    description: 'MAPK cascade phosphorylation model',
    tags: ['mapk', 'cascade'],
    category: 'Published',
    visible: true,
    bng2Compatible: true,
  },
  {
    id: 'brusselator',
    name: 'Brusselator',
    description: 'Classic chemical oscillator',
    tags: ['oscillator'],
    category: 'Examples',
    visible: true,
    bng2Compatible: true,
  },
];

describe('ExampleGalleryModal & SemanticSearchInput instant filtering and stale-race guard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(loadModelCatalog).mockResolvedValue({
      examples: MOCK_EXAMPLES,
      categories: [
        {
          id: 'Published',
          name: 'Published Models',
          description: 'Published models',
          models: [MOCK_EXAMPLES[0], MOCK_EXAMPLES[1]],
        },
        {
          id: 'Examples',
          name: 'Example Models',
          description: 'Examples',
          models: [MOCK_EXAMPLES[2]],
        },
      ],
      defaultModelId: 'mitra_2019',
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('filters gallery immediately on typing before AI search finishes and ranks keyword hits ahead of weak semantic hits', () => {
    const immediate = filterGalleryModels(MOCK_EXAMPLES, {
      semanticQuery: 'Kocieniewski',
      semanticResults: null,
      searchTerm: '',
      currentCategoryModels: [MOCK_EXAMPLES[0], MOCK_EXAMPLES[1]],
    });
    expect(immediate.map((m) => m.id)).toEqual(['kocieniewski_2012']);

    const merged = filterGalleryModels(MOCK_EXAMPLES, {
      semanticQuery: 'Kocieniewski',
      semanticResults: [
        {
          id: 'brusselator',
          filename: 'brusselator.bngl',
          path: 'Examples/brusselator.bngl',
          category: 'Examples',
          preview: 'oscillator',
          score: MIN_SEMANTIC_SIMILARITY_SCORE + 0.1,
        },
      ],
      searchTerm: '',
      currentCategoryModels: [MOCK_EXAMPLES[0], MOCK_EXAMPLES[1]],
    });
    expect(merged.map((m) => m.id)).toEqual(['kocieniewski_2012', 'brusselator']);
  });

  it('immediately narrows visible cards in ExampleGalleryModal while semanticSearch is still pending', async () => {
    // Keep semanticSearch pending indefinitely to simulate slow AI model download
    vi.mocked(semanticSearch).mockImplementation(() => new Promise(() => {}));

    render(<ExampleGalleryModal isOpen={true} onClose={vi.fn()} onSelect={vi.fn()} />);
    await screen.findByRole('heading', { name: 'Mitra 2019' });

    const searchInput = screen.getByLabelText('Semantic search');
    fireEvent.change(searchInput, { target: { value: 'Kocieniewski' } });

    expect(screen.getByRole('heading', { name: 'Kocieniewski 2012' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Mitra 2019' })).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: 'xyzzy_no_such_model_999' } });
    expect(screen.queryByRole('heading', { name: 'Mitra 2019' })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/No models match "xyzzy_no_such_model_999"/i);
  });

  it('ignores stale in-flight semanticSearch responses after clearing or changing the query', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let resolveFirst!: (value: Array<{ id: string; filename: string; path: string; category: string; preview: string; score: number }>) => void;
    vi.mocked(semanticSearch).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFirst = resolve;
        }),
    );

    const onResults = vi.fn();
    render(
      <SemanticSearchInput
        onResults={onResults}
        onSearchStart={vi.fn()}
        onSearchEnd={vi.fn()}
      />,
    );

    const input = screen.getByLabelText('Semantic search');
    fireEvent.change(input, { target: { value: 'mapk' } });
    vi.advanceTimersByTime(300);

    await waitFor(() => expect(semanticSearch).toHaveBeenCalledWith('mapk', 20));
    onResults.mockClear();

    // Clear search before the first request resolves
    fireEvent.click(screen.getByTitle('Clear search'));
    expect(onResults).toHaveBeenCalledWith([]);
    onResults.mockClear();

    // Late resolution from the stale "mapk" query must be ignored
    await act(async () => {
      resolveFirst([
        { id: 'kocieniewski_2012', filename: 'kocieniewski_2012.bngl', path: 'Published/kocieniewski_2012.bngl', category: 'Published', preview: '', score: 0.9 },
      ]);
      await Promise.resolve();
    });
    expect(onResults).not.toHaveBeenCalled();
  });
});

describe('ExpressionInputPanel comparison operators, duplicate protection, and probe points', () => {
  it('parses Name = Expression assignments without splitting >=, <=, ==, !=, or if()', () => {
    expect(parseCustomExpressionLine('Total = A + B', '')).toEqual({
      name: 'Total',
      expression: 'A + B',
    });
    expect(parseCustomExpressionLine('A >= 50', 'HighA')).toEqual({
      name: 'HighA',
      expression: 'A >= 50',
    });
    expect(parseCustomExpressionLine('if(A <= 10, B, 0)', 'Cond')).toEqual({
      name: 'Cond',
      expression: 'if(A <= 10, B, 0)',
    });
    expect(parseCustomExpressionLine('A == B', 'EqAB')).toEqual({
      name: 'EqAB',
      expression: 'A == B',
    });
  });

  it('preserves comparison formulas, rejects observable/duplicate name collisions, and accepts 1 / (A - B)', async () => {
    const onChange = vi.fn();
    render(
      <ExpressionInputPanel
        expressions={[{ id: 'e1', name: 'Existing', expression: 'A + B', color: '#000', type: 'math' }]}
        onExpressionsChange={onChange}
        observableNames={['A', 'B']}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Toggle custom expressions panel/i }));
    const nameInput = screen.getByLabelText('Expression name');
    const formulaInput = screen.getByLabelText('Expression pattern or formula');
    const addButton = screen.getByRole('button', { name: /^Add$/i });

    // 1. Comparison formula must NOT be corrupted into name "A >", expr "50"
    fireEvent.change(nameInput, { target: { value: 'HighA' } });
    fireEvent.change(formulaInput, { target: { value: 'A >= 50' } });
    fireEvent.click(addButton);
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    expect(onChange.mock.calls[0][0].at(-1)).toMatchObject({
      name: 'HighA',
      expression: 'A >= 50',
    });
    onChange.mockClear();

    // 2. Colliding with existing observable "A" must be rejected
    fireEvent.change(nameInput, { target: { value: 'A' } });
    fireEvent.change(formulaInput, { target: { value: 'A + B' } });
    fireEvent.click(addButton);
    expect(await screen.findByRole('alert')).toHaveTextContent(/already used by a model observable/i);
    expect(onChange).not.toHaveBeenCalled();

    // 3. Colliding with an existing custom expression name must be rejected
    fireEvent.change(nameInput, { target: { value: 'Existing' } });
    fireEvent.change(formulaInput, { target: { value: '2 * A' } });
    fireEvent.click(addButton);
    expect(await screen.findByRole('alert')).toHaveTextContent(/already exists/i);
    expect(onChange).not.toHaveBeenCalled();

    // 4. Valid formula 1 / (A - B) must pass validation (no false all-ones singularity)
    fireEvent.change(nameInput, { target: { value: 'InvDiff' } });
    fireEvent.change(formulaInput, { target: { value: '1 / (A - B)' } });
    fireEvent.click(addButton);
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    expect(onChange.mock.calls[0][0].at(-1)).toMatchObject({
      name: 'InvDiff',
      expression: '1 / (A - B)',
    });
  });
});

describe('SobolSensitivityTab disabled guards, 0-observable handling, and stale-settings notice', () => {
  const baseModel: BNGLModel = {
    name: 'ab_test',
    parameters: { k1: 0.5, k2: 1.0 },
    moleculeTypes: [{ name: 'A', components: [] }],
    species: [{ name: 'A()', initialConcentration: 100 }],
    observables: [
      { name: 'A_obs', pattern: 'A()', type: 'molecules' },
      { name: 'B_obs', pattern: 'B()', type: 'molecules' },
    ],
    reactions: [],
    reactionRules: [{ name: 'R1', reactants: ['A()'], products: ['0'], rate: 'k1', isBidirectional: false }],
    simulationOptions: { t_end: 10, n_steps: 20 },
  };

  it('disables both Start Analysis buttons with tooltips and inline alert when 0 parameters or 0 observables exist', () => {
    const { rerender } = render(<SobolSensitivityTab model={baseModel} bnglText="begin model\nend model" />);

    // Clear all parameters -> both buttons disabled with tooltips AND inline alert
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    const buttonsZeroParams = screen.getAllByRole('button', { name: /Start Analysis/i });
    expect(buttonsZeroParams).toHaveLength(2);
    for (const btn of buttonsZeroParams) {
      expect(btn).toBeDisabled();
      expect(btn.getAttribute('title')).toMatch(/Select at least one parameter/i);
    }
    expect(screen.getByRole('alert')).toHaveTextContent(/Select at least one parameter/i);

    // Model with 0 observables -> both buttons disabled + Focus Observable shows empty option
    const noObsModel: BNGLModel = { ...baseModel, observables: [] };
    rerender(<SobolSensitivityTab model={noObsModel} bnglText="begin model\nend model" />);
    const buttonsNoObs = screen.getAllByRole('button', { name: /Start Analysis/i });
    for (const btn of buttonsNoObs) {
      expect(btn).toBeDisabled();
      expect(btn.getAttribute('title')).toMatch(/Add at least one observable/i);
    }
    expect(screen.getByRole('alert')).toHaveTextContent(/Add at least one observable/i);
    expect(screen.getByLabelText('Focus Observable')).toBeDisabled();
  });

  it('shows a settings-changed status banner when focus observable changes after a completed Sobol run', async () => {
    vi.mocked(bnglService.analyze).mockResolvedValue({
      result: {
        totalEvaluations: 1024,
        outputVariance: 12.5,
        s1: [0.6, 0.3],
        sT: [0.7, 0.4],
      },
    } as never);

    // Ensure Worker check passes in jsdom
    const origWorker = globalThis.Worker;
    (globalThis as unknown as { Worker: unknown }).Worker = class {};
    try {
      render(<SobolSensitivityTab model={baseModel} bnglText="begin model\nend model" />);
      fireEvent.click(screen.getAllByRole('button', { name: /Start Analysis/i })[0]);
      await screen.findByText(/First-Order Analysis/i);

      fireEvent.change(screen.getByLabelText('Focus Observable'), { target: { value: 'B_obs' } });
      expect(screen.getByRole('status')).toHaveTextContent(/Settings changed since the last run/i);
    } finally {
      (globalThis as unknown as { Worker: unknown }).Worker = origWorker;
    }
  });
});

describe('RulesTab default rule selection', () => {
  const rulesModel: BNGLModel = {
    name: 'two_rules',
    parameters: { kf: 0.1 },
    moleculeTypes: [{ name: 'A', components: ['b'] }, { name: 'B', components: ['a'] }],
    species: [
      { name: 'A(b)', initialConcentration: 100 },
      { name: 'B(a)', initialConcentration: 100 },
    ],
    observables: [{ name: 'Bound', pattern: 'A(b!1).B(a!1)', type: 'molecules' }],
    reactions: [],
    reactionRules: [
      { name: 'Bind', reactants: ['A(b)', 'B(a)'], products: ['A(b!1).B(a!1)'], rate: 'kf', isBidirectional: false },
      { name: 'Unbind', reactants: ['A(b!1).B(a!1)'], products: ['A(b)', 'B(a)'], rate: 'kf', isBidirectional: false },
    ],
  };

  it('auto-selects the first rule when selectedRuleId is null or stale instead of rendering a blank placeholder', () => {
    const { rerender } = render(<RulesTab model={rulesModel} results={null} selectedRuleId={null} />);
    expect(screen.getByRole('heading', { name: 'Bind' })).toBeInTheDocument();
    expect((screen.getByLabelText('Rule:') as HTMLSelectElement).value).toBe('Bind');

    // Stale rule ID from a previously loaded model also falls back to first rule
    rerender(<RulesTab model={rulesModel} results={null} selectedRuleId="OldModelRule_99" />);
    expect(screen.getByRole('heading', { name: 'Bind' })).toBeInTheDocument();
  });
});
