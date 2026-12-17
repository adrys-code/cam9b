import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { initI18n } from '@/i18n';

import type { Catalogue } from '../licences';
import { emptyMemberForm } from '../memberForm';
import { MemberFormEditor } from '../MemberFormEditor';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/useNow', () => ({ useNow: () => Date.UTC(2026, 11, 17, 10) }));

beforeAll(() => initI18n('ca'));

/** 2027 as Tresoreria has it (getCatalogue). */
const CAT_2027: Catalogue = {
  year: 2027,
  clubFeeCents: 3000,
  licences: {
    feec: { A: 6605, B: 8090, C: 13520, D: 20320, E: 118815 },
    fedme: { A: 8155, B: 9640, C: 15070, D: 21870, E: 120365 },
  },
};
const filled = { ...emptyMemberForm, firstName: 'Ada', lastName: 'Prova', idDocument: 'X1', birthDate: '1990-05-04', phone: '600111222', address: 'Carrer Fals 1' };

it('explains every missing field in Catalan and sends nothing', async () => {
  const onSubmit = jest.fn();
  await render(<MemberFormEditor initial={emptyMemberForm} email="ada@test.cat" submitLabel="Envia" onSubmit={onSubmit} year={2027} catalogue={CAT_2027} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Envia' }));
  expect(await screen.findByText('Escriu el DNI, NIE o passaport.')).toBeTruthy();
  expect(screen.getByText('Respon si et vols federar.')).toBeTruthy();
  expect(screen.getByText('Cal acceptar el tractament de les dades per fer-te soci.')).toBeTruthy();
  expect(screen.getByText('ada@test.cat')).toBeTruthy();
  expect(onSubmit).not.toHaveBeenCalled();
});

it('shows the licence prices and what to pay, then sends the form', async () => {
  const onSubmit = jest.fn().mockResolvedValue(undefined);
  await render(
    <MemberFormEditor initial={filled} submitLabel="Envia" onSubmit={onSubmit} year={2027} catalogue={CAT_2027} />,
  );
  const [federateYes] = screen.getAllByRole('radio', { name: 'Sí' });
  await fireEvent.press(federateYes);
  await fireEvent.press(screen.getByRole('radio', { name: 'FEDME · Habilitada' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'C · 180,70 €' }));
  expect(screen.getByText('180,70 €')).toBeTruthy();
  // No bank account was given: never shown made up.
  expect(screen.getByText(/te'l farem arribar per correu/)).toBeTruthy();
  const yes = screen.getAllByRole('radio', { name: 'Sí' });
  await fireEvent.press(yes[1]); // WhatsApp
  await fireEvent.press(yes[2]); // consent
  await fireEvent.press(screen.getByRole('button', { name: 'Envia' }));
  await waitFor(() => expect(onSubmit).toHaveBeenCalled());
  expect(onSubmit.mock.calls[0][0]).toMatchObject({ federate: true, federation: 'fedme', code: 'C', whatsapp: true, consent: true });
});

it('without the year\'s prices (not set in Tresoreria) the licence is still chosen, with no amounts', async () => {
  const onSubmit = jest.fn().mockResolvedValue(undefined);
  await render(<MemberFormEditor initial={filled} submitLabel="Envia" onSubmit={onSubmit} year={2028} catalogue={null} />);
  const [federateYes] = screen.getAllByRole('radio', { name: 'Sí' });
  await fireEvent.press(federateYes);
  await fireEvent.press(screen.getByRole('radio', { name: 'FEEC · No habilitada' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'B' }));
  expect(screen.getByText('A pagar · 2028')).toBeTruthy();
  expect(screen.getByText('Els imports del 2028 encara no estan fixats.')).toBeTruthy();
  expect(screen.queryByText(/€/)).toBeNull();
});
