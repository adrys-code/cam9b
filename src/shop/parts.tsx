import { useTranslation } from 'react-i18next';
import { Image, Text, View, type ImageStyle, type ViewStyle } from 'react-native';
import Svg, { Circle, ClipPath, Defs, Path, G } from 'react-native-svg';

import { colors, fonts, radius, tracking } from '@/theme/tokens';
import { Chip, type ChipKind } from '@/ui/Chip';

import { shopPhotoUrl } from './api';
import type { ShopColor } from '../../supabase/functions/_shared/shopCatalogue';
import { stepsDone, type OrderStatus } from './orders';

/** A product photo on the photo's own white, contained (never cropped). */
export function ProductPhoto({ path, style, alt }: { path: string | null | undefined; style?: ViewStyle; alt?: string }) {
  return (
    <View style={{ backgroundColor: colors.productBg, overflow: 'hidden', ...style }}>
      {path ? (
        <Image
          source={{ uri: shopPhotoUrl(path) }}
          resizeMode="contain"
          accessibilityLabel={alt}
          accessibilityIgnoresInvertColors
          style={{ width: '100%', height: '100%' } as ImageStyle}
        />
      ) : null}
    </View>
  );
}

/** A colour dot; a bicolour product (`panel`) shows its second tone in the lower-right half. */
export function Swatch({ color, size = 16 }: { color: ShopColor; size?: number }) {
  const r = size / 2;
  const id = `sw-${color.key}-${size}`;
  return (
    <Svg width={size} height={size} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Defs>
        <ClipPath id={id}>
          <Circle cx={r} cy={r} r={r - 0.5} />
        </ClipPath>
      </Defs>
      <G clipPath={`url(#${id})`}>
        <Circle cx={r} cy={r} r={r} fill={color.hex || colors.placeholder} />
        {color.panel ? <Path d={`M ${size * 1.1} ${-size * 0.1} L ${-size * 0.1} ${size * 1.1} L ${size} ${size} Z`} fill={color.panel} /> : null}
      </G>
      <Circle cx={r} cy={r} r={r - 0.5} fill="none" stroke={colors.hairline} strokeWidth={1} />
    </Svg>
  );
}

const STATUS_CHIP: Partial<Record<OrderStatus, ChipKind>> = {
  processing: 'outline',
  paid: 'mustard',
  ordered: 'outline',
  ready: 'ink',
  picked_up: 'success',
};

/** The order's state as a chip: Pagada (mustard), Encarregada (outline), Llesta (ink), Recollida (success). */
export function StatusChip({ status, short = false }: { status: OrderStatus; short?: boolean }) {
  const { t } = useTranslation();
  const label = short && status === 'ready' ? t('shop.status.readyShort') : t(`shop.status.${status}`);
  return <Chip label={label} kind={STATUS_CHIP[status] ?? 'outline'} accessibilityLabel={t(`shop.status.${status}`)} />;
}

/** Four bars: done steps in ink, the one in progress in mustard. */
export function OrderProgress({ status }: { status: OrderStatus }) {
  const { t } = useTranslation();
  const done = stepsDone(status);
  return (
    <View accessible accessibilityLabel={t('shop.myOrders.progress', { done })} style={{ flexDirection: 'row', gap: 6 }}>
      {[0, 1, 2, 3].map((i) => (
        <View
          key={i}
          style={{
            flex: 1,
            height: 6,
            borderRadius: radius.pill,
            backgroundColor: i < done ? colors.ink : i === done && done > 0 ? colors.mustard : colors.hairline,
          }}
        />
      ))}
    </View>
  );
}

/** The trolley icon of the header's cart button. */
export function CartGlyph({ size = 22, color = colors.ink }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M3 4h2.2l2.2 10.2a1.6 1.6 0 0 0 1.6 1.3h8.3a1.6 1.6 0 0 0 1.6-1.2L21 8H6.1" />
      <Circle cx={9.5} cy={19.5} r={1.4} />
      <Circle cx={17} cy={19.5} r={1.4} />
    </Svg>
  );
}

/** Condensed uppercase price ("35,00 €"), the mockup's `.price`. */
export function Price({ children, size = 22 }: { children: string; size?: number }) {
  return <Text style={{ fontFamily: fonts.condensed, fontSize: size, lineHeight: Math.round(size * 1.15), color: colors.ink }}>{children}</Text>;
}

/** Small mono pill on a product card ("XS–XL · home i dona", "mida única"). */
export function MonoPill({ label }: { label: string }) {
  return (
    <Text
      style={{
        alignSelf: 'flex-start',
        fontFamily: fonts.mono,
        fontSize: 10,
        lineHeight: 14,
        letterSpacing: tracking(10, 0.1),
        textTransform: 'uppercase',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: colors.hairline,
        color: colors.ink,
        overflow: 'hidden',
      }}
    >
      {label}
    </Text>
  );
}
