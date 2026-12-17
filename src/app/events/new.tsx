import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/auth/AuthProvider';
import { useRequireRole } from '@/auth/useRequireRole';
import { createEvent, uploadEventCover } from '@/events/api';
import { EventForm } from '@/events/EventForm';
import { saveEventPhoto, type PhotoChange } from '@/events/photo';
import { parseKind } from '@/events/KindChooser';
import { toEventInsert, type EventFormValues } from '@/events/schema';
import { saveTracks } from '@/events/trackApi';
import { Screen } from '@/ui/Screen';
import { Title } from '@/ui/Text';
import type { FocusPoint } from '@/events/coverFocus';

export default function NewEventScreen() {
  const { t } = useTranslation();
  const { allowed } = useRequireRole('member');
  const { session } = useAuth();
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  if (!allowed || !session) return null;
  const userId = session.user.id;

  const onSubmit = async (values: EventFormValues, coverUri: string | null, focus: FocusPoint | null, photo: PhotoChange) => {
    const cover_path = coverUri ? await uploadEventCover(userId, coverUri) : null;
    const cover_focus = cover_path && focus ? { path: cover_path, ...focus } : null;
    const id = await createEvent({ ...toEventInsert(values), cover_path, cover_focus });
    // The GPX files and the body photo need the event's id: uploaded once the row exists.
    await saveTracks(id, values.tracks ?? [], []);
    await saveEventPhoto(id, photo, null);
    router.replace(`/events/${id}` as Href);
  };

  return (
    <Screen maxWidth={640}>
      <Title>{t('events.form.newTitle')}</Title>
      <EventForm initialKind={parseKind(kind)} onSubmit={onSubmit} />
    </Screen>
  );
}
