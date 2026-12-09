import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { footerSchema, headerNavSchema } from '@ephoenix/content';
import { describe, expect, it } from 'vitest';

const seed = readFileSync(fileURLToPath(new URL('../supabase/seed.sql', import.meta.url)), 'utf8');

function dollarQuoted(tag: string): unknown {
  const match = seed.match(new RegExp(`\\$${tag}\\$([\\s\\S]*?)\\$${tag}\\$`));
  if (!match?.[1]) throw new Error(`seed.sql has no $${tag}$ block`);
  return JSON.parse(match[1]);
}

describe('seed.sql globals', () => {
  const header = headerNavSchema.parse(dollarQuoted('header_nav'));
  const footer = footerSchema.parse(dollarQuoted('footer'));

  it('lists the 8 service categories with all 38 services', () => {
    const services = header.items.find((item) => item.href === '/services');
    expect(services?.groups).toHaveLength(8);
    const links = services?.groups?.flatMap((group) => group.links) ?? [];
    expect(links).toHaveLength(38);
    expect(new Set(links.map((link) => link.href)).size).toBe(38);
    expect(links.every((link) => /^\/services\/[a-z0-9-]+$/.test(link.href))).toBe(true);
  });

  it('lists the 7 industries', () => {
    const industries = header.items.find((item) => item.href === '/industries');
    expect(industries?.groups?.[0]?.links).toHaveLength(7);
  });

  it('ends with the contact call to action', () => {
    expect(header.cta).toEqual({ label: "Let's Work Together", href: '/contact' });
  });

  it('has a valid footer with the legal pages', () => {
    expect(footer.legal.map((link) => link.href)).toEqual(['/privacy-policy', '/terms-of-use']);
    expect(footer.copyright).toContain('{year}');
  });

  it('seeds no theme font (the font lives in the web app)', () => {
    expect(seed).not.toMatch(/'font'/);
  });
});
