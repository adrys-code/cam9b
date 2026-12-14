import { render, screen } from '@testing-library/react-native';

import { initI18n } from '@/i18n';
import { PlaceField } from '../PlaceField';

beforeAll(() => initI18n('ca'));

// No mock: on native the adapter has no map, the field is text only.
it('is a plain text field where maps are not supported', async () => {
  await render(<PlaceField label="Punt de trobada" value={{ text: '', lat: null, lng: null }} onChange={jest.fn()} />);
  expect(screen.getByLabelText('Punt de trobada')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Marcar al mapa' })).toBeNull();
});
