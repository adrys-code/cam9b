import { gearNoticeDecision, madridToday, reminderCutoff } from '../gearGate';

const owner = 'u1';
const row = { user_id: owner, status: 'reserved', incident: null, notified_reserved_at: null, notified_incident_at: null, notified_returned_at: null };

describe('gearNoticeDecision', () => {
  it('forbids anyone but the owner, and a missing reservation', () => {
    expect(gearNoticeDecision('reserved', row, 'u2')).toBe('forbidden');
    expect(gearNoticeDecision('incident', { ...row, incident: 'x' }, 'u2')).toBe('forbidden');
    expect(gearNoticeDecision('reserved', null, owner)).toBe('forbidden');
  });

  it('sends the reservation notice once', () => {
    expect(gearNoticeDecision('reserved', row, owner)).toBe('send');
    expect(gearNoticeDecision('reserved', { ...row, notified_reserved_at: '2026-12-14T10:00:00Z' }, owner)).toBe('skip');
  });

  it('sends the incident notice once, and only when there is an incident', () => {
    expect(gearNoticeDecision('incident', row, owner)).toBe('skip');
    expect(gearNoticeDecision('incident', { ...row, incident: '   ' }, owner)).toBe('skip');
    expect(gearNoticeDecision('incident', { ...row, incident: 'Corda pelada' }, owner)).toBe('send');
    expect(
      gearNoticeDecision('incident', { ...row, incident: 'Corda pelada', notified_incident_at: '2026-12-14T10:00:00Z' }, owner),
    ).toBe('skip');
  });
});

describe('gearNoticeDecision: returned', () => {
  const back = { ...row, status: 'returned' };
  it('tells the admins once that the gear is back, only once it really is returned', () => {
    expect(gearNoticeDecision('returned', row, owner)).toBe('skip');
    expect(gearNoticeDecision('returned', back, owner)).toBe('send');
    expect(gearNoticeDecision('returned', { ...back, notified_returned_at: '2026-12-14T10:00:00Z' }, owner)).toBe('skip');
    expect(gearNoticeDecision('returned', back, 'u2')).toBe('forbidden');
  });
});

describe('madridToday', () => {
  it('uses the Madrid date, not the UTC one', () => {
    // 23:30 UTC on Dec 14 is 00:30 on Dec 15 in Madrid (UTC+1 in winter).
    expect(madridToday(new Date('2026-12-14T23:30:00Z'))).toBe('2026-12-15');
    // 22:30 UTC on Jul 14 is 00:30 on Jul 15 in Madrid (UTC+2 in summer).
    expect(madridToday(new Date('2026-07-14T22:30:00Z'))).toBe('2026-07-15');
    expect(madridToday(new Date('2026-12-14T12:00:00Z'))).toBe('2026-12-14');
  });
});

describe('reminderCutoff', () => {
  it('is 20 hours before now', () => {
    expect(reminderCutoff(new Date('2026-12-15T07:00:00Z'))).toBe('2026-12-14T11:00:00.000Z');
  });
});
