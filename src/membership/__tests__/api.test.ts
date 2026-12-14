import { approveRequest, MembershipError, submitMembershipRequest } from '../api';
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
