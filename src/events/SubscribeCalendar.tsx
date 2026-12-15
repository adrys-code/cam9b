import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, Text, View, type TextStyle } from 'react-native';

import { env } from '@/lib/env';
import { useViewportWidth } from '@/public/useWide';
import { clamp, colors, fonts, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { ExternalButtonLink } from '@/ui/ExternalButtonLink';
import { Headline } from '@/ui/Headline';
import { MonoLabel } from '@/ui/MonoLabel';
import { SectionContainer } from '@/ui/Section';
import { Body } from '@/ui/Text';
import { fieldInput } from '@/ui/TextField';

import { clubFeedLinks } from './googleCalendar';

async function copy(text: string): Promise<boolean> {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined' || !navigator.clipboard) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * "Subscriu-te al calendari del club" band on /calendari: the public iCalendar feed (calendar-feed
 * Edge Function) added to Google Calendar by URL, to Apple Calendar & co. through webcal://, or
 * copied by hand. Subscribers get new public events on their own.
 */
export function SubscribeCalendar() {
  const { t } = useTranslation();
  const width = useViewportWidth();
  const links = clubFeedLinks(env.supabaseUrl);
  const [copied, setCopied] = useState(false);

  return (
    <SectionContainer rule innerStyle={{ paddingVertical: clamp(56, 7, 104, width), gap: space.lg }}>
      <Headline line1={t('events.calendar.subscribeTitle')} line2={t('events.calendar.subscribeTitleAccent')} size="band" />
      <Body style={styles.text}>{t('events.calendar.subscribeText')}</Body>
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
          {Platform.OS === 'web' ? (
            <Button
              label={t(copied ? 'events.calendar.subscribeCopied' : 'events.calendar.subscribeCopy')}
              variant="outline"
              onPress={() => copy(links.https).then(setCopied)}
            />
          ) : null}
        </View>
      </View>
      <MonoLabel size={11} tone="muted">
        {t('events.calendar.subscribeNote')}
      </MonoLabel>
    </SectionContainer>
  );
}

const styles = StyleSheet.create({
  text: { maxWidth: 640 },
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
