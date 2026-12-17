// The club's membership form («Fitxa d'inscripció»): personal data, the year's licence, the
// WhatsApp opt-in and the consent. Same rules as the database (save_member_form). Personal data:
// read and written only by the person and the admins (member_details / member_licences RLS).
import { z } from 'zod';

import { madridYear } from '@/events/dates';
import { supabase } from '@/lib/supabase';
import { isValidIsoDate } from '@/profile/schema';

import { MembershipError, raise } from './api';
import { getNewestPricedYear, getOpenFeeYear } from './fees';
import { choiceOf, FEDERATIONS, formYearFor, LICENCE_CODES, type Federation, type LicenceChoice, type LicenceCode } from './licences';
import { PHONE_RE } from './requestSchema';

/** Required yes/no questions start unanswered: null is "no answer yet". */
export type YesNo = boolean | null;

export type MemberFormInput = {
  firstName: string;
  lastName: string;
  idDocument: string;
  /** 'YYYY-MM-DD' or '' */
  birthDate: string;
  phone: string;
  address: string;
  /** «Et vols federar?» */
  federate: YesNo;
  federation: Federation | '';
  code: LicenceCode | '';
  whatsapp: YesNo;
  /** Must be yes to send. */
  consent: YesNo;
};

export const emptyMemberForm: MemberFormInput = {
  firstName: '',
  lastName: '',
  idDocument: '',
  birthDate: '',
  phone: '',
  address: '',
  federate: null,
  federation: '',
  code: '',
  whatsapp: null,
  consent: null,
};

/** Builds the schema against today's date ('YYYY-MM-DD'), so a birth date can't be in the future. */
export function memberFormSchema(today: string) {
  return z
    .object({
      firstName: z.string().trim().min(1, { message: 'memberForm.errors.firstName' }).max(100, { message: 'memberForm.errors.tooLong' }),
      lastName: z.string().trim().min(1, { message: 'memberForm.errors.lastName' }).max(150, { message: 'memberForm.errors.tooLong' }),
      idDocument: z.string().trim().min(1, { message: 'memberForm.errors.idDocument' }).max(30, { message: 'memberForm.errors.tooLong' }),
      birthDate: z
        .string()
        .refine((v) => isValidIsoDate(v) && v >= '1900-01-01' && v <= today, { message: 'memberForm.errors.birthDate' }),
      phone: z.string().trim().regex(PHONE_RE, { message: 'profile.errors.phone' }),
      address: z.string().trim().min(1, { message: 'memberForm.errors.address' }).max(300, { message: 'memberForm.errors.tooLong' }),
      federate: z.boolean({ message: 'memberForm.errors.federate' }),
      federation: z.union([z.enum(FEDERATIONS as [Federation, ...Federation[]]), z.literal('')]),
      code: z.union([z.enum(LICENCE_CODES as [LicenceCode, ...LicenceCode[]]), z.literal('')]),
      whatsapp: z.boolean({ message: 'memberForm.errors.whatsapp' }),
      consent: z.literal(true, { message: 'memberForm.errors.consent' }),
    })
    .refine((v) => !v.federate || (v.federation !== '' && v.code !== ''), {
      message: 'memberForm.errors.licence',
      path: ['code'],
    });
}

export type MemberFormErrors = Partial<Record<keyof MemberFormInput, string>>;

/** Validates the form: either the errors (i18n keys, first one per field) or the clean values. */
export function checkMemberForm(v: MemberFormInput, today: string): { ok: true; value: MemberFormInput } | { ok: false; errors: MemberFormErrors } {
  const parsed = memberFormSchema(today).safeParse(v);
  if (parsed.success) return { ok: true, value: { ...v, ...parsed.data } };
  const errors: MemberFormErrors = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path[0] as keyof MemberFormInput;
    errors[key] ??= issue.message;
  }
  return { ok: false, errors };
}

/** The choice the form describes (null = no licence, club fee only). */
export function formChoice(v: Pick<MemberFormInput, 'federate' | 'federation' | 'code'>): LicenceChoice {
  return v.federate ? choiceOf(v.federation, v.code) : null;
}

/**
 * "Anna Maria Prova" → NOM "Anna", COGNOMS "Maria Prova": only a first guess from the profile name
 * for an empty form (the person corrects it). The two are stored apart and never joined again.
 */
export function splitFullName(full: string): { firstName: string; lastName: string } {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  return { firstName: parts[0] ?? '', lastName: parts.slice(1).join(' ') };
}

export type StoredMemberForm = {
  details: {
    first_name: string;
    last_name: string;
    id_document: string;
    birth_date: string;
    address: string;
    whatsapp: boolean;
    consent_at: string;
    updated_at: string;
  } | null;
  /** The licence row for `year`, if any. */
  licence: { year: number; federation: string | null; code: string | null } | null;
};

/**
 * The form's year (Fitxa de soci <year>, member_licences.year): the same year the fee is paid for,
 * i.e. the newest one opened in Tresoreria (formYearFor covers "none open yet").
 */
export async function getFormYear(): Promise<number> {
  const [open, priced] = await Promise.all([getOpenFeeYear(), getNewestPricedYear()]);
  return formYearFor(open, priced === null ? [] : [priced], madridYear(Date.now()));
}

/** One person's form and their licence for `year` (own row, or anyone's for an admin). */
export async function getMemberForm(userId: string, year: number): Promise<StoredMemberForm> {
  const [details, licence] = await Promise.all([
    supabase
      .from('member_details')
      .select('first_name, last_name, id_document, birth_date, address, whatsapp, consent_at, updated_at')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase.from('member_licences').select('year, federation, code').eq('user_id', userId).eq('year', year).maybeSingle(),
  ]);
  raise(details.error);
  raise(licence.error);
  return { details: details.data ?? null, licence: licence.data ?? null };
}

/** Form values from what is stored, falling back to the profile (name, phone) for a first fill. */
export function memberFormDefaults(stored: StoredMemberForm | null, profile: { full_name: string; phone: string | null }): MemberFormInput {
  const d = stored?.details;
  const l = stored?.licence;
  const choice = l ? choiceOf(l.federation, l.code) : null;
  const name = d ? { firstName: d.first_name, lastName: d.last_name } : splitFullName(profile.full_name);
  return {
    ...emptyMemberForm,
    ...name,
    phone: profile.phone ?? '',
    ...(d
      ? { idDocument: d.id_document, birthDate: d.birth_date, address: d.address, whatsapp: d.whatsapp, consent: true }
      : null),
    ...(l ? { federate: choice !== null, federation: choice?.federation ?? '', code: choice?.code ?? '' } : null),
  };
}

/** What is missing for the current year: the personal data, the licence choice, or nothing. */
export function formStatus(stored: StoredMemberForm | null | undefined, phone: string | null): 'missing' | 'licence' | 'complete' {
  if (!stored?.details || !phone) return 'missing';
  if (!stored.licence) return 'licence';
  return 'complete';
}

/** Saves the whole form for `userId` (themself, or anyone for an admin), the licence for `year` (getFormYear). */
export async function saveMemberForm(userId: string, v: MemberFormInput, year: number): Promise<void> {
  const choice = formChoice(v);
  if (v.federate && !choice) throw new MembershipError('memberForm.errors.licence');
  const { error } = await supabase.rpc('save_member_form', {
    p_user: userId,
    p_first_name: v.firstName.trim(),
    p_last_name: v.lastName.trim(),
    p_id_document: v.idDocument.trim(),
    p_birth_date: v.birthDate,
    p_phone: v.phone.trim(),
    p_address: v.address.trim(),
    p_year: year,
    p_federation: choice?.federation ?? null,
    p_code: choice?.code ?? null,
    p_whatsapp: v.whatsapp ?? false,
    p_consent: v.consent === true,
  });
  if (error?.message?.includes('licence locked')) throw new MembershipError('memberForm.errors.licenceLocked');
  if (error?.message?.includes('invalid member form')) throw new MembershipError('memberForm.errors.invalid');
  raise(error);
}

/** The Fitxa (profile): the personal data only; the year's licence is chosen in the Quota tab. */
export async function saveMemberDetails(userId: string, v: MemberFormInput): Promise<void> {
  const { error } = await supabase.rpc('save_member_form', {
    p_user: userId,
    p_first_name: v.firstName.trim(),
    p_last_name: v.lastName.trim(),
    p_id_document: v.idDocument.trim(),
    p_birth_date: v.birthDate,
    p_phone: v.phone.trim(),
    p_address: v.address.trim(),
    p_year: null,
    p_federation: null,
    p_code: null,
    p_whatsapp: v.whatsapp ?? false,
    p_consent: v.consent === true,
  });
  if (error?.message?.includes('invalid member form')) throw new MembershipError('memberForm.errors.invalid');
  raise(error);
}

/**
 * The Quota tab's choice for `year`: a licence or null (club only). Locked once that year's fee is
 * paid (the junta changes it then).
 */
export async function saveMemberLicence(userId: string, year: number, choice: LicenceChoice): Promise<void> {
  const { error } = await supabase.rpc('save_member_licence', {
    p_user: userId,
    p_year: year,
    p_federation: choice?.federation ?? null,
    p_code: choice?.code ?? null,
  });
  if (error?.message?.includes('licence locked')) throw new MembershipError('memberForm.errors.licenceLocked');
  if (error?.message?.includes('invalid member form')) throw new MembershipError('memberForm.errors.licence');
  raise(error);
}

export type LicenceRow = { userId: string; federation: string | null; code: string | null };

/** Every licence choice for one year (admins only; RLS gives others just their own). */
export async function listLicences(year: number): Promise<LicenceRow[]> {
  const { data, error } = await supabase.from('member_licences').select('user_id, federation, code').eq('year', year);
  raise(error);
  return (data ?? []).map((r) => ({ userId: r.user_id, federation: r.federation, code: r.code }));
}

/** The forms of these people (admins: the requests list). */
export async function listMemberForms(userIds: string[], year: number): Promise<Map<string, StoredMemberForm>> {
  const out = new Map<string, StoredMemberForm>();
  if (userIds.length === 0) return out;
  const [details, licences] = await Promise.all([
    supabase
      .from('member_details')
      .select('user_id, first_name, last_name, id_document, birth_date, address, whatsapp, consent_at, updated_at')
      .in('user_id', userIds),
    supabase.from('member_licences').select('user_id, year, federation, code').eq('year', year).in('user_id', userIds),
  ]);
  raise(details.error);
  raise(licences.error);
  for (const id of userIds) out.set(id, { details: null, licence: null });
  for (const { user_id, ...d } of details.data ?? []) out.get(user_id)!.details = d;
  for (const { user_id, ...l } of licences.data ?? []) out.get(user_id)!.licence = l;
  return out;
}
