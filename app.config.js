// Dynamic part of the Expo config (static part: app.json). Two build-time inputs, both optional;
// without them the APK still builds, just without that feature.
//
// Maps: the Google Maps SDK for Android key comes from GOOGLE_MAPS_ANDROID_KEY (a GitHub secret in
// CI; never committed). It goes only to the AndroidManifest via the react-native-maps plugin; the
// app gets just a boolean (`extra.nativeMaps`), because without a key the native map must stay off
// (the SDK crashes).
//
// Push: Firebase is configured only when google-services.json exists. CI writes it from the
// GOOGLE_SERVICES_JSON_B64 secret before prebuild (see docs/RUNBOOK.md); it is gitignored.
const fs = require('fs');
const path = require('path');

function withGoogleServices(config, root = __dirname) {
  const file = process.env.GOOGLE_SERVICES_FILE || './google-services.json';
  if (!fs.existsSync(path.resolve(root, file))) return config;
  return { ...config, android: { ...config.android, googleServicesFile: file } };
}

function withNativeMaps(config) {
  const key = (process.env.GOOGLE_MAPS_ANDROID_KEY ?? '').trim();
  return {
    ...config,
    plugins: [...(config.plugins ?? []), ['react-native-maps', key ? { androidGoogleMapsApiKey: key } : {}]],
    extra: { ...config.extra, nativeMaps: key.length > 0 },
  };
}

module.exports = ({ config }) => withGoogleServices(withNativeMaps(config));
module.exports.withGoogleServices = withGoogleServices;
