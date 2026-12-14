import { Linking, Text, type TextProps } from 'react-native';

export function ExternalLink({ url, children, style, ...rest }: TextProps & { url: string; children: string }) {
  return (
    <Text
      accessibilityRole="link"
      accessibilityLabel={children}
      onPress={() => Linking.openURL(url)}
      // react-native-web renders href on Text as a real <a>.
      {...({ href: url, hrefAttrs: { target: '_blank', rel: 'noopener' } } as object)}
      style={style}
      {...rest}
    >
      {children}
    </Text>
  );
}
