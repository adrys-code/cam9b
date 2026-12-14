import { StyleSheet, Text, type TextProps } from 'react-native';

import { colors, fonts } from '@/theme/tokens';

export function Title(props: TextProps) {
  return <Text accessibilityRole="header" {...props} style={[styles.title, props.style]} />;
}
export function Body(props: TextProps) {
  return <Text {...props} style={[styles.body, props.style]} />;
}
export function Notice({ tone = 'info', ...props }: TextProps & { tone?: 'info' | 'error' | 'success' }) {
  const color = tone === 'error' ? colors.danger : tone === 'success' ? colors.success : colors.sub;
  return <Text accessibilityLiveRegion="polite" {...props} style={[styles.body, { color }, props.style]} />;
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.heading, fontSize: 28, color: colors.primary },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24, color: colors.body },
});
