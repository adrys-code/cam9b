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

const mono = {
  fontFamily: fonts.mono,
  fontSize: 11,
  letterSpacing: tracking(11, 0.12),
  textTransform: 'uppercase',
  color: colors.paper,
  textDecorationLine: 'none',
} as const;
// One style object, not an array: expo-router's Link writes web styles straight to the <a>.
const linkStyle = { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.paper, textDecorationLine: 'none' } as const;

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

/** Ink footer: `full` on the home page, `compact` (one row) everywhere else. */
export function SiteFooter({ variant = 'compact' }: { variant?: 'full' | 'compact' }) {
  const { t } = useTranslation();
  const bottom = `CAM 9B · ${t('common.clubName')}`;

  if (variant === 'compact') {
    return (
      <SectionContainer style={{ backgroundColor: colors.ink }} innerStyle={{ paddingVertical: 28, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, flexShrink: 1 }}>
          <Logo size={44} onDark />
          <Text style={{ ...mono, flexShrink: 1 }}>{bottom}</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 24 }}>
          <Link href="/privacitat" style={mono}>
            {t('public.privacyLink')}
          </Link>
          <InstagramLink url={INSTAGRAM_URL} handle="cam9barris" size={20} color={colors.paper} />
        </View>
      </SectionContainer>
    );
  }

  return (
    <SectionContainer style={{ backgroundColor: colors.ink }} innerStyle={{ paddingTop: 64, paddingBottom: 28, gap: 56 }}>
      <Grid gap={40}>
        <Cell basis={200} span={2} style={{ gap: 18, maxWidth: 380 }}>
          <Logo size={84} onDark label="CAM 9B" />
          <ClubName />
        </Cell>
        <Cell basis={200} style={{ gap: 12 }}>
          <MonoLabel tone="mustardLight" size={11} style={{ marginBottom: 4 }}>
            {t('public.footerClub')}
          </MonoLabel>
          <Anchor to="qui-som" label={t('nav.about')} />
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
        <Cell basis={200} style={{ gap: 12 }}>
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
        <Link href="/privacitat" style={mono}>
          {t('public.privacyLink')}
        </Link>
      </View>
    </SectionContainer>
  );
}
