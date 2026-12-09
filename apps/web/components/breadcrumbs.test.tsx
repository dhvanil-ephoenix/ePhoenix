import { breadcrumbTrail } from '@ephoenix/seo';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { Breadcrumbs } from './breadcrumbs';

vi.mock('next/link', async () => ({ default: (await import('./test-mocks')).MockLink }));

const site = 'https://www.acme.example';

describe('Breadcrumbs', () => {
  it('renders nothing on the home page', () => {
    expect(renderToStaticMarkup(<Breadcrumbs trail={breadcrumbTrail(site, [])} />)).toBe('');
  });

  it('links ancestors and marks the current page', () => {
    const out = renderToStaticMarkup(
      <Breadcrumbs
        trail={breadcrumbTrail(site, [
          { name: 'Services', path: '/services' },
          { name: 'Agents', path: '/services/agents' }
        ])}
      />
    );
    expect(out).toContain('aria-label="Breadcrumb"');
    expect(out).toContain('<a href="/" class="crumbs__link">Home</a>');
    expect(out).toContain('<a href="/services" class="crumbs__link">Services</a>');
    expect(out).toContain('aria-current="page"');
    expect(out).not.toContain('href="/services/agents"');
  });
});
