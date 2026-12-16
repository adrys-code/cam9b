export const env = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  // Google Maps JavaScript API key, restricted by HTTP referrer (public by design, it ships in the
  // bundle). Optional: without it the interactive maps fall back to Leaflet + OpenStreetMap.
  googleMapsKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY ?? '',
  // Web Push (VAPID) public key: public by design, it ships in the bundle. Without it the web app
  // offers no notifications. The private half is the VAPID_PRIVATE_KEY secret of the functions.
  vapidPublicKey: process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY ?? '',
  siteUrl: process.env.EXPO_PUBLIC_SITE_URL ?? 'http://localhost:8081',
};
