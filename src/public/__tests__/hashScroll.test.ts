import { followHash, HASH_SETTLE_MS } from '../hashScroll';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

/** A clock we drive by hand: `run(ms)` fires what was due by then. */
function clock() {
  let now = 0;
  const due: { at: number; fn: () => void; live: boolean }[] = [];
  return {
    schedule: (fn: () => void, ms: number) => {
      const job = { at: now + ms, fn, live: true };
      due.push(job);
      return () => {
        job.live = false;
      };
    },
    run(ms: number) {
      now += ms;
      for (const j of due.filter((d) => d.live && d.at <= now)) {
        j.live = false;
        j.fn();
      }
    },
  };
}

describe('followHash: a #section link from another page lands on the section', () => {
  it('scrolls to the section now and again while the page settles (it grows after loading: photos, map)', () => {
    const c = clock();
    const scrollTo = jest.fn();
    followHash({ hash: '#on-som', scrollTo, schedule: c.schedule });
    c.run(0);
    expect(scrollTo).toHaveBeenLastCalledWith('on-som');
    c.run(HASH_SETTLE_MS);
    expect(scrollTo.mock.calls.length).toBeGreaterThanOrEqual(4);
    const calls = scrollTo.mock.calls.length;
    c.run(10_000);
    expect(scrollTo.mock.calls.length).toBe(calls);
  });

  it('does nothing without a hash', () => {
    const c = clock();
    const scrollTo = jest.fn();
    followHash({ hash: '', scrollTo, schedule: c.schedule });
    c.run(HASH_SETTLE_MS);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('stops when cancelled (the reader scrolls by hand meanwhile)', () => {
    const c = clock();
    const scrollTo = jest.fn();
    const cancel = followHash({ hash: '#on-som', scrollTo, schedule: c.schedule });
    c.run(0);
    cancel();
    c.run(HASH_SETTLE_MS);
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });
});

describe('useHashScroll: «On som» pressed on another page', () => {
  const { Platform } = require('react-native');
  const { renderHook } = require('@testing-library/react-native');
  const { useHashScroll } = require('../hashScroll');
  const { goToSection, HASH_EVENT } = require('../sectionLink');
  const os = Platform.OS;
  const g = globalThis as unknown as { window: Record<string, unknown>; document?: unknown };
  const keys = ['location', 'addEventListener', 'removeEventListener', 'dispatchEvent'];
  const saved: Record<string, unknown> = {};
  let scrollIntoView: jest.Mock;
  let hiddenScroll: jest.Mock;

  beforeEach(() => {
    jest.useFakeTimers();
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    for (const k of keys) saved[k] = g.window[k];
    saved.document = g.document;
    const events = new EventTarget();
    g.window.addEventListener = events.addEventListener.bind(events);
    g.window.removeEventListener = events.removeEventListener.bind(events);
    g.window.dispatchEvent = events.dispatchEvent.bind(events);
    // The router has not written /#on-som to the address bar yet when the home page mounts.
    g.window.location = { pathname: '/material', search: '', hash: '' };
    scrollIntoView = jest.fn();
    hiddenScroll = jest.fn();
    // Coming back home from a page opened from it: the earlier home page stays in the DOM, hidden.
    const hidden = { scrollIntoView: hiddenScroll, getClientRects: () => [] };
    const shown = { scrollIntoView, getClientRects: () => [{}] };
    g.document = { querySelectorAll: (sel: string) => (sel === '[id="on-som"]' ? [hidden, shown] : []) };
  });
  afterEach(() => {
    jest.useRealTimers();
    Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
    for (const k of keys) g.window[k] = saved[k];
    g.document = saved.document;
  });

  it('lands on the section once the home page has rendered, and tells the nav the hash changed', async () => {
    const heard = jest.fn();
    (g.window.addEventListener as (t: string, f: () => void) => void)(HASH_EVENT, heard);
    goToSection('on-som', '/material');
    const hook = await renderHook(() => useHashScroll());
    jest.advanceTimersByTime(HASH_SETTLE_MS);
    expect(scrollIntoView).toHaveBeenCalled();
    expect(hiddenScroll).not.toHaveBeenCalled();
    expect(heard).toHaveBeenCalled();
    hook.unmount();
  });

  it('does nothing on a plain visit to the home page', async () => {
    const hook = await renderHook(() => useHashScroll());
    jest.advanceTimersByTime(HASH_SETTLE_MS);
    expect(scrollIntoView).not.toHaveBeenCalled();
    hook.unmount();
  });
});
