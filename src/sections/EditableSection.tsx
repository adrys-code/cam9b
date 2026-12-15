import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useViewportWidth } from '@/public/useWide';
import { clamp, colors, fonts, radius, sections, tracking } from '@/theme/tokens';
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
 * Admins in edit mode get a dashed outline and an EDITAR button that opens the drawer.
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

  useEffect(() => register(), [register]);
  useEffect(() => {
    if (seen.current === row) return;
    seen.current = row;
    opacity.setValue(0);
    Animated.timing(opacity, { toValue: 1, duration: 240, useNativeDriver: false }).start();
  }, [row, opacity]);

  const name = t(sectionNameKey(address));
  const active = draft?.address === address;
  return (
    <Animated.View testID={`section:${address}`} style={{ opacity }}>
      {editing ? (
        <>
          {/* Drawn over the band (an outline would hide under a photo background). */}
          <View pointerEvents="none" style={[styles.frame, c.bg === 'mustard' ? styles.frameOnMustard : null, active ? styles.frameActive : null]} />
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
  edit: {
    position: 'absolute',
    top: 12,
    right: 12,
    zIndex: 5,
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
