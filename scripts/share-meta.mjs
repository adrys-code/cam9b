// Link-preview tags (WhatsApp, Telegram, X...) for every exported page. Injected after
// `expo export` because Expo SDK 58 leaves expo-router/head tags out of the static HTML,
// and a custom +html.tsx dropped the JS bundles and styles (#23, reverted in #25).
const SITE_URL = 'https://cam9b.pages.dev';

export const SHARE = {
  siteName: 'CAM 9B',
  url: `${SITE_URL}/`,
  title: 'CAM 9B · La muntanya comença a Nou Barris',
  description:
    "Centre d'Activitats de Muntanya de Nou Barris: sortides de senderisme, trail, escalada, alpinisme i esquí. Obertes a tothom, vine a conèixer-nos!",
  image: `${SITE_URL}/og.png`,
  imageAlt: 'Logo del CAM 9B',
};

const esc = (s) => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');

export function shareMetaTags(s = SHARE) {
  const name = (k, v) => `<meta name="${k}" content="${esc(v)}"/>`;
  const prop = (k, v) => `<meta property="${k}" content="${esc(v)}"/>`;
  return [
    `<title>${esc(s.title)}</title>`,
    name('description', s.description),
    prop('og:type', 'website'),
    prop('og:site_name', s.siteName),
    prop('og:locale', 'ca_ES'),
    prop('og:url', s.url),
    prop('og:title', s.title),
    prop('og:description', s.description),
    prop('og:image', s.image),
    prop('og:image:type', 'image/png'),
    prop('og:image:width', '600'),
    prop('og:image:height', '600'),
    prop('og:image:alt', s.imageAlt),
    name('twitter:card', 'summary'),
    name('twitter:title', s.title),
    name('twitter:description', s.description),
    name('twitter:image', s.image),
  ].join('');
}

/** Adds the tags right after <head>, unless the page already has a title or og:image. */
export function injectShareMeta(html) {
  if (/<title>|property="og:image"/.test(html)) return html;
  return html.replace(/<head>/, `<head>${shareMetaTags()}`);
}
