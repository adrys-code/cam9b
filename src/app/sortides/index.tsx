import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useLoader } from '@/lib/useLoader';
import { useWide } from '@/public/useWide';
import { listReports } from '@/sortides/api';
import { ReportCard, sortNewestFirst } from '@/sortides/ReportCard';
import { colors, fonts, space } from '@/theme/tokens';

export default function SortidesScreen() {
  const { t } = useTranslation();
  const wide = useWide();
  const fetchReports = useCallback(() => listReports(), []);
  const { data } = useLoader(fetchReports);
  const reports = data ? sortNewestFirst(data) : undefined;
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.page}>
      <View style={styles.inner}>
        <Text role="heading" aria-level={1} style={styles.h1}>
          {t('sortides.title')}
        </Text>
        <Text style={styles.p}>{t('sortides.intro')}</Text>
        {reports === undefined ? <Text style={styles.p}>{t('common.loading')}</Text> : null}
        {reports?.length === 0 ? <Text style={styles.p}>{t('sortides.empty')}</Text> : null}
        <View style={styles.grid}>
          {reports?.map((r) => (
            <ReportCard key={r.eventId} report={r} width={wide ? '31.5%' : '100%'} />
          ))}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: space.lg, alignItems: 'center' },
  inner: { width: '100%', maxWidth: 1200, gap: 20, paddingVertical: 32 },
  h1: { fontFamily: fonts.heading, fontSize: 36, color: colors.body },
  p: { fontFamily: fonts.body, fontSize: 18, lineHeight: 29, color: colors.sub },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 24 },
});
