import { render, screen } from '@testing-library/react-native';

import { initI18n } from '@/i18n';
import { PlaceField } from '../PlaceField';

// An Android build without GOOGLE_MAPS_ANDROID_KEY: no native map (the SDK would crash).
jest.mock('../map/MapView', () => ({ MAP_SUPPORTED: false, MapView: () => null }));

beforeAll(() => initI18n('ca'));

it('is a plain text field where maps are not supported', async () => {
  await render(<PlaceField label="Punt de trobada" value={{ text: '', lat: null, lng: null }} onChange={jest.fn()} />);
  expect(screen.getByLabelText('Punt de trobada')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Marcar al mapa' })).toBeNull();
});
