import { describe, expect, it } from 'vitest';
import { escapeHtml, leadEmail, leadRecipient, oneLine, secretMatches } from './email';

const lead = {
  id: '00000000-0000-4000-8000-000000000001',
  full_name: 'Ann <script>',
  email: 'ann@example.com',
  phone: null,
  company: 'Acme\r\nBcc: x@evil.test',
  details: 'Hello <b>there</b>',
  source_path: '/contact',
  created_at: '2026-01-01T00:00:00Z'
};

describe('lead email', () => {
  it('escapes visitor input in HTML and keeps the subject on one line', () => {
    const mail = leadEmail(lead, 'Example', 'https://admin.example.com/');
    expect(mail.subject).not.toMatch(/[\r\n]/);
    expect(mail.html).not.toContain('<script>');
    expect(mail.html).toContain('&lt;b&gt;there&lt;/b&gt;');
    expect(mail.text).toContain(
      'https://admin.example.com/dashboard/leads/00000000-0000-4000-8000-000000000001'
    );
    expect(mail.text).not.toContain('Phone:');
  });

  it('picks the recipient', () => {
    expect(leadRecipient({ lead_recipient: 'a@x.com', contact: {} })).toBe('a@x.com');
    expect(leadRecipient({ lead_recipient: null, contact: { emails: { sales: 's@x.com' } } })).toBe(
      's@x.com'
    );
    expect(leadRecipient({ lead_recipient: null, contact: {} })).toBeNull();
  });

  it('compares secrets safely', () => {
    expect(secretMatches('a'.repeat(40), 'a'.repeat(40))).toBe(true);
    expect(secretMatches('a'.repeat(40), 'b'.repeat(40))).toBe(false);
    expect(secretMatches('short', 'a'.repeat(40))).toBe(false);
    expect(secretMatches(null, 'x')).toBe(false);
    expect(secretMatches('x', undefined)).toBe(false);
  });

  it('helpers', () => {
    expect(escapeHtml(`"&'`)).toBe('&quot;&amp;&#39;');
    expect(oneLine('a\nb\u0000c')).toBe('a b c');
  });
});
