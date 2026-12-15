import { Link, type Href } from 'expo-router';
import { Image } from 'expo-image';
import { Pressable, Text, View } from 'react-native';

import { contentPositionOf, type FocusPoint } from '@/events/coverFocus';

import { colors, fonts, radius } from '@/theme/tokens';
import { MonoLabel } from './MonoLabel';

type Props = {
  href: string;
  title: string;
  image: string | null;
  /** Paper tag in the top-left corner of the photo, usually the date. */
  badge?: string;
  /** Mono line above the title (activity · meta). */
  eyebrow?: string;
  /** Photo aspect ratio: 4/5 in archives, 4/3 in "more" rows. */
  aspect?: number;
  titleSize?: number;
  /** The photo's important point (events.cover_focus); centre if none. */
  focus?: FocusPoint | null;
};

/** Photo card of the archives: rounded (`radius.media`) photo (placeholder colour if none), badge, mono line, serif title. */
export function PhotoCard({ href, title, image, badge, eyebrow, aspect = 4 / 5, titleSize = 30, focus }: Props) {
  return (
    <Link href={href as Href} asChild>
      <Pressable accessibilityRole="link" accessibilityLabel={title} style={{ gap: 14 }}>
        <View style={{ width: '100%', aspectRatio: aspect, backgroundColor: colors.placeholder, borderRadius: radius.media, overflow: 'hidden' }}>
          {image ? (
            <Image source={{ uri: image }} style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} contentFit="cover" contentPosition={contentPositionOf(focus)} accessibilityIgnoresInvertColors />
          ) : null}
          {badge ? (
            <View style={{ position: 'absolute', top: 12, left: 12, backgroundColor: colors.paper, borderRadius: radius.control, paddingVertical: 6, paddingHorizontal: 10 }}>
              <MonoLabel size={11} em={0.12}>
                {badge}
              </MonoLabel>
            </View>
          ) : null}
        </View>
        {eyebrow ? (
          <MonoLabel size={11} em={0.12}>
            {eyebrow}
          </MonoLabel>
        ) : null}
        <Text style={{ fontFamily: fonts.serif, fontSize: titleSize, lineHeight: Math.round(titleSize * 1.08), color: colors.ink }}>{title}</Text>
      </Pressable>
    </Link>
  );
}
