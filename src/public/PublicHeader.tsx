import { Link, router } from "expo-router";
import { useTranslation } from "react-i18next";
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { useAuth } from "@/auth/AuthProvider";
import { setLanguage, type Language } from "@/i18n";
import { colors, fonts, radius } from "@/theme/tokens";
import { Button } from "@/ui/Button";
import { ExternalLink } from "@/ui/ExternalLink";
import { INSTAGRAM_URL } from "./links";
import { useWide } from "./useWide";

function Anchor({ to, label }: { to: string; label: string }) {
  // Home page sections; from another page they go back to the home page at that section.
  return (
    <Text
      style={styles.nav}
      {...({ href: `/#${to}` } as object)}
      accessibilityRole="link"
    >
      {label}
    </Text>
  );
}

export function PublicHeader() {
  const { t, i18n } = useTranslation();
  const { role } = useAuth();
  const wide = useWide();
  const lang = (i18n.language === "es" ? "es" : "ca") as Language;

  // Phones: the links get their own full-width line under the logo and buttons; squeezed
  // into the first line they shrank to nothing and spilled over the language switch.
  const nav = (
    <View
      testID="header-nav"
      style={wide ? styles.navRow : styles.navRowNarrow}
    >
      {wide && Platform.OS === "web" ? (
        <>
          <Anchor to="qui-som" label={t("nav.about")} />
          <Anchor to="activitats" label={t("nav.activities")} />
        </>
      ) : null}
      <Link href="/calendari" style={styles.nav}>
        {t("nav.events")}
      </Link>
      <Link href="/sortides" style={styles.nav}>
        {t("nav.outings")}
      </Link>
      {wide && Platform.OS === "web" ? (
        <>
          <Anchor to="on-som" label={t("nav.location")} />
          <ExternalLink url={INSTAGRAM_URL} style={styles.nav}>
            {t("nav.instagram")}
          </ExternalLink>
        </>
      ) : null}
    </View>
  );

  return (
    <View style={[styles.row, !wide && styles.rowNarrow]}>
      <Link href="/" asChild>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t("public.wordmark")}
          style={styles.brand}
        >
          <View style={styles.logoWrap}>
            <Image
              source={require("../../assets/logo.png")}
              style={styles.logo}
              accessibilityLabel="CAM 9B"
            />
          </View>
          <Text style={[styles.wordmark, { fontSize: wide ? 26 : 20 }]}>
            {t("public.wordmark")}
          </Text>
        </Pressable>
      </Link>
      {wide ? nav : null}
      {role === "member" || role === "admin" ? (
        <Button
          label={t("nav.create")}
          variant="outlineLight"
          onPress={() => router.push("/events/new")}
        />
      ) : null}
      <View
        style={styles.langs}
        accessibilityRole="radiogroup"
        accessibilityLabel={t("common.language")}
      >
        {(["ca", "es"] as const).map((l) => (
          <Pressable
            key={l}
            accessibilityRole="radio"
            accessibilityLabel={t(`common.languages.${l}`)}
            accessibilityState={{ checked: lang === l }}
            onPress={() => setLanguage(l)}
            style={[styles.lang, lang === l && styles.langOn]}
          >
            <Text style={[styles.langText, lang === l && styles.langTextOn]}>
              {l.toUpperCase()}
            </Text>
          </Pressable>
        ))}
      </View>
      {role === "anon" ? (
        <Button
          label={t("nav.login")}
          variant="accent"
          onPress={() => router.push("/login")}
        />
      ) : (
        <Button
          label={t("nav.profile")}
          variant="accent"
          onPress={() => router.push("/profile")}
        />
      )}
      {wide ? null : nav}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingVertical: 20,
    flexWrap: "wrap",
  },
  // Phones: the 64 px logo + wordmark, languages and the login button don't fit one line, so
  // "Entrar" wraps; keep both rows tight.
  rowNarrow: { paddingVertical: 12, columnGap: 12, rowGap: 8 },
  brand: { flexDirection: "row", alignItems: "center", gap: 12 },
  logoWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  logo: { width: 58, height: 58 },
  wordmark: {
    fontFamily: fonts.heading,
    color: colors.onPrimary,
    letterSpacing: 0.2,
  },
  navRow: {
    flex: 1,
    flexDirection: "row",
    columnGap: 24,
    rowGap: 8,
    flexWrap: "wrap",
    alignItems: "center",
  },
  navRowNarrow: {
    flexBasis: "100%",
    flexDirection: "row",
    columnGap: 24,
    rowGap: 8,
    flexWrap: "wrap",
    alignItems: "center",
  },
  nav: {
    fontFamily: fonts.bodyMedium,
    fontSize: 16,
    color: colors.onPrimary,
    textDecorationLine: "none",
  },
  langs: {
    flexDirection: "row",
    borderWidth: 1,
    borderColor: colors.mutedOnPrimary,
    borderRadius: radius.pill,
    overflow: "hidden",
  },
  lang: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  langOn: { backgroundColor: colors.onPrimary },
  langText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
    color: colors.onPrimary,
  },
  langTextOn: { color: colors.primary },
});
