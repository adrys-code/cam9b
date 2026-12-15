import { setStringAsync } from 'expo-clipboard';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, Text, View, type TextStyle } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { env } from '@/lib/env';
import { useLoader } from '@/lib/useLoader';
import { useViewportWidth } from '@/public/useWide';
import { EditableSection } from '@/sections/EditableSection';
import { DataPanel, SectionBand, SectionHeadline, SectionLabel, SectionParagraphs, SectionPhotos } from '@/sections/parts';
import { clamp, colors, fonts, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { ExternalButtonLink } from '@/ui/ExternalButtonLink';
import { MonoLabel } from '@/ui/MonoLabel';
import { fieldInput } from '@/ui/TextField';

import { myCalendarToken } from './api';
import { subscribeLinks } from './googleCalendar';

const noToken = () => Promise.resolve(null);

async function copy(text: string): Promise<boolean> {
  if (Platform.OS !== 'web') return setStringAsync(text).catch(() => false);
  if (typeof navigator === 'undefined' || !navigator.clipboard) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * "Subscriu-te al calendari del club" band on /calendari: the public iCalendar feed (/calendari.ics on
 * the site, proxying the calendar-feed Edge Function) added to Google Calendar by URL, to Apple Calendar & co. through webcal://, or
 * copied by hand. Subscribers get new public events on their own.
 * Members and admins get their personal feed instead (/calendari-socis.ics?k=<token>, every event,
 * private outings and meetings too) once my_calendar_token() answers; the public one until then.
 */
export function SubscribeCalendar({ last }: { last?: boolean }) {
  const { t } = useTranslation();
  const width = useViewportWidth();
  const { role, session } = useAuth();
  const isMember = role === 'member' || role === 'admin';
  const userId = session?.user.id;
  // One fetch per signed-in member (a new user or role refetches); nobody else asks for a token.
  const fetchToken = useMemo(() => (isMember && userId ? () => myCalendarToken() : noToken), [isMember, userId]);
  const { data: token } = useLoader(fetchToken);
  const { personal, links } = subscribeLinks(env.siteUrl, role, token);
  const [copied, setCopied] = useState(false);

  // The head is editable; the buttons and the feed URL stay automatic (on a paper panel on ink).
  return (
    <EditableSection address="calendari/subscriu" last={last}>
      {(c) => (
        <SectionBand c={c} rule innerStyle={{ paddingVertical: clamp(56, 7, 104, width), gap: space.lg }}>
          <SectionLabel c={c} />
          <SectionHeadline c={c} size="band" />
          <SectionParagraphs c={c} style={styles.text} />
          <SectionPhotos c={c} style={{ maxWidth: 640 }} />
          <DataPanel c={c} style={{ gap: space.lg, alignSelf: 'flex-start', maxWidth: '100%' }}>
            <View style={styles.buttons}>
              <ExternalButtonLink url={links.google} label={t('events.calendar.subscribeGoogle')} variant="primary" />
              <ExternalButtonLink url={links.webcal} label={t('events.calendar.subscribeApple')} newTab={false} />
            </View>
            <View style={styles.copyBlock}>
              <MonoLabel size={11}>{t('events.calendar.subscribeUrl')}</MonoLabel>
              <View style={styles.copyRow}>
                <Text selectable style={urlStyle}>
                  {links.https}
                </Text>
                <Button
                  label={t(copied ? 'events.calendar.subscribeCopied' : 'events.calendar.subscribeCopy')}
                  variant="outline"
                  onPress={() => copy(links.https).then(setCopied)}
                />
              </View>
            </View>
            <MonoLabel size={11} tone="muted">
              {t(personal ? 'events.calendar.subscribeNoteMember' : 'events.calendar.subscribeNote')}
            </MonoLabel>
          </DataPanel>
        </SectionBand>
      )}
    </EditableSection>
  );
}

const styles = StyleSheet.create({
  // Body's look (16/25), as the band had before it became editable.
  text: { fontFamily: fonts.body, fontSize: 16, lineHeight: 25, maxWidth: 640 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  copyBlock: { gap: space.sm, maxWidth: 760 },
  copyRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, alignItems: 'stretch' },
});

// The URL in the input box look. Long: it breaks anywhere rather than overflowing a phone.
const urlStyle = {
  ...fieldInput,
  flexGrow: 1,
  flexBasis: 260,
  minWidth: 0,
  fontFamily: fonts.mono,
  fontSize: 13,
  color: colors.ink,
  ...(Platform.OS === 'web' ? { wordBreak: 'break-all' } : null),
} as TextStyle;
