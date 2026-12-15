import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { router } from 'expo-router';

import { ParticipationPanel } from '@/events/ParticipationPanel';
import type { EventType } from '@/events/types';
import { initI18n } from '@/i18n';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const share = { title: 'Pica', text: 'Pica', url: 'x' };

beforeAll(() => initI18n('ca'));

it('offers the .ics for Apple / Outlook in the Android app too', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const onDownloadIcs = jest.fn();
  const noop = jest.fn();
  await render(
    <ParticipationPanel
      eventId="e1"
      eventType="official_outing"
      actions={[]}
      status={null}
      whatsappUrl={null}
      hasReport={false}
      busy={false}
      onJoin={noop}
      onLeave={noop}
      onRsvp={noop}
      share={share}
      calendar={{ googleUrl: 'https://calendar.google.com/x', onDownloadIcs }}
    />,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Apple / Outlook (.ics)' }));
  expect(onDownloadIcs).toHaveBeenCalled();
});

describe('crònica links', () => {
  const panel = (eventType: EventType) => (
    <ParticipationPanel
      eventId="e1"
      eventType={eventType}
      actions={['writeReport']}
      status={null}
      whatsappUrl={null}
      hasReport
      busy={false}
      onJoin={jest.fn()}
      onLeave={jest.fn()}
      onRsvp={jest.fn()}
      share={share}
    />
  );

  it('opens and edits an event crònica under /esdeveniments', async () => {
    await render(panel('event'));
    await fireEvent.press(screen.getByRole('button', { name: 'Llegeix la crònica' }));
    expect(router.push).toHaveBeenLastCalledWith('/esdeveniments/e1');
    await fireEvent.press(screen.getByRole('button', { name: 'Edita la crònica' }));
    expect(router.push).toHaveBeenLastCalledWith('/esdeveniments/e1/edit');
  });

  it('opens and edits an outing crònica under /sortides', async () => {
    await render(panel('private_outing'));
    await fireEvent.press(screen.getByRole('button', { name: 'Llegeix la crònica' }));
    expect(router.push).toHaveBeenLastCalledWith('/sortides/e1');
    await fireEvent.press(screen.getByRole('button', { name: 'Edita la crònica' }));
    expect(router.push).toHaveBeenLastCalledWith('/sortides/e1/edit');
  });
});
