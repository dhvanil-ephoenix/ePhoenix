import { describe, expect, it } from 'vitest';
import { catalog, catalogPath, caseStudySchema, postSchema, serviceSchema } from './catalog';
import { fromRow, toRow } from './fields';
import { emptyRichText } from './richtext';

const ID = '00000000-0000-4000-8000-000000000001';
const seo = { title: null, description: null, og_image_media_id: null, noindex: false };

describe('catalogue schemas', () => {
  it('fills defaults for a service', () => {
    expect(
      serviceSchema.parse({ slug: 'cloud', category_id: ID, title: 'Cloud', summary: 'S', seo })
    ).toMatchObject({
      sections: [],
      industry_ids: [],
      sort: 0,
      published: true
    });
  });

  it('refuses bad slugs, duplicate ids and long technology lists', () => {
    expect(
      serviceSchema.safeParse({ slug: 'Cloud Ops', category_id: ID, title: 'C', summary: 'S', seo })
        .success
    ).toBe(false);
    expect(
      serviceSchema.safeParse({
        slug: 'c',
        category_id: ID,
        title: 'C',
        summary: 'S',
        seo,
        industry_ids: [ID, ID]
      }).success
    ).toBe(false);
    expect(
      caseStudySchema.safeParse({
        slug: 'x',
        title: 'X',
        summary: 'S',
        seo,
        facts: { technologies: Array(31).fill('Go') }
      }).success
    ).toBe(false);
  });

  it('lets a post be published as the organisation', () => {
    const post = postSchema.parse({
      slug: 'p',
      title: 'P',
      excerpt: 'E',
      body: emptyRichText(),
      seo,
      author_id: ''
    });
    expect(post.author_id).toBeNull();
  });

  it('saves a post or case study with no publish date (the database sets it)', () => {
    const post = { slug: 'p', title: 'P', excerpt: 'E', body: emptyRichText(), seo };
    for (const empty of [null, '', undefined]) {
      expect(postSchema.parse({ ...post, published_at: empty }).published_at).toBeNull();
    }
    const caseStudy = { slug: 'c', title: 'C', summary: 'S', seo, facts: {} };
    expect(caseStudySchema.parse({ ...caseStudy, published_at: null }).published_at).toBeNull();
    expect(postSchema.parse({ ...post, published_at: '2026-01-31' }).published_at).toBe(
      '2026-01-31'
    );
    expect(postSchema.safeParse({ ...post, published_at: 'soon' }).success).toBe(false);
  });

  it('maps rows to their public paths', () => {
    expect(catalogPath('service', 'cloud')).toBe('/services/cloud');
    expect(catalogPath('case_study', 'acme')).toBe('/case-studies/acme');
    expect(catalogPath('post', 'hello')).toBe('/blog/hello');
    expect(catalogPath('tag', 'ai')).toBeNull();
  });

  it.each(['service_category', 'tag', 'post'] as const)(
    '%s round-trips through its form',
    (type) => {
      const samples = {
        service_category: { slug: 'ai', name: 'AI', description: null, sort: 1, published: true },
        tag: { slug: 'ai', name: 'AI', published: true },
        post: {
          slug: 'hello',
          title: 'Hello',
          excerpt: 'E',
          cover_media_id: null,
          author_id: null,
          body: emptyRichText(),
          tag_ids: [ID],
          service_ids: [],
          industry_ids: [],
          published_at: '2026-01-31',
          seo,
          published: true
        }
      };
      const def = catalog[type];
      expect(def.schema.parse(toRow(def.fields, fromRow(def.fields, samples[type])))).toEqual(
        samples[type]
      );
    }
  );
});
