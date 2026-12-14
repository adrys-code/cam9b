import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { useWide } from '@/public/useWide';
import { colors, fonts, radius } from '@/theme/tokens';

import { Button } from '../Button';
import { MonoLabel } from '../MonoLabel';
import { searchPlaces, MIN_INTERVAL_MS, type PlaceResult } from './geocode';
import { MapView } from './MapView';
import { DEFAULT_ZOOM, type LatLng } from './types';

type Props = {
  title: string;
  initial: LatLng | null;
  onCancel: () => void;
  /** The chosen pin (null = removed) and the name of the search result it came from, if any. */
  onDone: (pin: LatLng | null, name: string | null) => void;
};

type Search = { state: 'idle' | 'busy' | 'empty' | 'error' | 'done'; results: PlaceResult[] };

/** Map picker: bottom sheet on phones, centred panel on wide screens. Mounted only while open. */
export function PlacePicker({ title, initial, onCancel, onDone }: Props) {
  const { t, i18n } = useTranslation();
  const wide = useWide();
  const [pin, setPin] = useState<LatLng | null>(initial);
  const [name, setName] = useState<string | null>(null);
  const [center, setCenter] = useState<LatLng | undefined>(initial ?? undefined);
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState<Search>({ state: 'idle', results: [] });
  const [cooling, setCooling] = useState(false);

  // Explicit search only (button or enter), at most one request per second (Nominatim policy).
  const runSearch = async () => {
    if (!query.trim() || search.state === 'busy' || cooling) return;
    setSearch({ state: 'busy', results: [] });
    setCooling(true);
    setTimeout(() => setCooling(false), MIN_INTERVAL_MS);
    try {
      const results = await searchPlaces(query, i18n.language === 'es' ? 'es' : 'ca');
      setSearch({ state: results.length ? 'done' : 'empty', results });
    } catch {
      setSearch({ state: 'error', results: [] });
    }
  };

  const choose = (r: PlaceResult) => {
    const p = { lat: r.lat, lng: r.lng };
    setPin(p);
    setCenter(p);
    setName(r.label);
    setSearch({ state: 'idle', results: [] });
  };

  return (
    <Modal visible transparent animationType={wide ? 'fade' : 'slide'} onRequestClose={onCancel}>
      <View style={[styles.backdrop, wide ? styles.backdropWide : styles.backdropNarrow]}>
        <View style={[styles.panel, wide ? styles.panelWide : styles.panelNarrow]}>
          <View style={styles.head}>
            <MonoLabel size={11} tone="muted">
              {t('place.pickerEyebrow')}
            </MonoLabel>
            <Text style={styles.title} numberOfLines={2}>
              {title}
            </Text>
          </View>
          <View style={styles.searchRow}>
            <TextInput
              accessibilityLabel={t('place.searchPlaceholder')}
              placeholder={t('place.searchPlaceholder')}
              placeholderTextColor={colors.muted}
              value={query}
              onChangeText={setQuery}
              onSubmitEditing={() => runSearch()}
              returnKeyType="search"
              style={styles.searchInput}
            />
            <Button compact label={t('place.search')} onPress={() => runSearch()} loading={search.state === 'busy'} disabled={cooling && search.state !== 'busy'} />
          </View>
          {search.state === 'done' ? (
            <ScrollView style={styles.results} keyboardShouldPersistTaps="handled">
              {search.results.map((r) => (
                <Pressable key={`${r.lat},${r.lng},${r.label}`} accessibilityRole="button" accessibilityLabel={r.label} onPress={() => choose(r)} style={styles.result}>
                  <Text style={styles.resultText} numberOfLines={2}>
                    {r.label}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
          {search.state === 'empty' ? <Text style={styles.note}>{t('place.noResults')}</Text> : null}
          {search.state === 'error' ? <Text style={[styles.note, styles.error]}>{t('place.searchError')}</Text> : null}
          <View style={styles.mapBox}>
            <MapView
              pin={pin}
              center={center}
              zoom={center ? 16 : DEFAULT_ZOOM}
              onPress={(p) => {
                setPin(p);
                setName(null);
              }}
              style={{ height: '100%' }}
              accessibilityLabel={t('place.mapLabel')}
            />
          </View>
          <Text style={styles.note}>{t('place.tapHint')}</Text>
          <View style={styles.footer}>
            {pin ? (
              <Button compact variant="ghost" label={t('place.clear')} onPress={() => { setPin(null); setName(null); }} />
            ) : (
              <View />
            )}
            <View style={styles.footerEnd}>
              <Button compact variant="outline" label={t('place.cancel')} onPress={onCancel} />
              <Button compact label={t('place.done')} onPress={() => onDone(pin, pin ? name : null)} />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(22,41,31,0.55)' },
  backdropNarrow: { justifyContent: 'flex-end' },
  backdropWide: { justifyContent: 'center', alignItems: 'center', padding: 32 },
  panel: { backgroundColor: colors.paper, borderColor: colors.ink, borderWidth: 1, borderRadius: radius.panel, padding: 20, gap: 12 },
  // A bottom sheet on phones: only the top corners round.
  panelNarrow: { width: '100%', height: '92%', borderBottomWidth: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  panelWide: { width: '100%', maxWidth: 920, height: '86%', maxHeight: 820, padding: 28 },
  head: { gap: 4 },
  title: { fontFamily: fonts.condensed, fontSize: 24, lineHeight: 26, textTransform: 'uppercase', color: colors.ink },
  searchRow: { flexDirection: 'row', gap: 8, alignItems: 'stretch' },
  searchInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 40,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: radius.control,
    paddingHorizontal: 12,
    backgroundColor: colors.paperRaised,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.ink,
  },
  results: { maxHeight: 180, borderWidth: 1, borderColor: colors.ink, borderRadius: radius.control, overflow: 'hidden', backgroundColor: colors.paperRaised, flexGrow: 0 },
  result: { paddingVertical: 10, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: colors.hairline },
  resultText: { fontFamily: fonts.body, fontSize: 15, lineHeight: 20, color: colors.ink },
  note: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted },
  error: { color: colors.danger },
  mapBox: { flex: 1, minHeight: 200, borderWidth: 1, borderColor: colors.ink, borderRadius: radius.media, overflow: 'hidden' },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  footerEnd: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
});
