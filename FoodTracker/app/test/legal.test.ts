import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { de } from "../src/i18n/de";
import { bulletText, contactLine, describePlaceholder, isMissing, missingIn, orPlaceholder, parseInline, placeholdersIn } from "../src/lib/legal";
import { ANGABEN, BETRIEB, type Angaben, type Betrieb } from "../src/legal/angaben";
import { contactFormNeedsServer, datenschutz, impressum, legalDocuments, missingLegalInfo } from "../src/legal/texte";

/** Ausgedachte, vollständige Angaben – nur für die Tests. */
const COMPLETE: Angaben = {
  name: "Erika Muster",
  strasse: "Musterstraße",
  hausnummer: "12/3/4",
  plz: "8010",
  ort: "Graz",
  email: "foodtracker@example.org",
  zweiterKontakt: "+43 660 1234567",
  stand: "1. Dezember 2026",
  webAdresse: "bennitut.github.io",
};

/** Alle Felder leer – so sieht man, welche Angaben das Impressum verlangt. */
const EMPTY: Angaben = {
  name: "",
  strasse: "",
  hausnummer: "",
  plz: "",
  ort: "",
  email: "",
  zweiterKontakt: "",
  stand: "",
  webAdresse: "bennitut.github.io",
};

/** Noch nicht entschieden, wie der Server läuft (so steht es in angaben.ts, bis Benjamin wählt). */
const OFFEN: Betrieb = { weg: "", ki: "" };

const allText = (sections: { title: string; blocks: string[] }[]) => sections.flatMap((s) => [s.title, ...s.blocks]).join("\n");

describe("Platzhalter in Impressum und Datenschutzerklärung", () => {
  it("erkennt leere Felder und [[…]] als fehlend", () => {
    assert.equal(isMissing(""), true);
    assert.equal(isMissing("   "), true);
    assert.equal(isMissing(undefined), true);
    assert.equal(isMissing("[[ANGABE: Vor- und Nachname]]"), true);
    assert.equal(isMissing("Erika [[ANGABE: Nachname]]"), true);
    assert.equal(isMissing("Erika Muster"), false);
  });

  it("ersetzt fehlende Angaben durch einen Platzhalter und behält vorhandene", () => {
    assert.equal(orPlaceholder("  Graz ", "Wohnort"), "Graz");
    assert.equal(orPlaceholder("", "Wohnort"), "[[ANGABE: Wohnort]]");
    assert.equal(orPlaceholder("[[ANGABE: Ort, z. B. Graz]]", "Wohnort"), "[[ANGABE: Ort, z. B. Graz]]");
  });

  it("zeigt eine reine Telefonnummer als „Telefon: …“ und anderes so, wie es eingetragen ist", () => {
    assert.equal(contactLine("+43 660 1234567", "Kontakt"), "Telefon: +43 660 1234567");
    assert.equal(contactLine(" 0660/1234567 ", "Kontakt"), "Telefon: 0660/1234567");
    assert.equal(contactLine("+43 (0)316 123456-7", "Kontakt"), "Telefon: +43 (0)316 123456-7");
    assert.equal(contactLine("Telefon: +43 660 1234567", "Kontakt"), "Telefon: +43 660 1234567");
    assert.equal(contactLine("Kontaktformular: https://example.org/kontakt", "Kontakt"), "Kontaktformular: https://example.org/kontakt");
    assert.equal(contactLine("", "Zweiter Kontaktweg"), "[[ANGABE: Zweiter Kontaktweg]]");
    assert.equal(contactLine("[[ANGABE: Telefonnummer]]", "Kontakt"), "[[ANGABE: Telefonnummer]]");
  });

  it("liest Art und Bezeichnung der Platzhalter", () => {
    assert.deepEqual(placeholdersIn("Name: [[ANGABE: Vor- und Nachname]], [[PRÜFEN: Frist]] und [[frei]]"), [
      { type: "ANGABE", label: "Vor- und Nachname" },
      { type: "PRÜFEN", label: "Frist" },
      { type: "", label: "frei" },
    ]);
    assert.equal(describePlaceholder({ type: "ANGABE", label: "E-Mail-Adresse" }), "E-Mail-Adresse");
    assert.equal(describePlaceholder({ type: "ENTSCHEIDUNG", label: "Mindestalter" }), "Entscheidung: Mindestalter");
    assert.equal(describePlaceholder({ type: "PRÜFEN", label: "Frist" }), "Prüfen: Frist");
  });

  it("zählt jeden fehlenden Punkt nur einmal", () => {
    const sections = [
      { title: "Impressum", level: 1 as const, blocks: ["Stand: [[ANGABE: Datum]]", "[[ANGABE: Datum]] und [[ANGABE: Name]]"] },
      { title: "Datenschutz", level: 1 as const, blocks: ["Stand: [[ANGABE: Datum]]"] },
    ];
    assert.deepEqual(
      missingIn(sections).map((p) => p.label),
      ["Datum", "Name"],
    );
  });
});

describe("Absätze zerlegen", () => {
  it("trennt Text, fett, Links und Platzhalter", () => {
    assert.deepEqual(parseInline("**Löschen:** bis [[ANGABE: Frist]], mehr in der [Erklärung](https://example.org/a)."), [
      { kind: "text", text: "Löschen:", bold: true },
      { kind: "text", text: " bis ", bold: false },
      { kind: "placeholder", type: "ANGABE", label: "Frist" },
      { kind: "text", text: ", mehr in der ", bold: false },
      { kind: "link", text: "Erklärung", url: "https://example.org/a", bold: false },
      { kind: "text", text: ".", bold: false },
    ]);
  });

  it("erkennt mailto-Links und lässt einzelne Klammern als Text stehen", () => {
    assert.deepEqual(parseInline("E-Mail: [a@b.at](mailto:a@b.at)"), [
      { kind: "text", text: "E-Mail: ", bold: false },
      { kind: "link", text: "a@b.at", url: "mailto:a@b.at", bold: false },
    ]);
    assert.deepEqual(parseInline("Liste [1] (siehe oben)"), [{ kind: "text", text: "Liste [1] (siehe oben)", bold: false }]);
    // Nur https://, http:// und mailto: werden zu Links – kein javascript: o. Ä.
    assert.deepEqual(parseInline("[x](javascript:alert(1))"), [{ kind: "text", text: "[x](javascript:alert(1))", bold: false }]);
  });

  it("erkennt Aufzählungspunkte", () => {
    assert.equal(bulletText("- Punkt"), "Punkt");
    assert.equal(bulletText("Absatz – mit Gedankenstrich"), null);
  });
});

describe("Texte der App", () => {
  it("sind ohne Angaben ein Entwurf und nennen genau die fehlenden Angaben", () => {
    // Das Kontaktformular als zweiter Kontaktweg zählt nur, wo es einen Server gibt – das prüft der Abschnitt dazu unten.
    const missing = missingLegalInfo({ withServer: false, contactForm: true }, ANGABEN);
    if (Object.values(ANGABEN).every((v) => !isMissing(v))) {
      // Benjamin hat alles eingetragen: dann sind Impressum und Teil A fertig.
      assert.deepEqual(missing, []);
      return;
    }
    assert.ok(missing.length > 0);
    assert.ok(missing.every((p) => p.type === "ANGABE"), "ohne Server nur fehlende Angaben, keine offenen Entscheidungen");
  });

  it("sind mit allen Angaben ohne Server fertig (Impressum Variante B, Datenschutz Teil A)", () => {
    assert.deepEqual(missingLegalInfo({ withServer: false }, COMPLETE), []);
    const docs = legalDocuments({ withServer: false }, COMPLETE);
    const text = allText([...docs.impressum, ...docs.datenschutz]);
    for (const expected of [
      "Angaben gemäß § 5 E-Commerce-Gesetz und Offenlegung gemäß § 25 Mediengesetz",
      "Medieninhaber und Diensteanbieter:\nErika Muster\nMusterstraße 12/3/4\n8010 Graz\nÖsterreich",
      "Telefon: +43 660 1234567",
      "Gegenstand: ",
      "Teil A",
      "GitHub Pages",
      "Deine Rechte",
    ]) {
      assert.ok(text.includes(expected), `fehlt: ${expected}`);
    }
    assert.ok(text.includes("[foodtracker@example.org](mailto:foodtracker@example.org)"), "E-Mail als Link");
    assert.ok(!text.includes("Teil B"), "Teil B erst mit Server");
    assert.ok(!text.includes("Mindestalter"), "Mindestalter erst mit Server");
    assert.ok(!/undefined|\{\w+\}/.test(text), "keine leeren Felder oder vergessenen Platzhalter in geschweiften Klammern");
  });

  it("sagen, dass die Rezeptfotos ohne Anfrage an Wikimedia oder Flickr kommen (selbst ausgeliefert seit 04.12.2026)", () => {
    for (const withServer of [false, true]) {
      const docs = legalDocuments({ withServer }, COMPLETE, { weg: "a", ki: "ollama" });
      const what = withServer ? "mit Server" : "ohne Server";
      const summary = docs.datenschutz.find((s) => s.title === "Kurz gesagt")?.blocks.join("\n") ?? "";
      assert.ok(summary.includes("erfährt GitHub technisch bedingt deine IP-Adresse (Abschnitt 3)"), `Kurz gesagt ${what}`);
      assert.ok(summary.includes("ohne Anfrage an Wikimedia oder Flickr (Abschnitt 4)"), `Kurz gesagt ${what}`);
      const photos = docs.datenschutz.find((s) => s.title === "4. Rezeptfotos")?.blocks.join("\n") ?? "";
      assert.ok(photos.includes("keine Anfrage an Wikimedia oder Flickr"), `Abschnitt 4 ${what}`);
      assert.ok(photos.includes("Originalseite"), "Link zur Quelle bleibt");
      const text = allText(docs.datenschutz);
      for (const gone of ["live.staticflickr.com", "upload.wikimedia.org", "GitHub, Wikimedia und Flickr"]) {
        assert.ok(!text.includes(gone), `${what}: noch „${gone}“`);
      }
      assert.ok(allText(docs.impressum).includes("verkleinert"), "Bildnachweis nennt die verkleinerten Fassungen");
    }
  });

  it("zeigen ein leeres Feld als fehlende Angabe statt als leere Zeile", () => {
    const missing = missingLegalInfo({ withServer: false }, { ...COMPLETE, name: " ", email: "" }).map((p) => p.label);
    assert.deepEqual(missing, ["Vor- und Nachname", "E-Mail-Adresse"]);
  });

  it("verlangen im Impressum die vollen Angaben nach § 5 ECG: Name, Anschrift, E-Mail und einen zweiten Kontaktweg", () => {
    assert.deepEqual(
      missingIn(impressum(EMPTY)).map((p) => p.label),
      ["Vor- und Nachname", "Straße", "Hausnummer mit Stiege und Tür", "Postleitzahl", "Ort", "E-Mail-Adresse", "Zweiter Kontaktweg, z. B. Telefonnummer", "Datum („Stand“)"],
    );
  });

  it("nennen unter „Verantwortlich“ dieselbe volle Anschrift wie das Impressum", () => {
    const verantwortlich = datenschutz({ withServer: false }, COMPLETE).find((s) => s.title === "1. Verantwortlich");
    assert.ok(verantwortlich);
    assert.equal(
      verantwortlich.blocks[0],
      "Erika Muster\nMusterstraße 12/3/4\n8010 Graz\nÖsterreich\nE-Mail: [foodtracker@example.org](mailto:foodtracker@example.org)",
    );
  });

  it("bleiben mit Server ein Entwurf, bis Teil B fertig ist", () => {
    const missing = missingLegalInfo({ withServer: true }, COMPLETE, OFFEN);
    assert.ok(missing.some((p) => p.type === "ENTSCHEIDUNG" && p.label.startsWith("Weg des Servers")));
    assert.ok(missingLegalInfo({ withServer: true }, COMPLETE, { weg: "b", ki: "claude" }).length > 0, "mit Weg und KI ohne Mail-Dienst");
    const text = allText(datenschutz({ withServer: true }, COMPLETE, OFFEN));
    assert.ok(text.includes("Teil B – Funktionen mit Server"));
    assert.ok(text.includes("B5. Sicherung der Ernährungshistorie"));
  });

  it("nennen mit Server kein Mindestalter, aber die Zustimmung eines Elternteils und die Einwilligung vor der KI", () => {
    const sections = datenschutz({ withServer: true }, COMPLETE);
    const age = sections.find((s) => /^\d+\. Mindestalter$/.test(s.title));
    assert.ok(age, "Abschnitt Mindestalter");
    const ageText = age.blocks.join("\n");
    assert.ok(!ageText.includes("[["), "keine Platzhalter mehr");
    for (const expected of ["kein Mindestalter", "unter 14", "Zustimmung eines Elternteils", "bis 18", "§ 4 Abs. 4 DSG"]) {
      assert.ok(ageText.includes(expected), `fehlt: ${expected}`);
    }
    const missing = missingLegalInfo({ withServer: true }, COMPLETE);
    assert.ok(!missing.some((p) => p.label.startsWith("Mindestalter") || p.label.startsWith("Einwilligung")), JSON.stringify(missing));
    // Die Einwilligung steht in B3, sobald der Server eine KI hat (seit 10.12.2026 läuft er vorerst ohne, siehe unten).
    for (const ki of ["claude", "ollama-laptop"] as const) {
      const ai = datenschutz({ withServer: true }, COMPLETE, { weg: "b", ki }).find((s) => s.title === "B3. KI-Funktionen");
      assert.ok(ai?.blocks.some((b) => b.includes("vor der ersten Nutzung") && b.includes("„KI-Funktionen“") && b.includes("widerrufen")), ki);
    }
  });

  it("nummerieren die Abschnitte lückenlos", () => {
    for (const withServer of [false, true]) {
      const numbers = datenschutz({ withServer }, COMPLETE)
        .map((s) => s.title.match(/^(\d+)\. /)?.[1])
        .filter((n): n is string => !!n)
        .map(Number);
      assert.deepEqual(
        numbers,
        numbers.map((_, i) => i + 1),
        `Abschnitte ${withServer ? "mit" : "ohne"} Server: ${numbers.join(", ")}`,
      );
    }
  });

  it("haben eindeutige Überschriften (sie dienen in der App als Schlüssel)", () => {
    for (const withServer of [false, true]) {
      const titles = [...impressum(COMPLETE), ...datenschutz({ withServer }, COMPLETE)].map((s) => s.title);
      assert.equal(new Set(titles).size, titles.length);
    }
  });
});

describe("Kontaktformular in Impressum und Datenschutzerklärung (Vorrang 2, Antwort 6)", () => {
  const FORM: Angaben = { ...COMPLETE, zweiterKontakt: "Kontaktformular" };
  const line = (sections: { blocks: string[] }[]) => sections[0]!.blocks.find((b) => b.startsWith("E-Mail:"))!;

  it("zeigt statt der Telefonnummer einen Link zum Formular in FoodTracker – nur, wo es einen Server gibt", () => {
    assert.equal(line(impressum(FORM, { contactForm: true })), "E-Mail: [foodtracker@example.org](mailto:foodtracker@example.org)\nKontaktformular: [in FoodTracker unter ✉️ Kontakt](/contact)");
    assert.ok(!allText(impressum(FORM, { contactForm: true })).includes("Telefon"));
    assert.deepEqual(missingLegalInfo({ withServer: true }, FORM).filter((p) => p.label.startsWith("Zweiter Kontaktweg")), []);
    // Ohne Server erreicht das Formular niemanden: Dann fehlt der zweite Kontaktweg (Entwurf, die Pages-Version bricht ab).
    const missing = missingLegalInfo({ withServer: false }, FORM).map((p) => p.label);
    assert.ok(missing.some((l) => l.startsWith("Zweiter Kontaktweg – das Kontaktformular braucht einen Server")), JSON.stringify(missing));
    // „contactForm“ folgt sonst dem Server, lässt sich aber getrennt setzen (Entwurf-Hinweis der App, components/Legal.tsx).
    assert.deepEqual(missingLegalInfo({ withServer: false, contactForm: true }, FORM), []);
    // Eine Telefonnummer bleibt eine Telefonnummer – mit und ohne Server.
    assert.ok(line(impressum(COMPLETE, { contactForm: true })).endsWith("Telefon: +43 660 1234567"));
  });

  it("steht im echten Impressum statt der Telefonnummer – seit der Server eine feste Adresse hat (Schluss von V0.2)", () => {
    // Benjamins Antwort vom 08.12.2026: Nummer raus, sobald der Server eine feste Adresse hat – die hat er seit 10.12.2026
    // (Render); umgestellt, sobald Teil B keinen Platzhalter mehr hatte (18.12.2026).
    const real = impressum(ANGABEN, { contactForm: true });
    assert.ok(line(real).endsWith("\nKontaktformular: [in FoodTracker unter ✉️ Kontakt](/contact)"), "Link zum Formular");
    assert.ok(!allText(real).includes("Telefon"), "keine Telefonnummer mehr");
    // `npm run web:pages` mit FOODTRACKER_API_URL baut damit ohne offenen Punkt; ohne Server-Adresse fehlt genau der
    // zweite Kontaktweg (die Web-Version auf GitHub Pages braucht seitdem die Variable).
    assert.deepEqual(missingLegalInfo({ withServer: true }, ANGABEN, BETRIEB), []);
    assert.deepEqual(
      missingLegalInfo({ withServer: false }, ANGABEN, BETRIEB).map((p) => p.label),
      ["Zweiter Kontaktweg – das Kontaktformular braucht einen Server; ohne Server z. B. die Telefonnummer"],
    );
  });

  it("sagt `npm run web:pages`, ob die Web-Version dafür eine Server-Adresse braucht", () => {
    // Dann nennt das Skript ohne Server-Adresse die Variable FOODTRACKER_API_URL statt „in angaben.ts eintragen“.
    assert.equal(contactFormNeedsServer(FORM), true);
    assert.equal(contactFormNeedsServer({ ...COMPLETE, zweiterKontakt: " kontaktformular " }), true);
    assert.equal(contactFormNeedsServer(COMPLETE), false, "Telefonnummer");
    assert.equal(contactFormNeedsServer({ ...COMPLETE, zweiterKontakt: "" }), false, "fehlt ganz – das meldet die Liste");
  });

  it("verlinkt Seiten der App wie /contact", () => {
    assert.deepEqual(parseInline("Kontaktformular: [in FoodTracker unter ✉️ Kontakt](/contact)"), [
      { kind: "text", text: "Kontaktformular: ", bold: false },
      { kind: "link", text: "in FoodTracker unter ✉️ Kontakt", url: "/contact", bold: false },
    ]);
    // Nur einfache Pfade, keine Protokolle wie javascript: und keine Adressen mit „//“.
    assert.equal(parseInline("[x](javascript:alert(1))").some((s) => s.kind === "link"), false);
    assert.equal(parseInline("[x](//example.org)").some((s) => s.kind === "link"), false);
  });

  it("erklärt E-Mails und das Formular in Teil A und mit Server in B7", () => {
    const verantwortlich = datenschutz({ withServer: false }, COMPLETE).find((s) => s.title === "1. Verantwortlich")!;
    assert.ok(verantwortlich.blocks.some((b) => b.includes("„✉️ Kontakt“") && b.includes("Art. 6 Abs. 1 lit. f DSGVO")), JSON.stringify(verantwortlich.blocks));
    assert.equal(datenschutz({ withServer: false }, COMPLETE).some((s) => s.title.startsWith("B7.")), false);
    const b7 = datenschutz({ withServer: true }, COMPLETE).find((s) => s.title === "B7. Kontaktformular");
    assert.ok(b7, "B7 fehlt");
    const text = b7.blocks.join("\n");
    for (const expected of ["Thema", "Antwort", "Geräte-Kennung", "IP-Adresse", "180 Tage", "Meine Daten exportieren", "Konto löschen", "per E-Mail"]) {
      assert.ok(text.includes(expected), `B7 nennt nicht: ${expected}`);
    }
    // Ohne Angabe ist der Mail-Dienst derselbe Platzhalter wie in B2 – kein neuer offener Punkt.
    const labels = (withB7: boolean) => missingLegalInfo({ withServer: withB7 }, COMPLETE, { weg: "a", ki: "ollama" }).map((p) => p.label);
    assert.equal(labels(true).filter((l) => l.startsWith("Mail-Dienst")).length, 1);
  });

  it("nennt mit Brevo den Mail-Dienst in B2 und B7 samt Vertrag und Serverstandort – ohne Platzhalter (Antwort 4 vom 10.12.2026)", () => {
    const betrieb: Betrieb = { weg: "b", ki: "keine", mail: "brevo" };
    const sections = datenschutz({ withServer: true }, COMPLETE, betrieb);
    const blocks = (title: string) => sections.find((s) => s.title === title)?.blocks ?? [];
    assert.ok(blocks("B2. Konto (freiwillig)").some((b) => b.includes("über den Mail-Dienst Brevo (B7)")), "B2 verweist auf B7");
    const brevo = blocks("B7. Kontaktformular").filter((b) => b.includes("Brevo"));
    assert.equal(brevo.length, 1, "ein Absatz zu Brevo in B7");
    for (const expected of [
      "Brevo SAS (früher Sendinblue), Paris, Frankreich",
      "„Passwort vergessen?“ (B2)",
      "Empfängeradresse und den Inhalt",
      "in meinem Auftrag",
      "Anhang 3 seiner Nutzungsbedingungen, Fassung vom 1. Oktober 2025",
      "Frankreich und Belgien",
      "Standardvertragsklauseln",
      "EU-U.S. Data Privacy Framework",
    ]) {
      assert.ok(brevo[0]!.includes(expected), `fehlt: ${expected}`);
    }
    assert.deepEqual(missingLegalInfo({ withServer: true }, COMPLETE, betrieb).filter((p) => p.label.startsWith("Mail-Dienst")), []);
    // Wie die übrigen Absätze zu Diensten wörtlich im Entwurf docs/recht/datenschutz.md.
    const flat = (text: string) => text.replace(/\s+/g, " ").trim();
    const md = flat(readFileSync(join(__dirname, "../../docs/recht/datenschutz.md"), "utf8"));
    for (const block of [...brevo, ...blocks("B2. Konto (freiwillig)").filter((b) => b.includes("Brevo"))]) {
      assert.ok(md.includes(flat(block)), `nicht im Entwurf: ${block.slice(0, 120)} …`);
    }
  });
});

describe("„Mit Google anmelden“ in der Datenschutzerklärung (Backlog V3.3 Teil 3)", () => {
  const googleBlocks = () =>
    (datenschutz({ withServer: true }, COMPLETE).find((s) => s.title === "B2. Konto (freiwillig)")?.blocks ?? []).filter((b) => b.includes("Google"));
  const google = () => googleBlocks().join("\n");

  it("sagt, dass das Anmeldefenster von Google erst nach dem Tippen lädt und was Google dabei erfährt", () => {
    for (const expected of [
      "nur in der Web-Version",
      "Erst wenn du auf „Mit Google anmelden“ tippst",
      "accounts.google.com",
      "vorher geht keine Anfrage an Google",
      "deine IP-Adresse",
      "Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Irland",
      "gültig ab 30. November 2026",
      "EU-U.S. Data Privacy Framework",
      "(https://policies.google.com/privacy)",
    ]) {
      assert.ok(google().includes(expected), `fehlt: ${expected}`);
    }
  });

  it("nennt, was der Server aus dem Token von Google speichert – ohne Profilbild – und das Verknüpfen mit dem Passwort", () => {
    for (const expected of [
      "Kennung bei Google",
      "Profilbild",
      "nicht dein Passwort",
      "öffentlichen Schlüsseln von Google",
      "das Profilbild nicht",
      "wenn Google sie bestätigt hat",
      "fragt FoodTracker einmal nach dem Passwort",
      "„Meine Daten exportieren“",
      "verknüpften Apps",
    ]) {
      assert.ok(google().includes(expected), `fehlt: ${expected}`);
    }
  });

  it("nennt fürs Laden die Einwilligung durch das Tippen und die gemeinsame Verantwortung mit Google (Antwort 6 vom 10.12.2026)", () => {
    for (const expected of [
      "Rechtsgrundlage für das Laden des Anmeldefensters ist deine Einwilligung",
      "mit dem Tippen auf „Mit Google anmelden“",
      "unter dem Knopf",
      "Art. 6 Abs. 1 lit. a DSGVO",
      "gemeinsam verantwortlich (Art. 26 DSGVO",
      "C-40/17",
      "verantwortet Google allein",
      "bei mir (Abschnitt 1) und bei Google",
      // Für die Anmeldung selbst bleibt es bei der Bereitstellung der gewählten Anmeldung.
      "Art. 6 Abs. 1 lit. b DSGVO",
    ]) {
      assert.ok(google().includes(expected), `fehlt: ${expected}`);
    }
    const missing = missingLegalInfo({ withServer: true }, COMPLETE).map((p) => `${p.type}: ${p.label}`);
    assert.ok(!missing.some((m) => m.includes("Google")), missing.join("\n"));
  });

  it("erwähnt Google in „Kurz gesagt“ nur mit Server – ohne Server kein Anmeldefenster von Google", () => {
    const summary = (withServer: boolean) => datenschutz({ withServer }, COMPLETE).find((s) => s.title === "Kurz gesagt")?.blocks.join("\n") ?? "";
    assert.ok(summary(true).includes("Mit Google anmelden") && summary(true).includes("(B2)"), summary(true));
    assert.ok(!allText(datenschutz({ withServer: false }, COMPLETE)).includes("Mit Google anmelden"));
  });

  it("steht genauso im Entwurf docs/recht/datenschutz.md", () => {
    const flat = (text: string) => text.replace(/\s+/g, " ").trim();
    const md = flat(readFileSync(join(__dirname, "../../docs/recht/datenschutz.md"), "utf8"));
    assert.ok(googleBlocks().length >= 3, `nur ${googleBlocks().length} Absätze zu Google`);
    for (const block of googleBlocks()) assert.ok(md.includes(flat(block)), `nicht im Entwurf: ${block.slice(0, 120)} …`);
  });
});

describe("Sicherung des Tagebuchs (B5, Backlog V0.1 Teil 2b und V0.2 Teil 2)", () => {
  const b5 = () => datenschutz({ withServer: true }, COMPLETE).find((s) => s.title === "B5. Sicherung der Ernährungshistorie")?.blocks ?? [];

  it("nennt die Fristen aus Benjamins Antwort 2 vom 10.12.2026 statt des Platzhalters", () => {
    const text = b5().join("\n");
    assert.ok(!text.includes("[[ANGABE: Speicherdauer"), text);
    for (const expected of [
      "Speicherdauer: bis du die Sicherung ausschaltest",
      "mit Konto spätestens, bis du dein Konto löschst (B2)",
      "12 Monate lang keine Anfrage von diesem Gerät",
      "samt Löschmarken",
      // Seit V0.2 Teil 1 auch für Geräte, die nur eine Einwilligung haben (server/src/storage/retention.ts).
      "mit Sicherung oder Einwilligung den Tag der letzten Anfrage (ohne Uhrzeit)",
    ]) {
      assert.ok(text.includes(expected), `fehlt: ${expected}`);
    }
  });

  it("fragt vorher – Rechtsgrundlage ist die ausdrückliche Einwilligung (Benjamins Antwort 1 vom 10.12.2026)", () => {
    const text = b5().join("\n");
    assert.ok(!text.includes("[["), text);
    assert.ok(de.diaryConsent.accept.endsWith("Ja, sichern"), de.diaryConsent.accept);
    for (const expected of [
      "Wenn du zustimmst",
      "„Ja, sichern“",
      "Ohne deine Zustimmung bleibt dein Tagebuch auf deinem Gerät",
      "Rechtsgrundlage: deine ausdrückliche Einwilligung (Art. 6 Abs. 1 lit. a und Art. 9 Abs. 2 lit. a DSGVO)",
      "Art. 7 Abs. 3 DSGVO",
    ]) {
      assert.ok(text.includes(expected), `fehlt: ${expected}`);
    }
    assert.ok(!text.includes("Sobald FoodTracker einen Server erreicht"), "sichert nicht mehr ohne Nachfrage");
  });

  it("sagt, was der Server zum Nachweis der Einwilligung speichert und wie lange (Art. 7 Abs. 1 DSGVO)", () => {
    const text = b5().join("\n");
    for (const expected of ["Art. 7 Abs. 1 DSGVO", "die Fassung des Texts", "den Zeitpunkt", "ohne Inhalte und ohne IP-Adresse", "mit dem Konto (B2)", "12 Monate"]) {
      assert.ok(text.includes(expected), `fehlt: ${expected}`);
    }
  });

  it("sagt mit den Wörtern der App, wie man die Sicherung ausschaltet – mit und ohne Konto, auch nach „Konto löschen“", () => {
    const text = b5().join("\n");
    for (const expected of [
      `„${de.diaryConsent.switchOff}“`,
      "Auf dem Gerät bleibt dein Tagebuch",
      "mit Konto für alle deine Geräte",
      "Nach „Konto löschen“ bleibt die Sicherung aus",
    ]) {
      assert.ok(text.includes(expected), `fehlt: ${expected}`);
    }
    assert.ok(!text.includes("„Sicherung auf dem Server löschen“"), "den Knopf gibt es nicht mehr");
  });

  it("sagt, dass die Sicherung beim Anmelden nur mit Einwilligung ins Konto kommt (V0.2 Teil 2b) – in B2 und B5", () => {
    const sections = datenschutz({ withServer: true }, COMPLETE);
    const b2 = sections.find((s) => s.title.startsWith("B2."))?.blocks.join("\n") ?? "";
    const text = b5().join("\n");
    assert.ok(!text.includes("Meldest du dich an, wandert die Sicherung der Geräte-Kennung in dein Konto (B2)."), "kommt nicht mehr immer mit");
    for (const [where, part] of [
      ["B5", text],
      ["B2", b2],
    ] as const) {
      assert.ok(part.includes("wenn danach dort deine Einwilligung gilt"), `${where}: ${part.slice(0, 200)}`);
    }
    assert.ok(text.includes("sonst löscht der Server sie; auf deinem Gerät bleibt dein Tagebuch"), text);
    // Ein Widerruf gilt auch gegen einen Abgleich, der gerade auf einem anderen Gerät läuft.
    assert.ok(text.includes("auch was ein anderes Gerät gerade noch hochlädt"), text);
  });

  it("sagt, dass der Server beim Ausschalten mit Konto nur den Zählerstand behält (V0.2 Teil 3a, server/src/storage/sync.ts)", () => {
    const text = b5().join("\n");
    assert.ok(text.includes("Mit Konto behält er nur eine Zahl ohne Inhalt – den Zählerstand des Abgleichs –"), text);
    assert.ok(text.includes("damit deine anderen Geräte nach erneutem Einschalten von vorn abgleichen; sie geht mit dem Konto (B2)"), text);
  });

  it("nennt Wasser als Teil des Tagebuchs – in B5 mit der Menge, in Abschnitt 2 auf dem Gerät (V5.5 Teil 3)", () => {
    const text = b5().join("\n");
    assert.ok(text.includes("bei Gläsern Wasser, die du auf „Heute“ einträgst, die Menge"), text.slice(0, 400));
    assert.ok(text.includes("(Foto, Plan, von Hand, Wasser, Gewicht)"), text.slice(0, 400));
    const device = datenschutz({ withServer: true }, COMPLETE).find((s) => s.title === "2. Daten auf deinem Gerät")?.blocks.join("\n") ?? "";
    assert.ok(device.includes("Tagebuch (gegessene Mahlzeiten mit Nährwerten, getrunkenes Wasser"), device.slice(0, 600));
  });

  it("nennt das Gewicht als Teil des Tagebuchs auf dem Gerät (V5.6 Teil 2) – auch im Entwurf docs/recht/datenschutz.md", () => {
    const device = datenschutz({ withServer: true }, COMPLETE).find((s) => s.title === "2. Daten auf deinem Gerät")?.blocks.join("\n") ?? "";
    const expected = "Tagebuch (gegessene Mahlzeiten mit Nährwerten, getrunkenes Wasser und dein Gewicht)";
    assert.ok(device.includes(expected), device.slice(0, 600));
    const flat = (text: string) => text.replace(/\s+/g, " ").trim();
    assert.ok(flat(readFileSync(join(__dirname, "../../docs/recht/datenschutz.md"), "utf8")).includes(expected), "Abschnitt 2 im Entwurf ohne Gewicht");
  });

  it("nennt das „Nein, danke“ zum Vorschlag fürs Kalorienziel als Angabe auf dem Gerät (V5.6 Teil 3b) – auch im Entwurf", () => {
    // Es enthält das Gewicht zurzeit aus dem Tagebuch und geht nicht in den Abgleich (lib/store.tsx, kcalDismissal).
    const device = datenschutz({ withServer: true }, COMPLETE).find((s) => s.title === "2. Daten auf deinem Gerät")?.blocks.join("\n") ?? "";
    const expected = `ob du den Vorschlag, dein Kalorienziel neu zu berechnen, mit „${de.weight.kcalDismiss}“ abgelehnt hast`;
    assert.ok(device.includes(expected), device.slice(0, 900));
    const flat = (text: string) => text.replace(/\s+/g, " ").trim();
    assert.ok(flat(readFileSync(join(__dirname, "../../docs/recht/datenschutz.md"), "utf8")).includes(expected), "Abschnitt 2 im Entwurf ohne „Nein, danke“");
  });

  it("nennt die Erinnerungen als Angabe auf dem Gerät – geplant beim Betriebssystem, ohne Server und Push-Dienst (V5.7 Teil 3) – auch im Entwurf", () => {
    // lib/reminders.ts: Einstellungen nur auf diesem Gerät (kein Abgleich); lib/notifications.ts plant nur lokal.
    const device = datenschutz({ withServer: true }, COMPLETE).find((s) => s.title === "2. Daten auf deinem Gerät")?.blocks.join("\n") ?? "";
    const flat = (text: string) => text.replace(/\s+/g, " ").trim();
    const md = flat(readFileSync(join(__dirname, "../../docs/recht/datenschutz.md"), "utf8"));
    for (const expected of [
      "in der App deine Einstellungen für Erinnerungen (welche an sind und zu welchen Uhrzeiten) – auch mit Konto nur auf diesem Gerät",
      "plant FoodTracker die Benachrichtigungen der nächsten Tage beim Betriebssystem deines Handys",
      "an keinen Server und über keinen Push-Dienst",
      "auf dem Sperrbildschirm zu sehen",
    ]) {
      assert.ok(device.includes(expected), `fehlt in der App: ${expected}`);
      assert.ok(md.includes(expected), `fehlt im Entwurf: ${expected}`);
    }
  });

  it("nennt das Gewicht in B5 als Gesundheitsdatum – auf dem Server nur mit Konto und der Fassung, die es nennt (V5.6 Teil 3)", () => {
    const text = b5().join("\n");
    for (const expected of [
      "beim Gewicht, das du im Profil einträgst, den Wert in kg",
      "Dein Gewicht ist ein Gesundheitsdatum",
      "nur an, wenn du angemeldet bist und der Fassung dieses Texts zugestimmt hast, die es nennt",
      "Ohne Konto bleibt es auf deinem Gerät, auch wenn dein übriges Tagebuch gesichert wird",
      "was du isst und wiegst, kann etwas über deine Gesundheit verraten",
    ]) {
      assert.ok(text.includes(expected), `fehlt: ${expected}`);
    }
  });

  it("sagt, dass FoodTracker bei einem geänderten Text neu fragt und was „Nein“ dann bewirkt (V5.6 Teil 3)", () => {
    const text = b5().join("\n");
    assert.ok(text.includes("fragt FoodTracker dich neu; bis zu deiner Antwort pausiert die Sicherung"), text);
    assert.ok(text.includes(`„${de.diaryConsent.decline}“ schaltet sie dann aus`), text);
  });

  it("sagt in „Kurz gesagt“, dass das Tagebuch nur mit Einwilligung auf den Server geht", () => {
    const summary = datenschutz({ withServer: true }, COMPLETE).find((s) => s.title === "Kurz gesagt")?.blocks.join("\n") ?? "";
    assert.ok(summary.includes("Dein Ernährungstagebuch sichert FoodTracker nur mit deiner Einwilligung auf dem Server (B5)"), summary);
  });

  it("steht genauso im Entwurf docs/recht/datenschutz.md", () => {
    const flat = (text: string) => text.replace(/\s+/g, " ").trim();
    const md = flat(readFileSync(join(__dirname, "../../docs/recht/datenschutz.md"), "utf8"));
    for (const block of b5()) assert.ok(md.includes(flat(block)), `nicht im Entwurf: ${block.slice(0, 120)} …`);
  });
});

describe("Abgleich mit dem Konto (B6, Backlog V0.2 Teil 3b)", () => {
  const B6 = "B6. Plan, Einkaufsliste, Vorrat, eigene Rezepte, Fotos und Essgewohnheiten (mit Konto)";
  const b6 = () => datenschutz({ withServer: true }, COMPLETE).find((s) => s.title === B6)?.blocks ?? [];

  it("fragt vorher – Rechtsgrundlage ist die ausdrückliche Einwilligung (Benjamins Antwort 1 vom 10.12.2026)", () => {
    const text = b6().join("\n");
    assert.ok(!text.includes("[["), text);
    assert.ok(de.syncConsent.accept.endsWith("Ja, abgleichen"), de.syncConsent.accept);
    for (const expected of [
      "Bist du angemeldet und stimmst du zu",
      "Nach der Anmeldung fragt FoodTracker dich danach",
      `„${de.syncConsent.accept.replace(/^\S+ /, "")}“`,
      "ohne deine Zustimmung bleiben sie auf deinem Gerät",
      "Deine Antwort gilt für dein Konto",
      "Rechtsgrundlage: deine ausdrückliche Einwilligung (Art. 6 Abs. 1 lit. a und Art. 9 Abs. 2 lit. a DSGVO)",
      "Unverträglichkeiten und Körperdaten sind Gesundheitsdaten",
      "Art. 7 Abs. 3 DSGVO",
      "wie in B5 beschrieben (Art: Abgleich mit dem Konto)",
    ]) {
      assert.ok(text.includes(expected), `fehlt: ${expected}`);
    }
    assert.ok(!text.includes("heute beginnt er noch mit der Anmeldung"), "beginnt nicht mehr ohne Nachfrage");
  });

  it("sagt mit den Wörtern der App, wie man den Abgleich ausschaltet und was der Server dann löscht", () => {
    const text = b6().join("\n");
    for (const expected of [
      `„${de.syncConsent.switchOff}“`,
      "der Server löscht dann alles, was er davon zu deinem Konto gespeichert hat, samt der Bilddateien",
      "für alle deine Geräte",
      // V0.2 Teil 3c: Der Server nimmt den Abgleich nur mit Einwilligung an – auch ein anderes Gerät, das gerade hochlädt
      // oder vom Widerruf noch nichts weiß, legt danach nichts wieder an.
      "auch was ein anderes Gerät gerade noch hochlädt",
      "danach nimmt er von keinem deiner Geräte mehr etwas an, bis du wieder zustimmst",
      "den Zählerstand des Abgleichs",
      "Auf deinen Geräten bleibt alles erhalten",
      "Speicherdauer: bis du den Abgleich ausschaltest, spätestens bis du dein Konto löschst",
    ]) {
      assert.ok(text.includes(expected), `fehlt: ${expected}`);
    }
  });

  it("sagt in „Kurz gesagt“, dass der Abgleich nur mit Einwilligung läuft und sich ausschalten lässt", () => {
    const summary = datenschutz({ withServer: true }, COMPLETE).find((s) => s.title === "Kurz gesagt")?.blocks.join("\n") ?? "";
    assert.ok(summary.includes("nur mit deiner Einwilligung (B2, B6)"), summary);
    assert.ok(summary.includes("Im Profil kannst du den Abgleich ausschalten"), summary);
  });

  it("steht genauso im Entwurf docs/recht/datenschutz.md", () => {
    const flat = (text: string) => text.replace(/\s+/g, " ").trim();
    const md = flat(readFileSync(join(__dirname, "../../docs/recht/datenschutz.md"), "utf8"));
    for (const block of b6()) assert.ok(md.includes(flat(block)), `nicht im Entwurf: ${block.slice(0, 120)} …`);
    const summary = datenschutz({ withServer: true }, COMPLETE).find((s) => s.title === "Kurz gesagt")?.blocks ?? [];
    const line = summary.find((b) => b.includes("(B2, B6)"));
    assert.ok(line && md.includes(flat(line)), `„Kurz gesagt“ nicht im Entwurf: ${line}`);
  });
});

describe("Haushalt (B8, Backlog V5.8 Teil 3b)", () => {
  const B8 = "B8. Haushalt (mit Konto)";
  const b8 = () => datenschutz({ withServer: true }, COMPLETE).find((s) => s.title === B8)?.blocks ?? [];
  const flat = (text: string) => text.replace(/\s+/g, " ").trim();

  it("sagt, was geteilt wird und was persönlich bleibt – mit den Wörtern der App", () => {
    const text = b8().join("\n");
    assert.ok(text.length > 0, "B8 fehlt");
    assert.ok(!text.includes("[["), text);
    for (const expected of [
      `👤 ${de.profile.title} → 🏠 ${de.household.title}`,
      "Plan",
      "Vorrat",
      "„Zusätzlich“",
      "Tagebuch, Gewicht und Essgewohnheiten bleiben bei deinem Konto",
      "alle Mitglieder können sie sehen und ändern",
    ]) {
      assert.ok(text.includes(expected), `fehlt: ${expected}`);
    }
  });

  it("sagt, dass eigene und importierte Rezepte des gemeinsamen Plans ohne Foto mitfahren (V5.8 Teil 4b) – wie die Karte", () => {
    const text = b8().join("\n");
    assert.ok(text.includes("Nutzt der gemeinsame Plan eigene oder importierte Rezepte, fahren sie ohne Foto im Plan mit"), text);
    assert.match(de.household.personal, /eigenen Rezepte .* im gemeinsamen Plan .* ohne Foto/);
  });

  it("sagt, wer was sieht: Name, Rolle und seit wann – keine E-Mail-Adressen", () => {
    const text = b8().join("\n");
    for (const expected of ["den Namen des Kontos", "die Rolle", "seit wann", "keine E-Mail-Adressen"]) assert.ok(text.includes(expected), `fehlt: ${expected}`);
  });

  it("erklärt die Einladung: Code und Link, nur die Prüfsumme auf dem Server, 7 Tage, einmal", () => {
    const text = b8().join("\n");
    for (const expected of ["Code", "Link zum Beitreten", "nur eine Prüfsumme", "7 Tage", "für eine Person", "Der Link enthält nur den Code"]) {
      assert.ok(text.includes(expected), `fehlt: ${expected}`);
    }
  });

  it("erklärt „Mitnehmen“ und „Ersetzen“ so, wie die Knöpfe heißen", () => {
    const text = b8().join("\n");
    for (const expected of [`„${de.household.modeBring}“`, `„${de.household.modeReplace}“`, "löscht der Server deine bisherigen"]) {
      assert.ok(text.includes(expected), `fehlt: ${expected}`);
    }
  });

  it("sagt, was beim Gehen, Entfernen, Widerruf und Löschen des Kontos bleibt (server/src/sync/household.ts)", () => {
    const text = b8().join("\n");
    for (const expected of [
      "bekommst du eine Kopie des gemeinsamen Stands in dein Konto",
      "was du beigetragen hast, bleibt für die anderen im Haushalt",
      `„${de.syncConsent.switchOff}“`,
      `„${de.account.delete.replace(/^\S+ /, "")}“`,
      "ohne Kopie",
      "Geht das letzte Mitglied, löscht der Server den Haushalt samt seinen Daten",
    ]) {
      assert.ok(text.includes(expected), `fehlt: ${expected}`);
    }
  });

  it("nennt Rechtsgrundlage, Speicherdauer und den Export", () => {
    const text = b8().join("\n");
    for (const expected of ["Rechtsgrundlage", "(B6)", "Speicherdauer", `„${de.account.exportData.replace(/^\S+ /, "")}“`, "die Zahl der Mitglieder", "den gemeinsamen Stand"]) {
      assert.ok(text.includes(expected), `fehlt: ${expected}`);
    }
  });

  it("steht nur mit Server in der Erklärung und in „Kurz gesagt“", () => {
    assert.equal(datenschutz({ withServer: false }, COMPLETE).some((s) => s.title.startsWith("B8.")), false);
    const summary = datenschutz({ withServer: true }, COMPLETE).find((s) => s.title === "Kurz gesagt")?.blocks ?? [];
    assert.ok(summary.some((b) => b.includes("Haushalt") && b.includes("(B8)")), summary.join("\n"));
  });

  it("steht genauso im Entwurf docs/recht/datenschutz.md", () => {
    const md = flat(readFileSync(join(__dirname, "../../docs/recht/datenschutz.md"), "utf8"));
    assert.ok(md.includes(`### ${B8}`), "Überschrift fehlt im Entwurf");
    for (const block of b8()) assert.ok(md.includes(flat(block)), `nicht im Entwurf: ${block.slice(0, 120)} …`);
    const summary = datenschutz({ withServer: true }, COMPLETE).find((s) => s.title === "Kurz gesagt")?.blocks ?? [];
    const line = summary.find((b) => b.includes("(B8)"));
    assert.ok(line && md.includes(flat(line)), `„Kurz gesagt“ nicht im Entwurf: ${line}`);
  });
});

describe("Speicherdauer in B4 (Community, Fotos, Bewertungen und Meldungen, Backlog V0.1 Teil 2b)", () => {
  const b4 = () =>
    datenschutz({ withServer: true }, COMPLETE).find((s) => s.title === "B4. Community, Fotos, Bewertungen und Meldungen")?.blocks ?? [];

  it("nennt die Fristen aus Benjamins Antwort 3 vom 10.12.2026 statt des Platzhalters", () => {
    const text = b4().join("\n");
    assert.ok(!text.includes("[["), text);
    for (const expected of [
      "Speicherdauer: Fotos, geteilte Rezepte, Favoriten und Sterne, bis du sie oder dein Konto löschst (B2)",
      "Meldungen höchstens 12 Monate",
      "ein Admin kann sie vorher als erledigt löschen",
    ]) {
      assert.ok(text.includes(expected), `fehlt: ${expected}`);
    }
  });

  it("sagt mit den Wörtern der App, wie man Sterne und Favoriten zurücknimmt – ohne Konto nur am selben Gerät", () => {
    const text = b4().join("\n");
    for (const expected of [`„${de.feedback.removeRating}“`, `„${de.recipes.unfavorite}“`, "Ohne Konto geht das nur auf dem Gerät bzw. im Browser"]) {
      assert.ok(text.includes(expected), `fehlt: ${expected}`);
    }
  });

  it("sagt, dass Rezepte teilen und öffentliche Fotos nur mit Konto gehen – mit dessen Namen (Backlog V0.3 Teil 2)", () => {
    const text = b4().join("\n");
    for (const expected of [
      "Rezepte teilen und öffentliche Fotos gehen nur mit Konto (B2)",
      "von jedem deiner Geräte aus wieder löschen",
      "Was ein Gerät früher ohne Konto geteilt hat",
      "Geteilte Rezepte sind für alle sichtbar, mit dem Namen deines Kontos",
      "Öffentliche Fotos (verkleinert) erscheinen mit dem Namen deines Kontos",
    ]) {
      assert.ok(text.includes(expected), `fehlt: ${expected}`);
    }
    // Der Server nimmt mit Konto dessen Namen, nicht den Anzeigenamen aus dem Profil.
    assert.ok(!text.includes("Anzeigenamen"), text);
    const summary = datenschutz({ withServer: true }, COMPLETE).find((s) => s.title === "Kurz gesagt")?.blocks.join("\n") ?? "";
    assert.ok(summary.includes("geteilte Rezepte und öffentliche Fotos (nur mit Konto)"), summary);
  });

  it("steht genauso im Entwurf docs/recht/datenschutz.md", () => {
    const flat = (text: string) => text.replace(/\s+/g, " ").trim();
    const md = flat(readFileSync(join(__dirname, "../../docs/recht/datenschutz.md"), "utf8"));
    for (const block of b4()) assert.ok(md.includes(flat(block)), `nicht im Entwurf: ${block.slice(0, 120)} …`);
    const summary = datenschutz({ withServer: true }, COMPLETE).find((s) => s.title === "Kurz gesagt")?.blocks ?? [];
    const line = summary.find((b) => b.includes("(B4)"));
    assert.ok(line && md.includes(flat(line)), `„Kurz gesagt“ nicht im Entwurf: ${line}`);
  });
});

describe("Einwilligung in die KI-Funktionen (B3, Backlog V0.2 Teil 4)", () => {
  const flat = (text: string) => text.replace(/\s+/g, " ").trim();
  const b3 = (ki: Betrieb["ki"]) =>
    datenschutz({ withServer: true }, COMPLETE, { weg: "b", ki, mail: "brevo" }).find((s) => s.title === "B3. KI-Funktionen")?.blocks ?? [];

  it("sagt, dass der Server Zustimmung und Widerruf nachweist und für wen die Antwort gilt – mit und ohne Konto", () => {
    for (const ki of ["claude", "ollama", "ollama-laptop"] as const) {
      const text = b3(ki).join("\n");
      for (const expected of [
        "Deine Zustimmung und jeden Widerruf weist der Server nach, wie in B5 beschrieben (Art: KI-Funktionen)",
        "Bist du angemeldet, gilt deine Antwort für dein Konto",
        "auf deinen anderen Geräten fragt FoodTracker dann nicht noch einmal",
        "wer sich mit einem anderen Konto anmeldet, wird selbst gefragt",
        "Ohne Konto gilt sie für dieses Gerät; meldest du dich an, kommt sie wie in B2 beschrieben in dein Konto",
        `„${de.aiConsent.revoke}“`,
      ]) {
        assert.ok(text.includes(expected), `${ki}: fehlt ${expected}`);
      }
    }
  });

  it("ohne KI: sagt, dass nichts an eine KI geht, eine Zustimmung aber trotzdem nachgewiesen wird", () => {
    const text = b3("keine").join("\n");
    assert.ok(text.includes("nichts an eine KI"), text);
    assert.ok(text.includes("speichert der Server nur deine Antwort zum Nachweis, wie in B5 beschrieben (Art: KI-Funktionen)"), text);
  });

  it("nennt in B2 die Einwilligungen zu KI-Funktionen und Tagebuch, die beim Anmelden ins Konto kommen", () => {
    const b2 = datenschutz({ withServer: true }, COMPLETE).find((s) => s.title.startsWith("B2."))?.blocks.join("\n") ?? "";
    assert.ok(b2.includes("Favoriten und Meldungen (B4) sowie deine Einwilligungen (B3, B5)"), b2);
  });

  it("steht genauso im Entwurf docs/recht/datenschutz.md", () => {
    const md = flat(readFileSync(join(__dirname, "../../docs/recht/datenschutz.md"), "utf8"));
    const common = b3("claude").filter((b) => b.startsWith("Rechtsgrundlage: deine Einwilligung"));
    assert.equal(common.length, 1);
    const b2 = datenschutz({ withServer: true }, COMPLETE).find((s) => s.title.startsWith("B2."))?.blocks ?? [];
    for (const block of [...common, ...b3("keine"), ...b2.filter((b) => b.includes("(B3, B5)"))]) {
      assert.ok(md.includes(flat(block)), `nicht im Entwurf: ${block.slice(0, 120)} …`);
    }
  });
});

describe("Nutzerverzeichnis nur mit Zustimmung (B2, Backlog V0.2 Teil 5)", () => {
  const flat = (text: string) => text.replace(/\s+/g, " ").trim();
  const b2 = () => datenschutz({ withServer: true }, COMPLETE).find((s) => s.title.startsWith("B2."))?.blocks ?? [];

  it("sagt, dass nur im Verzeichnis steht, wer zustimmt – voreingestellt aus, jederzeit wieder heraus", () => {
    const text = b2().join("\n");
    for (const expected of [
      "Ins Nutzerverzeichnis kommst du nur, wenn du zustimmst",
      "voreingestellt ist es aus",
      "nicht deine E-Mail-Adresse",
      "nimmst du dich jederzeit wieder heraus",
      "deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO)",
      "wie in B5 beschrieben (Art: Nutzerverzeichnis)",
      "Admins sehen im Admin-Bereich alle Konten",
    ]) {
      assert.ok(text.includes(expected), `${expected}\n${text}`);
    }
    assert.ok(!text.includes("Im Nutzerverzeichnis sehen andere angemeldete Nutzer:innen deinen Namen"), "stand früher ohne Zustimmung drin");
  });

  it("nennt die Einwilligung auch in der Rechtsgrundlage von B2", () => {
    const basis = b2().find((b) => b.startsWith("Rechtsgrundlage:")) ?? "";
    assert.ok(basis.includes("für den Eintrag im Nutzerverzeichnis deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO)"), basis);
  });

  it("steht genauso im Entwurf docs/recht/datenschutz.md", () => {
    const md = flat(readFileSync(join(__dirname, "../../docs/recht/datenschutz.md"), "utf8"));
    const blocks = b2().filter((b) => b.includes("Nutzerverzeichnis"));
    assert.equal(blocks.length, 2);
    for (const block of blocks) assert.ok(md.includes(flat(block)), `nicht im Entwurf: ${block.slice(0, 120)} …`);
  });
});

describe("Betrieb des Servers (Teil B: Kurz gesagt, B1 und B3)", () => {
  const sections = (betrieb: Betrieb) => datenschutz({ withServer: true }, COMPLETE, betrieb);
  const section = (betrieb: Betrieb, title: string) => {
    const found = sections(betrieb).find((s) => s.title === title);
    assert.ok(found, `Abschnitt ${title}`);
    return found.blocks.join("\n");
  };
  const missingLabels = (betrieb: Betrieb) => missingLegalInfo({ withServer: true }, COMPLETE, betrieb).map((p) => `${p.type}: ${p.label}`);

  it("folgt Benjamins Antworten vom 10.12.2026: Weg b (Render mit Neon), ohne KI, E-Mails über Brevo", () => {
    assert.deepEqual(BETRIEB, { weg: "b", ki: "keine", mail: "brevo" });
    // Mit den echten Einstellungen fragt Teil B weder nach Weg, KI und Mail-Dienst noch nach Neon, dem Protokoll bei
    // Render oder der Verantwortung für das Anmeldefenster von Google – das hat Benjamin am 10.12.2026 beantwortet.
    const missing = missingLegalInfo({ withServer: true }, COMPLETE).map((p) => `${p.type}: ${p.label}`);
    for (const answered of [/Weg des Servers|KI des Servers/, /Neon/, /Render/, /Mail-Dienst/, /Google/]) {
      assert.ok(!missing.some((m) => answered.test(m)), `${answered}:\n${missing.join("\n")}`);
    }
    const text = allText(datenschutz({ withServer: true }, COMPLETE));
    assert.ok(text.includes("Der Server läuft bei Render") && text.includes("Brevo SAS"), "Render und Brevo");
    assert.ok(text.includes("Dieser Server bietet keine KI-Funktionen an"), "ohne KI");
    assert.ok(!text.includes("Cloudflare Tunnel"), "ohne KI vom Laptop kein Tunnel");
  });

  it("haben danach keinen Platzhalter mehr, auch nicht oben in Teil B (Schluss von V0.2)", () => {
    // Die Speicherfristen in B4 und B5 stehen seit V0.1 Teil 2b, seit Teil 3 gibt es keinen Abschnitt zum Lieferdienst
    // mehr, seit V0.2 Teil 2 fragt die App vor der Sicherung des Tagebuchs (B5), seit Teil 3b vor dem Abgleich (B6).
    // Zum Schluss von V0.2 (18.12.2026) ist auch der Hinweis oben in Teil B („bis dahin nur zum Testen“) entfallen.
    const sections = datenschutz({ withServer: true }, COMPLETE);
    const open = sections.filter((s) => s.blocks.some((b) => b.includes("[["))).map((s) => s.title);
    assert.deepEqual(open, []);
    assert.deepEqual(missingLegalInfo({ withServer: true }, COMPLETE), []);
    assert.ok(sections.some((s) => s.title === "Teil B – Funktionen mit Server"), "Teil B bleibt mit Überschrift");
    assert.ok(!/nur zum Testen|noch nicht aktiv/.test(allText(sections)), "kein Hinweis auf einen Testbetrieb");
  });

  it("hat ohne echten Lieferdienst keinen Abschnitt dazu und zählt Teil B ohne Lücke (Antwort 5 vom 10.12.2026)", () => {
    // „Liefern lassen“ gibt es nur mit einem echten Anbieter (Backlog V0.1 Teil 3) – den gibt es noch nicht.
    for (const betrieb of VARIANTEN) {
      const all = sections(betrieb);
      const partB = all.slice(all.findIndex((s) => s.title === "Teil B – Funktionen mit Server") + 1).filter((s) => s.level === 3);
      assert.deepEqual(
        partB.map((s) => s.title.split(".")[0]),
        partB.map((_, i) => `B${i + 1}`),
        `${JSON.stringify(betrieb)}: ${partB.map((s) => s.title).join(" | ")}`,
      );
      assert.ok(partB.length >= 7, "B1 bis B7");
      assert.ok(!/Lieferdienst|liefern lassen|Bestellung/i.test(allText(all)), `${JSON.stringify(betrieb)}: nennt noch einen Lieferdienst`);
    }
  });
  const VARIANTEN: Betrieb[] = [
    OFFEN,
    { weg: "a", ki: "ollama" },
    { weg: "a", ki: "claude" },
    { weg: "a", ki: "keine" },
    { weg: "b", ki: "claude" },
    { weg: "b", ki: "ollama-laptop" },
    { weg: "b", ki: "keine" },
  ];

  it("fragt nach Weg und KI, solange nichts entschieden ist – mit Platzhaltern statt Angaben zu Diensten", () => {
    const missing = missingLabels(OFFEN);
    assert.ok(missing.some((m) => m.startsWith("ENTSCHEIDUNG: Weg des Servers")), missing.join("\n"));
    assert.ok(missing.some((m) => m.startsWith("ENTSCHEIDUNG: KI des Servers")), missing.join("\n"));
    // Außerhalb der Platzhalter (die nennen die Möglichkeiten) noch kein Dienst.
    const text = allText(sections(OFFEN)).replace(/\[\[[^\]]*\]\]/g, "");
    for (const service of ["Render", "Neon", "Anthropic Ireland", "Cloudflare Tunnel"]) assert.ok(!text.includes(service), `nennt schon ${service}`);
  });

  it("Weg a: Laptop mit Cloudflare Tunnel, ohne Hoster, Render oder Neon", () => {
    const b1 = section({ weg: "a", ki: "ollama" }, "B1. Server");
    for (const expected of ["auf meinem eigenen Rechner", "Ein Hoster ist nicht beteiligt", "Cloudflare, Inc.", "endet bei Cloudflare", "samt Inhalt und deine IP-Adresse", "Fassung 6.4 vom 3. April 2026", "EU-U.S. Data Privacy Framework", "speichert sie nicht"]) {
      assert.ok(b1.includes(expected), `fehlt: ${expected}`);
    }
    assert.ok(!/Render|Neon/.test(b1));
    const missing = missingLabels({ weg: "a", ki: "ollama" });
    assert.ok(missing.some((m) => m.startsWith("PRÜFEN: Der Vertrag mit Cloudflare gilt nur mit einem Cloudflare-Konto")), "Vertrag mit Cloudflare prüfen");
    assert.ok(!missing.some((m) => /Weg des Servers|KI des Servers|Hoster|Objektspeicher|welche Daten|Frist$/.test(m)), missing.join("\n"));
    const b3 = section({ weg: "a", ki: "ollama" }, "B3. KI-Funktionen");
    assert.ok(b3.includes("auf demselben Rechner läuft wie der Server") && b3.includes("an keinen KI-Anbieter"));
    assert.ok(!b3.includes("Anthropic"));
  });

  it("Weg b: Render und Neon in Frankfurt, mit den Angaben aus deren Verträgen und dem Protokoll bei Render – ohne Prüfpunkte", () => {
    const b1 = section({ weg: "b", ki: "claude" }, "B1. Server");
    for (const expected of [
      "Render Services, Inc.",
      "Region Frankfurt am Main",
      "Neon, LLC, ein Unternehmen der Databricks, Inc.",
      "Art. 28 DSGVO",
      "hauptsächlich in den USA",
      "seit 6. Jänner 2025 zertifiziert",
      // Neon (Benjamins Antwort 7 vom 10.12.2026, nachgeprüft am 11.12.2026 auf den Seiten von Neon):
      "Vertragspartner für Neon ist die Databricks, Inc.",
      "Stand 14. Oktober 2026",
      "Master Cloud Services Agreement",
      "Standardvertragsklauseln",
      "Grafana Labs (USA)",
      // Protokoll bei Render (render.com/docs/logging): 7 Tage im Tarif Hobby, Zugriffsprotokolle erst ab Pro.
      "im Tarif Hobby 7 Tage",
      "erst ab dem Tarif Pro",
    ]) {
      assert.ok(b1.includes(expected), `fehlt: ${expected}`);
    }
    assert.ok(!b1.includes("Cloudflare Tunnel"), "ohne KI vom Laptop kein Tunnel");
    const missing = missingLabels({ weg: "b", ki: "claude" });
    assert.ok(!missing.some((m) => /Neon|Render|Cloudflare/.test(m)), missing.join("\n"));
  });

  it("Claude: Anthropic Ireland als Vertragspartner, Auftragsverarbeitungsvertrag und Standardvertragsklauseln – ohne Platzhalter", () => {
    const b3 = section({ weg: "b", ki: "claude" }, "B3. KI-Funktionen");
    for (const expected of ["an Claude, ein KI-Modell von Anthropic", "Anthropic Ireland, Limited", "Dublin 4, D04 TR29, Irland", "Stand 17. Juni 2025", "Stand 24. Februar 2025", "nicht zum Training", "Standardvertragsklauseln", "nach spätestens 30 Tagen gelöscht"]) {
      assert.ok(b3.includes(expected), `fehlt: ${expected}`);
    }
    assert.ok(!b3.includes("[["), "B3 mit Claude ohne Platzhalter");
    assert.ok(section({ weg: "a", ki: "claude" }, "B3. KI-Funktionen").includes("Anthropic Ireland, Limited"), "Claude auch bei Weg a");
  });

  it("Claude: B3 erklärt den Monatsdeckel – Zählung je Konto, ohne Konto zusammen, Löschung und Rechtsgrundlage; bei Ollama nicht", () => {
    const b3 = section({ weg: "b", ki: "claude" }, "B3. KI-Funktionen");
    for (const expected of [
      "Monatsdeckel",
      "je Konto",
      "ohne Geräte-Kennung oder IP-Adresse",
      "nach dem Ende des Folgemonats",
      "mit deinem Konto sofort",
      "„Meine Daten exportieren“",
      "Art. 6 Abs. 1 lit. f DSGVO",
    ]) {
      assert.ok(b3.includes(expected), `fehlt: ${expected}`);
    }
    for (const ki of ["ollama", "ollama-laptop"] as const) {
      assert.ok(!section({ weg: "b", ki }, "B3. KI-Funktionen").includes("Monatsdeckel"), `kein Monatsdeckel bei ${ki}`);
    }
  });

  it("KI vom Laptop: Render erreicht den Laptop über Cloudflare – ohne deine IP-Adresse, nur bei Weg b", () => {
    const relay: Betrieb = { weg: "b", ki: "ollama-laptop" };
    const b1 = section(relay, "B1. Server");
    assert.ok(b1.includes("Für die KI-Funktionen (B3) erreicht der Server meinen Rechner über Cloudflare Tunnel"));
    assert.ok(!b1.includes("deine IP-Adresse als"), "die Anfragen an den Laptop stellt der Server, nicht dein Gerät");
    assert.ok(section(relay, "B3. KI-Funktionen").includes("über den Server und Cloudflare Tunnel (B1) an ein KI-Modell (Ollama) auf meinem eigenen Rechner"));
    assert.ok(section(relay, "Kurz gesagt").includes("über Cloudflare erreicht"));
    assert.ok(missingLabels(relay).some((m) => m.startsWith("PRÜFEN: Der Vertrag mit Cloudflare")));
    // Bei Weg a ist der Laptop der Server selbst – „KI vom Laptop“ passt dort nicht.
    assert.ok(missingLabels({ weg: "a", ki: "ollama-laptop" }).some((m) => m.startsWith("ENTSCHEIDUNG: „KI vom Laptop“ gibt es nur bei Weg b")));
  });

  it("ohne KI: B3 sagt, dass nichts an eine KI geht", () => {
    for (const weg of ["a", "b"] as const) {
      const b3 = section({ weg, ki: "keine" }, "B3. KI-Funktionen");
      assert.ok(b3.includes("keine KI-Funktionen") && b3.includes("nichts an eine KI"));
      assert.ok(!b3.includes("Rechtsgrundlage"), "ohne KI keine Einwilligung");
      assert.ok(section({ weg, ki: "keine" }, "Kurz gesagt").includes("Dieser Server hat keine KI-Funktionen"));
    }
  });

  it("„Kurz gesagt“ mit Server nennt Sicherung, Abgleich, Einwilligung und Betrieb statt „bleibt auf deinem Gerät“", () => {
    for (const betrieb of VARIANTEN) {
      const summary = section(betrieb, "Kurz gesagt");
      assert.ok(!summary.includes("Ich bekomme diese Daten nicht"), JSON.stringify(betrieb));
      assert.ok(!summary.includes("„Kurz gesagt“ nicht mehr ganz"), "alter Prüfpunkt ist erledigt");
      for (const expected of ["(B5)", "(B2, B6)", "(B1)", "(B3)", "keine Cookies", "(Abschnitt 3)", "(Abschnitt 4)"]) {
        assert.ok(summary.includes(expected), `${JSON.stringify(betrieb)}: fehlt ${expected}`);
      }
    }
    assert.ok(section({ weg: "a", ki: "ollama" }, "Kurz gesagt").includes("auf meinem eigenen Rechner"));
    assert.ok(section({ weg: "b", ki: "claude" }, "Kurz gesagt").includes("bei Render") && section({ weg: "b", ki: "claude" }, "Kurz gesagt").includes("an Claude von Anthropic"));
    // Ohne Server bleibt „Kurz gesagt“ wie in Teil A.
    const withoutServer = datenschutz({ withServer: false }, COMPLETE, { weg: "b", ki: "claude" }).find((s) => s.title === "Kurz gesagt");
    assert.ok(withoutServer?.blocks.some((b) => b.includes("Ich bekomme diese Daten nicht")));
    assert.ok(!withoutServer?.blocks.some((b) => b.includes("Render")));
  });

  it("verlinken die Verträge der Dienste (zum Nachlesen der Garantien, Art. 13 Abs. 1 lit. f DSGVO)", () => {
    const links = (betrieb: Betrieb) =>
      sections(betrieb)
        .flatMap((s) => s.blocks)
        .flatMap((b) => parseInline(b))
        .flatMap((seg) => (seg.kind === "link" ? [seg.url] : []));
    assert.ok(links({ weg: "a", ki: "ollama" }).includes("https://www.cloudflare.com/cloudflare-customer-dpa/"));
    assert.ok(links({ weg: "b", ki: "claude" }).includes("https://render.com/dpa"));
    assert.ok(links({ weg: "b", ki: "claude" }).includes("https://www.databricks.com/legal/dpa"));
    assert.ok(links({ weg: "b", ki: "claude" }).includes("https://www.databricks.com/legal/databricks-subprocessors"));
    assert.ok(links({ weg: "b", ki: "claude" }).includes("https://www.anthropic.com/legal/data-processing-addendum"));
    assert.ok(links({ weg: "b", ki: "keine", mail: "brevo" }).includes("https://www.brevo.com/legal/termsofuse/#appendix-3-data-processing-agreement-dpa"));
    assert.ok(!links({ weg: "b", ki: "keine" }).some((url) => url.includes("brevo")), "Brevo nur mit mail: brevo");
  });

  it("haben in jeder Variante eindeutige Überschriften und keine leeren Platzhalter", () => {
    for (const betrieb of VARIANTEN) {
      const all = [...impressum(COMPLETE), ...sections(betrieb)];
      const titles = all.map((s) => s.title);
      assert.equal(new Set(titles).size, titles.length);
      assert.ok(!/undefined|\{\w+\}|\[\[\s*\]\]/.test(allText(all)), JSON.stringify(betrieb));
    }
  });

  it("stimmen mit dem Entwurf in docs/recht/datenschutz.md überein (B1 und B3 je Weg und KI)", () => {
    const flat = (text: string) => text.replace(/\s+/g, " ").trim();
    const md = flat(readFileSync(join(__dirname, "../../docs/recht/datenschutz.md"), "utf8"));
    // Nur, was je nach Weg und KI anders ist: alles, was die noch offene Fassung nicht auch hat.
    const blocksOf = (betrieb: Betrieb, title: string) => sections(betrieb).find((s) => s.title === title)?.blocks ?? [];
    const specific = (betrieb: Betrieb, title: string) => blocksOf(betrieb, title).filter((b) => !blocksOf(OFFEN, title).includes(b));
    const blocks = [
      ...specific({ weg: "a", ki: "ollama" }, "B1. Server"),
      ...specific({ weg: "b", ki: "claude" }, "B1. Server"),
      ...specific({ weg: "b", ki: "claude" }, "B3. KI-Funktionen"),
      ...specific({ weg: "a", ki: "ollama" }, "B3. KI-Funktionen"),
      ...specific({ weg: "b", ki: "ollama-laptop" }, "B3. KI-Funktionen"),
      ...specific({ weg: "a", ki: "keine" }, "B3. KI-Funktionen"),
    ];
    assert.ok(blocks.length >= 12, `nur ${blocks.length} Absätze verglichen`);
    for (const block of blocks) {
      // Einleitungen stehen im Entwurf in Anführungszeichen, sonst wörtlich.
      assert.ok(md.includes(flat(block)), `nicht im Entwurf: ${block.slice(0, 120)} …`);
    }
  });
});
