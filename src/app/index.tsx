import { Image, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { colors, fonts } from '@/theme/tokens';

export default function Index() {
  const { t } = useTranslation();
  return (
    <View style={styles.container}>
      <Image source={require('../../assets/logo.png')} style={styles.logo} accessibilityIgnoresInvertColors />
      <Text style={styles.title}>{t('common.appName')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg, gap: 16 },
  logo: { width: 120, height: 120 },
  title: { fontFamily: fonts.heading, fontSize: 32, color: colors.primary },
});
