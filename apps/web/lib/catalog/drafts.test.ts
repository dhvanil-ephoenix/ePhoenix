import { describe, expect, it } from 'vitest';
import {
  agentsWithCategory,
  cat,
  caseStudy,
  industry,
  post,
  service
} from '@/test/catalog-fixtures';
import { overlayMany, overlayOne, overlayServiceCategory } from './drafts';

const draft = (entity_type: string, entity_key: string, payload: object) => ({
  entity_type,
  entity_key,
  payload
});
const { id: _sid, updated_at: _su, ...servicePayload } = service.agents;

describe('overlayOne', () => {
  it('replaces a live row matched by id (a slug change still previews)', () => {
    const out = overlayOne('service', 'autonomous-ai-agents', agentsWithCategory, [
      draft('service', service.agents.id, {
        ...servicePayload,
        slug: 'ai-agents',
        title: 'AI Agents (draft)'
      })
    ]);
    expect(out?.title).toBe('AI Agents (draft)');
    expect(out?.slug).toBe('ai-agents');
    expect(out?.id).toBe(service.agents.id);
    expect(out?.category).toEqual(cat.ai);
  });

  it('previews a row that is not published yet by its slug', () => {
    const newId = '00000000-0000-4000-8000-000000000999';
    const out = overlayOne('industry', 'retail', null, [
      draft('industry', newId, {
        slug: 'retail',
        name: 'Retail',
        summary: 'Shops.',
        seo: industry.health.seo,
        sections: [],
        sort: 3
      })
    ]);
    expect(out).toMatchObject({ id: newId, name: 'Retail' });
  });

  it('hides a row whose draft unpublishes it', () => {
    const { id: _id, updated_at: _u, ...payload } = caseStudy;
    expect(
      overlayOne('case_study', caseStudy.slug, caseStudy, [
        draft('case_study', caseStudy.id, { ...payload, published: false })
      ])
    ).toBeNull();
  });

  it('ignores invalid drafts and other types', () => {
    expect(
      overlayOne('service', 'x', agentsWithCategory, [
        draft('service', service.agents.id, { ...servicePayload, slug: 'Bad Slug' })
      ])
    ).toBe(agentsWithCategory);
    expect(
      overlayOne('service', 'x', agentsWithCategory, [
        draft('industry', service.agents.id, servicePayload)
      ])
    ).toBe(agentsWithCategory);
  });

  it('validates post bodies as rich text', () => {
    const { id: _id, updated_at: _u, ...payload } = post;
    expect(
      overlayOne('post', post.slug, post, [
        draft('post', post.id, { ...payload, body: '<b>html</b>' })
      ])
    ).toBe(post);
    expect(
      overlayOne('post', post.slug, post, [draft('post', post.id, { ...payload, title: 'New' })])
        ?.title
    ).toBe('New');
  });

  it('keeps valid sections and drops invalid ones from a draft', () => {
    const out = overlayOne('service', service.agents.slug, agentsWithCategory, [
      draft('service', service.agents.id, {
        ...servicePayload,
        sections: [
          {
            id: '00000000-0000-4000-8000-0000000000c1',
            type: 'quote',
            hidden: false,
            data: { quote: 'Q', attribution: null }
          },
          { id: 'bad', type: 'quote', data: {} }
        ]
      })
    ]);
    expect(out?.sections).toHaveLength(1);
  });
});

describe('overlayMany', () => {
  const rows = [service.agents, service.aws];

  it('replaces, adds and removes', () => {
    const newId = '00000000-0000-4000-8000-000000000998';
    const out = overlayMany('service', rows, [
      draft('service', service.aws.id, {
        ...servicePayload,
        slug: 'aws-engineering',
        title: 'AWS (draft)'
      }),
      draft('service', newId, { ...servicePayload, slug: 'new-one', title: 'New' }),
      draft('service', service.agents.id, { ...servicePayload, published: false })
    ]);
    expect(out.map((row) => row.title)).toEqual(['AWS (draft)', 'New']);
  });

  it('does not add rows to filtered or paged lists', () => {
    const newId = '00000000-0000-4000-8000-000000000997';
    expect(
      overlayMany(
        'service',
        rows,
        [draft('service', newId, { ...servicePayload, slug: 'new-one' })],
        false
      )
    ).toHaveLength(2);
  });
});

describe('overlayServiceCategory', () => {
  it('previews a category rename on the service page', () => {
    const out = overlayServiceCategory(agentsWithCategory, [
      draft('service_category', cat.ai.id, {
        slug: 'ai',
        name: 'AI (draft)',
        description: null,
        sort: 1
      })
    ]);
    expect(out.category?.name).toBe('AI (draft)');
  });
});
