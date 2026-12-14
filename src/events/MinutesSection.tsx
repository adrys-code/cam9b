import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { ExternalLink } from '@/ui/ExternalLink';
import { Body, Notice } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

import { EventError, saveMinutes } from './api';

type Props = {
  eventId: string;
  text: string | null;
  fileUrl: string | null;
  /** Organizer (or admin) after the meeting: may write the minutes. */
  canEdit: boolean;
  userId: string | null;
  onSaved: () => void;
};

// Text only: expo-document-picker is not a dependency, so files cannot be picked here yet.
export function MinutesSection({ eventId, text, fileUrl, canEdit, userId, onSaved }: Props) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(text ?? '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ key: string; tone: 'error' | 'success' } | null>(null);

  const save = async () => {
    if (!userId) return;
    setBusy(true);
    setMessage(null);
    try {
      await saveMinutes(eventId, { text: draft, userId });
      setMessage({ key: 'events.minutes.saved', tone: 'success' });
      onSaved();
    } catch (e) {
      setMessage({ key: e instanceof EventError ? e.key : 'common.error', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.wrap}>
      <Text accessibilityRole="header" style={styles.title}>
        {t('events.minutes.title')}
      </Text>
      {!canEdit && text ? <Body>{text}</Body> : null}
      {!canEdit && !text && !fileUrl ? <Body>{t('events.minutes.empty')}</Body> : null}
      {fileUrl ? (
        <ExternalLink url={fileUrl} style={styles.link}>
          {t('events.minutes.file')}
        </ExternalLink>
      ) : null}
      {canEdit ? (
        <>
          <TextField
            label={t('events.minutes.text')}
            value={draft}
            onChangeText={setDraft}
            multiline
            style={{ minHeight: 140, paddingTop: 12 }}
          />
          <Button label={t('events.minutes.save')} variant="primary" onPress={save} loading={busy} disabled={!userId} />
        </>
      ) : null}
      {message ? <Notice tone={message.tone}>{t(message.key)}</Notice> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  title: { fontFamily: fonts.condensed, fontSize: 24, lineHeight: 26, textTransform: 'uppercase', color: colors.ink },
  link: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.accentText },
});
