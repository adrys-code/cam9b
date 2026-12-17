import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { initI18n } from '@/i18n';

import { getCatalogue } from '../fees';
import { LicenceSection } from '../LicenceSection';
import { getMemberForm, saveMemberLicence } from '../memberForm';
import { MembershipError } from '../api';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('../fees', () => ({ ...jest.requireActual('../fees'), getCatalogue: jest.fn() }));
jest.mock('../memberForm', () => ({ ...jest.requireActual('../memberForm'), getMemberForm: jest.fn(), saveMemberLicence: jest.fn() }));

const catalogue = {
  year: 2027,
  clubFeeCents: 3000,
  licences: { feec: { A: 6605, B: 8090, C: 13520, D: 20320, E: 118815 }, fedme: { A: 8155, B: 9640, C: 15070, D: 21870, E: 120365 } },
};

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  jest.clearAllMocks();
  (getCatalogue as jest.Mock).mockResolvedValue(catalogue);
  (saveMemberLicence as jest.Mock).mockResolvedValue(undefined);
});

it('unpaid: the member picks federation and type, each full choice is saved and the fee reloads', async () => {
  (getMemberForm as jest.Mock).mockResolvedValue({ details: null, licence: null });
  const onChanged = jest.fn();
  await render(<LicenceSection userId="u1" year={2027} paid={false} onChanged={onChanged} />);
  await waitFor(() => expect(screen.getByText('Llicència 2027')).toBeTruthy());
  expect(getMemberForm).toHaveBeenCalledWith('u1', 2027);

  await fireEvent.press(screen.getByRole('radio', { name: 'Sí' }));
  // Not complete yet: nothing saved.
  expect(saveMemberLicence).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('radio', { name: /FEEC/ }));
  await fireEvent.press(screen.getByRole('radio', { name: 'B · 110,90 €' }));
  await waitFor(() => expect(saveMemberLicence).toHaveBeenCalledWith('u1', 2027, { federation: 'feec', code: 'B' }));
  await waitFor(() => expect(onChanged).toHaveBeenCalled());

  await fireEvent.press(screen.getByRole('radio', { name: 'No' }));
  await waitFor(() => expect(saveMemberLicence).toHaveBeenLastCalledWith('u1', 2027, null));
});

it('unpaid: starts from the stored choice', async () => {
  (getMemberForm as jest.Mock).mockResolvedValue({ details: null, licence: { year: 2027, federation: 'fedme', code: 'C' } });
  await render(<LicenceSection userId="u1" year={2027} paid={false} />);
  await waitFor(() => expect(screen.getByRole('radio', { name: 'C · 180,70 €' })).toBeTruthy());
  expect(screen.getByRole('radio', { name: 'C · 180,70 €' }).props.accessibilityState).toMatchObject({ checked: true });
});

it('a refused save shows why', async () => {
  (getMemberForm as jest.Mock).mockResolvedValue({ details: null, licence: null });
  (saveMemberLicence as jest.Mock).mockRejectedValue(new MembershipError('memberForm.errors.licenceLocked'));
  await render(<LicenceSection userId="u1" year={2027} paid={false} />);
  await fireEvent.press(await screen.findByRole('radio', { name: 'No' }));
  await waitFor(() => expect(screen.getByText(/parla amb la junta/)).toBeTruthy());
});

it('paid: the choice is read-only, with a note to talk to the junta', async () => {
  (getMemberForm as jest.Mock).mockResolvedValue({ details: null, licence: { year: 2027, federation: 'feec', code: 'A' } });
  await render(<LicenceSection userId="u1" year={2027} paid />);
  await waitFor(() => expect(screen.getByText('FEEC · A · 96,05 €')).toBeTruthy());
  expect(screen.queryByRole('radio')).toBeNull();
  expect(screen.getByText(/parla amb la junta/)).toBeTruthy();
});
