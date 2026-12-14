import type { ReactNode } from 'react';
import { Image, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useHydrated, useViewportWidth } from '@/public/useWide';
import { clamp, colors } from '@/theme/tokens';
import { Scrim } from './Scrim';
import { SectionContainer } from './Section';

/**
 * Detail hero: full-bleed photo (78vh) with the scrim, `top` pinned to the top (back link) and
 * `children` at the bottom. Without a photo it is a plain ink band (never a made-up picture).
 */
export function PhotoHero({ image, top, children }: { image: string | null; top: ReactNode; children: ReactNode }) {
  const width = useViewportWidth();
  const { height: windowHeight } = useWindowDimensions();
  const hydrated = useHydrated();
  const pad = clamp(36, 5, 64, width);
  if (!image) {
    return (
      <SectionContainer style={{ backgroundColor: colors.ink }} innerStyle={{ paddingTop: 24, paddingBottom: pad, gap: clamp(40, 6, 88, width) }}>
        {top}
        <View style={{ gap: 22 }}>{children}</View>
      </SectionContainer>
    );
  }
  const height = hydrated ? clamp(560, 78, 860, windowHeight) : 560;
  return (
    <View style={{ height, backgroundColor: colors.ink, overflow: 'hidden' }}>
      <Image source={{ uri: image }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
      <Scrim stops={[[0, 0.55], [0.28, 0], [0.55, 0.15], [1, 0.88]]} />
      <SectionContainer style={{ position: 'absolute', top: 24, left: 0, right: 0 }}>{top}</SectionContainer>
      <SectionContainer style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }} innerStyle={{ paddingBottom: pad, gap: 22 }}>
        {children}
      </SectionContainer>
    </View>
  );
}
