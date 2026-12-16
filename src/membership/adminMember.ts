import type { Database } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';
import type { ProfileInput } from '@/profile/schema';

import { raise } from './api';

type Row = Database['public']['Functions']['admin_get_member']['Returns'][number];
export type AppRole = Database['public']['Enums']['app_role'];

/** One member as the admin sees them on their page, with the fee for the chosen year. */
export type AdminMember = Omit<
  Row,
  'phone' | 'avatar_path' | 'licence_number' | 'licence_expires_on' | 'fee_paid_on' | 'fee_note'
> & {
  phone: string | null;
  avatar_path: string | null;
  licence_number: string | null;
  licence_expires_on: string | null;
  fee_paid_on: string | null;
  fee_note: string | null;
};

/** The member, or null when there is no such user. */
export async function getMember(userId: string, year: number): Promise<AdminMember | null> {
  const { data, error } = await supabase.rpc('admin_get_member', { p_user: userId, p_year: year });
  raise(error);
  return ((data ?? [])[0] as AdminMember | undefined) ?? null;
}

/** Saves what the member's own form edits, plus the role. Licence data is dropped when not federated. */
export async function updateMemberProfile(userId: string, v: ProfileInput, role: AppRole): Promise<void> {
  const { error } = await supabase.rpc('admin_update_profile', {
    p_user: userId,
    p_full_name: v.fullName,
    p_phone: v.phone || undefined,
    p_language: v.language,
    p_is_federated: v.isFederated,
    p_licence_number: v.isFederated ? v.licenceNumber || undefined : undefined,
    p_licence_expires_on: v.isFederated ? v.licenceExpiresOn || undefined : undefined,
    p_role: role,
  });
  raise(error);
}

/** Points the member's profile at a photo in their avatars folder, or clears it (null). */
export async function setMemberAvatar(userId: string, path: string | null): Promise<void> {
  const { error } = await supabase.rpc('admin_set_avatar', { p_user: userId, p_path: path ?? undefined });
  raise(error);
}

/** The list's quick role changes (admin only; the database never leaves the club without an admin). */
export async function setRole(userId: string, role: AppRole): Promise<void> {
  const { error } = await supabase.rpc('admin_set_role', { p_user: userId, p_role: role });
  raise(error);
}
