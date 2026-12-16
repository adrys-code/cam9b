// Generates the Web Push (VAPID) key pair and prints the two commands that install it:
// the public key as a GitHub variable (it ships in the web bundle) and both keys as Edge Function
// secrets. Run once: `node scripts/vapid-keys.mjs <supabase-project-ref>`. Never commit the output.
// Changing the keys later unsubscribes every browser (they re-subscribe from the profile).
const ref = process.argv[2] ?? '<PROJECT_REF>';
const { subtle } = globalThis.crypto;
const pair = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const b64url = (bytes) => Buffer.from(bytes).toString('base64url');
const publicKey = b64url(new Uint8Array(await subtle.exportKey('raw', pair.publicKey)));
const { d: privateKey } = await subtle.exportKey('jwk', pair.privateKey);

console.log(`gh variable set VAPID_PUBLIC_KEY -R adrys-code/cam9b --body '${publicKey}'`);
console.log(`npx supabase secrets set --project-ref ${ref} VAPID_PUBLIC_KEY='${publicKey}' VAPID_PRIVATE_KEY='${privateKey}'`);
