import { useState, type ReactNode } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';

/**
 * A box that never gets shorter while `resetKey` stays the same: it remembers the tallest height
 * it has had and keeps it as its min height. Paged catalogues wrap their page in it, so a short last
 * page, a small category or an empty result leaves the footer where it was. A new `resetKey` (other
 * view, column count) starts over.
 */
export function StableHeight({ resetKey, children, testID }: { resetKey: string; children?: ReactNode; testID?: string }) {
  const [tallest, setTallest] = useState<{ key: string; height: number }>({ key: resetKey, height: 0 });
  const height = tallest.key === resetKey ? tallest.height : 0;
  const onLayout = (e: LayoutChangeEvent) => {
    const h = Math.round(e.nativeEvent.layout.height);
    setTallest((prev) => (prev.key !== resetKey ? { key: resetKey, height: h } : h > prev.height ? { key: resetKey, height: h } : prev));
  };
  return (
    <View testID={testID} onLayout={onLayout} style={height > 0 ? { minHeight: height } : undefined}>
      {children}
    </View>
  );
}
