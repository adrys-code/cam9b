import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { initI18n } from '@/i18n';
import { supabase } from '@/lib/supabase';
import type { BrowserEnv } from '@/push/webPush';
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

describe('web (installed web app)', () => {
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';
  const VAPID = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8';

  function webEnv(over: Partial<BrowserEnv> & { subscribed?: boolean } = {}): BrowserEnv {
    let sub = over.subscribed ? { toJSON: () => ({ endpoint: 'https://push.example/x' }) } : null;
    const reg = {
      pushManager: {
        getSubscription: async () => sub,
        subscribe: async () => (sub = { toJSON: () => ({ endpoint: 'https://push.example/x' }) }),
      },
    };
    let permission: NotificationPermission = over.subscribed ? 'granted' : 'default';
    return {
      userAgent: IPHONE,
      maxTouchPoints: 5,
      standalone: true,
      pushSupported: true,
      vapidKey: VAPID,
      permission: () => permission,
      requestPermission: async () => (permission = 'granted'),
      getRegistration: async () => reg,
      register: async () => reg,
      ready: async () => undefined,
      save: async () => true,
      ...over,
    };
  }

  it('asks iPhone users in a Safari tab to add the app to the home screen', async () => {
    await render(<PushToggle userId="u1" enabled onSaved={jest.fn()} os="web" webEnv={webEnv({ standalone: false, pushSupported: false })} />);
    expect(await screen.findByText(/Afegeix a la pantalla d'inici/)).toBeTruthy();
  });

  it('turns notifications on for this device with a tap, then shows the setting', async () => {
    await render(<PushToggle userId="u1" enabled onSaved={jest.fn()} os="web" webEnv={webEnv()} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Activa les notificacions' }));
    expect(await screen.findByLabelText('Notificacions')).toBeTruthy();
  });

  it('shows the setting straight away when this device is already subscribed', async () => {
    await render(<PushToggle userId="u1" enabled onSaved={jest.fn()} os="web" webEnv={webEnv({ subscribed: true })} />);
    expect((await screen.findByLabelText('Notificacions')).props.value).toBe(true);
  });

  it('explains how to unblock them when the browser blocks them', async () => {
    await render(<PushToggle userId="u1" enabled onSaved={jest.fn()} os="web" webEnv={webEnv({ permission: () => 'denied' })} />);
    expect(await screen.findByText(/Has bloquejat les notificacions/)).toBeTruthy();
  });

  it('says so when turning them on fails', async () => {
    await render(<PushToggle userId="u1" enabled onSaved={jest.fn()} os="web" webEnv={webEnv({ save: async () => false })} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Activa les notificacions' }));
    expect(await screen.findByText('Alguna cosa ha fallat. Torna-ho a provar.')).toBeTruthy();
  });

  it('says so where the browser has no push (the Avisos tab is never empty)', async () => {
    await render(<PushToggle userId="u1" enabled onSaved={jest.fn()} os="web" webEnv={webEnv({ userAgent: 'Firefox', maxTouchPoints: 0, pushSupported: false })} />);
    await waitFor(() => expect(screen.getByText('Aquest navegador no pot rebre notificacions. Els correus del club t\'arriben igualment.')).toBeTruthy());
    expect(screen.queryByRole('switch')).toBeNull();
  });
});

it('is not shown on iOS (the native iOS app does not exist)', async () => {
  await render(<PushToggle userId="u1" enabled onSaved={jest.fn()} os="ios" />);
  expect(screen.toJSON()).toBeNull();
});
