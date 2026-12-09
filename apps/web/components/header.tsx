'use client';

import type { HeaderNav } from '@ephoenix/content';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import type { MegaMenus } from '@/lib/mega';
import type { MediaImage } from '@/lib/media';
import { NAV_SCROLL_START, navScroll } from '@/lib/motion';
import { uiText } from '@/lib/ui-text';
import { ButtonLink } from './halyard/art';
import { brandWord } from './halyard/brand';
import { LogoRoll } from './halyard/logo-roll';
import { MEGA_SWAP_MS, MegaPanel, type MegaSwapState } from './halyard/mega-menu';
import { wheel } from './motion-kit';
import { SmartLink } from './smart-link';

export interface HeaderProps {
  siteName: string;
  logo: MediaImage | null;
  nav: HeaderNav | null;
  /** The desktop mega menus (items with groups), with their photos and summaries. */
  mega?: MegaMenus;
}

/** How long a mega menu stays open after the pointer leaves, so it can travel into the panel. */
const MEGA_LINGER = 260;

type NavItem = HeaderNav['items'][number];

interface MegaSwap {
  from: string;
  to: string;
  /** 'next' when the new menu is to the right of the old one. */
  dir: 'next' | 'prev';
  /** The old panel's height, which the new one eases from. */
  fromHeight: number | null;
}

/**
 * The small links under a menu item: one per group (its own link, or the item's), or, when the
 * item has a single group (Industries), that group's links, so the menu never repeats the item.
 */
export function subLinks(
  item: NavItem
): { label: string; href: string | undefined; count?: number }[] {
  const groups = item.groups ?? [];
  const only = groups.length === 1 ? groups[0] : undefined;
  if (only) return only.links.map((link) => ({ label: link.label, href: link.href }));
  return groups.map((group) => ({
    label: group.title,
    href: group.href ?? item.href,
    count: group.links.length
  }));
}

const pad = (n: number) => String(n + 1).padStart(2, '0');

/** True when a wheel over this target scrolls an open mega panel (tall menus on short screens). */
function panelScrolls(target: EventTarget | null, dy: number): boolean {
  const panel = target instanceof Element ? target.closest<HTMLElement>('.hx-mega') : null;
  if (!panel || panel.scrollHeight <= panel.clientHeight) return false;
  return dy > 0
    ? panel.scrollTop + panel.clientHeight < panel.scrollHeight - 1
    : panel.scrollTop > 0;
}

const SCROLL_KEYS = new Set(['PageDown', 'PageUp', 'Home', 'End', 'ArrowDown', 'ArrowUp', ' ']);

/** True for a key press that scrolls the page (not typing in a field, not Space on a button). */
export function isScrollKey(event: Pick<KeyboardEvent, 'key' | 'target'>): boolean {
  if (!SCROLL_KEYS.has(event.key)) return false;
  const target = event.target instanceof HTMLElement ? event.target : null;
  if (!target) return true;
  if (target.isContentEditable || target.closest('input, textarea, select')) return false;
  return !(event.key === ' ' && target.closest('button, summary, [role="button"]'));
}

/** Whether a menu link leads to the page being shown (its path, ignoring any #section). */
const isCurrent = (href: string | undefined, pathname: string | null) =>
  Boolean(href && pathname && href === pathname);

/**
 * Halyard's navigation (8B, MIT): a fixed bar with the logo (its letters roll on hover; the serif
 * site name when there is no logo), the main links, the red live
 * pill (the header call to action) and, below 960px, a Menu button. The bar fills once the page
 * moves and hides while scrolling down (lib/motion.ts navScroll). The menu is a full-screen native
 * modal <dialog> (focus trap, inert page, Escape) listing every item in the display type, with an
 * item's groups (Services) as small links under it. The items come from the header_nav global
 * and site settings; the Services and Industries groups from the published catalog
 * (site-header.tsx). On desktop, an item with groups (Services, Industries) opens a mega menu on
 * hover or keyboard focus (components/halyard/mega-menu.tsx); Escape closes it.
 */
export function Header({ siteName, logo, nav, mega }: HeaderProps) {
  const baseId = useId();
  const headerRef = useRef<HTMLElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  // The phone menu: which item's links (Services, Industries) are unfolded as tiles.
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const openRef = useRef(false);
  const items = nav?.items ?? [];
  const cta = nav?.cta ?? null;
  const brand = brandWord(siteName);
  const menuId = `${baseId}-menu`;

  // Desktop mega menus: which one is open.
  const [megaOpen, setMegaOpenState] = useState<string | null>(null);
  const megaOpenRef = useRef<string | null>(null);
  const megaTimer = useRef(0);
  const megaTriggers = useRef(new Map<string, HTMLAnchorElement | null>());
  /*
    Moving from one open menu to another (Services → Industries) keeps the panel: the old content
    slides out and the new slides in from the side the pointer went, while the frame eases to the
    new height. megaSwap holds that move until the slide ends.
  */
  const [megaSwap, setMegaSwap] = useState<MegaSwap | null>(null);
  const swapTimer = useRef(0);
  const megaOrder = items.filter((item) => mega?.menus[item.label]).map((item) => item.label);
  const setMegaOpen = (label: string | null) => {
    megaOpenRef.current = label;
    setMegaOpenState(label);
    if (!label) {
      window.clearTimeout(swapTimer.current);
      setMegaSwap(null);
    }
  };
  const openMega = (label: string) => {
    window.clearTimeout(megaTimer.current);
    const current = megaOpenRef.current;
    if (current === label) return;
    if (current) {
      const panel = document.getElementById(megaPanelId(current));
      window.clearTimeout(swapTimer.current);
      setMegaSwap({
        from: current,
        to: label,
        dir: megaOrder.indexOf(label) > megaOrder.indexOf(current) ? 'next' : 'prev',
        fromHeight: panel?.offsetHeight ?? null
      });
      swapTimer.current = window.setTimeout(() => setMegaSwap(null), MEGA_SWAP_MS);
    }
    setMegaOpen(label);
  };
  /*
    Scrolling closes the open menu (the bar it hangs from moves or hides). After that, hover alone
    does not reopen it: the trigger may still be (or come back) under a pointer that has not moved.
    Only real pointer movement does.
  */
  const hoverHeld = useRef(false);
  // Closes the open menu from listeners set once (it only touches refs and state setters).
  const closeMegaForScroll = () => {
    if (!megaOpenRef.current) return;
    window.clearTimeout(megaTimer.current);
    megaOpenRef.current = null;
    setMegaOpenState(null);
    window.clearTimeout(swapTimer.current);
    setMegaSwap(null);
    hoverHeld.current = true;
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && headerRef.current?.contains(focused)) focused.blur();
  };
  const hoverMega = (label: string) => {
    if (!hoverHeld.current) openMega(label);
  };
  useEffect(() => {
    // The user scrolls the page: a wheel (unless it scrolls an open panel) or a scrolling key.
    // These come only from the user, never from the smooth wheel's easing after the wheel stops.
    const onWheel = (event: WheelEvent) => {
      if (!megaOpenRef.current) return;
      if (panelScrolls(event.target, event.deltaY)) return;
      closeMegaForScroll();
    };
    const onKey = (event: KeyboardEvent) => {
      if (megaOpenRef.current && isScrollKey(event)) closeMegaForScroll();
    };
    // Real movement (not the browser's still-pointer updates after a scroll) re-arms hover. In the
    // capture phase, so the very move that enters a trigger already counts.
    const onMove = (event: PointerEvent) => {
      if (hoverHeld.current && (event.movementX || event.movementY)) {
        hoverHeld.current = false;
      }
    };
    window.addEventListener('wheel', onWheel, { passive: true, capture: true });
    window.addEventListener('keydown', onKey, { capture: true });
    window.addEventListener('pointermove', onMove, { passive: true, capture: true });
    return () => {
      window.removeEventListener('wheel', onWheel, { capture: true });
      window.removeEventListener('keydown', onKey, { capture: true });
      window.removeEventListener('pointermove', onMove, { capture: true });
    };
    // Set once: the handlers only use refs and state setters.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const megaPanelId = (label: string) =>
    `${baseId}-mega-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  useEffect(() => () => window.clearTimeout(swapTimer.current), []);
  // A menu closes once its page is reached (a link inside it moves on without a reload).
  const pathname = usePathname();
  useEffect(() => {
    megaOpenRef.current = null;
    setMegaOpenState(null);
    setMegaSwap(null);
  }, [pathname]);
  const closeMegaSoon = () => {
    window.clearTimeout(megaTimer.current);
    megaTimer.current = window.setTimeout(() => setMegaOpen(null), MEGA_LINGER);
  };
  useEffect(() => {
    if (!megaOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      megaTriggers.current.get(megaOpen)?.focus();
      setMegaOpen(null);
      // The pointer may rest on the trigger; it must move before hover reopens the menu.
      hoverHeld.current = true;
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [megaOpen]);

  // The bar: filled once the page moves, hidden while scrolling down (Halyard's section-script).
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    // From here the home hero marks itself (HeroFlag); the CSS fallback only serves first paint.
    document.documentElement.setAttribute('data-nav-ready', '');
    let state = { ...NAV_SCROLL_START, y: window.scrollY };
    const onScroll = () => {
      state = navScroll(state, window.scrollY, openRef.current);
      header.toggleAttribute('data-scrolled', state.scrolled);
      header.toggleAttribute('data-hidden', state.hidden);
      // However the page moved (a dragged scrollbar, an anchor), a hidden bar takes its menu along.
      if (state.hidden) closeMegaForScroll();
    };
    const onFocus = () => {
      state = { ...state, hidden: false, run: 0 };
      header.removeAttribute('data-hidden');
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    header.addEventListener('focusin', onFocus);
    return () => {
      window.removeEventListener('scroll', onScroll);
      header.removeEventListener('focusin', onFocus);
    };
  }, []);

  const openMenu = () => {
    dialogRef.current?.showModal();
    openRef.current = true;
    setMenuOpen(true);
    headerRef.current?.setAttribute('data-open', '');
    headerRef.current?.removeAttribute('data-hidden');
    document.documentElement.style.overflow = 'hidden';
    wheel.stop();
  };
  const closeMenu = () => dialogRef.current?.close();
  // onClose fires for every way the dialog closes (button, Escape, a followed link).
  const onMenuClosed = () => {
    openRef.current = false;
    setMenuOpen(false);
    setOpenGroup(null);
    headerRef.current?.removeAttribute('data-open');
    document.documentElement.style.overflow = '';
    wheel.start();
    menuButtonRef.current?.focus();
  };

  return (
    <header ref={headerRef} className='hx-nav' data-8b-section='navigation'>
      <div className='nav__bar'>
        <Link
          href='/'
          className='m-logo nav__logo hx-logo-trigger'
          aria-label={logo ? siteName : undefined}
        >
          {logo ? <LogoRoll logo={logo} className='nav__logo-image' priority /> : brand}
        </Link>

        {items.length ? (
          <nav
            className='nav__links'
            aria-label={uiText.mainNav}
            // The row of links (with the open menu's bridge and panel inside it) is one hover
            // zone: the gaps between triggers never close a menu, only leaving the zone does.
            onPointerLeave={(event) => {
              if (event.pointerType === 'mouse' && megaOpenRef.current) closeMegaSoon();
            }}
          >
            {items.map((item) => {
              const menu = mega?.menus[item.label];
              if (!menu) {
                return (
                  <SmartLink
                    key={item.label}
                    href={item.href}
                    className='m-link'
                    // A plain link (Case Studies) has no menu, so resting on it closes the open one.
                    onMouseEnter={() => {
                      if (megaOpenRef.current) closeMegaSoon();
                    }}
                  >
                    {item.label}
                  </SmartLink>
                );
              }
              const open = megaOpen === item.label;
              const panelId = megaPanelId(item.label);
              // While menus swap, the one being left stays a moment for its content to slide out.
              const leaving = !open && megaSwap?.from === item.label;
              const swap: MegaSwapState | undefined =
                open && megaSwap?.to === item.label
                  ? `in-${megaSwap.dir}`
                  : leaving && megaSwap
                    ? `out-${megaSwap.dir}`
                    : undefined;
              return (
                <div
                  key={item.label}
                  className='nav__item'
                  data-open={open ? '' : undefined}
                  onPointerEnter={(event) => {
                    if (event.pointerType === 'mouse') hoverMega(item.label);
                  }}
                  // After a scroll closed it, the menu reopens once the pointer moves on its item.
                  onPointerMove={(event) => {
                    if (event.pointerType === 'mouse' && !open && !megaSwap) {
                      hoverMega(item.label);
                    }
                  }}
                  onFocus={() => openMega(item.label)}
                  onClick={(event) => {
                    // Any link in the menu (or the item itself) closes it as it is followed.
                    if (!(event.target instanceof Element) || !event.target.closest('a')) return;
                    window.clearTimeout(megaTimer.current);
                    setMegaOpen(null);
                    if (document.activeElement instanceof HTMLElement)
                      document.activeElement.blur();
                  }}
                  onBlur={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                      closeMegaSoon();
                    }
                  }}
                >
                  <Link
                    ref={(element) => {
                      megaTriggers.current.set(item.label, element);
                    }}
                    href={item.href ?? '#'}
                    className='m-link nav__trigger'
                    aria-expanded={open}
                    aria-controls={panelId}
                  >
                    {item.label}
                    <svg className='nav__caret' viewBox='0 0 10 6' aria-hidden='true'>
                      <path d='M1 1l4 4 4-4' fill='none' stroke='currentColor' strokeWidth='1.4' />
                    </svg>
                  </Link>
                  {open || leaving ? (
                    <MegaPanel
                      id={panelId}
                      label={item.label}
                      menu={menu}
                      swap={swap}
                      fromHeight={swap?.startsWith('in') ? megaSwap?.fromHeight : null}
                    />
                  ) : null}
                </div>
              );
            })}
          </nav>
        ) : null}

        {cta ? (
          <ButtonLink href={cta.href} variant='live' className='nav__live'>
            {cta.label}
          </ButtonLink>
        ) : null}

        {items.length || cta ? (
          <button
            ref={menuButtonRef}
            type='button'
            className='m-btn-2 nav__menu'
            aria-expanded={menuOpen}
            aria-controls={menuId}
            onClick={openMenu}
          >
            <span className='m-btn-2__label'>{uiText.menu}</span>
          </button>
        ) : null}
      </div>

      {items.length || cta ? (
        <dialog
          ref={dialogRef}
          id={menuId}
          className='nav__panel'
          aria-label={uiText.menu}
          onClose={onMenuClosed}
        >
          <div className='nav__panel-top'>
            {logo ? (
              <span className='nav__panel-logo' role='img' aria-label={siteName}>
                <LogoRoll logo={logo} className='nav__logo-image' />
              </span>
            ) : (
              <span className='m-logo'>{brand}</span>
            )}
            <button type='button' className='m-btn-2 nav__close' onClick={closeMenu}>
              <span className='m-btn-2__label'>{uiText.close}</span>
            </button>
          </div>
          <nav className='nav__panel-links' aria-label={uiText.menu}>
            <ol className='nav__panel-list'>
              {items.map((item, index) => {
                const tiles = item.groups?.length ? subLinks(item) : [];
                const expanded = openGroup === item.label;
                const tilesId = `${baseId}-sub-${index}`;
                return (
                  <li
                    key={item.label}
                    className='nav__panel-item'
                    data-expanded={expanded ? '' : undefined}
                    style={{ '--i': index } as CSSProperties}
                  >
                    <div className='nav__panel-row'>
                      <span className='m-text-4 nav__panel-num' aria-hidden='true'>
                        {pad(index)}
                      </span>
                      <SmartLink
                        href={item.href}
                        className='nav__panel-link'
                        aria-current={isCurrent(item.href, pathname) ? 'page' : undefined}
                        onClick={closeMenu}
                      >
                        {item.label}
                      </SmartLink>
                      {tiles.length ? (
                        <button
                          type='button'
                          className='nav__panel-toggle'
                          aria-expanded={expanded}
                          aria-controls={tilesId}
                          aria-label={uiText.subMenu(item.label)}
                          onClick={() => setOpenGroup(expanded ? null : item.label)}
                        >
                          <span className='nav__panel-count'>{tiles.length}</span>
                          <svg
                            className='nav__panel-caret'
                            viewBox='0 0 10 6'
                            aria-hidden='true'
                            focusable='false'
                          >
                            <path d='M1 1l4 4 4-4' fill='none' stroke='currentColor' />
                          </svg>
                        </button>
                      ) : null}
                    </div>
                    {tiles.length ? (
                      <ul id={tilesId} className='nav__panel-sub' hidden={!expanded}>
                        {tiles.map((link, tileIndex) => (
                          <li key={`${link.href}-${link.label}`}>
                            <SmartLink
                              href={link.href}
                              className='nav__panel-tile'
                              aria-current={isCurrent(link.href, pathname) ? 'page' : undefined}
                              onClick={closeMenu}
                            >
                              <span className='m-text-4 nav__panel-num' aria-hidden='true'>
                                {pad(tileIndex)}
                              </span>
                              <span className='nav__panel-tile-title'>{link.label}</span>
                              {link.count ? (
                                <span className='nav__panel-tile-count'>{link.count}</span>
                              ) : null}
                            </SmartLink>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          </nav>
          {cta ? (
            <div className='nav__panel-foot'>
              <ButtonLink
                href={cta.href}
                variant='live'
                className='nav__panel-live'
                onClick={closeMenu}
              >
                {cta.label}
              </ButtonLink>
            </div>
          ) : null}
        </dialog>
      ) : null}
    </header>
  );
}
