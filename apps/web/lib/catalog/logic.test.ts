import { describe, expect, it } from 'vitest';
import { cat, caseStudy, industry, post, service } from '@/test/catalog-fixtures';
import {
  formatDate,
  groupServicesByCategory,
  industriesOfService,
  pageHref,
  paginate,
  parsePageParam,
  pickInOrder,
  relationsOfCaseStudy,
  servicesOfIndustry,
  servicesOfPost
} from './logic';

const services = Object.values(service);
const industries = Object.values(industry);

describe('groupServicesByCategory', () => {
  it('orders categories and services by sort and drops empty categories', () => {
    const groups = groupServicesByCategory(Object.values(cat), services);
    expect(groups.map((g) => [g.category.slug, g.services.map((s) => s.slug)])).toEqual([
      ['cloud-devops', ['aws-engineering']],
      ['ai-generative', ['generative-ai-development', 'autonomous-ai-agents']]
    ]);
  });
});

describe('relations', () => {
  it('pickInOrder keeps the given order and skips unknown ids', () => {
    expect(
      pickInOrder(services, [service.aws.id, 'nope', service.agents.id]).map((s) => s.slug)
    ).toEqual(['aws-engineering', 'autonomous-ai-agents']);
  });

  it('a service lists its industries in its own order', () => {
    expect(industriesOfService(service.agents, industries).map((i) => i.slug)).toEqual([
      'finance-banking',
      'healthcare'
    ]);
  });

  it('an industry lists the services that name it, by sort', () => {
    expect(servicesOfIndustry(industry.health, services).map((s) => s.slug)).toEqual([
      'aws-engineering',
      'autonomous-ai-agents'
    ]);
  });

  it('a case study lists its services and industry', () => {
    const relations = relationsOfCaseStudy(caseStudy, services, industries);
    expect(relations.services.map((s) => s.slug)).toEqual([
      'aws-engineering',
      'autonomous-ai-agents'
    ]);
    expect(relations.industries.map((i) => i.slug)).toEqual(['healthcare']);
  });

  it('a post lists its services', () => {
    expect(servicesOfPost(post, services).map((s) => s.slug)).toEqual(['autonomous-ai-agents']);
  });
});

describe('parsePageParam', () => {
  it.each([
    [undefined, 1],
    ['1', 1],
    ['2', 2],
    ['1000', 1000]
  ])('%j → %j', (raw, page) => expect(parsePageParam(raw)).toBe(page));

  it.each(['0', '-1', '1.5', 'abc', '', '1001', '2abc', ' 2', ['1', '2']])('rejects %j', (raw) => {
    expect(parsePageParam(raw as string | string[])).toBeNull();
  });
});

describe('paginate and pageHref', () => {
  it('computes pages, prev and next', () => {
    expect(paginate(25, 1, 12)).toEqual({ page: 1, totalPages: 3, prev: null, next: 2 });
    expect(paginate(25, 3, 12)).toEqual({ page: 3, totalPages: 3, prev: 2, next: null });
    expect(paginate(0, 1, 12)).toEqual({ page: 1, totalPages: 1, prev: null, next: null });
  });

  it('page 1 is the bare path', () => {
    expect(pageHref('/blog', 1)).toBe('/blog');
    expect(pageHref('/blog', 3)).toBe('/blog?page=3');
  });
});

describe('formatDate', () => {
  it('formats in UTC and tolerates bad input', () => {
    expect(formatDate('2026-10-01T00:00:00Z')).toBe('1 October 2026');
    expect(formatDate('not a date')).toBe('');
  });
});
