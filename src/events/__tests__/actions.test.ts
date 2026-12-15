import { availableActions } from '../actions';

type Input = Parameters<typeof availableActions>[0];
const base: Input = {
  type: 'official_outing',
  isPublic: true,
  role: 'user',
  myStatus: null,
  isOrganizer: false,
  past: false,
};
const actions = (over: Partial<Input>) => availableActions({ ...base, ...over });

describe('availableActions', () => {
  it('asks anon to log in on a public official outing', () => {
    expect(actions({ role: 'anon' })).toEqual(['login']);
  });
  it('lets a non-member join an official outing', () => {
    expect(actions({ role: 'user' })).toContain('join');
  });
  it('lets a pending participant leave instead of joining', () => {
    const a = actions({ role: 'user', myStatus: 'pending' });
    expect(a).toContain('leave');
    expect(a).not.toContain('join');
  });
  it('does not let a rejected participant join again', () => {
    expect(actions({ role: 'user', myStatus: 'rejected' })).not.toContain('join');
  });
  it('asks a non-member to become a member on an official outing that is not public', () => {
    expect(actions({ type: 'official_outing', isPublic: false, role: 'user' })).toEqual(['becomeMember']);
  });
  it('lets a member join an official outing that is not public', () => {
    expect(actions({ type: 'official_outing', isPublic: false, role: 'member' })).toContain('join');
  });
  it('asks a non-member to become a member on a private outing', () => {
    expect(actions({ type: 'private_outing', isPublic: false, role: 'user' })).toEqual(['becomeMember']);
  });
  it('lets a member join a private outing', () => {
    expect(actions({ type: 'private_outing', isPublic: false, role: 'member' })).toContain('join');
  });
  it('offers going and not going on a meeting', () => {
    const a = actions({ type: 'meeting', isPublic: false, role: 'member' });
    expect(a).toContain('going');
    expect(a).toContain('notGoing');
  });
  it('asks a non-member to become a member on a private meeting', () => {
    expect(actions({ type: 'meeting', isPublic: false, role: 'user' })).toEqual(['becomeMember']);
  });
  it('asks a non-member to become a member on a public meeting (only members attend meetings)', () => {
    expect(actions({ type: 'meeting', isPublic: true, role: 'user' })).toEqual(['becomeMember']);
  });
  it('does not let a rejected participant leave (the rejection stays)', () => {
    const a = actions({ role: 'user', myStatus: 'rejected' });
    expect(a).not.toContain('leave');
    expect(a).not.toContain('join');
  });
  it('lets a non-member answer a public event', () => {
    expect(actions({ type: 'event', isPublic: true, role: 'user' })).toContain('going');
  });
  it('gives the organizer manage and edit', () => {
    const a = actions({ role: 'member', isOrganizer: true });
    expect(a).toContain('manage');
    expect(a).toContain('edit');
  });
  it('treats an admin as organizer', () => {
    expect(actions({ role: 'admin' })).toContain('manage');
  });
  it('lets the organizer of a past outing write the report, not join', () => {
    const a = actions({ role: 'member', isOrganizer: true, past: true });
    expect(a).toContain('writeReport');
    expect(a).not.toContain('join');
  });
  it('lets the organizer of a past club event write its crònica too', () => {
    expect(actions({ type: 'event', role: 'member', isOrganizer: true, past: true })).toContain('writeReport');
  });
  it('never offers a crònica for a meeting (it has minutes)', () => {
    expect(actions({ type: 'meeting', isPublic: false, role: 'admin', isOrganizer: true, past: true })).not.toContain('writeReport');
  });
  it('lets the organizer of a past meeting upload the minutes', () => {
    expect(actions({ type: 'meeting', isPublic: false, role: 'member', isOrganizer: true, past: true })).toContain(
      'uploadMinutes',
    );
  });
  it('never offers join or going on a past event', () => {
    for (const type of ['meeting', 'official_outing', 'private_outing', 'event'] as const) {
      for (const role of ['anon', 'user', 'member', 'admin'] as const) {
        const a = actions({ type, role, isPublic: true, past: true });
        expect(a).not.toContain('join');
        expect(a).not.toContain('going');
        expect(a).not.toContain('notGoing');
      }
    }
  });
});
