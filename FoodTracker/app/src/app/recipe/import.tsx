import * as Clipboard from "expo-clipboard";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { AppState, Platform, Text, TextInput, View } from "react-native";
import { useAiConsent } from "../../components/AiConsent";
import { Button, Card, Chip, ErrorText, Field, Muted, Screen, colors, styles } from "../../components/ui";
import { ComingSoon } from "../../components/ComingSoon";
import { ApiError, api, hasServer, type ImagePayload } from "../../lib/api";
import { useI18n } from "../../lib/i18n";
import { PLATFORM_NAMES, checkLink, cleanSocialLink, findLink, importPlatforms, importProblem, sharedLink, type SocialPlatform } from "../../lib/socialLink";
import { useStore } from "../../lib/store";
import type { Recipe } from "../../lib/types";
import { extractFrames } from "../../lib/videoFrames";
import { formatDuration, pickedDurationMs } from "../../lib/videoImport";

/** Ein gewähltes Video (gespeichertes Reel, Bildschirmaufnahme, Video-Datei) mit den Einzelbildern für die KI. */
interface PickedVideo {
  name: string | null;
  durationMs: number | null;
  frames: ImagePayload[];
}

export default function ImportRecipeScreen() {
  const { saveRecipe, ingredients, server } = useStore();
  const i18n = useI18n();
  const { t } = i18n;
  // Über „Teilen“ (Web-App auf Android, später ein Teilen-Ziel der App) kommt der Link als Parameter der Adresse.
  const { url: sharedUrl, text: sharedText, title: sharedTitle } = useLocalSearchParams<{ url?: string; text?: string; title?: string }>();
  const shared = sharedLink({ url: sharedUrl, text: sharedText, title: sharedTitle });
  const [url, setUrl] = useState(shared ?? "");
  // Ein weiterer geteilter Link, während der Bildschirm offen ist (Muster „Zustand an geänderte Eingaben anpassen“).
  const [lastShared, setLastShared] = useState(shared);
  if (shared !== lastShared) {
    setLastShared(shared);
    if (shared) setUrl(shared);
  }
  const [caption, setCaption] = useState("");
  const [video, setVideo] = useState<PickedVideo | null>(null);
  const [loading, setLoading] = useState<"frames" | "import" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pasteNote, setPasteNote] = useState<string | null>(null);
  const [clipboardHasLink, setClipboardHasLink] = useState(false);
  const [platforms, setPlatforms] = useState<SocialPlatform[]>(() => importPlatforms(null));
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const consent = useAiConsent();

  const link = useMemo(() => checkLink(url, platforms), [url, platforms]);
  const platformList = platforms.map((p) => PLATFORM_NAMES[p]).join(", ");

  // Welche Links der Server liest (ältere Server sagen nichts: Instagram und TikTok). Die Adresse lädt die App erst
  // nach dem Start – deshalb hängt das an `server.url`.
  useEffect(() => {
    if (!server.url) return;
    let active = true;
    api.health().then(
      (health) => active && setPlatforms(importPlatforms(health)),
      () => {},
    );
    return () => {
      active = false;
    };
  }, [server.url]);

  // iPhone: Liegt ein Link in der Zwischenablage, darauf hinweisen. `hasUrlAsync` fragt nur, ob es einen gibt – das
  // löst die Frage „… möchte einfügen“ nicht aus. Auch beim Zurückkehren aus Instagram oder TikTok.
  useEffect(() => {
    if (Platform.OS !== "ios") return;
    const check = () => Clipboard.hasUrlAsync().then(setClipboardHasLink, () => setClipboardHasLink(false));
    check();
    const subscription = AppState.addEventListener("change", (state) => state === "active" && check());
    return () => subscription.remove();
  }, []);

  /** Text aus der Zwischenablage: der Link darin, ohne Tracking-Angaben. */
  const pasteText = (text: string) => {
    const found = findLink(text);
    if (!found) {
      setPasteNote(t("import.clipboardNoLink"));
      return;
    }
    setUrl(cleanSocialLink(found));
    setPasteNote(null);
    setClipboardHasLink(false);
  };

  const pasteFromClipboard = async () => {
    try {
      pasteText(await Clipboard.getStringAsync());
    } catch {
      // Im Browser abgelehnt oder nicht möglich (z. B. Safari) – dann von Hand einfügen.
      setPasteNote(t("import.clipboardBlocked"));
    }
  };

  /** Eingefügten Text (z. B. „Schau dir das an: https://…?igsh=…“) auf den bereinigten Link kürzen. */
  const tidyUrl = () => {
    if (link.state === "ok" || link.state === "server_lacks" || link.state === "unsupported") setUrl(link.url);
  };

  const pickVideo = async () => {
    setError(null);
    // iOS braucht für das Originalvideo (ohne Bearbeiten, unverändert – die Standardwerte) die Berechtigung für die
    // Mediathek; laut Expo-Doku vorher fragen, sonst kommt die Frage erst nach der Auswahl.
    if (Platform.OS === "ios") await ImagePicker.requestMediaLibraryPermissionsAsync().catch(() => undefined);
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: "videos" });
    const asset = result.canceled ? undefined : result.assets?.[0];
    if (!asset) return;
    setLoading("frames");
    try {
      const durationMs = pickedDurationMs(asset.duration, Platform.OS === "web");
      const frames = await extractFrames(asset.uri, durationMs);
      if (frames.length === 0) {
        setVideo(null);
        setError(t(Platform.OS === "web" ? "import.videoUnreadableWeb" : "import.videoUnreadable"));
        return;
      }
      setVideo({ name: asset.fileName ?? null, durationMs, frames });
    } finally {
      setLoading(null);
    }
  };

  // Nur Links, die der Server lesen kann, gehen mit; sonst zählen Beschreibung und Video allein.
  const sendUrl = link.state === "ok" ? link.url : undefined;
  const frames = video?.frames ?? [];
  const canStart = hasServer() && loading === null && (!!sendUrl || !!caption.trim() || frames.length > 0);

  const start = async () => {
    setError(null);
    tidyUrl();
    if (!(await consent.ask("import"))) return;
    setLoading("import");
    try {
      const result = await api.importRecipe({
        url: sendUrl,
        caption: caption.trim() || undefined,
        frames,
        language: i18n.language,
      });
      setRecipe(result.recipe);
    } catch (e) {
      // Ohne lesbare Beschreibung bzw. ohne Rezept darin: um Caption oder Video bitten (lib/socialLink.ts, importProblem).
      const problem = e instanceof ApiError ? importProblem(e.code, e.details, { caption: !!caption.trim(), frames: frames.length > 0 }) : null;
      setError(problem ? t(problem.key, problem.params) : i18n.error(e));
    } finally {
      setLoading(null);
    }
  };

  const save = () => {
    if (!recipe) return;
    saveRecipe(recipe);
    router.dismissTo(`/recipe/${encodeURIComponent(recipe.id)}`);
  };

  const linkNote =
    link.state === "ok"
      ? { text: t("import.recognized", { platform: PLATFORM_NAMES[link.platform] }), color: colors.primaryDark }
      : link.state === "server_lacks"
        ? { text: t("import.serverLacks", { platform: PLATFORM_NAMES[link.platform] }), color: colors.warningText }
        : link.state === "unsupported"
          ? { text: t("import.unsupportedLink", { platforms: platformList }), color: colors.warningText }
          : link.state === "no_link"
            ? { text: t("import.noLink"), color: colors.warningText }
            : null;

  return (
    <Screen>
      {consent.dialog}
      {/* Den Import macht die KI auf dem Server; ohne Server gleich erklären statt nach dem Ausfüllen zu scheitern. */}
      {hasServer() ? null : <ComingSoon />}
      <Card>
        <Muted>{t("import.hint")}</Muted>
        <Field label={t("import.url")} hint={link.state === "empty" ? t("import.supported", { platforms: platformList }) : undefined}>
          <View style={styles.row}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              accessibilityLabel={t("import.url")}
              value={url}
              onChangeText={(text) => {
                setUrl(text);
                setPasteNote(null);
              }}
              onBlur={tidyUrl}
              placeholder={t("import.urlPlaceholder")}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
            />
            {Clipboard.isPasteButtonAvailable ? (
              // Eigener Knopf von iOS: fügt ohne die Frage „… möchte einfügen“ ein.
              <Clipboard.ClipboardPasteButton
                acceptedContentTypes={["plain-text", "url"]}
                displayMode="labelOnly"
                cornerStyle="large"
                backgroundColor={colors.primary}
                foregroundColor={colors.primaryText}
                style={{ width: 104, height: 44 }}
                onPress={(data) => (data.type === "text" ? pasteText(data.text) : setPasteNote(t("import.clipboardNoLink")))}
              />
            ) : (
              <Button label={t("import.paste")} variant="secondary" onPress={pasteFromClipboard} />
            )}
          </View>
        </Field>
        {linkNote ? <Text style={[styles.muted, { color: linkNote.color }]}>{linkNote.text}</Text> : null}
        {pasteNote ? <Text style={[styles.muted, { color: colors.warningText }]}>{pasteNote}</Text> : null}
        {clipboardHasLink && link.state === "empty" ? <Muted>📋 {t("import.clipboardHasLink")}</Muted> : null}
        <Field label={t("import.caption")} hint={t("import.captionHint")}>
          <TextInput
            style={[styles.input, { minHeight: 80 }]}
            accessibilityLabel={t("import.caption")}
            value={caption}
            onChangeText={setCaption}
            multiline
          />
        </Field>
        <Field label={t("import.video")} hint={t("import.videoHint")}>
          {video ? (
            <View style={styles.row}>
              <Text style={[styles.muted, { flex: 1 }]}>
                ✓ {[video.name, video.durationMs ? formatDuration(video.durationMs) : null, t("import.frames", { n: video.frames.length })]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
              <Chip label={t("import.removeVideo")} onPress={() => setVideo(null)} disabled={loading !== null} />
            </View>
          ) : (
            <Button label={t("import.pickVideo")} variant="secondary" onPress={pickVideo} loading={loading === "frames"} />
          )}
        </Field>
        <Button label={t("import.start")} onPress={start} loading={loading === "import"} disabled={!canStart} />
        <ErrorText message={error} />
      </Card>

      {recipe ? (
        <Card title={recipe.name}>
          <Muted>{t("import.review")}</Muted>
          <Muted>
            {t("common.minutes", { n: recipe.cookMinutes })} · {recipe.mealTypes.map(i18n.mealType).join(", ")}
          </Muted>
          <Text style={styles.label}>{t("recipes.ingredients")}</Text>
          {recipe.ingredients.map((ri) => (
            <View key={ri.ingredientId} style={styles.row}>
              <Text style={styles.text}>{i18n.ingredientName(ri.ingredientId)}</Text>
              <Muted>{i18n.amount(ri.amount, ingredients.get(ri.ingredientId)?.unit ?? "g")}</Muted>
            </View>
          ))}
          {recipe.otherIngredients.map((line, i) => (
            <Muted key={i}>• {line}</Muted>
          ))}
          <Text style={styles.label}>{t("recipes.steps")}</Text>
          {recipe.steps.map((step, i) => (
            <Text key={i} style={styles.text}>
              {i + 1}. {step}
            </Text>
          ))}
          <Button label={t("common.save")} onPress={save} />
        </Card>
      ) : null}
    </Screen>
  );
}
