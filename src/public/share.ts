import { colors } from '@/theme/tokens';

const SITE_URL = 'https://cam9b.pages.dev';

/** What link previews show when someone shares the site (see src/app/+html.tsx). */
export const SHARE = {
  siteName: 'CAM 9B',
  url: `${SITE_URL}/`,
  title: 'CAM 9B · La muntanya comença a Nou Barris',
  description:
    "Centre d'Activitats de Muntanya de Nou Barris: sortides de senderisme, trail, escalada, alpinisme i esquí. Obertes a tothom, vine a conèixer-nos!",
  image: `${SITE_URL}/og.png`,
  imageAlt: 'Logo del CAM 9B i el text «La muntanya comença a Nou Barris»',
  themeColor: colors.ink,
} as const;
