import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AI_CONSENT_HEADER as SERVER_HEADER,
  AI_CONSENT_VERSION as SERVER_VERSION,
  VIDEO_IMPORT_CONSENT_VERSION as SERVER_VIDEO_VERSION,
  hasAiConsent as serverHasAiConsent,
} from "../../server/src/ai/consent";
import { DICTIONARIES } from "../src/i18n";
import {
  AI_CONSENT_HEADER,
  AI_CONSENT_VERSION,
  AI_FEATURES,
  AI_FEATURE_TEXT,
  DEFAULT_AI_CONSENT,
  adoptAiConsent,
  aiConsentHeaders,
  aiConsentStatus,
  aiConsentToRecord,
  aiConsentVersion,
  answerAiConsent,
  fromServerAiConsent,
  readAiConsent,
  type AiConsent,
} from "../src/lib/aiConsent";
import { withdrawOnServer } from "../src/lib/consent";

// Einwilligung in die KI-Funktionen (Datenschutzerklärung B3). Seit V0.2 Teil 4 gilt die Antwort je Besitzer – mit
// Konto für das Konto („user:<id>“), ohne Konto für das Gerät („device:<Geräte-Kennung>“) – und der Server weist sie
// nach (PUT/DELETE /api/consents/ai, server/src/consent/store.ts). Nach der Anmeldung gilt die des Kontos: Wer sich mit
// einem anderen Konto anmeldet, wird gefragt.

const DEVICE = "device:e2e-geraet-0001";
const ACCOUNT = "user:42";
const OTHER = "user:43";
const at = (iso: string) => new Date(iso);

describe("Einwilligung in die KI-Funktionen je Besitzer", () => {
  it("ist ohne Angabe „noch nicht gefragt“ – ohne Zustimmung geht keine KI-Anfrage", () => {
    assert.deepEqual(DEFAULT_AI_CONSENT, { on: false, version: null, at: null, owner: null });
    assert.equal(aiConsentStatus(DEFAULT_AI_CONSENT, DEVICE), "unasked");
    assert.equal(aiConsentVersion(DEFAULT_AI_CONSENT, DEVICE), null);
  });

  it("„Einverstanden“ gilt mit der aktuellen Fassung für diesen Besitzer – ein anderes Konto wird gefragt", () => {
    const yes = answerAiConsent(true, ACCOUNT, at("2026-12-17T13:30:00Z"));
    assert.deepEqual(yes, { on: true, version: AI_CONSENT_VERSION, at: "2026-12-17T13:30:00.000Z", owner: ACCOUNT });
    assert.equal(aiConsentStatus(yes, ACCOUNT), "on");
    assert.equal(aiConsentVersion(yes, ACCOUNT), AI_CONSENT_VERSION);
    // Jemand anderes meldet sich auf diesem Gerät an bzw. abgemeldet gilt die Antwort des Kontos nicht.
    assert.equal(aiConsentStatus(yes, OTHER), "unasked");
    assert.equal(aiConsentStatus(yes, DEVICE), "unasked");
    assert.equal(aiConsentVersion(yes, OTHER), null);
  });

  it("„Erlaubnis widerrufen“ gilt für diesen Besitzer; vor der nächsten KI-Funktion fragt die App wieder", () => {
    const no = answerAiConsent(false, DEVICE, at("2026-12-17T13:35:00Z"));
    assert.deepEqual(no, { on: false, version: null, at: "2026-12-17T13:35:00.000Z", owner: DEVICE });
    assert.equal(aiConsentStatus(no, DEVICE), "off");
    assert.equal(aiConsentVersion(no, DEVICE), null);
  });

  it("fragt neu, wenn sich wesentlich ändert, was an wen geht (neue Fassung)", () => {
    const yes = answerAiConsent(true, DEVICE);
    assert.equal(aiConsentStatus(yes, DEVICE, AI_CONSENT_VERSION + 1), "unasked");
    // Wer nur Fassung 2 zugestimmt hat, wird vor der nächsten KI-Funktion neu gefragt.
    const older: AiConsent = { on: true, version: 2, at: "2026-11-27T10:00:00.000Z", owner: DEVICE };
    assert.equal(aiConsentStatus(older, DEVICE), "unasked");
    assert.equal(aiConsentVersion(older, DEVICE), null);
  });
});

describe("Gespeicherte Einwilligung in die KI-Funktionen lesen", () => {
  it("liest, was die App speichert", () => {
    const yes: AiConsent = { on: true, version: 3, at: "2026-12-17T13:30:00.000Z", owner: ACCOUNT };
    const no: AiConsent = { on: false, version: null, at: "2026-12-17T13:35:00.000Z", owner: DEVICE };
    assert.deepEqual(readAiConsent(yes), yes);
    assert.deepEqual(readAiConsent({ ...yes, extra: "weg" }), yes);
    assert.deepEqual(readAiConsent(no), no);
  });

  it("übernimmt eine Zustimmung von vor V0.2 Teil 4 (galt für das ganze Gerät) ohne Besitzer", () => {
    assert.deepEqual(readAiConsent({ version: 3, at: "2026-12-04T09:00:00.000Z" }), { on: true, version: 3, at: "2026-12-04T09:00:00.000Z", owner: null });
    assert.deepEqual(readAiConsent({ version: 2, at: "2026-11-27T10:00:00.000Z" }), { on: true, version: 2, at: "2026-11-27T10:00:00.000Z", owner: null });
  });

  it("gilt bei fehlendem oder unlesbarem Wert als „noch nicht gefragt“ – dann fragt die App lieber noch einmal", () => {
    const time = "2026-12-17T13:30:00.000Z";
    for (const raw of [
      undefined,
      null,
      true,
      "1",
      1,
      [],
      {},
      { version: 1 },
      { at: time },
      { version: 0, at: time },
      { version: -1, at: time },
      { version: 1.5, at: time },
      { version: "1", at: time },
      { version: 1, at: "gestern" },
      { version: 1, at: 1764160200000 },
      { on: "ja", version: 3, at: time, owner: DEVICE },
      { on: true, version: 3, at: time },
      { on: true, version: 3, at: time, owner: "" },
      { on: true, version: 0, at: time, owner: DEVICE },
      { on: true, version: null, at: time, owner: DEVICE },
      { on: true, version: 3, at: "gestern", owner: DEVICE },
      { on: false, version: 3, at: time, owner: DEVICE },
      { on: false, version: null, at: null, owner: DEVICE },
    ]) {
      assert.deepEqual(readAiConsent(raw), DEFAULT_AI_CONSENT, JSON.stringify(raw));
    }
  });

  it("ordnet eine Zustimmung ohne Besitzer beim ersten Start dem zu, der dann angemeldet ist – sonst bleibt alles", () => {
    const legacy = readAiConsent({ version: 3, at: "2026-12-04T09:00:00.000Z" });
    assert.equal(aiConsentStatus(legacy, ACCOUNT), "unasked", "ohne Besitzer gilt sie für niemanden");
    const adopted = adoptAiConsent(legacy, ACCOUNT);
    assert.deepEqual(adopted, { on: true, version: 3, at: "2026-12-04T09:00:00.000Z", owner: ACCOUNT });
    assert.equal(aiConsentStatus(adopted, ACCOUNT), "on");
    // Danach gehört sie diesem Konto: abgemeldet bzw. mit einem anderen Konto fragt die App.
    assert.equal(aiConsentStatus(adoptAiConsent(adopted, DEVICE), DEVICE), "unasked");
    for (const answer of [DEFAULT_AI_CONSENT, answerAiConsent(true, DEVICE), answerAiConsent(false, DEVICE)]) {
      assert.equal(adoptAiConsent(answer, ACCOUNT), answer);
    }
  });
});

describe("Einwilligung in die KI-Funktionen auf dem Server (GET /api/consents)", () => {
  const given = { kind: "ai", action: "given" as const, version: AI_CONSENT_VERSION, at: "2026-12-17T12:00:00.000Z" };
  const withdrawn = { kind: "ai", action: "withdrawn" as const, version: AI_CONSENT_VERSION, at: "2026-12-17T14:00:00.000Z" };

  it("nach der Anmeldung gilt die des Kontos – eine Zustimmung auf einem anderen Gerät oder vor der Anmeldung (claim-device)", () => {
    const onDevice = answerAiConsent(true, DEVICE);
    assert.equal(aiConsentStatus(onDevice, ACCOUNT), "unasked");
    const fromAccount = fromServerAiConsent(onDevice, ACCOUNT, given);
    assert.deepEqual(fromAccount, { on: true, version: AI_CONSENT_VERSION, at: given.at, owner: ACCOUNT });
    assert.equal(aiConsentStatus(fromAccount, ACCOUNT), "on");
  });

  it("wer sich mit einem Konto ohne Zustimmung anmeldet, wird gefragt – auch wenn auf dem Gerät jemand zugestimmt hat", () => {
    const previous = answerAiConsent(true, OTHER);
    assert.equal(aiConsentStatus(fromServerAiConsent(previous, ACCOUNT, undefined), ACCOUNT), "unasked");
  });

  it("ein Widerruf auf einem anderen Gerät gilt auch hier", () => {
    const yes = answerAiConsent(true, ACCOUNT, at("2026-12-17T13:00:00Z"));
    const after = fromServerAiConsent(yes, ACCOUNT, withdrawn);
    assert.deepEqual(after, { on: false, version: null, at: withdrawn.at, owner: ACCOUNT });
    assert.equal(aiConsentStatus(after, ACCOUNT), "off");
  });

  it("eine Zustimmung zu einer älteren Fassung ändert nichts – die App fragt vor der nächsten KI-Funktion neu", () => {
    const older = { ...given, version: AI_CONSENT_VERSION - 1 };
    assert.equal(fromServerAiConsent(DEFAULT_AI_CONSENT, ACCOUNT, older), DEFAULT_AI_CONSENT);
  });

  it("weist eine Zustimmung, die der Server nicht kennt, einmal nachträglich nach (PUT /api/consents/ai)", () => {
    // Von vor V0.2 Teil 4 bzw. als ein älterer Server sie nicht speichern konnte: Der Server hat kein Ereignis.
    const yes = answerAiConsent(true, DEVICE);
    assert.equal(aiConsentToRecord(yes, DEVICE, undefined), AI_CONSENT_VERSION);
    // Kennt der Server eine Zustimmung oder einen Widerruf, gilt seins – nichts nachzutragen.
    assert.equal(aiConsentToRecord(yes, DEVICE, given), null);
    assert.equal(aiConsentToRecord(yes, DEVICE, withdrawn), null);
    // Ohne gültige Zustimmung dieses Besitzers auch nicht: kein Ja, ein anderes Konto, eine ältere Fassung.
    assert.equal(aiConsentToRecord(DEFAULT_AI_CONSENT, DEVICE, undefined), null);
    assert.equal(aiConsentToRecord(answerAiConsent(false, DEVICE), DEVICE, undefined), null);
    assert.equal(aiConsentToRecord(yes, ACCOUNT, undefined), null);
    assert.equal(aiConsentToRecord({ ...yes, version: AI_CONSENT_VERSION - 1 }, DEVICE, undefined), null);
  });

  it("widerruft auf dem Server; ein älterer Server ohne Einwilligungen (404) kann das nicht, andere Fehler gehen weiter", async () => {
    assert.equal(await withdrawOnServer(async () => {}), "deleted");
    assert.equal(await withdrawOnServer(() => Promise.reject(Object.assign(new Error("not_found"), { status: 404 }))), "unsupported");
    await assert.rejects(withdrawOnServer(() => Promise.reject(Object.assign(new Error("network"), { code: "network" }))), /network/);
  });
});

describe("Fassung im Header der KI-Anfragen", () => {
  it("schickt die Fassung nur mit gültiger Zustimmung mit", () => {
    assert.deepEqual(aiConsentHeaders(null), {});
    assert.deepEqual(aiConsentHeaders(undefined), {});
    assert.deepEqual(aiConsentHeaders(AI_CONSENT_VERSION - 1), {});
    assert.deepEqual(aiConsentHeaders(AI_CONSENT_VERSION), { [AI_CONSENT_HEADER]: String(AI_CONSENT_VERSION) });
    const yes = answerAiConsent(true, DEVICE);
    assert.deepEqual(aiConsentHeaders(aiConsentVersion(yes, DEVICE)), { [AI_CONSENT_HEADER]: String(AI_CONSENT_VERSION) });
    assert.deepEqual(aiConsentHeaders(aiConsentVersion(yes, ACCOUNT)), {});
  });

  it("passt zum Server: gleicher Header, die Fassung, die er für den Video-Import verlangt – er nimmt an, was die App schickt", () => {
    assert.equal(AI_CONSENT_HEADER, SERVER_HEADER);
    // Fassung 3 (04.12.2026) nennt den Ton beim Video-Import; der Server verlangt sie nur dafür und nimmt für die
    // übrigen KI-Funktionen weiter Fassung 2 an – ältere Apps funktionieren dort weiter.
    assert.equal(AI_CONSENT_VERSION, 3);
    assert.equal(AI_CONSENT_VERSION, SERVER_VIDEO_VERSION);
    assert.ok(AI_CONSENT_VERSION >= SERVER_VERSION);
    const header = aiConsentHeaders(AI_CONSENT_VERSION)[AI_CONSENT_HEADER];
    assert.equal(serverHasAiConsent(header), true);
    assert.equal(serverHasAiConsent(header, SERVER_VIDEO_VERSION), true);
    assert.equal(serverHasAiConsent(aiConsentHeaders(null)[AI_CONSENT_HEADER]), false);
  });
});

describe("Texte zur Einwilligung in die KI-Funktionen", () => {
  it("sagt für jede KI-Funktion in allen Sprachen, was an die KI geht, mit dem Hinweis zur Zustimmung eines Elternteils", () => {
    for (const [lang, dict] of Object.entries(DICTIONARIES)) {
      for (const feature of AI_FEATURES) {
        const key = AI_FEATURE_TEXT[feature].split(".")[1] as keyof typeof dict.aiConsent;
        assert.ok(dict.aiConsent[key].includes("FoodTracker"), `${lang}: ${feature}`);
      }
      // Kein Mindestalter, aber unter 14 bzw. bei Gesundheitsangaben unter 18 nur mit Zustimmung eines Elternteils.
      assert.ok(/14/.test(dict.aiConsent.parental) && /18/.test(dict.aiConsent.parental), `${lang}: Eltern-Hinweis`);
      assert.ok(dict.aiConsent.recipient.includes("Anthropic"), `${lang}: Empfänger`);
      // Fassung 3: Beim Video-Import geht der Ton an eine Spracherkennung (Whisper) – der Text muss es sagen.
      assert.ok(dict.aiConsent.sendsImport.includes("Whisper"), `${lang}: Video-Import mit Ton`);
    }
  });

  it("sagt im Profil, dass die Erlaubnis mit Konto auf allen Geräten gilt, und was ohne Verbindung beim Widerruf passiert", () => {
    for (const [lang, dict] of Object.entries(DICTIONARIES)) {
      for (const key of ["profileAccount", "revokeOffline", "revokeFailed"] as const) {
        assert.ok(dict.aiConsent[key].trim().length > 20, `${lang}: aiConsent.${key}`);
      }
    }
  });
});
