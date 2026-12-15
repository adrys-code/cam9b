import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { useRequireRole } from '@/auth/useRequireRole';
import { coverUrl, deleteEvent, EventError, getEvent, getWhatsappLink, updateEvent, uploadEventCover } from '@/events/api';
import { EventForm } from '@/events/EventForm';
import { toEventFormValues, toEventInsert, type EventFormValues } from '@/events/schema';
import { saveTrack } from '@/events/trackApi';
import { useLoader } from '@/lib/useLoader';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Body, Notice, Title } from '@/ui/Text';
import { focusFor, sameFocus, type FocusPoint } from '@/events/coverFocus';

function confirm(message: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(message));
  return new Promise((resolve) =>
    Alert.alert('', message, [
      { text: 'No', style: 'cancel', onPress: () => resolve(false) },
      { text: 'OK', style: 'destructive', onPress: () => resolve(true) },
    ]),
  );
}

export default function EditEventScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { allowed } = useRequireRole('user');
  const { role, session } = useAuth();
  const fetcher = useCallback(() => Promise.all([getEvent(id), getWhatsappLink(id)]), [id]);
  const { data } = useLoader(fetcher);
  const [deleting, setDeleting] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  if (!allowed || !session) return null;
  if (!data) {
    return (
      <Screen>
        <Body>{t('common.loading')}</Body>
      </Screen>
    );
  }
  const [event, whatsappUrl] = data;
  if (!event) {
    return (
      <Screen>
        <Notice tone="error">{t('events.form.notFound')}</Notice>
      </Screen>
    );
  }
  // Admins may edit any event, including seeded ones without a creator (created_by null).
  const canEdit = role === 'admin' || event.created_by === session.user.id;
  if (!canEdit) {
    return (
      <Screen>
        <Notice tone="error">{t('events.form.notAllowed')}</Notice>
      </Screen>
    );
  }

  const userId = session.user.id;
  const savedFocus = focusFor(event.cover_focus, event.cover_path);
  const onSubmit = async (values: EventFormValues, coverUri: string | null, focus: FocusPoint | null) => {
    const input = toEventInsert(values);
    // Only touch cover_path when a new image was picked; updateEvent patches the keys it gets.
    const coverPath = coverUri ? await uploadEventCover(userId, coverUri) : event.cover_path;
    const patch: Parameters<typeof updateEvent>[1] = coverUri ? { ...input, cover_path: coverPath } : { ...input };
    // The cover's point, tied to the photo it was set on; only sent when it changed.
    if (coverUri || !sameFocus(focus, savedFocus)) patch.cover_focus = focus && coverPath ? { path: coverPath, ...focus } : null;
    await updateEvent(event.id, patch);
    await saveTrack(event.id, values, event.track_path);
    router.replace(`/events/${event.id}` as Href);
  };

  const onDelete = async () => {
    if (!(await confirm(t('events.form.confirmDelete')))) return;
    setErrorKey(null);
    setDeleting(true);
    try {
      await deleteEvent(event.id);
      router.replace('/calendari' as Href);
    } catch (e) {
      setErrorKey(e instanceof EventError ? e.key : 'common.error');
      setDeleting(false);
    }
  };

  return (
    <Screen maxWidth={640}>
      <Title>{t('events.form.editTitle')}</Title>
      <EventForm initial={toEventFormValues(event, whatsappUrl)} initialCoverUrl={coverUrl(event.cover_path)} initialFocus={savedFocus} onSubmit={onSubmit} />
      {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
      <Button label={t('events.form.delete')} variant="danger" loading={deleting} onPress={onDelete} />
    </Screen>
  );
}
