import { describe, expect, it } from 'vitest';
import { breadcrumbTrail } from './breadcrumbs';

const site = 'https://www.acme.example';

describe('breadcrumbTrail', () => {
  it('is just Home on the home page', () => {
    expect(breadcrumbTrail(site, [])).toEqual([
      { name: 'Home', path: '/', url: site, position: 1, current: true }
    ]);
  });

  it('prefixes Home, normalises paths and marks the last item', () => {
    const trail = breadcrumbTrail(site, [
      { name: 'Services', path: '/Services/' },
      { name: 'AI & Generative', path: '/services/ai' }
    ]);
    expect(trail).toEqual([
      { name: 'Home', path: '/', url: site, position: 1, current: false },
      { name: 'Services', path: '/services', url: `${site}/services`, position: 2, current: false },
      {
        name: 'AI & Generative',
        path: '/services/ai',
        url: `${site}/services/ai`,
        position: 3,
        current: true
      }
    ]);
  });

  it('drops blank names, repeats of the root and repeated paths', () => {
    const trail = breadcrumbTrail(site, [
      { name: 'Home again', path: '/' },
      { name: '  ', path: '/blank' },
      { name: 'Blog', path: '/blog' },
      { name: 'Blog dup', path: '/blog/' }
    ]);
    expect(trail.map((item) => item.name)).toEqual(['Home', 'Blog']);
    expect(trail.at(-1)?.current).toBe(true);
  });

  it('accepts a custom home label', () => {
    expect(breadcrumbTrail(site, [], 'Start')[0]?.name).toBe('Start');
  });

  it('keeps a #fragment that points at a section of an ancestor page', () => {
    const trail = breadcrumbTrail(site, [
      { name: 'Services', path: '/services' },
      { name: 'Cloud & DevOps', path: '/services#cloud-devops' },
      { name: 'AWS Engineering', path: '/services/aws-engineering' }
    ]);
    expect(trail.map((item) => [item.path, item.url])).toEqual([
      ['/', site],
      ['/services', `${site}/services`],
      ['/services#cloud-devops', `${site}/services#cloud-devops`],
      ['/services/aws-engineering', `${site}/services/aws-engineering`]
    ]);
  });

  it('drops an unsafe fragment', () => {
    const trail = breadcrumbTrail(site, [{ name: 'X', path: '/x#"><script>' }]);
    expect(trail.at(-1)?.url).toBe(`${site}/x`);
  });
});
