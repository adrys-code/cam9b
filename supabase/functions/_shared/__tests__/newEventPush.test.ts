import { formatEventDate } from '@/events/dates';

import {
  announceDecision,
  announceRecipients,
  chunk,
  formatNoticeDate,
  newEventPushText,
  type AnnounceEvent,
  type AnnounceProfile,
} from '../newEventPush';

const NOW = new Date('2026-12-15T10:00:00Z');
const event = (over: Partial<AnnounceEvent> = {}): AnnounceEvent => ({
  type: 'official_outing',
  is_public: true,
  created_by: 'creator',
  starts_at: '2027-01-10T07:00:00Z',
  announced_at: null,
  ...over,
});
const profiles: AnnounceProfile[] = [
  { id: 'creator', role: 'member', language: 'ca', push_enabled: true },
  { id: 'admin', role: 'admin', language: 'es', push_enabled: true },
  { id: 'member', role: 'member', language: 'ca', push_enabled: true },
  { id: 'user', role: 'user', language: 'es', push_enabled: true },
  { id: 'muted', role: 'member', language: 'ca', push_enabled: false },
];
const ids = (rs: AnnounceProfile[]) => rs.map((r) => r.id).sort();

describe('newEventPushText', () => {
  it('names the kind of event and its title, in the recipient language', () => {
    const p = { title: 'Pedraforca', startsAt: '2027-01-10T07:00:00Z' };
    expect(newEventPushText('official_outing', 'ca', p, NOW).title).toBe('Nova sortida: Pedraforca');
    expect(newEventPushText('private_outing', 'es', p, NOW).title).toBe('Nueva salida: Pedraforca');
    expect(newEventPushText('event', 'ca', p, NOW).title).toBe('Nou esdeveniment: Pedraforca');
    expect(newEventPushText('event', 'es', p, NOW).title).toBe('Nuevo evento: Pedraforca');
    expect(newEventPushText('meeting', 'ca', p, NOW).title).toBe('Nova reunió: Pedraforca');
    expect(newEventPushText('meeting', 'es', p, NOW).title).toBe('Nueva reunión: Pedraforca');
  });

  it('names whoever created it, by first name, in the recipient language', () => {
    const p = { title: 'Pedraforca', startsAt: '2027-01-10T07:00:00Z', creatorName: 'Adrian Rebollo' };
    expect(newEventPushText('official_outing', 'ca', p, NOW).title).toBe('Adrian ha creat una sortida: Pedraforca');
    expect(newEventPushText('private_outing', 'ca', p, NOW).title).toBe('Adrian ha creat una sortida: Pedraforca');
    expect(newEventPushText('meeting', 'ca', p, NOW).title).toBe('Adrian ha creat una reunió: Pedraforca');
    expect(newEventPushText('event', 'ca', p, NOW).title).toBe('Adrian ha creat un esdeveniment: Pedraforca');
    expect(newEventPushText('official_outing', 'es', p, NOW).title).toBe('Adrian ha creado una salida: Pedraforca');
    expect(newEventPushText('meeting', 'es', p, NOW).title).toBe('Adrian ha creado una reunión: Pedraforca');
    expect(newEventPushText('event', 'es', p, NOW).title).toBe('Adrian ha creado un evento: Pedraforca');
    // The date stays in the body.
    expect(newEventPushText('event', 'ca', p, NOW).body).toContain('08:00');
  });

  it('keeps today\'s wording when the creator has no name (never their email: it goes to the whole club)', () => {
    for (const creatorName of ['', '   ', null, undefined, 'pep@example.com']) {
      const p = { title: 'Pedraforca', startsAt: '2027-01-10T07:00:00Z', creatorName };
      expect(newEventPushText('official_outing', 'ca', p, NOW).title).toBe('Nova sortida: Pedraforca');
      expect(newEventPushText('meeting', 'es', p, NOW).title).toBe('Nueva reunión: Pedraforca');
    }
  });

  it('says when it starts, in Madrid time', () => {
    // 07:00 UTC in January is 08:00 in Madrid.
    const ca = newEventPushText('official_outing', 'ca', { title: 'X', startsAt: '2027-01-10T07:00:00Z' }, NOW).body;
    expect(ca).toContain('08:00');
    expect(ca).toContain('10');
  });
});

describe('formatNoticeDate', () => {
  it('reads like the dates on the site (same helper output), with the year only when it is not this year', () => {
    for (const iso of ['2026-12-20T17:30:00Z', '2027-01-10T07:00:00Z', '2027-07-04T22:15:00Z']) {
      for (const lang of ['ca', 'es'] as const) {
        expect(formatNoticeDate(iso, lang, NOW)).toBe(formatEventDate(iso, null, lang, 2026));
      }
    }
  });

  it('judges "this year" on the Madrid calendar', () => {
    // 23:30 UTC on 31 Dec is already 1 Jan in Madrid.
    const now = new Date('2026-12-31T23:30:00Z');
    expect(formatNoticeDate('2027-02-01T10:00:00Z', 'ca', now)).toBe(formatEventDate('2027-02-01T10:00:00Z', null, 'ca', 2027));
  });
});

describe('announceDecision', () => {
  it('lets the creator or an admin announce a future event once', () => {
    expect(announceDecision(event(), 'creator', false, NOW)).toBe('send');
    expect(announceDecision(event(), 'someone', true, NOW)).toBe('send');
  });

  it('forbids anyone else', () => {
    expect(announceDecision(event(), 'someone', false, NOW)).toBe('forbidden');
    expect(announceDecision(event({ created_by: null }), 'someone', false, NOW)).toBe('forbidden');
  });

  it('skips events that already started or were already announced', () => {
    expect(announceDecision(event({ starts_at: '2026-12-15T09:59:00Z' }), 'creator', false, NOW)).toBe('skip');
    expect(announceDecision(event({ starts_at: NOW.toISOString() }), 'creator', false, NOW)).toBe('skip');
    expect(announceDecision(event({ announced_at: '2026-12-15T09:00:00Z' }), 'creator', false, NOW)).toBe('skip');
  });
});

describe('announceRecipients', () => {
  it('sends public outings and public club events to everyone but the creator', () => {
    expect(ids(announceRecipients(event(), profiles))).toEqual(['admin', 'member', 'user']);
    expect(ids(announceRecipients(event({ type: 'event' }), profiles))).toEqual(['admin', 'member', 'user']);
  });

  it('sends meetings and private events only to members', () => {
    expect(ids(announceRecipients(event({ type: 'meeting' }), profiles))).toEqual(['admin', 'member']);
    expect(ids(announceRecipients(event({ type: 'meeting', is_public: true }), profiles))).toEqual(['admin', 'member']);
    expect(ids(announceRecipients(event({ is_public: false }), profiles))).toEqual(['admin', 'member']);
    expect(ids(announceRecipients(event({ type: 'private_outing', is_public: false }), profiles))).toEqual(['admin', 'member']);
    expect(ids(announceRecipients(event({ type: 'private_outing', is_public: true }), profiles))).toEqual(['admin', 'member']);
  });

  it('skips people who turned push off', () => {
    expect(ids(announceRecipients(event(), profiles))).not.toContain('muted');
  });
});

describe('chunk', () => {
  it('splits a list in groups of at most n', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 20)).toEqual([]);
  });
});
