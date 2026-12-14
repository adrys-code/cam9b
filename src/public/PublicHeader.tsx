import { Link, router, usePathname, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Image, Platform, Pressable, StyleSheet, Text, View, type TextStyle } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { type Language } from '@/i18n';
import { avatarUrl, initialsFor } from '@/profile/avatarUrl';
import { colors, fonts, radius, tracking } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { SectionContainer } from '@/ui/Section';
import { Logo } from './Logo';
import { useWide } from './useWide';

/** Below this width the links go on their own full-width row (phones and small tablets). */
export const HEADER_ONE_ROW = 1180;

const navText: TextStyle = {
  fontFamily: fonts.mono,
  fontSize: 12,
  lineHeight: 18,
  letterSpacing: tracking(12, 0.12),
  textTransform: 'uppercase',
  color: colors.ink,
  textDecorationLine: 'none',
  paddingVertical: 6,
  borderBottomWidth: 2,
};

// One style object per link, never an array: expo-router's Link writes web styles straight to the <a>.
const navStyle = (active: boolean): TextStyle => ({ ...navText, borderBottomColor: active ? colors.mustard : 'transparent' });

function Anchor({ to, label }: { to: string; label: string }) {
  // Home page sections; from another page they go back to the home page at that section.
  return (
    <Text style={navStyle(false)} {...({ href: `/#${to}` } as object)} accessibilityRole="link">
      {label}
    </Text>
  );
}

/**
 * Signed-in account control: a round avatar (photo, or initials on ink) linking to the profile.
 * Only rendered once auth has hydrated (role !== 'anon'), so the static HTML still shows Entrar.
 * The browser's own focus ring shows on keyboard focus, as on the other header controls.
 */
function HeaderAvatar() {
  const { t } = useTranslation();
  const { profile, session } = useAuth();
  const email = session?.user?.email ?? null;
  const name = profile?.full_name?.trim() || email || '';
  const url = avatarUrl(profile?.avatar_path ?? null);
  return (
    <Link href="/profile" asChild>
      <Pressable accessibilityRole="link" accessibilityLabel={name ? t('nav.profileOf', { name }) : t('nav.profile')} style={styles.avatar}>
        {url ? (
          <Image testID="header-avatar-photo" source={{ uri: url }} style={styles.avatarPhoto} resizeMode="cover" accessibilityIgnoresInvertColors />
        ) : (
          <Text style={styles.avatarInitials}>{initialsFor(profile?.full_name, email) || '?'}</Text>
        )}
      </Pressable>
    </Link>
  );
}

type NavItem = { key: string; label: string; href?: string; anchor?: string };

export function navItems(role: string, t: (k: string) => string, withAnchors: boolean): NavItem[] {
  const items: NavItem[] = [];
  if (withAnchors) items.push({ key: 'about', label: t('nav.about'), anchor: 'qui-som' });
  items.push(
    { key: 'calendar', label: t('nav.calendar'), href: '/calendari' },
    { key: 'outings', label: t('nav.outings'), href: '/sortides' },
    { key: 'events', label: t('nav.events'), href: '/esdeveniments' },
  );
  if (role === 'member' || role === 'admin') items.push({ key: 'material', label: t('nav.material'), href: '/material' });
  if (role === 'admin') items.push({ key: 'admin', label: t('nav.admin'), href: '/admin' });
  if (withAnchors) items.push({ key: 'location', label: t('nav.location'), anchor: 'on-som' });
  return items;
}

/**
 * Sticky paper header: logo + CAM 9B, the menu, CA/ES, Entrar or the profile avatar, and the CTA.
 * On phones the menu takes its own full-width row so nothing overlaps the language switch.
 */
export function PublicHeader() {
  const { t, i18n } = useTranslation();
  const { role, changeLanguage } = useAuth();
  const oneRow = useWide(HEADER_ONE_ROW);
  const wide = useWide();
  const pathname = usePathname() ?? '';
  const lang = (i18n.language === 'es' ? 'es' : 'ca') as Language;
  const member = role === 'member' || role === 'admin';
  const items = navItems(role, t, wide && Platform.OS === 'web');

  const nav = (
    <View testID="site-nav" style={oneRow ? styles.nav : styles.navFull}>
      {items.map((item) =>
        item.anchor ? (
          <Anchor key={item.key} to={item.anchor} label={item.label} />
        ) : (
          <Link key={item.key} href={item.href as Href} style={navStyle(pathname.startsWith(item.href ?? '-'))}>
            {item.label}
          </Link>
        ),
      )}
    </View>
  );

  const cta = member ? (
    <Button label={t('nav.create')} variant="outline" compact onPress={() => router.push('/events/new')} />
  ) : (
    <Button label={t('public.ctaJoin')} variant="accent" compact onPress={() => router.push(role === 'anon' ? '/register' : '/membership')} />
  );

  return (
    <SectionContainer style={styles.band} innerStyle={styles.inner}>
      <View testID="header-top" style={styles.top}>
        <Link href="/" asChild>
          <Pressable accessibilityRole="link" accessibilityLabel={t('public.wordmark')} style={styles.brand}>
            <Logo size={48} label="CAM 9B" />
            <Text style={styles.wordmark}>{t('common.appName')}</Text>
          </Pressable>
        </Link>
        {oneRow ? nav : null}
        <View style={styles.right}>
          <View style={styles.langs} accessibilityRole="radiogroup" accessibilityLabel={t('common.language')}>
            {(['ca', 'es'] as const).map((l) => (
              <Pressable
                key={l}
                accessibilityRole="radio"
                accessibilityLabel={t(`common.languages.${l}`)}
                accessibilityState={{ checked: lang === l }}
                onPress={() => changeLanguage(l)}
                style={lang === l ? styles.langOn : styles.lang}
              >
                <Text style={[styles.langText, lang === l && styles.langTextOn]}>{l.toUpperCase()}</Text>
              </Pressable>
            ))}
          </View>
          {role === 'anon' ? (
            <Button label={t('nav.login')} variant="ghost" compact onPress={() => router.push('/login')} style={styles.textButton} />
          ) : (
            <HeaderAvatar />
          )}
          {wide ? cta : null}
        </View>
      </View>
      {oneRow ? null : (
        <View style={styles.bottom}>
          {nav}
          {wide ? null : <View style={styles.ctaRow}>{cta}</View>}
        </View>
      )}
    </SectionContainer>
  );
}

/** Avatar diameter: between the 32 px language pills and the 40 px compact buttons. */
const AVATAR = 36;

const styles = StyleSheet.create({
  band: { backgroundColor: colors.paper, borderBottomWidth: 1, borderBottomColor: colors.ink },
  inner: { paddingVertical: 10, gap: 8 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 20 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  wordmark: { fontFamily: fonts.condensed, fontSize: 20, lineHeight: 22, letterSpacing: 0.4, textTransform: 'uppercase', color: colors.ink },
  nav: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 28, rowGap: 4, flexShrink: 1 },
  navFull: { width: '100%', flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 20, rowGap: 2 },
  bottom: { gap: 8, paddingBottom: 2 },
  ctaRow: { flexDirection: 'row' },
  right: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 0 },
  langs: { flexDirection: 'row', gap: 2, borderWidth: 1, borderColor: colors.ink, borderRadius: radius.pill, padding: 2 },
  lang: { minHeight: 32, minWidth: 36, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  langOn: { minHeight: 32, minWidth: 36, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.ink },
  langText: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: tracking(12, 0.12), color: colors.ink },
  langTextOn: { color: colors.paper },
  textButton: { paddingHorizontal: 6, minHeight: 40 },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarPhoto: { width: AVATAR, height: AVATAR },
  avatarInitials: { fontFamily: fonts.monoMedium, fontSize: 13, letterSpacing: tracking(13, 0.06), color: colors.paper, textTransform: 'uppercase' },
});
