import { render, screen } from '@testing-library/react-native';

import { initI18n } from '@/i18n';

import { GoogleMapEmbed } from '../GoogleMapEmbed.web';
import { googleEmbedUrl, pinsTarget, placeTarget } from '../googleEmbed';

beforeAll(() => initI18n('ca'));

const iframes = () => screen.container.queryAll((n) => n.type === 'iframe');

describe('googleEmbedUrl', () => {
  it('pins a point, with zoom and the UI language', () => {
    expect(googleEmbedUrl({ pin: { lat: 41.4376, lng: 2.1693 } }, { zoom: 16, lang: 'es' })).toBe(
      'https://maps.google.com/maps?q=41.4376,2.1693&z=16&hl=es&output=embed',
    );
  });

  it('searches the place text when there is no pin (Catalan by default)', () => {
    expect(googleEmbedUrl({ query: ' Pedraforca, Berguedà ' }, { zoom: 12 })).toBe(
      'https://maps.google.com/maps?q=Pedraforca%2C%20Bergued%C3%A0&z=12&hl=ca&output=embed',
    );
    expect(googleEmbedUrl({ query: '   ' })).toBeNull();
  });

  it('routes between two points', () => {
    expect(googleEmbedUrl({ from: { lat: 41.4, lng: 2.1 }, to: { lat: 42.2, lng: 1.7 } })).toBe(
      'https://maps.google.com/maps?saddr=41.4,2.1&daddr=42.2,1.7&hl=ca&output=embed',
    );
  });

  it('turns places and pins into targets', () => {
    expect(placeTarget({ text: 'Pedraforca', lat: 42.2, lng: 1.7 })).toEqual({ pin: { lat: 42.2, lng: 1.7 } });
    expect(placeTarget({ text: 'Pedraforca', lat: null, lng: null })).toEqual({ query: 'Pedraforca' });
    expect(placeTarget({ text: ' ', lat: null, lng: null })).toBeNull();
    expect(pinsTarget([])).toBeNull();
    expect(pinsTarget([{ lat: 1, lng: 2 }])).toEqual({ pin: { lat: 1, lng: 2 } });
    expect(pinsTarget([{ lat: 1, lng: 2 }, { lat: 3, lng: 4 }])).toEqual({ from: { lat: 1, lng: 2 }, to: { lat: 3, lng: 4 } });
  });
});

describe('GoogleMapEmbed (web)', () => {
  it('renders a lazy, titled iframe to the keyless embed', async () => {
    await render(<GoogleMapEmbed target={{ query: 'Pedraforca' }} zoom={12} title="Mapa del lloc" />);
    const [frame] = iframes();
    expect(frame.props.src).toBe('https://maps.google.com/maps?q=Pedraforca&z=12&hl=ca&output=embed');
    expect(frame.props.title).toBe('Mapa del lloc');
    expect(frame.props.loading).toBe('lazy');
  });

  it('renders nothing without a target', async () => {
    await render(<GoogleMapEmbed target={null} title="Mapa" />);
    expect(iframes()).toHaveLength(0);
    expect(screen.toJSON()).toBeNull();
  });
});
