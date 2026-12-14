import { Link, type Href } from 'expo-router';
import { Pressable, Text, type TextStyle, type ViewStyle } from 'react-native';

import { buttonLooks, buttonStyles, type ButtonVariant } from './Button';

/** A real link (an <a> on web) that looks like a Button. No hover: Link children take one style object. */
export function ButtonLink({ href, label, variant = 'primary', compact, block }: { href: Href | string; label: string; variant?: ButtonVariant; compact?: boolean; block?: boolean }) {
  const v = buttonLooks[variant];
  const box: ViewStyle = {
    ...buttonStyles.base,
    ...(compact ? buttonStyles.compact : null),
    backgroundColor: v.bg,
    borderColor: v.border,
    alignSelf: block ? 'stretch' : 'flex-start',
  };
  const text: TextStyle = { ...buttonStyles.label, ...(compact ? buttonStyles.labelCompact : null), color: v.fg };
  return (
    <Link href={href as Href} asChild>
      <Pressable accessibilityRole="link" accessibilityLabel={label} style={box}>
        <Text style={text}>{label}</Text>
      </Pressable>
    </Link>
  );
}

