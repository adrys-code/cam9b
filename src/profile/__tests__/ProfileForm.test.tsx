import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { initI18n } from '@/i18n';
import * as i18nModule from '@/i18n';
import { ProfileForm } from '../ProfileForm';
import { supabase } from '@/lib/supabase';

const update = jest.fn();
const eq = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { from: jest.fn() } }));
jest.mock('@/lib/useNow', () => ({ useNow: () => Date.UTC(2026, 11, 14, 10) }));
jest.mock('../avatar', () => ({ uploadAvatar: jest.fn(), avatarUrl: () => null, pickImage: jest.fn() }));

const profile = {
  id: 'u1',
  full_name: 'Ada',
  phone: null,
  avatar_path: null,
  language: 'ca',
  is_federated: false,
  push_enabled: true,
  admin_push_enabled: true,
  admin_email_enabled: true,
  licence_number: null,
  licence_expires_on: null,
  role: 'user',
  created_at: '2026-12-14T00:00:00Z',
} as const;

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  jest.clearAllMocks();
  eq.mockResolvedValue({ error: null });
  update.mockReturnValue({ eq });
  (supabase.from as jest.Mock).mockReturnValue({ update });
});

it('switches the app language and saves it to the profile', async () => {
  const setLanguage = jest.spyOn(i18nModule, 'setLanguage').mockResolvedValue();
  const onSaved = jest.fn();
  await render(<ProfileForm profile={profile} onSaved={onSaved} />);
  await fireEvent.press(screen.getByRole('radio', { name: 'Castellano' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
  await waitFor(() => expect(update).toHaveBeenCalledWith(expect.objectContaining({ language: 'es', full_name: 'Ada' })));
  expect(eq).toHaveBeenCalledWith('id', 'u1');
  expect(setLanguage).toHaveBeenCalledWith('es');
  expect(onSaved).toHaveBeenCalled();
});

it('saves empty optional fields as null', async () => {
  jest.spyOn(i18nModule, 'setLanguage').mockResolvedValue();
  await render(<ProfileForm profile={profile} onSaved={jest.fn()} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
  await waitFor(() =>
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ phone: null, licence_number: null, licence_expires_on: null, is_federated: false }),
    ),
  );
});

it('picks the licence expiry date from the calendar', async () => {
  jest.spyOn(i18nModule, 'setLanguage').mockResolvedValue();
  await render(<ProfileForm profile={{ ...profile, is_federated: true, licence_expires_on: '2026-12-31' }} onSaved={jest.fn()} />);
  expect(screen.getByText('dj., 31 de des. 2026')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Caducitat de la llicència'));
  await fireEvent.press(screen.getByRole('button', { name: 'Mes següent' }));
  await fireEvent.press(screen.getByLabelText('diumenge, 31 de gener del 2027'));
  await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
  await waitFor(() => expect(update).toHaveBeenCalledWith(expect.objectContaining({ licence_expires_on: '2027-01-31' })));
});

it('shows the role, read-only, right below the language', async () => {
  await render(<ProfileForm profile={{ ...profile, role: 'admin' }} onSaved={jest.fn()} role="admin" />);
  const role = screen.getByTestId('profile-role');
  expect(role).toHaveTextContent('RolAdministrador/a');
  const tree = JSON.stringify(screen.toJSON());
  expect(tree.indexOf('Castellano')).toBeLessThan(tree.indexOf('Administrador/a'));
  expect(tree.indexOf('Administrador/a')).toBeLessThan(tree.indexOf('Estic federat'));
});

it('part=contact: just name and phone, and saves only those (no language change)', async () => {
  const setLanguage = jest.spyOn(i18nModule, 'setLanguage').mockResolvedValue();
  const onSaved = jest.fn();
  await render(<ProfileForm profile={profile} onSaved={onSaved} part="contact" />);
  expect(screen.queryByRole('radiogroup')).toBeNull();
  expect(screen.queryByText('Estic federat/da')).toBeNull();
  await fireEvent.changeText(screen.getByDisplayValue('Ada'), 'Ada Lovelace');
  await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(update).toHaveBeenCalledWith({ full_name: 'Ada Lovelace', phone: null });
  expect(setLanguage).not.toHaveBeenCalled();
  setLanguage.mockRestore();
});

it('part=contact saves even when the stored licence data would not pass the full form', async () => {
  const onSaved = jest.fn();
  await render(<ProfileForm profile={{ ...profile, is_federated: true, licence_expires_on: null }} onSaved={onSaved} part="contact" />);
  await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(update).toHaveBeenCalledWith({ full_name: 'Ada', phone: null });
});

it('part=licence: just the federation fields, and saves only those (no name, no language)', async () => {
  const setLanguage = jest.spyOn(i18nModule, 'setLanguage').mockResolvedValue();
  const onSaved = jest.fn();
  await render(<ProfileForm profile={profile} onSaved={onSaved} part="licence" />);
  expect(screen.queryByDisplayValue('Ada')).toBeNull();
  expect(screen.queryByRole('radiogroup')).toBeNull();
  await fireEvent(screen.getByLabelText('Estic federat/da'), 'valueChange', true);
  await fireEvent.changeText(screen.getByLabelText('Número de llicència'), 'FEEC-123');
  await fireEvent.press(screen.getByLabelText('Caducitat de la llicència'));
  await fireEvent.press(screen.getByLabelText('dijous, 31 de desembre del 2026'));
  await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(update).toHaveBeenCalledWith({ is_federated: true, licence_number: 'FEEC-123', licence_expires_on: '2026-12-31' });
  expect(setLanguage).not.toHaveBeenCalled();
  setLanguage.mockRestore();
});

it('part=licence: a federated profile still needs the expiry date', async () => {
  const onSaved = jest.fn();
  await render(<ProfileForm profile={{ ...profile, is_federated: true }} onSaved={onSaved} part="licence" />);
  await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
  expect(await screen.findByText('Tria una data vàlida.')).toBeTruthy();
  expect(update).not.toHaveBeenCalled();
});
