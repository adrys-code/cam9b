import { decideParticipant, EventError, getCounts, joinOuting, leaveEvent } from '../api';
import { supabase } from '@/lib/supabase';

jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: jest.fn(),
    rpc: jest.fn(),
    functions: { invoke: jest.fn().mockResolvedValue({ error: null }) },
    auth: { getUser: jest.fn().mockResolvedValue({ data: { user: { id: 'u1' } } }) },
  },
}));

const rpc = supabase.rpc as jest.Mock;

beforeEach(() => jest.clearAllMocks());

describe('joinOuting', () => {
  it('signs up through the database and notifies the organizer', async () => {
    rpc.mockResolvedValue({ data: 'pending', error: null });
    await expect(joinOuting('e1')).resolves.toBe('pending');
    expect(rpc).toHaveBeenCalledWith('join_outing', { p_event: 'e1' });
    expect(supabase.functions.invoke).toHaveBeenCalledWith('notify-event', {
      body: { eventId: 'e1', userId: 'u1', kind: 'signup' },
    });
  });
  it('does not notify when the user was already accepted', async () => {
    rpc.mockResolvedValue({ data: 'accepted', error: null });
    await expect(joinOuting('e1')).resolves.toBe('accepted');
    expect(supabase.functions.invoke).not.toHaveBeenCalled();
  });
  it('explains when joining is not allowed', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'not allowed' } });
    await expect(joinOuting('e1')).rejects.toEqual(new EventError('events.errors.notAllowed'));
    expect(supabase.functions.invoke).not.toHaveBeenCalled();
  });
  it('explains when sign-ups are closed', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'event closed' } });
    await expect(joinOuting('e1')).rejects.toEqual(new EventError('events.errors.closed'));
  });
  it('still succeeds when the email fails', async () => {
    rpc.mockResolvedValue({ data: 'pending', error: null });
    (supabase.functions.invoke as jest.Mock).mockRejectedValueOnce(new Error('smtp down'));
    await expect(joinOuting('e1')).resolves.toBe('pending');
  });
});

describe('leaveEvent', () => {
  it('notifies the organizer when an accepted participant leaves', async () => {
    rpc.mockResolvedValue({ data: 'accepted', error: null });
    await leaveEvent('e1');
    expect(rpc).toHaveBeenCalledWith('leave_event', { p_event: 'e1' });
    expect(supabase.functions.invoke).toHaveBeenCalledWith('notify-event', {
      body: { eventId: 'e1', userId: 'u1', kind: 'left' },
    });
  });
  it('does not notify when a pending participant leaves', async () => {
    rpc.mockResolvedValue({ data: 'pending', error: null });
    await leaveEvent('e1');
    expect(supabase.functions.invoke).not.toHaveBeenCalled();
  });
});

describe('decideParticipant', () => {
  it('accepts and notifies the participant', async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    await decideParticipant('e1', 'u2', true);
    expect(rpc).toHaveBeenCalledWith('decide_participant', { p_event: 'e1', p_user: 'u2', p_accept: true });
    expect(supabase.functions.invoke).toHaveBeenCalledWith('notify-event', {
      body: { eventId: 'e1', userId: 'u2', kind: 'accepted' },
    });
  });
  it('maps an unknown participant to the generic error', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'participant not found' } });
    await expect(decideParticipant('e1', 'u2', false)).rejects.toEqual(new EventError('common.error'));
  });
});

describe('getCounts', () => {
  it('returns zeros when the event is not visible', async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    await expect(getCounts('e1')).resolves.toEqual({ accepted: 0, pending: 0, going: 0 });
  });
});
