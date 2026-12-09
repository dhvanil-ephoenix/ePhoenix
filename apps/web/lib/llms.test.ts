import { describe, expect, it } from 'vitest';
import { cat, caseStudy, industry, post, service } from '@/test/catalog-fixtures';
import { renderLlmsTxt } from './llms';

const site = 'https://www.acme.example';

describe('renderLlmsTxt', () => {
  it('lists services by category, industries, case studies and posts with absolute URLs', () => {
    const out = renderLlmsTxt({
      siteUrl: site,
      name: 'Acme Labs',
      intro: 'We build software.\nAnd more.',
      categories: Object.values(cat),
      services: Object.values(service),
      industries: [industry.health],
      caseStudies: [caseStudy],
      posts: [post]
    });
    expect(out.startsWith('# Acme Labs\n\n> We build software. And more.\n')).toBe(true);
    expect(out).toContain(
      '## Services\n\n### Cloud & DevOps\n\n- [AWS Engineering](https://www.acme.example/services/aws-engineering): AWS.'
    );
    expect(out.indexOf('### Cloud & DevOps')).toBeLessThan(out.indexOf('### AI & Generative'));
    expect(out).toContain(
      '## Industries\n\n- [Healthcare](https://www.acme.example/industries/healthcare): Health.'
    );
    expect(out).toContain(
      '## Case Studies\n\n- [MDLink](https://www.acme.example/case-studies/mdlink-healthcare): Telemedicine.'
    );
    expect(out).toContain(
      `## Blog\n\n- [${post.title}](https://www.acme.example/blog/${post.slug}): What changes.`
    );
    expect(out.endsWith('\n')).toBe(true);
  });

  it('leaves out empty sections and keeps content from breaking the Markdown', () => {
    const out = renderLlmsTxt({
      siteUrl: site,
      name: 'Acme [Labs]',
      intro: null,
      categories: [],
      services: [],
      industries: [
        { ...industry.health, name: 'Health](javascript:x)', summary: 'Line\n# injected' }
      ],
      caseStudies: [],
      posts: []
    });
    expect(out).not.toContain('## Services');
    expect(out).not.toContain('>');
    expect(out).toContain('# Acme Labs');
    expect(out).toContain(
      '- [Health(javascript:x)](https://www.acme.example/industries/healthcare): Line # injected'
    );
  });
});
