import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { initI18n } from '@/i18n';
import { supabase } from '@/lib/supabase';
import { PushToggle } from '../PushToggle';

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

const toggle = () => screen.getByLabelText('Notificacions al mòbil');

it('shows the saved setting and turns push off', async () => {
  const onSaved = jest.fn();
  await render(<PushToggle userId="u1" enabled onSaved={onSaved} os="android" />);
  expect(toggle().props.value).toBe(true);
  await fireEvent(toggle(), 'valueChange', false);
  expect(supabase.from).toHaveBeenCalledWith('profiles');
  expect(update).toHaveBeenCalledWith({ push_enabled: false });
  expect(eq).toHaveBeenCalledWith('id', 'u1');
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(toggle().props.value).toBe(false);
});

it('goes back and says so when saving fails', async () => {
  eq.mockResolvedValue({ error: { message: 'x' } });
  await render(<PushToggle userId="u1" enabled={false} onSaved={jest.fn()} os="android" />);
  await fireEvent(toggle(), 'valueChange', true);
  await waitFor(() => expect(screen.getByText("Alguna cosa ha fallat. Torna-ho a provar.")).toBeTruthy());
  expect(toggle().props.value).toBe(false);
});

it('is not shown on the web (no web push)', async () => {
  await render(<PushToggle userId="u1" enabled onSaved={jest.fn()} os="web" />);
  expect(screen.queryByLabelText('Notificacions al mòbil')).toBeNull();
});
