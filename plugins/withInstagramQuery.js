// Expo config plugin: declares that the app opens Instagram, so on Android 11+ (package visibility)
// the "Instagram" share button can start Instagram Direct's share screen (src/ui/instagramShare.android.ts).
const { withAndroidManifest } = require('expo/config-plugins');

const INSTAGRAM = 'com.instagram.android';

function addInstagramQuery(manifest) {
  const root = manifest.manifest;
  const queries = root.queries ?? [];
  const has = queries.some((q) => (q.package ?? []).some((p) => p.$['android:name'] === INSTAGRAM));
  if (!has) {
    if (queries.length === 0) queries.push({});
    queries[0].package = [...(queries[0].package ?? []), { $: { 'android:name': INSTAGRAM } }];
  }
  root.queries = queries;
  return manifest;
}

const withInstagramQuery = (config) =>
  withAndroidManifest(config, (cfg) => {
    cfg.modResults = addInstagramQuery(cfg.modResults);
    return cfg;
  });

module.exports = withInstagramQuery;
module.exports.INSTAGRAM = INSTAGRAM;
module.exports.addInstagramQuery = addInstagramQuery;
