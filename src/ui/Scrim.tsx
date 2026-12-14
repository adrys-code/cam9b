import { StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { colors } from '@/theme/tokens';

/** Dark scrim over a photo so paper text stays readable (top a little, bottom a lot). */
export function Scrim({ stops }: { stops: [number, number][] }) {
  // Unique per set of stops: two scrims on one web page must not share an SVG id.
  const id = `scrim-${stops.map(([o, a]) => `${o}-${a}`).join('-').replace(/\./g, '')}`;
  return (
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden preserveAspectRatio="none" viewBox="0 0 1 1">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          {stops.map(([offset, opacity]) => (
            <Stop key={offset} offset={offset} stopColor={colors.ink} stopOpacity={opacity} />
          ))}
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="1" height="1" fill={`url(#${id})`} />
    </Svg>
  );
}

