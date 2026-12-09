import { describe, expect, it } from 'vitest';
import { clientKey, clientLinkLabel, clientPeeks } from './client-peek-data';

describe('clientKey', () => {
  it('matches the ways one company is named across clients, testimonials and case studies', () => {
    expect(clientKey('P.B. Tractors Pvt. Ltd.')).toBe(clientKey('P&B Tractors'));
    expect(clientKey('The Bullion Jewellers Association')).toBe(clientKey('The Bullion Jewellers'));
    expect(clientKey('Poisedon Overseas LLP')).toBe('poisedonoverseas');
    expect(clientKey(null)).toBe('');
  });
});

describe('clientLinkLabel', () => {
  it('names the app store for app links and says website otherwise', () => {
    expect(clientLinkLabel('https://play.google.com/store/apps/details?id=x')).toBe(
      'View on Google Play'
    );
    expect(clientLinkLabel('https://apps.apple.com/app/id1')).toBe('View on the App Store');
    expect(clientLinkLabel('https://acme.example/')).toBe('Visit website');
    expect(clientLinkLabel('not a url')).toBe('Visit website');
  });
});

describe('clientPeeks', () => {
  const logo = { src: 'https://cdn/l.webp', width: 200, height: 80, alt: '' };
  const clients = [
    { id: '1', name: 'P.B. Tractors Pvt. Ltd.', url: 'https://pb.example/', logo_media_id: 'a' },
    {
      id: '2',
      name: 'Bullion App',
      url: 'https://play.google.com/store/apps/details?id=b',
      logo_media_id: 'b'
    },
    { id: '3', name: 'Quiet Co', url: null, logo_media_id: 'c' }
  ];
  const testimonials = [
    { quote: 'Great tractors.', author: 'Ravi', role: 'CEO', company: 'P.B. Tractors Pvt. Ltd.' }
  ];
  const caseStudies = [{ slug: 'pb-tractors', client_name: 'P&B Tractors' }];

  it('pairs a client with its testimonial and case study, else its own link', () => {
    const [pb, app, quiet] = clientPeeks(clients, testimonials, caseStudies, { a: logo });
    expect(pb).toMatchObject({
      name: 'P.B. Tractors Pvt. Ltd.',
      logo,
      quote: 'Great tractors.',
      quoteBy: 'Ravi, CEO',
      action: { label: 'Read the case study', href: '/case-studies/pb-tractors' }
    });
    expect(app?.action).toEqual({
      label: 'View on Google Play',
      href: 'https://play.google.com/store/apps/details?id=b'
    });
    expect(app?.quote).toBeNull();
    expect(quiet?.action).toBeNull();
    expect(quiet?.logo).toBeNull();
  });
});
