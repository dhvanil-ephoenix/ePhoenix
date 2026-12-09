import { describe, expect, it } from 'vitest';
import { leaveTarget } from './unsaved-guard';

const here = 'http://localhost:3100/dashboard/pages/abc?tab=1';

describe('leaveTarget', () => {
  it('holds a link to another admin page', () => {
    expect(leaveTarget({ href: '/dashboard/pages' }, here)).toBe('/dashboard/pages');
    expect(leaveTarget({ href: 'http://localhost:3100/logout' }, here)).toBe('/logout');
  });

  it('lets through links that do not leave the editor', () => {
    expect(leaveTarget({ href: '/dashboard/pages/abc?tab=1#history' }, here)).toBeNull();
    expect(leaveTarget({ href: '/dashboard/pages', target: '_blank' }, here)).toBeNull();
    expect(leaveTarget({ href: '/media/a.png', download: true }, here)).toBeNull();
  });

  it('leaves other sites to the browser prompt', () => {
    expect(leaveTarget({ href: 'http://localhost:3101/about' }, here)).toBeNull();
  });

  it('keeps the query and hash of the target', () => {
    expect(leaveTarget({ href: '/dashboard/leads?page=2#top' }, here)).toBe(
      '/dashboard/leads?page=2#top'
    );
  });
});
