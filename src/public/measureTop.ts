import type { ComponentRef } from 'react';
import type { View } from 'react-native';

export type ViewNode = ComponentRef<typeof View>;

/** The view's top edge on screen (window coordinates), or 0 when it cannot be measured. */
export function measureTop(node: ViewNode | null, done: (y: number) => void) {
  if (!node?.measureInWindow) return done(0);
  node.measureInWindow((_x: number, y: number) => done(Number.isFinite(y) && y > 0 ? y : 0));
}
