import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/theme/tokens';

import { Button } from './Button';
import { MAP_SUPPORTED } from './map/MapView';
import { PlacePicker } from './map/PlacePicker';
import { MonoLabel } from './MonoLabel';
import { TextField } from './TextField';

export type PlaceValue = { text: string; lat: number | null; lng: number | null };

type Props = {
  label: string;
  /** Muted help line under the input. */
  hint?: string;
  value: PlaceValue;
  onChange: (value: PlaceValue) => void;
  onBlur?: () => void;
  error?: string;
  placeholder?: string;
};

/**
 * A place: free text plus an optional map pin. "Marcar al mapa" opens the map picker (search + tap
 * to pin) on web and in the app; where maps are not supported (an Android build without a Google
 * Maps key) it is a plain text field.
 */
export function PlaceField({ label, hint, value, onChange, onBlur, error, placeholder }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const pinned = value.lat !== null && value.lng !== null;

  return (
    <View style={styles.wrap}>
      <TextField
        label={label}
        value={value.text}
        onChangeText={(text) => onChange({ ...value, text })}
        onBlur={onBlur}
        error={error}
        placeholder={placeholder}
      />
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      {MAP_SUPPORTED ? (
        <View style={styles.row}>
          {pinned ? (
            <MonoLabel size={11} tone="muted" style={styles.pinned}>
              {`● ${t('place.pinned')} · ${value.lat!.toFixed(5)}, ${value.lng!.toFixed(5)}`}
            </MonoLabel>
          ) : null}
          <View style={styles.actions}>
            <Button compact variant="outline" label={t(pinned ? 'place.move' : 'place.pin')} onPress={() => setOpen(true)} />
            {pinned ? <Button compact variant="ghost" label={t('place.clear')} onPress={() => onChange({ ...value, lat: null, lng: null })} /> : null}
          </View>
        </View>
      ) : null}
      {open ? (
        <PlacePicker
          title={label}
          initial={pinned ? { lat: value.lat!, lng: value.lng! } : null}
          onCancel={() => setOpen(false)}
          onDone={(pin, name) => {
            setOpen(false);
            const text = !value.text.trim() && name ? name : value.text;
            onChange({ text, lat: pin?.lat ?? null, lng: pin?.lng ?? null });
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  hint: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted },
  row: { gap: 8 },
  pinned: { flexShrink: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
});
