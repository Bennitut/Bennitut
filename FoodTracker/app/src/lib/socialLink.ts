// Links zu Koch-Videos für den Rezept-Import (app/recipe/import.tsx): aus eingefügtem Text, der Zwischenablage oder
// einem über „Teilen“ geschickten Text den Link herausholen, die Plattform erkennen und Tracking-Angaben entfernen.
// Ohne native Module, damit es in test/ läuft.

export type SocialPlatform = "instagram" | "tiktok" | "youtube";

export const SOCIAL_PLATFORMS: readonly SocialPlatform[] = ["instagram", "tiktok", "youtube"];

export const PLATFORM_NAMES: Record<SocialPlatform, string> = { instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube" };

/**
 * Plattformen, deren Links ein Server liest, der dazu nichts sagt (alle bis 03.12.2026): Instagram und TikTok.
 * Neuere Server nennen sie in GET /api/health unter `import.platforms`.
 */
export const DEFAULT_IMPORT_PLATFORMS: readonly SocialPlatform[] = ["instagram", "tiktok"];

/** Hosts je Plattform – der Name selbst oder eine Subdomain davon (www., m., vm. …), wie im Server. */
const HOSTS: Record<SocialPlatform, readonly string[]> = {
  instagram: ["instagram.com"],
  tiktok: ["tiktok.com"],
  youtube: ["youtube.com", "youtu.be"],
};

const hostMatches = (host: string, allowed: readonly string[]) => allowed.some((a) => host === a || host.endsWith(`.${a}`));

/** Satzzeichen und Klammern, die beim Kopieren vor bzw. nach einem Link hängen bleiben. */
const LEADING = /^[(<\[{"'“”„‘’«»]+/;
const TRAILING = /[.,;:!?'"“”„‘’«»)\]}>]+$/;
/** Links ohne „https://“ erkennt die App nur für die drei Plattformen („instagram.com/reel/…“, „youtu.be/…“). */
const BARE = /^(?:[a-z0-9-]+\.)*(?:instagram\.com|tiktok\.com|youtube\.com|youtu\.be)\//i;

/**
 * Link in einem Text, z. B. „Schau dir dieses Reel an https://www.instagram.com/reel/…/?igsh=…“: der erste zu
 * Instagram, TikTok oder YouTube, sonst der erste überhaupt. null = kein Link.
 */
export function findLink(text: string): string | null {
  const links: string[] = [];
  for (const word of text.split(/\s+/)) {
    // Auch „Rezept:https://…“ ohne Leerzeichen davor.
    const start = word.search(/https?:\/\//i);
    let candidate = (start >= 0 ? word.slice(start) : word).replace(LEADING, "").replace(TRAILING, "");
    if (start < 0) {
      if (!BARE.test(candidate)) continue;
      candidate = `https://${candidate}`;
    }
    if (/^https?:\/\/[^/?#\s]+\.[^/?#\s]+/i.test(candidate)) links.push(candidate);
  }
  return links.find((link) => socialPlatform(link) !== null) ?? links[0] ?? null;
}

/** Plattform eines Links nach seinem Host; null = keine der drei (oder gar kein gültiger Link). */
export function socialPlatform(link: string): SocialPlatform | null {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase();
  return SOCIAL_PLATFORMS.find((p) => hostMatches(host, HOSTS[p])) ?? null;
}

/**
 * Link ohne Tracking: Instagram und TikTok hängen beim Teilen Kennungen an („igsh“, „_t“, „sender_device“ …), YouTube
 * „si“ und „feature“. Der Beitrag steckt im Pfad, bei YouTube-Videos außerdem in „v“ – nur das bleibt. Immer https
 * (der Server lädt nur über https), ohne Anker. Andere Links bleiben, wie sie sind.
 */
export function cleanSocialLink(link: string): string {
  const platform = socialPlatform(link);
  if (!platform) return link;
  const url = new URL(link);
  url.protocol = "https:";
  url.hostname = url.hostname.toLowerCase();
  const video = platform === "youtube" ? url.searchParams.get("v") : null;
  url.search = "";
  url.hash = "";
  if (video) url.searchParams.set("v", video);
  return url.toString();
}

export type LinkCheck =
  /** Nichts eingegeben. */
  | { state: "empty" }
  /** Text ohne erkennbaren Link. */
  | { state: "no_link" }
  /** Ein Link, aber nicht zu Instagram, TikTok oder YouTube. */
  | { state: "unsupported"; url: string }
  /** Eine der Plattformen, die dieser Server (noch) nicht liest – z. B. YouTube bei einem älteren Server. */
  | { state: "server_lacks"; url: string; platform: SocialPlatform }
  | { state: "ok"; url: string; platform: SocialPlatform };

/** Was im Feld „Link zum Beitrag“ steht – mit dem bereinigten Link, den die App an den Server schickt. */
export function checkLink(text: string, serverPlatforms: readonly SocialPlatform[] = DEFAULT_IMPORT_PLATFORMS): LinkCheck {
  if (!text.trim()) return { state: "empty" };
  const found = findLink(text);
  if (!found) return { state: "no_link" };
  const platform = socialPlatform(found);
  if (!platform) return { state: "unsupported", url: found };
  const url = cleanSocialLink(found);
  return serverPlatforms.includes(platform) ? { state: "ok", url, platform } : { state: "server_lacks", url, platform };
}

/**
 * Link aus dem, was ein anderes Programm über „Teilen“ schickt (Web Share Target der installierten Web-App bzw. später
 * ein Teilen-Ziel der App): `url`, `text` und `title` als Parameter der Adresse. Instagram und TikTok stecken den Link
 * unter Android meist in `text`, manchmal mit einem Satz davor.
 */
export function sharedLink(params: Record<string, string | string[] | undefined>): string | null {
  const values = ["url", "text", "title"].flatMap((key) => {
    const value = params[key];
    return Array.isArray(value) ? value : value ? [value] : [];
  });
  const found = findLink(values.join("\n"));
  return found ? cleanSocialLink(found) : null;
}

/**
 * Plattformen, deren Links der Server liest, aus seiner Antwort auf GET /api/health (`import.platforms`). Ohne Angabe
 * – ältere Server, keine Antwort – Instagram und TikTok; Unbekanntes fällt weg.
 */
export function importPlatforms(health: { import?: { platforms?: unknown } } | null | undefined): SocialPlatform[] {
  const listed = health?.import?.platforms;
  if (!Array.isArray(listed)) return [...DEFAULT_IMPORT_PLATFORMS];
  return SOCIAL_PLATFORMS.filter((p) => listed.includes(p));
}

export type ImportProblem =
  | { key: "import.captionMissing"; params: { platform: string } }
  | { key: "import.captionMissingTitled"; params: { platform: string; title: string } }
  | { key: "import.noRecipeInPost"; params: Record<string, never> };

/** Längere Titel kürzt die Meldung (YouTube erlaubt 100 Zeichen, Seitentitel bei Instagram sind oft die ganze Caption). */
const MAX_TITLE = 80;

/**
 * Was der Import nach einer Ablehnung des Servers sagt, wo der allgemeine Fehlertext zu wenig hilft (9.4 Teil 2):
 * - `social_caption_missing`: Den Beitrag gibt es, aber ohne lesbare Beschreibung – mit Titel, falls der Server einen
 *   nennt; die App bittet um die Caption oder das Video, statt ein Rezept aus dem Titel raten zu lassen.
 * - `analysis_not_a_recipe`, wenn nur der Link ging: Vielleicht steht das Rezept nur im Video.
 * null = der allgemeine Text (`errors.<code>`).
 */
export function importProblem(code: string, details: Record<string, unknown>, sent: { caption: boolean; frames: boolean }): ImportProblem | null {
  if (code === "social_caption_missing") {
    const platform = SOCIAL_PLATFORMS.find((p) => p === details.platform);
    if (!platform) return null;
    const raw = typeof details.title === "string" ? details.title.replace(/\s+/g, " ").trim() : "";
    const title = raw.length > MAX_TITLE ? `${raw.slice(0, MAX_TITLE - 1).trimEnd()}…` : raw;
    return title
      ? { key: "import.captionMissingTitled", params: { platform: PLATFORM_NAMES[platform], title } }
      : { key: "import.captionMissing", params: { platform: PLATFORM_NAMES[platform] } };
  }
  if (code === "analysis_not_a_recipe" && !sent.caption && !sent.frames) return { key: "import.noRecipeInPost", params: {} };
  return null;
}
