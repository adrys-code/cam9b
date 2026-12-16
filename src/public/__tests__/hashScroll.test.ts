import { followHash, HASH_SETTLE_MS } from '../hashScroll';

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
