import { render, screen } from '@testing-library/react-native';

import PrivacyScreen from '@/app/(public)/privacitat';
import { initI18n } from '@/i18n';

jest.mock('expo-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => {
    const { Text } = require('react-native');
    return <Text>{children}</Text>;
  },
}));

it('shows the privacy policy in Catalan', async () => {
  initI18n('ca');
  await render(<PrivacyScreen />);
  expect(screen.getByText('Política de privacitat')).toBeTruthy();
  expect(screen.getByText(/Google/)).toBeTruthy();
});

it('shows the privacy policy in Spanish', async () => {
  initI18n('es');
  await render(<PrivacyScreen />);
  expect(screen.getByText('Política de privacidad')).toBeTruthy();
});
