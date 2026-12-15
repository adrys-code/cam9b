import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type TextStyle, type ViewStyle } from 'react-native';

import { contentPositionOf } from '@/events/coverFocus';
import { colors, fonts, radius, sections, space } from '@/theme/tokens';
import type { ButtonVariant } from '@/ui/Button';
import { Headline, type HeadlineSize } from '@/ui/Headline';
import { MonoLabel } from '@/ui/MonoLabel';
import { Scrim } from '@/ui/Scrim';
import { SectionContainer } from '@/ui/Section';
import { sectionPhotoUrl } from './api';
import { ruleAfter, sidePhotos, type Background, type ResolvedSection, type SectionPhoto, type Tone } from './model';

/** Band colour per background. Paper draws nothing: the page is already paper. */
export const bandColor = (c: ResolvedSection): string | undefined => (c.bg === 'paper' ? undefined : c.bg === 'mustard' ? colors.mustard : colors.ink);
/** Running text colour on the section's background. */
export const textColor = (tone: Tone) => (tone === 'ink' ? colors.paper : colors.ink);
/** The two button looks (main, secondary) that read on the section's background. */
export const buttonsFor = (tone: Tone): [ButtonVariant, ButtonVariant] => (tone === 'ink' ? ['paper', 'outlineLight'] : ['primary', 'outline']);

/**
 * The full-width band of a section: `SectionContainer` with the chosen background. A photo
 * background puts the first photo behind it (at its focal point) under an ink scrim. `rule` (the
 * content-width separator between two paper sections) only applies on paper, and only when
 * `above` (the background of the section right above; none = a plain paper block) is paper too:
 * see `ruleAfter`.
 */
export function SectionBand({
  c,
  id,
  testID,
  padded,
  rule,
  above,
  style,
  innerStyle,
  children,
}: {
  c: ResolvedSection;
  id?: string;
  testID?: string;
  padded?: 'section' | 'none';
  rule?: boolean;
  above?: Background;
  style?: ViewStyle;
  innerStyle?: ViewStyle;
  children: ReactNode;
}) {
  const bg = bandColor(c);
  const band = (
    <SectionContainer
      id={c.bgPhoto ? undefined : id}
      testID={c.bgPhoto ? undefined : testID}
      padded={padded}
      rule={!!rule && ruleAfter(c.bg, above)}
      style={c.bgPhoto ? style : { ...(bg ? { backgroundColor: bg } : null), ...style }}
      innerStyle={innerStyle}
    >
      {children}
    </SectionContainer>
  );
  if (!c.bgPhoto) return band;
  return (
    <View nativeID={id} testID={testID} style={styles.photoBand}>
      <Image
        testID="section-bg-photo"
        source={{ uri: sectionPhotoUrl(c.bgPhoto.path) }}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        contentPosition={contentPositionOf(c.bgPhoto)}
        accessibilityIgnoresInvertColors
      />
      <Scrim stops={sections.photoScrim} />
      {band}
    </View>
  );
}

/** The eyebrow ("(01) Qui som"); nothing when emptied. */
export function SectionLabel({ c, size, em = 0.16, style }: { c: ResolvedSection; size?: number; em?: number; style?: TextStyle }) {
  if (!c.label) return null;
  return (
    <MonoLabel tone={c.tone === 'ink' ? 'paper' : 'ink'} size={size} em={em} style={style}>
      {c.label}
    </MonoLabel>
  );
}

/** Title + accent as the two-line `Headline`; nothing when both are emptied. */
export function SectionHeadline({ c, size, level, style }: { c: ResolvedSection; size?: HeadlineSize; level?: 1 | 2 | 3; style?: ViewStyle }) {
  if (!c.title && !c.accent) return null;
  return <Headline line1={c.title} line2={c.accent || undefined} size={size} tone={c.tone} level={level} style={style} />;
}

/** The text, one `Text` per paragraph, in the given style and the background's text colour. */
export function SectionParagraphs({ c, style }: { c: ResolvedSection; style: TextStyle }) {
  return (
    <>
      {c.paragraphs.map((p, i) => (
        <Text key={i} style={{ ...style, color: textColor(c.tone) }}>
          {p}
        </Text>
      ))}
    </>
  );
}

function Photo({ photo, aspect, testID, style }: { photo: SectionPhoto; aspect: number; testID?: string; style?: ViewStyle }) {
  return (
    <View testID={testID} style={{ ...styles.photo, aspectRatio: aspect, ...style }}>
      <Image source={{ uri: sectionPhotoUrl(photo.path) }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={contentPositionOf(photo)} accessibilityIgnoresInvertColors />
    </View>
  );
}

/**
 * The photo column of a two-column section: the first photo big, the others in a row under it.
 * Nothing with one column or no photos left (the background photo is not repeated here).
 */
export function SectionPhotos({ c, aspect = 4 / 3, style }: { c: ResolvedSection; aspect?: number; style?: ViewStyle }) {
  const photos = sidePhotos(c);
  if (photos.length === 0) return null;
  const [first, ...rest] = photos;
  return (
    <View testID="section-photos" style={{ gap: space.sm, width: '100%', ...style }}>
      <Photo photo={first} aspect={aspect} testID="section-photo" />
      {rest.length > 0 ? (
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          {rest.map((p) => (
            <Photo key={p.path} photo={p} aspect={4 / 3} testID="section-photo" style={{ flex: 1 }} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  photoBand: { position: 'relative', backgroundColor: colors.ink, overflow: 'hidden' },
  photo: { width: '100%', borderRadius: radius.media, overflow: 'hidden', backgroundColor: colors.placeholder },
});

/**
 * Automatic data inside an editable section (event rows, lists) is drawn in ink for paper: on an
 * ink or photo background it sits on a rounded paper panel so it stays readable.
 */
export function DataPanel({ c, children, style }: { c: ResolvedSection; children: ReactNode; style?: ViewStyle }) {
  if (c.tone !== 'ink') return <>{children}</>;
  return <View testID="section-data-panel" style={{ ...panelStyles.panel, ...style }}>{children}</View>;
}

const panelStyles = StyleSheet.create({
  panel: { backgroundColor: colors.paper, borderRadius: radius.panel, overflow: 'hidden', paddingHorizontal: space.lg, paddingVertical: space.md },
});

/**
 * The usual head of a section band: label, headline (`band` size by default) and text, stacked.
 * With only a headline it renders just the headline, as the plain bands did.
 */
export function SectionIntro({ c, size = 'band', style }: { c: ResolvedSection; size?: HeadlineSize; style?: ViewStyle }) {
  if (!c.label && c.paragraphs.length === 0) return <SectionHeadline c={c} size={size} style={style} />;
  return (
    <View style={{ gap: 16, flexShrink: 1, minWidth: 0, ...style }}>
      <SectionLabel c={c} />
      <SectionHeadline c={c} size={size} />
      <SectionParagraphs c={c} style={introText} />
    </View>
  );
}

const introText: TextStyle = { fontFamily: fonts.body, fontSize: 18, lineHeight: 29, maxWidth: 760 };
