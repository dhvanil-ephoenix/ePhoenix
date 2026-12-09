import { jsonLdGraph, websiteNode } from '@ephoenix/seo';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { JsonLd } from './json-ld';

describe('JsonLd', () => {
  it('renders an escaped JSON-LD script', () => {
    const graph = jsonLdGraph([
      websiteNode({
        siteUrl: 'https://www.acme.example',
        name: '</script><b>x</b>',
        language: 'en'
      })
    ]);
    const out = renderToStaticMarkup(<JsonLd data={graph} />);
    expect(out.startsWith('<script type="application/ld+json">')).toBe(true);
    expect(out.match(/<\/script>/g)).toHaveLength(1);
    const json = out.replace('<script type="application/ld+json">', '').replace('</script>', '');
    expect(JSON.parse(json)['@graph'][0].name).toBe('</script><b>x</b>');
  });
});
