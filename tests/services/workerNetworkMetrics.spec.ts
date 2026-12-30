import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { IgraphAnalysisResult } from '../../types';

describe('bnglWorker analyse_network per-node centrality and community metrics', () => {
  let mockPostMessage: ReturnType<typeof vi.fn>;
  let mockAddEventListener: ReturnType<typeof vi.fn>;
  let messageListener: (event: unknown) => Promise<void>;

  beforeEach(async () => {
    vi.resetModules();
    mockPostMessage = vi.fn();
    mockAddEventListener = vi.fn();
    (globalThis as any).self = {
      postMessage: mockPostMessage,
      addEventListener: mockAddEventListener,
      location: { origin: '' },
    };
    await import('../../services/bnglWorker');
    const call = mockAddEventListener.mock.calls.find((c) => c[0] === 'message');
    if (!call) throw new Error('Worker did not register a message listener');
    messageListener = call[1];
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    delete (globalThis as any).self;
  });

  async function runAnalyseNetwork(id: number, payload: unknown): Promise<IgraphAnalysisResult> {
    await messageListener({ origin: '', data: { id, type: 'analyse_network', payload } });
    await vi.waitFor(
      () => {
        const hit = mockPostMessage.mock.calls.find(([res]) => res?.id === id && res?.type !== 'progress');
        if (!hit) throw new Error(`Waiting for analyse_network response id=${id}`);
      },
      { timeout: 10_000 },
    );
    const resp = mockPostMessage.mock.calls.find(([res]) => res?.id === id && res?.type !== 'progress')![0];
    expect(resp.type).toBe('analyse_network_success');
    return resp.payload as IgraphAnalysisResult;
  }

  it('forwards betweenness, closeness, pagerank, localClustering, and communityIds from bng3_interchange', async () => {
    // Undirected triangle (0-1-2) with a tail (2-3):
    // Node 2 is the sole bridge to node 3 -> betweenness = 2/3, closeness = 1.0, localClustering = 1/3.
    const res = await runAnalyseNetwork(1, {
      graphType: 'contact',
      directed: false,
      nodeLabels: ['A', 'B', 'C', 'D'],
      edges: [
        { from: 0, to: 1 },
        { from: 1, to: 2 },
        { from: 2, to: 0 },
        { from: 2, to: 3 },
      ],
    });

    expect(res.betweenness).toHaveLength(4);
    expect(res.closeness).toHaveLength(4);
    expect(res.pagerank).toHaveLength(4);
    expect(res.localClustering).toHaveLength(4);
    expect(res.communityIds).toHaveLength(4);

    // Bridge node C (index 2) has strictly highest betweenness and closeness
    expect(res.betweenness[2]).toBeCloseTo(2 / 3, 5);
    expect(res.betweenness[0]).toBeCloseTo(0, 5);
    expect(res.betweenness[3]).toBeCloseTo(0, 5);
    expect(res.closeness[2]).toBeCloseTo(1, 5);
    expect(res.localClustering[0]).toBeCloseTo(1, 5);
    expect(res.localClustering[2]).toBeCloseTo(1 / 3, 5);
    expect(res.pagerank.reduce((sum, v) => sum + v, 0)).toBeCloseTo(1, 4);
    expect(res.pagerank[2]).toBeGreaterThan(res.pagerank[3]);
  });

  it('preserves distinct community assignments on disconnected components', async () => {
    const res = await runAnalyseNetwork(2, {
      graphType: 'contact',
      directed: false,
      nodeLabels: ['A', 'B', 'C', 'D'],
      edges: [
        { from: 0, to: 1 },
        { from: 2, to: 3 },
      ],
    });

    expect(res.components).toBe(2);
    expect(res.isConnected).toBe(false);
    expect(res.communityCount).toBe(2);
    expect(res.communityIds).toHaveLength(4);
    expect(res.communityIds[0]).toBe(res.communityIds[1]);
    expect(res.communityIds[2]).toBe(res.communityIds[3]);
    expect(res.communityIds[0]).not.toBe(res.communityIds[2]);
  });
});
