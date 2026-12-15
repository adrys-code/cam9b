import { render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

// The Android gate: Google Maps only when the build baked a key in (app.config.js →
// extra.nativeMaps); else the map stays off, since the Maps SDK crashes without a key.
const mockExtra: { nativeMaps?: boolean } = { nativeMaps: true };
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: mockExtra } } }));

const asAndroid = (p: typeof Platform) => Object.defineProperty(p, 'OS', { configurable: true, get: () => 'android' });

type Flags = { MAP_SUPPORTED: boolean; EMBED_SUPPORTED: boolean };
/** Fresh copies of the modules (flags are read at load), for the flag checks only. */
function flags(nativeMaps: boolean | undefined): Flags {
  mockExtra.nativeMaps = nativeMaps;
  let out!: Flags;
  jest.isolateModules(() => {
    asAndroid(require('react-native').Platform);
    out = { MAP_SUPPORTED: require('../MapView').MAP_SUPPORTED, EMBED_SUPPORTED: require('../GoogleMapEmbed').EMBED_SUPPORTED };
  });
  return out;
}

it('with the key: maps on, drawn by Google', async () => {
  expect(flags(true)).toEqual({ MAP_SUPPORTED: true, EMBED_SUPPORTED: true });
  mockExtra.nativeMaps = true;
  const realOS = Platform.OS;
  asAndroid(Platform);
  try {
    const { MapView } = require('../MapView') as typeof import('../MapView');
    await render(<MapView pins={[{ lat: 41.4, lng: 2.1 }]} />);
    expect(screen.getByTestId('rn-map').props.provider).toBe('google');
  } finally {
    Object.defineProperty(Platform, 'OS', { configurable: true, get: () => realOS });
  }
});

it('without the key: maps off (callers keep the text-only fallback)', () => {
  expect(flags(undefined)).toEqual({ MAP_SUPPORTED: false, EMBED_SUPPORTED: false });
  expect(flags(false)).toEqual({ MAP_SUPPORTED: false, EMBED_SUPPORTED: false });
});
