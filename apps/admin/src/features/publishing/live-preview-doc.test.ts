import { describe, expect, it } from 'vitest';
import { livePreviewDoc } from './live-preview-doc';

const id = (n: number) => `6f1c8a52-1111-4222-8333-94445555666${n}`;

describe('livePreviewDoc', () => {
  it('builds each section on its own and marks the ones that do not validate', () => {
    const doc = livePreviewDoc('page', {
      title: 'About',
      path: '/about',
      sections: [
        { id: id(1), type: 'quote', hidden: false, data: { quote: 'Ship it.', attribution: '' } },
        { id: id(2), type: 'quote', hidden: false, data: { quote: '', attribution: '' } },
        { id: id(3), type: 'quote', hidden: true, data: { quote: '', attribution: '' } }
      ]
    });
    expect(doc.title).toBe('About');
    expect(doc.path).toBe('/about');
    expect(doc.sections[0]).toEqual({
      id: id(1),
      type: 'quote',
      hidden: false,
      data: {
        quote: 'Ship it.',
        attribution: null,
        design: { tone: null, spacing: null, navLabel: null }
      }
    });
    expect(doc.sections[1]).toMatchObject({ id: id(2), type: 'quote', invalid: true });
    expect((doc.sections[1] as { message: string }).message).toMatch(/quote/i);
    // Hidden: sent as hidden, never as a notice.
    expect(doc.sections[2]).toEqual({ id: id(3), type: 'quote', hidden: true });
  });

  it('adds a case study’s client and facts', () => {
    const doc = livePreviewDoc('case_study', {
      title: 'Ledger',
      slug: 'ledger',
      client_name: '  Acme  ',
      facts: { duration: '6 weeks', industry: null, services: null, technologies: [] },
      sections: []
    });
    expect(doc.caseStudy).toEqual({
      clientName: 'Acme',
      facts: { duration: '6 weeks', industry: null, services: null, technologies: [] }
    });
  });
});
