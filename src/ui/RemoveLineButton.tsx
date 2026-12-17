import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { colors, radius } from '@/theme/tokens';

/** A bin that takes a whole line out of «La teva comanda», «La teva reserva», the cart page and the header's cart drawer in one tap. */
export function RemoveLineButton({ name, onPress, disabled = false }: { name: string; onPress: () => void; disabled?: boolean }) {
  const { t } = useTranslation();
  const color = disabled ? colors.hairline : colors.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('common.removeItem', { name })}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={styles.bin}
    >
      <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <Path d="M4 7h16" />
        <Path d="M10 11v6M14 11v6" />
        <Path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12" />
        <Path d="M9 7V4h6v3" />
      </Svg>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bin: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: radius.control },
});
