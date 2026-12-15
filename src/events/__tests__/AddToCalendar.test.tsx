import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { AddToCalendar } from '@/events/AddToCalendar';
import { initI18n } from '@/i18n';

beforeAll(() => initI18n('ca'));

const googleUrl = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=X';

it('offers Google Calendar as a link to the pre-filled template', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await render(<AddToCalendar googleUrl={googleUrl} onDownloadIcs={jest.fn()} />);
  expect(screen.getByText('Afegir al calendari')).toBeTruthy();
  const google = screen.getByRole('link', { name: 'Google Calendar' });
  expect((google.props as { href?: string }).href).toBe(googleUrl);
  await fireEvent.press(google);
  expect(open).toHaveBeenCalledWith(googleUrl);
  open.mockRestore();
});

it('keeps the .ics download for Apple and Outlook', async () => {
  const onDownloadIcs = jest.fn();
  await render(<AddToCalendar googleUrl={googleUrl} onDownloadIcs={onDownloadIcs} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Apple / Outlook (.ics)' }));
  expect(onDownloadIcs).toHaveBeenCalled();
});

it('shows only Google where there is no download', async () => {
  await render(<AddToCalendar googleUrl={googleUrl} />);
  expect(screen.getByRole('link', { name: 'Google Calendar' })).toBeTruthy();
  expect(screen.queryByText('Apple / Outlook (.ics)')).toBeNull();
});
