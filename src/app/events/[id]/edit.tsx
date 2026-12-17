import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/auth/AuthProvider';
import { useRequireRole } from '@/auth/useRequireRole';
import { coverUrl, deleteEvent, EventError, getEvent, getWhatsappLink, updateEvent, uploadEventCover } from '@/events/api';
import { EventForm } from '@/events/EventForm';
import { eventPhotoUrl, saveEventPhoto, type PhotoChange } from '@/events/photo';
import { toEventFormValues, toEventInsert, type EventFormValues } from '@/events/schema';
import { listTracks, saveTracks } from '@/events/trackApi';
import { useLoader } from '@/lib/useLoader';
import { Button } from '@/ui/Button';
import { confirm } from '@/ui/confirm';
import { Screen } from '@/ui/Screen';
import { Body, Notice, Title } from '@/ui/Text';
import { focusFor, sameFocus, type FocusPoint } from '@/events/coverFocus';


export default function EditEventScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { allowed } = useRequireRole('user');
  const { role, session } = useAuth();
  const fetcher = useCallback(async () => {
    const [event, whatsappUrl, tracks] = await Promise.all([getEvent(id), getWhatsappLink(id), listTracks(id)]);
    // The body photo's preview: the bucket is private, so a signed URL.
    return [event, whatsappUrl, tracks, await eventPhotoUrl(event?.photo_path ?? null)] as const;
  }, [id]);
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
  const [event, whatsappUrl, tracks, photoUrl] = data;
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
  const onSubmit = async (values: EventFormValues, coverUri: string | null, focus: FocusPoint | null, photo: PhotoChange) => {
    const input = toEventInsert(values);
    // Only touch cover_path when a new image was picked; updateEvent patches the keys it gets.
    const coverPath = coverUri ? await uploadEventCover(userId, coverUri) : event.cover_path;
    const patch: Parameters<typeof updateEvent>[1] = coverUri ? { ...input, cover_path: coverPath } : { ...input };
    // The cover's point, tied to the photo it was set on; only sent when it changed.
    if (coverUri || !sameFocus(focus, savedFocus)) patch.cover_focus = focus && coverPath ? { path: coverPath, ...focus } : null;
    await updateEvent(event.id, patch);
    await saveTracks(event.id, values.tracks ?? [], tracks);
    await saveEventPhoto(event.id, photo, event.photo_path);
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
      <EventForm initial={toEventFormValues(event, whatsappUrl, tracks)} initialCoverUrl={coverUrl(event.cover_path)} initialFocus={savedFocus} initialPhotoUrl={photoUrl} onSubmit={onSubmit} />
      {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
      <Button label={t('events.form.delete')} variant="danger" loading={deleting} onPress={onDelete} />
    </Screen>
  );
}
