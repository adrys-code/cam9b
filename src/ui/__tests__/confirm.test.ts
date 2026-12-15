import { Alert, Platform } from 'react-native';

import { confirm } from '../confirm';

type AlertButton = { text?: string; onPress?: () => void };
type AlertOptions = { cancelable?: boolean; onDismiss?: () => void };

beforeEach(() => jest.replaceProperty(Platform, 'OS', 'android'));
afterEach(() => jest.restoreAllMocks());

it('asks with a native alert on the phone', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => (buttons as AlertButton[])[1].onPress?.());
  await expect(confirm('Esborrar?')).resolves.toBe(true);
  expect(alert).toHaveBeenCalledWith('', 'Esborrar?', expect.any(Array), expect.anything());
});

it('treats closing the alert without choosing (Android back / tap outside) as no', async () => {
  jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, _b, options) => (options as AlertOptions).onDismiss?.());
  await expect(confirm('Esborrar?')).resolves.toBe(false);
});
