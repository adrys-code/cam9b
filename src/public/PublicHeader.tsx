import { Link, router, usePathname, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useRef, useState, useSyncExternalStore } from 'react';
import { Image, Modal, Platform, Pressable, StyleSheet, Text, View, type TextStyle, type ViewProps } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { type Language } from '@/i18n';
import { avatarUrl, initialsFor } from '@/profile/avatarUrl';
import { CartButton } from '@/shop/CartDrawer';
import { colors, fonts, radius, space, tracking } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { SectionContainer } from '@/ui/Section';
import { StatusBarInset } from '@/ui/StatusBarInset';
import { Logo } from './Logo';
import { measureTop, type ViewNode } from './measureTop';
import { headerLayout } from './headerLayout';
import { goToSection, HASH_EVENT, isPlainClick } from './sectionLink';
import { useViewportWidth } from './useWide';

export { HEADER_ONE_ROW } from './headerLayout';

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

/** The page's `#hash` on the web, kept current as anchor links change it ('' in the app). */
const readHash = () => (Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.hash : '');
function subscribeHash(onChange: () => void): () => void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return () => undefined;
  window.addEventListener('hashchange', onChange);
  window.addEventListener('popstate', onChange);
  window.addEventListener(HASH_EVENT, onChange);
  return () => {
    window.removeEventListener('hashchange', onChange);
    window.removeEventListener('popstate', onChange);
    window.removeEventListener(HASH_EVENT, onChange);
  };
}
const useLocationHash = () => useSyncExternalStore(subscribeHash, readHash, () => '');

type Click = { button?: number; metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean; altKey?: boolean; preventDefault?: () => void };

function Anchor({ to, label, active, pathname }: { to: string; label: string; active: boolean; pathname: string }) {
  // Home page sections; from another page they go back to the home page at that section. A real
  // href for Ctrl/Cmd-click and middle-click (new tab); a plain click stays in the app (no reload).
  const onPress = (e?: Click) => {
    if (!isPlainClick(e)) return;
    e?.preventDefault?.();
    goToSection(to, pathname);
  };
  return (
    <Text style={navStyle(active)} {...({ href: `/#${to}`, onPress } as object)} accessibilityRole="link">
      {label}
    </Text>
  );
}

/** Pointer hover only: a tap on a touch screen also fires pointerenter, which would fight onPress. */
const isMouse = (e?: { nativeEvent?: { pointerType?: string } }) => (e?.nativeEvent?.pointerType ?? 'mouse') === 'mouse';

/**
 * Signed-in account control: a round avatar (photo, or initials on ink) that opens a small menu with
 * Perfil, Les meves comandes (Botiga orders), Admin (admins only) and Tancar sessió — on mouse hover (web) or on tap/click/keyboard (everywhere).
 * Only rendered once auth has hydrated (role !== 'anon'), so the static HTML still shows Entrar.
 */
function HeaderAvatar() {
  const { t } = useTranslation();
  const { role, profile, session, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const email = session?.user?.email ?? null;
  const name = profile?.full_name?.trim() || email || '';
  const url = avatarUrl(profile?.avatar_path ?? null);
  const hover = {
    onPointerEnter: (e?: { nativeEvent?: { pointerType?: string } }) => isMouse(e) && setOpen(true),
    onPointerLeave: (e?: { nativeEvent?: { pointerType?: string } }) => isMouse(e) && setOpen(false),
  } as unknown as ViewProps;
  const keys = {
    onKeyDown: (e: { key?: string; nativeEvent?: { key?: string } }) => {
      if ((e.key ?? e.nativeEvent?.key) === 'Escape') setOpen(false);
    },
  } as unknown as ViewProps;
  return (
    <View testID="header-account" style={styles.account} {...hover} {...keys}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={name ? t('nav.profileOf', { name }) : t('nav.profile')}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((v) => !v)}
        style={styles.avatarHit}
      >
        <View style={styles.avatar}>
        {url ? (
          <Image testID="header-avatar-photo" source={{ uri: url }} style={styles.avatarPhoto} resizeMode="cover" accessibilityIgnoresInvertColors />
        ) : (
          <Text style={styles.avatarInitials}>{initialsFor(profile?.full_name, email) || '?'}</Text>
        )}
        </View>
      </Pressable>
      {open ? (
        <View testID="header-menu" accessibilityRole="menu" style={styles.menu}>
          <View style={styles.menuBox}>
            <Link href="/profile" asChild>
              <Pressable accessibilityRole="menuitem" onPress={() => setOpen(false)} style={styles.menuItem}>
                <Text style={styles.menuText}>{t('nav.profile')}</Text>
              </Pressable>
            </Link>
            <Link href="/profile?tab=comandes" asChild>
              <Pressable accessibilityRole="menuitem" onPress={() => setOpen(false)} style={styles.menuItem}>
                <Text style={styles.menuText}>{t('nav.myOrders')}</Text>
              </Pressable>
            </Link>
            {role === 'admin' ? (
              <Link href="/admin" asChild>
                <Pressable accessibilityRole="menuitem" onPress={() => setOpen(false)} style={styles.menuItem}>
                  <Text style={styles.menuText}>{t('nav.admin')}</Text>
                </Pressable>
              </Link>
            ) : null}
            <Pressable
              accessibilityRole="menuitem"
              onPress={async () => {
                setOpen(false);
                await signOut();
                router.replace('/');
              }}
              style={styles.menuItemLast}
            >
              <Text style={styles.menuText}>{t('nav.logout')}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

type NavItem = { key: string; label: string; href?: string; anchor?: string };

/** A page link is current under its path; «On som» while the home page shows its section (#on-som). */
export function navActive(item: NavItem, pathname: string, hash: string): boolean {
  if (item.anchor) return pathname === '/' && hash === `#${item.anchor}`;
  return !!item.href && pathname.startsWith(item.href);
}

/** `withAnchors`: the «On som» link jumps to a section of the home page, which only the web can do. */
export function navItems(role: string, t: (k: string) => string, withAnchors: boolean): NavItem[] {
  const items: NavItem[] = [{ key: 'about', label: t('nav.about'), href: '/qui-som' }];
  items.push(
    { key: 'calendar', label: t('nav.calendar'), href: '/calendari' },
    { key: 'outings', label: t('nav.outings'), href: '/sortides' },
    { key: 'events', label: t('nav.events'), href: '/esdeveniments' },
  );
  if (role === 'member' || role === 'admin') items.push({ key: 'material', label: t('nav.material'), href: '/material' });
  // The shop is open to everyone (buying needs an account, browsing does not).
  items.push({ key: 'shop', label: t('nav.shop'), href: '/botiga' });
  if (withAnchors) items.push({ key: 'location', label: t('nav.location'), anchor: 'on-som' });
  return items;
}

/** The three-bar button that opens the menu panel on phones and tablets. */
function MenuButton({ open, onPress }: { open: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  return (
    <Pressable
      testID="header-menu-button"
      accessibilityRole="button"
      accessibilityLabel={open ? t('nav.menuClose') : t('nav.menuOpen')}
      accessibilityState={{ expanded: open }}
      onPress={onPress}
      style={styles.burger}
    >
      {open ? (
        <Text style={styles.burgerClose} aria-hidden>
          ×
        </Text>
      ) : (
        <View style={styles.burgerBars} aria-hidden>
          <View style={styles.burgerBar} />
          <View style={styles.burgerBar} />
          <View style={styles.burgerBar} />
        </View>
      )}
    </Pressable>
  );
}

/**
 * Sticky paper header: logo + CAM 9B, the menu, CA/ES, Entrar or the profile avatar, and the CTA.
 * From HEADER_ONE_ROW the links sit in the bar. Narrower, the bar keeps one row (logo, language
 * switch, avatar or CTA) and the links open from a menu button in a panel, so the header has the
 * same height for every role and never wraps (see `headerLayout`).
 */
export function PublicHeader() {
  const { t, i18n } = useTranslation();
  const { role, changeLanguage } = useAuth();
  const width = useViewportWidth();
  const pathname = usePathname() ?? '';
  // The panel remembers the page it was opened on: any navigation closes it (links also close it on
  // press, since a link to the current page keeps the path).
  const [menuOpenAt, setMenuOpenAt] = useState<string | null>(null);
  const menuOpen = menuOpenAt === pathname;
  const lang = (i18n.language === 'es' ? 'es' : 'ca') as Language;
  const member = role === 'member' || role === 'admin';
  const signedIn = role !== 'anon';
  const bar = headerLayout(width, signedIn);
  const compact = bar.nav === 'burger';

  const close = () => setMenuOpenAt(null);
  // The panel drops from the header's own row: whatever sits above it (status bar, edit bar, the
  // ink band) stays in view. Measured on open, since those bars come and go.
  const headerRef = useRef<ViewNode>(null);
  const [menuTop, setMenuTop] = useState(0);
  const measureHeader = () => measureTop(headerRef.current, setMenuTop);
  const toggleMenu = () => {
    if (menuOpen) return close();
    measureHeader();
    setMenuOpenAt(pathname);
  };

  const hash = useLocationHash();
  const navLinks = (
    <View testID="site-nav" style={styles.nav}>
      {navItems(role, t, Platform.OS === 'web').map((item) =>
        item.anchor ? (
          <Anchor key={item.key} to={item.anchor} label={item.label} active={navActive(item, pathname, hash)} pathname={pathname} />
        ) : (
          <Link key={item.key} href={item.href as Href} style={navStyle(navActive(item, pathname, hash))}>
            {item.label}
          </Link>
        ),
      )}
    </View>
  );

  const ctaLabel = member ? t('nav.create') : t('public.ctaJoin');
  // A phone bar fits the short wording ("Fes-te soci") beside the language switch and the menu button.
  const barCtaLabel = member || bar.wordmark ? ctaLabel : t('public.ctaJoinShort');
  const ctaGo = () => {
    close();
    router.push(member ? '/events/new' : role === 'anon' ? '/register?join=1' : '/membership');
  };
  const cta = <Button label={barCtaLabel} variant={member ? 'outline' : 'accent'} compact onPress={ctaGo} style={compact ? styles.barCta : undefined} />;

  const langs = (
    <View style={styles.langs} accessibilityRole="radiogroup" accessibilityLabel={t('common.language')}>
      {(['ca', 'es'] as const).map((l) => (
        <Pressable
          key={l}
          accessibilityRole="radio"
          accessibilityLabel={t(`common.languages.${l}`)}
          accessibilityState={{ checked: lang === l }}
          onPress={() => changeLanguage(l)}
          style={StyleSheet.flatten([lang === l ? styles.langOn : styles.lang, compact && styles.langTall])}
        >
          <Text style={[styles.langText, lang === l && styles.langTextOn]}>{l.toUpperCase()}</Text>
        </Pressable>
      ))}
    </View>
  );

  return (
    <SectionContainer ref={headerRef} onLayout={measureHeader} style={styles.band} innerStyle={compact ? styles.innerCompact : styles.inner}>
      <View testID="header-top" style={compact ? styles.topCompact : styles.top}>
        <Link href="/" asChild>
          <Pressable accessibilityRole="link" accessibilityLabel={t('public.wordmark')} style={styles.brand}>
            <Logo size={compact ? 40 : 48} label="CAM 9B" />
            {bar.wordmark ? <Text style={styles.wordmark}>{t('common.appName')}</Text> : null}
          </Pressable>
        </Link>
        {compact ? null : navLinks}
        <View style={compact ? styles.rightCompact : styles.right}>
          {langs}
          {/* Only signed-in people can buy, so only they get a cart. */}
          {signedIn ? <CartButton /> : null}
          {signedIn ? (
            <HeaderAvatar />
          ) : bar.login ? (
            <Button label={t('nav.login')} variant="ghost" compact onPress={() => router.push('/login')} style={styles.textButton} />
          ) : null}
          {bar.cta ? cta : null}
          {compact ? <MenuButton open={menuOpen} onPress={toggleMenu} /> : null}
        </View>
      </View>
      {compact ? (
        <Modal visible={menuOpen} transparent animationType="none" onRequestClose={close}>
          <View style={styles.layer}>
            {menuTop > 0 ? (
              // The bars above the header stay uncovered; a tap there closes the menu.
              <Pressable testID="header-menu-above" accessibilityLabel={t('nav.menuClose')} focusable={false} onPress={close} style={{ height: menuTop }} />
            ) : null}
            <View style={styles.layer}>
              <Pressable accessibilityLabel={t('nav.menuClose')} focusable={false} onPress={close} style={StyleSheet.flatten([StyleSheet.absoluteFill, styles.scrim])} />
              <View testID="header-menu-panel" accessibilityViewIsModal style={styles.panel}>
                {/* A Modal draws over the whole screen in the app: with nothing above the header, keep the panel below the status bar. */}
                {menuTop > 0 ? null : <StatusBarInset />}
                <SectionContainer innerStyle={styles.innerCompact}>
                  <View style={styles.top}>
                    <Link href="/" asChild>
                      <Pressable accessibilityRole="link" accessibilityLabel={t('public.wordmark')} onPress={close} style={styles.brand}>
                        <Logo size={40} label="CAM 9B" />
                        <Text style={styles.wordmark}>{t('common.appName')}</Text>
                      </Pressable>
                    </Link>
                    <MenuButton open onPress={close} />
                  </View>
                </SectionContainer>
                <SectionContainer innerStyle={styles.panelInner}>
                  <View testID="site-nav" accessibilityRole="menu" style={styles.panelNav}>
                    {navItems(role, t, Platform.OS === 'web').map((item) => {
                      const active = navActive(item, pathname, hash);
                      if (item.anchor) {
                        // A home section (web only): scrolls there on the home page, or goes home in the app and lands on it.
                        const to = item.anchor;
                        return (
                          <Pressable
                            key={item.key}
                            accessibilityRole="menuitem"
                            onPress={() => {
                              close();
                              goToSection(to, pathname);
                            }}
                            style={StyleSheet.flatten([styles.panelItem, active && styles.panelItemOn])}
                          >
                            <Text style={StyleSheet.flatten([styles.panelText, active && styles.panelTextOn])}>{item.label}</Text>
                          </Pressable>
                        );
                      }
                      const href = item.href as Href;
                      return (
                        <Link key={item.key} href={href} asChild>
                          <Pressable accessibilityRole="menuitem" onPress={close} style={StyleSheet.flatten([styles.panelItem, active && styles.panelItemOn])}>
                            <Text style={StyleSheet.flatten([styles.panelText, active && styles.panelTextOn])}>{item.label}</Text>
                          </Pressable>
                        </Link>
                      );
                    })}
                  </View>
                  {!signedIn && !bar.login ? (
                    <Button
                      label={t('nav.login')}
                      variant="outline"
                      onPress={() => {
                        close();
                        router.push('/login');
                      }}
                    />
                  ) : null}
                  {bar.cta ? null : <Button label={ctaLabel} variant={member ? 'outline' : 'accent'} onPress={ctaGo} />}
                </SectionContainer>
              </View>
            </View>
          </View>
        </Modal>
      ) : null}
    </SectionContainer>
  );
}

/** Avatar diameter: between the 32 px language pills and the 40 px compact buttons. */
const AVATAR = 36;
/** The avatar's touch target: 44 px square around the 36 px circle. */
const AVATAR_HIT = 44;
/** Menu button and compact language pills: 44 px tap targets. */
const TAP = 44;

const styles = StyleSheet.create({
  // Positioned with a z-index so the avatar menu always paints over the page below the header.
  band: { backgroundColor: colors.paper, borderBottomWidth: 1, borderBottomColor: colors.ink, position: 'relative', zIndex: 10 },
  inner: { paddingVertical: 10, gap: 8 },
  innerCompact: { paddingVertical: 8 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 20 },
  topCompact: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: TAP, minWidth: TAP, flexShrink: 0 },
  wordmark: { fontFamily: fonts.condensed, fontSize: 20, lineHeight: 22, letterSpacing: 0.4, textTransform: 'uppercase', color: colors.ink },
  nav: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 28, rowGap: 4, flexShrink: 1 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 0 },
  rightCompact: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 },
  langs: { flexDirection: 'row', gap: 2, borderWidth: 1, borderColor: colors.ink, borderRadius: radius.pill, padding: 2 },
  lang: { minHeight: 32, minWidth: 36, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  langOn: { minHeight: 32, minWidth: 36, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.ink },
  langTall: { minHeight: 38, minWidth: 38, paddingHorizontal: 8 },
  langText: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: tracking(12, 0.12), color: colors.ink },
  langTextOn: { color: colors.paper },
  textButton: { paddingHorizontal: 6, minHeight: 40 },
  barCta: { minHeight: TAP, paddingHorizontal: 12 },
  burger: {
    width: TAP,
    height: TAP,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  burgerBars: { width: 18, gap: 4 },
  burgerBar: { height: 2, backgroundColor: colors.ink },
  burgerClose: { fontFamily: fonts.mono, fontSize: 24, lineHeight: 26, color: colors.ink },
  // Menu panel: drops from the top edge over a scrim; only its free (bottom) corners round.
  layer: { flex: 1, justifyContent: 'flex-start' },
  scrim: { backgroundColor: colors.scrim },
  panel: {
    width: '100%',
    backgroundColor: colors.paper,
    borderBottomWidth: 1,
    borderColor: colors.ink,
    borderBottomLeftRadius: radius.panel,
    borderBottomRightRadius: radius.panel,
  },
  panelInner: { paddingTop: space.sm, paddingBottom: space.lg, gap: space.md },
  panelNav: { borderTopWidth: 1, borderTopColor: colors.ink },
  panelItem: { minHeight: 52, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: colors.hairline, borderLeftWidth: 3, borderLeftColor: 'transparent', paddingLeft: space.sm },
  panelItemOn: { borderLeftColor: colors.mustard },
  panelText: { fontFamily: fonts.mono, fontSize: 14, letterSpacing: tracking(14, 0.12), textTransform: 'uppercase', color: colors.ink },
  panelTextOn: { fontFamily: fonts.monoMedium },
  // 44 px target around the 36 px circle; the negative margin keeps the 36 px footprint in the bar.
  avatarHit: { width: AVATAR_HIT, height: AVATAR_HIT, margin: (AVATAR - AVATAR_HIT) / 2, alignItems: 'center', justifyContent: 'center' },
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
  // The menu hangs from the avatar; paddingTop bridges the gap so the pointer never "leaves" on the way down.
  account: { position: 'relative', zIndex: 20 },
  menu: {
    position: 'absolute',
    top: AVATAR,
    right: 0,
    paddingTop: 8,
    zIndex: 30,
  },
  // One rounded bordered box, as wide as its longest item (never narrower than 200); items split by hairlines.
  menuBox: { minWidth: 200, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.ink, borderRadius: radius.panel, overflow: 'hidden' },
  menuItem: { minHeight: TAP, justifyContent: 'center', paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: colors.hairline },
  menuItemLast: { minHeight: TAP, justifyContent: 'center', paddingVertical: 12, paddingHorizontal: 16 },
  menuText: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: tracking(12, 0.12), textTransform: 'uppercase', color: colors.ink, ...(Platform.OS === 'web' ? ({ whiteSpace: 'nowrap' } as object) : null) },
  avatarInitials: { fontFamily: fonts.monoMedium, fontSize: 13, letterSpacing: tracking(13, 0.06), color: colors.paper, textTransform: 'uppercase' },
});
