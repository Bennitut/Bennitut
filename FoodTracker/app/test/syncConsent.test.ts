import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { emptyDataSync, type DataSync } from "../src/lib/dataSync";
import {
  DEFAULT_SYNC_CONSENT,
  SYNC_CONSENT_VERSION,
  afterSyncConsentRequired,
  answerSyncConsent,
  forgetSyncMarks,
  fromServerSyncConsent,
  readSyncConsent,
  removeServerSync,
  showSyncQuestion,
  syncConsentStatus,
  type SyncConsent,
} from "../src/lib/syncConsent";

// Einwilligung vor dem Abgleich mit dem Konto (Backlog V0.2 Teil 3b; Benjamins Antwort 1 vom 10.12.2026: ausdrückliche
// Einwilligung, erst nach dem Ja, im Profil abschaltbar). Abgeglichen wird nur mit Konto; die Antwort gilt für dieses
// Konto – ein anderes Konto fragt neu, auf einem anderen Gerät gilt die Antwort des Kontos (GET /api/consents).

const ACCOUNT = "user:42";
const OTHER = "user:43";
const at = (iso: string) => new Date(iso);

describe("Antwort auf die Frage nach dem Abgleich", () => {
  it("ist ohne Angabe „noch nicht gefragt“ – ohne Ja gleicht die App nichts ab", () => {
    assert.deepEqual(DEFAULT_SYNC_CONSENT, { on: false, version: null, at: null, owner: null });
    assert.equal(syncConsentStatus(DEFAULT_SYNC_CONSENT, ACCOUNT), "unasked");
  });

  it("„Ja, abgleichen“ gilt mit der Fassung des Texts für dieses Konto", () => {
    const yes = answerSyncConsent(true, ACCOUNT, at("2026-12-12T05:00:00Z"));
    assert.deepEqual(yes, { on: true, version: SYNC_CONSENT_VERSION, at: "2026-12-12T05:00:00.000Z", owner: ACCOUNT });
    assert.equal(syncConsentStatus(yes, ACCOUNT), "on");
    // Ein anderes Konto auf diesem Gerät wird neu gefragt.
    assert.equal(syncConsentStatus(yes, OTHER), "unasked");
  });

  it("„Nein“ merkt sich die Antwort für dieses Konto – die Frage kommt nicht wieder", () => {
    const no = answerSyncConsent(false, ACCOUNT, at("2026-12-12T05:05:00Z"));
    assert.deepEqual(no, { on: false, version: null, at: "2026-12-12T05:05:00.000Z", owner: ACCOUNT });
    assert.equal(syncConsentStatus(no, ACCOUNT), "off");
    assert.equal(syncConsentStatus(no, OTHER), "unasked");
  });

  it("fragt neu, wenn sich der Text wesentlich ändert (neue Fassung)", () => {
    assert.equal(syncConsentStatus(answerSyncConsent(true, ACCOUNT), ACCOUNT, SYNC_CONSENT_VERSION + 1), "unasked");
  });
});

describe("Gespeicherte Antwort zum Abgleich lesen", () => {
  it("liest, was die App speichert", () => {
    const yes: SyncConsent = { on: true, version: 1, at: "2026-12-12T05:00:00.000Z", owner: ACCOUNT };
    const no: SyncConsent = { on: false, version: null, at: "2026-12-12T05:05:00.000Z", owner: ACCOUNT };
    assert.deepEqual(readSyncConsent(yes), yes);
    assert.deepEqual(readSyncConsent(no), no);
  });

  it("gilt bei fehlendem oder unlesbarem Wert als „noch nicht gefragt“ – auch für alle, die bisher ohne Frage abglichen", () => {
    for (const raw of [undefined, null, "an", 1, [], {}, { on: true }, { on: "ja", at: "2026-12-12T05:00:00.000Z", owner: ACCOUNT }]) {
      assert.deepEqual(readSyncConsent(raw), DEFAULT_SYNC_CONSENT, JSON.stringify(raw));
    }
    // Ohne Konto, ohne Zeitpunkt, ohne gültige Fassung bzw. „aus“ mit Fassung: lieber neu fragen.
    assert.deepEqual(readSyncConsent({ on: true, version: 1, at: "2026-12-12T05:00:00.000Z", owner: "" }), DEFAULT_SYNC_CONSENT);
    assert.deepEqual(readSyncConsent({ on: true, version: 1, at: "gestern", owner: ACCOUNT }), DEFAULT_SYNC_CONSENT);
    assert.deepEqual(readSyncConsent({ on: true, version: 0, at: "2026-12-12T05:00:00.000Z", owner: ACCOUNT }), DEFAULT_SYNC_CONSENT);
    assert.deepEqual(readSyncConsent({ on: true, version: 1.5, at: "2026-12-12T05:00:00.000Z", owner: ACCOUNT }), DEFAULT_SYNC_CONSENT);
    assert.deepEqual(readSyncConsent({ on: false, version: 1, at: "2026-12-12T05:00:00.000Z", owner: ACCOUNT }), DEFAULT_SYNC_CONSENT);
  });
});

describe("Einwilligung des Kontos zum Abgleich (GET /api/consents)", () => {
  const given = { kind: "sync", action: "given" as const, version: SYNC_CONSENT_VERSION, at: "2026-12-12T04:00:00.000Z" };
  const withdrawn = { kind: "sync", action: "withdrawn" as const, version: SYNC_CONSENT_VERSION, at: "2026-12-12T06:00:00.000Z" };

  it("übernimmt eine Zustimmung auf einem anderen Gerät – hier wird nicht noch einmal gefragt", () => {
    assert.deepEqual(fromServerSyncConsent(DEFAULT_SYNC_CONSENT, ACCOUNT, given), { on: true, version: SYNC_CONSENT_VERSION, at: given.at, owner: ACCOUNT });
  });

  it("übernimmt einen Widerruf bzw. ein „Nein“ auf einem anderen Gerät – der Abgleich hält auch hier an", () => {
    const yes = answerSyncConsent(true, ACCOUNT, at("2026-12-12T05:00:00Z"));
    assert.deepEqual(fromServerSyncConsent(yes, ACCOUNT, withdrawn), { on: false, version: null, at: withdrawn.at, owner: ACCOUNT });
    assert.equal(syncConsentStatus(fromServerSyncConsent(DEFAULT_SYNC_CONSENT, ACCOUNT, withdrawn), ACCOUNT), "off");
  });

  it("lässt die Antwort auf dem Gerät ohne Ereignis bzw. bei einer älteren Fassung", () => {
    const yes = answerSyncConsent(true, ACCOUNT);
    assert.equal(fromServerSyncConsent(yes, ACCOUNT, undefined), yes);
    assert.equal(fromServerSyncConsent(DEFAULT_SYNC_CONSENT, ACCOUNT, given, SYNC_CONSENT_VERSION + 1), DEFAULT_SYNC_CONSENT);
  });
});

// V0.2 Teil 3c: Der Server nimmt den Abgleich nur mit Einwilligung des Kontos an – fehlt sie, antwortet er mit 403
// „consent_required“ und dem letzten Ereignis (server/src/consent/store.ts, whileConsented).
describe("Der Server verlangt die Einwilligung zum Abgleich (403 consent_required)", () => {
  const withdrawn = { kind: "sync", action: "withdrawn" as const, version: SYNC_CONSENT_VERSION, at: "2026-12-17T11:00:00.000Z" };

  it("fragt neu, wenn der Server keine Einwilligung kennt – z. B. weil ein älterer Server sie nicht speichern konnte", () => {
    const yes = answerSyncConsent(true, ACCOUNT, at("2026-12-17T09:00:00Z"));
    const after = afterSyncConsentRequired(yes, ACCOUNT, null);
    assert.deepEqual(after, DEFAULT_SYNC_CONSENT);
    assert.equal(syncConsentStatus(after, ACCOUNT), "unasked");
  });

  it("bleibt nach einem Widerruf aus – auch wenn er auf einem anderen Gerät mitten in einen Abgleich fiel", () => {
    const yes = answerSyncConsent(true, ACCOUNT, at("2026-12-17T09:00:00Z"));
    const after = afterSyncConsentRequired(yes, ACCOUNT, withdrawn);
    assert.deepEqual(after, { on: false, version: null, at: withdrawn.at, owner: ACCOUNT });
    assert.equal(syncConsentStatus(after, ACCOUNT), "off");
  });

  it("ändert nichts, wenn die Antwort inzwischen für ein anderes Konto gilt oder schon aus ist", () => {
    const other = answerSyncConsent(true, OTHER);
    assert.equal(afterSyncConsentRequired(other, ACCOUNT, null), other);
    assert.equal(afterSyncConsentRequired(other, ACCOUNT, withdrawn), other);
    const no = answerSyncConsent(false, ACCOUNT);
    assert.equal(afterSyncConsentRequired(no, ACCOUNT, null), no);
  });
});

describe("Frage nach dem Abgleich", () => {
  const ready = { server: true, signedIn: true, claimed: true, checked: true, status: "unasked" as const };

  it("kommt angemeldet, sobald das Gerät übernommen ist und die Einwilligung des Kontos feststeht", () => {
    assert.equal(showSyncQuestion(ready), true);
  });

  it("kommt nicht ohne Server oder Konto, vor der Übernahme bzw. bevor der Server geantwortet hat, und nicht nach einer Antwort", () => {
    assert.equal(showSyncQuestion({ ...ready, server: false }), false);
    assert.equal(showSyncQuestion({ ...ready, signedIn: false }), false);
    assert.equal(showSyncQuestion({ ...ready, claimed: false }), false);
    assert.equal(showSyncQuestion({ ...ready, checked: false }), false);
    assert.equal(showSyncQuestion({ ...ready, status: "on" }), false);
    assert.equal(showSyncQuestion({ ...ready, status: "off" }), false);
  });
});

describe("Abgleich ausschalten", () => {
  it("widerruft auf dem Server, der dabei das Abgeglichene löscht", async () => {
    let withdrawn = 0;
    assert.equal(await removeServerSync(async () => void withdrawn++), "deleted");
    assert.equal(withdrawn, 1);
  });

  it("meldet „unsupported“, wenn ein älterer Server keine Einwilligungen kennt (404), andere Fehler gehen weiter", async () => {
    assert.equal(await removeServerSync(() => Promise.reject(Object.assign(new Error("not found"), { status: 404 }))), "unsupported");
    await assert.rejects(removeServerSync(() => Promise.reject(Object.assign(new Error("offline"), { code: "network" }))), /offline/);
  });

  it("vergisst danach die Marken dieses Kontos – nach dem Einschalten gleicht die App von vorn ab, was noch hoch muss, bleibt", () => {
    const mark = { owner: ACCOUNT, rev: 7, at: "2026-12-12T05:00:00.000Z", db: "db-1" };
    const sync: DataSync = { ...emptyDataSync(), plan: { at: { plan: 1 }, pending: ["plan"], mark }, pantry: { at: {}, pending: [], mark: { ...mark, owner: OTHER } } };
    const forgotten = forgetSyncMarks(sync, ACCOUNT);
    assert.deepEqual(forgotten.plan, { at: { plan: 1 }, pending: ["plan"], mark: null });
    // Die Marke eines anderen Kontos bleibt.
    assert.deepEqual(forgotten.pantry, sync.pantry);
    // Ohne Marke dieses Kontos ändert sich nichts.
    assert.equal(forgetSyncMarks(forgotten, ACCOUNT), forgotten);
  });
});
