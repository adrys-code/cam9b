import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, space, tracking } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { ExternalLink } from '@/ui/ExternalLink';
import { MonoLabel } from '@/ui/MonoLabel';
import { Body, Notice } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

import { EventError, saveMinutes } from './api';
import { minutesDate } from './meetings';
import { pickMinutesFile, pickMinutesPhoto, removeMinutes, uploadMinutes, type MinutesFile } from './minutes';

type Props = {
  eventId: string;
  text: string | null;
  /** Signed URL of the minutes file (members only), null when there is none. */
  fileUrl: string | null;
  /** Whether the meeting has a file, even if it could not be signed. */
  hasFile: boolean;
  /** Organizer (or admin) after the meeting: may write the minutes and upload the file. */
  canEdit: boolean;
  /** When the text or file last changed (events.minutes_updated_at); shown while there are minutes. */
  updatedAt?: string | null;
  onSaved: () => void;
};

type Message = { key: string; tone: 'error' | 'success' };

export function MinutesSection({ eventId, text, fileUrl, hasFile, canEdit, updatedAt, onSaved }: Props) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'es' ? 'es' : 'ca';
  const updated = updatedAt && (!!text?.trim() || hasFile) ? minutesDate(updatedAt, lang) : null;
  const [draft, setDraft] = useState(text ?? '');
  const [busy, setBusy] = useState<'text' | 'file' | 'remove' | null>(null);
  const [message, setMessage] = useState<Message | null>(null);

  const run = async (kind: 'text' | 'file' | 'remove', task: () => Promise<string | null>) => {
    setBusy(kind);
    setMessage(null);
    try {
      const key = await task();
      if (key) {
        setMessage({ key, tone: 'success' });
        onSaved();
      }
    } catch (e) {
      setMessage({ key: e instanceof EventError ? e.key : 'common.error', tone: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const save = () =>
    run('text', async () => {
      await saveMinutes(eventId, { text: draft });
      return 'events.minutes.saved';
    });

  const upload = (pick: () => Promise<MinutesFile | null>) =>
    run('file', async () => {
      const file = await pick();
      if (!file) return null;
      await uploadMinutes(eventId, file);
      return 'events.minutes.uploaded';
    });

  const remove = () =>
    run('remove', async () => {
      await removeMinutes(eventId);
      return 'events.minutes.removed';
    });

  return (
    <Card>
      <Text accessibilityRole="header" style={styles.title}>
        {t('events.minutes.title')}
      </Text>
      {updated ? (
        <MonoLabel size={11} tone="muted">
          {t('events.minutes.updated', { date: updated })}
        </MonoLabel>
      ) : null}
      {!canEdit && text ? <Body>{text}</Body> : null}
      {!canEdit && !text && !fileUrl ? <Body>{t('events.minutes.empty')}</Body> : null}
      {fileUrl ? (
        <ExternalLink url={fileUrl} style={styles.link}>
          {t('events.minutes.view')}
        </ExternalLink>
      ) : null}
      {canEdit ? (
        <>
          <View style={styles.buttons}>
            <Button
              label={t(hasFile ? 'events.minutes.replace' : 'events.minutes.upload')}
              variant="outline"
              compact
              onPress={() => upload(pickMinutesFile)}
              loading={busy === 'file'}
              disabled={busy !== null}
            />
            {/* On web the file picker already offers photos; on phones the gallery is a separate picker. */}
            {Platform.OS !== 'web' ? (
              <Button
                label={t('events.minutes.photo')}
                variant="outline"
                compact
                onPress={() => upload(pickMinutesPhoto)}
                disabled={busy !== null}
              />
            ) : null}
            {hasFile ? (
              <Button
                label={t('events.minutes.remove')}
                variant="ghost"
                compact
                onPress={remove}
                loading={busy === 'remove'}
                disabled={busy !== null}
              />
            ) : null}
          </View>
          <TextField
            label={t('events.minutes.text')}
            value={draft}
            onChangeText={setDraft}
            multiline
            style={styles.textArea}
          />
          <Button label={t('events.minutes.save')} variant="primary" onPress={save} loading={busy === 'text'} disabled={busy !== null} />
        </>
      ) : null}
      {message ? <Notice tone={message.tone}>{t(message.key)}</Notice> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.condensed, fontSize: 24, lineHeight: 26, textTransform: 'uppercase', color: colors.ink },
  link: {
    fontFamily: fonts.monoMedium,
    fontSize: 13,
    letterSpacing: tracking(13, 0.12),
    textTransform: 'uppercase',
    textDecorationLine: 'underline',
    color: colors.ink,
  },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  textArea: { minHeight: 140, paddingTop: 12 },
});
