import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { DICTIONARIES, type TKey } from "../src/i18n";

// Anleitung für Tester:innen (Backlog V0.4): docs/TESTER.md nennt Knöpfe und Meldungen so, wie sie in der App heißen.
// Benennt jemand einen Knopf um, schlägt dieser Test an, statt dass die Anleitung still veraltet.

const GUIDE = join(__dirname, "..", "..", "docs", "TESTER.md");
const WEB_VERSION = "https://bennitut.github.io/Bennitut/";

type Language = "de" | "en";
type Tree = { [key: string]: string | Tree };

/** Texte der App, die die Anleitung nennt – in beiden Sprachen genau so, in Anführungszeichen. */
const LABELS: TKey[] = [
  "tabs.plan",
  "tabs.shopping",
  "tabs.today",
  "tabs.scan",
  "plan.onboardingStart",
  "plan.createMonth",
  "shopping.bookChecked",
  "plan.markEaten",
  "install.title",
  "account.signInOrRegister",
  "account.modeRegister",
  "account.registerButton",
  "syncConsent.title",
  "diaryConsent.title",
  "errors.network",
  "aiConsent.title",
  "aiConsent.decline",
  "errors.ai_not_configured",
  "contact.button",
  "contact.topicBug",
  "contact.send",
  "profile.settings",
  "legal.title",
];

/** Beschriftungen von iOS und Android, die nicht in der App vorkommen, die Anleitung aber nennt. */
const SYSTEM_LABELS: Record<Language, string[]> = { de: ["Hinzufügen"], en: ["Add"] };

/** Anführungszeichen je Sprache: „deutsch“ und “englisch”. */
const QUOTES: Record<Language, RegExp> = { de: /„([^“”]+)“/g, en: /“([^”„]+)”/g };

function readGuide(): string {
  assert.ok(existsSync(GUIDE), "docs/TESTER.md fehlt");
  return readFileSync(GUIDE, "utf8").replace(/\r\n/g, "\n");
}

/**
 * Der deutsche Teil steht unter „## Deutsch“, der englische unter „## English“ (in dieser Reihenfolge). Zeilenumbrüche
 * zählen wie in Markdown als Leerzeichen – ein Knopfname darf über zwei Zeilen gehen.
 */
function sections(text: string): Record<Language, string> {
  const de = text.indexOf("\n## Deutsch\n");
  const en = text.indexOf("\n## English\n");
  assert.ok(de >= 0, "Überschrift „## Deutsch“ fehlt");
  assert.ok(en > de, "Überschrift „## English“ fehlt oder steht vor dem deutschen Teil");
  const flat = (part: string) => part.replace(/\s+/g, " ");
  return { de: flat(text.slice(de, en)), en: flat(text.slice(en)) };
}

function lookup(language: Language, key: TKey): string {
  const value = key.split(".").reduce<string | Tree | undefined>((node, part) => (typeof node === "object" ? node[part] : undefined), DICTIONARIES[language] as unknown as Tree);
  assert.equal(typeof value, "string", `${language}: Text „${key}“ gibt es nicht`);
  return value as string;
}

/** Text so, wie er auf dem Knopf steht, ohne Zähler wie „ ({n})“ – andere Platzhalter kann die Anleitung nicht nennen. */
function label(language: Language, key: TKey): string {
  const text = lookup(language, key).replace(/\s*\(\{\w+\}\)/g, "").trim();
  assert.ok(!text.includes("{"), `${language}: „${key}“ hat einen Platzhalter mitten im Text`);
  return text;
}

function allTexts(tree: Tree, out: string[] = []): string[] {
  for (const value of Object.values(tree)) {
    if (typeof value === "string") out.push(value);
    else allTexts(value, out);
  }
  return out;
}

describe("Anleitung für Tester:innen (docs/TESTER.md)", () => {
  it("hat einen deutschen und einen englischen Teil, beide mit dem Link zur Web-Version", () => {
    const parts = sections(readGuide());
    for (const language of ["de", "en"] as const) {
      assert.ok(parts[language].includes(WEB_VERSION), `${language}: Link ${WEB_VERSION} fehlt`);
    }
  });

  it("nennt Knöpfe und Meldungen so, wie sie in der App heißen", () => {
    const parts = sections(readGuide());
    for (const language of ["de", "en"] as const) {
      const [open, close] = language === "de" ? ["„", "“"] : ["“", "”"];
      for (const key of LABELS) {
        const text = label(language, key);
        assert.ok(parts[language].includes(`${open}${text}${close}`), `${language}: „${key}“ fehlt oder heißt anders – in der App: ${open}${text}${close}`);
      }
    }
  });

  it("setzt nur Texte aus der App oder von iOS und Android in Anführungszeichen", () => {
    const parts = sections(readGuide());
    for (const language of ["de", "en"] as const) {
      const texts = allTexts(DICTIONARIES[language] as unknown as Tree);
      const quoted = [...parts[language].matchAll(QUOTES[language])].map((m) => m[1]);
      assert.ok(quoted.length >= LABELS.length, `${language}: zu wenige Texte in Anführungszeichen gefunden`);
      for (const text of quoted) {
        const known = SYSTEM_LABELS[language].includes(text) || texts.some((t) => t.includes(text));
        assert.ok(known, `${language}: „${text}“ kommt in der App nicht vor – Tippfehler oder umbenannt?`);
      }
    }
  });
});
