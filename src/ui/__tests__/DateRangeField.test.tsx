import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { initI18n } from '@/i18n';

import { DateRangeField, type DateRange } from '../DateRangeField';

// "Today" is 2026-12-14 (a Monday) for every test.
jest.mock('@/lib/useNow', () => ({ useNow: () => Date.UTC(2026, 11, 14, 10) }));

function Harness({ initial = { from: '', to: '' }, spy, min }: { initial?: DateRange; spy: jest.Mock; min?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <DateRangeField
      label="Dates"
      value={value}
      min={min}
      onChange={(v) => {
        setValue(v);
        spy(v);
      }}
    />
  );
}

// Days in the range carry a suffix after the date ("…, inici del període"): match the start of the label.
const day = (label: string) => screen.getByLabelText(new RegExp(`^${label}`));
const open = () => fireEvent.press(screen.getByLabelText('Dates'));
const MONTH = 'Desembre del 2026';
const FRI = 'divendres, 18 de desembre del 2026';
const SAT = 'dissabte, 19 de desembre del 2026';
const SUN = 'diumenge, 20 de desembre del 2026';
const MON = 'dilluns, 21 de desembre del 2026';

beforeEach(() => initI18n('ca'));

describe('DateRangeField', () => {
  it('shows the placeholder when empty and the range when set', async () => {
    const { rerender } = await render(<DateRangeField label="Dates" value={{ from: '', to: '' }} onChange={jest.fn()} />);
    expect(screen.getByText('Tria les dates')).toBeTruthy();
    await rerender(<DateRangeField label="Dates" value={{ from: '2026-12-25', to: '2026-12-27' }} onChange={jest.fn()} />);
    expect(screen.getByText('dv., 25 de des. – dg., 27 de des. 2026')).toBeTruthy();
  });

  it('sets the start with the first click and the end with the second, then closes', async () => {
    const spy = jest.fn();
    await render(<Harness spy={spy} />);
    await open();
    expect(screen.getByText('Tria el primer dia')).toBeTruthy();
    await fireEvent.press(day(SAT));
    expect(spy).not.toHaveBeenCalled();
    expect(screen.getByText(MONTH)).toBeTruthy();
    expect(screen.getByText("Tria l'últim dia")).toBeTruthy();
    expect(screen.getByLabelText(`${SAT}, inici del període`)).toBeTruthy();
    await fireEvent.press(day(MON));
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith({ from: '2026-12-19', to: '2026-12-21' });
    expect(screen.queryByText(MONTH)).toBeNull();
    expect(screen.getByText('ds., 19 de des. – dl., 21 de des. 2026')).toBeTruthy();
  });

  it('makes a second click before the start the new start', async () => {
    const spy = jest.fn();
    await render(<Harness spy={spy} />);
    await open();
    await fireEvent.press(day(MON));
    await fireEvent.press(day(SAT));
    expect(spy).not.toHaveBeenCalled();
    expect(screen.getByText(MONTH)).toBeTruthy();
    expect(screen.getByLabelText(`${SAT}, inici del període`)).toBeTruthy();
    expect(screen.getByLabelText(MON)).toBeTruthy();
    await fireEvent.press(day(SUN));
    expect(spy).toHaveBeenCalledWith({ from: '2026-12-19', to: '2026-12-20' });
  });

  it('allows a one-day range by clicking the same day twice', async () => {
    const spy = jest.fn();
    await render(<Harness spy={spy} />);
    await open();
    await fireEvent.press(day(SAT));
    await fireEvent.press(day(SAT));
    expect(spy).toHaveBeenCalledWith({ from: '2026-12-19', to: '2026-12-19' });
    expect(screen.getByText('ds., 19 de des. 2026')).toBeTruthy();
  });

  it('marks the start, the end and the days between as selected', async () => {
    await render(<Harness spy={jest.fn()} initial={{ from: '2026-12-19', to: '2026-12-21' }} />);
    await open();
    const start = screen.getByLabelText(`${SAT}, inici del període`);
    const between = screen.getByLabelText(`${SUN}, dins del període`);
    const end = screen.getByLabelText(`${MON}, final del període`);
    for (const d of [start, between, end]) {
      expect(d.props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
    }
    expect(screen.getByLabelText(FRI).props.accessibilityState).toEqual(expect.objectContaining({ selected: false }));
  });

  it('clears the end on the first click of a new selection', async () => {
    await render(<Harness spy={jest.fn()} initial={{ from: '2026-12-19', to: '2026-12-21' }} />);
    await open();
    await fireEvent.press(day(FRI));
    expect(screen.getByLabelText(`${FRI}, inici del període`)).toBeTruthy();
    expect(screen.getByLabelText(SAT).props.accessibilityState).toEqual(expect.objectContaining({ selected: false }));
    expect(screen.getByLabelText(MON).props.accessibilityState).toEqual(expect.objectContaining({ selected: false }));
  });

  it('keeps the previous range when closed with Escape after one click', async () => {
    const spy = jest.fn();
    await render(<Harness spy={spy} initial={{ from: '2026-12-19', to: '2026-12-21' }} />);
    await open();
    await fireEvent.press(day(FRI));
    await fireEvent(screen.getByTestId('calendar'), 'keyDown', { key: 'Escape', preventDefault: jest.fn() });
    expect(screen.queryByText(MONTH)).toBeNull();
    expect(spy).not.toHaveBeenCalled();
    expect(screen.getByText('ds., 19 de des. – dl., 21 de des. 2026')).toBeTruthy();
    // Reopening starts a fresh selection on the saved range.
    await open();
    expect(screen.getByText('Tria el primer dia')).toBeTruthy();
    expect(screen.getByLabelText(`${SAT}, inici del període`)).toBeTruthy();
  });

  it('disables the days before min', async () => {
    const spy = jest.fn();
    await render(<Harness spy={spy} min="2026-12-14" />);
    await open();
    const sunday = screen.getByLabelText('diumenge, 13 de desembre del 2026');
    expect(sunday.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    await fireEvent.press(sunday);
    await fireEvent.press(day(SAT));
    await fireEvent.press(day(MON));
    expect(spy).toHaveBeenCalledWith({ from: '2026-12-19', to: '2026-12-21' });
  });

  it('picks the range with the keyboard', async () => {
    const spy = jest.fn();
    await render(<Harness spy={spy} />);
    await open();
    const grid = screen.getByTestId('calendar');
    await fireEvent(grid, 'keyDown', { key: 'Enter', preventDefault: jest.fn() });
    await fireEvent(grid, 'keyDown', { key: 'ArrowRight', preventDefault: jest.fn() });
    await fireEvent(grid, 'keyDown', { key: 'Enter', preventDefault: jest.fn() });
    expect(spy).toHaveBeenCalledWith({ from: '2026-12-14', to: '2026-12-15' });
  });

  it('formats the range in Spanish', async () => {
    initI18n('es');
    await render(<DateRangeField label="Fechas" value={{ from: '2026-12-25', to: '2026-12-27' }} onChange={jest.fn()} />);
    expect(screen.getByText('vie, 25 dic – dom, 27 dic 2026')).toBeTruthy();
  });
});
