import { StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { colors } from '@/theme/tokens';

const paths = [
  'M-50 520 C200 440 320 500 520 420 S880 300 1250 360',
  'M-50 470 C220 390 330 450 540 370 S900 250 1250 310',
  'M-50 420 C240 340 350 400 560 320 S920 200 1250 260',
  'M-50 370 C260 290 370 350 580 270 S940 150 1250 210',
  'M-50 320 C280 240 390 300 600 220 S960 100 1250 160',
  'M-50 270 C300 190 410 250 620 170 S980 50 1250 110',
  'M700 150 C760 120 840 120 880 150 C920 180 860 210 790 200 C730 190 660 180 700 150Z',
  'M730 155 C770 140 820 140 845 155 C865 170 830 185 790 180 C750 175 710 170 730 155Z',
];

export function ContourLines() {
  return (
    <Svg
      viewBox="0 0 1200 600"
      preserveAspectRatio="xMidYMid slice"
      style={StyleSheet.absoluteFill}
      aria-hidden
      pointerEvents="none"
      opacity={0.2}
    >
      {paths.map((d) => (
        <Path key={d} d={d} fill="none" stroke={colors.mutedOnPrimary} strokeWidth={1.5} />
      ))}
    </Svg>
  );
}
