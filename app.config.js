// Dynamic part of the Expo config (static part: app.json). The Google Maps SDK for Android key
// comes from GOOGLE_MAPS_ANDROID_KEY at build time (a GitHub secret in CI; never committed). It
// goes only to the AndroidManifest via the react-native-maps plugin; the app gets just a boolean
// (`extra.nativeMaps`), because without a key the native map must stay off (the SDK crashes).
// Without the variable the build still succeeds, with maps hidden on Android as before.
module.exports = ({ config }) => {
  const key = (process.env.GOOGLE_MAPS_ANDROID_KEY ?? '').trim();
  return {
    ...config,
    plugins: [...(config.plugins ?? []), ['react-native-maps', key ? { androidGoogleMapsApiKey: key } : {}]],
    extra: { ...config.extra, nativeMaps: key.length > 0 },
  };
};
