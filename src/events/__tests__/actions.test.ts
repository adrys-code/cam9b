import { availableActions } from '../actions';

type Input = Parameters<typeof availableActions>[0];
const base: Input = { type: 'official_outing', role: 'user', isOrganizer: false, past: false };
const actions = (over: Partial<Input>) => availableActions({ ...base, ...over });

describe('availableActions', () => {
  it('gives nobody but the organizer anything to do (attendance is in WhatsApp)', () => {
    for (const type of ['meeting', 'official_outing', 'private_outing', 'event'] as const) {
      for (const role of ['anon', 'user', 'member'] as const) {
        for (const past of [false, true]) expect(actions({ type, role, past })).toEqual([]);
      }
    }
  });
  it('gives the organizer edit', () => {
    expect(actions({ role: 'member', isOrganizer: true })).toEqual(['edit']);
  });
  it('treats an admin as organizer', () => {
    expect(actions({ role: 'admin' })).toEqual(['edit']);
  });
  it('lets the organizer of a past outing write the report', () => {
    expect(actions({ role: 'member', isOrganizer: true, past: true })).toContain('writeReport');
  });
  it('lets the organizer of a past club event write its crònica too', () => {
    expect(actions({ type: 'event', role: 'member', isOrganizer: true, past: true })).toContain('writeReport');
  });
  it('never offers a crònica for a meeting (it has minutes)', () => {
    expect(actions({ type: 'meeting', role: 'admin', isOrganizer: true, past: true })).not.toContain('writeReport');
  });
  it('lets the organizer of a past meeting upload the minutes', () => {
    expect(actions({ type: 'meeting', role: 'member', isOrganizer: true, past: true })).toContain('uploadMinutes');
  });
});
