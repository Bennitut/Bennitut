import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { emptyDiary, type DiaryState } from "../src/lib/diary";
import {
  DEFAULT_DIARY_BACKUP,
  DIARY_CONSENT_VERSION,
  afterConsentRequired,
  answerDiaryBackup,
  consentRequired,
  diaryBackupRenewal,
  diaryBackupStatus,
  forgetServerBackup,
  fromServerConsent,
  readDiaryBackup,
  recordDiaryConsent,
  removeServerBackup,
  showDiaryQuestion,
  switchOffDiaryBackup,
  type DiaryBackup,
} from "../src/lib/diaryBackup";

// Einwilligung vor der Sicherung des Tagebuchs (Backlog V0.2 Teil 2; Benjamins Antwort 1 vom 10.12.2026: ausdrückliche
// Einwilligung, erst nach dem Ja, im Profil abschaltbar). Die Antwort gilt je Besitzer – Konto bzw. Geräte-Kennung des
// Servers –, damit ein anderes Konto oder ein anderer Server neu fragt.

const DEVICE = "device:geraet-0001";
const ACCOUNT = "user:42";
const at = (iso: string) => new Date(iso);

describe("Antwort auf die Frage nach der Sicherung", () => {
  it("ist ohne Angabe „noch nicht gefragt“ – ohne Ja sichert die App nichts", () => {
    assert.deepEqual(DEFAULT_DIARY_BACKUP, { on: false, version: null, at: null, owner: null });
    assert.equal(diaryBackupStatus(DEFAULT_DIARY_BACKUP, DEVICE), "unasked");
    assert.equal(diaryBackupStatus(DEFAULT_DIARY_BACKUP, ACCOUNT), "unasked");
  });

  it("„Ja, sichern“ gilt mit der Fassung des Texts für diesen Besitzer", () => {
    const yes = answerDiaryBackup(true, DEVICE, at("2026-12-11T12:00:00Z"));
    assert.deepEqual(yes, { on: true, version: DIARY_CONSENT_VERSION, at: "2026-12-11T12:00:00.000Z", owner: DEVICE });
    assert.equal(diaryBackupStatus(yes, DEVICE), "on");
    // Nach dem An- oder Abmelden bzw. mit einem anderen Server (eigene Geräte-Kennung) fragt die App neu.
    assert.equal(diaryBackupStatus(yes, ACCOUNT), "unasked");
    assert.equal(diaryBackupStatus(yes, "device:anderer-server"), "unasked");
  });

  it("„Nein“ merkt sich die Antwort für diesen Besitzer – die Karte kommt nicht wieder", () => {
    const no = answerDiaryBackup(false, ACCOUNT, at("2026-12-11T12:05:00Z"));
    assert.deepEqual(no, { on: false, version: null, at: "2026-12-11T12:05:00.000Z", owner: ACCOUNT });
    assert.equal(diaryBackupStatus(no, ACCOUNT), "off");
    assert.equal(diaryBackupStatus(no, DEVICE), "unasked");
  });

  it("fragt neu, wenn sich der Text wesentlich ändert (neue Fassung)", () => {
    const yes = answerDiaryBackup(true, DEVICE);
    assert.equal(diaryBackupStatus(yes, DEVICE, DIARY_CONSENT_VERSION + 1), "unasked");
  });
});

// V5.6 Teil 3: Fassung 2 des Texts nennt getrunkenes Wasser und – nur mit Konto – das Gewicht. Wer Fassung 1
// zugestimmt hatte, wird einmal neu gefragt; erst Fassung 2 lässt der Server das Gewicht annehmen
// (server/src/diary/store.ts, WEIGHT_CONSENT_VERSION).
describe("Fassung 2 mit Wasser und Gewicht (Backlog V5.6 Teil 3)", () => {
  const v1: DiaryBackup = { on: true, version: 1, at: "2026-12-11T12:00:00.000Z", owner: ACCOUNT };

  it("ist die Fassung, der „Ja, sichern“ jetzt zustimmt – ab ihr nimmt der Server das Gewicht an", () => {
    assert.equal(DIARY_CONSENT_VERSION, 2);
    assert.equal(answerDiaryBackup(true, ACCOUNT).version, 2);
  });

  it("fragt einmal neu, wer Fassung 1 zugestimmt hatte – bis zur Antwort pausiert die Sicherung", () => {
    assert.equal(diaryBackupStatus(v1, ACCOUNT), "unasked");
    assert.equal(diaryBackupRenewal(v1, ACCOUNT), true);
    assert.equal(showDiaryQuestion({ server: true, entries: 3, status: diaryBackupStatus(v1, ACCOUNT), signedIn: true, claimed: true }), true);
    const yes = answerDiaryBackup(true, ACCOUNT);
    assert.equal(diaryBackupStatus(yes, ACCOUNT), "on");
    assert.equal(diaryBackupRenewal(yes, ACCOUNT), false);
  });

  it("ist keine Erneuerung ohne frühere Zustimmung dieses Besitzers – dann ist es die erste Frage", () => {
    assert.equal(diaryBackupRenewal(DEFAULT_DIARY_BACKUP, ACCOUNT), false);
    assert.equal(diaryBackupRenewal(answerDiaryBackup(false, ACCOUNT), ACCOUNT), false);
    // Angemeldet, abgemeldet oder ein anderer Server: Für den neuen Besitzer gab es noch keine Zustimmung.
    assert.equal(diaryBackupRenewal(v1, DEVICE), false);
  });

  it("übernimmt Fassung 2 vom Konto, auch über einer Zustimmung zu Fassung 1 auf diesem Gerät", () => {
    const given = { kind: "diary", action: "given", version: 2, at: "2027-01-01T08:00:00.000Z" } as const;
    const after = fromServerConsent(v1, ACCOUNT, given);
    assert.deepEqual(after, { on: true, version: 2, at: given.at, owner: ACCOUNT });
    assert.equal(diaryBackupRenewal(after, ACCOUNT), false);
  });

  it("lässt eine Zustimmung zu Fassung 1 im Konto nicht als neue gelten", () => {
    const given = { kind: "diary", action: "given", version: 1, at: "2026-12-11T12:00:00.000Z" } as const;
    assert.equal(fromServerConsent(v1, ACCOUNT, given), v1);
    assert.equal(diaryBackupStatus(fromServerConsent(v1, ACCOUNT, given), ACCOUNT), "unasked");
  });

  it("fragt auf einem neuen Gerät bzw. nach dem Anmelden als Erneuerung, wenn das Konto Fassung 1 zugestimmt hatte", () => {
    // Die Sicherung im Konto gibt es schon: Die Frage muss sagen, dass „Nein“ sie löscht – nicht wie beim ersten Mal.
    const given = { kind: "diary", action: "given", version: 1, at: "2026-12-11T12:00:00.000Z" } as const;
    const after = fromServerConsent(DEFAULT_DIARY_BACKUP, ACCOUNT, given);
    assert.equal(diaryBackupStatus(after, ACCOUNT), "unasked");
    assert.equal(diaryBackupRenewal(after, ACCOUNT), true);
    // Eine Zustimmung des Geräts, die beim Anmelden ins Konto kam: dieselbe Erneuerung für das Konto.
    assert.equal(diaryBackupRenewal(fromServerConsent(answerDiaryBackup(true, DEVICE), ACCOUNT, given), ACCOUNT), true);
    // Ein Nein auf diesem Gerät bleibt; dieselbe Antwort des Servers schreibt nichts Neues.
    const no = answerDiaryBackup(false, ACCOUNT);
    assert.equal(fromServerConsent(no, ACCOUNT, given), no);
    assert.equal(fromServerConsent(after, ACCOUNT, given), after);
  });
});

describe("Gespeicherte Antwort lesen", () => {
  it("liest, was diese Fassung speichert", () => {
    const yes: DiaryBackup = { on: true, version: 1, at: "2026-12-11T12:00:00.000Z", owner: ACCOUNT };
    const no: DiaryBackup = { on: false, version: null, at: "2026-12-11T12:05:00.000Z", owner: DEVICE };
    assert.deepEqual(readDiaryBackup(yes), yes);
    assert.deepEqual(readDiaryBackup(no), no);
    assert.deepEqual(readDiaryBackup({ ...yes, extra: "weg" }), yes);
  });

  it("fragt alle, die bisher automatisch sicherten – ihre Sicherung bleibt auf dem Server, bis sie Nein sagen", () => {
    // Ältere Fassungen der App kennen den Schalter nicht bzw. speicherten { on, at } ohne Fassung und Besitzer.
    assert.deepEqual(readDiaryBackup(undefined), DEFAULT_DIARY_BACKUP);
    assert.deepEqual(readDiaryBackup({ on: true, at: null }), DEFAULT_DIARY_BACKUP);
    assert.deepEqual(readDiaryBackup({ on: true, at: "2026-12-11T09:00:00.000Z" }), DEFAULT_DIARY_BACKUP);
  });

  it("lässt eine vor V0.2 gelöschte Sicherung aus – für jeden Besitzer, wie damals der Schalter", () => {
    const old = readDiaryBackup({ on: false, at: "2026-12-11T00:30:00.000Z" });
    assert.deepEqual(old, { on: false, version: null, at: "2026-12-11T00:30:00.000Z", owner: null });
    assert.equal(diaryBackupStatus(old, DEVICE), "off");
    assert.equal(diaryBackupStatus(old, ACCOUNT), "off");
  });

  it("nimmt Unlesbares als „noch nicht gefragt“ – lieber nichts senden und neu fragen", () => {
    const iso = "2026-12-11T12:00:00.000Z";
    for (const raw of [
      null,
      true,
      "an",
      1,
      [],
      {},
      { on: "true", at: null },
      { on: true },
      { on: false, at: "gestern" },
      { on: false, at: 5 },
      { on: true, version: "1", at: iso, owner: DEVICE },
      { on: true, version: 0, at: iso, owner: DEVICE },
      { on: true, version: 1.5, at: iso, owner: DEVICE },
      { on: true, version: 1, at: null, owner: DEVICE },
      { on: true, version: 1, at: iso, owner: null },
      { on: true, version: 1, at: iso, owner: 5 },
      { on: true, version: 1, at: iso, owner: "" },
      { on: false, version: 1, at: iso, owner: DEVICE },
    ]) {
      assert.deepEqual(readDiaryBackup(raw), DEFAULT_DIARY_BACKUP, JSON.stringify(raw));
    }
  });
});

describe("Mit Konto gilt die Einwilligung des Kontos (GET /api/consents)", () => {
  const given = { kind: "diary" as const, action: "given" as const, version: DIARY_CONSENT_VERSION, at: "2026-12-11T10:00:00.000Z" };
  const withdrawn = { ...given, action: "withdrawn" as const, at: "2026-12-11T11:00:00.000Z" };

  it("übernimmt eine Zustimmung, z. B. auf einem anderen Gerät – dann fragt dieses nicht mehr", () => {
    assert.deepEqual(fromServerConsent(DEFAULT_DIARY_BACKUP, ACCOUNT, given), { on: true, version: DIARY_CONSENT_VERSION, at: given.at, owner: ACCOUNT });
  });

  it("hält die Sicherung nach einem Widerruf auf einem anderen Gerät auch hier an", () => {
    const yes = answerDiaryBackup(true, ACCOUNT, at("2026-12-11T09:00:00Z"));
    const after = fromServerConsent(yes, ACCOUNT, withdrawn);
    assert.deepEqual(after, { on: false, version: null, at: withdrawn.at, owner: ACCOUNT });
    assert.equal(diaryBackupStatus(after, ACCOUNT), "off");
  });

  it("ändert ohne Ereignis nichts – eine ältere Fassung gilt nicht als Zustimmung, die Frage kommt als Erneuerung", () => {
    const no = answerDiaryBackup(false, ACCOUNT);
    assert.equal(fromServerConsent(no, ACCOUNT, undefined), no);
    const older = fromServerConsent(DEFAULT_DIARY_BACKUP, ACCOUNT, { ...given, version: DIARY_CONSENT_VERSION - 1 });
    assert.equal(diaryBackupStatus(older, ACCOUNT), "unasked");
    assert.equal(diaryBackupRenewal(older, ACCOUNT), true);
  });

  it("schreibt nichts Neues, wenn schon dasselbe gilt", () => {
    const same = fromServerConsent(DEFAULT_DIARY_BACKUP, ACCOUNT, given);
    assert.equal(fromServerConsent(same, ACCOUNT, given), same);
    const off = fromServerConsent(same, ACCOUNT, withdrawn);
    assert.equal(fromServerConsent(off, ACCOUNT, withdrawn), off);
  });
});

// V0.2 Teil 2b: Der Server nimmt das Tagebuch nur mit Einwilligung an – fehlt sie, antwortet er mit 403
// „consent_required“ und dem letzten Ereignis (server/src/consent/store.ts, whileConsented).
describe("Der Server verlangt die Einwilligung (403 consent_required)", () => {
  const withdrawn = { kind: "diary" as const, action: "withdrawn" as const, version: DIARY_CONSENT_VERSION, at: "2026-12-11T13:00:00.000Z" };
  const refused = (consent: unknown) => ({ code: "consent_required", status: 403, details: { error: "consent_required", kind: "diary", consent } });

  it("fragt neu, wenn der Server keine Einwilligung kennt – z. B. nach dem Umzug auf eine leere Datenbank", () => {
    const yes = answerDiaryBackup(true, DEVICE, at("2026-12-11T09:00:00Z"));
    const after = afterConsentRequired(yes, DEVICE, null);
    assert.deepEqual(after, DEFAULT_DIARY_BACKUP);
    assert.equal(diaryBackupStatus(after, DEVICE), "unasked");
  });

  it("bleibt nach einem Widerruf aus – auch wenn er auf einem anderen Gerät mitten in einen Abgleich fiel", () => {
    const yes = answerDiaryBackup(true, ACCOUNT, at("2026-12-11T09:00:00Z"));
    const after = afterConsentRequired(yes, ACCOUNT, withdrawn);
    assert.deepEqual(after, { on: false, version: null, at: withdrawn.at, owner: ACCOUNT });
    assert.equal(diaryBackupStatus(after, ACCOUNT), "off");
  });

  it("ändert nichts, wenn die Antwort inzwischen für einen anderen Besitzer gilt oder schon aus ist", () => {
    const account = answerDiaryBackup(true, ACCOUNT);
    assert.equal(afterConsentRequired(account, DEVICE, null), account);
    assert.equal(afterConsentRequired(account, DEVICE, withdrawn), account);
    const no = answerDiaryBackup(false, DEVICE);
    assert.equal(afterConsentRequired(no, DEVICE, null), no);
  });

  it("liest das letzte Ereignis aus der Antwort – Unlesbares zählt als keins, andere Fehler gar nicht", () => {
    assert.deepEqual(consentRequired(refused(withdrawn)), { consent: withdrawn });
    assert.deepEqual(consentRequired(refused(null)), { consent: null });
    for (const broken of [undefined, "widerrufen", { ...withdrawn, action: "vielleicht" }, { ...withdrawn, version: "1" }, { ...withdrawn, at: "gestern" }]) {
      assert.deepEqual(consentRequired(refused(broken)), { consent: null }, JSON.stringify(broken));
    }
    assert.equal(consentRequired({ code: "network", status: 0, details: {} }), undefined);
    assert.equal(consentRequired({ code: "ai_consent_required", status: 403, details: {} }), undefined);
    assert.equal(consentRequired(new Error("kaputt")), undefined);
    assert.equal(consentRequired(null), undefined);
  });
});

describe("Frage auf „Heute“", () => {
  const base = { server: true, entries: 1, status: "unasked" as const, signedIn: false, claimed: false };

  it("kommt nach dem ersten Eintrag, sobald ein Server eingestellt ist", () => {
    assert.equal(showDiaryQuestion(base), true);
    assert.equal(showDiaryQuestion({ ...base, entries: 0 }), false);
    assert.equal(showDiaryQuestion({ ...base, server: false }), false);
  });

  it("nur, solange noch nicht geantwortet ist", () => {
    assert.equal(showDiaryQuestion({ ...base, status: "on" }), false);
    assert.equal(showDiaryQuestion({ ...base, status: "off" }), false);
  });

  it("mit Konto erst, wenn das Gerät übernommen ist – sonst stünde sie da, bis die Antwort des Kontos kommt", () => {
    assert.equal(showDiaryQuestion({ ...base, signedIn: true, claimed: false }), false);
    assert.equal(showDiaryQuestion({ ...base, signedIn: true, claimed: true }), true);
  });
});

const httpError = (status: number, code = "internal") => Object.assign(new Error(code), { code, status });
const offline = () => Object.assign(new Error("network"), { code: "network", status: 0 });

describe("„Ja, sichern“ auf dem Server nachweisen (PUT /api/consents/diary)", () => {
  it("meldet „recorded“, wenn der Server die Einwilligung speichert", async () => {
    assert.equal(await recordDiaryConsent(async () => {}), "recorded");
  });

  it("gilt bei einem älteren Server ohne Einwilligungen nur auf dem Gerät", async () => {
    assert.equal(
      await recordDiaryConsent(async () => {
        throw httpError(404);
      }),
      "local",
    );
  });

  it("gibt andere Fehler weiter – dann bleibt es bei der Frage", async () => {
    await assert.rejects(
      recordDiaryConsent(async () => {
        throw offline();
      }),
      /network/,
    );
    await assert.rejects(
      recordDiaryConsent(async () => {
        throw httpError(500);
      }),
      /internal/,
    );
  });
});

describe("Sicherung auf dem Server löschen (Widerruf)", () => {
  it("widerruft die Einwilligung – der Server löscht die Sicherung dabei", async () => {
    const calls: string[] = [];
    const result = await removeServerBackup({
      withdraw: async () => void calls.push("DELETE /api/consents/diary"),
      deleteDevice: async () => void calls.push("DELETE /api/diary/device"),
    });
    assert.equal(result, "deleted");
    assert.deepEqual(calls, ["DELETE /api/consents/diary"]);
  });

  it("nimmt bei einem älteren Server ohne Konto „Sicherung auf dem Server löschen“", async () => {
    const calls: string[] = [];
    const result = await removeServerBackup({
      withdraw: async () => {
        calls.push("DELETE /api/consents/diary");
        throw httpError(404);
      },
      deleteDevice: async () => void calls.push("DELETE /api/diary/device"),
    });
    assert.equal(result, "deleted");
    assert.deepEqual(calls, ["DELETE /api/consents/diary", "DELETE /api/diary/device"]);
  });

  it("sagt „unsupported“, wenn der Server gar nicht löschen kann – mit Konto bzw. noch älterer Server", async () => {
    const withdraw = async () => {
      throw httpError(404);
    };
    assert.equal(await removeServerBackup({ withdraw, deleteDevice: null }), "unsupported");
    assert.equal(
      await removeServerBackup({
        withdraw,
        deleteDevice: async () => {
          throw httpError(404);
        },
      }),
      "unsupported",
    );
  });

  it("gibt andere Fehler weiter", async () => {
    await assert.rejects(
      removeServerBackup({
        withdraw: async () => {
          throw offline();
        },
        deleteDevice: async () => {},
      }),
      /network/,
    );
  });
});

describe("„Sicherung ausschalten“", () => {
  /** Nachgebaute Schritte; `calls` zeigt die Reihenfolge. */
  function steps(remove: () => Promise<"deleted" | "unsupported">) {
    const calls: string[] = [];
    let finishSync: () => void = () => {};
    const running = new Promise<void>((resolve) => (finishSync = resolve));
    return {
      calls,
      finishSync,
      steps: {
        switchOff: () => calls.push("aus"),
        idle: async () => {
          calls.push("warten");
          await running;
          calls.push("Abgleich fertig");
        },
        remove: async () => {
          calls.push("löschen");
          return remove();
        },
        deleted: () => calls.push("gelöscht"),
        restore: () => calls.push("zurück"),
      },
    };
  }

  it("schaltet erst aus, wartet auf einen laufenden Abgleich und löscht dann – sonst legte der ihn gleich wieder an", async () => {
    const t = steps(async () => "deleted");
    const result = switchOffDiaryBackup(t.steps);
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.deepEqual(t.calls, ["aus", "warten"], "vor dem Ende des Abgleichs wird nichts gelöscht");
    t.finishSync();
    assert.equal(await result, "deleted");
    assert.deepEqual(t.calls, ["aus", "warten", "Abgleich fertig", "löschen", "gelöscht"]);
  });

  it("bleibt aus, wenn der Server nicht löschen kann, und behält die Marke des Abgleichs – die Sicherung ist ja noch da", async () => {
    const t = steps(async () => "unsupported");
    t.finishSync();
    assert.equal(await switchOffDiaryBackup(t.steps), "local");
    assert.deepEqual(t.calls, ["aus", "warten", "Abgleich fertig", "löschen"]);
  });

  it("stellt ohne Verbindung den vorigen Stand wieder her und sagt es", async () => {
    const t = steps(async () => {
      throw offline();
    });
    t.finishSync();
    assert.equal(await switchOffDiaryBackup(t.steps), "offline");
    assert.deepEqual(t.calls, ["aus", "warten", "Abgleich fertig", "löschen", "zurück"]);
  });

  it("stellt auch bei anderen Fehlern den vorigen Stand wieder her", async () => {
    const t = steps(async () => {
      throw httpError(429, "rate_limited");
    });
    t.finishSync();
    assert.equal(await switchOffDiaryBackup(t.steps), "failed");
    assert.equal(t.calls.at(-1), "zurück");
    assert.ok(!t.calls.includes("gelöscht"));
  });
});

describe("Nach dem Löschen der Sicherung auf dem Server", () => {
  const entry = { id: "e1", date: "2026-12-10", time: "12:30", title: "Linsen-Dal", nutrients: { kcal: 520, protein: 22, carbs: 70, fat: 14 }, source: "plan" as const, updatedAt: "2026-12-10T03:30:00.000Z" };
  const synced = (owner: string): DiaryState => ({
    ...emptyDiary(),
    entries: [entry],
    deleted: [{ id: "alt", deletedAt: "2026-12-09T08:00:00.000Z" }],
    pending: ["e2"],
    sync: { owner, rev: 7, at: "2026-12-10T04:00:00.000Z", db: "db-1" },
  });

  it("vergisst die Marke des letzten Abgleichs – beim Einschalten gleicht die App von vorn ab", () => {
    for (const owner of [DEVICE, ACCOUNT]) {
      const after = forgetServerBackup(synced(owner), owner);
      assert.equal(after.sync, null);
      // Auf dem Gerät bleibt alles: Einträge, Löschmarken und was noch hoch muss.
      assert.deepEqual(after.entries, [entry]);
      assert.deepEqual(after.deleted, [{ id: "alt", deletedAt: "2026-12-09T08:00:00.000Z" }]);
      assert.deepEqual(after.pending, ["e2"]);
    }
  });

  it("lässt die Marke eines anderen Besitzers stehen – dessen Sicherung löscht der Server dabei nicht", () => {
    const account = synced(ACCOUNT);
    assert.equal(forgetServerBackup(account, DEVICE), account);
  });
});
