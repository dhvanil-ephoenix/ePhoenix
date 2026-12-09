import { describe, expect, it } from 'vitest';
import {
  categoryAnchor,
  catalogTags,
  parseSlug,
  PLACEHOLDER_SLUG,
  servicePath,
  staticSlugParams
} from './paths';

describe('catalogue paths', () => {
  it('keeps the live URL prefixes', () => {
    expect(servicePath('aws-engineering')).toBe('/services/aws-engineering');
    expect(categoryAnchor('cloud-devops')).toBe('/services#cloud-devops');
  });

  it.each(['aws-engineering', 'a', 'web3'])('accepts the slug %j', (slug) =>
    expect(parseSlug(slug)).toBe(slug)
  );
  it.each(['AWS', 'a--b', '-a', 'a_b', '../x', '', 'x'.repeat(121), 7])('rejects %j', (slug) =>
    expect(parseSlug(slug)).toBeNull()
  );

  it('matches the publishing tags', () => {
    expect(catalogTags.service('x')).toBe('service:x');
    expect(catalogTags.caseStudy('x')).toBe('case-study:x');
    expect(catalogTags.post('x')).toBe('post:x');
  });

  it('returns a never-valid placeholder when nothing is published', () => {
    expect(staticSlugParams([])).toEqual([{ slug: PLACEHOLDER_SLUG }]);
    expect(parseSlug(PLACEHOLDER_SLUG)).toBeNull();
    expect(staticSlugParams([{ slug: 'a' }])).toEqual([{ slug: 'a' }]);
  });
});
