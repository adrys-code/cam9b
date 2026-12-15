import type { Database } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export type MembershipRequest = Database['public']['Tables']['membership_requests']['Row'];
export type MemberRow = Pick<
  Database['public']['Tables']['profiles']['Row'],
  'id' | 'full_name' | 'phone' | 'avatar_path' | 'is_federated' | 'licence_expires_on' | 'role'
>;

export class MembershipError extends Error {
  constructor(public readonly key: string) {
    super(key);
    this.name = 'MembershipError';
  }
}

type NotifyKind = 'new_request' | 'approved' | 'rejected';

// Notices (email + push) are best-effort and go out in the background: the database state is
// the source of truth, so the screen doesn't wait for the Edge Function (several seconds).
async function notify(requestId: string, kind: NotifyKind): Promise<void> {
  try {
    void supabase.functions.invoke('notify-membership', { body: { requestId, kind } }).catch(() => undefined);
  } catch {
    // ignore
  }
}

export function raise(error: { code?: string; message?: string } | null): void {
  if (!error) return;
  if (error.code === '23505') throw new MembershipError('membership.errors.alreadyPending');
  if (error.message?.includes('last admin')) throw new MembershipError('admin.errors.lastAdmin');
  if (error.code === '42501' || error.message?.includes('not authorized') || error.message?.includes('not allowed')) {
    throw new MembershipError('admin.errors.notAuthorized');
  }
  if (error.message?.includes('not a member')) throw new MembershipError('membership.fees.errors.notMember');
  if (error.message?.includes('invalid profile')) throw new MembershipError('admin.errors.invalidProfile');
  if (error.message?.includes('member not found')) throw new MembershipError('admin.errors.memberNotFound');
  throw new MembershipError('common.error');
}

export async function submitMembershipRequest(input: {
  fullName: string;
  phone: string;
  isFederated: boolean;
  motivation: string;
}): Promise<void> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new MembershipError('common.error');
  const { data, error } = await supabase
    .from('membership_requests')
    .insert({
      user_id: auth.user.id,
      full_name: input.fullName,
      phone: input.phone,
      is_federated: input.isFederated,
      motivation: input.motivation,
    })
    .select('id')
    .single();
  raise(error);
  if (data) await notify(data.id, 'new_request');
}

// Requests from the one-step join form are created by the database at sign-up, when there is
// no session to call the function with. Announce the pending one once a session exists; the
// function claims notified_at atomically, so calling this more than once sends one email.
export async function notifyPendingRequest(userId: string): Promise<void> {
  try {
    const { data } = await supabase
      .from('membership_requests')
      .select('id')
      .eq('user_id', userId)
      .eq('status', 'pending')
      .is('notified_at', null)
      .limit(1)
      .maybeSingle();
    if (data) await notify(data.id, 'new_request');
  } catch {
    // best-effort
  }
}

export async function getMyLatestRequest(userId: string): Promise<MembershipRequest | null> {
  const { data } = await supabase
    .from('membership_requests')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ?? null;
}

export async function listPendingRequests(): Promise<MembershipRequest[]> {
  const { data, error } = await supabase
    .from('membership_requests')
    .select('*')
    .eq('status', 'pending')
    .order('created_at', { ascending: true });
  raise(error);
  return data ?? [];
}

export async function approveRequest(id: string): Promise<void> {
  const { error } = await supabase.rpc('approve_membership', { request_id: id });
  raise(error);
  await notify(id, 'approved');
}

export async function rejectRequest(id: string): Promise<void> {
  const { error } = await supabase.rpc('reject_membership', { request_id: id });
  raise(error);
  await notify(id, 'rejected');
}

export async function listMembers(): Promise<MemberRow[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, phone, avatar_path, is_federated, licence_expires_on, role')
    .in('role', ['member', 'admin'])
    .order('full_name');
  raise(error);
  return data ?? [];
}

export async function removeMember(userId: string): Promise<void> {
  const { error } = await supabase.rpc('remove_member', { user_id: userId });
  raise(error);
}

export async function setAdmin(userId: string, value: boolean): Promise<void> {
  const { error } = await supabase.rpc('set_admin', { user_id: userId, value });
  raise(error);
}
