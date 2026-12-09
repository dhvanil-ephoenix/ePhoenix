import { customBlockSchema } from '@ephoenix/content';
import { describe, expect, it, vi } from 'vitest';
import { renderServer } from '@/test/render-server';

vi.mock('next/link', async () => ({ default: (await import('../test-mocks')).MockLink }));
vi.mock('next/image', async () => ({ default: (await import('../test-mocks')).MockImage }));

const { SplitLines } = await import('../halyard/split-lines');
const { CustomSection } = await import('./custom-section');
const { sectionMediaIds } = await import('../blocks/sections');
const { sheetGroups } = await import('../blocks/sheets');

let n = 0;
const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const PHOTO = '00000000-0000-4000-8000-0000000000aa';
const media = {
  [PHOTO]: { src: 'https://cdn.example/p.webp', width: 1200, height: 800, alt: 'A team at work' }
};
const base = { align: null, hideOn: null, motion: null };

const block = (style: object = {}) =>
  customBlockSchema.parse({
    name: 'Promo',
    style: {
      background: 'sheet',
      photo: null,
      spacing: 'normal',
      width: 'normal',
      align: 'start',
      ...style
    },
    rows: [
      {
        id: id(),
        layout: '2-1',
        gap: 'loose',
        valign: 'center',
        phoneOrder: 'reverse',
        columns: [
          {
            id: id(),
            elements: [
              { type: 'eyebrow', id: id(), ...base, text: 'New' },
              {
                type: 'heading',
                id: id(),
                ...base,
                text: 'Built by you',
                tag: 'h2',
                size: null,
                colour: 'blue'
              },
              {
                type: 'button',
                id: id(),
                ...base,
                label: 'Talk to us',
                href: '/contact',
                variant: 'live'
              },
              {
                type: 'list',
                id: id(),
                ...base,
                hideOn: 'phone',
                items: ['One', 'Two'],
                style: 'check'
              }
            ]
          },
          {
            id: id(),
            elements: [
              {
                type: 'image',
                id: id(),
                ...base,
                motion: 'rise',
                image: PHOTO,
                cut: 'none',
                tint: false,
                ratio: '4:3',
                focal: { x: 30, y: 70 },
                caption: 'Our studio',
                href: null
              }
            ]
          }
        ]
      },
      {
        id: id(),
        layout: '1',
        gap: 'normal',
        valign: 'start',
        phoneOrder: 'normal',
        columns: [
          {
            id: id(),
            elements: [
              {
                type: 'video',
                id: id(),
                ...base,
                url: 'https://youtu.be/dQw4w9WgXcQ',
                title: 'Our story'
              },
              { type: 'arrow', id: id(), ...base, direction: 'down', length: 'short' },
              {
                type: 'cards',
                id: id(),
                ...base,
                columns: 2,
                titleTag: 'h4',
                items: [{ image: PHOTO, title: 'Fast', text: 'Weeks.', href: '/services' }]
              }
            ]
          }
        ]
      }
    ]
  });

const html = (node: React.ReactNode) => renderServer(node, [SplitLines]);

describe('CustomSection', () => {
  it('renders rows, columns and every element in the theme', async () => {
    const out = await html(
      <CustomSection data={block()} media={media} headingId='h-1' sectionId='s-1' />
    );
    expect(out).toContain('class="hx-custom"');
    expect(out).toContain('data-layout="2-1"');
    expect(out).toContain('data-phone-order="reverse"');
    // The first heading names the section, in the chosen colour, at the default size.
    expect(out).toContain('aria-labelledby="h-1"');
    expect(out).toMatch(/<h2[^>]*id="h-1"[^>]*>|<h2[^>]*data-heading-size="large"/);
    expect(out).toContain('data-colour="blue"');
    expect(out).toContain('<p class="m-text-4 custom__eyebrow">New</p>');
    expect(out).toContain('class="m-btn-3"');
    expect(out).toContain('data-style="check"');
    expect(out).toContain('data-hide="phone"');
    // The photo: straight cut, its shape and focal point, its caption and library alt text.
    expect(out).toContain('data-cut="none"');
    expect(out).toContain('--custom-ratio:4 / 3');
    expect(out).toContain('--custom-fx:30%');
    expect(out).toContain('alt="A team at work"');
    expect(out).toContain('Our studio</figcaption>');
    expect(out).toContain('data-motion="rise"');
    // Video through the allow-list, sandboxed.
    expect(out).toContain('src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"');
    expect(out).toContain('sandbox="allow-scripts allow-same-origin');
    expect(out).toContain('data-direction="down"');
    expect(out).toContain('<h4 class="m-text-5 custom__card-title">');
    // Not marked for the admin outside a draft preview.
    expect(out).not.toContain('data-edit-id');
  });

  it('marks its parts in a draft preview', async () => {
    const out = await html(
      <CustomSection data={block()} media={media} headingId='h' sectionId='s-9' editable />
    );
    expect(out).toContain('data-edit-id="s-9"');
    expect(out.match(/data-edit-id=/g)?.length).toBeGreaterThan(5);
  });

  it('draws its own navy or photo sheet with light type', async () => {
    const navy = await html(
      <CustomSection
        data={block({ background: 'navy' })}
        media={media}
        headingId='h'
        sectionId='s'
      />
    );
    expect(navy).toContain('<div class="hx-sheet" data-tone="navy">');
    expect(navy).toContain('data-dark=""');
    const photo = await html(
      <CustomSection
        data={block({ background: 'photo', photo: PHOTO })}
        media={media}
        headingId='h'
        sectionId='s'
      />
    );
    expect(photo).toContain('data-tone="photo"');
    expect(photo).toContain('custom__backdrop');
  });

  it('renders nothing for an empty section', async () => {
    const empty = customBlockSchema.parse({
      name: null,
      style: {
        background: 'sheet',
        photo: null,
        spacing: 'normal',
        width: 'normal',
        align: 'start'
      },
      rows: []
    });
    expect(
      await html(<CustomSection data={empty} media={media} headingId='h' sectionId='s' />)
    ).toBe('');
  });
});

describe('custom sections on the page', () => {
  const section = (style: object) => ({
    id: id(),
    type: 'custom' as const,
    hidden: false,
    data: block(style)
  });

  it('loads their photos: background, images and card images', () => {
    const ids = sectionMediaIds([section({ background: 'photo', photo: PHOTO })]);
    expect(ids.filter((value) => value === PHOTO)).toHaveLength(3);
  });

  it('sit on the sheet tone their editor chose, or on their own', () => {
    const groups = sheetGroups([
      section({ background: 'sheet_alt' }),
      section({ background: 'sheet' }),
      section({ background: 'navy' }),
      section({ background: 'ground' })
    ]);
    expect(groups).toEqual([
      { kind: 'sheet', tone: 'b', indexes: [0] },
      { kind: 'sheet', tone: 'a', indexes: [1] },
      { kind: 'bare', index: 2 },
      { kind: 'bare', index: 3 }
    ]);
  });
});
