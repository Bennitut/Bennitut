import { describe, expect, it } from "vitest";
import {
  detectPlatform,
  fetchSocialPost,
  hasReadableText,
  hostMatches,
  instagramShortcode,
  jsonObjectAt,
  metaContent,
  postUrl,
  socialOptionsFromEnv,
  youtubePageDetails,
  youtubeVideo,
  type FetchLike,
} from "../src/social/fetchPost.js";

// Rezept-Import aus Links (9.4 Teil 2): nur öffentliche Angaben, nur erlaubte Hosts – ohne echtes Internet, `fetch`
// ist nachgebaut.

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
const ID = "abcDEF12345";
const WATCH = `https://www.youtube.com/watch?v=${ID}`;
const YT_OEMBED = `https://www.youtube.com/oembed?url=${encodeURIComponent(WATCH)}&format=json`;
const YT_API = `https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${ID}&key=test-key`;

interface Seen {
  url: string;
  headers: Record<string, string>;
}

/** Nachgebautes Internet: je Adresse eine Antwort, alles andere 404 – und eine Liste aller Anfragen. */
function fakeWeb(routes: Record<string, () => Response>) {
  const seen: Seen[] = [];
  const fetchFn: FetchLike = async (url, init) => {
    seen.push({ url, headers: Object.fromEntries(new Headers(init?.headers).entries()) });
    return routes[url]?.() ?? new Response("not found", { status: 404 });
  };
  return { fetchFn, seen, urls: () => seen.map((s) => s.url) };
}
const jpeg = () => new Response(JPEG, { headers: { "Content-Type": "image/jpeg" } });
const html = (body: string) => new Response(body, { headers: { "Content-Type": "text/html; charset=utf-8" } });
const redirect = (location: string) => new Response(null, { status: 302, headers: { Location: location } });

const ytOembed = () =>
  Response.json({ title: "Linsen-Bolognese", author_name: "Kochkanal", thumbnail_url: `https://i.ytimg.com/vi/${ID}/hqdefault.jpg` });
const DESCRIPTION = 'Zutaten:\n200 g rote Linsen\n1 Dose Tomaten {Bio}\nTipp: "al dente" & heiß';
/** Wie die öffentliche Seite: ytInitialPlayerResponse mit „videoDetails“, davor ein anderes Video (Empfehlung). */
const ytPage = (details: object | null = { videoId: ID, title: "Linsen-Bolognese", author: "Kochkanal", shortDescription: DESCRIPTION }) =>
  html(
    `<!DOCTYPE html><html><head><title>Linsen-Bolognese - YouTube</title>` +
      `<meta name="description" content="Enjoy the videos and music you love …"><meta property="og:title" content="Linsen-Bolognese"></head>` +
      `<body><script>var ytInitialData = {"videoDetails":{"videoId":"zzzzzzzzzzz","shortDescription":"anderes Video"}};</script>` +
      (details
        ? `<script>var ytInitialPlayerResponse = {"responseContext":{},"playabilityStatus":{"status":"OK"},"videoDetails":${JSON.stringify(details).replaceAll("&", "\\u0026")},"microformat":{}};</script>`
        : "") +
      `</body></html>`,
  );

describe("Links erkennen", () => {
  it("erkennt Instagram, TikTok und Videos bei YouTube", () => {
    expect(detectPlatform("https://www.instagram.com/reel/abc123/")).toBe("instagram");
    expect(detectPlatform("https://www.tiktok.com/@koch/video/123")).toBe("tiktok");
    expect(detectPlatform("https://vm.tiktok.com/ZMabc/")).toBe("tiktok");
    for (const link of [
      `https://www.youtube.com/watch?v=${ID}&si=abc`,
      `https://youtu.be/${ID}?si=abc`,
      `https://youtube.com/shorts/${ID}?feature=share`,
      `https://m.youtube.com/watch?v=${ID}`,
      `https://www.youtube.com/embed/${ID}`,
      `https://www.youtube.com/live/${ID}`,
      `https://music.youtube.com/watch?v=${ID}`,
    ]) {
      expect(detectPlatform(link), link).toBe("youtube");
      expect(youtubeVideo(link)?.id, link).toBe(ID);
    }
    expect(youtubeVideo(`https://youtube.com/shorts/${ID}`)).toEqual({ id: ID, short: true });
    expect(youtubeVideo(`https://youtu.be/${ID}`)).toEqual({ id: ID, short: false });
  });

  it("lehnt andere Hosts, HTTP, Täuschungsversuche und YouTube-Links ohne einzelnes Video ab", () => {
    for (const link of [
      "http://www.instagram.com/reel/abc",
      "https://instagram.com.evil.example/reel",
      "https://evilinstagram.com/reel",
      "kein link",
      `http://youtu.be/${ID}`,
      `https://youtube.com.evil.example/watch?v=${ID}`,
      `https://notyoutube.com/watch?v=${ID}`,
      `https://youtu.be.evil.example/${ID}`,
      "https://www.youtube.com/@kochkanal",
      "https://www.youtube.com/playlist?list=PL1234567890",
      "https://www.youtube.com/watch?v=kurz",
      `https://www.youtube.com/watch?v=${ID}x`,
      "https://youtu.be/",
    ]) {
      expect(detectPlatform(link), link).toBeNull();
    }
    expect(hostMatches("169.254.169.254", ["tiktokcdn.com"])).toBe(false);
  });

  it("nimmt fürs Rezept den Link ohne Tracking – bei YouTube watch?v=… bzw. shorts/…", () => {
    expect(postUrl(`https://youtu.be/${ID}?si=xyz`)).toBe(WATCH);
    expect(postUrl(`https://m.youtube.com/watch?v=${ID}&t=42s&si=xyz`)).toBe(WATCH);
    expect(postUrl(`https://youtube.com/shorts/${ID}?feature=share`)).toBe(`https://www.youtube.com/shorts/${ID}`);
    expect(postUrl("https://WWW.Instagram.com/reel/C8xYz12/?igsh=MWQ1#x")).toBe("https://www.instagram.com/reel/C8xYz12/");
    expect(postUrl("https://www.tiktok.com/@koch/video/7234567890?is_from_webapp=1&sender_device=pc")).toBe("https://www.tiktok.com/@koch/video/7234567890");
  });

  it("findet das Kürzel eines Instagram-Beitrags", () => {
    expect(instagramShortcode("https://www.instagram.com/reel/C8xYz12/")).toBe("C8xYz12");
    expect(instagramShortcode("https://www.instagram.com/koch/p/DAbc_9-x/")).toBe("DAbc_9-x");
    expect(instagramShortcode("https://www.instagram.com/koch/")).toBeNull();
  });
});

describe("Seiten lesen", () => {
  it("liest Open Graph mit property= und name=, in beliebiger Reihenfolge und mit HTML-Entities", () => {
    const page =
      `<meta property="og:description" content="Pasta &amp; Pesto: 200 g Nudeln&#33; Benni's &#x1F35D;" />` +
      `<meta content='Rock &quot;n&quot; Roll' property='og:title'>` +
      `<meta name="description" content="a > b &nbsp;c">` +
      `<meta property="og:image" content="https://scontent.cdninstagram.com/x.jpg">` +
      `<meta property="og:url" content="">`;
    expect(metaContent(page, "og:description")).toBe("Pasta & Pesto: 200 g Nudeln! Benni's 🍝");
    expect(metaContent(page, "og:title")).toBe('Rock "n" Roll');
    expect(metaContent(page, "description")).toBe("a > b  c");
    expect(metaContent(page, "og:image")).toBe("https://scontent.cdninstagram.com/x.jpg");
    expect(metaContent(page, "og:url")).toBeNull();
    expect(metaContent(page, "og:video")).toBeNull();
  });

  it("erkennt Text ohne lesbaren Inhalt (nur Hashtags, Erwähnungen, Links, Emojis)", () => {
    expect(hasReadableText("#pasta #fyp #rezept 🍝🔥")).toBe(false);
    expect(hasReadableText("@koch https://linktr.ee/koch")).toBe(false);
    expect(hasReadableText("   ")).toBe(false);
    expect(hasReadableText(null)).toBe(false);
    expect(hasReadableText("Pasta alla Norma 🍆 #pasta")).toBe(true);
    expect(hasReadableText("Zutaten: 200 g Linsen")).toBe(true);
  });

  it("schneidet ein JSON-Objekt aus – Klammern und Anführungszeichen in Zeichenketten zählen nicht", () => {
    const text = 'x = {"a":"{\\"}","b":{"c":[1,2]}}; danach';
    expect(jsonObjectAt(text, text.indexOf("{"))).toBe('{"a":"{\\"}","b":{"c":[1,2]}}');
    expect(jsonObjectAt('{"a":"nie zu', 0)).toBeNull();
    expect(jsonObjectAt("kein Objekt", 0)).toBeNull();
  });

  it("liest Titel, Kanal und Beschreibung aus der Seite eines YouTube-Videos – nur für dieses Video", async () => {
    const page = await ytPage().text();
    expect(youtubePageDetails(page, ID)).toEqual({ title: "Linsen-Bolognese", author: "Kochkanal", description: DESCRIPTION });
    expect(youtubePageDetails(page, "yyyyyyyyyyy")).toBeNull();
    expect(youtubePageDetails(await ytPage(null).text(), ID)).toBeNull();
    const empty = await ytPage({ videoId: ID, title: "Ohne Text", shortDescription: "" }).text();
    expect(youtubePageDetails(empty, ID)).toEqual({ title: "Ohne Text", author: null, description: null });
  });
});

describe("Beitrag laden", () => {
  it("YouTube ohne Schlüssel: oEmbed und die öffentliche Seite, ohne Cookies", async () => {
    const web = fakeWeb({ [YT_OEMBED]: ytOembed, [WATCH]: () => ytPage(), [`https://i.ytimg.com/vi/${ID}/hqdefault.jpg`]: jpeg });
    const post = await fetchSocialPost(`https://youtu.be/${ID}?si=tracking`, { fetchFn: web.fetchFn });
    expect(post).toEqual({
      platform: "youtube",
      url: WATCH,
      title: "Linsen-Bolognese",
      caption: DESCRIPTION,
      author: "Kochkanal",
      thumbnail: { data: Buffer.from(JPEG).toString("base64"), mediaType: "image/jpeg" },
    });
    expect(web.urls().sort()).toEqual([`https://i.ytimg.com/vi/${ID}/hqdefault.jpg`, WATCH, YT_OEMBED].sort());
    expect(web.seen.every((s) => !("cookie" in s.headers))).toBe(true);
  });

  it("YouTube mit Schlüssel: die Beschreibung über die YouTube Data API, ohne die Seite zu laden", async () => {
    const api = () =>
      Response.json({
        items: [
          {
            id: ID,
            snippet: {
              title: "Linsen-Bolognese (API)",
              channelTitle: "Kochkanal",
              description: "Zutaten: 200 g Linsen",
              thumbnails: { high: { url: `https://i.ytimg.com/vi/${ID}/hqdefault.jpg` } },
            },
          },
        ],
      });
    const web = fakeWeb({ [YT_OEMBED]: ytOembed, [YT_API]: api, [WATCH]: () => ytPage(), [`https://i.ytimg.com/vi/${ID}/hqdefault.jpg`]: jpeg });
    const post = await fetchSocialPost(`https://youtube.com/shorts/${ID}`, { fetchFn: web.fetchFn, youtubeApiKey: "test-key" });
    expect(post).toMatchObject({ url: `https://www.youtube.com/shorts/${ID}`, title: "Linsen-Bolognese (API)", caption: "Zutaten: 200 g Linsen", author: "Kochkanal" });
    expect(web.urls()).not.toContain(WATCH);
    // Der Schlüssel geht nur an die API.
    expect(web.urls().filter((u) => u.includes("test-key"))).toEqual([YT_API]);
  });

  it("YouTube: antwortet die API nicht (z. B. Kontingent aufgebraucht), die öffentliche Seite", async () => {
    const web = fakeWeb({ [YT_OEMBED]: ytOembed, [YT_API]: () => Response.json({ error: { code: 403 } }, { status: 403 }), [WATCH]: () => ytPage() });
    const post = await fetchSocialPost(WATCH, { fetchFn: web.fetchFn, youtubeApiKey: "test-key" });
    expect(post.caption).toBe(DESCRIPTION);
    expect(post.thumbnail).toBeNull(); // Vorschaubild gibt es hier nicht
  });

  it("YouTube: Cookie-Abfrage oder Gerüst statt Seite – keine Beschreibung, aber Titel und Kanal aus oEmbed", async () => {
    const consent = `https://consent.youtube.com/m?continue=${encodeURIComponent(WATCH)}`;
    const web = fakeWeb({ [YT_OEMBED]: ytOembed, [WATCH]: () => redirect(consent), [consent]: () => html("<form>Bevor Sie zu YouTube weitergehen</form>") });
    const post = await fetchSocialPost(WATCH, { fetchFn: web.fetchFn });
    expect(post).toMatchObject({ title: "Linsen-Bolognese", author: "Kochkanal", caption: null });
    expect(web.seen.every((s) => !("cookie" in s.headers))).toBe(true);

    const stripped = fakeWeb({ [YT_OEMBED]: ytOembed, [WATCH]: () => ytPage(null) });
    expect((await fetchSocialPost(WATCH, { fetchFn: stripped.fetchFn })).caption).toBeNull();
  });

  it("YouTube: liest eine große Seite nur bis 4 MB und findet die Beschreibung trotzdem", async () => {
    const page = (await ytPage().text()).replace("</body>", `<!--${"x".repeat(6 * 1024 * 1024)}--></body>`);
    const web = fakeWeb({ [YT_OEMBED]: ytOembed, [WATCH]: () => html(page) });
    expect((await fetchSocialPost(WATCH, { fetchFn: web.fetchFn })).caption).toBe(DESCRIPTION);
  });

  it("Instagram ohne Token: Open Graph der Seite – aber nicht die Anmeldeseite", async () => {
    const reel = "https://www.instagram.com/reel/C8xYz12/";
    const post = (og: string) =>
      html(
        `<meta property="og:url" content="${og}"><meta property="og:title" content="Koch on Instagram: &quot;Pasta&quot;">` +
          `<meta property="og:description" content="12 likes, 3 comments - koch: &quot;Pasta mit 200 g Spaghetti&quot;">` +
          `<meta property="og:image" content="https://scontent.cdninstagram.com/v/reel.jpg">`,
      );
    const ok = fakeWeb({ [reel]: () => post(reel), "https://scontent.cdninstagram.com/v/reel.jpg": jpeg });
    expect(await fetchSocialPost(`${reel}?igsh=abc`, { fetchFn: ok.fetchFn })).toMatchObject({
      platform: "instagram",
      url: reel,
      title: 'Koch on Instagram: "Pasta"',
      caption: '12 likes, 3 comments - koch: "Pasta mit 200 g Spaghetti"',
      thumbnail: { mediaType: "image/jpeg" },
    });
    // Weiterleitung zur Anmeldung bzw. eine Seite, die zu einem anderen Beitrag (oder gar keinem) gehört: nichts.
    const login = "https://www.instagram.com/accounts/login/?next=%2Freel%2FC8xYz12%2F";
    const wall = fakeWeb({ [reel]: () => redirect(login), [login]: () => post("https://www.instagram.com/") });
    expect(await fetchSocialPost(reel, { fetchFn: wall.fetchFn })).toMatchObject({ title: null, caption: null, thumbnail: null });
    const other = fakeWeb({ [reel]: () => post("https://www.instagram.com/") });
    expect(await fetchSocialPost(reel, { fetchFn: other.fetchFn })).toMatchObject({ caption: null, thumbnail: null });
  });

  it("Instagram mit Token: oEmbed von Meta", async () => {
    const reel = "https://www.instagram.com/reel/C8xYz12/";
    const oembed = `https://graph.facebook.com/v21.0/instagram_oembed?url=${encodeURIComponent(reel)}&access_token=${encodeURIComponent("app|token")}`;
    const web = fakeWeb({
      [oembed]: () => Response.json({ title: "Pasta mit Pesto: 200 g Spaghetti", author_name: "koch", thumbnail_url: "https://scontent.cdninstagram.com/t.jpg" }),
      "https://scontent.cdninstagram.com/t.jpg": jpeg,
    });
    expect(await fetchSocialPost(reel, { fetchFn: web.fetchFn, metaOembedToken: "app|token" })).toMatchObject({
      caption: "Pasta mit Pesto: 200 g Spaghetti",
      author: "koch",
      thumbnail: { mediaType: "image/jpeg" },
    });
    expect(web.urls()).not.toContain(reel);
  });

  it("TikTok: oEmbed; nur Hashtags zählen nicht als Beschreibung", async () => {
    const video = "https://www.tiktok.com/@koch/video/7234567890";
    const oembed = `https://www.tiktok.com/oembed?url=${encodeURIComponent(video)}`;
    const thumb = "https://p16-sign.tiktokcdn.com/obj/thumb.jpeg";
    const caption = (title: string) => () => Response.json({ title, author_name: "Koch", thumbnail_url: thumb });
    const good = fakeWeb({ [oembed]: caption("One-Pot-Pasta: 200 g Nudeln, 1 Zucchini #pasta"), [thumb]: jpeg });
    expect(await fetchSocialPost(`${video}?is_from_webapp=1`, { fetchFn: good.fetchFn })).toMatchObject({
      platform: "tiktok",
      url: video,
      caption: "One-Pot-Pasta: 200 g Nudeln, 1 Zucchini #pasta",
      author: "Koch",
      thumbnail: { mediaType: "image/jpeg" },
    });
    expect(good.urls()).not.toContain(video); // die Seite nur, wenn oEmbed nicht reicht

    const tags = fakeWeb({ [oembed]: caption("#pasta #fyp 🍝"), [thumb]: jpeg, [video]: () => html("<title>TikTok</title>") });
    expect(await fetchSocialPost(video, { fetchFn: tags.fetchFn })).toMatchObject({ caption: null, author: "Koch", thumbnail: { mediaType: "image/jpeg" } });
    expect(tags.urls()).toContain(video);
  });

  it("folgt Weiterleitungen nur zu erlaubten Hosts und lädt nur Bilder", async () => {
    const video = "https://www.tiktok.com/@koch/video/7234567890";
    const oembed = `https://www.tiktok.com/oembed?url=${encodeURIComponent(video)}`;
    const thumb = "https://p16-sign.tiktokcdn.com/obj/thumb.jpeg";
    const web = fakeWeb({
      [oembed]: () => Response.json({ title: "Pasta mit 200 g Nudeln", thumbnail_url: thumb }),
      [thumb]: () => redirect("http://169.254.169.254/latest/meta-data/"),
    });
    expect((await fetchSocialPost(video, { fetchFn: web.fetchFn })).thumbnail).toBeNull();
    expect(web.urls()).not.toContain("http://169.254.169.254/latest/meta-data/");

    const notImage = fakeWeb({
      [oembed]: () => Response.json({ title: "Pasta mit 200 g Nudeln", thumbnail_url: thumb }),
      [thumb]: () => html("<html>kein Bild</html>"),
    });
    expect((await fetchSocialPost(video, { fetchFn: notImage.fetchFn })).thumbnail).toBeNull();
  });

  it("liest Schlüssel aus der Umgebung", () => {
    expect(socialOptionsFromEnv({})).toEqual({ metaOembedToken: undefined, youtubeApiKey: undefined });
    expect(socialOptionsFromEnv({ YOUTUBE_API_KEY: " k ", META_OEMBED_TOKEN: "a|b" })).toEqual({ metaOembedToken: "a|b", youtubeApiKey: "k" });
  });
});
