import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

// Store-Vorbereitung (Backlog-Punkt 10): eas.json und die Store-Texte unter docs/store/. Die Grenzen stammen aus der
// Hilfe von App Store Connect und der Play Console (Stand Dezember 2026, Quellen in docs/store/README.md) – zu lange
// Texte lehnen die Stores beim Speichern ab, Werbewörter und fremde Marken im Namen führen zur Ablehnung.

const APP = join(__dirname, "..");
const STORE_DOCS = join(APP, "..", "docs", "store");

type Unit = "Zeichen" | "Bytes";
interface Field {
  /** Die Grenze, die in der Überschrift steht (für Menschen). */
  declared: { max: number; unit: Unit } | null;
  text: string;
}
/** Abschnitt („App Store“, „Google Play“, „Beide Stores“) → Feld („Name“, „Untertitel“ …) → Text im ```text-Block. */
type StoreTexts = Map<string, Map<string, Field>>;

/**
 * Liest docs/store/<sprache>.md: „## Abschnitt“, darunter „### Feld (max. 30 Zeichen)“ und genau ein ```text-Block mit
 * dem Text, wie er in den Store kommt. Überschriften ohne Block (Erklärungen) zählen nicht.
 */
function readStoreTexts(language: string): StoreTexts {
  const lines = readFileSync(join(STORE_DOCS, `${language}.md`), "utf8").replace(/\r\n/g, "\n").split("\n");
  const result: StoreTexts = new Map();
  let section = "";
  let field: { name: string; declared: Field["declared"] } | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const h2 = /^## (.+)$/.exec(line);
    if (h2) {
      section = h2[1].trim();
      field = null;
      continue;
    }
    const h3 = /^### (.+?)(?: \(max\. (\d+) (Zeichen|Bytes)\))?\s*$/.exec(line);
    if (h3) {
      field = { name: h3[1].trim(), declared: h3[2] ? { max: Number(h3[2]), unit: h3[3] as Unit } : null };
      continue;
    }
    if (line.trim() === "```text" && field) {
      const end = lines.indexOf("```", i + 1);
      assert.ok(end > i, `${language}.md: Block unter „${field.name}“ ist nicht geschlossen`);
      const fields = result.get(section) ?? new Map<string, Field>();
      assert.ok(!fields.has(field.name), `${language}.md: „${section} → ${field.name}“ steht doppelt da`);
      fields.set(field.name, { declared: field.declared, text: lines.slice(i + 1, end).join("\n") });
      result.set(section, fields);
      i = end;
      field = null;
    }
  }
  return result;
}

function textOf(texts: StoreTexts, section: string, name: string): string {
  const text = texts.get(section)?.get(name)?.text;
  assert.ok(text !== undefined && text.trim() !== "", `Es fehlt „${section} → ${name}“`);
  return text;
}

/** Zeichen wie die Stores sie zählen (ein Umlaut ist ein Zeichen); Schlüsselwörter zählt Apple in Bytes (UTF-8). */
const count = (text: string, unit: Unit) => (unit === "Bytes" ? Buffer.byteLength(text, "utf8") : [...text].length);

/** Grenzen laut App Store Connect bzw. Play Console – unabhängig von dem, was in den Überschriften steht. */
const LIMITS: { section: string; field: string; max: number; unit: Unit; min?: number }[] = [
  { section: "App Store", field: "Name", max: 30, unit: "Zeichen", min: 2 },
  { section: "App Store", field: "Untertitel", max: 30, unit: "Zeichen" },
  { section: "App Store", field: "Werbetext", max: 170, unit: "Zeichen" },
  { section: "App Store", field: "Schlüsselwörter", max: 100, unit: "Bytes" },
  { section: "Google Play", field: "App-Name", max: 30, unit: "Zeichen" },
  { section: "Google Play", field: "Kurzbeschreibung", max: 80, unit: "Zeichen" },
  { section: "Beide Stores", field: "Beschreibung", max: 4000, unit: "Zeichen" },
];

/** Name, Untertitel und Kurzbeschreibung: keine Preis- und Rankingwörter (Apple 2.3.7, Play-Richtlinien zu Metadaten). */
const PROMO_WORDS = /(^|[^\p{L}])(kostenlos|gratis|free|beste[nrs]?|best|top|rabatt|discount|sale|angebot)([^\p{L}]|$)|#\s*1|nr\.\s*1|no\.\s*1/iu;
/** Fremde Marken gehören nicht in Name, Untertitel, Kurzbeschreibung oder Schlüsselwörter (Apple 2.3.7). */
const TRADEMARKS = /instagram|tiktok|youtube|facebook|whatsapp|apple|google|iphone|ipad|android/i;
const EMOJI = /\p{Extended_Pictographic}/u;

for (const language of ["de", "en"]) {
  describe(`Store-Texte ${language}`, () => {
    const texts = readStoreTexts(language);

    it("hat alle Pflichtfelder, jedes innerhalb der Grenze des Stores", () => {
      for (const { section, field, max, unit, min = 1 } of LIMITS) {
        const text = textOf(texts, section, field);
        const length = count(text, unit);
        assert.ok(length <= max, `${section} → ${field}: ${length} von höchstens ${max} ${unit}`);
        assert.ok(length >= min, `${section} → ${field}: ${length} von mindestens ${min} ${unit}`);
        assert.equal(text, text.trim(), `${section} → ${field}: Leerzeichen oder Leerzeilen am Anfang oder Ende`);
      }
    });

    it("nennt in den Überschriften dieselben Grenzen wie die Stores", () => {
      for (const { section, field, max, unit } of LIMITS) {
        assert.deepEqual(texts.get(section)?.get(field)?.declared, { max, unit }, `${section} → ${field}`);
      }
    });

    it("bleibt mit dem Zusatz für die Server-Funktionen unter 4000 Zeichen", () => {
      const description = textOf(texts, "Beide Stores", "Beschreibung");
      const extra = textOf(texts, "Beide Stores", "Zusatz zur Beschreibung, nur mit Server");
      const length = count(`${description}\n\n${extra}`, "Zeichen");
      assert.ok(length <= 4000, `Beschreibung mit Zusatz: ${length} von höchstens 4000 Zeichen`);
    });

    it("hat Schlüsselwörter mit je mindestens drei Zeichen, ohne Doppelte und ohne fremde Marken", () => {
      const keywords = textOf(texts, "App Store", "Schlüsselwörter").split(",").map((k) => k.trim().toLowerCase());
      for (const keyword of keywords) assert.ok([...keyword].length >= 3, `Schlüsselwort „${keyword}“ ist zu kurz`);
      assert.equal(new Set(keywords).size, keywords.length, `doppelte Schlüsselwörter: ${keywords.join(", ")}`);
      assert.doesNotMatch(keywords.join(","), TRADEMARKS);
    });

    it("hat Namen, Untertitel und Kurzbeschreibung ohne Werbewörter, Emojis und fremde Marken", () => {
      for (const [section, field] of [
        ["App Store", "Name"],
        ["App Store", "Untertitel"],
        ["Google Play", "App-Name"],
        ["Google Play", "Kurzbeschreibung"],
      ]) {
        const text = textOf(texts, section, field);
        assert.doesNotMatch(text, PROMO_WORDS, `${section} → ${field}`);
        assert.doesNotMatch(text, EMOJI, `${section} → ${field}`);
        assert.doesNotMatch(text, TRADEMARKS, `${section} → ${field}`);
      }
    });

    it("wiederholt die Kurzbeschreibung nicht in der Beschreibung (Play Console)", () => {
      const short = textOf(texts, "Google Play", "Kurzbeschreibung");
      assert.ok(!textOf(texts, "Beide Stores", "Beschreibung").includes(short));
    });
  });
}

describe("eas.json", () => {
  const easJson = JSON.parse(readFileSync(join(APP, "eas.json"), "utf8")) as {
    cli?: { version?: string; appVersionSource?: string };
    build?: Record<string, Record<string, unknown>>;
    submit?: Record<string, unknown>;
  };

  it("hat die Profile development, preview und production sowie ein Submit-Profil production", () => {
    for (const profile of ["development", "preview", "production"]) {
      assert.ok(easJson.build?.[profile], `build.${profile} fehlt`);
    }
    assert.ok(easJson.submit?.production, "submit.production fehlt");
  });

  it("baut mit preview etwas zum direkten Installieren und mit production etwas für die Stores", () => {
    // preview: interne Verteilung – EAS baut dann für Android eine APK (docs/store/README.md verspricht das).
    assert.equal(easJson.build?.preview?.distribution, "internal");
    assert.equal(easJson.build?.development?.distribution, "internal");
    // production: Standard „store“ (Android-App-Bundle für Google Play), also weder „internal“ noch eine APK.
    assert.notEqual(easJson.build?.production?.distribution, "internal");
    assert.equal(JSON.stringify(easJson.build?.production).includes('"apk"'), false);
  });

  it("enthält keine Geheimnisse und keine E-Mail-Adressen (das Repository ist öffentlich)", () => {
    const names: string[] = [];
    const values: string[] = [];
    const walk = (value: unknown, key = "") => {
      if (typeof value === "string") values.push(value);
      else if (value && typeof value === "object") {
        for (const [k, v] of Object.entries(value)) {
          if (key === "env") names.push(k);
          walk(v, k);
        }
      }
    };
    walk(easJson);
    for (const name of names) assert.doesNotMatch(name, /key|secret|token|passw|private|credential/i, `env ${name}`);
    // z. B. submit.production.ios.appleId – gehört in die Umgebungsvariable EXPO_APPLE_ID, nicht ins Repository.
    for (const value of values) assert.doesNotMatch(value, /[^\s@]+@[^\s@]+\.[a-z]{2,}/i, "E-Mail-Adresse in eas.json");
  });
});
