const fs = require('fs');
const os = require('os');
const path = require('path');

const appConfig = require('../../app.config');

const { withGoogleServices } = appConfig;

describe('app.config.js: push (Firebase)', () => {
  const base = { name: 'CAM 9B', android: { package: 'cat.cam9b.app' } };

  it('leaves Firebase out when google-services.json is missing, so builds still pass', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cam9b-'));
    expect(withGoogleServices(base, dir)).toEqual(base);
  });

  it('points android.googleServicesFile at the file CI wrote', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cam9b-'));
    fs.writeFileSync(path.join(dir, 'google-services.json'), '{}');
    expect(withGoogleServices(base, dir).android).toEqual({ package: 'cat.cam9b.app', googleServicesFile: './google-services.json' });
  });
});

describe('app.config.js: maps', () => {
  const base = { name: 'CAM 9B', slug: 'cam9b', plugins: ['expo-router'], extra: { other: 1 } };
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
