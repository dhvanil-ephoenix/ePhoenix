import { describe, expect, it } from 'vitest';
import { applyTitleTemplate, serpPreview } from './serp';

const base = {
  pageTitle: 'About',
  seoTitle: null,
  description: 'We build software, AI and cloud systems for growing companies around the world.',
  path: '/about',
  siteUrl: 'https://www.example.com/',
  siteName: 'Example',
  template: '%s | {name}',
  noindex: false
};

describe('serpPreview', () => {
  it('applies the title template to the page title', () => {
    expect(applyTitleTemplate('%s | {name}', 'About', 'Example')).toBe('About | Example');
    // A title that already names the site is not given the name again.
    expect(applyTitleTemplate('%s | {name}', 'Software | Example', 'Example')).toBe(
      'Software | Example'
    );
    expect(serpPreview(base)).toEqual({
      title: 'About | Example',
      url: 'https://www.example.com/about',
      description: base.description,
      warnings: []
    });
  });

  it('uses a custom search title as written', () => {
    expect(serpPreview({ ...base, seoTitle: 'Who we are' }).title).toBe('Who we are');
  });

  it('warns about lengths, a missing description and noindex', () => {
    const long = serpPreview({
      ...base,
      seoTitle: 'x'.repeat(61),
      description: 'Too short',
      noindex: true
    });
    expect(long.warnings).toHaveLength(3);
    expect(serpPreview({ ...base, description: null }).warnings[0]).toMatch(
      /Add a search description/
    );
    expect(serpPreview({ ...base, description: 'y'.repeat(161) }).warnings[0]).toMatch(
      /161 characters/
    );
  });

  it('shows the home page as the bare site URL', () => {
    expect(serpPreview({ ...base, path: '/' }).url).toBe('https://www.example.com/');
  });
});
