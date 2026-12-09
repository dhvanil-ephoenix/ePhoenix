import { describe, expect, it } from 'vitest';
import { mailtoLink, safeLink, telLink } from './links';

describe('safeLink', () => {
  it.each([
    ['/', { kind: 'internal', href: '/' }],
    ['/services/ai', { kind: 'internal', href: '/services/ai' }],
    ['/services#cloud-devops', { kind: 'internal', href: '/services#cloud-devops' }],
    [
      'https://www.linkedin.com/company/x',
      { kind: 'external', href: 'https://www.linkedin.com/company/x' }
    ]
  ])('%j is a link', (href, expected) => expect(safeLink(href)).toEqual(expected));

  it.each([
    'javascript:alert(1)',
    'JAVASCRIPT:alert(1)',
    'data:text/html,<script>',
    'http://insecure.example',
    '//evil.example',
    '/\\evil.example',
    'mailto:x@y.z',
    'about',
    '/services#<script>',
    '#top',
    '/services#',
    '',
    null,
    undefined
  ])('%j is not a link', (href) => expect(safeLink(href)).toBeNull());
});

describe('mailtoLink', () => {
  it('links a valid address', () =>
    expect(mailtoLink('sales@acme.example')).toEqual({
      kind: 'mailto',
      href: 'mailto:sales@acme.example'
    }));
  it.each(['not an email', 'a@b', 'x@y.z?cc=evil@x.y', '', null])('rejects %j', (value) =>
    expect(mailtoLink(value)).toBeNull()
  );
});

describe('telLink', () => {
  it('keeps digits and a leading +', () =>
    expect(telLink('+91 87350 57419')).toEqual({ kind: 'tel', href: 'tel:+918735057419' }));
  it.each(['call me', '12', 'javascript:1', '+91 87350 57419;ext', null])('rejects %j', (value) =>
    expect(telLink(value)).toBeNull()
  );
});
