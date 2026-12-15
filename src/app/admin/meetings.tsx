import { Link, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { AdminTabs } from '@/admin/AdminTabs';
import { listAdminMeetings } from '@/events/api';
import { shortDate } from '@/events/dates';
import { groupByYear, minutesDate, minutesStatus, type AdminMeeting } from '@/events/meetings';
import { minutesUrl } from '@/events/minutes';
import { MinutesSection } from '@/events/MinutesSection';
import { useLoader } from '@/lib/useLoader';
import { useNow } from '@/lib/useNow';
import { colors, fonts, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Chip } from '@/ui/Chip';
import { MonoLabel } from '@/ui/MonoLabel';
import { Screen } from '@/ui/Screen';
import { Body, Notice, Title } from '@/ui/Text';

// null = the list could not be loaded (e.g. not an admin any more).
const fetchMeetings = () => listAdminMeetings().catch(() => null);

/** The minutes editor of one meeting (the meeting page's MinutesSection), with a signed link to the current file. */
function MinutesPanel({ meeting, onSaved }: { meeting: AdminMeeting; onSaved: () => void }) {
  const path = meeting.minutes_path;
  const fetchUrl = useCallback(() => (path ? minutesUrl(path) : Promise.resolve(null)), [path]);
  const { data: fileUrl } = useLoader(fetchUrl);
  return (
    <MinutesSection
      eventId={meeting.id}
      text={meeting.minutes_text}
      fileUrl={fileUrl ?? null}
      hasFile={!!path}
      canEdit
      updatedAt={meeting.minutes_updated_at}
      onSaved={onSaved}
    />
  );
}

/**
 * Admin "Reunions": every meeting by year (newest first) with its minutes status, and the minutes
 * editor inline, so an admin uploads or replaces the minutes without hunting the meeting in the
 * calendar. Past meetings only can get minutes (as on the meeting page).
 */
export default function MeetingsScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'es' ? 'es' : 'ca';
  const now = useNow();
  const { data: meetings, reload } = useLoader(fetchMeetings);
  const [open, setOpen] = useState<string | null>(null);

  const status = (m: AdminMeeting) => {
    const s = minutesStatus(m);
    if (s.kind === 'none') return <Chip label={t('admin.meetings.none')} kind="outline" />;
    return (
      <Chip
        label={s.updatedAt ? t('admin.meetings.uploaded', { date: minutesDate(s.updatedAt, lang) }) : t('admin.meetings.uploadedNoDate')}
        kind="success"
      />
    );
  };

  return (
    <Screen maxWidth={720}>
      <AdminTabs />
      <Title>{t('admin.meetings.title')}</Title>
      <Body style={styles.intro}>{t('admin.meetings.intro')}</Body>
      {meetings === null ? <Notice tone="error">{t('common.error')}</Notice> : null}
      {meetings === undefined ? <MonoLabel tone="muted">{t('common.loading')}</MonoLabel> : null}
      {meetings?.length === 0 ? <Body>{t('admin.meetings.empty')}</Body> : null}
      {groupByYear(meetings ?? []).map((group) => (
        <View key={group.year} style={styles.year}>
          <Text accessibilityRole="header" aria-level={2} style={styles.yearTitle}>
            {String(group.year)}
          </Text>
          {group.meetings.map((m) => {
            const past = now !== null && new Date(m.starts_at).getTime() < now;
            const isOpen = open === m.id;
            const hasAny = minutesStatus(m).kind === 'uploaded';
            const action = t(hasAny ? 'admin.meetings.edit' : 'admin.meetings.upload');
            return (
              <View key={m.id} testID={`meeting-${m.id}`} style={styles.row}>
                <View style={styles.rowHead}>
                  <View style={styles.rowText}>
                    <MonoLabel size={11} tone="muted">
                      {shortDate(m.starts_at, lang, group.year)}
                    </MonoLabel>
                    <Link href={`/events/${m.id}` as Href} testID="meeting-title" style={styles.title}>
                      {m.title}
                    </Link>
                    <View style={styles.statusRow}>{status(m)}</View>
                  </View>
                  {past ? (
                    <Button
                      label={isOpen ? t('admin.meetings.close') : action}
                      accessibilityLabel={isOpen ? t('admin.meetings.close') : t('admin.meetings.actionLabel', { action, title: m.title })}
                      variant={isOpen ? 'primary' : 'outline'}
                      pill
                      onPress={() => setOpen(isOpen ? null : m.id)}
                    />
                  ) : (
                    <MonoLabel size={11} tone="muted">
                      {t('admin.meetings.upcoming')}
                    </MonoLabel>
                  )}
                </View>
                {isOpen ? <MinutesPanel meeting={m} onSaved={reload} /> : null}
              </View>
            );
          })}
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { color: colors.muted },
  year: { gap: 0 },
  yearTitle: { fontFamily: fonts.serifItalic, fontSize: 34, lineHeight: 38, color: colors.ink, paddingTop: space.md, paddingBottom: space.sm, borderBottomWidth: 2, borderBottomColor: colors.ink },
  row: { paddingVertical: space.md, gap: space.md, borderBottomWidth: 1, borderBottomColor: colors.hairline },
  rowHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  rowText: { flexGrow: 1, flexShrink: 1, flexBasis: 220, gap: 4 },
  title: { fontFamily: fonts.bodySemiBold, fontSize: 17, lineHeight: 22, color: colors.ink, textDecorationLine: 'none', alignSelf: 'flex-start' },
  statusRow: { flexDirection: 'row', paddingTop: 2 },
});
