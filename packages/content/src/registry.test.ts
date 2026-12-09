import { z } from 'zod';
import { describe, expect, it } from 'vitest';
import { blockRegistry, BLOCK_TYPES } from './blocks';
import { defineBlock, getBlockDefinition } from './registry';

describe('block registry', () => {
  const quote = defineBlock({
    type: 'custom_quote',
    label: 'Quote',
    schema: z.object({ text: z.string().min(1) }),
    fields: [{ name: 'text', label: 'Quote', type: 'textarea', required: true }]
  });

  it('keeps the definition as given', () => {
    expect(quote.type).toBe('custom_quote');
    expect(quote.schema.safeParse({ text: 'Hi' }).success).toBe(true);
  });

  it('looks blocks up by type without inherited keys', () => {
    expect(getBlockDefinition('custom_quote', { custom_quote: quote })).toBe(quote);
    expect(getBlockDefinition('toString', blockRegistry)).toBeUndefined();
    expect(getBlockDefinition('missing', blockRegistry)).toBeUndefined();
  });

  it('holds the 26 page blocks, frozen, each with its own type', () => {
    expect(BLOCK_TYPES).toEqual([
      'hero',
      'logo_wall',
      'stats',
      'highlights',
      'cards',
      'process',
      'text_media',
      'quote',
      'testimonials',
      'faq',
      'team',
      'cta_banner',
      'rich_text',
      'lead_form',
      'collection_grid',
      'case_studies',
      'custom',
      'tabs',
      'accordion',
      'comparison',
      'statement',
      'engagement',
      'tech_stack',
      'offices',
      'jump_nav',
      'shared_section'
    ]);
    expect(Object.isFrozen(blockRegistry)).toBe(true);
    for (const type of BLOCK_TYPES) expect(blockRegistry[type].type).toBe(type);
  });
});
