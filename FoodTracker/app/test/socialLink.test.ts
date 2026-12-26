import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkLink, cleanSocialLink, findLink, importPlatforms, importProblem, sharedLink, socialPlatform } from "../src/lib/socialLink";

describe("Links zu Koch-Videos (Rezept-Import)", () => {
  it("findet den Link in geteiltem Text, auch ohne Leerzeichen davor oder mit Satzzeichen danach", () => {
    assert.equal(findLink("https://www.instagram.com/reel/C8xYz12/"), "https://www.instagram.com/reel/C8xYz12/");
    assert.equal(
      findLink("Schau dir dieses Reel an: https://www.instagram.com/reel/C8xYz12/?igsh=MWQ1ZGUxMzBkMA== 😍"),
      "https://www.instagram.com/reel/C8xYz12/?igsh=MWQ1ZGUxMzBkMA==",
    );
    assert.equal(findLink("Check out @koch's video! #TikTok https://vm.tiktok.com/ZMabc123/"), "https://vm.tiktok.com/ZMabc123/");
    assert.equal(findLink("Rezept:https://youtu.be/dQw4w9WgXcQ."), "https://youtu.be/dQw4w9WgXcQ");
    assert.equal(findLink("(https://www.youtube.com/shorts/abcDEF12345)"), "https://www.youtube.com/shorts/abcDEF12345");
    assert.equal(findLink("„https://www.tiktok.com/@koch/video/7234567890“"), "https://www.tiktok.com/@koch/video/7234567890");
  });

  it("erkennt Links ohne https:// nur für Instagram, TikTok und YouTube", () => {
    assert.equal(findLink("instagram.com/reel/C8xYz12"), "https://instagram.com/reel/C8xYz12");
    assert.equal(findLink("Video: www.youtube.com/shorts/abc"), "https://www.youtube.com/shorts/abc");
    assert.equal(findLink("vm.tiktok.com/ZMabc/"), "https://vm.tiktok.com/ZMabc/");
    assert.equal(findLink("chefkoch.de/rezepte/123"), null);
    assert.equal(findLink("Nudeln mit Pesto, 200 g"), null);
    assert.equal(findLink(""), null);
    assert.equal(findLink("https://localhost/x"), null, "ohne Punkt im Namen kein Link");
  });

  it("nimmt den ersten Link zu einer der Plattformen, sonst den ersten überhaupt", () => {
    assert.equal(findLink("Blog https://example.com/rezept und Video https://www.tiktok.com/@a/video/1"), "https://www.tiktok.com/@a/video/1");
    assert.equal(findLink("https://example.com/a https://example.org/b"), "https://example.com/a");
  });

  it("ordnet Links nach dem Host zu – ohne Täuschung durch ähnliche Namen", () => {
    assert.equal(socialPlatform("https://www.instagram.com/p/abc/"), "instagram");
    assert.equal(socialPlatform("https://instagram.com/reel/abc"), "instagram");
    assert.equal(socialPlatform("https://vt.tiktok.com/ZS123/"), "tiktok");
    assert.equal(socialPlatform("https://m.youtube.com/watch?v=abc"), "youtube");
    assert.equal(socialPlatform("https://youtu.be/abc"), "youtube");
    assert.equal(socialPlatform("https://instagram.com.evil.example/reel/abc"), null);
    assert.equal(socialPlatform("https://evilinstagram.com/reel/abc"), null);
    assert.equal(socialPlatform("https://notyoutube.com/watch?v=abc"), null);
    assert.equal(socialPlatform("ftp://instagram.com/reel/abc"), null);
    assert.equal(socialPlatform("kein link"), null);
  });

  it("entfernt Tracking-Angaben und Anker, bei YouTube bleibt nur das Video", () => {
    assert.equal(cleanSocialLink("https://www.instagram.com/reel/C8xYz12/?igsh=MWQ1ZGUxMzBkMA=="), "https://www.instagram.com/reel/C8xYz12/");
    assert.equal(
      cleanSocialLink("https://www.tiktok.com/@koch/video/7234?is_from_webapp=1&sender_device=pc&web_id=123#top"),
      "https://www.tiktok.com/@koch/video/7234",
    );
    assert.equal(cleanSocialLink("https://youtube.com/shorts/abcDEF?si=XyZ&feature=share"), "https://youtube.com/shorts/abcDEF");
    assert.equal(cleanSocialLink("https://www.youtube.com/watch?v=abcDEF&t=42s&si=XyZ"), "https://www.youtube.com/watch?v=abcDEF");
    assert.equal(cleanSocialLink("https://youtu.be/abcDEF?si=XyZ"), "https://youtu.be/abcDEF");
    // Immer https und kleingeschriebener Host (der Server lädt nur über https).
    assert.equal(cleanSocialLink("http://WWW.Instagram.com/reel/AbC/"), "https://www.instagram.com/reel/AbC/");
    // Andere Links bleiben, wie sie sind.
    assert.equal(cleanSocialLink("https://example.com/rezept?id=5#x"), "https://example.com/rezept?id=5#x");
  });

  it("prüft das Feld gegen die Plattformen des Servers", () => {
    assert.deepEqual(checkLink(""), { state: "empty" });
    assert.deepEqual(checkLink("   "), { state: "empty" });
    assert.deepEqual(checkLink("Spaghetti"), { state: "no_link" });
    assert.deepEqual(checkLink("https://www.chefkoch.de/rezepte/1"), { state: "unsupported", url: "https://www.chefkoch.de/rezepte/1" });
    assert.deepEqual(checkLink("Toll! https://www.instagram.com/reel/A1/?igsh=x"), {
      state: "ok",
      url: "https://www.instagram.com/reel/A1/",
      platform: "instagram",
    });
    // Ein älterer Server liest YouTube noch nicht …
    assert.deepEqual(checkLink("https://youtu.be/abc?si=1"), { state: "server_lacks", url: "https://youtu.be/abc", platform: "youtube" });
    // … ein neuerer schon.
    assert.deepEqual(checkLink("https://youtu.be/abc?si=1", ["instagram", "tiktok", "youtube"]), {
      state: "ok",
      url: "https://youtu.be/abc",
      platform: "youtube",
    });
  });

  it("holt den Link aus dem, was über „Teilen“ kommt (url, text oder title)", () => {
    assert.equal(sharedLink({ url: "https://www.instagram.com/reel/A1/?igsh=x" }), "https://www.instagram.com/reel/A1/");
    // Android: Instagram und TikTok schicken den Link im Text.
    assert.equal(sharedLink({ title: "Reel", text: "Schau mal https://vm.tiktok.com/ZMabc/ 😋" }), "https://vm.tiktok.com/ZMabc/");
    assert.equal(sharedLink({ text: ["https://youtu.be/abc?si=1"] }), "https://youtu.be/abc");
    assert.equal(sharedLink({ text: "nur Text" }), null);
    assert.equal(sharedLink({}), null);
  });

  it("liest die Plattformen aus der Antwort des Servers – ältere nennen keine", () => {
    assert.deepEqual(importPlatforms(null), ["instagram", "tiktok"]);
    assert.deepEqual(importPlatforms({}), ["instagram", "tiktok"]);
    assert.deepEqual(importPlatforms({ import: {} }), ["instagram", "tiktok"]);
    assert.deepEqual(importPlatforms({ import: { platforms: ["youtube", "instagram", "tiktok"] } }), ["instagram", "tiktok", "youtube"]);
    assert.deepEqual(importPlatforms({ import: { platforms: ["instagram", "myspace"] } }), ["instagram"]);
  });
});

describe("Hinweise nach einer Ablehnung des Servers (9.4 Teil 2)", () => {
  const onlyLink = { caption: false, frames: false };
  it("bittet ohne lesbare Beschreibung um Caption oder Video – mit dem gefundenen Titel", () => {
    assert.deepEqual(importProblem("social_caption_missing", { platform: "youtube", title: "Linsen-Bolognese" }, onlyLink), {
      key: "import.captionMissingTitled",
      params: { platform: "YouTube", title: "Linsen-Bolognese" },
    });
    assert.deepEqual(importProblem("social_caption_missing", { platform: "tiktok" }, onlyLink), { key: "import.captionMissing", params: { platform: "TikTok" } });
    assert.deepEqual(importProblem("social_caption_missing", { platform: "instagram", title: "  \n " }, onlyLink), {
      key: "import.captionMissing",
      params: { platform: "Instagram" },
    });
    // Lange Titel (bei Instagram oft die ganze Caption) gekürzt, Zeilenumbrüche weg.
    const long = importProblem("social_caption_missing", { platform: "instagram", title: `koch on Instagram:\n${"Pasta ".repeat(30)}` }, onlyLink);
    assert.equal(long?.key, "import.captionMissingTitled");
    const title = (long?.params as { title: string }).title;
    assert.ok(title.length <= 80 && title.endsWith("…") && !title.includes("\n"), title);
    // Unbekannte Plattform: der allgemeine Text.
    assert.equal(importProblem("social_caption_missing", { platform: "myspace", title: "x" }, onlyLink), null);
    assert.equal(importProblem("social_caption_missing", {}, onlyLink), null);
  });

  it("vermutet das Rezept im Video, wenn nur der Link ging und die KI keins fand", () => {
    assert.deepEqual(importProblem("analysis_not_a_recipe", {}, onlyLink), { key: "import.noRecipeInPost", params: {} });
    assert.equal(importProblem("analysis_not_a_recipe", {}, { caption: true, frames: false }), null);
    assert.equal(importProblem("analysis_not_a_recipe", {}, { caption: false, frames: true }), null);
    assert.equal(importProblem("social_fetch_failed", {}, onlyLink), null);
    assert.equal(importProblem("network", {}, onlyLink), null);
  });
});
