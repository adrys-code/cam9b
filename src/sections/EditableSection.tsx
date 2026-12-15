import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { usePathname } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useViewportWidth } from '@/public/useWide';
import { clamp, colors, fonts, layout, radius, sections, tracking } from '@/theme/tokens';
import { useSectionEditing } from './editContext';
import { footerGap, resolveSection, savePayload, valueOf, type ResolvedSection } from './model';
import { defaultsOf, sectionNameKey, type SectionAddress } from './registry';
import { useSectionRow } from './store';

/** The resolved content of a section: saved row over today's defaults, or the admin's live draft. */
export function useSectionContent(address: SectionAddress): ResolvedSection {
  const { i18n } = useTranslation();
  const lang = i18n.language === 'es' ? 'es' : 'ca';
  const row = useSectionRow(address);
  const { editing, draft } = useSectionEditing();
  const defaults = useMemo(() => defaultsOf(address), [address]);
  const live = editing && draft?.address === address ? draft.value : null;
  return live ? resolveSection(defaults, { address, ...savePayload(defaults, live) }, lang) : resolveSection(defaults, row, lang);
}

/**
 * One editable section: renders `children(content)` with the resolved content. When the saved
 * content arrives after the first paint (cache or fetch) the block fades in instead of jumping.
 * Admins in edit mode get a dashed outline and, in a strip above the section (so it never covers
 * its content), the section's name and an EDITAR button that opens the drawer.
 * `last`: the section right above the ink footer; an ink or photo background gets a paper gap.
 */
export function EditableSection({ address, last = false, children }: { address: SectionAddress; last?: boolean; children: (c: ResolvedSection) => ReactNode }) {
  const { t } = useTranslation();
  const width = useViewportWidth();
  const c = useSectionContent(address);
  const row = useSectionRow(address);
  const { editing, draft, open, register } = useSectionEditing();
  const [opacity] = useState(() => new Animated.Value(1));
  const seen = useRef(row);

  // The screen's own path, frozen at mount: the Stack keeps earlier screens mounted on web and
  // `usePathname` follows the URL, so a hidden screen's sections must not count for the new page.
  const pathname = usePathname();
  const [path] = useState(pathname);
  useEffect(() => register(path), [register, path]);
  useEffect(() => {
    if (seen.current === row) return;
    seen.current = row;
    opacity.setValue(0);
    Animated.timing(opacity, { toValue: 1, duration: 240, useNativeDriver: false }).start();
  }, [row, opacity]);

  const name = t(sectionNameKey(address));
  const gutter = clamp(layout.gutter[0], layout.gutter[1], layout.gutter[2], width);
  const active = draft?.address === address;
  return (
    <Animated.View testID={`section:${address}`} style={{ opacity }}>
      {editing ? (
        <>
          {/* Drawn over the band (an outline would hide under a photo background). */}
          <View pointerEvents="none" style={[styles.frame, c.bg === 'mustard' ? styles.frameOnMustard : null, active ? styles.frameActive : null]} />
          {/* A strip of its own above the section, never over its content (the hero's logo, a header). */}
          <View testID="section-edit-strip" style={styles.strip}>
            <View style={[styles.stripInner, { paddingHorizontal: gutter }]}>
              <Text numberOfLines={1} style={styles.stripName}>
                {name}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('sections.editLabel', { name })}
                onPress={() => open({ address, value: valueOf(defaultsOf(address), row) })}
                style={({ pressed }) => [styles.edit, pressed && { opacity: 0.8 }]}
              >
                <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={colors.ink} strokeWidth={2} aria-hidden>
                  <Path d="M4 20h4L19 9l-4-4L4 16z" />
                </Svg>
                <Text style={styles.editText}>{t('sections.edit')}</Text>
              </Pressable>
            </View>
          </View>
        </>
      ) : null}
      {children(c)}
      {footerGap(c.bg, last) ? (
        <View testID="section-footer-gap" style={{ height: clamp(sections.footerGap[0], sections.footerGap[1], sections.footerGap[2], width), backgroundColor: colors.paper }} />
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  frame: { ...StyleSheet.absoluteFill, zIndex: 4, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.mustard },
  // Mustard on mustard would not show.
  frameOnMustard: { borderColor: colors.ink },
  frameActive: { borderWidth: 3, borderStyle: 'solid' },
  strip: { backgroundColor: colors.paperRaised, borderBottomWidth: 1, borderBottomColor: colors.ink },
  stripInner: {
    width: '100%',
    maxWidth: layout.maxWidth,
    alignSelf: 'center',
    minHeight: 56,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  stripName: { flexShrink: 1, fontFamily: fonts.mono, fontSize: 12, letterSpacing: tracking(12, 0.12), textTransform: 'uppercase', color: colors.ink },
  edit: {
    minHeight: 44,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: radius.control,
    backgroundColor: colors.mustard,
  },
  editText: { fontFamily: fonts.monoMedium, fontSize: 12, letterSpacing: tracking(12, 0.12), textTransform: 'uppercase', color: colors.ink },
});
