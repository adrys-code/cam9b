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

type Props = {
  /** The Wikiloc links, in order ('' = a field still empty). */
  urls: string[];
  onUrls: (next: string[]) => void;
  /** An error message key per link field. */
  urlErrors?: (string | undefined)[];
  /** The GPX tracks, in order: saved ones (id, path) and files picked here (uploaded on save). */
  tracks: TrackDraft[];
  onTracks: (next: TrackDraft[]) => void;
};

/**
 * "Track (Wikiloc o GPX)": a list of Wikiloc links and a list of GPX tracks. Links: one field to
 * start with, "Afegeix un altre enllaç de Wikiloc" for more, "Treu" on each. Tracks: an editable
 * name, up/down ordering and "Treu"; "Afegeix un GPX" picks one file at a time. New files are
 * uploaded after saving (a new event needs its id first), see `saveTracks`. Used by the event
 * editor (`TrackField`) and the crònica editor: both edit the same lists of the event.
 */
export function TrackEditor({ urls, onUrls, urlErrors = [], tracks, onTracks }: Props) {
  const { t } = useTranslation();
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const fields = urls.length ? urls : [''];
  const move = (i: number, by: -1 | 1) => {
    const next = [...tracks];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onTracks(next);
  };

  const pick = async () => {
    setErrorKey(null);
    const res = await DocumentPicker.getDocumentAsync({ type: ['application/gpx+xml', 'application/octet-stream', 'text/xml', 'application/xml'], copyToCacheDirectory: true });
    if (res.canceled || !res.assets?.length) return;
    const a = res.assets[0];
    if (!/\.gpx$/i.test(a.name)) return setErrorKey('events.errors.trackType');
    if (a.size && a.size > MAX_BYTES) return setErrorKey('events.errors.trackTooBig');
    onTracks([...tracks, { key: `new-${Date.now()}-${tracks.length}`, name: trackNameOf(a.name), file: { uri: a.uri, name: a.name } }]);
  };

  return (
    <View style={styles.wrap}>
      <Text style={fieldLabel}>{t('events.form.track')}</Text>
      <Text style={styles.help}>{t('events.form.trackHelp')}</Text>
      {fields.map((value, i) => (
        <View key={i} style={styles.link}>
          <TextField
            label={i === 0 ? t('events.form.trackUrl') : t('events.form.trackUrlN', { n: i + 1 })}
            value={value}
            onChangeText={(text) => onUrls(fields.map((x, j) => (j === i ? text : x)))}
            placeholder="https://ca.wikiloc.com/…"
            autoCapitalize="none"
            keyboardType="url"
            error={urlErrors[i] ? t(urlErrors[i]!) : undefined}
          />
          {fields.length > 1 ? (
            <View style={styles.row}>
              <Button
                compact
                variant="ghost"
                label={t('events.form.trackRemove')}
                accessibilityLabel={t('events.form.trackUrlRemoveN', { n: i + 1 })}
                onPress={() => onUrls(fields.filter((_, j) => j !== i))}
              />
            </View>
          ) : null}
        </View>
      ))}
      <View style={styles.row}>
        <Button compact variant="outline" label={t('events.form.trackUrlAdd')} onPress={() => onUrls([...fields, ''])} />
      </View>
      {tracks.map((track, i) => (
        <View key={track.key} style={styles.track}>
          <TextField
            label={t('events.form.trackName', { n: i + 1 })}
            value={track.name}
            onChangeText={(name) => onTracks(tracks.map((x, j) => (j === i ? { ...x, name } : x)))}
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
              onPress={() => onTracks(tracks.filter((_, j) => j !== i))}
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

/** Per-field error keys of a list field (react-hook-form keeps them by index). */
export function listErrors(error: unknown): (string | undefined)[] {
  if (!Array.isArray(error)) return [];
  return error.map((e) => (e as { message?: string } | undefined)?.message);
}

/** Outings, event editor: the track lists of the form. */
export function TrackField({ control }: { control: Control<EventFormValues> }) {
  const urls = useController({ control, name: 'trackUrls' });
  const list = useController({ control, name: 'tracks' });
  return (
    <TrackEditor
      urls={(urls.field.value as string[] | undefined) ?? []}
      onUrls={urls.field.onChange}
      urlErrors={listErrors(urls.fieldState.error)}
      tracks={(list.field.value as TrackDraft[] | undefined) ?? []}
      onTracks={list.field.onChange}
    />
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  help: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  link: { gap: 4 },
  track: { gap: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.hairline },
  error: { fontFamily: fonts.body, fontSize: 13, color: colors.danger },
});
