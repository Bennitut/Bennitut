import { router } from "expo-router";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Text, View, useWindowDimensions } from "react-native";
import { api } from "../lib/api";
import {
  googleButtonOptions,
  googleScriptLoader,
  googleSignInSession,
  linkRequiredEmail,
  type GoogleIdApi,
  type GoogleOption,
  type GoogleTokenHandler,
  type ScriptHost,
} from "../lib/googleSignIn";
import { useI18n } from "../lib/i18n";
import type { Session } from "../lib/session";
import { PasswordInput } from "./PasswordSignIn";
import { Button, Chip, ChipRow, ErrorText, Field, Muted, useAppTheme } from "./ui";

/** Der Browser: Skript an die Seite hängen, google.accounts.id lesen. Läuft nur im Browser (googleOption → "button"). */
const browser: ScriptHost = {
  addScript(src, onLoad, onError) {
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = onLoad;
    script.onerror = () => {
      script.remove();
      onError();
    };
    document.head.appendChild(script);
  },
  googleId: () => (globalThis as { google?: { accounts?: { id?: GoogleIdApi } } }).google?.accounts?.id,
};

// Eine für die ganze Seite: Google will google.accounts.id.initialize nur einmal je Seite.
const google = googleSignInSession(googleScriptLoader(browser));

type Done = (login: Session) => void;
type Extra = { password: string } | { separate: true } | Record<string, never>;

/**
 * „Mit Google anmelden“ (Backlog V3.3): im Browser zuerst der eigene Knopf, nach dem Tippen der von Google; in Expo Go
 * und im Browser über http mit einer WLAN-Adresse ein Satz, warum es hier nicht geht.
 */
export function GoogleSignIn({ option, passwordReset, onDone, onForgot }: { option: GoogleOption; passwordReset: boolean; onDone: Done; onForgot: (email: string) => void }) {
  const { t } = useI18n();
  if (option.kind === "off") return null;
  if (option.kind === "native") return <Muted>{t("account.googleNative")}</Muted>;
  if (option.kind === "insecure") return <Muted>{t("account.googleInsecure")}</Muted>;
  return <GoogleWebSignIn clientId={option.clientId} passwordReset={passwordReset} onDone={onDone} onForgot={onForgot} />;
}

/**
 * Im Browser: Erst nach dem Tippen auf den eigenen Knopf lädt die App das Skript von Google und zeigt dessen Knopf.
 * Gibt es zur Adresse schon ein Konto mit Passwort (409 auth_link_required), fragt sie nach diesem Passwort und
 * verknüpft Google damit – oder legt auf Wunsch ein eigenes Konto nur für Google an.
 */
function GoogleWebSignIn({ clientId, passwordReset, onDone, onForgot }: { clientId: string; passwordReset: boolean; onDone: Done; onForgot: (email: string) => void }) {
  const { colors, styles } = useAppTheme();
  const i18n = useI18n();
  const { t } = i18n;
  const { width } = useWindowDimensions();
  const holder = useRef<ComponentRef<typeof View>>(null);
  const [phase, setPhase] = useState<"idle" | "loading" | "shown">("idle");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<{ idToken: string; email: string } | null>(null);
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);

  // Google antwortet irgendwann nach dem Tippen auf seinen Knopf – dann mit dem aktuellen onDone und der aktuellen Sprache.
  const latest = useRef({ onDone, error: i18n.error });
  useEffect(() => {
    latest.current = { onDone, error: i18n.error };
  });

  const send = async (idToken: string, extra: Extra = {}) => {
    setBusy(true);
    setError(null);
    try {
      const login = await api.loginGoogle(idToken, extra);
      setLink(null);
      latest.current.onDone(login);
    } catch (e) {
      const email = linkRequiredEmail(e);
      if (email !== null) {
        setPassword("");
        setLink({ idToken, email });
        return;
      }
      // Das Token von Google gilt eine Stunde – danach noch einmal über den Knopf von Google.
      if ((e as { code?: string }).code === "auth_invalid_token") setLink(null);
      setError(latest.current.error(e));
    } finally {
      setBusy(false);
    }
  };

  // Für die ganze Zeit auf dieser Seite dieselbe Funktion, damit sie sich beim Verlassen abmelden lässt.
  const [receive] = useState<GoogleTokenHandler>(() => (idToken: string | null) => {
    if (idToken) void send(idToken);
    else setError(latest.current.error(new Error("google")));
  });
  useEffect(() => () => google.hide(receive), [receive]);

  const start = async () => {
    if (phase === "loading") return;
    setPhase("loading");
    setError(null);
    try {
      await google.show(clientId, holder.current, googleButtonOptions(i18n.language, Math.min(width - 64, 400)), receive);
      setPhase("shown");
    } catch {
      setError(t("account.googleUnavailable"));
      setPhase("idle");
    }
  };

  const linkWithPassword = () => {
    if (link && password && !busy) void send(link.idToken, { password });
  };

  return (
    <View style={{ gap: 10 }}>
      {phase === "shown" ? (
        <Muted>{t("account.googleNext")}</Muted>
      ) : (
        <>
          <Button label={`G  ${t("account.google")}`} variant="secondary" onPress={start} loading={phase === "loading"} />
          {/* Das Tippen ist die Einwilligung ins Laden (Datenschutzerklärung B2) – deshalb vorher, was dabei passiert. */}
          <Text style={styles.muted}>
            {t("account.googleHint")}{" "}
            <Text style={styles.link} accessibilityRole="link" onPress={() => router.push("/legal")}>
              {t("account.privacyLink")}
            </Text>
          </Text>
        </>
      )}
      {/* Hier zeigt Google seinen Knopf (google.accounts.id.renderButton); im Browser ist der View ein <div>. */}
      <View ref={holder} style={{ alignItems: "center" }} />
      {link ? (
        <View style={{ gap: 10, borderTopWidth: 1, borderColor: colors.border, paddingTop: 10 }}>
          <Text style={styles.label}>{t("account.googleLinkTitle")}</Text>
          <Muted>{link.email ? t("account.googleLinkText", { email: link.email }) : t("account.googleLinkTextGeneric")}</Muted>
          <Field label={t("account.password")}>
            <PasswordInput value={password} onChange={setPassword} label={t("account.password")} isNew={false} show={show} onSubmit={linkWithPassword} />
          </Field>
          <ChipRow>
            <Chip label={t("account.showPassword")} selected={show} onPress={() => setShow((s) => !s)} />
          </ChipRow>
          <Button label={t("account.googleLinkButton")} onPress={linkWithPassword} loading={busy} disabled={!password} />
          {passwordReset ? (
            <Button
              label={t("account.forgot")}
              variant="secondary"
              onPress={() => {
                setLink(null);
                onForgot(link.email);
              }}
            />
          ) : null}
          <Button label={t("account.googleSeparate")} variant="secondary" onPress={() => void send(link.idToken, { separate: true })} disabled={busy} />
          <Muted>{t("account.googleSeparateHint")}</Muted>
          <Button label={t("common.cancel")} variant="secondary" onPress={() => setLink(null)} disabled={busy} />
        </View>
      ) : null}
      <ErrorText message={error} />
    </View>
  );
}
