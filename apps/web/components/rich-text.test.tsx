import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { doc, paragraph, text } from '@/test/fixtures';
import { PlainParagraphs, RichText, richTextHeadings, richTextRoot } from './rich-text';

vi.mock('next/link', async () => ({ default: (await import('./test-mocks')).MockLink }));

const html = (value: unknown) => renderToStaticMarkup(<RichText value={value} />);

describe('RichText', () => {
  it('renders paragraphs, h2–h4, lists, quotes and text formats', () => {
    const out = html(
      doc(
        { type: 'heading', tag: 'h2', children: [text('Title')] },
        { type: 'heading', tag: 'h4', children: [text('Small')] },
        paragraph(
          text('Plain '),
          text('bold', 1),
          text(' and '),
          text('italic', 2),
          text(' and '),
          text('code', 16)
        ),
        {
          type: 'list',
          listType: 'bullet',
          children: [{ type: 'listitem', children: [text('One')] }]
        },
        {
          type: 'list',
          listType: 'number',
          children: [{ type: 'listitem', children: [text('First')] }]
        },
        { type: 'quote', children: [text('Quoted')] },
        paragraph(text('a'), { type: 'linebreak' }, text('b'))
      )
    );
    expect(out).toContain('<h2>Title</h2>');
    expect(out).toContain('<h4>Small</h4>');
    expect(out).toContain('<strong>bold</strong>');
    expect(out).toContain('<em>italic</em>');
    expect(out).toContain('<code>code</code>');
    expect(out).toContain('<ul><li>One</li></ul>');
    expect(out).toContain('<ol><li>First</li></ol>');
    expect(out).toContain('<blockquote>Quoted</blockquote>');
    expect(out).toContain('<p>a<br/>b</p>');
  });

  it('renders same-site and https links', () => {
    const out = html(
      doc(
        paragraph(
          { type: 'link', url: '/services', children: [text('Services')] },
          { type: 'link', url: 'https://example.com', children: [text('Out')] }
        )
      )
    );
    expect(out).toContain('<a href="/services" class="m-link">Services</a>');
    expect(out).toContain('href="https://example.com"');
    expect(out).toContain('rel="noopener noreferrer"');
  });

  it.each([
    'javascript:alert(1)',
    'data:text/html,x',
    'http://plain.example',
    '//evil.example',
    'vbscript:x'
  ])('renders the unsafe link %j as plain text', (url) => {
    const out = html(doc(paragraph({ type: 'link', url, children: [text('click')] })));
    expect(out).not.toContain('<a');
    expect(out).toContain('click');
  });

  it('escapes text and never injects HTML', () => {
    const out = html(doc(paragraph(text('<img src=x onerror=alert(1)>'))));
    expect(out).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(out).not.toContain('<img');
  });

  it('turns h1 or unknown heading tags into h2 and keeps unknown nodes’ text only', () => {
    const out = html(
      doc(
        { type: 'heading', tag: 'h1', children: [text('Top')] },
        { type: 'layoutcontainer', children: [paragraph(text('inside'))] },
        { type: 'image', src: 'x' }
      )
    );
    expect(out).toContain('<h2>Top</h2>');
    expect(out).toContain('<p>inside</p>');
    expect(out).not.toContain('layout');
  });

  it('renders h5, h6, strikethrough, sub/superscript and a rule', () => {
    const out = html(
      doc(
        { type: 'heading', tag: 'h5', children: [text('Five')] },
        { type: 'heading', tag: 'h6', children: [text('Six')] },
        paragraph(text('was', 4), text(' H'), text('2', 32), text('O E=mc'), text('2', 64)),
        { type: 'horizontalrule' }
      )
    );
    expect(out).toContain('<h5>Five</h5>');
    expect(out).toContain('<h6>Six</h6>');
    expect(out).toContain('<s>was</s>');
    expect(out).toContain('H<sub>2</sub>O');
    expect(out).toContain('<sup>2</sup>');
    expect(out).toContain('<hr/>');
  });

  it('renders a table with its header row as thead and header cells as th', () => {
    const cell = (value: string, headerState = 0, extra: object = {}) => ({
      type: 'tablecell',
      headerState,
      children: [paragraph(text(value))],
      ...extra
    });
    const out = html(
      doc({
        type: 'table',
        children: [
          { type: 'tablerow', children: [cell('Plan', 1), cell('Price', 1)] },
          { type: 'tablerow', children: [cell('Basic', 2), cell('$10')] },
          { type: 'tablerow', children: [cell('Both', 0, { colSpan: 2 })] },
          { type: 'tablerow', children: [cell('Huge', 0, { colSpan: 99, rowSpan: 'x' })] }
        ]
      })
    );
    expect(out).toContain('<div class="hx-prose__table" role="region" tabindex="0"><table>');
    expect(out).toContain(
      '<thead><tr><th scope="col"><p>Plan</p></th><th scope="col"><p>Price</p></th></tr></thead>'
    );
    expect(out).toContain('<tr><th scope="row"><p>Basic</p></th><td><p>$10</p></td></tr>');
    expect(out).toContain('<td colSpan="2"><p>Both</p></td>');
    // Spans stay bounded; junk spans are dropped.
    expect(out).toContain('<td colSpan="12"><p>Huge</p></td>');
    expect(out).not.toContain('rowSpan');
  });

  it('drops empty paragraphs', () => {
    expect(html(doc(paragraph(), paragraph(text('x'))))).not.toContain('<p></p>');
  });

  it('stops at a hostile nesting depth', () => {
    let node: object = text('deep');
    for (let i = 0; i < 50; i++) node = { type: 'quote', children: [node] };
    expect(() => html(doc(node))).not.toThrow();
    expect(html(doc(node))).not.toContain('deep');
  });

  it.each([null, 'text', { root: null }, { root: { type: 'paragraph' } }, []])(
    'renders nothing for %j',
    (value) => {
      expect(richTextRoot(value)).toBeNull();
      expect(html(value)).toBe('');
    }
  );
});

describe('heading anchors', () => {
  const body = doc(
    { type: 'heading', tag: 'h2', children: [text('Why it '), text('matters', 1)] },
    paragraph(text('Body')),
    { type: 'heading', tag: 'h3', children: [text('A detail')] },
    { type: 'heading', tag: 'h2', children: [text('Why it matters')] },
    { type: 'heading', tag: 'h2', children: [text('  ')] },
    { type: 'heading', tag: 'h2', children: [text('Main')] },
    { type: 'heading', tag: 'h2', children: [text('Café'), { type: 'linebreak' }, text('Ops')] }
  );

  it('lists the h2 sections with words, each with an anchor unique on the page', () => {
    expect(richTextHeadings(body)).toEqual([
      { id: 'why-it-matters', text: 'Why it matters' },
      { id: 'why-it-matters-2', text: 'Why it matters' },
      { id: 'main-2', text: 'Main' },
      { id: 'cafe-ops', text: 'Café Ops' }
    ]);
    expect(richTextHeadings(null)).toEqual([]);
  });

  it('gives the h2s those anchors only when asked', () => {
    const out = renderToStaticMarkup(<RichText value={body} anchors />);
    expect(out).toContain('<h2 id="why-it-matters">Why it <strong>matters</strong></h2>');
    expect(out).toContain('<h2 id="why-it-matters-2">Why it matters</h2>');
    expect(out).toContain('<h3>A detail</h3>');
    expect(out).toContain('<p>Body</p>');
    expect(html(body)).not.toContain(' id=');
  });
});

describe('PlainParagraphs', () => {
  it('splits on blank lines and keeps single line breaks', () => {
    const out = renderToStaticMarkup(<PlainParagraphs text={'One\nstill one\n\nTwo\n\n\n'} />);
    expect(out).toBe('<div><p>One<br/>still one</p><p>Two</p></div>');
  });

  it('escapes text', () => {
    expect(renderToStaticMarkup(<PlainParagraphs text='<b>x</b>' />)).toContain(
      '&lt;b&gt;x&lt;/b&gt;'
    );
  });
});
