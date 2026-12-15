import type { ReactNode } from 'react';
import { Image } from 'expo-image';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { contentPositionOf, type FocusPoint } from '@/events/coverFocus';

import { useHydrated, useViewportWidth, useWide } from '@/public/useWide';
import { clamp, colors, pageTop } from '@/theme/tokens';
import { Headline, type HeadlineTone } from './Headline';
import { MonoLabel } from './MonoLabel';
import { Scrim } from './Scrim';
import { SectionContainer } from './Section';

type Title = { line1: string; line2?: string };
const BAND: Record<HeadlineTone, string> = { ink: colors.ink, paper: colors.paper, mustard: colors.mustard };
type Range = readonly [number, number, number];
const fluid = (t: Range, width: number) => clamp(t[0], t[1], t[2], width);

/** `home`: the tall hero of the home page. `detail`: the compact top of event/outing/crònica pages. */
export type PageHeroVariant = 'home' | 'detail';

/** Sizes of one hero variant, all from `pageTop` in src/theme/tokens.ts. */
export function heroSizes(variant: PageHeroVariant, title: Title) {
  if (variant === 'home') {
    return {
      minHeight: pageTop.heroMinHeight as Range,
      padTop: pageTop.heroPadTop as Range,
      padBottom: pageTop.heroPadBottom as Range,
      gap: pageTop.heroGap as Range,
      bandGap: pageTop.headerPadTop as Range,
      headline: 'hero' as const,
    };
  }
  const d = pageTop.detail;
  const long = Math.max(title.line1.length, title.line2?.length ?? 0) > d.longTitle;
  return {
    minHeight: d.heroMinHeight as Range,
    padTop: d.heroPadTop as Range,
    padBottom: d.heroPadBottom as Range,
    gap: d.heroGap as Range,
    bandGap: d.bandGap as Range,
    headline: long ? ('detailLong' as const) : ('detail' as const),
  };
}

/**
 * The photo hero at the top of a page (home, event and outing pages). Every size comes from
 * `pageTop` in src/theme/tokens.ts. `variant="home"` is the tall home hero (about half the
 * window, 420–560 px, `hero` headline); `detail` (the default) is the compact top of event,
 * outing and crònica pages (240–300 px, smaller `detail` headline, one step smaller again for
 * long titles). A min height (not a fixed one) keeps everything in flow, so long titles grow
 * the hero instead of being clipped.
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
  variant = 'detail',
  focus,
  tone = 'ink',
}: {
  image: string | null;
  /** The photo's important point (events.cover_focus): the crop keeps it in view. Centre if none. */
  focus?: FocusPoint | null;
  title: Title;
  top?: ReactNode;
  eyebrow?: ReactNode;
  children?: ReactNode;
  aside?: ReactNode;
  decoration?: ReactNode;
  nativeID?: string;
  variant?: PageHeroVariant;
  /**
   * Background of the band without a photo: ink (default), or paper / mustard when an admin picked
   * them for an editable page top. With a photo it is always ink under the scrim.
   */
  tone?: HeadlineTone;
}) {
  const width = useViewportWidth();
  const wide = useWide();
  const band = image ? 'ink' : tone;
  const { height: windowHeight } = useWindowDimensions();
  const hydrated = useHydrated();
  const sizes = heroSizes(variant, title);
  const [minH, vh, maxH] = sizes.minHeight;
  // Before hydration the window is unknown: use the min, as clamp() does for widths.
  const minHeight = image ? (hydrated ? clamp(minH, vh, maxH, windowHeight) : minH) : undefined;
  const gap = fluid(sizes.gap, width);
  const side = !!aside && wide;
  return (
    <View testID="page-hero" nativeID={nativeID} style={{ minHeight, backgroundColor: BAND[band], overflow: 'hidden' }}>
      {image ? (
        <>
          <Image testID="page-hero-image" source={{ uri: image }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={contentPositionOf(focus)} accessibilityIgnoresInvertColors />
          <Scrim stops={pageTop.heroScrim} />
        </>
      ) : null}
      {decoration}
      <SectionContainer
        style={{ flexGrow: 1 }}
        innerStyle={{
          flexGrow: 1,
          justifyContent: top ? 'space-between' : 'flex-end',
          paddingTop: fluid(sizes.padTop, width),
          paddingBottom: fluid(sizes.padBottom, width),
          gap: image ? gap : fluid(sizes.bandGap, width),
        }}
      >
        {top}
        <View style={{ flexDirection: side ? 'row' : 'column', alignItems: side ? 'flex-end' : 'stretch', gap: side ? fluid(pageTop.heroAsideGap, width) : gap }}>
          <View style={{ flexGrow: 1, flexShrink: 1, minWidth: 0, gap }}>
            {eyebrow}
            {title.line1 || title.line2 ? <Headline line1={title.line1} line2={title.line2} size={sizes.headline} tone={band} level={1} /> : null}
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
  tone = 'paper',
}: {
  eyebrow?: string;
  title: Title;
  action?: ReactNode;
  /** Narrower column for text pages, to line up with their body. */
  maxWidth?: number;
  testID?: string;
  /** The background it sits on (an editable page top's band): sets the text colours. */
  tone?: HeadlineTone;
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
        {eyebrow ? (
          <MonoLabel em={0.16} tone={tone === 'ink' ? 'paper' : 'ink'}>
            {eyebrow}
          </MonoLabel>
        ) : null}
        {title.line1 || title.line2 ? <Headline line1={title.line1} line2={title.line2} size="page" tone={tone} level={1} /> : null}
      </View>
      {action}
    </SectionContainer>
  );
}
