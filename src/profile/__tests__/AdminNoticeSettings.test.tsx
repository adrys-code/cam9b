import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { initI18n } from '@/i18n';
import { supabase } from '@/lib/supabase';
import { AdminNoticeSettings } from '../AdminNoticeSettings';

const update = jest.fn();
const eq = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { from: jest.fn() } }));

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  jest.clearAllMocks();
  eq.mockResolvedValue({ error: null });
  update.mockReturnValue({ eq });
  (supabase.from as jest.Mock).mockReturnValue({ update });
});

const push = () => screen.getByLabelText("Notificacions d'administració");
const email = () => screen.getByLabelText("Correus d'administració");

it('shows both admin settings as saved', async () => {
  await render(<AdminNoticeSettings userId="u1" push email={false} onSaved={jest.fn()} />);
  expect(screen.getByText("Avisos d'administració")).toBeTruthy();
  expect(push().props.value).toBe(true);
  expect(email().props.value).toBe(false);
});

it('turns the admin emails off for this admin only', async () => {
  const onSaved = jest.fn();
  await render(<AdminNoticeSettings userId="u1" push email onSaved={onSaved} />);
  await fireEvent(email(), 'valueChange', false);
  expect(supabase.from).toHaveBeenCalledWith('profiles');
  expect(update).toHaveBeenCalledWith({ admin_email_enabled: false });
  expect(eq).toHaveBeenCalledWith('id', 'u1');
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(push().props.value).toBe(true);
});

it('turns the admin push notices off', async () => {
  await render(<AdminNoticeSettings userId="u1" push email onSaved={jest.fn()} />);
  await fireEvent(push(), 'valueChange', false);
  expect(update).toHaveBeenCalledWith({ admin_push_enabled: false });
});

it('goes back and says so when saving fails', async () => {
  eq.mockResolvedValue({ error: { message: 'x' } });
  await render(<AdminNoticeSettings userId="u1" push email onSaved={jest.fn()} />);
  await fireEvent(email(), 'valueChange', false);
  await waitFor(() => expect(screen.getByText('Alguna cosa ha fallat. Torna-ho a provar.')).toBeTruthy());
  expect(email().props.value).toBe(true);
});
