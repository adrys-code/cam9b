import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { initI18n } from '@/i18n';

import { emptyMemberForm } from '../memberForm';
import { MemberFormEditor } from '../MemberFormEditor';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/useNow', () => ({ useNow: () => Date.UTC(2026, 11, 17, 10) }));

beforeAll(() => initI18n('ca'));

it('explains every missing field in Catalan and sends nothing', async () => {
  const onSubmit = jest.fn();
  await render(<MemberFormEditor initial={emptyMemberForm} email="ada@test.cat" submitLabel="Envia" onSubmit={onSubmit} />);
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
    <MemberFormEditor
      initial={{ ...emptyMemberForm, firstName: 'Ada', lastName: 'Prova', idDocument: 'X1', birthDate: '1990-05-04', phone: '600111222', address: 'Carrer Fals 1' }}
      submitLabel="Envia"
      onSubmit={onSubmit}
    />,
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
