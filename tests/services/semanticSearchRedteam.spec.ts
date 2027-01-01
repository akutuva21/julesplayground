import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  semanticSearch,
  isSemanticSearchReady,
  resetSemanticSearchState,
  _internalState,
} from '../../services/semanticSearch';

const mockLoadTransformersPipeline = vi.fn();
vi.mock('@/src/utils/transformersLoader', () => ({
  loadTransformersPipeline: () => mockLoadTransformersPipeline(),
}));

const mockIndex = {
  version: 1,
  model: 'all-MiniLM-L6-v2',
  dimensions: 3,
  count: 3,
  generated: '2026-01-01',
  models: [
    { id: 'm_bad', filename: 'bad.bngl', path: '/bad', category: 'test', preview: 'bad', embedding: [Number.NaN, 0, 0] },
    { id: 'm_x', filename: 'x.bngl', path: '/x', category: 'test', preview: 'x', embedding: [1, 0, 0] },
    { id: 'm_y', filename: 'y.bngl', path: '/y', category: 'test', preview: 'y', embedding: [0, 1, 0] },
  ],
};

describe('semanticSearch red-team regressions', () => {
  beforeEach(() => {
    resetSemanticSearchState();
    vi.resetAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('clears stale loadError when a retry succeeds so concurrent waiting callers resolve instead of rejecting', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => mockIndex,
    } as Response);

    // 1. Transient failure populates loadError.
    mockLoadTransformersPipeline.mockRejectedValueOnce(new Error('Transient CDN outage'));
    await expect(semanticSearch('find X')).rejects.toThrow('Transient CDN outage');

    // 2. Subsequent retry succeeds while a second concurrent caller awaits the same load.
    let resolveRetry!: (factory: () => Promise<(q: string) => Promise<{ data: Float32Array }>>) => void;
    mockLoadTransformersPipeline.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRetry = resolve;
      }),
    );

    const p1 = semanticSearch('find X');
    await new Promise((r) => setTimeout(r, 0));
    const p2 = semanticSearch('find Y');

    resolveRetry(async () => async (q: string) => ({
      data: new Float32Array(q === 'find X' ? [1, 0, 0] : [0, 1, 0]),
    }));

    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1[0].id).toBe('m_x');
    expect(r2[0].id).toBe('m_y');
  });

  it('deduplicates concurrent embeddings-index fetches', async () => {
    let resolveFetch!: (res: Response) => void;
    const fetchSpy = vi.spyOn(global, 'fetch').mockReturnValue(
      new Promise<Response>((resolve) => {
        resolveFetch = resolve;
      }),
    );

    const ready1 = isSemanticSearchReady();
    const ready2 = isSemanticSearchReady();

    resolveFetch({
      ok: true,
      json: async () => mockIndex,
    } as Response);

    expect(await Promise.all([ready1, ready2])).toEqual([true, true]);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('returns an empty array for zero or negative topK instead of slicing from the end', async () => {
    _internalState.embedder = async () => ({ data: new Float32Array([1, 0, 0]) });
    _internalState.embeddingsIndex = mockIndex;

    expect(await semanticSearch('find X', 0)).toEqual([]);
    expect(await semanticSearch('find X', -1)).toEqual([]);
    expect(await semanticSearch('find X', Number.NaN)).toEqual([]);
  });

  it('does not let NaN similarity scores corrupt result ordering', async () => {
    _internalState.embedder = async () => ({ data: new Float32Array([1, 0, 0]) });
    _internalState.embeddingsIndex = mockIndex;

    const results = await semanticSearch('find X', 3);
    expect(results[0].id).toBe('m_x');
    expect(results.every((r) => Number.isFinite(r.score))).toBe(true);
  });
});
