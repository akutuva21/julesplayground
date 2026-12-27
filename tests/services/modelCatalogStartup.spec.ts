import { describe, expect, it, vi, beforeEach } from 'vitest';

const galleryImportSpy = vi.fn();

vi.mock('../../src/generated/gallery-data', () => {
  galleryImportSpy();
  return {
    EXAMPLES: [
      { id: 'AB', name: 'AB', description: 'Gallery AB', tags: ['ab'] },
      { id: 'alias_only', name: 'Gallery Alias Name', description: 'Alias desc', tags: [] },
    ],
    MODEL_CATEGORIES: [],
  };
});

const mockManifest = {
  totalModels: 2,
  generated: '2026-01-01T00:00:00Z',
  models: [
    {
      id: 'AB',
      file: 'AB.bngl',
      name: 'AB',
      description: 'BioNetGen model: AB',
      tags: ['ab'],
      path: 'Tutorials/AB/AB.bngl',
      category: 'tutorials',
      origin: 'tutorial',
      visible: true,
      bng2_compatible: true,
    },
    {
      id: 'alias_only',
      file: 'alias_only.bngl',
      name: 'Manifest Name',
      description: 'Manifest desc',
      tags: [],
      path: 'Examples/alias_only.bngl',
      category: 'example-models',
      origin: 'example',
      visible: true,
      bng2_compatible: true,
    },
  ],
};

vi.mock('../../services/modelLoader', () => ({
  getManifest: vi.fn(async () => mockManifest),
  getManifestSync: vi.fn(() => mockManifest),
}));

describe('services/modelCatalog startup deferral', () => {
  beforeEach(() => {
    vi.resetModules();
    galleryImportSpy.mockClear();
  });

  it('resolves the default model from the manifest without loading gallery-data', async () => {
    const { resolveDefaultCatalogExample } = await import('../../services/modelCatalog');
    const example = await resolveDefaultCatalogExample();

    expect(example).not.toBeNull();
    expect(example?.id).toBe('AB');
    expect(example?.path).toBe('Tutorials/AB/AB.bngl');
    expect(galleryImportSpy).not.toHaveBeenCalled();
  });

  it('resolves manifest-indexed queries without loading gallery-data, and falls back for gallery-only aliases', async () => {
    const { findCatalogExampleByQuery } = await import('../../services/modelCatalog');

    const direct = await findCatalogExampleByQuery('AB.bngl');
    expect(direct?.id).toBe('AB');
    expect(galleryImportSpy).not.toHaveBeenCalled();

    const fallback = await findCatalogExampleByQuery('Gallery Alias Name');
    expect(fallback?.id).toBe('alias_only');
    expect(galleryImportSpy).toHaveBeenCalledTimes(1);
  });
});
