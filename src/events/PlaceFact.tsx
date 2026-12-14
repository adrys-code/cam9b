import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { useHydrated } from '@/public/useWide';
import { colors, fonts } from '@/theme/tokens';
import { ExternalLink } from '@/ui/ExternalLink';
import { MapView, MAP_SUPPORTED } from '@/ui/map/MapView';
import { MonoLabel } from '@/ui/MonoLabel';

import { directionsUrl } from './places';

/**
 * Aside row for a place (same look as `Fact`): label, text, a small map when it has a pin
 * (web, after hydration) and "Com arribar →" (directions to the pin, else a search for the text).
 * `value` replaces the displayed text (e.g. "08:00 · Metro Llucmajor"). Renders nothing without text or pin.
 */
export function PlaceFact({ label, place, value }: { label: string; place: { text: string; lat: number | null; lng: number | null }; value?: string }) {
  const { t } = useTranslation();
  const hydrated = useHydrated();
  const pin = place.lat != null && place.lng != null ? { lat: place.lat, lng: place.lng } : null;
  const url = directionsUrl(place);
  const text = value?.trim() || place.text.trim() || (pin ? t('place.pinned') : '');
  if (!text) return null;
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <MonoLabel size={11} em={0.12} tone="muted" style={styles.label}>
          {label}
        </MonoLabel>
        <Text style={styles.value}>{text}</Text>
      </View>
      {pin && MAP_SUPPORTED ? (
        <View style={styles.map}>{hydrated ? <MapView pin={pin} zoom={15} style={{ height: 160 }} accessibilityLabel={t('place.viewMap')} /> : null}</View>
      ) : null}
      {url ? (
        <ExternalLink url={url} style={styles.link}>
          {`${t('events.page.directions')} →`}
        </ExternalLink>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingVertical: 14, paddingHorizontal: 24, gap: 10, borderBottomWidth: 1, borderBottomColor: colors.hairline },
  row: { flexDirection: 'row', gap: 16 },
  label: { width: 100, paddingTop: 2 },
  value: { flex: 1, fontFamily: fonts.body, fontSize: 16, lineHeight: 22, color: colors.ink },
  map: { height: 160, borderWidth: 1, borderColor: colors.ink, backgroundColor: colors.placeholder },
  link: {
    alignSelf: 'flex-start',
    fontFamily: fonts.mono,
    fontSize: 12,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: colors.ink,
    textDecorationLine: 'underline',
  },
});
