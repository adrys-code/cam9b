const appConfig = require('../../app.config');

const base = { name: 'CAM 9B', slug: 'cam9b', plugins: ['expo-router'], extra: { other: 1 } };

describe('app.config.js', () => {
  const saved = process.env.GOOGLE_MAPS_ANDROID_KEY;
  afterEach(() => {
    if (saved === undefined) delete process.env.GOOGLE_MAPS_ANDROID_KEY;
    else process.env.GOOGLE_MAPS_ANDROID_KEY = saved;
  });

  it('passes GOOGLE_MAPS_ANDROID_KEY to the react-native-maps plugin and turns native maps on', () => {
    process.env.GOOGLE_MAPS_ANDROID_KEY = ' AIzaFakeKey ';
    const out = appConfig({ config: base });
    expect(out.plugins).toEqual(['expo-router', ['react-native-maps', { androidGoogleMapsApiKey: 'AIzaFakeKey' }]]);
    expect(out.extra).toEqual({ other: 1, nativeMaps: true });
    // The key itself never goes to `extra` (that ships as JS-readable config).
    expect(JSON.stringify(out.extra)).not.toContain('AIza');
  });

  it('without the key the config still builds, with native maps off', () => {
    delete process.env.GOOGLE_MAPS_ANDROID_KEY;
    const out = appConfig({ config: base });
    expect(out.plugins).toEqual(['expo-router', ['react-native-maps', {}]]);
    expect(out.extra).toEqual({ other: 1, nativeMaps: false });
    process.env.GOOGLE_MAPS_ANDROID_KEY = '   ';
    expect(appConfig({ config: base }).extra.nativeMaps).toBe(false);
  });
});
