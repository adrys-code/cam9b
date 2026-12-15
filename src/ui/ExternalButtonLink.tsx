import { Linking, Platform, Pressable, Text, type ViewStyle } from 'react-native';

import { buttonLooks, buttonStyles, type ButtonVariant } from './Button';

type Props = {
  url: string;
  label: string;
  variant?: ButtonVariant;
  compact?: boolean;
  /** Open in a new tab (web). Off for links the OS hands to an app (webcal://). */
  newTab?: boolean;
  style?: ViewStyle;
};

// react-native-web adds `hovered` to the Pressable state.
const hovered = (state: object) => !!(state as { hovered?: boolean }).hovered;

/**
 * A Button-looking link to an external URL (an <a href> on web, Linking elsewhere): Google Calendar,
 * webcal:// subscriptions. For internal routes use ButtonLink.
 */
export function ExternalButtonLink({ url, label, variant = 'outline', compact, newTab = true, style }: Props) {
  const v = buttonLooks[variant];
  // On web the <a> opens the link itself (an onPress too would open it twice).
  const open = Platform.OS === 'web' ? undefined : () => void Linking.openURL(url).catch(() => undefined); // e.g. webcal:// with no app for it
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={open}
      // react-native-web renders href on a Pressable as a real <a>.
      {...({ href: url, hrefAttrs: newTab ? { target: '_blank', rel: 'noopener' } : undefined } as object)}
      style={(state) => [
        buttonStyles.base,
        compact && buttonStyles.compact,
        { backgroundColor: hovered(state) ? v.hoverBg : v.bg, borderColor: hovered(state) && variant !== 'ghost' ? v.hoverBg : v.border },
        state.pressed && buttonStyles.pressed,
        style,
      ]}
    >
      {(state) => (
        <Text style={[buttonStyles.label, compact && buttonStyles.labelCompact, { color: hovered(state) ? v.hoverFg : v.fg }]}>{label}</Text>
      )}
    </Pressable>
  );
}
