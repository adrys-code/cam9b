import * as DocumentPicker from 'expo-document-picker';
import { useState } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { MembershipError } from '@/membership/api';
import { previewImport, runImport, type ImportResponse, type ImportResult } from '@/membership/importUsers';
import { colors, fonts, radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Body, Notice } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

/**
 * "Alta en bloc (CSV)": paste or pick a CSV, review what each line would do (the server checks it
 * against the existing accounts, nothing is created yet), then sign up the new lines: each gets its
 * role and a welcome email to choose a password. `onDone` reloads the list.
 */
export function ImportUsers({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const [csv, setCsv] = useState('');
  const [checked, setChecked] = useState<{ csv: string; res: ImportResponse } | null>(null);
  const [done, setDone] = useState<ImportResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  // The preview is only good for the text it was made from.
  const preview = checked?.csv === csv ? checked.res : null;
  const fresh = preview?.results.filter((r) => r.status === 'new').length ?? 0;

  const attempt = async (fn: () => Promise<void>) => {
    setErrorKey(null);
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setErrorKey(e instanceof MembershipError ? e.key : 'common.error');
    } finally {
      setBusy(false);
    }
  };

  const pick = () =>
    attempt(async () => {
      const res = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', 'text/plain', 'application/vnd.ms-excel'], copyToCacheDirectory: true });
      if (res.canceled || !res.assets?.length) return;
      setCsv(await (await fetch(res.assets[0].uri)).text());
      setDone(null);
    });

  const check = () =>
    attempt(async () => {
      setDone(null);
      setChecked({ csv, res: await previewImport(csv) });
    });

  const run = () =>
    attempt(async () => {
      const res = await runImport(csv);
      setDone(res);
      setChecked(null);
      onDone();
    });

  const shown = done ?? preview;
  const created = done?.results.filter((r) => r.status === 'created').length ?? 0;

  return (
    <View style={styles.panel}>
      <Text accessibilityRole="header" style={styles.title}>
        {t('admin.import.title')}
      </Text>
      <Body>{t('admin.import.help')}</Body>
      <View style={styles.row}>
        <Button label={t('admin.import.file')} variant="outline" compact onPress={pick} disabled={busy} />
      </View>
      <TextField
        label={t('admin.import.field')}
        value={csv}
        onChangeText={(v) => {
          setCsv(v);
          setDone(null);
        }}
        placeholder={'email,nom,rol,telefon,idioma,federat\nanna@exemple.cat,Anna Puig,soci,600111222,ca,sí'}
        multiline
        autoCapitalize="none"
        autoCorrect={false}
        style={styles.csv}
      />
      <View style={styles.row}>
        <Button label={t('admin.import.preview')} variant="outline" onPress={check} disabled={busy || !csv.trim()} />
        {preview && !preview.headerError && fresh > 0 ? <Button label={t('admin.import.run', { count: fresh })} onPress={run} disabled={busy} /> : null}
      </View>
      {busy ? <Notice>{t('admin.import.working')}</Notice> : null}
      {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
      {shown?.headerError ? <Notice tone="error">{t(`admin.import.headerErrors.${shown.headerError}`)}</Notice> : null}
      {preview && !preview.headerError && fresh === 0 ? <Notice>{t('admin.import.nothingNew')}</Notice> : null}
      {done ? <Notice tone="success">{t('admin.import.done', { created, total: done.results.length })}</Notice> : null}
      {shown && !shown.headerError ? (
        <View style={styles.list}>
          {shown.results.map((r) => (
            <Text key={r.line} style={[styles.line, r.status === 'invalid' || r.status === 'error' ? styles.bad : r.status === 'exists' ? styles.muted : null]}>
              {lineText(r, t)}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function lineText(r: ImportResult & { emailSent?: boolean }, t: TFunction): string {
  if (r.status === 'invalid') return t('admin.import.invalidLine', { line: r.line, email: r.email || '—', problem: t(`admin.import.problems.${r.problem}`) });
  const status = r.status === 'created' && r.emailSent === false ? 'createdNoEmail' : r.status;
  return t('admin.import.line', { email: r.email, name: r.fullName, role: t(`admin.import.roles.${r.role}`), status: t(`admin.import.status.${status}`) });
}

const styles = StyleSheet.create({
  panel: { gap: space.md, padding: space.md, borderWidth: 1, borderColor: colors.ink, borderRadius: radius.panel, backgroundColor: colors.paperRaised },
  title: { fontFamily: fonts.condensed, fontSize: 22, textTransform: 'uppercase', color: colors.ink },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  csv: { minHeight: 140, fontFamily: fonts.mono, fontSize: 13, textAlignVertical: 'top' },
  list: { gap: 6 },
  line: { fontFamily: fonts.mono, fontSize: 13, lineHeight: 19, color: colors.ink },
  bad: { color: colors.danger },
  muted: { color: colors.muted },
});
