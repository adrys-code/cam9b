const { INSTAGRAM, addInstagramQuery } = require('../withInstagramQuery');

test('lets the app see Instagram (Android 11+ package visibility), once', () => {
  const manifest = { manifest: { $: {}, application: [{ $: {} }] } };
  const out = addInstagramQuery(addInstagramQuery(manifest));
  const packages = out.manifest.queries.flatMap((q) => q.package ?? []);
  expect(packages.filter((p) => p.$['android:name'] === INSTAGRAM)).toHaveLength(1);
  expect(INSTAGRAM).toBe('com.instagram.android');
});

test('keeps the queries that are already there', () => {
  const manifest = { manifest: { queries: [{ intent: [{ action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }] }] }] } };
  const out = addInstagramQuery(manifest);
  expect(out.manifest.queries[0].intent).toHaveLength(1);
  expect(out.manifest.queries.flatMap((q) => q.package ?? []).map((p) => p.$['android:name'])).toEqual([INSTAGRAM]);
});
