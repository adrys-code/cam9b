import { Link, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { hasRole, useAuth } from '@/auth/AuthProvider';
import { formatEventDate } from '@/events/dates';
import { useLoader } from '@/lib/useLoader';
import { getReport, listAttendees, type Attendee } from '@/sortides/api';
import { photoUrl } from '@/sortides/photos';
import { colors, fonts, radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { ExternalLink } from '@/ui/ExternalLink';

const noAttendees = (): Promise<Attendee[]> => Promise.resolve([]);

export default function ReportScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'es' ? 'es' : 'ca';
  const { id } = useLocalSearchParams<{ id: string }>();
  const { role, session } = useAuth();
  const member = hasRole(role, 'member');
  const [enlarged, setEnlarged] = useState<string | null>(null);

  const fetchReport = useCallback(() => getReport(id), [id]);
  const { data: report } = useLoader(fetchReport);
  // Names of who went are for members only (the database also returns no rows to anyone else).
  const fetchAttendees = useCallback(() => (member ? listAttendees(id) : noAttendees()), [id, member]);
  const { data: attendees } = useLoader(fetchAttendees);

  if (report === undefined) {
    return (
      <Page>
        <Text style={styles.p}>{t('common.loading')}</Text>
      </Page>
    );
  }
  if (report === null) {
    return (
      <Page>
        <Text style={styles.p}>{t('sortides.notFound')}</Text>
        <Link href="/sortides" style={styles.link}>{`← ${t('sortides.title')}`}</Link>
      </Page>
    );
  }

  const { event } = report;
  const organizer = role === 'admin' || (!!session && event.created_by === session.user.id);

  return (
    <Page>
      <Link href="/sortides" style={styles.link}>{`← ${t('sortides.title')}`}</Link>
      <Text role="heading" aria-level={1} style={styles.h1}>
        {event.title}
      </Text>
      <Text style={styles.date}>{formatEventDate(event.starts_at, event.ends_at, lang)}</Text>
      <Link href={`/events/${event.id}`} style={styles.link}>{`${t('sortides.seeEvent')} →`}</Link>

      {report.body ? <Text style={styles.p}>{report.body}</Text> : null}

      {report.wikiloc_url || report.album_url ? (
        <View style={styles.buttons}>
          {report.wikiloc_url ? (
            <ExternalLink url={report.wikiloc_url} style={styles.pill}>
              {t('sortides.wikiloc')}
            </ExternalLink>
          ) : null}
          {report.album_url ? (
            <ExternalLink url={report.album_url} style={styles.pill}>
              {t('sortides.album')}
            </ExternalLink>
          ) : null}
        </View>
      ) : null}

      {report.photos.length ? (
        <View style={styles.gallery}>
          {report.photos.map((p, i) => (
            <Pressable
              key={p}
              accessibilityRole="imagebutton"
              accessibilityLabel={t('sortides.photo', { n: i + 1 })}
              onPress={() => setEnlarged(photoUrl(p))}
              style={styles.photoWrap}
            >
              <Image source={{ uri: photoUrl(p) }} style={styles.photo} accessibilityIgnoresInvertColors />
            </Pressable>
          ))}
        </View>
      ) : null}

      {member ? (
        <View style={{ gap: 8 }}>
          <Text role="heading" aria-level={2} style={styles.h2}>
            {t('sortides.attendees')}
          </Text>
          {attendees?.map((a) => (
            <Text key={a.user_id} style={styles.p}>
              {a.full_name}
            </Text>
          ))}
          {report.guests ? <Text style={styles.p}>{t('sortides.guests', { guests: report.guests })}</Text> : null}
        </View>
      ) : null}

      {organizer ? (
        <Button label={t('sortides.edit')} variant="outline" onPress={() => router.push(`/sortides/${event.id}/edit`)} />
      ) : null}

      <Modal visible={enlarged !== null} transparent animationType="fade" onRequestClose={() => setEnlarged(null)}>
        <Pressable style={styles.backdrop} onPress={() => setEnlarged(null)} accessibilityRole="button" accessibilityLabel={t('sortides.close')}>
          {enlarged ? <Image source={{ uri: enlarged }} style={styles.big} resizeMode="contain" accessibilityIgnoresInvertColors /> : null}
        </Pressable>
      </Modal>
    </Page>
  );
}

function Page({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.page}>
      <View style={styles.inner}>{children}</View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: space.lg, alignItems: 'center' },
  inner: { width: '100%', maxWidth: 820, gap: 16, paddingVertical: 32 },
  h1: { fontFamily: fonts.heading, fontSize: 36, lineHeight: 42, color: colors.body },
  h2: { fontFamily: fonts.heading, fontSize: 22, color: colors.body, marginTop: 8 },
  date: { fontFamily: fonts.bodyMedium, fontSize: 16, color: colors.sub },
  p: { fontFamily: fonts.body, fontSize: 17, lineHeight: 27, color: colors.body },
  // One style object, not an array: expo-router's Link writes web styles straight to the <a>.
  link: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.primary },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  pill: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 16,
    color: colors.primary,
    borderColor: colors.primary,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  gallery: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  photoWrap: { width: '48%', flexGrow: 1, maxWidth: 400 },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.md, backgroundColor: colors.tint },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.88)', alignItems: 'center', justifyContent: 'center', padding: space.md },
  big: { width: '100%', height: '100%' },
});
