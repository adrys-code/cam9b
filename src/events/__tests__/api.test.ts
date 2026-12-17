import { createEvent, EventError, getEvent, listPast, listUpcoming, updateEvent } from '../api';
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

describe('createEvent', () => {
  const input = { type: 'official_outing', title: 'Pedraforca', starts_at: '2099-05-01T06:00:00Z', whatsapp_url: null } as Parameters<typeof createEvent>[0];
  const from = supabase.from as jest.Mock;
  const insertReturning = (id: string) => {
    const insert = jest.fn(() => ({ select: () => ({ single: () => Promise.resolve({ data: { id }, error: null }) }) }));
    from.mockReturnValue({ insert });
    return insert;
  };

  it('creates the event and announces it with a push (server decides who gets it)', async () => {
    const insert = insertReturning('e9');
    await expect(createEvent(input)).resolves.toBe('e9');
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ title: 'Pedraforca', created_by: 'u1' }));
    expect(supabase.functions.invoke).toHaveBeenCalledWith('notify-new-event', { body: { eventId: 'e9' } });
  });
  it('returns without waiting for the announcement (the push goes out in the background)', async () => {
    insertReturning('e9');
    (supabase.functions.invoke as jest.Mock).mockReturnValueOnce(new Promise(() => {}));
    await expect(createEvent(input)).resolves.toBe('e9');
  });
  it('still succeeds when the announcement fails', async () => {
    insertReturning('e9');
    (supabase.functions.invoke as jest.Mock).mockRejectedValueOnce(new Error('down'));
    await expect(createEvent(input)).resolves.toBe('e9');
  });
  it('does not announce when the insert fails', async () => {
    from.mockReturnValue({ insert: () => ({ select: () => ({ single: () => Promise.resolve({ data: null, error: { message: 'boom' } }) }) }) });
    await expect(createEvent(input)).rejects.toEqual(new EventError('common.error'));
    expect(supabase.functions.invoke).not.toHaveBeenCalled();
  });
});

describe('updateEvent', () => {
  it('never announces an edit', async () => {
    const from = supabase.from as jest.Mock;
    from.mockReturnValue({
      update: () => ({ eq: () => Promise.resolve({ error: null }) }),
      delete: () => ({ eq: () => Promise.resolve({ error: null }) }),
    });
    await updateEvent('e9', { type: 'official_outing', title: 'Pedraforca', starts_at: '2099-05-01T06:00:00Z', whatsapp_url: null } as Parameters<typeof updateEvent>[1]);
    expect(supabase.functions.invoke).not.toHaveBeenCalled();
  });
});

describe('members-only minutes', () => {
  const from = supabase.from as jest.Mock;

  it('lists events without the minutes columns (they are not readable directly)', async () => {
    const limit = jest.fn().mockResolvedValue({ data: [], error: null });
    const select = jest.fn().mockReturnValue({ gte: () => ({ order: () => ({ limit }) }) });
    from.mockReturnValue({ select });
    await listUpcoming(3);
    expect(select.mock.calls[0][0]).not.toBe('*');
    expect(select.mock.calls[0][0]).not.toMatch(/minutes/);
  });

  it('asks the server for one kind only: outings, or club events and meetings', async () => {
    const calls: [string, unknown[]][] = [];
    const chain: Record<string, (...a: unknown[]) => unknown> = {};
    for (const m of ['select', 'gte', 'in', 'not', 'order']) chain[m] = (...a: unknown[]) => (calls.push([m, a]), chain);
    chain.limit = (...a: unknown[]) => (calls.push(['limit', a]), Promise.resolve({ data: [], error: null }));
    from.mockReturnValue(chain);
    await listUpcoming(4, 'outings');
    expect(calls).toContainEqual(['in', ['type', ['official_outing', 'private_outing']]]);
    expect(calls).toContainEqual(['limit', [4]]);
    calls.length = 0;
    await listUpcoming(4, 'gatherings');
    expect(calls).toContainEqual(['not', ['type', 'in', '(official_outing,private_outing)']]);
    calls.length = 0;
    await listUpcoming(3);
    expect(calls.map((c) => c[0])).not.toContain('in');
    expect(calls.map((c) => c[0])).not.toContain('not');
  });

  it('adds the minutes from event_minutes, empty for non-members', async () => {
    const maybeSingle = jest.fn().mockResolvedValue({ data: { id: 'e1', title: 'Junta' }, error: null });
    const select = jest.fn().mockReturnValue({ eq: () => ({ maybeSingle }) });
    from.mockReturnValue({ select });
    rpc.mockResolvedValueOnce({ data: [{ minutes_text: 'Acta', minutes_path: null }], error: null });
    expect(await getEvent('e1')).toMatchObject({ title: 'Junta', minutes_text: 'Acta', minutes_path: null });
    expect(rpc).toHaveBeenCalledWith('event_minutes', { p_event: 'e1' });
    expect(select.mock.calls[0][0]).not.toMatch(/minutes|\*/);

    rpc.mockResolvedValueOnce({ data: [], error: null });
    expect(await getEvent('e1')).toMatchObject({ minutes_text: null, minutes_path: null });
  });
  it('adds the body photo on its own: a database without the column still shows the event', async () => {
    const byColumns = (columns: string) =>
      columns === 'photo_path'
        ? photo
        : Promise.resolve({ data: { id: 'e1', title: 'Sopar' }, error: null });
    let photo: Promise<unknown> = Promise.resolve({ data: { photo_path: 'e1/a.jpg' }, error: null });
    const select = jest.fn((columns: string) => ({ eq: () => ({ maybeSingle: () => byColumns(columns) }) }));
    from.mockReturnValue({ select });
    rpc.mockResolvedValue({ data: [], error: null });
    expect(await getEvent('e1')).toMatchObject({ title: 'Sopar', photo_path: 'e1/a.jpg' });
    // Lists and the main select never ask for it.
    expect(select.mock.calls[0][0]).not.toMatch(/photo_path/);

    photo = Promise.resolve({ data: null, error: { code: '42703', message: 'column events.photo_path does not exist' } });
    expect(await getEvent('e1')).toMatchObject({ title: 'Sopar', photo_path: null });
  });
});

describe('listPast', () => {
  it('lists events that already started, newest first', async () => {
    const limit = jest.fn().mockResolvedValue({ data: [{ id: 'r1' }], error: null });
    const order = jest.fn().mockReturnValue({ limit });
    const lt = jest.fn().mockReturnValue({ order });
    (supabase.from as jest.Mock).mockReturnValue({ select: () => ({ lt }) });
    expect(await listPast(20)).toMatchObject([{ id: 'r1', minutes_text: null }]);
    expect(lt.mock.calls[0][0]).toBe('starts_at');
    expect(order).toHaveBeenCalledWith('starts_at', { ascending: false });
    expect(limit).toHaveBeenCalledWith(20);
  });
});
