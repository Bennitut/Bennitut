import * as Clipboard from "expo-clipboard";
import * as Linking from "expo-linking";
import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { AccessibilityInfo, Platform, Share, Text, View } from "react-native";
import type { TKey } from "../i18n";
import { ApiError, api, hasServer } from "../lib/api";
import { confirmAction } from "../lib/confirmDialog";
import { formatDate } from "../lib/dates";
import {
  JOIN_MODES,
  JOIN_PATH,
  householdAccess,
  householdErrorKey,
  householdLimits,
  leaveOutcome,
  memberActions,
  normalizeInviteCode,
  stopsHouseholdAction,
  webInviteLink,
  type Household,
  type HouseholdInvite,
  type HouseholdMember,
  type JoinMode,
} from "../lib/household";
import { useI18n } from "../lib/i18n";
import { today } from "../lib/pantry";
import type { ServerHealth } from "../lib/serverStatus";
import { useStore } from "../lib/store";
import { SyncConsentQuestion } from "./SyncConsent";
import { Badge, Button, Card, Chip, ChipRow, Field, Input, Muted, useAppTheme } from "./ui";

type Message = { text: string; error: boolean } | null;
/** Was gerade läuft: Anlegen, Einladen, Beitreten, Verlassen bzw. eine Aktion bei einem Mitglied oder einer Einladung. */
type Busy = "create" | "invite" | "join" | "leave" | `member:${string}` | `invite:${string}` | null;

const MODE_LABELS: Record<JoinMode, { label: TKey; hint: TKey }> = {
  bring: { label: "household.modeBring", hint: "household.modeBringHint" },
  replace: { label: "household.modeReplace", hint: "household.modeReplaceHint" },
};

/**
 * Nach diesen Fehlern stimmt das Bild der Karte nicht mehr (entfernt, Verwaltung gewechselt, schon beigetreten, voll
 * oder Einladungen von einem anderen Gerät): den Haushalt neu laden.
 */
const STALE = new Set([
  "household_not_found",
  "household_member_not_found",
  "household_forbidden",
  "household_exists",
  "household_full",
  "household_invites_full",
]);

/**
 * Link zum Beitreten (V5.8 Teil 3b): in der Web-Version die eigene Adresse samt Unterpfad (GitHub Pages), in der App
 * `Linking.createURL` – `foodtracker://household?code=…`, in Expo Go `exp://<Laptop>:8081/--/household?code=…` (öffnet nur
 * im selben WLAN, solange Expo läuft; deshalb nennt die Einladung auch den Code).
 */
function inviteLink(code: string): string {
  if (Platform.OS !== "web") return Linking.createURL(JOIN_PATH, { queryParams: { code } });
  return typeof window === "undefined" ? "" : webInviteLink(window.location.origin, process.env.EXPO_BASE_URL, code);
}

/**
 * Karte „🏠 Haushalt“ im Profil (lib/household.ts, Backlog V5.8 Teil 3): anlegen, mit Code beitreten samt der Frage
 * „mitnehmen oder ersetzen“, Mitglieder sehen, einladen (Code und Link zum Teilen, offene Einladungen zurückziehen),
 * Mitglieder entfernen und die Verwaltung übergeben (mit Rückfrage), verlassen. Nur mit Konto und einem Server, der
 * Haushalte kennt; vorher die Einwilligung in den Abgleich. Der Schlüssel im Profil ist das Konto – ein anderes beginnt
 * leer. `linkCode`: gültiger Code aus einem Link (app/household.tsx) – das Feld zum Beitreten ist dann offen und
 * ausgefüllt; beitreten muss man selbst.
 */
export function HouseholdCard({ health, linkCode }: { health: ServerHealth | null | undefined; linkCode?: string }) {
  const { colors, styles } = useAppTheme();
  const { auth, syncStatus, askSyncConsent, refreshConsents, syncNow, refreshSync } = useStore();
  const i18n = useI18n();
  const { t } = i18n;
  const limits = householdLimits(health);
  const access = householdAccess({ server: hasServer(), signedIn: !!auth, limits, syncStatus });
  /** undefined = wird geladen, null = kein Haushalt, "failed" = ließ sich nicht laden. */
  const [household, setHousehold] = useState<Household | null | undefined | "failed">(undefined);
  const [busy, setBusy] = useState<Busy>(null);
  /** Dasselbe für Rückfragen: Nach dem Dialog gilt, was jetzt läuft, nicht was beim Tippen lief. */
  const busyRef = useRef<Busy>(null);
  /** Zählt Änderungen und Ladevorgänge: Eine ältere Antwort von GET /api/household überschreibt nichts Neueres. */
  const seq = useRef(0);
  const [message, setMessage] = useState<Message>(null);
  const [askingSync, setAskingSync] = useState(false);
  const [joining, setJoining] = useState(!!linkCode);
  const [code, setCode] = useState(linkCode ?? "");
  /** Geöffnet über einen Link und noch nicht angelegt oder beigetreten: Im Haushalt sagt die Karte, warum der Code nicht greift. */
  const [fromLink, setFromLink] = useState(!!linkCode);
  const [mode, setMode] = useState<JoinMode>("bring");
  /** Die neue Einladung mit Code – den gibt es nur in der Antwort des Servers, also nur bis die Karte sich schließt. */
  const [fresh, setFresh] = useState<{ code: string; invite: HouseholdInvite } | null>(null);
  const ready = access === "ready";

  /** Neuer Stand; der Code der neuen Einladung bleibt nur, solange sie in diesem Haushalt noch offen ist. */
  const show = useCallback((next: Household | null) => {
    setHousehold(next);
    setFresh((f) => (f && next?.role === "owner" && next.invites.some((i) => i.id === f.invite.id) ? f : null));
  }, []);

  const load = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const next = await api.household();
      if (mine === seq.current) show(next);
    } catch {
      // Ein schon geladener Haushalt bleibt stehen (etwa kurz ohne Verbindung); sonst die Meldung mit „Noch einmal laden“.
      if (mine === seq.current) setHousehold((current) => (current === undefined || current === "failed" ? "failed" : current));
    }
  }, [show]);

  // Bei jedem Öffnen des Profils neu – jemand anderes kann inzwischen beigetreten sein oder einen entfernt haben.
  useFocusEffect(
    useCallback(() => {
      if (ready) void load();
    }, [ready, load]),
  );

  if (access === "hidden") return null;

  const day = (iso: string) => formatDate(today(new Date(iso)), i18n.language);
  const nameOf = (member: HouseholdMember) => member.name.trim() || t("household.unnamed");
  /** Rückmeldung unter der Karte; VoiceOver liest aria-live nicht vor – auf dem iPhone ansagen. */
  const say = (text: string, error: boolean) => {
    setMessage({ text, error });
    if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(text);
  };
  const done = (text: string) => say(text, false);
  /** Meldung zu einem Fehler; bei veraltetem Stand neu laden, bei fehlender Einwilligung diese neu erfragen. */
  const fail = (e: unknown, joinMode?: JoinMode) => {
    const code = e instanceof ApiError ? e.code : "internal";
    const key = householdErrorKey(code, joinMode);
    say(key ? t(key) : i18n.error(e), true);
    if (code === "consent_required") void refreshConsents();
    if (STALE.has(code)) void load();
  };
  /** Eine Aktion nach der anderen; was vorher zu laden begann, überschreibt ihr Ergebnis nicht (seq). */
  const run = async (what: NonNullable<Busy>, action: () => Promise<void>, joinMode?: JoinMode) => {
    if (busyRef.current) return;
    busyRef.current = what;
    seq.current++;
    setBusy(what);
    setMessage(null);
    try {
      await action();
    } catch (e) {
      fail(e, joinMode);
    } finally {
      busyRef.current = null;
      setBusy(null);
    }
  };

  /**
   * Vor dem Anlegen, Beitreten und Gehen einmal abgleichen, danach Plan, Vorrat und „Zusätzlich“ vom neuen Besitzer holen
   * (lib/dataSync.ts, V5.8 Teil 4a): Was jetzt noch auf dem Gerät wartet, ersetzte sonst der Stand des Servers. Lehnt der
   * Server den Abgleich selbst ab, geht es trotzdem weiter (stopsHouseholdAction).
   */
  const syncFirst = async () => {
    try {
      await syncNow();
    } catch (e) {
      if (stopsHouseholdAction(e instanceof ApiError ? e.code : null)) throw e;
    }
  };

  const create = () =>
    run("create", async () => {
      await syncFirst();
      show(await api.createHousehold());
      refreshSync();
      setFromLink(false);
      done(t("household.created"));
    });

  const join = () => {
    const normalized = normalizeInviteCode(code);
    if (!normalized) {
      say(t("household.codeInvalid"), true);
      return;
    }
    return run(
      "join",
      async () => {
        await syncFirst();
        show(await api.joinHousehold(normalized, mode));
        refreshSync();
        setJoining(false);
        setCode("");
        setFromLink(false);
        done(t("household.joined"));
      },
      mode,
    );
  };

  const invite = () =>
    run("invite", async () => {
      setFresh(await api.inviteToHousehold());
      await load();
    });

  const revoke = (item: HouseholdInvite) =>
    run(`invite:${item.id}`, async () => {
      await api.revokeHouseholdInvite(item.id);
      await load();
      done(t("household.revoked"));
    });

  /** In die Zwischenablage; `doneKey`: Bestätigung danach. */
  const copy = async (text: string, doneKey: TKey) => {
    try {
      if ((await Clipboard.setStringAsync(text)) === false) throw new Error("clipboard");
      done(t(doneKey));
    } catch {
      say(t("household.copyFailed"), true);
    }
  };

  /**
   * Teilen über das Menü des Handys bzw. des Browsers – Link zum Beitreten und Code; wo der Browser kein Menü hat, kommt
   * die Einladung in die Zwischenablage. Abbrechen im Menü ändert nichts.
   */
  const share = async (item: { code: string; invite: HouseholdInvite }) => {
    setMessage(null);
    const text = t("household.shareText", { link: inviteLink(item.code), code: item.code, date: day(item.invite.expiresAt) });
    const canShare = Platform.OS !== "web" || (typeof navigator !== "undefined" && typeof navigator.share === "function");
    if (canShare) {
      try {
        await Share.share({ message: text });
        return;
      } catch (e) {
        if ((e as { name?: unknown } | null)?.name === "AbortError") return;
      }
    }
    await copy(text, "household.copied");
  };

  const remove = async (member: HouseholdMember) => {
    if (busyRef.current) return;
    const name = nameOf(member);
    const sure = await confirmAction({
      title: t("household.removeTitle", { name }),
      message: t("household.removeText", { name }),
      confirm: t("household.removeConfirm"),
      cancel: t("common.cancel"),
    });
    if (!sure) return;
    await run(`member:${member.id}`, async () => {
      // Entfernen zieht alle offenen Einladungen zurück (server/src/household/store.ts) – auch die eben erstellte; das
      // Neuladen räumt ihren Code weg.
      await api.removeHouseholdMember(member.id);
      await load();
      done(t("household.removed", { name }));
    });
  };

  const handOver = async (member: HouseholdMember) => {
    if (busyRef.current) return;
    const name = nameOf(member);
    const sure = await confirmAction({
      title: t("household.handOverTitle", { name }),
      message: t("household.handOverText", { name }),
      confirm: t("household.handOverConfirm"),
      cancel: t("common.cancel"),
    });
    if (!sure) return;
    await run(`member:${member.id}`, async () => {
      await api.handOverHousehold(member.id);
      await load();
      done(t("household.handedOver", { name }));
    });
  };

  const leave = async (current: Household) => {
    if (busyRef.current) return;
    const outcome = leaveOutcome(current);
    const sure = await confirmAction({
      title: t("household.leaveTitle"),
      message:
        outcome.kind === "last"
          ? t("household.leaveLast")
          : outcome.kind === "handOver"
            ? `${t("household.leaveText")} ${t("household.leaveOwner", { name: outcome.to.trim() || t("household.unnamed") })}`
            : t("household.leaveText"),
      confirm: t("household.leaveConfirm"),
      cancel: t("common.cancel"),
    });
    if (!sure) return;
    await run("leave", async () => {
      await syncFirst();
      await api.leaveHousehold();
      show(null);
      refreshSync();
      done(t("household.left"));
    });
  };

  const feedback = message ? (
    <View aria-live="polite">
      <Text style={message.error ? styles.error : styles.text}>{message.text}</Text>
    </View>
  ) : null;

  if (access === "consent") {
    return (
      <Card title={t("household.title")} icon="🏠">
        <Text style={styles.text}>{t("household.intro")}</Text>
        <Muted>{t("household.personal")}</Muted>
        <Muted>{t("household.consentNeeded")}</Muted>
        {/* Steht die Frage schon oben im Profil (components/SyncConsent.tsx), nicht noch einmal hier. */}
        {askingSync ? (
          <SyncConsentQuestion onDone={() => setAskingSync(false)} onCancel={() => setAskingSync(false)} />
        ) : askSyncConsent ? null : (
          <Button label={t("household.switchOnSync")} onPress={() => setAskingSync(true)} />
        )}
        {feedback}
      </Card>
    );
  }

  if (household === undefined || household === "failed") {
    return (
      <Card title={t("household.title")} icon="🏠">
        {household === undefined ? <Muted>{t("household.loading")}</Muted> : <Text style={styles.error}>{t("household.loadFailed")}</Text>}
        {household === "failed" ? <Button label={t("household.retry")} variant="secondary" onPress={() => void load()} /> : null}
      </Card>
    );
  }

  if (household === null) {
    return (
      <Card title={t("household.title")} icon="🏠">
        <Text style={styles.text}>{t("household.intro")}</Text>
        <Muted>{t("household.personal")}</Muted>
        <Muted>{t("household.visible")}</Muted>
        <Button label={t("household.create")} loading={busy === "create"} onPress={() => void create()} />
        <Button
          label={t("household.joinOpen")}
          variant="secondary"
          onPress={() => {
            setJoining((open) => !open);
            setMessage(null);
          }}
        />
        {joining ? (
          <View style={{ gap: 10 }}>
            <Field label={t("household.codeLabel")} hint={t("household.codeHint")}>
              <Input
                value={code}
                onChangeText={(text) => {
                  setCode(text);
                  // Eine Fehlermeldung zum vorigen Code gilt für den neuen nicht mehr.
                  setMessage((m) => (m?.error ? null : m));
                }}
                accessibilityLabel={t("household.codeLabel")}
                placeholder="ABCDE-FGHJK"
                autoCapitalize="characters"
                autoCorrect={false}
                autoComplete="off"
                maxLength={400}
                onSubmitEditing={() => void join()}
              />
            </Field>
            <Text style={styles.label}>{t("household.modeQuestion")}</Text>
            <ChipRow>
              {JOIN_MODES.map((m) => (
                <Chip key={m} label={t(MODE_LABELS[m].label)} selected={mode === m} onPress={() => setMode(m)} />
              ))}
            </ChipRow>
            <Muted>{t(MODE_LABELS[mode].hint)}</Muted>
            <Button label={t("household.join")} loading={busy === "join"} disabled={code.trim() === ""} onPress={() => void join()} />
          </View>
        ) : null}
        {feedback}
      </Card>
    );
  }

  const isOwner = household.role === "owner";
  const owner = household.members.find((m) => m.role === "owner");
  const max = limits?.maxMembers ?? household.members.length;
  return (
    <Card title={t("household.title")} icon="🏠">
      {/* Über einen Link gekommen, aber schon in einem Haushalt: Der Server nähme den Code nicht an. */}
      {fromLink ? <Text style={styles.text}>{t("household.linkMember")}</Text> : null}
      <Muted>{t("household.personal")}</Muted>
      <Text style={styles.label}>{t("household.members", { n: household.members.length, max })}</Text>
      {household.members.map((member, index) => {
        const name = nameOf(member);
        const actions = memberActions(household, member);
        return (
          <View key={member.id} style={{ gap: 6, paddingTop: index > 0 ? 8 : 0, borderTopWidth: index > 0 ? 1 : 0, borderColor: colors.border }}>
            <View style={styles.row}>
              <Text style={[styles.text, { flex: 1, fontWeight: "600" }]}>{member.you ? t("household.you", { name }) : name}</Text>
              {member.role === "owner" ? <Badge label={t("household.owner")} /> : null}
            </View>
            <Muted>{t("household.since", { date: day(member.joinedAt) })}</Muted>
            {actions.handOver || actions.remove ? (
              <View style={{ flexDirection: "row", gap: 8 }}>
                {actions.handOver ? (
                  <View style={{ flex: 1 }}>
                    <Button
                      label={t("household.handOver")}
                      accessibilityLabel={t("household.handOverLabel", { name })}
                      variant="secondary"
                      loading={busy === `member:${member.id}`}
                      onPress={() => void handOver(member)}
                    />
                  </View>
                ) : null}
                {actions.remove ? (
                  <View style={{ flex: 1 }}>
                    <Button
                      label={t("household.remove")}
                      accessibilityLabel={t("household.removeLabel", { name })}
                      variant="secondary"
                      disabled={busy === `member:${member.id}`}
                      onPress={() => void remove(member)}
                    />
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        );
      })}
      {household.members.length === 1 ? <Muted>{t("household.alone")}</Muted> : null}
      {!isOwner && owner ? <Muted>{t("household.ownerIs", { name: nameOf(owner) })}</Muted> : null}

      {isOwner ? (
        <>
          {fresh ? (
            <View style={{ gap: 8, borderWidth: 1, borderColor: colors.primary, borderRadius: 12, padding: 12 }}>
              <Text style={styles.label}>{t("household.codeTitle")}</Text>
              <Text selectable style={[styles.text, { fontSize: 26, fontWeight: "700", letterSpacing: 2, textAlign: "center" }]}>
                {fresh.code}
              </Text>
              <Muted>{t("household.codeOnce", { date: day(fresh.invite.expiresAt) })}</Muted>
              <Button label={t("household.share")} onPress={() => void share(fresh)} />
              <Button label={t("household.copy")} variant="secondary" onPress={() => void copy(fresh.code, "household.codeCopied")} />
              <Button label={t("common.close")} variant="secondary" onPress={() => setFresh(null)} />
            </View>
          ) : household.members.length >= max ? (
            <Muted>{t("household.full", { max })}</Muted>
          ) : (
            <Button label={t("household.invite")} loading={busy === "invite"} onPress={() => void invite()} />
          )}
          {household.invites.length > 0 ? (
            <Field label={t("household.openInvites")}>
              {household.invites.map((item) => {
                const created = day(item.createdAt);
                return (
                  <View key={item.id} style={[styles.row, { paddingVertical: 4 }]}>
                    <Text style={[styles.text, { flex: 1 }]}>{t("household.inviteUntil", { created, date: day(item.expiresAt) })}</Text>
                    <Button
                      label={t("household.revoke")}
                      accessibilityLabel={t("household.revokeLabel", { created })}
                      variant="secondary"
                      loading={busy === `invite:${item.id}`}
                      onPress={() => void revoke(item)}
                    />
                  </View>
                );
              })}
            </Field>
          ) : null}
        </>
      ) : null}

      <Button label={t("household.leave")} variant="secondary" loading={busy === "leave"} onPress={() => void leave(household)} />
      {feedback}
    </Card>
  );
}
