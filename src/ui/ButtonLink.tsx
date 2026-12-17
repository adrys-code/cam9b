import { Link, type Href } from 'expo-router';
import { Pressable, Text, type TextStyle, type ViewStyle } from 'react-native';

import { buttonLooks, buttonStyles, type ButtonVariant } from './Button';

/** A real link (an <a> on web) that looks like a Button. No hover: Link children take one style object. */
export function ButtonLink({
  href,
  label,
  variant = 'primary',
  compact,
  block,
  pill,
  accessibilityLabel,
}: {
  href: Href | string;
  label: string;
  variant?: ButtonVariant;
  compact?: boolean;
  block?: boolean;
  pill?: boolean;
  /** Spoken name when the label alone is not enough («Triar Polar CAM 9B»). */
  accessibilityLabel?: string;
}) {
  const v = buttonLooks[variant];
  const box: ViewStyle = {
    ...buttonStyles.base,
    ...(compact || pill ? buttonStyles.compact : null),
    ...(pill ? buttonStyles.pill : null),
    backgroundColor: v.bg,
    borderColor: v.border,
    alignSelf: block ? 'stretch' : 'flex-start',
  };
  const text: TextStyle = { ...buttonStyles.label, ...(compact || pill ? buttonStyles.labelCompact : null), color: v.fg };
  return (
    <Link href={href as Href} asChild>
      <Pressable accessibilityRole="link" accessibilityLabel={accessibilityLabel ?? label} style={box}>
        <Text style={text}>{label}</Text>
      </Pressable>
    </Link>
  );
}

