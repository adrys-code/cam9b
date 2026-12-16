import { Image } from 'expo-image';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { contentPositionOf } from '@/events/coverFocus';
import { pickPhotos } from '@/sortides/photos';
import { colors, fonts, radius, sections, space, tracking } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { SegmentedChoice } from '@/ui/Choice';
import { confirm } from '@/ui/confirm';
import { FocusPicker } from '@/ui/FocusPicker';
import { MonoLabel } from '@/ui/MonoLabel';
import { Notice } from '@/ui/Text';
import { fieldInput, fieldLabel } from '@/ui/TextField';
import { removeSectionPhotos, resetSection, saveSection, sectionPhotoUrl, uploadSectionPhoto } from './api';
import { EditBar } from './EditBar';
import { useSectionEditing } from './editContext';
import { BACKGROUNDS, drawerInset, FIELDS, LIMITS, maxPhotosOf, savePayload, valueOf, type Background, type SectionLang } from './model';
import { defaultsOf, hasData, sectionNameKey, type SectionAddress } from './registry';
import { putSection, useSectionRow } from './store';

/** Renders the drawer of the section being edited, if any. Lives in the root layout. */
export function SectionDrawerHost() {
  const { draft } = useSectionEditing();
  return draft ? <SectionDrawer key={draft.address} address={draft.address} /> : null;
}

/** Room kept above a section scrolled into view beside the drawer: the edit bar and a sticky header. */
const SCROLL_MARGIN = 120;

/**
 * The app under the admin's edit bar (`EditBar`, once, above every page's site header) and beside
 * the drawer. From `sections.drawerPushFrom` an open drawer pushes it aside
 * (the page lays out in the width left, see `useViewportWidth`) so the section being edited stays
 * in view, and that section is scrolled back into view after the page reflows. Narrower, the
 * drawer covers the page (full width on phones). Lives in the root layout.
 */
export function EditingFrame({ children }: { children: ReactNode }) {
  const { draft } = useSectionEditing();
  const { width } = useWindowDimensions();
  const inset = drawerInset(width, draft !== null);
  const address = draft?.address;
  useEffect(() => {
    if (!inset || !address || Platform.OS !== 'web' || typeof document === 'undefined') return;
    // After the narrower page has laid out: bring the section's top back into view if it left it,
    // clear of a header stuck to the top of the page (the home page's scrolls with its content).
    const frame = requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[data-testid="section:${address}"]`);
      if (!el) return;
      const top = el.getBoundingClientRect().top;
      if (top >= SCROLL_MARGIN && top <= window.innerHeight * 0.6) return;
      el.style.scrollMarginTop = `${SCROLL_MARGIN}px`;
      el.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [inset, address]);
  return (
    <View style={{ flex: 1, marginRight: inset }}>
      <EditBar />
      {children}
    </View>
  );
}

const SWATCH: Record<Background, string> = { paper: colors.paper, ink: colors.ink, mustard: colors.mustard, photo: colors.ink2 };

/**
 * The side drawer (full width on phones; beside the page from `sections.drawerPushFrom`, see
 * `DrawerFrame`) that edits one section: CA/ES texts with counters, layout,
 * background, photos with their focal point. The page previews every change live; Desar saves the
 * row, "Tornar a l'original" deletes it. Closing without saving drops the changes.
 */
export function SectionDrawer({ address }: { address: SectionAddress }) {
  const { t, i18n } = useTranslation();
  const { draft, change, close } = useSectionEditing();
  const { session } = useAuth();
  const { width } = useWindowDimensions();
  const row = useSectionRow(address);
  const defaults = useMemo(() => defaultsOf(address), [address]);
  const [lang, setLang] = useState<SectionLang>(i18n.language === 'es' ? 'es' : 'ca');
  const [selected, setSelected] = useState(0);
  const [busy, setBusy] = useState<'save' | 'reset' | 'upload' | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Photos uploaded while the drawer is open: removed again if they are not saved. */
  const uploads = useRef<string[]>([]);

  const discard = () => {
    const saved = new Set((row?.photos ?? []).map((p) => p.path));
    removeSectionPhotos(uploads.current.filter((p) => !saved.has(p))).catch(() => undefined);
    uploads.current = [];
    close();
  };
  const discardRef = useRef(discard);
  useEffect(() => {
    discardRef.current = discard;
  });
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') discardRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  if (!draft) return null;
  const value = draft.value;
  const texts = value.texts[lang];
  const photo = value.photos[Math.min(selected, value.photos.length - 1)];
  const maxPhotos = maxPhotosOf(address);

  const setText = (field: (typeof FIELDS)[number], text: string) =>
    change((v) => ({ ...v, texts: { ...v.texts, [lang]: { ...v.texts[lang], [field]: text } } }));

  const addPhotos = async () => {
    const userId = session?.user.id;
    if (!userId) return;
    const uris = await pickPhotos(maxPhotos - value.photos.length);
    if (uris.length === 0) return;
    setBusy('upload');
    setError(null);
    try {
      const paths: string[] = [];
      for (const [i, uri] of uris.entries()) paths.push(await uploadSectionPhoto(userId, uri, i));
      uploads.current.push(...paths);
      change((v) => ({ ...v, photos: [...v.photos, ...paths.map((path) => ({ path, x: 50, y: 50 }))].slice(0, maxPhotos) }));
    } catch {
      setError(t('sections.drawer.uploadError'));
    } finally {
      setBusy(null);
    }
  };

  const removePhoto = (i: number) => {
    change((v) => ({ ...v, photos: v.photos.filter((_, j) => j !== i) }));
    setSelected(0);
  };

  const save = async () => {
    setBusy('save');
    setError(null);
    try {
      const payload = savePayload(defaults, value);
      const same = Object.keys(payload.texts).length === 0 && payload.cols === null && payload.bg === null && payload.photos === null;
      if (same) {
        // Nothing differs from the original: no row at all.
        if (row) await resetSection(address, []);
        putSection(address, null);
      } else {
        const next = { address, ...payload };
        await saveSection(next);
        putSection(address, next);
      }
      const kept = new Set(value.photos.map((p) => p.path));
      await removeSectionPhotos([...(row?.photos ?? []).map((p) => p.path), ...uploads.current].filter((p) => !kept.has(p)));
      uploads.current = [];
      close();
    } catch {
      setError(t('sections.drawer.error'));
      setBusy(null);
    }
  };

  const restore = async () => {
    if (!row) {
      // Nothing saved: just put the original back in the editor.
      change(valueOf(defaults, null));
      removeSectionPhotos(uploads.current).catch(() => undefined);
      uploads.current = [];
      setSelected(0);
      return;
    }
    if (!(await confirm(t('sections.drawer.resetConfirm')))) return;
    setBusy('reset');
    setError(null);
    try {
      await resetSection(address, [...(row.photos ?? []).map((p) => p.path), ...uploads.current]);
      uploads.current = [];
      putSection(address, null);
      close();
    } catch {
      setError(t('sections.drawer.error'));
      setBusy(null);
    }
  };

  const name = t(sectionNameKey(address));
  const drawerWidth = Math.min(sections.drawerWidth, width);
  const full = drawerWidth >= width;
  return (
    <View
      testID="section-drawer"
      role="dialog"
      aria-label={t('sections.editLabel', { name })}
      style={[styles.drawer, { width: drawerWidth }, full ? styles.full : null]}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.head}>
          <Text accessibilityRole="header" aria-level={2} style={styles.title}>
            {name}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t('sections.drawer.close')} onPress={discard} style={styles.close}>
            <Text style={styles.closeText} aria-hidden>
              ×
            </Text>
          </Pressable>
        </View>
        {hasData(address) ? <Notice>{t('sections.drawer.dataHint')}</Notice> : null}

        <MonoLabel size={11} tone="muted">
          {t('sections.drawer.texts')}
        </MonoLabel>
        <SegmentedChoice
          inline
          label={t('sections.drawer.language')}
          value={lang}
          onChange={setLang}
          options={[
            { value: 'ca', label: 'CA' },
            { value: 'es', label: 'ES' },
          ]}
        />
        {FIELDS.map((f) => {
          const label = t(`sections.drawer.fields.${f}`);
          const multiline = f === 'text';
          return (
            <View key={f} style={styles.field}>
              <View style={styles.fieldHead}>
                <Text style={fieldLabel}>{label}</Text>
                <Text style={[fieldLabel, { color: colors.muted }]}>{t('sections.drawer.count', { n: texts[f].length, max: LIMITS[f] })}</Text>
              </View>
              <TextInput
                testID={`section-field-${f}`}
                accessibilityLabel={`${label} (${lang.toUpperCase()})`}
                value={texts[f]}
                onChangeText={(text) => setText(f, text)}
                maxLength={LIMITS[f]}
                multiline={multiline}
                numberOfLines={multiline ? 6 : 1}
                placeholder={t('sections.drawer.emptyHint')}
                placeholderTextColor={colors.muted}
                style={[fieldInput, multiline ? styles.multiline : null]}
              />
              {multiline ? (
                <MonoLabel size={11} tone="muted" style={{ textTransform: 'none' }}>
                  {t('sections.drawer.textHint')}
                </MonoLabel>
              ) : null}
            </View>
          );
        })}

        <SegmentedChoice
          label={t('sections.drawer.layout')}
          value={String(value.cols) as '1' | '2'}
          onChange={(v) => change((cur) => ({ ...cur, cols: v === '2' ? 2 : 1 }))}
          options={[
            { value: '1', label: t('sections.drawer.cols1') },
            { value: '2', label: t('sections.drawer.cols2') },
          ]}
        />

        <View style={styles.field} accessibilityRole="radiogroup" accessibilityLabel={t('sections.drawer.background')}>
          <Text style={fieldLabel}>{t('sections.drawer.background')}</Text>
          <View style={styles.options}>
            {BACKGROUNDS.map((b) => {
              const on = value.bg === b;
              return (
                <Pressable
                  key={b}
                  accessibilityRole="radio"
                  accessibilityLabel={t(`sections.drawer.bgs.${b}`)}
                  accessibilityState={{ checked: on }}
                  onPress={() => change((cur) => ({ ...cur, bg: b }))}
                  style={[styles.option, on && styles.optionOn]}
                >
                  <View style={[styles.swatch, { backgroundColor: SWATCH[b] }]} />
                  <Text style={[styles.optionText, on && { color: colors.paper }]}>{t(`sections.drawer.bgs.${b}`)}</Text>
                </Pressable>
              );
            })}
          </View>
          {value.bg === 'photo' && value.photos.length === 0 ? <Notice>{t('sections.drawer.noPhotoBg')}</Notice> : null}
        </View>

        <View style={styles.field}>
          <Text style={fieldLabel}>{t('sections.drawer.photos')}</Text>
          <View style={styles.thumbs}>
            {value.photos.map((p, i) => (
              <View key={p.path} style={styles.thumbCell}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('sections.drawer.focusPhoto', { n: i + 1 })}
                  accessibilityState={{ selected: photo === p }}
                  onPress={() => setSelected(i)}
                  style={[styles.thumb, photo === p && styles.thumbOn]}
                >
                  <Image source={{ uri: sectionPhotoUrl(p.path) }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={contentPositionOf(p)} />
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={t('sections.drawer.removePhoto', { n: i + 1 })} onPress={() => removePhoto(i)} style={styles.remove}>
                  <Text style={styles.removeText} aria-hidden>
                    ×
                  </Text>
                </Pressable>
              </View>
            ))}
            {value.photos.length < maxPhotos ? (
              <View style={styles.thumbCell}>
                <Pressable accessibilityRole="button" accessibilityLabel={t('sections.drawer.addPhoto')} disabled={busy === 'upload'} onPress={addPhotos} style={[styles.thumb, styles.add]}>
                  <Text style={styles.addText}>{busy === 'upload' ? t('sections.drawer.uploading') : t('sections.drawer.addPhoto')}</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
          <Notice>{t('sections.drawer.photosHint')}</Notice>
          {photo ? (
            <FocusPicker
              uri={sectionPhotoUrl(photo.path)}
              value={photo.x === 50 && photo.y === 50 ? null : { x: photo.x, y: photo.y }}
              onChange={(pt) => change((cur) => ({ ...cur, photos: cur.photos.map((q) => (q.path === photo.path ? { ...q, x: pt?.x ?? 50, y: pt?.y ?? 50 } : q)) }))}
              labels={{
                title: t('sections.drawer.focus.title'),
                hint: t('sections.drawer.focus.hint'),
                picker: t('sections.drawer.focus.picker'),
                previewHero: t('sections.drawer.focus.previewHero'),
                previewCard: t('sections.drawer.focus.previewCard'),
              }}
            />
          ) : null}
        </View>

        {error ? <Notice tone="error">{error}</Notice> : null}
        <View style={styles.actions}>
          <Button label={t('sections.drawer.save')} variant="accent" loading={busy === 'save'} disabled={!!busy} onPress={save} />
          <Button label={t('sections.drawer.reset')} variant="outline" loading={busy === 'reset'} disabled={!!busy} onPress={restore} />
        </View>
      </ScrollView>
    </View>
  );
}

const THUMB = 104;

const styles = StyleSheet.create({
  drawer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    zIndex: 50,
    backgroundColor: colors.paperRaised,
    borderLeftWidth: 1,
    borderColor: colors.ink,
    // Pinned to the right edge: only its free corners round, as bottom sheets round their top ones.
    borderTopLeftRadius: radius.panel,
    borderBottomLeftRadius: radius.panel,
    overflow: 'hidden',
  },
  full: { borderLeftWidth: 0, borderTopLeftRadius: 0, borderBottomLeftRadius: 0 },
  scroll: { paddingHorizontal: space.lg, paddingVertical: space.lg, gap: 18 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  title: { flex: 1, fontFamily: fonts.condensed, fontSize: 22, lineHeight: 26, textTransform: 'uppercase', color: colors.ink },
  close: { width: 44, height: 44, borderWidth: 1, borderColor: colors.ink, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontFamily: fonts.body, fontSize: 22, lineHeight: 24, color: colors.ink },
  field: { gap: 8 },
  fieldHead: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  multiline: { minHeight: 150, textAlignVertical: 'top' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { minHeight: 44, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: colors.ink, borderRadius: radius.control },
  optionOn: { backgroundColor: colors.ink },
  optionText: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: tracking(12, 0.12), textTransform: 'uppercase', color: colors.ink },
  // Legend swatches are deliberately square (docs/DESIGN.md).
  swatch: { width: 16, height: 16, borderWidth: 1, borderColor: colors.hairline },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  thumbCell: { width: THUMB, height: THUMB },
  thumb: { width: THUMB, height: THUMB, borderRadius: radius.media, overflow: 'hidden', backgroundColor: colors.placeholder, borderWidth: 2, borderColor: 'transparent' },
  thumbOn: { borderColor: colors.mustard },
  remove: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeText: { fontFamily: fonts.body, fontSize: 18, lineHeight: 20, color: colors.paper },
  add: { borderStyle: 'dashed', borderColor: colors.ink, borderWidth: 1, backgroundColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  addText: { fontFamily: fonts.mono, fontSize: 11, letterSpacing: tracking(11, 0.1), textTransform: 'uppercase', color: colors.ink },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 8 },
});
