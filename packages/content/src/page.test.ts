import { describe, expect, it } from 'vitest';
import {
  authorSchema,
  clientSchema,
  collections,
  faqSchema,
  statSchema,
  testimonialSchema
} from './collections';
import { fromRow, toRow } from './fields';
import { pageDraftSchema, pagePathSchema, pageTag } from './page';

describe('pages', () => {
  it.each(['/', '/about', '/services/ai-consulting', '/a-1/b-2'])('accepts the path %s', (path) => {
    expect(pagePathSchema.safeParse(path).success).toBe(true);
  });

  it.each(['', 'about', '/About', '/about/', '//x', '/a//b', '/a b', '/a_b', '/a?x'])(
    'refuses the path %j',
    (path) => {
      expect(pagePathSchema.safeParse(path).success).toBe(false);
    }
  );

  it('maps paths to cache tags', () => {
    expect(pageTag('/')).toBe('page:home');
    expect(pageTag('/about')).toBe('page:about');
    expect(pageTag('/services/cloud')).toBe('page:services:cloud');
  });

  it('accepts a new page with no sections', () => {
    expect(
      pageDraftSchema.parse({
        path: '/about',
        title: 'About',
        seo: { title: '', description: null },
        sections: []
      })
    ).toEqual({
      path: '/about',
      title: 'About',
      seo: { title: null, description: null, og_image_media_id: null, noindex: false },
      sections: []
    });
  });
});

describe('collections', () => {
  it('fills sort and published defaults', () => {
    expect(faqSchema.parse({ question: 'Q?', answer: 'A.' })).toEqual({
      question: 'Q?',
      answer: 'A.',
      sort: 0,
      published: true
    });
  });

  it('checks each collection', () => {
    expect(statSchema.safeParse({ value: '1234567890123', label: 'Too long' }).success).toBe(false);
    expect(clientSchema.safeParse({ name: 'A', logo_media_id: null }).success).toBe(false);
    expect(
      clientSchema.safeParse({
        name: 'A',
        logo_media_id: '00000000-0000-4000-8000-000000000001',
        url: 'http://a.com'
      }).success
    ).toBe(false);
    expect(testimonialSchema.safeParse({ quote: 'Q', author: 'A', rating: 6 }).success).toBe(false);
    expect(authorSchema.safeParse({ slug: 'Jane Doe', name: 'Jane' }).success).toBe(false);
    expect(
      authorSchema.safeParse({ slug: 'jane', name: 'Jane', same_as: ['javascript:x'] }).success
    ).toBe(false);
  });

  it.each(Object.entries(collections))('%s round-trips through its form', (_, def) => {
    const sample: Record<string, Record<string, unknown>> = {
      testimonial: {
        quote: 'Great',
        author: 'Ann',
        role: null,
        company: null,
        avatar_media_id: null,
        rating: 5
      },
      faq: { question: 'Q?', answer: 'A.' },
      client: {
        name: 'Acme',
        logo_media_id: '00000000-0000-4000-8000-000000000001',
        url: 'https://acme.example'
      },
      stat: { value: '150+', label: 'Projects' },
      team_member: { name: 'Ann', role: 'CTO', photo_media_id: null, bio: null, linkedin: null },
      author: {
        slug: 'ann',
        name: 'Ann',
        bio: null,
        avatar_media_id: null,
        same_as: ['https://github.com/ann']
      }
    };
    const key = Object.keys(collections).find(
      (k) => collections[k as keyof typeof collections] === def
    )!;
    const value = {
      ...sample[key],
      ...('published' in def.schema.shape ? { published: true } : {}),
      ...('sort' in def.schema.shape ? { sort: 0 } : {})
    };
    const back = toRow(def.fields, fromRow(def.fields, value));
    expect(def.schema.parse({ ...value, ...back })).toEqual(def.schema.parse(value));
  });
});
