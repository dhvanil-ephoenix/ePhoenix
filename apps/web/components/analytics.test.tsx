import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/script', () => ({
  default: ({ id, src, children }: { id: string; src?: string; children?: string }) => (
    <script data-id={id} data-src={src}>
      {children}
    </script>
  )
}));
const { Analytics } = await import('./analytics');

describe('Analytics', () => {
  it('renders nothing outside production', () => {
    expect(
      renderToStaticMarkup(
        <Analytics analytics={{ ga4Id: 'G-ABC123', gtmId: 'GTM-ABC123' }} enabled={false} />
      )
    ).toBe('');
  });

  it('loads GA4 and GTM with their ids', () => {
    const out = renderToStaticMarkup(
      <Analytics analytics={{ ga4Id: 'G-ABC123', gtmId: 'GTM-ABC123' }} enabled />
    );
    expect(out).toContain('data-src="https://www.googletagmanager.com/gtag/js?id=G-ABC123"');
    expect(out).toMatch(/gtag\((?:'|&#x27;)config(?:'|&#x27;),(?:'|&#x27;)G-ABC123/);
    expect(out).toContain('GTM-ABC123');
  });

  it('renders nothing without ids', () => {
    expect(
      renderToStaticMarkup(<Analytics analytics={{ ga4Id: null, gtmId: null }} enabled />)
    ).toBe('');
  });
});
