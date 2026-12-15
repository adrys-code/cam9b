import * as DocumentPicker from 'expo-document-picker';
import { useState } from 'react';
import { useController, type Control } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { fieldLabel, TextField } from '@/ui/TextField';

import type { EventFormValues } from './schema';
import { trackNameOf, type TrackDraft } from './track';

const MAX_BYTES = 2 * 1024 * 1024;

/**
 * Outings: "Track (Wikiloc o GPX)": a Wikiloc link and a list of GPX tracks. Each track has an
 * editable name, up/down ordering and "Treu"; "Afegeix un GPX" picks one file at a time. New files
 * are uploaded after saving (the event needs its id first), see `saveTracks`.
 */
export function TrackField({ control }: { control: Control<EventFormValues> }) {
  const { t } = useTranslation();
  const url = useController({ control, name: 'trackUrl' });
  const list = useController({ control, name: 'tracks' });
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const tracks = (list.field.value as TrackDraft[] | undefined) ?? [];
  const set = (next: TrackDraft[]) => list.field.onChange(next);
  const move = (i: number, by: -1 | 1) => {
    const next = [...tracks];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    set(next);
  };

  const pick = async () => {
    setErrorKey(null);
    const res = await DocumentPicker.getDocumentAsync({ type: ['application/gpx+xml', 'application/octet-stream', 'text/xml', 'application/xml'], copyToCacheDirectory: true });
    if (res.canceled || !res.assets?.length) return;
    const a = res.assets[0];
    if (!/\.gpx$/i.test(a.name)) return setErrorKey('events.errors.trackType');
    if (a.size && a.size > MAX_BYTES) return setErrorKey('events.errors.trackTooBig');
    set([...tracks, { key: `new-${Date.now()}-${tracks.length}`, name: trackNameOf(a.name), file: { uri: a.uri, name: a.name } }]);
  };

  return (
    <View style={styles.wrap}>
      <Text style={fieldLabel}>{t('events.form.track')}</Text>
      <Text style={styles.help}>{t('events.form.trackHelp')}</Text>
      <TextField
        label={t('events.form.trackUrl')}
        value={(url.field.value as string | undefined) ?? ''}
        onChangeText={url.field.onChange}
        onBlur={url.field.onBlur}
        placeholder="https://ca.wikiloc.com/…"
        autoCapitalize="none"
        keyboardType="url"
        error={url.fieldState.error?.message ? t(url.fieldState.error.message) : undefined}
      />
      {tracks.map((track, i) => (
        <View key={track.key} style={styles.track}>
          <TextField
            label={t('events.form.trackName', { n: i + 1 })}
            value={track.name}
            onChangeText={(name) => set(tracks.map((x, j) => (j === i ? { ...x, name } : x)))}
            placeholder={trackNameOf(track.file?.name ?? track.path ?? '')}
          />
          <View style={styles.row}>
            <Button compact variant="outline" label="↑" accessibilityLabel={t('events.form.trackUp', { n: i + 1 })} disabled={i === 0} onPress={() => move(i, -1)} />
            <Button
              compact
              variant="outline"
              label="↓"
              accessibilityLabel={t('events.form.trackDown', { n: i + 1 })}
              disabled={i === tracks.length - 1}
              onPress={() => move(i, 1)}
            />
            <Button
              compact
              variant="ghost"
              label={t('events.form.trackRemove')}
              accessibilityLabel={t('events.form.trackRemoveN', { n: i + 1 })}
              onPress={() => set(tracks.filter((_, j) => j !== i))}
            />
          </View>
        </View>
      ))}
      <View style={styles.row}>
        <Button compact variant="outline" label={t('events.form.trackAdd')} onPress={() => pick()} />
      </View>
      {errorKey ? <Text style={styles.error}>{t(errorKey)}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  help: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  track: { gap: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.hairline },
  error: { fontFamily: fonts.body, fontSize: 13, color: colors.danger },
});
