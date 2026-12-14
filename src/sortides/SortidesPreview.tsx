import { Link } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { useLoader } from '@/lib/useLoader';
import { Section } from '@/public/Section';
import { useWide } from '@/public/useWide';
import { colors, fonts } from '@/theme/tokens';
import { listReports } from './api';
import { ReportCard } from './ReportCard';

/** Home section: the last 3 reports and a link to all of them. Hidden until there is at least one. */
export function SortidesPreview() {
  const { t } = useTranslation();
  const wide = useWide();
  const fetchReports = useCallback(() => listReports(3), []);
  const { data } = useLoader(fetchReports);
  if (!data?.length) return null;
  return (
    <Section id="sortides" style={{ paddingBottom: 72 }} innerStyle={{ gap: 24 }}>
      <Text accessibilityRole="header" aria-level={2} style={styles.heading}>
        {t('sortides.title')}
      </Text>
      <Text style={styles.p}>{t('sortides.intro')}</Text>
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 24 }}>
        {data.map((r) => (
          <View key={r.eventId} style={{ flex: wide ? 1 : undefined, maxWidth: wide ? '33%' : undefined }}>
            <ReportCard report={r} />
          </View>
        ))}
      </View>
      <Link href="/sortides" style={styles.more}>{`${t('sortides.seeAll')} →`}</Link>
    </Section>
  );
}

const styles = StyleSheet.create({
  heading: { fontFamily: fonts.heading, fontSize: 36, lineHeight: 41, color: colors.body },
  p: { fontFamily: fonts.body, fontSize: 18, lineHeight: 29, color: colors.sub },
  // One style object, not an array: expo-router's Link writes web styles straight to the <a>.
  more: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.primary },
});
