import * as AppleAuthentication from "expo-apple-authentication";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, Text, TextInput } from "react-native";
import { ComingSoon } from "../components/ComingSoon";
import { GoogleSignIn } from "../components/GoogleSignIn";
import { PasswordSignIn } from "../components/PasswordSignIn";
import { Button, Card, ErrorText, Field, Muted, Screen, styles } from "../components/ui";
import { api, hasServer, type AuthConfig } from "../lib/api";
import { googleOption, type GoogleOption } from "../lib/googleSignIn";
import { useI18n } from "../lib/i18n";
import type { Session } from "../lib/session";
import { useStore } from "../lib/store";

type Done = (login: Session) => void;

/**
 * Was die Seite zu Google zeigt (lib/googleSignIn.ts): im Browser den Knopf mit der Client-ID vom Server (sonst aus
 * EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID), in Expo Go einen Satz statt des Knopfs.
 */
function googleFor(config: AuthConfig | null): GoogleOption {
  if (!config) return { kind: "off" };
  return googleOption({
    platform: Platform.OS,
    serverGoogle: config.google,
    serverClientId: config.googleWebClientId,
    envClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
    page: Platform.OS === "web" && typeof window !== "undefined" ? window.location : undefined,
  });
}

export default function LoginScreen() {
  const { setAuth } = useStore();
  const i18n = useI18n();
  const { t } = i18n;
  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // „Passwort vergessen?“ aus der Frage nach dem Passwort beim Verknüpfen mit Google: öffnet das Zurücksetzen mit der Adresse.
  const [forgot, setForgot] = useState<{ email: string; count: number } | null>(null);

  useEffect(() => {
    if (!hasServer()) return;
    api.authConfig().then(setConfig).catch(() => setError(t("account.noServer")));
    if (Platform.OS === "ios") AppleAuthentication.isAvailableAsync().then(setAppleAvailable).catch(() => {});
  }, [t]);

  // Die Anmeldung bleibt gespeichert (lib/session.ts), bis man sich abmeldet oder sie nach 30 Tagen abläuft.
  const done: Done = (login) => {
    setAuth(login);
    if (router.canGoBack()) router.back();
    else router.replace("/profile");
  };
  const fail = (e: unknown) => {
    setBusy(false);
    setError(i18n.error(e));
  };

  const signInWithApple = async () => {
    setError(null);
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
      });
      if (!credential.identityToken) return;
      // Den Namen schickt Apple nur bei der allerersten Anmeldung.
      const fullName = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(" ") || undefined;
      setBusy(true);
      done(await api.loginApple(credential.identityToken, fullName));
    } catch (e) {
      // Abbruch durch die Nutzer:in ist kein Fehler.
      if ((e as { code?: string }).code === "ERR_REQUEST_CANCELED") return;
      fail(e);
    }
  };

  const signInDev = async () => {
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      done(await api.loginDev(name.trim(), email.trim() || undefined));
    } catch (e) {
      fail(e);
    }
  };

  // Ohne Server (Web-Version) „Bald verfügbar“ statt „Ohne Verbindung zum Server ist keine Anmeldung möglich.“
  if (!hasServer()) {
    return (
      <Screen>
        <ComingSoon />
      </Screen>
    );
  }

  const withPassword = config?.password === true;
  const withApple = appleAvailable && config?.apple === true;
  const google = googleFor(config);

  return (
    <Screen>
      <Card title={t("account.signInTitle")} icon="🔐">
        <Muted>{t("account.signInText")}</Muted>
        {config && withPassword ? (
          <PasswordSignIn
            key={forgot?.count ?? 0}
            config={config}
            onDone={done}
            initialMode={forgot ? "forgot" : undefined}
            initialEmail={forgot?.email}
          />
        ) : null}
        {withPassword && (withApple || google.kind === "button") ? <Muted>{t("account.orWith")}</Muted> : null}
        {withApple ? (
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
            buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
            cornerRadius={14}
            style={{ height: 48 }}
            onPress={signInWithApple}
          />
        ) : null}
        {google.kind !== "off" ? (
          <GoogleSignIn
            option={google}
            passwordReset={config?.passwordReset === true}
            onDone={done}
            onForgot={(email) => setForgot((f) => ({ email, count: (f?.count ?? 0) + 1 }))}
          />
        ) : config && !withPassword ? (
          // Älterer Server ohne Konten mit Passwort: wie bisher erklären, warum hier nur Apple steht.
          <Muted>{t("account.googleMissing")}</Muted>
        ) : null}
        <ErrorText message={error} />
      </Card>

      {config?.dev ? (
        <Card title={t("account.devTitle")} icon="🧪">
          <Muted>{t("account.devHint")}</Muted>
          <Field label={t("account.name")}>
            <TextInput style={styles.input} value={name} onChangeText={setName} maxLength={40} accessibilityLabel={t("account.name")} />
          </Field>
          <Field label={t("account.email")}>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              accessibilityLabel={t("account.email")}
            />
          </Field>
          <Button label={t("account.devSignIn")} onPress={signInDev} loading={busy} disabled={!name.trim()} />
        </Card>
      ) : null}
      {busy ? <Text style={styles.muted}>…</Text> : null}
    </Screen>
  );
}
