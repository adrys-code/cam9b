import { StyleSheet, Text, View } from 'react-native';

import { space } from '@/theme/tokens';
import { Body } from '@/ui/Text';
import { fieldError } from '@/ui/TextField';

/** A question of the club's form: its text, the answer control and the error under it. */
export function Question({ text, error, children }: { text: string; error?: string; children: React.ReactNode }) {
  return (
    <View style={styles.group}>
      <Body>{text}</Body>
      {children}
      {error ? <ErrorText>{error}</ErrorText> : null}
    </View>
  );
}

export function ErrorText({ children }: { children: React.ReactNode }) {
  return (
    <Text style={styles.error} accessibilityLiveRegion="polite">
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.sm },
  error: fieldError,
});
