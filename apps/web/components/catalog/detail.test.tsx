import { breadcrumbTrail, jsonLdGraph } from '@ephoenix/seo';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { caseStudy, post, tags } from '@/test/catalog-fixtures';

vi.mock('next/link', async () => ({ default: (await import('../test-mocks')).MockLink }));
vi.mock('next/image', async () => ({ default: (await import('../test-mocks')).MockImage }));
// The block renderer is async; a stub shows which sections are rendered where.
vi.mock('../blocks/page-sections', () => ({
  PageSections: ({ sections }: { sections: { type: string }[] }) => (
    <div data-sections={sections.map((s) => s.type).join(',')} />
  )
}));

const { ArticleView, CaseFacts, DetailPage } = await import('./detail');

const trail = breadcrumbTrail('https://www.acme.example', [{ name: 'X', path: '/services/x' }]);
const section = (type: string) => ({ id: type, type, hidden: false, data: {} }) as never;
const html = (element: ReactElement) => renderToStaticMarkup(element);

describe('DetailPage', () => {
  it('orders hero, facts, body, related content, then the closing call to action', () => {
    const out = html(
      <DetailPage
        path='/services/x'
        title='X'
        trail={trail}
        jsonLd={jsonLdGraph([])}
        sections={[section('hero'), section('cards'), section('cta_banner')]}
        afterHero={<p>FACTS</p>}
        related={[
          {
            key: 'services',
            heading: 'Related services',
            items: [{ key: 'a', title: 'A', href: '/services/a' }]
          }
        ]}
      />
    );
    const order = [
      'data-sections="hero"',
      'FACTS',
      'data-sections="cards"',
      'Related services',
      'data-sections="cta_banner"'
    ];
    const positions = order.map((marker) => out.indexOf(marker));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(out).not.toContain('hx-pagetitle');
  });

  it('adds a visible title without a hero and skips empty related groups', () => {
    const out = html(
      <DetailPage
        path='/x'
        title='Title'
        trail={trail}
        jsonLd={jsonLdGraph([])}
        sections={[section('rich_text')]}
        related={[{ key: 'none', heading: 'Nothing here', items: [] }]}
      />
    );
    expect(out).toContain('<h1 id="page-title" class="hx-pagetitle__h1">Title</h1>');
    expect(out).not.toContain('Nothing here');
    expect(out).toContain('aria-label="Breadcrumb"');
  });
});

describe('CaseFacts', () => {
  it('shows the client and the facts that are set', () => {
    const out = html(<CaseFacts facts={caseStudy.facts} clientName='MDLink' />);
    expect(out).toContain('<dt class="m-text-4 facts__label">Duration</dt>');
    expect(out).toContain('React, Node');
    expect(out).not.toContain('>Services</dt>');
    expect(out).toContain('--facts-cols:4');
  });

  it('renders nothing when no fact is set', () => {
    expect(
      html(
        <CaseFacts
          facts={{ duration: null, industry: null, services: ' ', technologies: [] }}
          clientName={null}
        />
      )
    ).toBe('');
  });
});

describe('ArticleView', () => {
  it('renders title, author, date, reading time, body and tags', () => {
    const out = html(
      <ArticleView
        title={post.title}
        trail={trail}
        jsonLd={jsonLdGraph([])}
        authorName='Ana Example'
        publishedAt={post.published_at}
        readingMinutes={6}
        cover={{ src: 'https://cdn/cover.webp', width: 1600, height: 900, alt: 'Cover' }}
        body={post.body}
        tags={tags}
        related={[]}
      />
    );
    expect(out).toContain('<h1 id="article-title" class="article__title">');
    expect(out).toContain('Written by Ana Example');
    expect(out).toContain('<time dateTime="2026-10-01T00:00:00Z">1 October 2026</time>');
    expect(out).toContain('6 min read');
    expect(out).toContain('Five words in this body.');
    expect(out).toContain('alt="Cover"');
    expect(out).toContain('>Agents<');
    // One section only: no navigator.
    expect(out).not.toContain('hx-jumpnav');
  });

  it('lists the body’s sections in a navigator beside it, linked to their headings', () => {
    const h2 = (words: string) => ({
      type: 'heading',
      tag: 'h2',
      children: [{ type: 'text', text: words, format: 0 }]
    });
    const out = html(
      <ArticleView
        title={post.title}
        trail={trail}
        jsonLd={jsonLdGraph([])}
        authorName='Ana Example'
        publishedAt={post.published_at}
        readingMinutes={6}
        cover={null}
        body={{ root: { type: 'root', children: [h2('First step'), h2('Then')] } } as never}
        tags={[]}
        related={[]}
      />
    );
    expect(out).toContain(
      '<aside class="article__aside"><nav class="hx-jumpnav" data-layout="rail" aria-label="In this article">'
    );
    expect(out).toContain('href="#first-step"');
    expect(out).toContain('href="#then"');
    expect(out).toContain('<h2 id="first-step">First step</h2>');
    expect(out.indexOf('article__aside')).toBeLessThan(out.indexOf('article__body'));
  });
});
