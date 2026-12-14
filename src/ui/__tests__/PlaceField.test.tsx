import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useState } from 'react';

import { initI18n } from '@/i18n';
import { searchPlaces } from '../map/geocode';
import { PlaceField, type PlaceValue } from '../PlaceField';

// Leaflet stays behind the adapter: a fake map that "taps" at a fixed point.
jest.mock('../map/MapView', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    MAP_SUPPORTED: true,
    MapView: ({ onPress, pin }: { onPress?: (p: { lat: number; lng: number }) => void; pin?: { lat: number; lng: number } | null }) => (
      <Pressable accessibilityLabel="fake-map" onPress={() => onPress?.({ lat: 41.5, lng: 2.2 })}>
        <Text>{pin ? `pin ${pin.lat},${pin.lng}` : 'no pin'}</Text>
      </Pressable>
    ),
  };
});
jest.mock('../map/geocode', () => ({ searchPlaces: jest.fn() }));

beforeAll(() => initI18n('ca'));
beforeEach(() => jest.clearAllMocks());

function Harness({ initial, onChange }: { initial: PlaceValue; onChange: jest.Mock }) {
  const [value, setValue] = useState(initial);
  return (
    <PlaceField
      label="On es fa"
      hint="Adreça o nom del lloc"
      value={value}
      onChange={(v) => {
        setValue(v);
        onChange(v);
      }}
    />
  );
}

describe('PlaceField', () => {
  it('edits the text and shows the hint', async () => {
    const onChange = jest.fn();
    await render(<Harness initial={{ text: '', lat: null, lng: null }} onChange={onChange} />);
    expect(screen.getByText('Adreça o nom del lloc')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('On es fa'), 'Masia');
    expect(onChange).toHaveBeenLastCalledWith({ text: 'Masia', lat: null, lng: null });
  });

  it('drops a pin by tapping the map and saves it with "Fet"', async () => {
    const onChange = jest.fn();
    await render(<Harness initial={{ text: 'Masia', lat: null, lng: null }} onChange={onChange} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Marcar al mapa' }));
    await fireEvent.press(screen.getByLabelText('fake-map'));
    expect(screen.getByText('pin 41.5,2.2')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Fet' }));
    expect(onChange).toHaveBeenLastCalledWith({ text: 'Masia', lat: 41.5, lng: 2.2 });
    expect(screen.queryByRole('button', { name: 'Fet' })).toBeNull();
    expect(screen.getByText(/Punt marcat/)).toBeTruthy();
  });

  it('cancelling keeps the previous value', async () => {
    const onChange = jest.fn();
    await render(<Harness initial={{ text: 'Masia', lat: null, lng: null }} onChange={onChange} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Marcar al mapa' }));
    await fireEvent.press(screen.getByLabelText('fake-map'));
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel·lar' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('searches only on submit and prefills an empty text with the chosen result', async () => {
    (searchPlaces as jest.Mock).mockResolvedValue([{ lat: 41.441, lng: 2.17, label: 'Masia de la Guineueta, Barcelona' }]);
    const onChange = jest.fn();
    await render(<Harness initial={{ text: '', lat: null, lng: null }} onChange={onChange} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Marcar al mapa' }));
    await fireEvent.changeText(screen.getByLabelText('Cerca una adreça o un lloc'), 'Masia Guineueta');
    expect(searchPlaces).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Cercar' }));
    expect(searchPlaces).toHaveBeenCalledWith('Masia Guineueta', 'ca');
    await fireEvent.press(await screen.findByRole('button', { name: 'Masia de la Guineueta, Barcelona' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Fet' }));
    expect(onChange).toHaveBeenLastCalledWith({ text: 'Masia de la Guineueta, Barcelona', lat: 41.441, lng: 2.17 });
  });

  it('keeps a typed text when choosing a search result', async () => {
    (searchPlaces as jest.Mock).mockResolvedValue([{ lat: 41.441, lng: 2.17, label: 'Masia de la Guineueta, Barcelona' }]);
    const onChange = jest.fn();
    await render(<Harness initial={{ text: 'La Masia', lat: null, lng: null }} onChange={onChange} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Marcar al mapa' }));
    await fireEvent.changeText(screen.getByLabelText('Cerca una adreça o un lloc'), 'Masia');
    await fireEvent(screen.getByLabelText('Cerca una adreça o un lloc'), 'submitEditing');
    await fireEvent.press(await screen.findByRole('button', { name: 'Masia de la Guineueta, Barcelona' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Fet' }));
    expect(onChange).toHaveBeenLastCalledWith({ text: 'La Masia', lat: 41.441, lng: 2.17 });
  });

  it('shows a message when the search finds nothing', async () => {
    (searchPlaces as jest.Mock).mockResolvedValue([]);
    await render(<Harness initial={{ text: '', lat: null, lng: null }} onChange={jest.fn()} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Marcar al mapa' }));
    await fireEvent.changeText(screen.getByLabelText('Cerca una adreça o un lloc'), 'zzzz');
    await fireEvent.press(screen.getByRole('button', { name: 'Cercar' }));
    expect(await screen.findByText('No hem trobat cap lloc. Prova una altra cerca o toca el mapa.')).toBeTruthy();
  });

  it('"Treure el punt" clears the coordinates and keeps the text', async () => {
    const onChange = jest.fn();
    await render(<Harness initial={{ text: 'Masia', lat: 41.441, lng: 2.17 }} onChange={onChange} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Treure el punt' }));
    expect(onChange).toHaveBeenLastCalledWith({ text: 'Masia', lat: null, lng: null });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Marcar al mapa' })).toBeTruthy());
  });
});
