// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EditBridge } from './edit-bridge';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ADMIN = 'http://admin.test';
const parent = { postMessage: vi.fn<(message: unknown, origin: string) => void>() };
let root: Root;
let container: HTMLDivElement;

const sent = () => parent.postMessage.mock.calls.map(([message]) => message);
const fromAdmin = (data: unknown, origin = ADMIN, source: unknown = parent) =>
  act(() => {
    window.dispatchEvent(
      new MessageEvent('message', { data, origin, source: source as MessageEventSource })
    );
  });

beforeEach(() => {
  parent.postMessage.mockClear();
  // Framed: the admin's window is the parent.
  Object.defineProperty(window, 'parent', { value: parent, configurable: true });
  document.body.innerHTML = `
    <main>
      <section data-8b-section="thesis"><h1 id="s-one">One</h1><a id="link" href="/x">Go</a></section>
      <section class="hx-custom" data-edit-id="sec-c" data-8b-section="custom">
        <h2 id="s-sec-c">Custom</h2><p id="part" data-edit-id="part-1">Part</p>
      </section>
    </main>`;
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root.render(<EditBridge adminOrigin={ADMIN} />));
});

afterEach(() => {
  act(() => root.unmount());
  Object.defineProperty(window, 'parent', { value: window, configurable: true });
});

const click = (id: string, init: MouseEventInit = {}) => {
  const event = new MouseEvent('click', { bubbles: true, cancelable: true, ...init });
  document.getElementById(id)!.dispatchEvent(event);
  return event;
};

describe('EditBridge', () => {
  it('says it is ready, to the admin origin only', () => {
    expect(parent.postMessage).toHaveBeenCalledWith(
      { source: 'ephx-preview', type: 'ready' },
      ADMIN
    );
  });

  it('picks a custom part on click', () => {
    const event = click('part');
    expect(event.defaultPrevented).toBe(true);
    expect(sent()).toContainEqual({
      source: 'ephx-preview',
      type: 'select',
      sectionId: 'sec-c',
      id: 'part-1'
    });
  });

  it('follows links until pick mode, then names the section clicked', () => {
    expect(click('link').defaultPrevented).toBe(false);
    fromAdmin({ source: 'ephx-admin', type: 'pick', on: true });
    expect(document.documentElement.hasAttribute('data-preview-pick')).toBe(true);
    expect(click('link').defaultPrevented).toBe(true);
    expect(sent()).toContainEqual({
      source: 'ephx-preview',
      type: 'select-section',
      sectionId: 'one'
    });
    fromAdmin({ source: 'ephx-admin', type: 'pick', on: false });
    expect(click('link').defaultPrevented).toBe(false);
    // Alt-click picks without pick mode.
    expect(click('link', { altKey: true }).defaultPrevented).toBe(true);
  });

  it('moves to a place the admin sends, and ignores other origins and windows', () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    fromAdmin({ source: 'ephx-admin', type: 'scrollTo', sectionId: 'one', fraction: 0 });
    expect(scrollTo).toHaveBeenCalledTimes(1);
    fromAdmin(
      { source: 'ephx-admin', type: 'scrollTo', sectionId: 'one', fraction: 0 },
      'http://evil.test'
    );
    fromAdmin(
      { source: 'ephx-admin', type: 'scrollTo', sectionId: 'one', fraction: 0 },
      ADMIN,
      window
    );
    fromAdmin({ source: 'ephx-admin', type: 'scrollTo', sectionId: 'nope', fraction: 0 });
    expect(scrollTo).toHaveBeenCalledTimes(1);
    scrollTo.mockRestore();
  });

  it('reports where the reader is after a scroll', async () => {
    window.dispatchEvent(new Event('scroll'));
    await act(() => new Promise((resolve) => requestAnimationFrame(() => resolve(null))));
    // No layout here, so every section is at the top: only the message's shape is checked.
    const scroll = sent().find((m) => (m as { type?: string }).type === 'scroll');
    expect(scroll).toMatchObject({ source: 'ephx-preview', fraction: 0 });
    expect(typeof (scroll as { sectionId?: unknown }).sectionId).toBe('string');
  });
});

describe('EditBridge highlight', () => {
  const mark = () =>
    document
      .querySelector('main')!
      .insertAdjacentHTML(
        'beforeend',
        '<div class="hx-block" data-edit-section="sec-m" data-edit-label="Big statement"><section><p id="said">Said</p></section></div>'
      );

  it('outlines the selected section, moves the outline, and clears it', () => {
    mark();
    fromAdmin({ source: 'ephx-admin', type: 'highlight', sectionId: 'sec-m' });
    expect(document.querySelector('[data-edit-selected]')?.getAttribute('data-edit-section')).toBe(
      'sec-m'
    );
    fromAdmin({ source: 'ephx-admin', type: 'highlight', sectionId: null });
    expect(document.querySelector('[data-edit-selected]')).toBeNull();
  });

  it('outlines the selected section again once the page re-renders it', async () => {
    fromAdmin({ source: 'ephx-admin', type: 'highlight', sectionId: 'sec-m' });
    expect(document.querySelector('[data-edit-selected]')).toBeNull();
    mark();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(document.querySelector('[data-edit-selected]')?.getAttribute('data-edit-section')).toBe(
      'sec-m'
    );
  });

  it('names a marked section clicked in pick mode, headed or not', () => {
    mark();
    fromAdmin({ source: 'ephx-admin', type: 'pick', on: true });
    const event = click('said');
    expect(event.defaultPrevented).toBe(true);
    expect(sent()).toContainEqual({
      source: 'ephx-preview',
      type: 'select-section',
      sectionId: 'sec-m'
    });
  });
});
