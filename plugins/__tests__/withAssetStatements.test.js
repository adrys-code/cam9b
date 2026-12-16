const { ASSET_STATEMENTS, addAssetStatementsMetaData, setAssetStatementsString } = require('../withAssetStatements');

test('points the app at the website statement, escaped for an Android string resource', () => {
  expect(ASSET_STATEMENTS).toBe('[{\\"include\\": \\"https://cam9b.pages.dev/.well-known/assetlinks.json\\"}]');
});

test('adds the asset_statements string once', () => {
  const strings = { resources: { string: [{ $: { name: 'app_name' }, _: 'CAM 9B' }] } };
  const once = setAssetStatementsString(strings);
  const twice = setAssetStatementsString(once);
  const items = twice.resources.string.filter((s) => s.$.name === 'asset_statements');
  expect(items).toHaveLength(1);
  expect(items[0]).toEqual({ $: { name: 'asset_statements', translatable: 'false' }, _: ASSET_STATEMENTS });
  expect(twice.resources.string.find((s) => s.$.name === 'app_name')).toBeTruthy();
});

test('adds the asset_statements meta-data to the application once', () => {
  const manifest = { manifest: { application: [{ $: { 'android:name': '.MainApplication' }, 'meta-data': [] }] } };
  const out = addAssetStatementsMetaData(addAssetStatementsMetaData(manifest));
  const meta = out.manifest.application[0]['meta-data'].filter((m) => m.$['android:name'] === 'asset_statements');
  expect(meta).toEqual([{ $: { 'android:name': 'asset_statements', 'android:resource': '@string/asset_statements' } }]);
});

test('works when the application has no meta-data yet', () => {
  const manifest = { manifest: { application: [{ $: {} }] } };
  const out = addAssetStatementsMetaData(manifest);
  expect(out.manifest.application[0]['meta-data']).toHaveLength(1);
});
