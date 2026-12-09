import type { Footer as FooterData } from '@ephoenix/content';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { SiteContact } from '@/lib/site-data';
import { Footer } from './footer';

vi.mock('next/link', async () => ({ default: (await import('./test-mocks')).MockLink }));
vi.mock('next/cache', () => ({ cacheLife: () => undefined }));

const contact: SiteContact = {
  phones: ['+91 00000 00000'],
  emails: { sales: 'sales@acme.example', careers: 'jobs@acme.example' },
  addressText: '1 Example Road, Exampletown, Example State 380015, India',
  address: {
    streetAddress: '1 Example Road',
    addressLocality: 'Exampletown',
    addressRegion: 'Example State',
    postalCode: '380015',
    addressCountry: 'IN'
  }
};
const socials = [{ platform: 'linkedin', url: 'https://www.linkedin.com/company/acme' }];
const footer: FooterData = {
  tagline: 'We build software.',
  columns: [
    { title: 'Company', links: [{ label: 'About', href: '/about' }] },
    { title: 'Industries', links: [{ label: 'Healthcare', href: '/industries/healthcare' }] }
  ],
  legal: [{ label: 'Privacy', href: '/privacy-policy' }],
  showContact: true,
  showSocials: true,
  copyright: '© {year} {name}. All rights reserved.'
};

const html = (props: Partial<Parameters<typeof Footer>[0]> = {}) =>
  renderToStaticMarkup(
    <Footer
      siteName='Acme Labs'
      footer={footer}
      contact={contact}
      socials={socials}
      year={2026}
      {...props}
    />
  );

describe('Footer', () => {
  it('builds the brand word from tiles on a canvas, and gives it as text for readers', () => {
    const out = html();
    expect(out).toContain('<footer class="hx-footer" data-8b-section="footer"');
    expect(out).toContain('<canvas class="footer__canvas" aria-hidden="true">');
    expect(out).toContain('<div class="footer__word"><p class="u-sr">Acme</p></div>');
  });

  it('opens with the site name and tagline', () => {
    const out = html();
    expect(out).toMatch(/<p class="footer__name footer__fade"[^>]*>Acme Labs<\/p>/);
    expect(out).toMatch(/<p class="footer__tagline footer__fade"[^>]*>We build software.<\/p>/);
  });

  it('renders every column, the legal links under their own label, the tagline and copyright', () => {
    const out = html();
    expect(out).toContain('--footer-cols:3');
    expect(out).toContain('<nav class="footer__col" aria-label="Company">');
    expect(out).toContain('<a href="/about" class="footer__link">About</a>');
    expect(out).toContain('href="/industries/healthcare"');
    expect(out).toContain('<nav class="footer__col" aria-label="Legal">');
    expect(out).toContain('href="/privacy-policy"');
    expect(out).toContain('We build software.');
    expect(out).toContain('<p class="footer__meta">© 2026 Acme Labs. All rights reserved.</p>');
  });

  it('shows the ways to reach us unless the global hides them', () => {
    const out = html();
    expect(out).toContain('href="mailto:sales@acme.example"');
    expect(out).toContain('href="tel:+910000000000"');
    const hidden = html({ footer: { ...footer, showContact: false } });
    expect(hidden).not.toContain('mailto:');
    expect(hidden).not.toContain('tel:');
  });

  it('renders social profiles as named icon links, unless the global turns them off', () => {
    const out = html();
    expect(out).toContain('href="https://www.linkedin.com/company/acme"');
    expect(out).toContain('rel="noopener noreferrer"');
    expect(out).toContain('<span class="u-sr">LinkedIn</span>');
    expect(out).toContain('<span class="footer__tip" aria-hidden="true">LinkedIn</span>');
    expect(html({ footer: { ...footer, showSocials: false } })).not.toContain('linkedin.com');
  });

  it('has a back-to-top link under the hairline', () => {
    expect(html()).toMatch(
      /<div class="footer__rule">.*<a class="footer__up" href="#top">Back to top/
    );
  });

  it('falls back to the socials and a plain copyright without a footer global', () => {
    const out = html({ footer: null });
    expect(out).toContain('<p class="u-sr">Acme</p>');
    expect(out).toContain('© 2026 Acme Labs');
    expect(out).toContain('linkedin.com');
  });

  it('escapes content and never renders an unsafe link', () => {
    const out = html({
      footer: {
        ...footer,
        tagline: '<script>alert(1)</script>',
        columns: [{ title: 'X', links: [{ label: 'Bad', href: 'javascript:alert(1)' as never }] }]
      }
    });
    expect(out).not.toContain('<script>');
    expect(out).not.toContain('javascript:');
  });
});
