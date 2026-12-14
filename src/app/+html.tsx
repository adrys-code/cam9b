import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

import { SHARE } from '@/public/share';

// Root HTML for the static web export (web only). The Open Graph and Twitter tags give link
// previews (WhatsApp, Telegram, Instagram, X…) a title, a short text and the club card image.
export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="ca">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <title>{SHARE.title}</title>
        <meta name="description" content={SHARE.description} />
        <meta name="theme-color" content={SHARE.themeColor} />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content={SHARE.siteName} />
        <meta property="og:locale" content="ca_ES" />
        <meta property="og:locale:alternate" content="es_ES" />
        <meta property="og:url" content={SHARE.url} />
        <meta property="og:title" content={SHARE.title} />
        <meta property="og:description" content={SHARE.description} />
        <meta property="og:image" content={SHARE.image} />
        <meta property="og:image:secure_url" content={SHARE.image} />
        <meta property="og:image:type" content="image/png" />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:image:alt" content={SHARE.imageAlt} />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={SHARE.title} />
        <meta name="twitter:description" content={SHARE.description} />
        <meta name="twitter:image" content={SHARE.image} />
        <ScrollViewStyleReset />
      </head>
      <body>{children}</body>
    </html>
  );
}
