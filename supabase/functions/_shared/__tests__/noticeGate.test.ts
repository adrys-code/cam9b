import { noticeDecision } from '../noticeGate.ts';

const now = new Date('2026-12-14T12:00:00Z');
const ago = (min: number) => new Date(now.getTime() - min * 60_000).toISOString();

describe('noticeDecision', () => {
  it('sends "left" only for a pending notice recorded by a real leave', () => {
    expect(noticeDecision('left', null, now)).toBe('forbidden');
    expect(noticeDecision('left', { created_at: ago(1), sent_at: null }, now)).toBe('send');
  });

  it('does not send the same "left" twice', () => {
    expect(noticeDecision('left', { created_at: ago(5), sent_at: ago(4) }, now)).toBe('skip');
  });

  it('ignores a stale pending "left" (over a day old)', () => {
    expect(noticeDecision('left', { created_at: ago(60 * 25), sent_at: null }, now)).toBe('skip');
  });

  it.each(['going', 'not_going'] as const)('sends "%s" only for a real change of answer recorded by rsvp, once', (kind) => {
    expect(noticeDecision(kind, null, now)).toBe('forbidden');
    expect(noticeDecision(kind, { created_at: ago(1), sent_at: null }, now)).toBe('send');
    expect(noticeDecision(kind, { created_at: ago(5), sent_at: ago(4) }, now)).toBe('skip');
  });

  it('sends other kinds at most once an hour per event, person and kind', () => {
    expect(noticeDecision('signup', null, now)).toBe('send');
    expect(noticeDecision('signup', { created_at: ago(10), sent_at: ago(10) }, now)).toBe('skip');
    expect(noticeDecision('accepted', { created_at: ago(61), sent_at: ago(61) }, now)).toBe('send');
  });
});
