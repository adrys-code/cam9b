import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { initI18n } from '@/i18n';
import { MaterialCalendar } from '@/material/MaterialCalendar';
import type { GearReservation } from '@/material/types';
import { colors } from '@/theme/tokens';

function res(over: Partial<GearReservation>): GearReservation {
  return {
    id: 'r',
    item_id: 'i1',
    user_id: 'u1',
    qty: 1,
    pickup_date: '2026-12-10',
    return_date: '2026-12-20',
    status: 'reserved',
    incident: null,
    picked_up_at: null,
    returned_at: null,
    created_at: '2026-12-01T00:00:00Z',
    item_name: 'Corda',
    member_name: 'Bernat',
    member_avatar_path: null,
    item_photo_path: null,
    ...over,
  };
}

const TODAY = '2026-12-14';
const anna = res({ id: 'anna', status: 'picked_up', qty: 2, item_name: 'Piolet', member_name: 'Anna Sòcia' });
const bernat = res({ id: 'bernat', pickup_date: '2026-12-22', return_date: '2026-12-24' });
// Picked up and due back on the 11th: still out, so it counts on every day until today.
const carla = res({
  id: 'carla',
  status: 'picked_up',
  item_name: 'Casc',
  member_name: 'Carla',
  pickup_date: '2026-12-05',
  return_date: '2026-12-11',
});
const all = [anna, bernat, carla];

const count = (day: string) => screen.getByTestId(`material-day-count-${day}`);
const countStyle = (day: string) => StyleSheet.flatten(count(day).props.style);

beforeAll(() => initI18n('ca'));

describe('MaterialCalendar', () => {
  it('shows the units out or reserved on each day of the current month', async () => {
    await render(<MaterialCalendar reservations={all} today={TODAY} />);
    expect(screen.getByRole('header', { name: 'Desembre del 2026' })).toBeTruthy();
    expect(screen.queryByTestId('material-day-count-2026-12-04')).toBeNull();
    expect(count('2026-12-05')).toHaveTextContent('1 u.');
    expect(count('2026-12-10')).toHaveTextContent('3 u.');
    expect(count('2026-12-14')).toHaveTextContent('3 u.');
    expect(count('2026-12-15')).toHaveTextContent('2 u.');
    expect(count('2026-12-23')).toHaveTextContent('1 u.');
    expect(screen.queryByTestId('material-day-count-2026-12-25')).toBeNull();
    expect(screen.getByRole('button', { name: 'dimarts, 15 de desembre del 2026: 2 u. fora o reservades' })).toBeTruthy();
  });

  it('paints the count in the error tone on days with overdue units', async () => {
    await render(<MaterialCalendar reservations={all} today={TODAY} />);
    expect(countStyle('2026-12-11').backgroundColor).toBeUndefined();
    expect(countStyle('2026-12-12').backgroundColor).toBe(colors.danger);
    expect(countStyle('2026-12-14').backgroundColor).toBe(colors.danger);
    expect(countStyle('2026-12-15').backgroundColor).toBeUndefined();
    expect(
      screen.getByRole('button', {
        name: 'dilluns, 14 de desembre del 2026: 3 u. fora o reservades, 1 amb retorn endarrerit',
      }),
    ).toBeTruthy();
  });

  it("selects today by default and lists that day's reservations, overdue first and marked", async () => {
    await render(<MaterialCalendar reservations={all} today={TODAY} />);
    expect(screen.getByTestId('material-day-2026-12-14')).toBeSelected();
    const list = screen.getByTestId('material-day-list');
    expect(within(list).getByText('Dilluns, 14 de desembre del 2026')).toBeTruthy();
    const lines = within(list).getAllByTestId(/^material-day-line-/);
    expect(lines.map((l) => l.props.testID)).toEqual(['material-day-line-carla', 'material-day-line-anna']);
    expect(within(lines[0]).getByText('Carla · Casc ×1 · recollit (fins al 11 de des.)')).toBeTruthy();
    expect(within(lines[0]).getByText('Retorn endarrerit')).toBeTruthy();
    expect(within(lines[1]).getByText('Anna Sòcia · Piolet ×2 · recollit (fins al 20 de des.)')).toBeTruthy();
    expect(within(lines[1]).queryByText('Retorn endarrerit')).toBeNull();
    expect(within(list).queryByText(/Bernat/)).toBeNull();
  });

  it('pressing a day lists the reservations covering it', async () => {
    await render(<MaterialCalendar reservations={all} today={TODAY} />);
    await fireEvent.press(screen.getByTestId('material-day-2026-12-23'));
    expect(screen.getByTestId('material-day-2026-12-23')).toBeSelected();
    const list = screen.getByTestId('material-day-list');
    expect(within(list).getByText('Bernat · Corda ×1 · reservat (22–24 de des.)')).toBeTruthy();
    expect(within(list).queryByText(/Anna/)).toBeNull();
    expect(within(list).queryByText(/Carla/)).toBeNull();

    await fireEvent.press(screen.getByTestId('material-day-2026-12-27'));
    expect(within(screen.getByTestId('material-day-list')).getByText('Cap material fora ni reservat aquest dia.')).toBeTruthy();
  });

  it('moves between months, keeping the selected day list', async () => {
    const january = res({ id: 'jan', pickup_date: '2027-01-08', return_date: '2027-01-09', qty: 4 });
    await render(<MaterialCalendar reservations={[...all, january]} today={TODAY} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Mes següent' }));
    expect(screen.getByRole('header', { name: 'Gener del 2027' })).toBeTruthy();
    expect(screen.queryByTestId('material-day-2026-12-14')).toBeNull();
    expect(count('2027-01-08')).toHaveTextContent('4 u.');
    expect(within(screen.getByTestId('material-day-list')).getByText('Dilluns, 14 de desembre del 2026')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Mes anterior' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Mes anterior' }));
    expect(screen.getByRole('header', { name: 'Novembre del 2026' })).toBeTruthy();
    expect(screen.queryByTestId(/^material-day-count-/)).toBeNull();
  });

  it("shows each member's photo next to their line, or their initials without one", async () => {
    const withPhoto = { ...anna, member_avatar_path: 'u9/avatar.jpg' };
    await render(<MaterialCalendar reservations={[withPhoto, carla]} today={TODAY} />);
    const photo = screen.getByTestId('avatar-day-anna', { includeHiddenElements: true });
    expect(photo.props.source).toEqual({ uri: expect.stringMatching(/\/storage\/v1\/object\/public\/avatars\/u9\/avatar\.jpg$/) });
    const carlaLine = screen.getByTestId('material-day-line-carla');
    expect(within(carlaLine).queryByTestId('avatar-day-carla', { includeHiddenElements: true })).toBeNull();
    expect(within(carlaLine).getByText('C', { includeHiddenElements: true })).toBeTruthy();
  });

  describe('returned reservations', () => {
    const dani = res({
      id: 'dani',
      status: 'returned',
      qty: 2,
      item_name: 'Tenda',
      member_name: 'Dani',
      pickup_date: '2026-12-01',
      return_date: '2026-12-03',
      returned_at: '2026-12-03T17:00:00Z',
    });

    it('shows past units on their days in a muted style, apart from the open count', async () => {
      await render(<MaterialCalendar reservations={all} past={[dani]} today={TODAY} />);
      expect(screen.queryByTestId('material-day-count-2026-12-02')).toBeNull();
      const past = screen.getByTestId('material-day-past-2026-12-02');
      expect(past).toHaveTextContent('2 u.');
      expect(StyleSheet.flatten(past.props.style).color).toBe(colors.muted);
      expect(screen.queryByTestId('material-day-past-2026-12-04')).toBeNull();
      expect(screen.getByRole('button', { name: 'dimecres, 2 de desembre del 2026: 2 u. ja retornades' })).toBeTruthy();
      // The open logic is untouched: same counts as without history.
      expect(count('2026-12-14')).toHaveTextContent('3 u.');
    });

    it('lists them under the open ones on the selected day, marked as returned', async () => {
      await render(<MaterialCalendar reservations={all} past={[dani]} today={TODAY} />);
      await fireEvent.press(screen.getByTestId('material-day-2026-12-02'));
      const list = screen.getByTestId('material-day-list');
      const line = within(list).getByTestId('material-day-past-line-dani');
      expect(within(line).getByText('Dani · Tenda ×2 · retornat el 3 de des.')).toBeTruthy();
      expect(within(line).getByText('Retornat')).toBeTruthy();
      expect(within(list).queryByText('Cap material fora ni reservat aquest dia.')).toBeNull();
    });

    it('tells the page which month is on screen', async () => {
      const onMonthChange = jest.fn();
      await render(<MaterialCalendar reservations={all} past={[]} today={TODAY} onMonthChange={onMonthChange} />);
      await fireEvent.press(screen.getByRole('button', { name: 'Mes anterior' }));
      expect(onMonthChange).toHaveBeenLastCalledWith({ year: 2026, month0: 10 });
    });
  });
});
