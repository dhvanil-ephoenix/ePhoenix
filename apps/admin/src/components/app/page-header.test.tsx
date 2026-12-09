import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PageHeader } from './page-header';

describe('PageHeader', () => {
  it('gives the page one h1, with its description and actions', () => {
    const html = renderToStaticMarkup(
      <PageHeader
        title='Pages'
        description='Every page on the site.'
        actions={<button>New page</button>}
      />
    );
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toContain('>Pages</h1>');
    expect(html).toContain('Every page on the site.');
    expect(html).toContain('<button>New page</button>');
  });

  it('leaves out what it is not given', () => {
    const html = renderToStaticMarkup(<PageHeader title='Media' />);
    expect(html).not.toContain('<p');
  });
});
