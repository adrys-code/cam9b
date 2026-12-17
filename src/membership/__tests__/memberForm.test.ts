import { checkMemberForm, emptyMemberForm, formChoice, formStatus, memberFormDefaults, saveMemberDetails, saveMemberForm, saveMemberLicence, splitFullName, type MemberFormInput } from '../memberForm';
import { supabase } from '@/lib/supabase';

jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn(), from: jest.fn() } }));

// Fake person: never real members' data in the repo.
const filled: MemberFormInput = {
  firstName: 'Ada',
  lastName: 'Prova Exemple',
  idDocument: '00000000T',
  birthDate: '1990-05-04',
  phone: '600 111 222',
  address: 'Carrer Fals 1, 08000 Enlloc',
  federate: true,
  federation: 'feec',
  code: 'B',
  whatsapp: false,
  consent: true,
};
const TODAY = '2026-12-17';

describe('checkMemberForm', () => {
  it('accepts a complete form', () => expect(checkMemberForm(filled, TODAY).ok).toBe(true));

  it('names every missing required field', () => {
    const r = checkMemberForm(emptyMemberForm, TODAY);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors).toEqual({
      firstName: 'memberForm.errors.firstName',
      lastName: 'memberForm.errors.lastName',
      idDocument: 'memberForm.errors.idDocument',
      birthDate: 'memberForm.errors.birthDate',
      phone: 'profile.errors.phone',
      address: 'memberForm.errors.address',
      federate: 'memberForm.errors.federate',
      whatsapp: 'memberForm.errors.whatsapp',
      consent: 'memberForm.errors.consent',
    });
  });

  it.each([
    ['a blank ID', { idDocument: '   ' }, 'idDocument'],
    ['a birth date in the future', { birthDate: '2027-01-01' }, 'birthDate'],
    ['an impossible date', { birthDate: '1990-02-31' }, 'birthDate'],
    ['a phone without digits', { phone: 'abc' }, 'phone'],
    ['a licence without its code', { code: '' as const }, 'code'],
    ['no consent', { consent: false }, 'consent'],
  ])('rejects %s', (_, patch, key) => {
    const r = checkMemberForm({ ...filled, ...patch }, TODAY);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors)).toEqual([key]);
  });

  it('needs no licence when not federating', () => {
    expect(checkMemberForm({ ...filled, federate: false, federation: '', code: '' }, TODAY).ok).toBe(true);
    expect(formChoice({ federate: false, federation: 'feec', code: 'B' })).toBeNull();
  });
});

it('guesses first and last name from the profile name', () => {
  expect(splitFullName(' Ada  Prova Exemple ')).toEqual({ firstName: 'Ada', lastName: 'Prova Exemple' });
  expect(splitFullName('')).toEqual({ firstName: '', lastName: '' });
});

it('prefills a first form from the profile and a stored one from the database', () => {
  expect(memberFormDefaults(null, { full_name: 'Ada Prova', phone: '600111222' })).toEqual({
    ...emptyMemberForm,
    firstName: 'Ada',
    lastName: 'Prova',
    phone: '600111222',
  });
  const stored = {
    details: { first_name: 'Ada', last_name: 'Prova Exemple', id_document: '00000000T', birth_date: '1990-05-04', address: 'Carrer Fals 1, 08000 Enlloc', whatsapp: false, consent_at: '2026-12-17T10:00:00Z', updated_at: '2026-12-17T10:00:00Z' },
    licence: { year: 2027, federation: 'feec', code: 'B' },
  };
  expect(memberFormDefaults(stored, { full_name: 'x', phone: '600 111 222' })).toEqual(filled);
});

it('tells what is missing, without blocking anyone', () => {
  expect(formStatus(null, '600111222')).toBe('missing');
  expect(formStatus({ details: {} as never, licence: null }, null)).toBe('missing');
  expect(formStatus({ details: {} as never, licence: null }, '600111222')).toBe('licence');
  expect(formStatus({ details: {} as never, licence: { year: 2027, federation: null, code: null } }, '600111222')).toBe('complete');
});

it('saves through the RPC for the given year, with the licence by code', async () => {
  (supabase.rpc as jest.Mock).mockResolvedValue({ error: null });
  await saveMemberForm('u1', filled, 2027);
  expect(supabase.rpc).toHaveBeenCalledWith('save_member_form', {
    p_user: 'u1',
    p_first_name: 'Ada',
    p_last_name: 'Prova Exemple',
    p_id_document: '00000000T',
    p_birth_date: '1990-05-04',
    p_phone: '600 111 222',
    p_address: 'Carrer Fals 1, 08000 Enlloc',
    p_year: 2027,
    p_federation: 'feec',
    p_code: 'B',
    p_whatsapp: false,
    p_consent: true,
  });
});

it('the Fitxa saves only the personal data: no year, so the licence is left alone', async () => {
  (supabase.rpc as jest.Mock).mockResolvedValue({ error: null });
  await saveMemberDetails('u1', filled);
  expect(supabase.rpc).toHaveBeenCalledWith('save_member_form', expect.objectContaining({ p_user: 'u1', p_year: null, p_federation: null, p_code: null, p_phone: '600 111 222' }));
});

it('the Quota tab saves the licence choice for the year (null = club only)', async () => {
  (supabase.rpc as jest.Mock).mockResolvedValue({ error: null });
  await saveMemberLicence('u1', 2027, { federation: 'fedme', code: 'C' });
  expect(supabase.rpc).toHaveBeenCalledWith('save_member_licence', { p_user: 'u1', p_year: 2027, p_federation: 'fedme', p_code: 'C' });
  await saveMemberLicence('u1', 2027, null);
  expect(supabase.rpc).toHaveBeenLastCalledWith('save_member_licence', { p_user: 'u1', p_year: 2027, p_federation: null, p_code: null });
});

it('a paid year\'s licence is locked: its own message', async () => {
  (supabase.rpc as jest.Mock).mockResolvedValue({ error: { code: 'P0001', message: 'licence locked' } });
  await expect(saveMemberLicence('u1', 2027, null)).rejects.toMatchObject({ key: 'memberForm.errors.licenceLocked' });
});
