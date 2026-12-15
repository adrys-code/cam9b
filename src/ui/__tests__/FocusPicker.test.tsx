import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import type { FocusPoint } from '@/events/coverFocus';
import { initI18n } from '@/i18n';
import { FocusPicker } from '@/ui/FocusPicker';

beforeAll(() => initI18n('ca'));

function Harness({ initial = null, onChange }: { initial?: FocusPoint | null; onChange?: (p: FocusPoint | null) => void }) {
  const [value, setValue] = useState<FocusPoint | null>(initial);
  return (
    <FocusPicker
      uri="https://example.com/a.jpg"
      value={value}
      onChange={(p) => {
        setValue(p);
        onChange?.(p);
      }}
    />
  );
}

const picker = () => screen.getByLabelText('Punt important de la foto');
const layout = (w: number, h: number) => fireEvent(picker(), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: w, height: h } } });

it('moves the point where the photo is tapped and dragged', async () => {
  const onChange = jest.fn();
  await render(<Harness onChange={onChange} />);
  await layout(400, 300);
  await fireEvent(picker(), 'responderGrant', { nativeEvent: { locationX: 100, locationY: 60 } });
  expect(onChange).toHaveBeenLastCalledWith({ x: 25, y: 20 });
  await fireEvent(picker(), 'responderMove', { nativeEvent: { locationX: 200, locationY: 30 } });
  expect(onChange).toHaveBeenLastCalledWith({ x: 50, y: 10 });
  expect(picker().props.accessibilityValue).toEqual({ text: '50 %, 10 %' });
});

it('previews the hero and the card crops at the chosen point', async () => {
  await render(<Harness initial={{ x: 30, y: 15 }} />);
  for (const id of ['focus-preview-hero', 'focus-preview-card']) {
    expect(screen.getByTestId(id).props.contentPosition).toEqual({ left: '30%', top: '15%' });
  }
});

it('goes back to the centre', async () => {
  const onChange = jest.fn();
  await render(<Harness initial={{ x: 30, y: 15 }} onChange={onChange} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Torna al centre' }));
  expect(onChange).toHaveBeenLastCalledWith(null);
  // 'center' (expo-image reports it as 50 % / 50 %).
  expect(screen.getByTestId('focus-preview-hero').props.contentPosition).toEqual({ left: '50%', top: '50%' });
});
