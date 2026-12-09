// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { placeAt, scrollFor, sectionMarks, sectionOf } from './preview-scroll';

const marks = [
  { id: 'a', top: 100 },
  { id: 'b', top: 600 },
  { id: 'c', top: 1000 }
];

describe('preview scroll places', () => {
  it('names the section the viewport top is in and how far into it', () => {
    expect(placeAt(350, marks, 1500)).toEqual({ sectionId: 'a', fraction: 0.5 });
    expect(placeAt(600, marks, 1500)).toEqual({ sectionId: 'b', fraction: 0 });
    // The last section runs to the end of the scroll range.
    expect(placeAt(1250, marks, 1500)).toEqual({ sectionId: 'c', fraction: 0.5 });
    expect(placeAt(50, marks, 1500)).toEqual({ sectionId: null, fraction: 0.5 });
    expect(placeAt(0, [], 0)).toEqual({ sectionId: null, fraction: 0 });
  });

  it('finds the same place on a taller layout', () => {
    const tall = [
      { id: 'a', top: 200 },
      { id: 'b', top: 1400 },
      { id: 'c', top: 2200 }
    ];
    const place = placeAt(350, marks, 1500);
    expect(scrollFor(place, tall, 3000)).toBe(800);
    expect(scrollFor({ sectionId: null, fraction: 0.5 }, tall, 3000)).toBe(100);
    expect(scrollFor({ sectionId: 'c', fraction: 1 }, tall, 3000)).toBe(3000);
  });

  it('gives no position for a section the layout does not have, and clamps bad fractions', () => {
    expect(scrollFor({ sectionId: 'zzz', fraction: 0.5 }, marks, 1500)).toBeNull();
    expect(scrollFor({ sectionId: 'a', fraction: 7 }, marks, 1500)).toBe(600);
    expect(scrollFor({ sectionId: 'a', fraction: Number.NaN }, marks, 1500)).toBe(100);
  });
});

describe('preview sections in the page', () => {
  it('finds each section by its heading id, once per block, and the section a click is in', () => {
    document.body.innerHTML = `
      <header><h2 id="s-outside">Not in main</h2></header>
      <main>
        <section data-8b-section="thesis"><h1 id="s-one">One</h1><p id="p1">Text</p></section>
        <div class="hx-block">
          <section data-8b-section="index">
            <h2 id="s-two">Two</h2>
            <section class="cell"><h3 id="s-two-sub">Not a section heading of its own</h3><a id="link">Go</a></section>
          </section>
        </div>
        <nav class="hx-jumpnav"><a id="jump">Jump</a></nav>
      </main>`;
    expect(sectionMarks(document).map((m) => m.id)).toEqual(['one', 'two']);
    expect(sectionOf(document.getElementById('p1')!)).toBe('one');
    expect(sectionOf(document.getElementById('link')!)).toBe('two');
    expect(sectionOf(document.getElementById('jump')!)).toBeNull();
  });

  it("takes the live preview's section marks first, headed or not", () => {
    document.body.innerHTML = `
      <main>
        <div class="hx-block" data-edit-section="hero-1" data-edit-label="Hero">
          <section data-8b-section="thesis"><p id="said">No heading here</p></section>
        </div>
        <div class="hx-block" data-edit-section="faq-2" data-edit-label="FAQ">
          <section data-8b-section="faq"><h2 id="s-faq-2">Questions</h2><a id="q">Q</a></section>
        </div>
      </main>`;
    expect(sectionMarks(document).map((m) => m.id)).toEqual(['hero-1', 'faq-2']);
    expect(sectionOf(document.getElementById('said')!)).toBe('hero-1');
    expect(sectionOf(document.getElementById('q')!)).toBe('faq-2');
  });
});
