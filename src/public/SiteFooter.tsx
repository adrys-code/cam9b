import { Link } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { colors, fonts, tracking } from '@/theme/tokens';
import { ExternalLink } from '@/ui/ExternalLink';
import { InstagramLink } from '@/ui/InstagramLink';
import { MonoLabel } from '@/ui/MonoLabel';
import { Cell, Grid, SectionContainer } from '@/ui/Section';
import { INSTAGRAM_URL, MAPS_URL } from './links';
import { Logo } from './Logo';
import { useViewportWidth } from './useWide';

const mono = {
  fontFamily: fonts.mono,
  fontSize: 11,
  letterSpacing: tracking(11, 0.12),
  textTransform: 'uppercase',
  color: colors.paper,
  textDecorationLine: 'none',
} as const;
// One style object, not an array: expo-router's Link writes web styles straight to the <a>.
// The padding/negative margin pair grows the tap target to the 34 px row pitch without moving anything.
const linkStyle = { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.paper, textDecorationLine: 'none', paddingVertical: 6, marginVertical: -6 } as const;
const privacyStyle = { ...mono, paddingVertical: 12, marginVertical: -12 } as const;

/** Home-page section anchor, an <a href="/#id"> on web. */
function Anchor({ to, label }: { to: string; label: string }) {
  return (
    <Text style={linkStyle} {...({ href: `/#${to}` } as object)} accessibilityRole="link">
      {label}
    </Text>
  );
}

function ClubName() {
  const { t } = useTranslation();
  // "Centre d'Activitats de Muntanya 9 Barris": the barri in serif italic mustard.
  const name = t('common.clubName');
  const cut = name.lastIndexOf('9 Barris');
  return (
    <Text style={{ fontFamily: fonts.serif, fontSize: 26, lineHeight: 31, color: colors.paper }}>
      {cut > 0 ? name.slice(0, cut) : name}
      {cut > 0 ? <Text style={{ fontFamily: fonts.serifItalic, color: colors.mustardLight }}>9 Barris</Text> : null}
    </Text>
  );
}

/** Ink site footer, the same on every page: logo + club name, link columns, location, privacy. */
export function SiteFooter() {
  const { t } = useTranslation();
  const bottom = `CAM 9B · ${t('common.clubName')}`;
  // Phones: less air, and Club / On som side by side, so the band isn't a whole screen tall.
  const narrow = useViewportWidth() < 640;

  return (
    <SectionContainer style={{ backgroundColor: colors.ink }} innerStyle={{ paddingTop: narrow ? 44 : 64, paddingBottom: 28, gap: narrow ? 36 : 56 }}>
      <Grid gap={narrow ? 24 : 40} rowGap={narrow ? 32 : 40}>
        <Cell basis={200} span={2} style={{ gap: 18, maxWidth: 380 }}>
          <Logo size={narrow ? 64 : 84} onDark label="CAM 9B" />
          <ClubName />
        </Cell>
        <Cell basis={narrow ? 140 : 200} style={{ gap: 12 }}>
          <MonoLabel tone="mustardLight" size={11} style={{ marginBottom: 4 }}>
            {t('public.footerClub')}
          </MonoLabel>
          <Link href="/qui-som" style={linkStyle}>
            {t('nav.about')}
          </Link>
          <Link href="/calendari" style={linkStyle}>
            {t('nav.calendar')}
          </Link>
          <Link href="/sortides" style={linkStyle}>
            {t('nav.outings')}
          </Link>
          <Link href="/esdeveniments" style={linkStyle}>
            {t('nav.events')}
          </Link>
          <Anchor to="soci" label={t('public.ctaJoin')} />
        </Cell>
        <Cell basis={narrow ? 140 : 200} style={{ gap: 12 }}>
          <MonoLabel tone="mustardLight" size={11} style={{ marginBottom: 4 }}>
            {t('nav.location')}
          </MonoLabel>
          <Text style={linkStyle}>{t('public.locationName')}</Text>
          <Text style={linkStyle}>{t('public.locationCity')}</Text>
          <ExternalLink url={MAPS_URL} style={linkStyle}>
            {`${t('public.openMap')} →`}
          </ExternalLink>
          <InstagramLink url={INSTAGRAM_URL} handle="cam9barris" size={24} color={colors.paper} />
        </Cell>
      </Grid>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, borderTopWidth: 1, borderTopColor: colors.hairlineOnInk, paddingTop: 20 }}>
        <Text style={mono}>{bottom}</Text>
        <Link href="/privacitat" style={privacyStyle}>
          {t('public.privacyLink')}
        </Link>
      </View>
    </SectionContainer>
  );
}
