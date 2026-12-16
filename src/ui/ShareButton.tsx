import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { copyLink, openWhatsappShare, shareLink, type ShareContent } from '@/events/share';
import { colors, fonts, radius, space, tracking } from '@/theme/tokens';
import { InstagramGlyph } from '@/ui/InstagramLink';
import { shareToInstagram } from '@/ui/instagramShare';
import { MonoLabel } from '@/ui/MonoLabel';

const COPIED_MS = 2500;
const INSTAGRAM_INBOX = 'https://www.instagram.com/direct/inbox/';

type Props = {
  content: ShareContent;
  /** The heading over the buttons. Defaults to «Comparteix» / «Compartir». */
  label?: string;
};

/** The WhatsApp glyph (speech bubble with a phone), in one colour. */
export function WhatsappGlyph({ size = 20, color = colors.ink }: { size?: number; color?: string }) {
  return (
    <Svg testID="whatsapp-glyph" width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path
        fill={color}
        d="M12 2.2A9.8 9.8 0 0 0 3.6 17l-1.3 4.8 4.9-1.3A9.8 9.8 0 1 0 12 2.2Zm0 17.9c-1.5 0-3-.4-4.2-1.2l-.3-.2-2.9.8.8-2.8-.2-.3A8.1 8.1 0 1 1 12 20.1Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.6 6.6 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.6.3-.2.2-.8.8-.8 2s.8 2.3 1 2.5c.1.2 1.6 2.5 4 3.5 1.5.6 2 .7 2.8.6.4-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2l-.5-.3Z"
      />
    </Svg>
  );
}

/** The system "share" glyph: an arrow out of a tray. */
function MoreGlyph({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <Path d="M12 3v12" />
      <Path d="m7 8 5-5 5 5" />
      <Path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
    </Svg>
  );
}

/** A chain link, for "copy link" on a desktop browser. */
function LinkGlyph({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" aria-hidden>
      <Path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1" />
      <Path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" />
    </Svg>
  );
}

/** An outlined pill with an icon, and its text when there is room for it. */
function IconButton({ label, text, icon, onPress, square }: { label: string; text?: string; icon: (color: string) => ReactNode; onPress: () => void; square?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={(state) => {
        const hovered = (state as { hovered?: boolean }).hovered;
        return [styles.btn, square ? styles.square : styles.wide, hovered && styles.hovered, state.pressed && styles.pressed];
      }}
    >
      {(state) => {
        const color = (state as { hovered?: boolean }).hovered ? colors.paper : colors.ink;
        return (
          <>
            {icon(color)}
            {text ? <Text style={[styles.text, { color }]}>{text}</Text> : null}
          </>
        );
      }}
    </Pressable>
  );
}

const canWebShare = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function';

/** A phone or tablet browser: its share sheet lists the installed apps, Instagram included. */
function isPhoneBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent ?? '';
  // iPadOS says "Macintosh": only its touch screen tells it apart from a Mac.
  return /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints ?? 0) > 1);
}

/**
 * Share a page: WhatsApp (the whole message, link included), Instagram and the system share sheet.
 * Instagram: the Android app opens Instagram Direct with the message; elsewhere Instagram takes no
 * text from outside, so a phone (or the iOS app) opens the system sheet, where Instagram is, and a
 * computer copies the link and opens Instagram (a Mac's share sheet has no Instagram). On a desktop
 * browser without Web Share the last button copies the link.
 */
export function ShareButton({ content, label }: Props) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sheet = Platform.OS !== 'web' || canWebShare();

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const say = (message: string) => {
    setCopied(message);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(null), COPIED_MS);
  };

  // shareLink first thing: the browser's share sheet only opens during the press itself.
  const openSheet = () => void shareLink(content).catch(() => undefined);

  const onCopy = async () => {
    if (await copyLink(content.url)) say(t('share.copied'));
  };

  const onInstagram = async () => {
    if (Platform.OS !== 'web') {
      if (!(await shareToInstagram(content.text))) openSheet();
      return;
    }
    // A phone's share sheet first thing in the press: browsers only open it during the gesture.
    if (isPhoneBrowser() && canWebShare()) return openSheet();
    // Both start during the click: Safari blocks a new tab opened after an await.
    const copying = copyLink(content.url);
    void Linking.openURL(INSTAGRAM_INBOX).catch(() => undefined);
    if (await copying) say(t('share.instagramCopied'));
  };

  return (
    <View style={styles.wrap}>
      <MonoLabel size={11}>{label ?? t('share.button')}</MonoLabel>
      <View style={styles.row}>
        <IconButton
          label={t('share.whatsapp')}
          text={t('share.whatsapp')}
          icon={(c) => <WhatsappGlyph color={c} />}
          onPress={() => void openWhatsappShare(content.text).catch(() => undefined)}
        />
        <IconButton label={t('share.instagram')} text={t('share.instagram')} icon={(c) => <InstagramGlyph size={20} color={c} />} onPress={() => void onInstagram()} />
        {sheet ? (
          <IconButton label={t('share.more')} icon={(c) => <MoreGlyph color={c} />} onPress={openSheet} square />
        ) : (
          <IconButton label={t('share.copyLink')} icon={(c) => <LinkGlyph color={c} />} onPress={() => void onCopy()} square />
        )}
      </View>
      {copied ? (
        <View accessibilityLiveRegion="polite" style={styles.copied}>
          <MonoLabel size={11} tone="muted">
            {copied}
          </MonoLabel>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  row: { flexDirection: 'row', gap: space.xs },
  btn: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: 'transparent',
  },
  wide: { flexGrow: 1, flexBasis: 0, minWidth: 0, paddingHorizontal: 10 },
  square: { width: 48, flexGrow: 0, flexShrink: 0 },
  hovered: { backgroundColor: colors.ink },
  pressed: { opacity: 0.85 },
  // The same label as Button: mono, uppercase.
  text: { fontFamily: fonts.monoMedium, fontSize: 12, letterSpacing: tracking(12, 0.1), textTransform: 'uppercase' },
  copied: { alignItems: 'center' },
});
