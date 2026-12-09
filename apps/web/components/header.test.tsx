// @vitest-environment happy-dom
import type { HeaderNav } from '@ephoenix/content';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Header, isScrollKey } from './header';

vi.mock('next/link', async () => ({ default: (await import('./test-mocks')).MockLink }));
vi.mock('next/image', async () => ({
  default: (await import('./test-mocks')).MockImage,
  getImageProps: ({ src }: { src: string }) => ({ props: { src } })
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const nav: HeaderNav = {
  items: [
    {
      label: 'Services',
      href: '/services',
      groups: [
        {
          title: 'AI',
          href: '/services#ai',
          links: [{ label: 'Agents', href: '/services/autonomous-ai-agents' }]
        },
        { title: 'Cloud', links: [{ label: 'AWS', href: '/services/aws-engineering' }] }
      ]
    },
    { label: 'About', href: '/about' },
    { label: 'Partner', href: 'https://partner.example/' }
  ],
  cta: { label: 'Contact us', href: '/contact' }
};

let container: HTMLDivElement;
let root: Root;

function render(props: Partial<Parameters<typeof Header>[0]> = {}) {
  act(() => {
    root.render(<Header siteName='Acme Labs' logo={null} nav={nav} {...props} />);
  });
}

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

/** Sets window.scrollY and fires a scroll event. */
const scrollTo = (y: number) =>
  act(() => {
    Object.defineProperty(window, 'scrollY', { configurable: true, value: y });
    window.dispatchEvent(new Event('scroll'));
  });

const menuButton = () =>
  [...container.querySelectorAll<HTMLButtonElement>('button')].find(
    (b) => b.textContent === 'Menu'
  )!;

describe('Header', () => {
  afterEach(() => {
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
  });

  it('renders the brand word, main links and the live pill from the nav data', () => {
    render();
    expect(container.querySelector('header')?.className).toContain('hx-nav');
    expect(container.querySelector('a[href="/"]')?.textContent).toBe('Acme');
    const main = container.querySelector('nav[aria-label="Main"]');
    expect(main?.querySelector('a[href="/services"]')?.textContent).toBe('Services');
    expect(main?.querySelector('a[href="/about"]')?.textContent).toBe('About');
    expect(main?.querySelector('a[href="https://partner.example/"]')?.getAttribute('rel')).toBe(
      'noopener noreferrer'
    );
    const live = container.querySelector('.nav__bar a.m-btn-3[href="/contact"]');
    expect(live?.textContent).toBe('Contact us');
  });

  it('shows the logo (ready to roll on hover) with the site name as the link label', () => {
    render({
      logo: { src: 'https://cdn.example/logo.webp', width: 904, height: 140, alt: 'Logo' }
    });
    const home = container.querySelector('a[href="/"]');
    expect(home?.getAttribute('aria-label')).toBe('Acme Labs');
    expect(home?.querySelector('img')?.getAttribute('src')).toBe('https://cdn.example/logo.webp');
    expect(home?.classList.contains('hx-logo-trigger')).toBe(true);
    expect(home?.querySelector('.hx-logo')?.getAttribute('style')).toContain(
      'url("https://cdn.example/logo.webp")'
    );
  });

  it('fills the bar once the page moves and hides it while scrolling down', () => {
    render();
    const header = container.querySelector('header')!;
    expect(header.hasAttribute('data-scrolled')).toBe(false);
    scrollTo(60);
    expect(header.hasAttribute('data-scrolled')).toBe(true);
    expect(header.hasAttribute('data-hidden')).toBe(false);
    scrollTo(200);
    expect(header.hasAttribute('data-hidden')).toBe(true);
    scrollTo(150);
    expect(header.hasAttribute('data-hidden')).toBe(false);
  });

  it('opens the menu as a native modal dialog with every item and its groups', () => {
    render();
    const button = menuButton();
    const dialog = container.querySelector('dialog')!;
    expect(button.getAttribute('aria-controls')).toBe(dialog.id);
    expect(dialog.open).toBe(false);

    act(() => button.click());
    expect(dialog.open).toBe(true);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(container.querySelector('header')?.hasAttribute('data-open')).toBe(true);
    expect(dialog.getAttribute('aria-label')).toBe('Menu');
    expect(dialog.querySelector('a.nav__panel-link[href="/services"]')?.textContent).toBe(
      'Services'
    );
    expect(
      [...dialog.querySelectorAll('.nav__panel-row .nav__panel-num')]
        .slice(0, 3)
        .map((n) => n.textContent)
    ).toEqual(['01', '02', '03']);
    // Groups: their own link, or the item's when a group has none.
    expect(dialog.querySelector('a[href="/services#ai"] .nav__panel-tile-title')?.textContent).toBe(
      'AI'
    );
    expect(
      [...dialog.querySelectorAll('.nav__panel-sub a')].map((a) => a.getAttribute('href'))
    ).toEqual(['/services#ai', '/services']);

    // A group's tiles carry its service count.
    expect(dialog.querySelector('a[href="/services#ai"] .nav__panel-tile-count')?.textContent).toBe(
      '1'
    );

    const close = [...dialog.querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => b.textContent === 'Close'
    )!;
    act(() => close.click());
    expect(dialog.open).toBe(false);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(container.querySelector('header')?.hasAttribute('data-open')).toBe(false);
    expect(document.activeElement).toBe(button);
  });

  it('lists a single group by its links, so the menu never repeats the item', () => {
    render({
      nav: {
        items: [
          {
            label: 'Industries',
            href: '/industries',
            groups: [
              {
                title: 'Industries',
                links: [
                  { label: 'Healthcare', href: '/industries/healthcare' },
                  { label: 'Retail', href: '/industries/retail' }
                ]
              }
            ]
          }
        ],
        cta: null
      }
    });
    const dialog = container.querySelector('dialog')!;
    expect(
      [...dialog.querySelectorAll('.nav__panel-sub .nav__panel-tile-title')].map(
        (a) => a.textContent
      )
    ).toEqual(['Healthcare', 'Retail']);
  });

  it('unfolds an item links as tiles with its toggle, one item at a time', () => {
    render();
    const dialog = container.querySelector('dialog')!;
    act(() => menuButton().click());
    const toggle = dialog.querySelector<HTMLButtonElement>('.nav__panel-toggle')!;
    const tiles = dialog.querySelector<HTMLUListElement>('.nav__panel-sub')!;
    expect(toggle.getAttribute('aria-controls')).toBe(tiles.id);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('aria-label')).toBe('Show the Services pages');
    expect(toggle.textContent).toBe('2');
    expect(tiles.hidden).toBe(true);
    act(() => toggle.click());
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(tiles.hidden).toBe(false);
    act(() => toggle.click());
    expect(tiles.hidden).toBe(true);
    // Unfolded links fold again once the menu closes.
    act(() => toggle.click());
    act(() => dialog.close());
    expect(tiles.hidden).toBe(true);
  });

  it('closes the menu when a link in it is followed', () => {
    render();
    const dialog = container.querySelector('dialog')!;
    act(() => menuButton().click());
    act(() => dialog.querySelector<HTMLAnchorElement>('a[href="/about"]')!.click());
    expect(dialog.open).toBe(false);
  });

  const megaProps = {
    mega: {
      menus: {
        Services: {
          kind: 'grouped' as const,
          groups: [
            {
              title: 'AI',
              href: '/services#ai',
              text: null,
              image: null,
              links: [
                { label: 'Agents', href: '/services/autonomous-ai-agents', text: null, image: null }
              ]
            }
          ]
        }
      }
    }
  };
  const openServices = () => {
    render(megaProps);
    const trigger = container.querySelector<HTMLAnchorElement>('.nav__trigger')!;
    act(() => trigger.focus());
    expect(container.querySelector('.hx-mega')).not.toBeNull();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    return trigger;
  };

  it('closes an open mega menu when the user scrolls with the wheel', () => {
    const trigger = openServices();
    act(() => {
      trigger.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true }));
    });
    expect(container.querySelector('.hx-mega')).toBeNull();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('closes an open mega menu on a scrolling key', () => {
    openServices();
    act(() => {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true }));
    });
    expect(container.querySelector('.hx-mega')).toBeNull();
  });

  it('closes an open mega menu once the bar hides, and not for a small move', () => {
    openServices();
    scrollTo(4);
    expect(container.querySelector('.hx-mega')).not.toBeNull();
    scrollTo(60);
    scrollTo(300);
    expect(container.querySelector('header')?.hasAttribute('data-hidden')).toBe(true);
    expect(container.querySelector('.hx-mega')).toBeNull();
  });

  it('renders unsafe hrefs as plain text', () => {
    render({ nav: { items: [{ label: 'Bad', href: 'javascript:alert(1)' as never }], cta: null } });
    expect(container.innerHTML).not.toContain('javascript:');
    expect(container.textContent).toContain('Bad');
  });

  it('renders only the logo without nav data', () => {
    render({ nav: null });
    expect(container.querySelector('nav')).toBeNull();
    expect(container.querySelector('button')).toBeNull();
    expect(container.querySelector('dialog')).toBeNull();
  });
});

describe('isScrollKey', () => {
  const on = (key: string, html = '<div></div>') => {
    const host = document.createElement('div');
    host.innerHTML = html;
    return isScrollKey({ key, target: host.firstElementChild });
  };
  it('knows the keys that scroll the page', () => {
    expect(on('PageDown')).toBe(true);
    expect(on('ArrowUp')).toBe(true);
    expect(on(' ')).toBe(true);
    expect(on('Tab')).toBe(false);
    expect(on('a')).toBe(false);
  });
  it('ignores typing in fields and Space on a button', () => {
    expect(on('ArrowDown', '<input>')).toBe(false);
    expect(on(' ', '<textarea></textarea>')).toBe(false);
    expect(on(' ', '<button>Go</button>')).toBe(false);
    expect(on('PageDown', '<button>Go</button>')).toBe(true);
  });
});
