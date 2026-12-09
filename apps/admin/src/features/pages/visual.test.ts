import { describe, expect, it } from 'vitest';
import { CANVAS_DEVICES, canvasFrame, docHas, isCanvasDevice, isTyping } from './visual';

describe('canvasFrame', () => {
  it('scales a wide device down to the canvas width and fills the canvas height', () => {
    expect(canvasFrame(1440, { width: 720, height: 600 })).toEqual({
      scale: 0.5,
      width: 1440,
      height: 1200
    });
  });
  it('never scales a narrow device up', () => {
    expect(canvasFrame(390, { width: 1000, height: 700 })).toEqual({
      scale: 1,
      width: 390,
      height: 700
    });
  });
  it('waits for a measured canvas', () => {
    expect(canvasFrame(1280, { width: 0, height: 0 })).toEqual({
      scale: 1,
      width: 1280,
      height: 0
    });
  });
});

describe('canvas devices', () => {
  it('lists the desktop first and knows its own names', () => {
    expect(CANVAS_DEVICES[0]!.name).toBe('desktop');
    expect(CANVAS_DEVICES.map((d) => d.name)).toContain('phone');
    expect(isCanvasDevice('tablet')).toBe(true);
    expect(isCanvasDevice('custom')).toBe(false);
  });
});

describe('docHas', () => {
  it('finds a section in the rendered page by id', () => {
    const doc = { sections: [{ id: 'a' }, { id: 'b', hidden: true }, null] };
    expect(docHas(doc, 'b')).toBe(true);
    expect(docHas(doc, 'c')).toBe(false);
    expect(docHas(null, 'a')).toBe(false);
  });
});

describe('isTyping', () => {
  it('tells text fields from controls and the page', () => {
    expect(isTyping({ tagName: 'INPUT', type: 'text' } as never)).toBe(true);
    expect(isTyping({ tagName: 'INPUT' } as never)).toBe(true);
    expect(isTyping({ tagName: 'TEXTAREA' } as never)).toBe(true);
    expect(isTyping({ tagName: 'DIV', isContentEditable: true } as never)).toBe(true);
    expect(isTyping({ tagName: 'INPUT', type: 'checkbox' } as never)).toBe(false);
    expect(isTyping({ tagName: 'BUTTON' } as never)).toBe(false);
    expect(isTyping(null)).toBe(false);
  });
});
