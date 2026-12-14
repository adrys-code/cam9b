import type { ReactNode } from 'react';
import { Image, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useHydrated, useViewportWidth, useWide } from '@/public/useWide';
import { clamp, colors, pageTop } from '@/theme/tokens';
import { Headline } from './Headline';
import { MonoLabel } from './MonoLabel';
import { Scrim } from './Scrim';
import { SectionContainer } from './Section';

type Title = { line1: string; line2?: string };
const fluid = (t: readonly [number, number, number], width: number) => clamp(t[0], t[1], t[2], width);

/**
 * The photo hero at the top of a page (home, event and outing pages). Every size comes from
 * `pageTop` in src/theme/tokens.ts and the headline is always `hero`, so all pages share one
 * height: about half the window (420–560 px), never full screen. A min height (not a fixed one)
 * keeps everything in flow, so long titles grow the hero instead of being clipped.
 * Without a photo it is a plain ink band with the same content (never a made-up picture).
 *
 * - `top`: row pinned to the top (back link, place).
 * - `eyebrow`: above the headline (chips, a mono label).
 * - `children`: below the headline (intro, CTAs, date line).
 * - `aside`: beside the text on wide screens, under it on phones (date tab, big date).
 * - `decoration`: absolutely positioned art that takes no room (the home's rotated logo).
 */
export function PageHero({
  image,
  title,
  top,
  eyebrow,
  children,
  aside,
  decoration,
  nativeID,
}: {
  image: string | null;
  title: Title;
  top?: ReactNode;
  eyebrow?: ReactNode;
  children?: ReactNode;
  aside?: ReactNode;
  decoration?: ReactNode;
  nativeID?: string;
}) {
  const width = useViewportWidth();
  const wide = useWide();
  const { height: windowHeight } = useWindowDimensions();
  const hydrated = useHydrated();
  const [minH, vh, maxH] = pageTop.heroMinHeight;
  // Before hydration the window is unknown: use the min, as clamp() does for widths.
  const minHeight = image ? (hydrated ? clamp(minH, vh, maxH, windowHeight) : minH) : undefined;
  const gap = fluid(pageTop.heroGap, width);
  const side = !!aside && wide;
  return (
    <View testID="page-hero" nativeID={nativeID} style={{ minHeight, backgroundColor: colors.ink, overflow: 'hidden' }}>
      {image ? (
        <>
          <Image source={{ uri: image }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
          <Scrim stops={pageTop.heroScrim} />
        </>
      ) : null}
      {decoration}
      <SectionContainer
        style={{ flexGrow: 1 }}
        innerStyle={{
          flexGrow: 1,
          justifyContent: top ? 'space-between' : 'flex-end',
          paddingTop: fluid(pageTop.heroPadTop, width),
          paddingBottom: fluid(pageTop.heroPadBottom, width),
          gap: image ? gap : fluid(pageTop.headerPadTop, width),
        }}
      >
        {top}
        <View style={{ flexDirection: side ? 'row' : 'column', alignItems: side ? 'flex-end' : 'stretch', gap: side ? fluid(pageTop.heroAsideGap, width) : gap }}>
          <View style={{ flexGrow: 1, flexShrink: 1, minWidth: 0, gap }}>
            {eyebrow}
            <Headline line1={title.line1} line2={title.line2} size="hero" tone="ink" level={1} />
            {children}
          </View>
          {aside}
        </View>
      </SectionContainer>
    </View>
  );
}

/**
 * The title-only header at the top of list and archive pages (/sortides, /calendari,
 * /esdeveniments, /privacitat): mono eyebrow, `page` headline and an optional action on the
 * right. Paddings come from `pageTop` in src/theme/tokens.ts. It renders a single view, so it
 * can sit before a sticky filter bar (`stickyHeaderIndices`). `testID` goes on the title block.
 */
export function PageHeader({
  eyebrow,
  title,
  action,
  maxWidth,
  testID,
}: {
  eyebrow?: string;
  title: Title;
  action?: ReactNode;
  /** Narrower column for text pages, to line up with their body. */
  maxWidth?: number;
  testID?: string;
}) {
  const width = useViewportWidth();
  return (
    <SectionContainer
      testID="page-header"
      innerStyle={{
        paddingTop: fluid(pageTop.headerPadTop, width),
        paddingBottom: fluid(pageTop.headerPadBottom, width),
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-end',
        flexWrap: 'wrap',
        gap: pageTop.headerGap * 2,
        ...(maxWidth ? { maxWidth } : null),
      }}
    >
      <View testID={testID} style={{ flexGrow: 1, flexShrink: 1, flexBasis: 320, minWidth: 0, gap: pageTop.headerGap }}>
        {eyebrow ? <MonoLabel em={0.16}>{eyebrow}</MonoLabel> : null}
        <Headline line1={title.line1} line2={title.line2} size="page" level={1} />
      </View>
      {action}
    </SectionContainer>
  );
}
