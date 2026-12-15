import { render, screen } from '@testing-library/react-native';

import { initI18n } from '@/i18n';

import { PlaceFact } from '../PlaceFact';

jest.mock('@/ui/map/GoogleMapEmbed', () => jest.requireActual('@/ui/map/GoogleMapEmbed.web'));

beforeAll(() => initI18n('ca'));

const frames = () => screen.container.queryAll((n) => n.type === 'iframe');

describe('PlaceFact', () => {
  it('draws no map from the place text alone: only a saved pin is mapped (what "On hem estat" uses)', async () => {
    await render(<PlaceFact label="Destinació" place={{ text: 'Pedraforca', lat: null, lng: null }} />);
    expect(screen.getByText('Pedraforca')).toBeTruthy();
    expect(frames()).toHaveLength(0);
    expect(screen.getByRole('link', { name: 'Com arribar →' }).props.href).toBe('https://www.google.com/maps/search/?api=1&query=Pedraforca');
  });

  it('tells editors when there is no pin', async () => {
    await render(<PlaceFact label="Destinació" place={{ text: 'Pedraforca', lat: null, lng: null }} missingPinHint="Sense punt al mapa" />);
    expect(screen.getByText('Sense punt al mapa')).toBeTruthy();
    await render(<PlaceFact label="Destinació" place={{ text: 'Pedraforca', lat: 42.2, lng: 1.7 }} missingPinHint="Sense punt al mapa" />);
    expect(screen.queryByText('Sense punt al mapa')).toBeNull();
  });

  it('maps the pin, not the displayed value', async () => {
    await render(<PlaceFact label="Trobada" place={{ text: 'Metro Llucmajor', lat: 41.437, lng: 2.166 }} value="08:00 · Metro Llucmajor" />);
    expect(frames()[0].props.src).toBe('https://maps.google.com/maps?q=41.437,2.166&z=15&hl=ca&output=embed');
    expect(frames()[0].props.title).toBe('Mapa del lloc: Metro Llucmajor');
  });

  it('renders nothing without text or pin', async () => {
    await render(<PlaceFact label="On" place={{ text: '', lat: null, lng: null }} />);
    expect(screen.toJSON()).toBeNull();
  });
});
