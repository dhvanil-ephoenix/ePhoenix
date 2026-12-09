import { describe, expect, it } from 'vitest';
import { schemaFor } from './fields';
import {
  CUSTOM_LIMITS,
  customBlockSchema,
  customElements,
  customElementSchema,
  ELEMENT_TYPES,
  ELEMENTS,
  embedSource
} from './custom';

let n = 0;
const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const MEDIA = '00000000-0000-4000-8000-0000000000aa';

const base = { align: null, hideOn: null, motion: null };
const heading = (text = 'Hello') => ({
  type: 'heading',
  id: id(),
  ...base,
  text,
  tag: 'h2',
  size: null,
  colour: null
});
const column = (...elements: unknown[]) => ({ id: id(), elements });
const row = (layout: string, ...columns: unknown[]) => ({
  id: id(),
  layout,
  gap: 'normal',
  valign: 'start',
  phoneOrder: 'normal',
  columns
});
const style = {
  background: 'sheet',
  photo: null,
  spacing: 'normal',
  width: 'normal',
  align: 'start'
};
const section = (...rows: unknown[]) => ({ name: null, style, rows });

/** One valid value of every element type. */
const samples: Record<string, object> = {
  heading: heading(),
  eyebrow: { type: 'eyebrow', id: id(), ...base, text: 'New' },
  text: {
    type: 'text',
    id: id(),
    ...base,
    body: {
      root: {
        type: 'root',
        children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Body' }] }]
      }
    }
  },
  image: {
    type: 'image',
    id: id(),
    ...base,
    image: MEDIA,
    cut: 'b',
    tint: true,
    ratio: '4:3',
    focal: { x: 40, y: 60 },
    caption: 'A team at work',
    href: '/about'
  },
  button: {
    type: 'button',
    id: id(),
    ...base,
    label: 'Talk to us',
    href: '/contact',
    variant: 'live'
  },
  list: { type: 'list', id: id(), ...base, items: ['One', 'Two'], style: 'check' },
  stat: { type: 'stat', id: id(), ...base, value: '98%', label: 'On time' },
  quote: { type: 'quote', id: id(), ...base, text: 'They ship.', cite: 'A client' },
  video: {
    type: 'video',
    id: id(),
    ...base,
    url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    title: 'Our story'
  },
  embed: {
    type: 'embed',
    id: id(),
    ...base,
    url: 'https://calendly.com/example/30min',
    title: 'Book a call',
    height: 'tall'
  },
  arrow: { type: 'arrow', id: id(), ...base, direction: 'down', length: 'long' },
  divider: { type: 'divider', id: id(), ...base },
  spacer: { type: 'spacer', id: id(), ...base, size: 'xl' },
  cards: {
    type: 'cards',
    id: id(),
    ...base,
    columns: 3,
    titleTag: 'h4',
    items: [{ image: MEDIA, title: 'Fast', text: 'Weeks, not months.', href: '/services' }]
  }
};

describe('custom elements', () => {
  it.each(ELEMENT_TYPES)('%s accepts a valid value unchanged', (type) => {
    expect(customElementSchema.parse(samples[type])).toEqual(samples[type]);
  });

  it.each(ELEMENT_TYPES)('%s has an admin form that accepts its value', (type) => {
    const {
      type: _type,
      id: _id,
      align: _a,
      hideOn: _h,
      motion: _m,
      ...own
    } = samples[type] as Record<string, unknown>;
    const form = Object.fromEntries(
      Object.entries(own).map(([key, value]) => [
        key,
        value === null ? '' : typeof value === 'number' ? String(value) : value
      ])
    );
    expect(schemaFor(ELEMENTS[type].fields).safeParse(form).success).toBe(true);
  });

  it('refuses values outside the theme', () => {
    expect(customElementSchema.safeParse({ ...samples.heading, tag: 'div' }).success).toBe(false);
    expect(customElementSchema.safeParse({ ...samples.heading, colour: '#ff0000' }).success).toBe(
      false
    );
    expect(
      customElementSchema.safeParse({ ...samples.button, href: 'javascript:alert(1)' }).success
    ).toBe(false);
    expect(customElementSchema.safeParse({ ...samples.image, cut: 'zigzag' }).success).toBe(false);
    expect(customElementSchema.safeParse({ ...samples.cards, titleTag: 'h1' }).success).toBe(false);
    expect(customElementSchema.safeParse({ type: 'script', id: id(), ...base }).success).toBe(
      false
    );
  });

  it('only embeds allowed providers', () => {
    expect(
      customElementSchema.safeParse({ ...samples.embed, url: 'https://evil.example/x' }).success
    ).toBe(false);
    expect(
      customElementSchema.safeParse({ ...samples.video, url: 'https://calendly.com/x' }).success
    ).toBe(false);
  });
});

describe('embedSource', () => {
  it('turns provider links into their embed sources', () => {
    expect(embedSource('https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'video')).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'
    );
    expect(embedSource('https://youtu.be/dQw4w9WgXcQ', 'video')).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'
    );
    expect(embedSource('https://vimeo.com/76979871', 'video')).toBe(
      'https://player.vimeo.com/video/76979871'
    );
    expect(embedSource('https://www.google.com/maps/embed?pb=abc', 'embed')).toBe(
      'https://www.google.com/maps/embed?pb=abc'
    );
    expect(embedSource('https://form.typeform.com/to/AbC123', 'embed')).toBe(
      'https://form.typeform.com/to/AbC123'
    );
  });

  it('refuses anything else', () => {
    for (const url of [
      'http://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://www.youtube.com.evil.example/watch?v=dQw4w9WgXcQ',
      'https://user:pw@calendly.com/x',
      'https://www.google.com/search?q=x',
      'javascript:alert(1)',
      'not a url',
      'https://www.youtube.com/watch?v=<script>'
    ]) {
      expect(embedSource(url, 'embed')).toBeNull();
    }
  });
});

describe('customBlockSchema', () => {
  it('accepts a section of rows, columns and elements', () => {
    const value = section(
      row('1-1', column(samples.heading, samples.text), column(samples.image)),
      row('1-1-1', column(samples.stat), column(), column(samples.button))
    );
    const parsed = customBlockSchema.parse(value);
    expect(customElements(parsed).map((el) => el.type)).toEqual([
      'heading',
      'text',
      'image',
      'stat',
      'button'
    ]);
  });

  it('accepts an empty section', () => {
    expect(customBlockSchema.safeParse(section()).success).toBe(true);
  });

  it('needs as many columns as the layout has', () => {
    const result = customBlockSchema.safeParse(section(row('1-2', column(heading()))));
    expect(result.success).toBe(false);
  });

  it('refuses an unknown layout', () => {
    expect(customBlockSchema.safeParse(section(row('5', column()))).success).toBe(false);
  });

  it('refuses two parts with the same id', () => {
    const twin = heading();
    expect(customBlockSchema.safeParse(section(row('1', column(twin, twin)))).success).toBe(false);
  });

  it('keeps to the limits', () => {
    const rows = Array.from({ length: CUSTOM_LIMITS.rows + 1 }, () => row('1', column()));
    expect(customBlockSchema.safeParse(section(...rows)).success).toBe(false);
    const full = () => column(...Array.from({ length: 20 }, () => heading()));
    const many = Array.from({ length: 7 }, () => row('1', full()));
    // 7 × 20 = 140 elements, over the section's 120.
    expect(customBlockSchema.safeParse(section(...many)).success).toBe(false);
    const crowded = column(...Array.from({ length: 21 }, () => heading()));
    expect(customBlockSchema.safeParse(section(row('1', crowded))).success).toBe(false);
  });

  it('needs the photo for a photo background', () => {
    const value = { ...section(), style: { ...style, background: 'photo' } };
    expect(customBlockSchema.safeParse(value).success).toBe(false);
    expect(
      customBlockSchema.safeParse({ ...value, style: { ...value.style, photo: MEDIA } }).success
    ).toBe(true);
  });
});
