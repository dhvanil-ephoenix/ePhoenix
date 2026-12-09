// @vitest-environment happy-dom
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Carousel } from './carousel';
import { JumpNav } from './jump-nav';
import { OfficeMap } from './office-map';
import { PANEL_MS, PanelsRow } from './panels-row';
import { ShowcaseRow } from './showcase-row';
import { VideoDialog } from './video-dialog';
import { Tabs } from './tabs';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

const render = (node: ReactNode) => act(() => root.render(node));

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe('Carousel', () => {
  it('labels the region and each slide, and counts them', () => {
    render(<Carousel label='Case studies' slides={['One', 'Two', 'Three']} />);
    const region = container.querySelector('[role="region"]')!;
    expect(region.getAttribute('aria-label')).toBe('Case studies');
    expect(region.getAttribute('aria-roledescription')).toBe('carousel');
    const slides = [...container.querySelectorAll('[aria-roledescription="slide"]')];
    expect(slides.map((s) => s.getAttribute('aria-label'))).toEqual(['1 of 3', '2 of 3', '3 of 3']);
    expect(container.querySelector('.carousel__count')?.textContent).toBe('1 of 3');
  });

  const button = (label: string) =>
    container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;

  it('starts with "previous" off and scrolls the track by one slide on "next"', () => {
    render(<Carousel label='Quotes' slides={['One', 'Two']} />);
    const [previous, next] = [button('Previous slide'), button('Next slide')];
    expect(previous?.disabled).toBe(true);
    const track = container.querySelector<HTMLElement>('.carousel__track')!;
    const scrollTo = vi.fn<(options: ScrollToOptions) => void>();
    track.scrollTo = scrollTo as never;
    act(() => next!.click());
    expect(scrollTo).toHaveBeenCalledOnce();
  });

  describe('moving by itself', () => {
    /** An IntersectionObserver that reports the carousel on screen. */
    class OnScreen {
      constructor(private readonly report: IntersectionObserverCallback) {}
      observe() {
        this.report([{ isIntersecting: true } as IntersectionObserverEntry], this as never);
      }
      disconnect() {}
    }

    const setup = (props: { autoplay?: boolean; interval?: number } = {}) => {
      vi.stubGlobal('IntersectionObserver', OnScreen);
      render(<Carousel label='Quotes' slides={['One', 'Two', 'Three']} {...props} />);
      const track = container.querySelector<HTMLElement>('.carousel__track')!;
      const scrollTo = vi.fn<(options: ScrollToOptions) => void>();
      track.scrollTo = scrollTo as never;
      return { track, scrollTo };
    };

    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('moves on after the interval, and stays quiet to screen readers while it does', () => {
      const { track, scrollTo } = setup({ interval: 3000 });
      expect(track.getAttribute('aria-live')).toBe('off');
      act(() => vi.advanceTimersByTime(2999));
      expect(scrollTo).not.toHaveBeenCalled();
      act(() => vi.advanceTimersByTime(1));
      expect(scrollTo).toHaveBeenCalledOnce();
    });

    it('stops for good on the pause button, and starts again on play', () => {
      const { track, scrollTo } = setup();
      act(() => button('Stop the slides moving').click());
      expect(track.getAttribute('aria-live')).toBe('polite');
      act(() => vi.advanceTimersByTime(60_000));
      expect(scrollTo).not.toHaveBeenCalled();
      act(() => button('Let the slides move').click());
      act(() => vi.advanceTimersByTime(6000));
      expect(scrollTo).toHaveBeenCalledOnce();
    });

    it('never moves by itself for visitors who ask for reduced motion', () => {
      vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));
      const { scrollTo } = setup();
      act(() => vi.advanceTimersByTime(60_000));
      expect(scrollTo).not.toHaveBeenCalled();
      expect(button('Let the slides move')).not.toBeNull();
    });

    it('does not move, and has no pause button, when autoplay is off', () => {
      const { scrollTo } = setup({ autoplay: false });
      act(() => vi.advanceTimersByTime(60_000));
      expect(scrollTo).not.toHaveBeenCalled();
      expect(container.querySelector('.carousel__play')).toBeNull();
    });
  });

  it('shows no controls for a single slide', () => {
    render(<Carousel label='Quotes' slides={['Only']} />);
    expect(container.querySelector('.carousel__controls')).toBeNull();
  });
});

describe('PanelsRow (photo-panels hero)', () => {
  class OnScreen {
    constructor(private readonly report: IntersectionObserverCallback) {}
    observe() {
      this.report([{ isIntersecting: true } as IntersectionObserverEntry], this as never);
    }
    disconnect() {}
  }
  const panels = ['Home', 'Work', 'Team'].map((label) => ({
    key: label,
    label,
    focal: '50% 50%',
    photo: null,
    content: <a href={`/${label}`}>{label} link</a>
  }));
  const toggles = () => [...container.querySelectorAll<HTMLButtonElement>('.panels__toggle')];
  const contents = () => [...container.querySelectorAll<HTMLElement>('.panels__content')];
  const opened = () => toggles().map((t) => t.getAttribute('aria-expanded'));

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('opens the first panel; each strip is a button that controls its inert-while-closed panel', () => {
    render(<PanelsRow panels={panels} />);
    expect(opened()).toEqual(['true', 'false', 'false']);
    // The pause button sits in the open panel only.
    expect(container.querySelectorAll('.panels__panel[data-open] .panels__pause')).toHaveLength(1);
    expect(container.querySelectorAll('.panels__pause')).toHaveLength(1);
    expect(toggles()[1]?.getAttribute('aria-controls')).toBe(contents()[1]?.id);
    expect(contents().map((c) => c.inert)).toEqual([false, true, true]);
    expect(toggles()[2]?.textContent).toBe('Team');
    act(() => toggles()[2]!.click());
    expect(opened()).toEqual(['false', 'false', 'true']);
    expect(contents().map((c) => c.inert)).toEqual([true, true, false]);
  });

  it('opens the next panel after its time, back to the first after the last', () => {
    vi.stubGlobal('IntersectionObserver', OnScreen);
    render(<PanelsRow panels={panels} />);
    expect(container.querySelectorAll('.panels__progress:not([data-idle])')).toHaveLength(1);
    // Every panel keeps the line's room, so their words share one height.
    expect(container.querySelectorAll('.panels__progress')).toHaveLength(3);
    act(() => vi.advanceTimersByTime(PANEL_MS - 1));
    expect(opened()[0]).toBe('true');
    act(() => vi.advanceTimersByTime(1));
    expect(opened()[1]).toBe('true');
    act(() => vi.advanceTimersByTime(PANEL_MS));
    expect(opened()[2]).toBe('true');
    act(() => vi.advanceTimersByTime(PANEL_MS));
    expect(opened()[0]).toBe('true');
  });

  it('tells the CSS which panel is open and where each one sits, so none is ever resized', () => {
    vi.stubGlobal('IntersectionObserver', OnScreen);
    render(<PanelsRow panels={panels} />);
    const root = container.querySelector<HTMLElement>('.panels')!;
    const places = [...container.querySelectorAll<HTMLElement>('.panels__panel')].map((p) =>
      p.style.getPropertyValue('--panel-index')
    );
    expect(places).toEqual(['0', '1', '2']);
    expect(root.style.getPropertyValue('--panels-active')).toBe('0');
    act(() => vi.advanceTimersByTime(PANEL_MS));
    expect(root.style.getPropertyValue('--panels-active')).toBe('1');
    // The open panel's eyebrow is a copy for the eye; the strip's button keeps the name.
    const eyebrows = [...container.querySelectorAll('.panels__eyebrow')];
    expect(eyebrows.map((e) => [e.textContent, e.getAttribute('aria-hidden')])).toEqual([
      ['Home', 'true'],
      ['Work', 'true'],
      ['Team', 'true']
    ]);
  });

  it('holds while off screen', () => {
    render(<PanelsRow panels={panels} />);
    act(() => vi.advanceTimersByTime(3 * PANEL_MS));
    expect(opened()[0]).toBe('true');
  });

  it('stops for good on the pause button, and starts again on play', () => {
    vi.stubGlobal('IntersectionObserver', OnScreen);
    render(<PanelsRow panels={panels} />);
    const button = (label: string) =>
      container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
    act(() => button('Stop the panels moving').click());
    expect(container.querySelector('.panels__progress:not([data-idle])')).toBeNull();
    act(() => vi.advanceTimersByTime(5 * PANEL_MS));
    expect(opened()[0]).toBe('true');
    act(() => button('Let the panels move').click());
    act(() => vi.advanceTimersByTime(PANEL_MS));
    expect(opened()[1]).toBe('true');
  });

  it('never moves by itself for visitors who ask for reduced motion', () => {
    vi.stubGlobal('IntersectionObserver', OnScreen);
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));
    render(<PanelsRow panels={panels} />);
    act(() => vi.advanceTimersByTime(5 * PANEL_MS));
    expect(opened()[0]).toBe('true');
    expect(container.querySelector('button[aria-label="Let the panels move"]')).not.toBeNull();
  });
});

describe('ShowcaseRow (case-study showcase)', () => {
  class OnScreen {
    constructor(private readonly report: IntersectionObserverCallback) {}
    observe() {
      this.report([{ isIntersecting: true } as IntersectionObserverEntry], this as never);
    }
    disconnect() {}
  }
  /** Wide or narrow, with or without reduced motion. */
  const screen = (wide: boolean, reduce = false) =>
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('reduce') ? reduce : wide,
      addEventListener() {},
      removeEventListener() {}
    }));
  const cards = ['Checkout', 'Clinic', 'Fleet'].map((title, index) => ({
    key: title,
    title,
    peek: <span>{title} logo</span>,
    cover: <span className='cover'>{title} cover</span>,
    clip: index === 1 ? null : { src: `/${title}.mp4`, type: 'video/mp4' },
    content: <a href={`/${title}`}>{title} link</a>
  }));
  const toggles = () => [...container.querySelectorAll<HTMLButtonElement>('.showcase__toggle')];
  const contents = () => [...container.querySelectorAll<HTMLElement>('.showcase__content')];
  const opened = () => toggles().map((t) => t.getAttribute('aria-expanded'));
  const clips = () => [...container.querySelectorAll('video')];
  const button = (label: string) =>
    container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  let play: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  it('opens the first card; each card is a button, named by its title, that controls its inert-while-closed content', () => {
    screen(true);
    render(<ShowcaseRow cards={cards} />);
    expect(opened()).toEqual(['true', 'false', 'false']);
    expect(toggles()[1]?.getAttribute('aria-label')).toBe('Clinic');
    expect(toggles()[1]?.getAttribute('aria-controls')).toBe(contents()[1]?.id);
    expect(contents().map((c) => c.inert)).toEqual([false, true, true]);
    act(() => toggles()[2]!.click());
    expect(opened()).toEqual(['false', 'false', 'true']);
    expect(contents().map((c) => c.inert)).toEqual([true, true, false]);
  });

  it("loads no clip until the row is on screen, then plays only the open card's", () => {
    screen(true);
    render(<ShowcaseRow cards={cards} />);
    expect(clips()).toHaveLength(0);
    act(() => root.unmount());
    root = createRoot(container);
    vi.stubGlobal('IntersectionObserver', OnScreen);
    render(<ShowcaseRow cards={cards} />);
    expect(clips()).toHaveLength(1);
    expect(clips()[0]?.closest('.showcase__card')?.hasAttribute('data-open')).toBe(true);
    expect(clips()[0]?.muted).toBe(true);
    expect(play).toHaveBeenCalled();
    // A card without a clip shows its cover, and no pause button.
    act(() => toggles()[1]!.click());
    expect(clips()).toHaveLength(0);
    expect(button('Stop the video')).toBeNull();
  });

  it('stops the clip on its button, and plays it again', () => {
    screen(true);
    vi.stubGlobal('IntersectionObserver', OnScreen);
    render(<ShowcaseRow cards={cards} />);
    act(() => button('Stop the video')!.click());
    expect(clips()).toHaveLength(0);
    act(() => button('Play the video')!.click());
    expect(clips()).toHaveLength(1);
  });

  it('never plays a clip by itself for visitors who ask for reduced motion', () => {
    screen(true, true);
    vi.stubGlobal('IntersectionObserver', OnScreen);
    render(<ShowcaseRow cards={cards} />);
    expect(clips()).toHaveLength(0);
    expect(button('Play the video')).not.toBeNull();
  });

  it('on narrow screens shows every card open, and plays no clip', () => {
    screen(false);
    vi.stubGlobal('IntersectionObserver', OnScreen);
    render(<ShowcaseRow cards={cards} />);
    expect(contents().map((c) => c.inert)).toEqual([false, false, false]);
    expect(clips()).toHaveLength(0);
    expect(button('Stop the video')).toBeNull();
  });
});

describe('VideoDialog', () => {
  it('closes on a click on the backdrop, not on the player', () => {
    render(<VideoDialog src='https://player.vimeo.com/video/76979871' title='Fleet' />);
    act(() =>
      container.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!.click()
    );
    const dialog = container.querySelector('dialog')!;
    act(() => container.querySelector<HTMLElement>('.video-dialog__frame')!.click());
    expect(dialog.open).toBe(true);
    act(() => dialog.click());
    expect(dialog.open).toBe(false);
    expect(container.querySelector('iframe')).toBeNull();
  });

  it('creates the player only while the popup is open, and gives focus back on close', () => {
    render(<VideoDialog src='https://www.youtube-nocookie.com/embed/abc123XYZ' title='Checkout' />);
    const opener = container.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!;
    expect(opener.textContent).toBe('Watch the video');
    expect(container.querySelector('iframe')).toBeNull();
    act(() => opener.click());
    const dialog = container.querySelector('dialog')!;
    expect(dialog.open).toBe(true);
    expect(dialog.getAttribute('aria-label')).toBe('Checkout: video');
    const frame = container.querySelector('iframe')!;
    expect(frame.getAttribute('src')).toBe(
      'https://www.youtube-nocookie.com/embed/abc123XYZ?autoplay=1'
    );
    expect(frame.getAttribute('title')).toBe('Checkout: video');
    expect(frame.getAttribute('sandbox')).toContain('allow-scripts');
    act(() =>
      container.querySelector<HTMLButtonElement>('button[aria-label="Close the video"]')!.click()
    );
    expect(dialog.open).toBe(false);
    expect(container.querySelector('iframe')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });
});

describe('Tabs', () => {
  const items = ['Finance', 'Health', 'Retail'].map((name) => ({
    tab: name,
    panel: <p>{name} panel</p>
  }));
  const tabs = () => [...container.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const panels = () => [...container.querySelectorAll<HTMLElement>('[role="tabpanel"]')];

  it('renders every panel, only the first shown, each tied to its tab', () => {
    render(<Tabs label='Industries' items={items} orientation='vertical' />);
    expect(container.querySelector('[role="tablist"]')?.getAttribute('aria-orientation')).toBe(
      'vertical'
    );
    expect(panels().map((p) => p.hidden)).toEqual([false, true, true]);
    expect(panels()[1]?.textContent).toBe('Health panel');
    expect(tabs()[1]?.getAttribute('aria-controls')).toBe(panels()[1]?.id);
    expect(panels()[1]?.getAttribute('aria-labelledby')).toBe(tabs()[1]?.id);
    expect(tabs().map((t) => t.tabIndex)).toEqual([0, -1, -1]);
  });

  it('shows a tab on click', () => {
    render(<Tabs label='Industries' items={items} />);
    act(() => tabs()[2]!.click());
    expect(tabs()[2]?.getAttribute('aria-selected')).toBe('true');
    expect(panels().map((p) => p.hidden)).toEqual([true, true, false]);
  });

  it('moves with the arrow keys (wrapping), Home and End', () => {
    render(<Tabs label='Industries' items={items} />);
    const key = (k: string) =>
      act(() => {
        document.activeElement!.dispatchEvent(
          new KeyboardEvent('keydown', { key: k, bubbles: true })
        );
      });
    act(() => tabs()[0]!.focus());
    key('ArrowRight');
    expect(document.activeElement).toBe(tabs()[1]);
    expect(panels()[1]?.hidden).toBe(false);
    key('ArrowLeft');
    key('ArrowLeft');
    expect(document.activeElement).toBe(tabs()[2]);
    key('Home');
    expect(document.activeElement).toBe(tabs()[0]);
    key('End');
    expect(tabs()[2]?.getAttribute('aria-selected')).toBe('true');
    expect(tabs().map((t) => t.tabIndex)).toEqual([-1, -1, 0]);
  });
});

describe('JumpNav', () => {
  const links = [
    { anchor: 'industries', label: 'Industries' },
    { anchor: 'process', label: 'Process' }
  ];

  it('links each labelled section and marks the one in view', () => {
    let notify: (entries: { isIntersecting: boolean; target: Element }[]) => void = () => {};
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: typeof notify) {
          notify = callback;
        }
        observe() {}
        disconnect() {}
      }
    );
    for (const { anchor } of links) {
      const section = document.createElement('div');
      section.id = anchor;
      container.append(section);
    }
    const host = document.createElement('div');
    container.append(host);
    const navRoot = createRoot(host);
    act(() =>
      navRoot.render(
        <JumpNav
          label='On this page'
          links={links}
          layout='rail'
          cta={{ label: 'Talk to us', href: '/contact' }}
        />
      )
    );
    const nav = host.querySelector('nav')!;
    expect(nav.getAttribute('aria-label')).toBe('On this page');
    expect(nav.dataset.layout).toBe('rail');
    const anchors = [...nav.querySelectorAll<HTMLAnchorElement>('.jumpnav__link')];
    expect(anchors.map((a) => a.getAttribute('href'))).toEqual(['#industries', '#process']);
    expect(anchors.some((a) => a.hasAttribute('aria-current'))).toBe(false);
    act(() => notify([{ isIntersecting: true, target: document.getElementById('process')! }]));
    expect(anchors[1]?.getAttribute('aria-current')).toBe('location');
    expect(nav.querySelector('.jumpnav__cta')?.getAttribute('href')).toBe('/contact');
    act(() => navRoot.unmount());
  });

  it('renders nothing without labelled sections', () => {
    render(<JumpNav label='On this page' links={[]} layout='bar' />);
    expect(container.querySelector('nav')).toBeNull();
  });
});

describe('OfficeMap', () => {
  const offices = () => (
    <OfficeMap>
      <div className='offices__map' aria-hidden='true'>
        <span className='offices__pin' data-office='0' />
        <span className='offices__pin' data-office='1' />
      </div>
      <ul>
        <li className='offices__card' data-office='0'>
          <a href='tel:+1'>Call London</a>
        </li>
        <li className='offices__card' data-office='1'>
          Pune
        </li>
      </ul>
    </OfficeMap>
  );
  const active = () =>
    [...container.querySelectorAll('[data-active]')].map(
      (el) => `${el.className}:${el.getAttribute('data-office')}`
    );

  it('marks the card and the pin of the office under the pointer, and clears on leave', () => {
    render(offices());
    const body = container.querySelector('.offices__body')!;
    const card = container.querySelectorAll('.offices__card')[1]!;
    act(() => {
      card.dispatchEvent(new Event('pointerover', { bubbles: true }));
    });
    expect(active()).toEqual(['offices__pin:1', 'offices__card:1']);
    expect(body.hasAttribute('data-has-active')).toBe(true);
    act(() => {
      body.dispatchEvent(new Event('pointerleave'));
    });
    expect(active()).toEqual([]);
    expect(body.hasAttribute('data-has-active')).toBe(false);
  });

  it('marks the office whose pin is hovered, and the one whose link has focus', () => {
    render(offices());
    act(() => {
      container
        .querySelectorAll('.offices__pin')[0]!
        .dispatchEvent(new Event('pointerover', { bubbles: true }));
    });
    expect(active()).toEqual(['offices__pin:0', 'offices__card:0']);
    act(() => {
      container.querySelector('a')!.focus();
    });
    expect(active()).toEqual(['offices__pin:0', 'offices__card:0']);
    act(() => {
      container.querySelector('a')!.blur();
    });
    expect(active()).toEqual([]);
  });
});
