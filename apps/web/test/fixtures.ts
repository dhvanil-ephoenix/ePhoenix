import type { Section } from '@ephoenix/content';

/** Shared fixtures for block tests (valid against the @ephoenix/content schemas). */
export const ids = {
  s1: '00000000-0000-4000-8000-000000000001',
  s2: '00000000-0000-4000-8000-000000000002',
  s3: '00000000-0000-4000-8000-000000000003',
  img: '00000000-0000-4000-8000-0000000000a1',
  img2: '00000000-0000-4000-8000-0000000000a2',
  faq1: '00000000-0000-4000-8000-0000000000f1',
  faq2: '00000000-0000-4000-8000-0000000000f2'
} as const;

export const text = (value: string, format = 0) => ({
  type: 'text',
  text: value,
  format,
  version: 1
});
export const paragraph = (...children: object[]) => ({ type: 'paragraph', children, version: 1 });
export const doc = (...children: object[]) => ({ root: { type: 'root', children, version: 1 } });

export const heroData = {
  eyebrow: 'Eyebrow',
  headline: 'Build software that ships',
  highlight: 'that ships',
  subline: 'A short subline.',
  primaryCta: { label: 'Talk to us', href: '/contact' },
  secondaryCta: { label: 'See work', href: '/case-studies' },
  image: ids.img,
  focal: { x: 30, y: 60 },
  messages: ['First message', 'Second message', 'Third message'],
  proof: [
    { icon: 'star', text: 'Rated highly' },
    { icon: 'check', text: 'On time' },
    { icon: 'none', text: 'Plain' }
  ]
} as const;

export const section = (
  type: string,
  data: object,
  extra: Partial<{ id: string; hidden: boolean }> = {}
) => ({ id: extra.id ?? ids.s1, type, hidden: extra.hidden ?? false, data }) as unknown as Section;

export const media = {
  [ids.img]: {
    src: 'https://cdn.example/hero.webp',
    width: 1600,
    height: 1200,
    alt: 'Team at work'
  },
  [ids.img2]: { src: 'https://cdn.example/card.webp', width: 800, height: 600, alt: 'Card image' }
};
