import { StyleSheet, Text, type TextProps } from 'react-native';

import { colors, fonts } from '@/theme/tokens';

/** Plain page title for forms and utility pages (condensed uppercase). Use <Headline> for designed pages. */
export function Title(props: TextProps) {
  return <Text accessibilityRole="header" {...props} style={[styles.title, props.style]} />;
}
export function Body(props: TextProps) {
  return <Text {...props} style={[styles.body, props.style]} />;
}
/** Serif intro paragraph (26–38 px in the design): descriptions, crònica, quotes. */
export function Lead(props: TextProps & { size?: number }) {
  const size = props.size ?? 26;
  return <Text {...props} style={[styles.lead, { fontSize: size, lineHeight: Math.round(size * 1.2) }, props.style]} />;
}
export function Notice({ tone = 'info', ...props }: TextProps & { tone?: 'info' | 'error' | 'success' }) {
  const color = tone === 'error' ? colors.danger : tone === 'success' ? colors.success : colors.sub;
  return <Text accessibilityLiveRegion="polite" {...props} style={[styles.body, { color }, props.style]} />;
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.display, fontSize: 44, lineHeight: 42, color: colors.ink, textTransform: 'uppercase' },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 25, color: colors.ink },
  lead: { fontFamily: fonts.serif, color: colors.ink },
});
