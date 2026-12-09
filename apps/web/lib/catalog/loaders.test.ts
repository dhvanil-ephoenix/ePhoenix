import { beforeEach, describe, expect, it, vi } from 'vitest';
import { agentsWithCategory } from '@/test/catalog-fixtures';
import type { CatalogSource } from './types';

vi.mock('next/cache', () => ({ cacheTag: () => undefined, cacheLife: () => undefined }));
vi.mock('../preview', () => ({ currentDrafts: async () => [] }));

const source = {
  getServiceBySlug: vi.fn<CatalogSource['getServiceBySlug']>(),
  listCaseStudies: vi.fn<CatalogSource['listCaseStudies']>(),
  listPosts: vi.fn<CatalogSource['listPosts']>(),
  getAuthorById: vi.fn<CatalogSource['getAuthorById']>()
};
vi.mock('./source', () => ({ dbCatalogSource: () => source }));

const { loadAuthor, loadCaseStudies, loadPosts, loadService } = await import('./loaders');

const UUID = '00000000-0000-4000-8000-000000000201';

beforeEach(() => {
  for (const fn of Object.values(source)) fn.mockReset();
  source.listCaseStudies.mockResolvedValue([]);
  source.listPosts.mockResolvedValue({ items: [], total: 0 });
});

describe('catalogue loaders', () => {
  it('loads a service by a valid slug', async () => {
    source.getServiceBySlug.mockResolvedValue(agentsWithCategory);
    expect(await loadService('autonomous-ai-agents')).toBe(agentsWithCategory);
  });

  it.each(['Bad Slug', '../etc', "x' or 1=1", ''])(
    'never queries with the invalid slug %j',
    async (slug) => {
      expect(await loadService(slug)).toBeNull();
      expect(source.getServiceBySlug).not.toHaveBeenCalled();
    }
  );

  it('cleans case-study options: valid ids only, relation ids checked, limit clamped to 1–12', async () => {
    await loadCaseStudies({ ids: [UUID, 'not-a-uuid'], serviceId: 'nope', limit: 99 });
    expect(source.listCaseStudies).toHaveBeenCalledWith({ ids: [UUID], limit: 12 });
    await loadCaseStudies({ industryId: UUID, limit: 0 });
    expect(source.listCaseStudies).toHaveBeenLastCalledWith({ industryId: UUID, limit: 1 });
  });

  it('clamps post paging (page 1–1000, page size 1–24)', async () => {
    await loadPosts({ page: -3, pageSize: 500, serviceId: UUID });
    expect(source.listPosts).toHaveBeenCalledWith({ page: 1, pageSize: 24, serviceId: UUID });
    await loadPosts();
    expect(source.listPosts).toHaveBeenLastCalledWith({ page: 1, pageSize: 12 });
  });

  it('only looks up authors by uuid', async () => {
    expect(await loadAuthor(null)).toBeNull();
    expect(await loadAuthor('ana')).toBeNull();
    expect(source.getAuthorById).not.toHaveBeenCalled();
  });
});
