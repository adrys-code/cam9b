import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { useViewportWidth } from '@/public/useWide';
import { clamp, colors, fonts } from '@/theme/tokens';
import { Block } from '@/ui/Detail';
import { ExternalLink } from '@/ui/ExternalLink';
import { EMBED_SUPPORTED, GoogleMapEmbed } from '@/ui/map/GoogleMapEmbed';
import type { LatLng } from '@/ui/map/types';

import { routeDirectionsUrl } from './places';

/**
 * Whether "Com arribar" renders (decide before numbering the block): only with both the meeting
 * point and the destination pins, and a map to draw them on. With one pin the aside's mini map is enough.
 */
export function hasRouteSection(meetingPin: LatLng | null, destinationPin: LatLng | null): boolean {
  return EMBED_SUPPORTED && !!meetingPin && !!destinationPin;
}

/**
 * "(0N) Com arribar": the driving route from the meeting point pin to the destination pin on
 * Google's keyless embed (`saddr`→`daddr` on web; both pins on the native map), and "Obre a Google
 * Maps →" with the same directions.
 */
export function RouteSection({ label, from, to }: { label: string; from: LatLng; to: LatLng }) {
  const { t } = useTranslation();
  const width = useViewportWidth();
  const height = clamp(260, 26, 380, width);
  return (
    <Block label={label}>
      <GoogleMapEmbed target={{ from, to }} height={height} title={t('events.route.mapLabel')} bordered />
      <ExternalLink url={routeDirectionsUrl(from, to)} style={styles.link}>
        {`${t('events.route.openMaps')} →`}
      </ExternalLink>
    </Block>
  );
}

const styles = StyleSheet.create({
  link: {
    alignSelf: 'flex-start',
    fontFamily: fonts.mono,
    fontSize: 12,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: colors.ink,
    textDecorationLine: 'underline',
    // A 40 px tap target that takes no more room than the text.
    paddingVertical: 12,
    marginVertical: -12,
  },
});
