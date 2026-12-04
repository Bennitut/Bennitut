/**
 * Öffentliche Angaben zu einem Koch-Video bei Instagram, TikTok oder YouTube: Beschreibung (Caption), Titel,
 * Autor:in bzw. Kanal und Vorschaubild (Vorrang 1, 9.4 Teil 2).
 *
 * Nur, was ohne Anmeldung öffentlich ist: oEmbed-Schnittstellen, die Vorschau-Angaben der Seite (Open Graph), bei
 * YouTube die öffentliche Seite des Videos bzw. – mit YOUTUBE_API_KEY – die offizielle YouTube Data API. Keine Anmeldung
 * bei Instagram oder TikTok, keine Umgehung von Sperren (Anmeldeseite, Cookie-Abfrage oder Bot-Prüfung bleiben, was sie
 * sind: Dann gibt es eben keine Beschreibung) und kein Herunterladen der Videos. Reicht das nicht, bittet die App, die
 * Beschreibung einzufügen oder das Video selbst zu wählen (app.ts: `social_caption_missing`).
 *
 * Nutzer geben beliebige URLs ein, deshalb ruft der Server nur bekannte Hosts über HTTPS ab, auch bei Weiterleitungen
 * (Schutz vor Server-Side Request Forgery). Für YouTube baut er die Adressen aus der Video-ID selbst.
 */

export type Platform = "instagram" | "tiktok" | "youtube";

/** Plattformen, deren Links der Server liest – die App fragt sie in GET /api/health ab (`import.platforms`). */
export const IMPORT_PLATFORMS: readonly Platform[] = ["instagram", "tiktok", "youtube"];

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface FetchedImage {
  data: string;
  mediaType: "image/jpeg" | "image/png" | "image/webp" | "image/gif";
}

export interface SocialPost {
  platform: Platform;
  /** Link zum Beitrag, wie er ins Rezept kommt: https, ohne Tracking-Angaben (YouTube: watch?v=… bzw. shorts/…). */
  url: string;
  /** Titel des Videos (YouTube) bzw. der Seite – zur Einordnung für die KI, zählt nicht als Beschreibung. */
  title: string | null;
  /** Beschreibung bzw. Caption, daraus liest die KI das Rezept; null = keine lesbare (auch: nur Hashtags und Links). */
  caption: string | null;
  author: string | null;
  thumbnail: FetchedImage | null;
}

export interface SocialFetchOptions {
  /** Zum Testen ein nachgebautes fetch. */
  fetchFn?: FetchLike;
  /** Token einer Meta-App für Instagram-oEmbed („APP_ID|CLIENT_TOKEN“, META_OEMBED_TOKEN). */
  metaOembedToken?: string;
  /** Schlüssel für die YouTube Data API (YOUTUBE_API_KEY): die ganze Beschreibung über die offizielle Schnittstelle. */
  youtubeApiKey?: string;
}

export function socialOptionsFromEnv(env: NodeJS.ProcessEnv = process.env): SocialFetchOptions {
  return {
    metaOembedToken: env.META_OEMBED_TOKEN?.trim() || undefined,
    youtubeApiKey: env.YOUTUBE_API_KEY?.trim() || undefined,
  };
}

/** Seiten der Beiträge (Open Graph; bei YouTube die Beschreibung aus der Seite). */
const PAGE_HOSTS = ["instagram.com", "tiktok.com", "youtube.com"];
/** oEmbed und APIs. */
const API_HOSTS = ["www.tiktok.com", "graph.facebook.com", "www.youtube.com", "www.googleapis.com"];
/** Bild-Server der Vorschaubilder. */
const MEDIA_HOSTS = ["tiktokcdn.com", "tiktokcdn-us.com", "tiktokcdn-eu.com", "ibyteimg.com", "cdninstagram.com", "fbcdn.net", "ytimg.com"];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
/** Seiten von YouTube sind gut 1 MB groß; was danach kommt, liest der Server nicht mehr. */
const MAX_PAGE_BYTES = 4 * 1024 * 1024;
const MAX_JSON_BYTES = 1024 * 1024;
/** Mehr nimmt auch YouTube nicht (5000 Zeichen); Captions bei Instagram höchstens 2200, bei TikTok 4000. */
const MAX_CAPTION_CHARS = 5000;
const TIMEOUT_MS = 10_000;
/** Ehrlich, wer fragt – ohne Cookies und ohne Anmeldung. */
const USER_AGENT = "Mozilla/5.0 (compatible; FoodTracker/1.0)";

const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);
const clip = (value: string | null): string | null => (value && value.length > MAX_CAPTION_CHARS ? value.slice(0, MAX_CAPTION_CHARS) : value);

export type SocialErrorCode = "unsupported_url" | "fetch_failed" | "caption_missing";

export class SocialFetchError extends Error {
  constructor(
    readonly code: SocialErrorCode,
    /** Für die App, z. B. bei `caption_missing` Plattform und Titel des gefundenen Beitrags. */
    readonly details: Record<string, string> = {},
  ) {
    super(code);
  }
}

export function hostMatches(host: string, allowed: readonly string[]): boolean {
  return allowed.some((a) => host === a || host.endsWith(`.${a}`));
}

function parseHttps(rawUrl: string): URL | null {
  try {
    const url = new URL(rawUrl);
    return url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * Video-ID eines YouTube-Links: watch?v=…, shorts/…, youtu.be/…, embed/…, live/… (auch m. und music.). `short`: ein
 * Short – der Link im Rezept bleibt dann einer zu shorts/. null = kein Link zu einem einzelnen Video (Kanal, Playlist …).
 */
export function youtubeVideo(rawUrl: string): { id: string; short: boolean } | null {
  const url = parseHttps(rawUrl);
  if (!url) return null;
  const host = url.hostname.toLowerCase();
  const segments = url.pathname.split("/").filter(Boolean);
  let id: string | undefined;
  let short = false;
  if (hostMatches(host, ["youtu.be"])) {
    id = segments[0];
  } else if (hostMatches(host, ["youtube.com"])) {
    if (segments[0] === "watch") id = url.searchParams.get("v") ?? undefined;
    else if (["shorts", "embed", "live", "v"].includes(segments[0] ?? "")) {
      id = segments[1];
      short = segments[0] === "shorts";
    }
  }
  return id && YOUTUBE_ID.test(id) ? { id, short } : null;
}

export function detectPlatform(rawUrl: string): Platform | null {
  const url = parseHttps(rawUrl);
  if (!url) return null;
  const host = url.hostname.toLowerCase();
  if (hostMatches(host, ["instagram.com"])) return "instagram";
  if (hostMatches(host, ["tiktok.com"])) return "tiktok";
  if (hostMatches(host, ["youtube.com", "youtu.be"])) return youtubeVideo(rawUrl) ? "youtube" : null;
  return null;
}

/** Link fürs Rezept: https, kleingeschriebener Host, ohne Suche und Anker (Tracking wie „igsh“, „si“ fällt weg). */
export function postUrl(rawUrl: string): string {
  const video = youtubeVideo(rawUrl);
  if (video) return video.short ? `https://www.youtube.com/shorts/${video.id}` : `https://www.youtube.com/watch?v=${video.id}`;
  const url = new URL(rawUrl);
  url.hostname = url.hostname.toLowerCase();
  url.search = "";
  url.hash = "";
  return url.toString();
}

/** Kürzel eines Instagram-Beitrags (/reel/…, /p/…, /tv/…, auch mit Nutzername davor). */
export function instagramShortcode(rawUrl: string): string | null {
  const url = parseHttps(rawUrl);
  return url?.pathname.match(/\/(?:reels?|p|tv)\/([A-Za-z0-9_-]+)/)?.[1] ?? null;
}

/** Text, aus dem sich etwas lesen lässt – nicht nur Hashtags, Erwähnungen, Links und Emojis. */
export function hasReadableText(text: string | null | undefined): boolean {
  if (!text) return false;
  const rest = text.replace(/https?:\/\/\S+/gi, " ").replace(/[#@][\p{L}\p{N}_.]+/gu, " ");
  return /\p{L}{2,}/u.test(rest);
}

class SocialFetcher {
  constructor(private readonly fetchFn: FetchLike) {}

  /** fetch, das jede Weiterleitung erneut gegen die Host-Liste prüft; `url` ist die Adresse am Ende. */
  async fetch(rawUrl: string, allowedHosts: readonly string[], init: RequestInit = {}, redirects = 3): Promise<{ res: Response; url: URL }> {
    const url = parseHttps(rawUrl);
    if (!url || !hostMatches(url.hostname.toLowerCase(), allowedHosts)) throw new SocialFetchError("unsupported_url");
    const res = await this.fetchFn(url.toString(), { ...init, redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      await discard(res);
      if (!location || redirects === 0) throw new SocialFetchError("fetch_failed");
      return this.fetch(new URL(location, url).toString(), allowedHosts, init, redirects - 1);
    }
    return { res, url };
  }

  async json(rawUrl: string): Promise<Record<string, unknown> | null> {
    try {
      const { res } = await this.fetch(rawUrl, API_HOSTS, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" } });
      const bytes = res.ok ? await readLimited(res, MAX_JSON_BYTES) : await discard(res);
      if (!bytes) return null;
      const value: unknown = JSON.parse(new TextDecoder().decode(bytes));
      return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }

  /** HTML einer Seite (höchstens MAX_PAGE_BYTES, der Rest wird nicht gelesen) und die Adresse nach Weiterleitungen. */
  async page(rawUrl: string): Promise<{ html: string; url: URL } | null> {
    try {
      const { res, url } = await this.fetch(rawUrl, PAGE_HOSTS, { headers: { "User-Agent": USER_AGENT, Accept: "text/html" } });
      const bytes = res.ok ? await readLimited(res, MAX_PAGE_BYTES, true) : await discard(res);
      return bytes ? { html: new TextDecoder().decode(bytes), url } : null;
    } catch {
      return null;
    }
  }

  async image(rawUrl: string | null | undefined): Promise<FetchedImage | null> {
    if (!rawUrl) return null;
    try {
      const { res } = await this.fetch(rawUrl, MEDIA_HOSTS, { headers: { "User-Agent": USER_AGENT } });
      const type = (res.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
      const mediaType = (["image/jpeg", "image/png", "image/webp", "image/gif"] as const).find((t) => t === type);
      if (!res.ok || !mediaType) return discard(res);
      const bytes = await readLimited(res, MAX_IMAGE_BYTES);
      return bytes && bytes.byteLength > 0 ? { data: Buffer.from(bytes).toString("base64"), mediaType } : null;
    } catch {
      return null;
    }
  }
}

/** Antwort, deren Inhalt nicht gebraucht wird: nicht herunterladen, Verbindung freigeben. */
async function discard(res: Response): Promise<null> {
  await res.body?.cancel().catch(() => undefined);
  return null;
}

/**
 * Liest höchstens `maxBytes`. Darüber: null – oder mit `truncate` der Anfang (bei HTML reicht der meist; der Server lädt
 * nicht weiter herunter als nötig).
 */
async function readLimited(res: Response, maxBytes: number, truncate = false): Promise<Uint8Array | null> {
  const length = Number(res.headers.get("content-length") ?? 0);
  if (length > maxBytes && !truncate) return discard(res);
  if (!res.body) return new Uint8Array(0);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (size + value.byteLength > maxBytes) {
      await reader.cancel().catch(() => undefined);
      if (!truncate) return null;
      chunks.push(value.subarray(0, maxBytes - size));
      size = maxBytes;
      break;
    }
    chunks.push(value);
    size += value.byteLength;
  }
  const result = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

/** Ein <meta>-Tag komplett – auch mit „>“ in Anführungszeichen. */
const META_TAG = /<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
const ATTRIBUTE = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;

/**
 * Inhalt eines <meta>-Tags mit `property=` oder `name=` (og:description, og:title, description …), HTML-Entities
 * aufgelöst; null = gibt es nicht oder leer.
 */
export function metaContent(html: string, key: string): string | null {
  const wanted = key.toLowerCase();
  for (const [tag] of html.matchAll(META_TAG)) {
    const attrs: Record<string, string> = {};
    for (const m of tag.matchAll(ATTRIBUTE)) attrs[m[1]!.toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? "";
    if ((attrs.property?.toLowerCase() === wanted || attrs.name?.toLowerCase() === wanted) && attrs.content !== undefined) {
      return decodeEntities(attrs.content).trim() || null;
    }
  }
  return null;
}

const NAMED_ENTITIES: Record<string, string> = { quot: '"', apos: "'", lt: "<", gt: ">", amp: "&", nbsp: " " };

function decodeEntities(text: string): string {
  return text.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (entity, name: string) => {
    if (name.startsWith("#")) {
      const code = name[1] === "x" || name[1] === "X" ? parseInt(name.slice(2), 16) : Number(name.slice(1));
      return Number.isInteger(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
    }
    return NAMED_ENTITIES[name.toLowerCase()] ?? entity;
  });
}

/**
 * Das JSON-Objekt, das bei `start` mit „{“ beginnt, als Text – Klammern in Zeichenketten zählen nicht. null, wenn es
 * nicht innerhalb von `maxChars` endet.
 */
export function jsonObjectAt(text: string, start: number, maxChars = 500_000): string | null {
  if (text[start] !== "{") return null;
  let depth = 0;
  let inString = false;
  const end = Math.min(text.length, start + maxChars);
  for (let i = start; i < end; i++) {
    const ch = text[i];
    if (inString) {
      if (ch === "\\") i++;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return text.slice(start, i + 1);
  }
  return null;
}

/**
 * Titel, Kanal und Beschreibung aus der öffentlichen Seite eines YouTube-Videos („videoDetails“ in
 * ytInitialPlayerResponse) – nur, wenn sie zu genau diesem Video gehören. null = nicht in der Seite (z. B. die
 * Cookie-Abfrage in der EU oder das Gerüst, das YouTube Servern teils schickt).
 */
export function youtubePageDetails(html: string, videoId: string): { title: string | null; author: string | null; description: string | null } | null {
  const marker = '"videoDetails":';
  for (let at = html.indexOf(marker); at >= 0; at = html.indexOf(marker, at + marker.length)) {
    const json = jsonObjectAt(html, at + marker.length);
    if (!json) continue;
    let details: Record<string, unknown>;
    try {
      details = JSON.parse(json) as Record<string, unknown>;
    } catch {
      continue;
    }
    if (details.videoId !== videoId) continue;
    return { title: text(details.title), author: text(details.author), description: text(details.shortDescription) };
  }
  return null;
}

interface Found {
  title: string | null;
  caption: string | null;
  author: string | null;
  thumbnailUrl: string | null;
}

async function fetchYoutube(web: SocialFetcher, id: string, apiKey: string | undefined): Promise<Found> {
  const watchUrl = `https://www.youtube.com/watch?v=${id}`;
  const fromApi = async () => {
    if (!apiKey) return null;
    const data = await web.json(`https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${id}&key=${encodeURIComponent(apiKey)}`);
    const items = Array.isArray(data?.items) ? (data.items as Record<string, any>[]) : [];
    const snippet = items.find((item) => item?.id === id)?.snippet as Record<string, any> | undefined;
    if (!snippet) return null;
    const thumbnails = (snippet.thumbnails ?? {}) as Record<string, { url?: unknown } | undefined>;
    return {
      title: text(snippet.title),
      author: text(snippet.channelTitle),
      description: text(snippet.description),
      thumbnailUrl: text(thumbnails.high?.url) ?? text(thumbnails.medium?.url) ?? text(thumbnails.default?.url),
    };
  };
  // oEmbed (Titel, Kanal, Vorschaubild; ohne Schlüssel) und die Beschreibung gleichzeitig.
  const [oembed, api] = await Promise.all([web.json(`https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`), fromApi()]);
  // Ohne Schlüssel – oder wenn die API nicht antwortet (z. B. Kontingent aufgebraucht) – die öffentliche Seite.
  const page = api?.description ? null : await web.page(watchUrl);
  const details = page ? youtubePageDetails(page.html, id) : null;
  return {
    title: api?.title ?? text(oembed?.title) ?? details?.title ?? null,
    caption: api?.description ?? details?.description ?? null,
    author: api?.author ?? text(oembed?.author_name) ?? details?.author ?? null,
    thumbnailUrl: text(oembed?.thumbnail_url) ?? api?.thumbnailUrl ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
  };
}

/** Anmeldeseite statt Beitrag: Weiterleitung dorthin oder eine Seite, deren og:url nicht zu diesem Beitrag gehört. */
function instagramLoginWall(page: { html: string; url: URL }, shortcode: string | null): boolean {
  if (/^\/(accounts\/login|challenge|login)\b/.test(page.url.pathname)) return true;
  const ogUrl = metaContent(page.html, "og:url");
  return !!(ogUrl && shortcode && !ogUrl.includes(shortcode));
}

async function fetchOpenGraph(web: SocialFetcher, platform: Platform, rawUrl: string): Promise<Found> {
  const page = await web.page(rawUrl);
  const none = { title: null, caption: null, author: null, thumbnailUrl: null };
  if (!page) return none;
  if (platform === "instagram" && instagramLoginWall(page, instagramShortcode(rawUrl))) return none;
  return {
    title: metaContent(page.html, "og:title"),
    caption: metaContent(page.html, "og:description"),
    author: null,
    thumbnailUrl: metaContent(page.html, "og:image"),
  };
}

export async function fetchSocialPost(rawUrl: string, options: SocialFetchOptions = {}): Promise<SocialPost> {
  const platform = detectPlatform(rawUrl);
  if (!platform) throw new SocialFetchError("unsupported_url");
  const web = new SocialFetcher(options.fetchFn ?? fetch);
  const url = postUrl(rawUrl);

  let found: Found = { title: null, caption: null, author: null, thumbnailUrl: null };
  if (platform === "youtube") {
    found = await fetchYoutube(web, youtubeVideo(rawUrl)!.id, options.youtubeApiKey);
  } else {
    let oembed: Record<string, unknown> | null = null;
    if (platform === "tiktok") {
      // Öffentliche oEmbed-Schnittstelle, kein Schlüssel nötig; „title“ ist die Caption.
      oembed = await web.json(`https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`);
    } else if (options.metaOembedToken) {
      // Instagram-oEmbed braucht ein Meta-App-Token (APP_ID|CLIENT_TOKEN).
      oembed = await web.json(
        `https://graph.facebook.com/v21.0/instagram_oembed?url=${encodeURIComponent(url)}&access_token=${encodeURIComponent(options.metaOembedToken)}`,
      );
    }
    found = { title: null, caption: text(oembed?.title), author: text(oembed?.author_name), thumbnailUrl: text(oembed?.thumbnail_url) };
    if (!hasReadableText(found.caption) || !found.thumbnailUrl) {
      const og = await fetchOpenGraph(web, platform, url);
      found = {
        title: og.title,
        caption: hasReadableText(found.caption) ? found.caption : og.caption,
        author: found.author,
        thumbnailUrl: found.thumbnailUrl ?? og.thumbnailUrl,
      };
    }
  }

  const caption = hasReadableText(found.caption) ? clip(found.caption) : null;
  return { platform, url, title: found.title, caption, author: found.author, thumbnail: await web.image(found.thumbnailUrl) };
}
