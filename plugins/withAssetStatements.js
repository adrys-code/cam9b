// Expo config plugin: links the Android app to the website (Digital Asset Links), so passwords saved
// for cam9b.pages.dev in Google's password manager are offered in the app and the other way round.
// The website half is public/.well-known/assetlinks.json (package + release certificate SHA-256).
// If the site moves to the club's own domain, change both.
const { withAndroidManifest, withStringsXml } = require('expo/config-plugins');

const SITE = 'https://cam9b.pages.dev';
const ASSET_STATEMENTS = `[{\\"include\\": \\"${SITE}/.well-known/assetlinks.json\\"}]`;

function setAssetStatementsString(strings) {
  const list = (strings.resources.string ?? []).filter((s) => s.$.name !== 'asset_statements');
  list.push({ $: { name: 'asset_statements', translatable: 'false' }, _: ASSET_STATEMENTS });
  return { ...strings, resources: { ...strings.resources, string: list } };
}

function addAssetStatementsMetaData(manifest) {
  const app = manifest.manifest.application[0];
  const meta = (app['meta-data'] ?? []).filter((m) => m.$['android:name'] !== 'asset_statements');
  meta.push({ $: { 'android:name': 'asset_statements', 'android:resource': '@string/asset_statements' } });
  app['meta-data'] = meta;
  return manifest;
}

const withAssetStatements = (config) =>
  withAndroidManifest(
    withStringsXml(config, (cfg) => {
      cfg.modResults = setAssetStatementsString(cfg.modResults);
      return cfg;
    }),
    (cfg) => {
      cfg.modResults = addAssetStatementsMetaData(cfg.modResults);
      return cfg;
    },
  );

module.exports = withAssetStatements;
module.exports.ASSET_STATEMENTS = ASSET_STATEMENTS;
module.exports.setAssetStatementsString = setAssetStatementsString;
module.exports.addAssetStatementsMetaData = addAssetStatementsMetaData;
