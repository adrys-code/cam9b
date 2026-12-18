import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { initI18n } from '@/i18n';

import { DateField } from '../DateField';
import { TimeField } from '../TimeField';

// "Today" is 2026-12-14 (a Monday) for every test.
jest.mock('@/lib/useNow', () => ({ useNow: () => Date.UTC(2026, 11, 14, 10) }));

type Extra = { min?: string; max?: string; clearable?: boolean };

function DateHarness({ initial = '', spy, ...extra }: { initial?: string; spy: jest.Mock } & Extra) {
  const [value, setValue] = useState(initial);
  return (
    <DateField
      label="Data"
      value={value}
      onChange={(v) => {
        setValue(v);
        spy(v);
      }}
      {...extra}
    />
  );
}

function TimeHarness({ initial = '', spy }: { initial?: string; spy: jest.Mock }) {
  const [value, setValue] = useState(initial);
  return (
    <TimeField
      label="Hora"
      value={value}
      onChange={(v) => {
        setValue(v);
        spy(v);
      }}
    />
  );
}

const day = (label: string) => screen.getByLabelText(label);

beforeEach(() => initI18n('ca'));

describe('DateField', () => {
  it('shows the placeholder when empty and the formatted day when set', async () => {
    const { rerender } = await render(<DateField label="Data" value="" onChange={jest.fn()} />);
    expect(screen.getByText('Tria una data')).toBeTruthy();
    await rerender(<DateField label="Data" value="2026-12-20" onChange={jest.fn()} />);
    expect(screen.getByText('dg., 20 de des. 2026')).toBeTruthy();
  });

  it('formats the day in Spanish', async () => {
    initI18n('es');
    await render(<DateField label="Fecha" value="2026-12-20" onChange={jest.fn()} />);
    expect(screen.getByText('dom, 20 dic 2026')).toBeTruthy();
  });

  it("opens the calendar on today's month, highlights today and picks a day", async () => {
    const spy = jest.fn();
    await render(<DateHarness spy={spy} />);
    expect(screen.queryByText('Desembre del 2026')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Data'));
    expect(screen.getByText('Desembre del 2026')).toBeTruthy();
    expect(screen.getByText('Dl')).toBeTruthy();
    expect(screen.getByText('Dg')).toBeTruthy();
    await fireEvent.press(day('diumenge, 20 de desembre del 2026'));
    expect(spy).toHaveBeenCalledWith('2026-12-20');
    expect(screen.queryByText('Desembre del 2026')).toBeNull();
    expect(screen.getByText('dg., 20 de des. 2026')).toBeTruthy();
  });

  it('opens on the month of the selected day and marks it selected', async () => {
    await render(<DateHarness initial="2027-03-14" spy={jest.fn()} />);
    await fireEvent.press(screen.getByLabelText('Data'));
    expect(screen.getByText('Març del 2027')).toBeTruthy();
    expect(day('diumenge, 14 de març del 2027').props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
  });

  it('always draws six week rows, so the calendar keeps its height from month to month', async () => {
    // Febrer 2027 fits in 4 rows, març 2027 in 5, and agost 2027 needs 6.
    await render(<DateHarness initial="2027-02-10" spy={jest.fn()} />);
    await fireEvent.press(screen.getByLabelText('Data'));
    expect(screen.getAllByTestId('calendar-week')).toHaveLength(6);
    await fireEvent.press(screen.getByRole('button', { name: 'Mes següent' }));
    expect(screen.getAllByTestId('calendar-week')).toHaveLength(6);
  });

  it('jumps to a year and a month (a birth date in 1980 without 500 clicks)', async () => {
    const spy = jest.fn();
    await render(<DateHarness spy={spy} max="2026-12-14" min="1900-01-01" />);
    await fireEvent.press(screen.getByLabelText('Data'));
    // The title opens the years.
    await fireEvent.press(screen.getByRole('button', { name: "Tria l'any i el mes: Desembre del 2026" }));
    // Only years within min/max.
    expect(screen.queryByRole('button', { name: '2027' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: '1980' }));
    // Then the months of that year.
    await fireEvent.press(screen.getByRole('button', { name: 'maig' }));
    expect(screen.getByText('Maig del 1980')).toBeTruthy();
    await fireEvent.press(day('diumenge, 4 de maig del 1980'));
    expect(spy).toHaveBeenCalledWith('1980-05-04');
  });

  it('navigates months with the arrow buttons', async () => {
    await render(<DateHarness spy={jest.fn()} />);
    await fireEvent.press(screen.getByLabelText('Data'));
    await fireEvent.press(screen.getByRole('button', { name: 'Mes següent' }));
    expect(screen.getByText('Gener del 2027')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Mes anterior' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Mes anterior' }));
    expect(screen.getByText('Novembre del 2026')).toBeTruthy();
  });

  it('disables the days outside min/max', async () => {
    const spy = jest.fn();
    await render(<DateHarness spy={spy} min="2026-12-10" max="2026-12-24" />);
    await fireEvent.press(screen.getByLabelText('Data'));
    expect(day('dimecres, 9 de desembre del 2026').props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    expect(day('divendres, 25 de desembre del 2026').props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    await fireEvent.press(day('dimecres, 9 de desembre del 2026'));
    expect(spy).not.toHaveBeenCalled();
    await fireEvent.press(day('dijous, 10 de desembre del 2026'));
    expect(spy).toHaveBeenCalledWith('2026-12-10');
  });

  it('closes with Escape and with "Tancar"', async () => {
    await render(<DateHarness spy={jest.fn()} />);
    await fireEvent.press(screen.getByLabelText('Data'));
    await fireEvent(screen.getByTestId('calendar'), 'keyDown', { key: 'Escape', preventDefault: jest.fn() });
    expect(screen.queryByText('Desembre del 2026')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Data'));
    await fireEvent.press(screen.getByRole('button', { name: 'Tancar' }));
    expect(screen.queryByText('Desembre del 2026')).toBeNull();
  });

  it('selects the focused day with the keyboard', async () => {
    const spy = jest.fn();
    await render(<DateHarness spy={spy} />);
    await fireEvent.press(screen.getByLabelText('Data'));
    const grid = screen.getByTestId('calendar');
    await fireEvent(grid, 'keyDown', { key: 'ArrowRight', preventDefault: jest.fn() });
    await fireEvent(grid, 'keyDown', { key: 'Enter', preventDefault: jest.fn() });
    expect(spy).toHaveBeenCalledWith('2026-12-15');
  });

  it('"Avui" picks today and "Esborrar" empties a clearable field', async () => {
    const spy = jest.fn();
    await render(<DateHarness spy={spy} clearable />);
    await fireEvent.press(screen.getByLabelText('Data'));
    await fireEvent.press(screen.getByRole('button', { name: 'Avui' }));
    expect(spy).toHaveBeenLastCalledWith('2026-12-14');
    await fireEvent.press(screen.getByLabelText('Data'));
    await fireEvent.press(screen.getByRole('button', { name: 'Esborrar' }));
    expect(spy).toHaveBeenLastCalledWith('');
    expect(screen.getByText('Tria una data')).toBeTruthy();
  });

  it('shows the error under the field', async () => {
    await render(<DateField label="Data" value="" onChange={jest.fn()} error="Tria una data vàlida." />);
    expect(screen.getByText('Tria una data vàlida.')).toBeTruthy();
  });
});

describe('TimeField', () => {
  it('offers only quarter-hour minutes', async () => {
    await render(<TimeHarness spy={jest.fn()} />);
    await fireEvent.press(screen.getByLabelText('Hora'));
    const minutes = screen.getAllByRole('button', { name: /min$/ }).map((b) => b.props.accessibilityLabel);
    expect(minutes).toEqual(['00 min', '15 min', '30 min', '45 min']);
  });

  it('picks the hour, then the minute in quarter-hour steps', async () => {
    const spy = jest.fn();
    await render(<TimeHarness spy={spy} />);
    expect(screen.getByText("Tria l'hora")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Hora'));
    await fireEvent.press(screen.getByRole('button', { name: '08 h' }));
    expect(spy).toHaveBeenLastCalledWith('08:00');
    expect(screen.queryByRole('button', { name: '07 min' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: '30 min' }));
    expect(spy).toHaveBeenLastCalledWith('08:30');
    expect(screen.queryByRole('button', { name: '30 min' })).toBeNull();
    expect(screen.getByText('08:30')).toBeTruthy();
  });

  it('keeps an off-step minute when only the hour changes', async () => {
    const spy = jest.fn();
    await render(<TimeHarness initial="08:07" spy={spy} />);
    expect(screen.getByText('08:07')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Hora'));
    await fireEvent.press(screen.getByRole('button', { name: '09 h' }));
    expect(spy).toHaveBeenLastCalledWith('09:07');
  });
});
