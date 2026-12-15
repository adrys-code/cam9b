import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';

import { contentPositionOf, pointFrom, type FocusPoint } from '@/events/coverFocus';
import { colors, radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { MonoLabel } from '@/ui/MonoLabel';
import { Notice } from '@/ui/Text';

/** Until the photo loads, the picker is a 4:3 box. */
const DEFAULT_ASPECT = 4 / 3;
const MARKER = 36;
/** Tallest the picker gets: a portrait photo narrows instead of filling the screen. */
const MAX_HEIGHT = 420;

/** The picker's copy; each one left out keeps the event-cover wording (`events.focus.*`). */
export type FocusPickerLabels = { title?: string; hint?: string; picker?: string; previewHero?: string; previewCard?: string };

/**
 * Sets a photo's important point: tap or drag on the whole photo, with live previews of the two
 * crops the site makes of it (wide, 4:3). `null` = the centre. Worded for event covers (page hero
 * and card) unless the caller passes `labels` (the section drawer: background and side photo).
 */
export function FocusPicker({
  uri,
  value,
  onChange,
  labels,
}: {
  uri: string;
  value: FocusPoint | null;
  onChange: (p: FocusPoint | null) => void;
  labels?: FocusPickerLabels;
}) {
  const { t } = useTranslation();
  const copy = {
    title: labels?.title ?? t('events.focus.title'),
    hint: labels?.hint ?? t('events.focus.hint'),
    picker: labels?.picker ?? t('events.focus.picker'),
    previewHero: labels?.previewHero ?? t('events.focus.previewHero'),
    previewCard: labels?.previewCard ?? t('events.focus.previewCard'),
  };
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [aspect, setAspect] = useState(DEFAULT_ASPECT);
  const point = value ?? { x: 50, y: 50 };
  const position = contentPositionOf(value);

  const onLayout = (e: LayoutChangeEvent) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height });
  const move = (e: GestureResponderEvent) => {
    const p = pointFrom(e.nativeEvent.locationX, e.nativeEvent.locationY, size);
    if (p) onChange(p);
  };

  return (
    <View style={styles.wrap}>
      <MonoLabel size={12}>{copy.title}</MonoLabel>
      <Notice>{copy.hint}</Notice>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={copy.picker}
        accessibilityValue={{ text: `${point.x} %, ${point.y} %` }}
        onLayout={onLayout}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={move}
        onResponderMove={move}
        style={[styles.picker, { aspectRatio: aspect, maxWidth: MAX_HEIGHT * aspect }]}
      >
        {/* The whole photo, uncropped; children ignore touches so locationX/Y is the picker's. */}
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          pointerEvents="none"
          onLoad={(e) => {
            if (e.source.width && e.source.height) setAspect(e.source.width / e.source.height);
          }}
        />
        <View pointerEvents="none" style={[styles.lineV, { left: `${point.x}%` }]} />
        <View pointerEvents="none" style={[styles.lineH, { top: `${point.y}%` }]} />
        <View pointerEvents="none" style={[styles.marker, { left: `${point.x}%`, top: `${point.y}%` }]} />
      </View>
      <View style={styles.previews}>
        <View style={styles.previewHero}>
          <MonoLabel size={11} tone="muted">
            {copy.previewHero}
          </MonoLabel>
          <Image testID="focus-preview-hero" source={{ uri }} contentFit="cover" contentPosition={position} style={styles.previewWide} />
        </View>
        <View style={styles.previewCard}>
          <MonoLabel size={11} tone="muted">
            {copy.previewCard}
          </MonoLabel>
          <Image testID="focus-preview-card" source={{ uri }} contentFit="cover" contentPosition={position} style={styles.previewCrop} />
        </View>
      </View>
      <View style={styles.actions}>
        <Button label={t('events.focus.reset')} variant="outline" onPress={() => onChange(null)} disabled={!value} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  picker: { width: '100%', alignSelf: 'center', borderRadius: radius.media, overflow: 'hidden', backgroundColor: colors.placeholder, cursor: 'pointer' },
  lineV: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: colors.hairlineOnInk },
  lineH: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: colors.hairlineOnInk },
  marker: {
    position: 'absolute',
    width: MARKER,
    height: MARKER,
    marginLeft: -MARKER / 2,
    marginTop: -MARKER / 2,
    borderRadius: radius.pill,
    borderWidth: 3,
    borderColor: colors.mustard,
    backgroundColor: colors.scrim,
  },
  previews: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, alignItems: 'flex-start' },
  previewHero: { flexGrow: 2, flexBasis: 260, gap: 6 },
  previewCard: { flexGrow: 1, flexBasis: 140, maxWidth: 220, gap: 6 },
  previewWide: { width: '100%', aspectRatio: 16 / 6, borderRadius: radius.media, backgroundColor: colors.placeholder },
  previewCrop: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.media, backgroundColor: colors.placeholder },
  actions: { flexDirection: 'row' },
});
