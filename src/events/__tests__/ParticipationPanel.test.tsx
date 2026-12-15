import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { ParticipationPanel } from '@/events/ParticipationPanel';
import { initI18n } from '@/i18n';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

beforeAll(() => initI18n('ca'));

it('offers the .ics for Apple / Outlook in the Android app too', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const onDownloadIcs = jest.fn();
  const noop = jest.fn();
  await render(
    <ParticipationPanel
      eventId="e1"
      actions={[]}
      status={null}
      whatsappUrl={null}
      hasReport={false}
      busy={false}
      onJoin={noop}
      onLeave={noop}
      onRsvp={noop}
      onShare={noop}
      calendar={{ googleUrl: 'https://calendar.google.com/x', onDownloadIcs }}
    />,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Apple / Outlook (.ics)' }));
  expect(onDownloadIcs).toHaveBeenCalled();
});
