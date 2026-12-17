import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { toLang } from '@/ui/dateFormat';
import { useWide } from '@/public/useWide';
import { colors, fonts, radius, space } from '@/theme/tokens';
import { formatCents } from '@/treasury/money';
import { Button } from '@/ui/Button';
import { SegmentedChoice } from '@/ui/Choice';
import { Headline } from '@/ui/Headline';
import { MonoLabel } from '@/ui/MonoLabel';
import { PhotoLightbox } from '@/ui/PhotoLightbox';
import { Page } from '@/ui/Screen';
import { SectionContainer } from '@/ui/Section';
import { Body, Notice } from '@/ui/Text';
import { TextLink } from '@/ui/TextLink';

import {
  colorName,
  colorsFor,
  defaultChoice,
  MAX_QUANTITY,
  modelsOf,
  photosFor,
  sizesOf,
  type ShopProduct,
} from '../../supabase/functions/_shared/shopCatalogue';
import { shopPhotoUrl, type ShopSettings } from './api';
import { useCart } from './CartProvider';
import { LoginGate } from './LoginGate';
import { Price, ProductPhoto, Swatch } from './parts';

/** Quantity stepper (− n +), 44 px targets. */
export function QuantityStepper({ value, onChange, max = MAX_QUANTITY, label }: { value: number; onChange: (n: number) => void; max?: number; label?: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.qty} accessibilityLabel={label}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('shop.product.less')} disabled={value <= 1} onPress={() => onChange(Math.max(1, value - 1))} style={styles.qtyBtn}>
        <Text style={StyleSheet.flatten([styles.qtyText, value <= 1 && styles.qtyOff])}>−</Text>
      </Pressable>
      <Text style={styles.qtyValue} accessibilityLiveRegion="polite">
        {value}
      </Text>
      <Pressable accessibilityRole="button" accessibilityLabel={t('shop.product.more')} disabled={value >= max} onPress={() => onChange(Math.min(max, value + 1))} style={styles.qtyBtn}>
        <Text style={StyleSheet.flatten([styles.qtyText, value >= max && styles.qtyOff])}>+</Text>
      </Pressable>
    </View>
  );
}

/**
 * The product page's body: the gallery (the chosen colour's photos, or a sample colour's with a
 * note) beside the name, description, price, Model / Color / Talla, quantity and «Afegir al
 * carret». Phones get the price and the button in a bar pinned to the bottom (`bottomBar`).
 * Visitors who press «Afegir» get the «Entra per comprar» box instead.
 */
export function ProductDetail({ product, settings }: { product: ShopProduct; settings: ShopSettings }) {
  const { t, i18n } = useTranslation();
  const lang = toLang(i18n.language);
  const { role } = useAuth();
  const cart = useCart();
  const wide = useWide();
  const [choice, setChoice] = useState(() => defaultChoice(product));
  const [photo, setPhoto] = useState(0);
  // The main photo shown big over the page (its URL), or null.
  const [enlarged, setEnlarged] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [gate, setGate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const models = modelsOf(product);
  const colors_ = colorsFor(product, choice.model);
  const sizes = sizesOf(product);
  const { photos, sample } = photosFor(product, choice.color);
  const shown = photos[Math.min(photo, photos.length - 1)];
  const needsSize = sizes.length > 0 && !choice.size;
  const total = formatCents(product.priceCents * quantity);
  const addLabel = needsSize ? t('shop.product.chooseSize') : t('shop.product.add', { price: total });

  const add = async () => {
    if (role === 'anon') return setGate(true);
    setBusy(true);
    setError(false);
    try {
      await cart.add(
        { productId: product.id, model: choice.model, color: choice.color, size: choice.size, quantity },
        t('shop.product.added', { name: product.name }),
      );
      setQuantity(1);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  const addButton = <Button label={addLabel} variant="accent" disabled={needsSize} loading={busy} onPress={add} style={{ flexGrow: 1, flexBasis: wide ? 220 : 160 }} />;
  return (
    <View style={{ flex: 1 }}>
      <Page>
        <SectionContainer innerStyle={{ paddingTop: 24, paddingBottom: 72, gap: 18 }}>
          <View style={styles.crumbs}>
            <TextLink href="/botiga" label={t('shop.product.back')} />
            <MonoLabel tone="muted">{` / ${product.name}`}</MonoLabel>
          </View>
          <View style={styles.pd}>
            <View style={styles.gallery}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('shop.product.enlarge')}
                disabled={!shown}
                onPress={() => shown && setEnlarged(shopPhotoUrl(shown.path))}
                style={styles.zoomable}
              >
                <ProductPhoto
                  path={shown?.path}
                  alt={[product.name, choice.color ? colorName(product, choice.color) : ''].filter(Boolean).join(' · ')}
                  style={styles.mainPhoto}
                />
              </Pressable>
              {photos.length > 1 ? (
                <View style={styles.thumbs}>
                  {photos.map((ph, i) => (
                    <Pressable
                      key={ph.path}
                      accessibilityRole="button"
                      accessibilityLabel={t('shop.product.photo', { n: i + 1 })}
                      accessibilityState={{ selected: i === photo }}
                      onPress={() => setPhoto(i)}
                      style={i === photo ? styles.thumbOn : styles.thumb}
                    >
                      <ProductPhoto path={ph.path} style={{ width: '100%', height: '100%' }} />
                    </Pressable>
                  ))}
                </View>
              ) : null}
              {sample ? (
                <Body style={styles.note}>
                  {t('shop.product.samplePhoto', { shown: colorName(product, sample).toLowerCase(), color: colorName(product, choice.color).toLowerCase() })}
                </Body>
              ) : null}
            </View>

            <View style={styles.info}>
              <Headline line1={product.name} size="small" level={1} />
              {product.description ? <Body style={styles.desc}>{product.description}</Body> : null}
              <Price size={26}>{formatCents(product.priceCents)}</Price>

              {models.length > 0 ? (
                <SegmentedChoice
                  label={t('shop.product.model')}
                  options={models.map((m) => ({ value: m, label: m }))}
                  value={choice.model}
                  onChange={(model) => {
                    const keep = colorsFor(product, model).some((c) => c.key === choice.color);
                    setChoice({ model, color: keep ? choice.color : (colorsFor(product, model)[0]?.key ?? ''), size: '' });
                    setPhoto(0);
                  }}
                />
              ) : null}

              {colors_.length > 0 ? (
                <View style={styles.opt}>
                  <MonoLabel>{t('shop.product.color', { name: colorName(product, choice.color) })}</MonoLabel>
                  <View style={styles.swatches} accessibilityRole="radiogroup" accessibilityLabel={t('shop.product.color', { name: '' })}>
                    {colors_.map((c) => {
                      const on = c.key === choice.color;
                      return (
                        <Pressable
                          key={c.key}
                          accessibilityRole="radio"
                          accessibilityLabel={c.name}
                          accessibilityState={{ checked: on }}
                          onPress={() => {
                            setChoice({ ...choice, color: c.key, size: '' });
                            setPhoto(0);
                          }}
                          style={on ? styles.swatchOn : styles.swatch}
                        >
                          <Swatch color={c} size={34} />
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {sizes.length > 0 ? (
                <View style={styles.opt}>
                  <SegmentedChoice label={t('shop.product.size')} options={sizes.map((s) => ({ value: s, label: s }))} value={choice.size} onChange={(size) => setChoice({ ...choice, size })} />
                  <Body style={styles.note}>{t('shop.product.madeToOrder', { lead: settings.leadTime[lang] })}</Body>
                </View>
              ) : null}

              <View style={styles.opt}>
                <MonoLabel>{t('shop.product.quantity')}</MonoLabel>
                <View style={styles.addRow}>
                  <QuantityStepper value={quantity} onChange={setQuantity} label={t('shop.product.quantity')} />
                  {wide ? addButton : null}
                </View>
                {error ? <Notice tone="error">{t('shop.product.addError')}</Notice> : null}
              </View>

              {product.specs.length > 0 ? (
                <View style={styles.specs}>
                  {product.specs.map(([k, v]) => (
                    <View key={k} style={styles.spec}>
                      <Text style={styles.specKey}>{k}</Text>
                      <Text style={styles.specValue}>{v}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          </View>
        </SectionContainer>
        <PhotoLightbox uri={enlarged} onClose={() => setEnlarged(null)} />
      </Page>
      {/* Phones: the price and the button stay at the bottom of the screen. */}
      {wide ? null : (
        <View testID="product-bar" style={styles.bar}>
          <Price size={22}>{formatCents(product.priceCents)}</Price>
          {addButton}
        </View>
      )}
      <LoginGate visible={gate} next={`/botiga/${product.slug}`} onClose={() => setGate(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  crumbs: { flexDirection: 'row', alignItems: 'flex-end', flexWrap: 'wrap' },
  pd: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 56, rowGap: 24, alignItems: 'flex-start' },
  zoomable: Platform.OS === 'web' ? ({ cursor: 'zoom-in' } as object) : {},
  gallery: { flexGrow: 1, flexShrink: 1, flexBasis: 440, minWidth: 0, gap: 10 },
  mainPhoto: { aspectRatio: 1, width: '100%', borderRadius: radius.media, borderWidth: 1, borderColor: colors.hairline },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  thumb: { width: 76, height: 76, borderRadius: radius.control, overflow: 'hidden', borderWidth: 1.5, borderColor: colors.hairline },
  thumbOn: { width: 76, height: 76, borderRadius: radius.control, overflow: 'hidden', borderWidth: 2, borderColor: colors.ink },
  note: { fontSize: 13, lineHeight: 19, color: colors.sub },
  info: { flexGrow: 1, flexShrink: 1, flexBasis: 440, minWidth: 0, gap: 14 },
  desc: { color: colors.sub, maxWidth: 560 },
  opt: { gap: 10, marginTop: 8 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  swatch: { width: 44, height: 44, borderRadius: radius.pill, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  swatchOn: { width: 44, height: 44, borderRadius: radius.pill, borderWidth: 2, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  addRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center' },
  qty: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.ink, borderRadius: radius.control, overflow: 'hidden', alignSelf: 'flex-start' },
  qtyBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  qtyText: { fontFamily: fonts.body, fontSize: 20, color: colors.ink },
  qtyOff: { color: colors.hairline },
  qtyValue: { width: 36, textAlign: 'center', fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.ink },
  specs: { marginTop: 16, borderTopWidth: 1, borderTopColor: colors.hairline },
  spec: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.hairline },
  specKey: { width: 140, fontFamily: fonts.body, fontSize: 15, color: colors.sub },
  specValue: { flex: 1, minWidth: 160, fontFamily: fonts.body, fontSize: 15, color: colors.ink },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.ink, backgroundColor: colors.paper },
});
