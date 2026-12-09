import { describe, expect, it } from 'vitest';
import {
  footerFields,
  footerSchema,
  formatCopyright,
  globalSchemas,
  headerNavFields,
  headerNavSchema,
  hrefSchema,
  isGlobalKey,
  navItemSchema,
  navLinkSchema
} from './index';
import { fromRow, toRow } from './fields';

describe('hrefSchema', () => {
  it.each(['/', '/contact', '/services/ai-consulting', '/a-b/c-1', 'https://example.com/x?y=1'])(
    'accepts %j',
    (href) => {
      expect(hrefSchema.safeParse(href).success).toBe(true);
    }
  );

  it.each([
    '',
    'contact',
    '//evil.com',
    '/Contact',
    '/a b',
    '/a?b=1',
    '/a#b',
    'http://example.com',
    'javascript:alert(1)',
    'data:text/html,x',
    'mailto:a@b.co',
    'https://',
    `/${'a'.repeat(200)}`
  ])('rejects %j', (href) => {
    expect(hrefSchema.safeParse(href).success).toBe(false);
  });
});

describe('navigation schemas', () => {
  it('enforces label lengths', () => {
    expect(navLinkSchema.safeParse({ label: '', href: '/' }).success).toBe(false);
    expect(navLinkSchema.safeParse({ label: 'x'.repeat(61), href: '/' }).success).toBe(false);
    expect(navItemSchema.safeParse({ label: 'x'.repeat(41) }).success).toBe(false);
  });

  it('accepts a mega-menu item without its own link', () => {
    const item = {
      label: 'Services',
      groups: [{ title: 'Cloud', links: [{ label: 'AWS', href: '/services/aws-engineering' }] }]
    };
    expect(navItemSchema.parse(item)).toEqual(item);
  });

  it('caps items, groups and links', () => {
    const link = { label: 'L', href: '/' };
    expect(
      headerNavSchema.safeParse({ items: Array(9).fill({ label: 'I' }), cta: null }).success
    ).toBe(false);
    expect(
      navItemSchema.safeParse({ label: 'I', groups: Array(9).fill({ title: 'G', links: [] }) })
        .success
    ).toBe(false);
    expect(
      navItemSchema.safeParse({ label: 'I', groups: [{ title: 'G', links: Array(21).fill(link) }] })
        .success
    ).toBe(false);
  });

  it('allows a missing call to action', () => {
    expect(headerNavSchema.parse({ items: [], cta: null })).toEqual({ items: [], cta: null });
  });
});

describe('footerSchema', () => {
  const footer = {
    tagline: null,
    columns: [{ title: 'Company', links: [{ label: 'About', href: '/about' }] }],
    legal: [{ label: 'Privacy', href: '/privacy-policy' }],
    showContact: true,
    showSocials: false,
    copyright: '© {year} {name}'
  };

  it('accepts a complete footer', () => {
    expect(footerSchema.parse(footer)).toEqual(footer);
  });

  it('caps the columns at five', () => {
    expect(
      footerSchema.safeParse({ ...footer, columns: Array(6).fill(footer.columns[0]) }).success
    ).toBe(false);
  });

  it('formats the copyright line', () => {
    expect(formatCopyright('© {year} {name}', 'Example', new Date('2030-05-01'))).toBe(
      '© 2030 Example'
    );
  });
});

describe('globalSchemas', () => {
  it('knows header_nav and footer only', () => {
    expect(Object.keys(globalSchemas)).toEqual(['header_nav', 'footer']);
    expect(isGlobalKey('footer')).toBe(true);
    expect(isGlobalKey('constructor')).toBe(false);
    expect(isGlobalKey('pages')).toBe(false);
  });
});

describe('global forms', () => {
  it('round-trips a header through the form and back to a valid value', () => {
    const stored = {
      items: [
        { label: 'About', href: '/about' },
        {
          label: 'Services',
          href: '/services',
          groups: [{ title: 'Cloud', links: [{ label: 'AWS', href: '/services/aws-engineering' }] }]
        }
      ],
      cta: { label: 'Contact', href: '/contact' }
    };
    const form = fromRow(headerNavFields, stored);
    const back = toRow(headerNavFields, form);
    expect(headerNavSchema.parse(back)).toEqual({
      items: [{ label: 'About', href: '/about', groups: [] }, stored.items[1]],
      cta: stored.cta
    });
  });

  it('keeps a switched-off call to action as null', () => {
    const back = toRow(headerNavFields, fromRow(headerNavFields, { items: [], cta: null }));
    expect(headerNavSchema.parse(back)).toEqual({ items: [], cta: null });
  });

  it('turns an empty footer form into a valid footer', () => {
    const back = toRow(footerFields, { ...fromRow(footerFields, {}), copyright: '© {year}' });
    expect(footerSchema.parse(back)).toMatchObject({ tagline: null, showContact: true });
  });
});
