import { describe, expect, it } from 'vitest';
import { BLOCK_TYPES, isBlockType } from '../blocks';
import { BLOCK_LAYOUTS } from '../design';
import { BLOCK_GUIDE, CONTENT_PATTERNS, GUIDE_TOPICS, PAGE_RULES, guideText } from './index';

/** Every word an agent reads from the guide, in one string. */
const allText = () => [...GUIDE_TOPICS, ...BLOCK_TYPES].map((t) => guideText(t) ?? '').join('\n');

/**
 * Words that must never appear in the guide. The guide talks about content patterns, never about
 * other companies or sites; add a name here if one ever slips in, so it cannot come back.
 */
const NEVER: readonly string[] = [];

describe('the block guide', () => {
  it('covers every block, and no block that does not exist', () => {
    expect(Object.keys(BLOCK_GUIDE).toSorted()).toEqual([...BLOCK_TYPES].toSorted());
  });

  it("lists exactly each block's layouts", () => {
    const layoutsOf = (type: string) =>
      [...((BLOCK_LAYOUTS as Record<string, readonly string[]>)[type] ?? [])].toSorted();
    const listed = BLOCK_TYPES.map((type) => [
      type,
      Object.keys(BLOCK_GUIDE[type].layouts ?? {}).toSorted()
    ]);
    expect(listed).toEqual(BLOCK_TYPES.map((type) => [type, layoutsOf(type)]));
  });

  it('points only at real blocks, with sane ranges', () => {
    const problems: string[] = [];
    for (const type of BLOCK_TYPES) {
      const guide = BLOCK_GUIDE[type];
      for (const n of guide.notFor) {
        if (n.use !== 'nothing' && !isBlockType(n.use)) problems.push(`${type} → unknown ${n.use}`);
        if (n.use === type) problems.push(`${type} points at itself`);
      }
      const { items, text, refs } = guide.budget ?? {};
      const ranges = [items?.count, items?.words, refs?.count, ...(text ?? []).map((t) => t.words)];
      for (const r of ranges) if (r && r[0] > r[1]) problems.push(`${type}: range ${r.join('–')}`);
    }
    for (const p of CONTENT_PATTERNS) {
      if (p.block === 'nothing') continue;
      if (!isBlockType(p.block)) problems.push(`pattern → unknown ${p.block}`);
      const layouts = (BLOCK_LAYOUTS as Record<string, readonly string[]>)[p.block] ?? [];
      if (p.layout && !layouts.includes(p.layout))
        problems.push(`pattern → ${p.block}/${p.layout}`);
    }
    expect(problems).toEqual([]);
  });
});

describe('guideText', () => {
  it('answers every topic and every block, and nothing else', () => {
    for (const topic of [...GUIDE_TOPICS, ...BLOCK_TYPES]) expect(guideText(topic)).toBeTruthy();
    expect(guideText('nonsense')).toBeNull();
    expect(guideText('toString')).toBeNull();
  });

  it('keeps each answer small enough for an agent', () => {
    for (const topic of GUIDE_TOPICS) expect(guideText(topic)!.length).toBeLessThan(24_000);
  });

  it('gives a block its use, layouts, budget and balance', () => {
    const text = guideText('accordion')!;
    expect(text).toContain(BLOCK_GUIDE.accordion.useFor);
    expect(text).toContain('- split:');
    expect(text).toContain('items: 3–8 items, 25–90 words each');
    expect(text).toContain('Balance:');
  });

  it('carries every page rule', () => {
    const text = allText();
    for (const group of Object.values(PAGE_RULES))
      for (const rule of group.rules) expect(text).toContain(rule);
  });

  it('names no site: no web addresses, no domains, nothing on the never list', () => {
    const text = allText();
    expect(text).not.toMatch(/https?:\/\/|www\./i);
    expect(text).not.toMatch(/\b[a-z0-9-]+\.(com|net|org|io|co|ai|dev|app|eu|uk|us)\b/i);
    for (const word of NEVER) expect(text.toLowerCase()).not.toContain(word.toLowerCase());
  });
});
