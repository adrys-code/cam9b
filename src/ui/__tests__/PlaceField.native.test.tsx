import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { initI18n } from '@/i18n';

import { PlaceField, type PlaceValue } from '../PlaceField';

// Native: the real picker and MapView.tsx over the react-native-maps mock (no text-only fallback).
jest.mock('../map/geocode', () => ({ searchPlaces: jest.fn(), MIN_INTERVAL_MS: 1000 }));

beforeAll(() => initI18n('ca'));

function Harness({ onChange }: { onChange: jest.Mock }) {
  const [value, setValue] = useState<PlaceValue>({ text: 'Masia', lat: null, lng: null });
  return (
    <PlaceField
      label="On es fa"
      value={value}
      onChange={(v) => {
        setValue(v);
        onChange(v);
      }}
    />
  );
}

it('picks a point by tapping the native map', async () => {
  const onChange = jest.fn();
  await render(<Harness onChange={onChange} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Marcar al mapa' }));
  await fireEvent.press(screen.getByTestId('rn-map'), { nativeEvent: { coordinate: { latitude: 41.50000012, longitude: 2.2 } } });
  expect(screen.getByTestId('rn-marker').props.coordinate).toEqual({ latitude: 41.5, longitude: 2.2 });
  await fireEvent.press(screen.getByRole('button', { name: 'Fet' }));
  expect(onChange).toHaveBeenLastCalledWith({ text: 'Masia', lat: 41.5, lng: 2.2 });
  expect(screen.getByText(/Punt marcat/)).toBeTruthy();
});
