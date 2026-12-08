import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, Platform, Text, TextInput } from "react-native";
import { Button, Card, Chip, ChipRow, ErrorText, Field, Muted, Screen, colors, styles } from "../components/ui";
import { contentLocale } from "../i18n";
import { api } from "../lib/api";
import {
  CONTACT_MESSAGE_MAX_LENGTH,
  CONTACT_MESSAGE_MIN_LENGTH,
  CONTACT_NAME_MAX_LENGTH,
  CONTACT_TOPICS,
  CONTACT_TOPIC_KEYS,
  contactMailto,
  contactPayload,
  contactProblem,
  contactRoute,
  type ContactDraft,
  type ContactProblem,
} from "../lib/contact";
import { useI18n } from "../lib/i18n";
import { isMissing } from "../lib/legal";
import type { ServerHealth } from "../lib/serverStatus";
import { useStore } from "../lib/store";
import { ANGABEN } from "../legal/angaben";

/** Adresse aus dem Impressum – für den Weg über die E-Mail-App (ohne Server, Server zu alt oder nicht erreichbar). */
const OPERATOR_EMAIL = isMissing(ANGABEN.email) ? null : ANGABEN.email.trim();

const linkStyle = { color: colors.primaryDark, textDecorationLine: "underline" } as const;

/**
 * Kontaktformular (Vorrang 2, Antwort 6): Mit Server geht die Nachricht an POST /api/contact (von dort per E-Mail an den
 * Betreiber oder in den Admin-Bereich); ohne Server, mit einem älteren Server oder wenn das Senden scheitert, öffnet
 * „Mit der E-Mail-App senden“ eine fertige E-Mail an die Adresse aus dem Impressum.
 */
export default function ContactScreen() {
  const { auth, server } = useStore();
  const i18n = useI18n();
  const { t } = i18n;
  const [fields, setFields] = useState<Omit<ContactDraft, "email">>({ topic: "question", name: "", message: "" });
  /** Antwortadresse; null = noch nicht angefasst – dann die Adresse des Kontos, falls angemeldet (lässt sich ändern). */
  const [emailInput, setEmailInput] = useState<string | null>(null);
  const draft: ContactDraft = { ...fields, email: emailInput ?? auth?.user.email ?? "" };
  /** Antwort von /api/health für diese Server-Adresse (health null = keine Antwort). */
  const [checked, setChecked] = useState<{ url: string; health: ServerHealth | null } | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<{ email: string | null } | null>(null);
  const [problem, setProblem] = useState<ContactProblem | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Senden an den Server ist gescheitert – dann zusätzlich der Weg über die E-Mail-App. */
  const [failed, setFailed] = useState(false);

  // Kennt der Server das Formular? Die Adresse lädt die App erst nach dem Start – deshalb hängt das an `server.url`.
  useEffect(() => {
    const url = server.url;
    if (!url) return;
    let active = true;
    api.health().then(
      (health) => active && setChecked({ url, health }),
      () => active && setChecked({ url, health: null }),
    );
    return () => {
      active = false;
    };
  }, [server.url]);

  const health = checked && checked.url === server.url ? checked.health : undefined;
  const route = contactRoute(server.url !== null, health);
  const update = (patch: Partial<ContactDraft>) => {
    const { email, ...rest } = patch;
    if (email !== undefined) setEmailInput(email);
    setFields((f) => ({ ...f, ...rest }));
    setProblem(null);
    setError(null);
  };
  const problemText = problem
    ? t(`contact.${problem}`, { min: CONTACT_MESSAGE_MIN_LENGTH, max: problem === "nameTooLong" ? CONTACT_NAME_MAX_LENGTH : CONTACT_MESSAGE_MAX_LENGTH })
    : null;

  const submit = async () => {
    const found = contactProblem(draft);
    setProblem(found);
    setError(null);
    if (found) return;
    setSending(true);
    try {
      await api.sendContact(contactPayload(draft, contentLocale(i18n.language, i18n.region), Platform.OS));
      setSent({ email: draft.email.trim() || null });
      setFields((f) => ({ ...f, message: "" }));
      setFailed(false);
    } catch (e) {
      setError(i18n.error(e));
      setFailed(true);
    } finally {
      setSending(false);
    }
  };

  const sendByMail = () => {
    if (!OPERATOR_EMAIL) return;
    // Die Antwortadresse braucht es hier nicht: Die E-Mail geht vom eigenen Postfach aus.
    const found = contactProblem({ ...draft, email: "" });
    setProblem(found);
    if (found) return;
    const url = contactMailto(draft, { to: OPERATOR_EMAIL, subject: t("contact.mailSubject", { topic: t(CONTACT_TOPIC_KEYS[draft.topic]) }) });
    Linking.openURL(url).catch(() => setError(t("contact.mailFailed", { email: OPERATOR_EMAIL })));
  };

  if (sent) {
    return (
      <Screen>
        <Card title={t("contact.sentTitle")} icon="✅">
          <Muted>{sent.email ? t("contact.sentReply", { email: sent.email }) : t("contact.sentNoReply")}</Muted>
          <Button label={t("contact.another")} variant="secondary" onPress={() => setSent(null)} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <Card title={t("contact.title")} icon="✉️">
        <Muted>{t("contact.intro")}</Muted>
        <Field label={t("contact.topic")}>
          <ChipRow>
            {CONTACT_TOPICS.map((topic) => (
              <Chip key={topic} label={t(CONTACT_TOPIC_KEYS[topic])} selected={draft.topic === topic} onPress={() => update({ topic })} />
            ))}
          </ChipRow>
        </Field>
        <Field label={t("contact.name")}>
          <TextInput
            style={styles.input}
            value={draft.name}
            onChangeText={(name) => update({ name })}
            maxLength={CONTACT_NAME_MAX_LENGTH}
            autoComplete="name"
            textContentType="name"
            accessibilityLabel={t("contact.name")}
          />
        </Field>
        {route !== "email" ? (
          <Field label={t("contact.email")} hint={t("contact.emailHint")}>
            <TextInput
              style={styles.input}
              value={draft.email}
              onChangeText={(email) => update({ email })}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              autoComplete="email"
              textContentType="emailAddress"
              accessibilityLabel={t("contact.email")}
            />
          </Field>
        ) : null}
        <Field label={t("contact.message")} hint={t("contact.count", { n: draft.message.trim().length, max: CONTACT_MESSAGE_MAX_LENGTH })}>
          <TextInput
            style={[styles.input, { minHeight: 140, textAlignVertical: "top" }]}
            value={draft.message}
            onChangeText={(message) => update({ message })}
            multiline
            maxLength={CONTACT_MESSAGE_MAX_LENGTH}
            placeholder={t("contact.messagePlaceholder")}
            accessibilityLabel={t("contact.message")}
          />
        </Field>
        <Text style={styles.muted}>
          {t("contact.privacy")}{" "}
          <Text style={linkStyle} accessibilityRole="link" onPress={() => router.push("/legal")}>
            {t("contact.privacyLink")}
          </Text>
        </Text>
        <ErrorText message={problemText ?? error} />

        {route === "checking" ? <Button label={t("contact.checking")} disabled onPress={() => undefined} /> : null}
        {route === "server" ? <Button label={t("contact.send")} loading={sending} onPress={submit} /> : null}
        {route === "server" && failed && OPERATOR_EMAIL ? <Button label={t("contact.viaEmailInstead")} variant="secondary" onPress={sendByMail} /> : null}
        {route === "email" && OPERATOR_EMAIL ? (
          <>
            <Muted>{t("contact.noServer", { email: OPERATOR_EMAIL })}</Muted>
            <Button label={t("contact.viaEmail")} onPress={sendByMail} />
          </>
        ) : null}
        {route !== "email" && OPERATOR_EMAIL ? <Muted>{t("contact.directEmail", { email: OPERATOR_EMAIL })}</Muted> : null}
      </Card>
    </Screen>
  );
}
