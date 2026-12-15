import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { colors, radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { ExternalButtonLink } from '@/ui/ExternalButtonLink';
import { MonoLabel } from '@/ui/MonoLabel';

type Props = {
  /** Google Calendar's pre-filled "add event" page (googleCalendarUrl). */
  googleUrl: string;
  /** The .ics (Apple Calendar, Outlook...): a download on web, the calendar app on the phone. */
  onDownloadIcs?: () => void;
};

/**
 * "Afegir al calendari" on an upcoming event: a labelled group (like the WhatsApp group) with two
 * compact outline buttons side by side, wrapping on narrow asides: Google Calendar (a real link, new
 * tab) and the .ics download for Apple / Outlook.
 */
export function AddToCalendar({ googleUrl, onDownloadIcs }: Props) {
  const { t } = useTranslation();
  return (
    <View style={styles.group}>
      <MonoLabel size={11}>{t('events.page.addToCalendar')}</MonoLabel>
      <View style={styles.row}>
        <ExternalButtonLink url={googleUrl} label={t('events.page.calendarGoogle')} compact style={styles.option} />
        {onDownloadIcs ? <Button label={t('events.page.calendarIcs')} variant="outline" compact onPress={onDownloadIcs} style={styles.option} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { padding: space.md, gap: 10, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.ink, borderRadius: radius.panel },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  option: { flexGrow: 1, flexBasis: 140 },
});
