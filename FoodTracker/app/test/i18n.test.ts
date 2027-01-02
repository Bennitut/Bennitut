import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  DICTIONARIES,
  UI_LANGUAGES,
  contentLocale,
  formatNumber,
  formatPrice,
  isUILanguage,
  regionFromCode,
  regionalize,
  translate,
  type TKey,
} from "../src/i18n";
import { errorParams } from "../src/lib/account";

type Tree = { [key: string]: string | Tree };

/** Alle Texte einer Sprache als „bereich.schluessel“ → Text. */
function flatten(tree: Tree, prefix = "", out = new Map<string, string>()): Map<string, string> {
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") out.set(path, value);
    else flatten(value, path, out);
  }
  return out;
}

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

/** Öffnende `<Card …>`-Tags aus allen Bildschirmen und Komponenten, mit Datei (Klammern in Attributen zählen mit). */
function cardTags(): { file: string; tag: string }[] {
  const src = join(__dirname, "../src");
  const tags: { file: string; tag: string }[] = [];
  for (const file of readdirSync(src, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx"))) {
    const source = readFileSync(join(src, file), "utf8");
    for (const match of source.matchAll(/<Card\b/g)) {
      let depth = 0;
      for (let i = match.index; i < source.length; i++) {
        if (source[i] === "{") depth++;
        else if (source[i] === "}") depth--;
        else if (source[i] === ">" && depth === 0) {
          tags.push({ file, tag: source.slice(match.index, i + 1) });
          break;
        }
      }
    }
  }
  return tags;
}

describe("Übersetzungen", () => {
  it("setzt Platzhalter ein und lässt unbekannte stehen", () => {
    assert.equal(translate("de", "plan.week", { n: 2 }), "Woche 2");
    assert.equal(translate("en", "plan.week", { n: 2 }), "Week 2");
    assert.equal(translate("de", "shopping.packs", { packs: 2, size: 500 }), "2 × 500 {unit}");
  });

  it("gibt bei unbekannten Schlüsseln den Schlüssel zurück", () => {
    assert.equal(translate("de", "gibt.es.nicht" as TKey), "gibt.es.nicht");
    assert.equal(translate("de", "plan" as TKey), "plan");
  });

  it("hat in jeder Sprache alle Texte mit denselben Platzhaltern wie auf Deutsch", () => {
    const german = flatten(DICTIONARIES.de as unknown as Tree);
    assert.ok(german.size > 100);
    for (const language of UI_LANGUAGES) {
      const texts = flatten(DICTIONARIES[language] as unknown as Tree);
      assert.deepEqual([...texts.keys()].sort(), [...german.keys()].sort(), language);
      for (const [key, text] of texts) {
        assert.ok(text.trim().length > 0, `${language}: ${key} ist leer`);
        assert.deepEqual(placeholders(text), placeholders(german.get(key)!), `${language}: ${key}`);
      }
    }
  });

  it("zeigt in Karten mit eigenem Symbol kein zweites Emoji vor dem Titel", () => {
    // <Card title={t("…")} icon="👥"> zeigt das Symbol schon in der Blase; beginnt der Text auch mit einem Emoji,
    // stehen zwei nebeneinander (früher „👥 👥 Nutzerverzeichnis“). Texte mit Emoji für Knöpfe bekommen einen eigenen
    // Schlüssel, z. B. account.directory (Knopf) und account.directoryTitle (Karte, Kopfzeile).
    const texts = new Map(UI_LANGUAGES.map((language) => [language, flatten(DICTIONARIES[language] as unknown as Tree)]));
    const withIcon = cardTags().filter(({ tag }) => /\sicon=/.test(tag));
    assert.ok(withIcon.length > 20, `nur ${withIcon.length} Karten mit Symbol gefunden`);
    for (const { file, tag } of withIcon) {
      const title = tag.match(/\stitle=\{([^}]*)\}/)?.[1] ?? "";
      for (const [, key] of title.matchAll(/\bt\("([\w.]+)"/g)) {
        for (const [language, dictionary] of texts) {
          const text = dictionary.get(key!);
          assert.ok(text !== undefined, `${file}: ${key} fehlt (${language})`);
          assert.doesNotMatch(text, /^\p{Extended_Pictographic}/u, `${file}: ${key} (${language}) = „${text}“`);
        }
      }
    }
  });

  it("nennt beim aufgebrauchten KI-Budget den Tag – und ohne Konto den Knopf zum Anmelden so, wie er heißt", () => {
    const keys: TKey[] = ["errors.ai_budget_exceeded", "errors.ai_budget_exceeded_account", "errors.ai_budget_exceeded_anonymous"];
    for (const language of UI_LANGUAGES) {
      for (const key of keys) assert.ok(translate(language, key).includes("{date}"), `${language} ${key}: Tag fehlt`);
      const button = translate(language, "account.signInOrRegister");
      assert.ok(translate(language, "errors.ai_budget_exceeded_anonymous").includes(button), `${language}: „${button}“ fehlt`);
    }
  });

  it("sagt beim vollen Platz für Fotos, wie viel geht und was hilft", () => {
    // 413 storage_full beim Foto für die Galerie bzw. beim Teilen eines Rezepts (Server: storage/photoQuota.ts).
    const params = errorParams({ error: "storage_full", usedBytes: 52_000_000, limitBytes: 50 * 1024 * 1024 });
    for (const language of UI_LANGUAGES) {
      const text = translate(language, "errors.storage_full" as TKey, params);
      assert.notEqual(text, "errors.storage_full", `${language}: Text fehlt`);
      assert.match(text, /\b50\b/, `${language}: Grenze fehlt`);
      assert.doesNotMatch(text, /\{/, `${language}: Platzhalter übrig`);
    }
  });

  it("sagt bei account_required, dass es ein Konto braucht, und nennt den Weg dorthin so, wie er heißt", () => {
    // 401 account_required: öffentliche Fotos und geteilte Rezepte nimmt der Server nur mit Konto an (Backlog V0.3
    // Teil 2b) – etwa von einer Fassung der App, die noch ohne Konto teilen ließ.
    for (const language of UI_LANGUAGES) {
      const text = translate(language, "errors.account_required" as TKey);
      assert.notEqual(text, "errors.account_required", `${language}: Text fehlt`);
      const profile = `${translate(language, "profile.open")} ${translate(language, "profile.title")}`;
      assert.ok(text.includes(profile), `${language}: „${profile}“ fehlt`);
      const button = translate(language, "account.signInOrRegister");
      assert.ok(text.includes(button), `${language}: „${button}“ fehlt`);
    }
  });

  it("nennt bei foreign_image den Knopf „Foto entfernen“ im Editor so, wie er heißt", () => {
    // 400 foreign_image: Ein Katalogrezept zeigt nur Fotos aus dem eigenen Projekt oder ein eigenes (Server:
    // admin/recipeImage.ts, Backlog V0.3 Teil 4) – sieht ein Admin, der ein Rezept mit einem älteren Foto speichert.
    for (const language of UI_LANGUAGES) {
      const text = translate(language, "errors.foreign_image" as TKey);
      const button = translate(language, "editor.removePhoto");
      assert.ok(text.includes(button), `${language}: „${button}“ fehlt in „${text}“`);
    }
  });

  it("nennt im Hinweis unten im Rezept den Knopf „Favorit“ so, wie er heißt", () => {
    // Ohne Server ersetzt feedback.soon Bewerten, Melden und „Text mit KI verbessern“ und rät zu Favoriten.
    for (const language of UI_LANGUAGES) {
      const label = translate(language, "recipes.favorite").replace(/^[^\p{L}]+/u, "");
      assert.ok(label.length > 3, `${language}: Knopf ohne Text`);
      assert.ok(translate(language, "feedback.soon").includes(label), `${language}: „${label}“ fehlt im Hinweis`);
    }
  });

  it("nennt beim Gewicht die Knöpfe der Sicherung so, wie sie heißen (V5.6 Teil 2)", () => {
    // In den Dateien der Sicherung ist das Gewicht dabei – der Hinweis unter der Karte nennt die Knöpfe.
    for (const language of UI_LANGUAGES) {
      const text = translate(language, "weight.files");
      assert.notEqual(text, "weight.files", `${language}: Text fehlt`);
      for (const key of ["history.exportCsv", "history.exportJson"] as const) {
        const label = translate(language, key).replace(/^[^\p{L}]+/u, "");
        assert.ok(text.includes(label), `${language}: „${label}“ fehlt in „${text}“`);
      }
    }
  });

  it("sagt bei der neuen Frage nach der Sicherung, was „Nein“ bewirkt – mit dem Knopf, wie er heißt (V5.6 Teil 3)", () => {
    // Wer Fassung 1 zugestimmt hatte, wird einmal neu gefragt; „Nein“ schaltet die Sicherung dann aus und löscht sie.
    for (const language of UI_LANGUAGES) {
      const text = translate(language, "diaryConsent.renewed");
      assert.notEqual(text, "diaryConsent.renewed", `${language}: Text fehlt`);
      const decline = translate(language, "diaryConsent.decline");
      assert.ok(text.includes(decline), `${language}: „${decline}“ fehlt in „${text}“`);
    }
  });

  it("nennt beim Vorschlag fürs Kalorienziel den Knopf „Neu planen“ so, wie er heißt (V5.6 Teil 3b)", () => {
    // Das neue Ziel gilt sofort auf „Heute“; ein bestehender Plan rechnet erst ab dem nächsten „Neu planen“ damit.
    for (const language of UI_LANGUAGES) {
      const text = translate(language, "weight.kcalReplan");
      assert.notEqual(text, "weight.kcalReplan", `${language}: Text fehlt`);
      const label = translate(language, "plan.recreate");
      assert.ok(text.includes(label), `${language}: „${label}“ fehlt in „${text}“`);
    }
  });

  it("richtet Fehlermeldungen an alle, die die App nutzen – nicht an den Betrieb des Servers", () => {
    // Über einen Server im Internet (Weg a mit Tunnel) sehen auch Tester:innen diese Meldungen; was auf dem Server
    // fehlt (Ollama, Modell, ffmpeg), steht im Serverfenster und im Profil unter „Server“.
    const operatorOnly =
      /README|ollama|ffmpeg|gemma|Server-Rechner|server computer|ordinateur du serveur|computer del server|ordenador del servidor|lokale KI|lokalen KI|local AI|IA locale|IA local\b/i;
    for (const language of UI_LANGUAGES) {
      for (const [key, text] of flatten(DICTIONARIES[language] as unknown as Tree)) {
        if (key.startsWith("errors.")) assert.doesNotMatch(text, operatorOnly, `${language}: ${key}`);
      }
    }
  });

  it("schreibt Englisch einheitlich amerikanisch wie die Store-Texte", () => {
    // Store-Eintrag „English (U.S.)“; vorher standen „favourite“ und „favorite“, „catalogue“ und „catalog“ nebeneinander.
    const british =
      /\b\w*(favour|colour|flavour|behaviour|honour|labour|neighbour|catalogue|analys(e|ed|es|ing)\b|recognis|organis|realis|personalis|optimis|minimis|summaris|categoris|customis|prioritis|apologis|finalis|authoris|centre|metre|litre|fibre|theatre|cancell|travell|licence|defence|practis|yoghurt|programme|whilst|amongst|jewell|mould|aluminium|cheque|tyre|storey|manoeuv)/i;
    const found = [...flatten(DICTIONARIES.en as unknown as Tree)].filter(([, text]) => british.test(text)).map(([key, text]) => `${key}: ${text.match(british)?.[0]}`);
    assert.deepEqual(found, []);
  });
});

describe("Sprache und Region", () => {
  it("schreibt in der Schweiz „ss“ statt „ß“, nur auf Deutsch", () => {
    assert.equal(regionalize("Große Portion, süß", "de", "CH"), "Grosse Portion, süss");
    assert.equal(regionalize("Große Portion", "de", "AT"), "Große Portion");
    assert.equal(regionalize("Große Portion", "en", "CH"), "Große Portion");
  });

  it("nimmt für Inhalte auf Deutsch österreichische bzw. Schweizer Begriffe", () => {
    assert.equal(contentLocale("de", "AT"), "de-AT");
    assert.equal(contentLocale("de", "CH"), "de-CH");
    assert.equal(contentLocale("de", "DE"), "de");
    assert.equal(contentLocale("en", "AT"), "en");
  });

  it("erkennt Sprache und Region des Geräts", () => {
    assert.ok(isUILanguage("de") && isUILanguage("es"));
    assert.ok(!isUILanguage("pt") && !isUILanguage(null) && !isUILanguage(undefined));
    assert.equal(regionFromCode("AT"), "AT");
    assert.equal(regionFromCode("CH"), "CH");
    assert.equal(regionFromCode("JP"), "INT");
    assert.equal(regionFromCode(null), "INT");
  });

  it("rechnet Richtpreise in die Landeswährung um", () => {
    const plain = (text: string) => text.replace(/\s/g, " ");
    assert.equal(plain(formatPrice(10, "de", "DE")), "10,00 €");
    assert.match(plain(formatPrice(10, "de", "AT")), /11,00/); // Preisniveau Österreich +10 %
    assert.match(plain(formatPrice(10, "de", "CH")), /CHF/);
    assert.match(plain(formatPrice(10, "de", "CH")), /16[.,]00/); // Schweiz in Franken, +60 %
    assert.match(plain(formatPrice(10, "en", "INT")), /€\s?10\.00/);
  });

  it("zeigt Zahlen mit höchstens einer Nachkommastelle im Format der Sprache", () => {
    assert.equal(formatNumber(1234.56, "de"), "1.234,6");
    assert.equal(formatNumber(1234.56, "en"), "1,234.6");
    assert.equal(formatNumber(2, "de"), "2");
  });
});
