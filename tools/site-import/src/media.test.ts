import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { pageFileName } from './cli.ts';
import { parseSitemap } from './fetch.ts';
import { localMediaPath } from './media.ts';

const mediaDir = path.resolve('/tmp/media-root');

describe('localMediaPath', () => {
  it('mirrors same-site image paths under the media dir, ignoring www', () => {
    expect(localMediaPath('https://example.com/images/a/b.webp', 'www.example.com', mediaDir)).toBe(
      path.join(mediaDir, 'images/a/b.webp')
    );
  });

  it('rejects other hosts, traversal and non-image extensions', () => {
    expect(localMediaPath('https://evil.test/images/a.png', 'example.com', mediaDir)).toBeNull();
    expect(
      localMediaPath(
        'https://example.com/images/%2e%2e/%2e%2e/etc/passwd.png',
        'example.com',
        mediaDir
      )
    ).toBe(path.join(mediaDir, 'etc/passwd.png'));
    expect(localMediaPath('https://example.com/images/a.html', 'example.com', mediaDir)).toBeNull();
    expect(localMediaPath('not a url', 'example.com', mediaDir)).toBeNull();
  });
});

describe('parseSitemap', () => {
  it('returns unique <loc> URLs in order', () => {
    const xml = `<urlset><url><loc> https://a.test/ </loc></url><url><loc>https://a.test/x</loc></url>
      <url><loc>https://a.test/x</loc></url></urlset>`;
    expect(parseSitemap(xml)).toEqual(['https://a.test/', 'https://a.test/x']);
  });
});

describe('pageFileName', () => {
  it('maps paths to flat file names', () => {
    expect(pageFileName('/')).toBe('index.json');
    expect(pageFileName('/services/aws-engineering')).toBe('services__aws-engineering.json');
  });
});
