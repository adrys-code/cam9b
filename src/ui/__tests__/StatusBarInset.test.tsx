import { render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { colors } from '@/theme/tokens';
import { StatusBarInset } from '@/ui/StatusBarInset';

jest.mock('react-native-safe-area-context', () => ({ SafeAreaInsetsContext: require('react').createContext({ top: 42, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-status-bar', () => ({ StatusBar: (p: { style: string }) => { const { Text } = require('react-native'); return <Text testID="status-bar">{p.style}</Text>; } }));

const setOS = (os: 'web' | 'android' | 'ios') => Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
afterEach(() => setOS('ios'));

it('reserves the phone status bar in the app, so the page starts below the clock and icons', async () => {
  setOS('android');
  await render(<StatusBarInset />);
  const band = screen.getByTestId('status-bar-inset');
  expect(band.props.style).toEqual(expect.objectContaining({ height: 42, backgroundColor: colors.ink }));
  // Light icons on the ink band.
  expect(screen.getByTestId('status-bar').props.children).toBe('light');
});

it('draws nothing on the web, where the browser owns the top of the screen', async () => {
  setOS('web');
  await render(<StatusBarInset />);
  expect(screen.queryByTestId('status-bar-inset')).toBeNull();
});
