import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { space } from '@/theme/tokens';

/** Full-width band with a centred, max-width content column. `id` becomes the DOM id on web (anchor links). */
export function Section({ id, children, style, innerStyle }: { id?: string; children: ReactNode; style?: ViewStyle; innerStyle?: ViewStyle }) {
  return (
    <View nativeID={id} style={style}>
      <View style={[styles.inner, innerStyle]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  inner: { width: '100%', maxWidth: 1200, alignSelf: 'center', paddingHorizontal: space.lg },
});
