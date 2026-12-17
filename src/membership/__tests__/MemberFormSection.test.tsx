import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { initI18n } from '@/i18n';

import { getOpenFeeYear } from '../fees';
import { getMemberForm, saveMemberForm } from '../memberForm';
import { MemberFormSection } from '../MemberFormSection';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/useNow', () => ({ useNow: () => Date.UTC(2026, 11, 17, 10) }));
jest.mock('../fees', () => ({ ...jest.requireActual('../fees'), getOpenFeeYear: jest.fn() }));
jest.mock('../memberForm', () => ({ ...jest.requireActual('../memberForm'), getMemberForm: jest.fn(), saveMemberForm: jest.fn() }));

const details = {
  first_name: 'Ada',
  last_name: 'Prova',
  id_document: 'X1',
  birth_date: '1990-05-04',
  address: 'Carrer Fals 1',
  whatsapp: false,
  consent_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
};
const profile = { full_name: 'Ada Prova', phone: '600111222' };

beforeAll(() => initI18n('ca'));
beforeEach(() => jest.clearAllMocks());

it('the form follows the year open in Tresoreria: «Fitxa de soci 2028», licence asked and saved for 2028', async () => {
  (getOpenFeeYear as jest.Mock).mockResolvedValue(2028);
  (getMemberForm as jest.Mock).mockResolvedValue({ details, licence: null });
  (saveMemberForm as jest.Mock).mockResolvedValue(undefined);
  await render(<MemberFormSection userId="u1" profile={profile} />);
  await waitFor(() => expect(screen.getByText('Fitxa de soci 2028')).toBeTruthy());
  expect(getMemberForm).toHaveBeenCalledWith('u1', 2028);
  expect(screen.getByText(/et vols federar el 2028/)).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: 'Edita la fitxa' }));
  const [federateNo] = screen.getAllByRole('radio', { name: 'No' });
  await fireEvent.press(federateNo);
  // 2028 has no prices of its own yet: the newest earlier ones (2027), shown as 2028.
  expect(screen.getByText(/A pagar · 2028/i)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Desa la fitxa' }));
  await waitFor(() => expect(saveMemberForm).toHaveBeenCalled());
  expect((saveMemberForm as jest.Mock).mock.calls[0][2]).toBe(2028);
});

it('no year open yet: the newest catalogue year (2027)', async () => {
  (getOpenFeeYear as jest.Mock).mockResolvedValue(null);
  (getMemberForm as jest.Mock).mockResolvedValue({ details, licence: { year: 2027, federation: null, code: null } });
  await render(<MemberFormSection userId="u1" profile={profile} />);
  await waitFor(() => expect(screen.getByText('Fitxa de soci 2027')).toBeTruthy());
  expect(getMemberForm).toHaveBeenCalledWith('u1', 2027);
});
