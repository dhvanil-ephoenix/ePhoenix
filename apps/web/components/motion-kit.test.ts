import { describe, expect, it, vi } from 'vitest';
import { markPageReady, whenPageReady } from './motion-kit';

describe('whenPageReady', () => {
  it('waits until its own page is marked hydrated, and runs once', () => {
    const start = vi.fn();
    const cancel = whenPageReady('/a', start);
    expect(start).not.toHaveBeenCalled();

    // Another page being ready (the one left behind) does not start this one.
    const unmarkB = markPageReady('/b');
    expect(start).not.toHaveBeenCalled();
    unmarkB();

    const unmarkA = markPageReady('/a');
    expect(start).toHaveBeenCalledTimes(1);
    markPageReady('/a');
    expect(start).toHaveBeenCalledTimes(1);
    unmarkA();
    cancel();
  });

  it('runs at once for a page already hydrated', () => {
    const unmark = markPageReady('/c');
    const start = vi.fn();
    whenPageReady('/c', start);
    expect(start).toHaveBeenCalledTimes(1);
    unmark();
  });

  it('never runs once cancelled (the page was left before it hydrated)', () => {
    const start = vi.fn();
    const cancel = whenPageReady('/d', start);
    cancel();
    const unmark = markPageReady('/d');
    expect(start).not.toHaveBeenCalled();
    unmark();
  });
});
