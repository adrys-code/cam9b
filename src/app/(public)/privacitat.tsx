import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useViewportWidth } from '@/public/useWide';
import { clamp, colors, fonts } from '@/theme/tokens';
import { PageHeader } from '@/ui/PageTop';
import { Page } from '@/ui/Screen';
import { SectionContainer } from '@/ui/Section';

type Section = { h: string; p: string };

// Public privacy policy, linked from the footer and from Google's OAuth consent screen.
export default function PrivacyScreen() {
  const { t } = useTranslation();
  const width = useViewportWidth();
  const sections = t('privacy.sections', { returnObjects: true }) as Section[];
  return (
    <Page>
      <PageHeader eyebrow={t('privacy.updated')} title={{ line1: t('privacy.title') }} maxWidth={960} />
      <SectionContainer innerStyle={{ paddingTop: 16, paddingBottom: clamp(80, 10, 140, width), maxWidth: 960 }}>
        <View style={styles.list}>
          {sections.map((s, i) => (
            <View key={s.h} style={styles.row}>
              <Text style={styles.n}>{String(i + 1).padStart(2, '0')}</Text>
              <View style={{ flex: 1, gap: 8 }}>
                <Text role="heading" aria-level={2} style={styles.h2}>
                  {s.h}
                </Text>
                <Text style={styles.p}>{s.p}</Text>
              </View>
            </View>
          ))}
        </View>
      </SectionContainer>
    </Page>
  );
}

const styles = StyleSheet.create({
  list: { borderTopWidth: 2, borderTopColor: colors.ink },
  row: { flexDirection: 'row', gap: 20, paddingVertical: 22, borderBottomWidth: 1, borderBottomColor: colors.ink },
  n: { width: 48, fontFamily: fonts.display, fontSize: 32, lineHeight: 32, color: colors.mustardText },
  h2: { fontFamily: fonts.serif, fontSize: 28, lineHeight: 32, color: colors.ink },
  p: { fontFamily: fonts.body, fontSize: 17, lineHeight: 27, color: colors.ink },
});
