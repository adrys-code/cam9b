import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { colors, fonts, space } from '@/theme/tokens';

type Section = { h: string; p: string };

// Public privacy policy, linked from the footer and from Google's OAuth consent screen.
export default function PrivacyScreen() {
  const { t } = useTranslation();
  const sections = t('privacy.sections', { returnObjects: true }) as Section[];
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.page}>
      <View style={styles.inner}>
        <Text role="heading" aria-level={1} style={styles.h1}>{t('privacy.title')}</Text>
        <Text style={styles.small}>{t('privacy.updated')}</Text>
        {sections.map((s) => (
          <View key={s.h} style={{ gap: 6 }}>
            <Text role="heading" aria-level={2} style={styles.h2}>{s.h}</Text>
            <Text style={styles.p}>{s.p}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: space.lg, alignItems: 'center' },
  inner: { width: '100%', maxWidth: 720, gap: 20, paddingVertical: 32 },
  h1: { fontFamily: fonts.heading, fontSize: 36, color: colors.body },
  h2: { fontFamily: fonts.bodySemiBold, fontSize: 20, color: colors.body },
  p: { fontFamily: fonts.body, fontSize: 16, lineHeight: 26, color: colors.sub },
  small: { fontFamily: fonts.body, fontSize: 14, color: colors.sub },
});
