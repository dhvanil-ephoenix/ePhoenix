import { describe, expect, it } from 'vitest';
import type { NavGroup } from '@/types';
import { breadcrumbsFor } from './use-breadcrumbs';

const nav: NavGroup[] = [
  {
    label: 'Content',
    items: [
      { title: 'Pages', url: '/dashboard/pages' },
      { title: 'Case studies', url: '/dashboard/catalog/case_study' },
      {
        title: 'Library',
        url: '#',
        items: [{ title: 'FAQs', url: '/dashboard/content/faq' }]
      }
    ]
  }
];

const ID = '0b6f6f0e-4a57-4c5e-9d1e-3a1f0e6b2c11';
const titles = (path: string, named?: Record<string, string>) =>
  breadcrumbsFor(path, nav, named).map((c) => c.title);

describe('breadcrumbsFor', () => {
  it('starts below the dashboard, naming list pages as the sidebar does', () => {
    expect(titles('/dashboard/overview')).toEqual(['Overview']);
    expect(titles('/dashboard/content/faq')).toEqual(['FAQs']);
    expect(titles('/dashboard/catalog/case_study')).toEqual(['Case studies']);
  });

  it('reads an item id as Edit and new as New, until the page names the record', () => {
    expect(titles(`/dashboard/pages/${ID}`)).toEqual(['Pages', 'Edit']);
    expect(titles('/dashboard/content/faq/new')).toEqual(['FAQs', 'New']);
    expect(titles(`/dashboard/pages/${ID}`, { [`/dashboard/pages/${ID}`]: 'Pricing' })).toEqual([
      'Pages',
      'Pricing'
    ]);
  });

  it('leaves out grouping segments with no page', () => {
    const links = breadcrumbsFor('/dashboard/content/faq/new', nav).map((c) => c.link);
    expect(links).toEqual(['/dashboard/content/faq', '/dashboard/content/faq/new']);
  });

  it('links an SEO kind to its tab, since it has no page of its own', () => {
    const crumbs = breadcrumbsFor(`/dashboard/seo/case_study/${ID}`, nav, {
      '/dashboard/seo/case_study': 'Case studies'
    });
    expect(crumbs.map((c) => c.link)).toEqual([
      '/dashboard/seo',
      '/dashboard/seo?tab=case_study',
      `/dashboard/seo/case_study/${ID}`
    ]);
    expect(crumbs[1]?.title).toBe('Case studies');
  });

  it('spells out other segments', () => {
    expect(titles('/dashboard/catalog/service_category')).toEqual(['Service category']);
  });
});
