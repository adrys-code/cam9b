import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Logo } from '@/public/Logo';
import { SiteFooter } from '@/public/SiteFooter';
import { EditBar } from '@/sections/EditBar';
import { colors, radius, space } from '@/theme/tokens';

/**
 * Page shell for forms and utility pages: paper background, a centred column (`maxWidth`) and the
 * site footer at the bottom (the same one on every page). The site header comes from the Stack (src/public/SiteHeader).
 * `card` frames the column like the design's login box (auth pages).
 * Designed pages with full-width bands use <Page> instead.
 */
export function Screen({ children, maxWidth = 480, footer = true, card = false }: { children: ReactNode; maxWidth?: number; footer?: boolean; card?: boolean }) {
  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.body}>
            <View style={[styles.inner, card && styles.card, { maxWidth }]}>
              {card ? <Logo size={72} /> : null}
              {children}
            </View>
          </View>
          {footer ? <SiteFooter /> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/**
 * Full-width page: bands (SectionContainer) stacked edge to edge, then the footer. Admins get the
 * "Editar la pàgina" bar above it when the page has editable sections (src/sections); it sits
 * outside the scroll children, so `stickyHeaderIndices` keep counting the page's own bands.
 */
export function Page({ children, footer = true, stickyHeaderIndices }: { children: ReactNode; footer?: boolean; stickyHeaderIndices?: number[] }) {
  return (
    <View style={styles.safe}>
      <EditBar />
      <ScrollView style={styles.flex} contentContainerStyle={styles.pageScroll} stickyHeaderIndices={stickyHeaderIndices}>
        {children}
        {footer ? <SiteFooter /> : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  scroll: { flexGrow: 1 },
  pageScroll: { flexGrow: 1 },
  body: { flexGrow: 1, paddingHorizontal: space.lg, paddingTop: space.xxl, paddingBottom: 72, alignItems: 'center' },
  inner: { width: '100%', gap: space.lg },
  // Auth pages: the design's "Àrea de socis" box.
  card: { borderWidth: 1, borderColor: colors.ink, borderRadius: radius.panel, backgroundColor: colors.paper, padding: 36 },
});
