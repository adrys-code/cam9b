import * as DocumentPicker from 'expo-document-picker';
import { useState } from 'react';
import { useController, type Control } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { fieldLabel, TextField } from '@/ui/TextField';

import type { EventFormValues } from './schema';
import { gpxFileName } from './track';

const MAX_BYTES = 2 * 1024 * 1024;

/** Outings: "Track (Wikiloc o GPX)": a Wikiloc link and/or a GPX file (uploaded after saving). */
export function TrackField({ control }: { control: Control<EventFormValues> }) {
  const { t } = useTranslation();
  const url = useController({ control, name: 'trackUrl' });
  const path = useController({ control, name: 'trackPath' });
  const file = useController({ control, name: 'trackFile' });
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const picked = file.field.value as EventFormValues['trackFile'];
  const name = picked?.name ?? gpxFileName((path.field.value as string | null | undefined) ?? null);

  const pick = async () => {
    setErrorKey(null);
    const res = await DocumentPicker.getDocumentAsync({ type: ['application/gpx+xml', 'application/octet-stream', 'text/xml', 'application/xml'], copyToCacheDirectory: true });
    if (res.canceled || !res.assets?.length) return;
    const a = res.assets[0];
    if (!/\.gpx$/i.test(a.name)) return setErrorKey('events.errors.trackType');
    if (a.size && a.size > MAX_BYTES) return setErrorKey('events.errors.trackTooBig');
    file.field.onChange({ uri: a.uri, name: a.name });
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
      <View style={styles.row}>
        {name ? <Text style={styles.file}>{name}</Text> : null}
        <Button compact variant="outline" label={t(name ? 'events.form.trackReplace' : 'events.form.trackPick')} onPress={() => pick()} />
        {name ? (
          <Button
            compact
            variant="ghost"
            label={t('events.form.trackRemove')}
            onPress={() => {
              file.field.onChange(null);
              path.field.onChange(null);
            }}
          />
        ) : null}
      </View>
      {errorKey ? <Text style={styles.error}>{t(errorKey)}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  help: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  file: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.ink, flexShrink: 1 },
  error: { fontFamily: fonts.body, fontSize: 13, color: colors.danger },
});
