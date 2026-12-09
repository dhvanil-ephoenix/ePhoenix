import { describe, expect, it, vi } from 'vitest';
import { agentsWithCategory, caseStudy, industry, post } from '@/test/catalog-fixtures';

vi.mock('./catalog/loaders', () => ({
  loadService: async (slug: string) =>
    slug === agentsWithCategory.slug ? agentsWithCategory : null,
  loadIndustry: async (slug: string) => (slug === industry.health.slug ? industry.health : null),
  loadCaseStudy: async (slug: string) => (slug === caseStudy.slug ? caseStudy : null),
  loadPost: async (slug: string) => (slug === post.slug ? post : null)
}));
vi.mock('./pages', () => ({
  PAGES_TAG: 'pages',
  pageTag: (path: string) => (path === '/' ? 'page:home' : `page:${path.slice(1)}`),
  loadPage: async (path: string) =>
    path === '/about' ? { title: 'About', seo: { title: null } } : null
}));

const { ogSubject } = await import('./og-subject');

describe('ogSubject', () => {
  it('service: title, category label and tags', async () => {
    expect(await ogSubject('/services/autonomous-ai-agents', 'Site')).toEqual({
      title: 'Autonomous AI Agents',
      label: 'AI & Generative',
      tags: ['service:autonomous-ai-agents', 'services']
    });
  });

  it('industry, case study and post', async () => {
    expect((await ogSubject('/industries/healthcare', 'Site'))?.title).toBe('Healthcare');
    expect(await ogSubject('/case-studies/mdlink-healthcare', 'Site')).toMatchObject({
      label: 'MDLink'
    });
    expect((await ogSubject(`/blog/${post.slug}`, 'Site'))?.tags).toEqual([
      `post:${post.slug}`,
      'posts'
    ]);
  });

  it('CMS pages and the home fallback', async () => {
    expect(await ogSubject('/about', 'Site')).toMatchObject({
      title: 'About',
      tags: ['page:about', 'pages']
    });
    expect(await ogSubject('/', 'Site tagline')).toMatchObject({ title: 'Site tagline' });
  });

  it('is null for anything unpublished', async () => {
    expect(await ogSubject('/services/missing', 'Site')).toBeNull();
    expect(await ogSubject('/nope', 'Site')).toBeNull();
  });
});
