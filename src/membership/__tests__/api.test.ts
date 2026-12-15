import { approveRequest, MembershipError, notifyPendingRequest, submitMembershipRequest } from '../api';
import { supabase } from '@/lib/supabase';

jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: jest.fn(),
    rpc: jest.fn(),
    functions: { invoke: jest.fn().mockResolvedValue({ error: null }) },
    auth: { getUser: jest.fn().mockResolvedValue({ data: { user: { id: 'u1' } } }) },
  },
}));

const input = { fullName: 'Pere', phone: '600333444', isFederated: false, motivation: 'Muntanya' };

function mockInsert(result: { data?: unknown; error: unknown }) {
  const single = jest.fn().mockResolvedValue(result);
  const select = jest.fn().mockReturnValue({ single });
  const insert = jest.fn().mockReturnValue({ select });
  (supabase.from as jest.Mock).mockReturnValue({ insert });
  return insert;
}

beforeEach(() => jest.clearAllMocks());

it('creates a pending request for the current user and notifies the admins', async () => {
  const insert = mockInsert({ data: { id: 'r1' }, error: null });
  await submitMembershipRequest(input);
  expect(insert).toHaveBeenCalledWith({
    user_id: 'u1',
    full_name: 'Pere',
    phone: '600333444',
    is_federated: false,
    motivation: 'Muntanya',
  });
  expect(supabase.functions.invoke).toHaveBeenCalledWith('notify-membership', {
    body: { requestId: 'r1', kind: 'new_request' },
  });
});

it('returns without waiting for the notice (email and push go out in the background)', async () => {
  mockInsert({ data: { id: 'r1' }, error: null });
  (supabase.functions.invoke as jest.Mock).mockReturnValueOnce(new Promise(() => {}));
  await expect(submitMembershipRequest(input)).resolves.toBeUndefined();
});

it('explains that a request is already pending', async () => {
  mockInsert({ data: null, error: { code: '23505', message: 'duplicate key' } });
  await expect(submitMembershipRequest(input)).rejects.toEqual(new MembershipError('membership.errors.alreadyPending'));
  expect(supabase.functions.invoke).not.toHaveBeenCalled();
});

it('approves through the database function and notifies the requester', async () => {
  (supabase.rpc as jest.Mock).mockResolvedValue({ error: null });
  await approveRequest('r1');
  expect(supabase.rpc).toHaveBeenCalledWith('approve_membership', { request_id: 'r1' });
  expect(supabase.functions.invoke).toHaveBeenCalledWith('notify-membership', {
    body: { requestId: 'r1', kind: 'approved' },
  });
});

it('still succeeds when the notification email fails', async () => {
  (supabase.rpc as jest.Mock).mockResolvedValue({ error: null });
  (supabase.functions.invoke as jest.Mock).mockRejectedValueOnce(new Error('smtp down'));
  await expect(approveRequest('r1')).resolves.toBeUndefined();
});

describe('notifyPendingRequest (requests created at sign-up by the database)', () => {
  function mockPending(row: { id: string } | null) {
    const chain: Record<string, jest.Mock> = {};
    chain.select = jest.fn(() => chain);
    chain.eq = jest.fn(() => chain);
    chain.is = jest.fn(() => chain);
    chain.limit = jest.fn(() => chain);
    chain.maybeSingle = jest.fn().mockResolvedValue({ data: row, error: null });
    (supabase.from as jest.Mock).mockReturnValue(chain);
    return chain;
  }

  it('notifies the admins about my pending request that was never announced', async () => {
    const chain = mockPending({ id: 'r9' });
    await notifyPendingRequest('u1');
    expect(supabase.from).toHaveBeenCalledWith('membership_requests');
    expect(chain.eq).toHaveBeenCalledWith('user_id', 'u1');
    expect(chain.eq).toHaveBeenCalledWith('status', 'pending');
    expect(chain.is).toHaveBeenCalledWith('notified_at', null);
    expect(supabase.functions.invoke).toHaveBeenCalledWith('notify-membership', {
      body: { requestId: 'r9', kind: 'new_request' },
    });
  });

  it('does nothing when there is nothing to announce', async () => {
    mockPending(null);
    await notifyPendingRequest('u1');
    expect(supabase.functions.invoke).not.toHaveBeenCalled();
  });

  it('never throws', async () => {
    (supabase.from as jest.Mock).mockImplementation(() => {
      throw new Error('offline');
    });
    await expect(notifyPendingRequest('u1')).resolves.toBeUndefined();
  });
});
