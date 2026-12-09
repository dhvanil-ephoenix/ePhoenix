// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import {
  NAV_SCROLL_START,
  enterRatio,
  fieldPieceVars,
  groupLines,
  navScroll,
  numberItemGroups,
  observeArrivals,
  parseTrackPoint,
  signalBearing,
  trackProgress,
  voicesPhotoSize,
  voicesTintVars,
  wheelStep,
  wheelTarget,
  wheelUnit,
  type ObserverFactory
} from './motion';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('numberItemGroups', () => {
  it('sets --i and --n on each item of a group', () => {
    document.body.innerHTML = '<ul data-8b-items=":scope > li"><li></li><li></li><li></li></ul>';
    numberItemGroups(document);
    const items = [...document.querySelectorAll('li')];
    expect(items.map((li) => li.style.getPropertyValue('--i'))).toEqual(['0', '1', '2']);
    expect(items.map((li) => li.style.getPropertyValue('--n'))).toEqual(['3', '3', '3']);
  });

  it('skips a group with an invalid selector without throwing', () => {
    document.body.innerHTML = '<ul data-8b-items="::::"><li></li></ul>';
    expect(() => numberItemGroups(document)).not.toThrow();
    expect(document.querySelector('li')?.style.getPropertyValue('--i')).toBe('');
  });
});

describe('enterRatio', () => {
  const el = (value?: string) => {
    const div = document.createElement('div');
    if (value !== undefined) div.setAttribute('data-8b-enter', value);
    return div;
  };

  it('defaults to 88%', () => expect(enterRatio(el())).toBe(0.88));
  it('reads data-8b-enter as a percentage', () => expect(enterRatio(el('85'))).toBe(0.85));
  it.each(['-1', '101', 'abc', ''])('falls back to 88%% for %j', (value) => {
    expect(enterRatio(el(value))).toBe(0.88);
  });
});

describe('observeArrivals', () => {
  type Fake = {
    callback: IntersectionObserverCallback;
    options: IntersectionObserverInit;
    observed: Element[];
    unobserved: Element[];
    disconnected: boolean;
    instance: IntersectionObserver;
  };

  function fakeFactory() {
    const created: Fake[] = [];
    const factory: ObserverFactory = (callback, options) => {
      const fake = {
        callback,
        options,
        observed: [],
        unobserved: [],
        disconnected: false
      } as unknown as Fake;
      fake.instance = {
        observe: (el: Element) => fake.observed.push(el),
        unobserve: (el: Element) => fake.unobserved.push(el),
        disconnect: () => {
          fake.disconnected = true;
        }
      } as unknown as IntersectionObserver;
      created.push(fake);
      return fake.instance;
    };
    return { created, factory };
  }

  const entry = (target: Element, isIntersecting: boolean, top: number, rootBottom = 880) =>
    ({
      target,
      isIntersecting,
      boundingClientRect: { top } as DOMRectReadOnly,
      rootBounds: { bottom: rootBottom } as DOMRectReadOnly
    }) as IntersectionObserverEntry;

  it('groups elements by arrival point, one observer each', () => {
    document.body.innerHTML =
      '<p data-8b-motion="settle"></p><p data-8b-motion="rule"></p><p data-8b-motion="cut" data-8b-enter="50"></p>';
    const { created, factory } = fakeFactory();
    observeArrivals(document, factory);
    expect(created).toHaveLength(2);
    expect(created[0]?.options.rootMargin).toBe('0px 0px -12% 0px');
    expect(created[0]?.observed).toHaveLength(2);
    expect(created[1]?.options.rootMargin).toBe('0px 0px -50% 0px');
  });

  it('marks intersecting and already-passed elements, leaves the rest', () => {
    document.body.innerHTML =
      '<p id="a" data-8b-motion="settle"></p><p id="b" data-8b-motion="settle"></p><p id="c" data-8b-motion="settle"></p>';
    const { created, factory } = fakeFactory();
    observeArrivals(document, factory);
    const [a, b, c] = ['a', 'b', 'c'].map((id) => document.getElementById(id) as Element);
    const fake = created[0] as Fake;
    fake.callback(
      [
        entry(a as Element, true, 400),
        entry(b as Element, false, -300),
        entry(c as Element, false, 1200)
      ],
      fake.instance
    );
    expect(a?.classList.contains('is-in')).toBe(true);
    expect(b?.classList.contains('is-in')).toBe(true);
    expect(c?.classList.contains('is-in')).toBe(false);
    expect(fake.unobserved).toEqual([a, b]);
  });

  it('ignores elements that are already in', () => {
    document.body.innerHTML = '<p class="is-in" data-8b-motion="settle"></p>';
    const { created, factory } = fakeFactory();
    observeArrivals(document, factory);
    expect(created).toHaveLength(0);
  });

  it('disconnects every observer on cleanup', () => {
    document.body.innerHTML =
      '<p data-8b-motion="settle"></p><p data-8b-motion="cut" data-8b-enter="50"></p>';
    const { created, factory } = fakeFactory();
    const cleanup = observeArrivals(document, factory);
    cleanup();
    expect(created.every((fake) => fake.disconnected)).toBe(true);
  });
});

describe('navScroll', () => {
  const scroll = (...ys: number[]) =>
    ys.reduce((state, y) => navScroll(state, y, false), NAV_SCROLL_START);

  it('fills the bar once the page moves', () => {
    expect(scroll(5).scrolled).toBe(false);
    expect(scroll(9).scrolled).toBe(true);
  });

  it('hides once past 90px after more than 30px of travel down, and shows after 30px up', () => {
    // Travel adds up while going down; above 90px the bar stays.
    expect(scroll(50).hidden).toBe(false);
    expect(scroll(50, 95).hidden).toBe(true);
    // Turning back resets the travel: 15px up is not enough, 35px is.
    expect(scroll(200, 300, 285).hidden).toBe(true);
    expect(scroll(200, 300, 265).hidden).toBe(false);
  });

  it('always shows near the top', () => {
    expect(scroll(200, 300, 80).hidden).toBe(false);
  });

  it('changes nothing but the position while the menu is open', () => {
    const state = navScroll(scroll(200, 300), 400, true);
    expect(state.hidden).toBe(true);
    expect(state.y).toBe(400);
  });
});

describe('smooth wheel', () => {
  it('turns lines and pages into pixels', () => {
    expect(wheelUnit(0, 900)).toBe(1);
    expect(wheelUnit(1, 900)).toBe(40);
    expect(wheelUnit(2, 900)).toBe(900);
  });

  it('keeps the target inside the page', () => {
    expect(wheelTarget(100, 100, 1000)).toBe(195);
    expect(wheelTarget(10, -100, 1000)).toBe(0);
    expect(wheelTarget(990, 100, 1000)).toBe(1000);
  });

  it('closes on the target and snaps within half a pixel', () => {
    const next = wheelStep(0, 100, 16);
    expect(next).toBeGreaterThan(0);
    expect(next).toBeLessThan(100);
    expect(wheelStep(99.8, 100, 16)).toBe(100);
  });
});

describe('scroll tracking', () => {
  it('parses percentages and names', () => {
    expect(parseTrackPoint('0% 50%')).toEqual([0, 0.5]);
    expect(parseTrackPoint('top center')).toEqual([0, 0.5]);
    expect(parseTrackPoint('bottom bottom')).toEqual([1, 1]);
  });

  it('runs from 0 to 1 as the element crosses the viewport point', () => {
    const from = parseTrackPoint('0% 50%');
    const to = parseTrackPoint('100% 50%');
    // A 200px item in a 1000px viewport: active while its top is above 500 and its bottom below.
    expect(trackProgress({ top: 600, height: 200 }, 1000, from, to)).toBe(0);
    expect(trackProgress({ top: 400, height: 200 }, 1000, from, to)).toBe(0.5);
    expect(trackProgress({ top: 200, height: 200 }, 1000, from, to)).toBe(1);
  });
});

describe('measured scenes', () => {
  it('field notes pile each photo 92% of the way to the stage centre', () => {
    const vars = fieldPieceVars({ x: 0, y: 0, w: 1000, h: 600 }, { x: 0, y: 0, w: 200, h: 100 });
    expect(vars['--field-piece-x']).toBe('368px');
    expect(vars['--field-piece-y']).toBe('230px');
  });

  it('voices start the tint as a card enters and hold less the further it has travelled', () => {
    const vars = voicesTintVars({ x: 1500, y: 0, w: 300, h: 400 }, 1440);
    expect(vars['--voices-tint-start']).toBe('60px');
    expect(vars['--voices-tint-hold']).toBe('30%');
  });

  it("signals use Halyard's six bearings, then two more, then repeat", () => {
    expect([0, 1, 2, 3, 4, 5].map(signalBearing)).toEqual([38, 24, 12, -30, 56, -46]);
    expect(signalBearing(6)).toBe(30);
    expect(signalBearing(8)).toBe(38);
  });
});

describe('groupLines', () => {
  it('starts a new line when a word sits more than 2px lower', () => {
    expect(groupLines([10, 10, 11, 60, 60, 110])).toEqual([[0, 1, 2], [3, 4], [5]]);
    expect(groupLines([])).toEqual([]);
  });
});

describe('voicesPhotoSize', () => {
  it('keeps the stylesheet height when every card fits the screen', () => {
    expect(voicesPhotoSize({ viewport: 1080, chrome: 300, text: 200, max: 420 })).toBe(420);
  });

  it('shrinks the photos so the longest quote stays on screen', () => {
    // 900 - 300 - 320 - 8 = 272
    expect(voicesPhotoSize({ viewport: 900, chrome: 300, text: 320, max: 396 })).toBe(272);
  });

  it('never goes below the minimum', () => {
    expect(voicesPhotoSize({ viewport: 600, chrome: 300, text: 320, max: 396 })).toBe(140);
  });
});
