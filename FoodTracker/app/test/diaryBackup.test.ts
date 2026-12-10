import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { emptyDiary, type DiaryState } from "../src/lib/diary";
import {
  DEFAULT_DIARY_BACKUP,
  deleteServerBackup,
  forgetServerBackup,
  readDiaryBackup,
  serverDeletesBackup,
  switchDiaryBackup,
} from "../src/lib/diaryBackup";

// „Sicherung auf dem Server löschen“ und der Schalter für die automatische Sicherung (Backlog V0.1 Teil 2b; Benjamins
// Antworten 1 und 2 vom 10.12.2026: ohne Konto bis zum Löschen im Profil, später erst nach der Einwilligung, V0.2).

describe("Schalter für die automatische Sicherung des Tagebuchs", () => {
  it("ist ohne Angabe an, wie bisher – bis V0.2 vorher fragt", () => {
    assert.deepEqual(DEFAULT_DIARY_BACKUP, { on: true, at: null });
    // Ältere Fassungen der App kennen den Schalter nicht.
    assert.deepEqual(readDiaryBackup(undefined), DEFAULT_DIARY_BACKUP);
  });

  it("merkt sich, wann umgeschaltet wurde", () => {
    assert.deepEqual(switchDiaryBackup(false, new Date("2026-12-11T00:30:00Z")), { on: false, at: "2026-12-11T00:30:00.000Z" });
    assert.deepEqual(switchDiaryBackup(true, new Date("2026-12-12T09:00:00Z")), { on: true, at: "2026-12-12T09:00:00.000Z" });
  });

  it("liest Gespeichertes; Unlesbares gilt als aus – lieber nichts senden, im Profil lässt sie sich einschalten", () => {
    const off = { on: false, at: "2026-12-11T00:30:00.000Z" };
    assert.deepEqual(readDiaryBackup(off), off);
    assert.deepEqual(readDiaryBackup({ on: true, at: null }), { on: true, at: null });
    assert.deepEqual(readDiaryBackup({ ...off, extra: "weg" }), off);
    for (const raw of [null, true, "an", 1, [], {}, { on: "true", at: null }, { on: true }, { on: true, at: "gestern" }, { on: false, at: 5 }]) {
      assert.deepEqual(readDiaryBackup(raw), { on: false, at: null }, JSON.stringify(raw));
    }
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

  it("vergisst die Marke des letzten Abgleichs dieses Geräts – beim Einschalten gleicht die App von vorn ab", () => {
    const after = forgetServerBackup(synced("device:geraet-0001"), "device:geraet-0001");
    assert.equal(after.sync, null);
    // Auf dem Gerät bleibt alles: Einträge, Löschmarken und was noch hoch muss.
    assert.deepEqual(after.entries, [entry]);
    assert.deepEqual(after.deleted, [{ id: "alt", deletedAt: "2026-12-09T08:00:00.000Z" }]);
    assert.deepEqual(after.pending, ["e2"]);
  });

  it("lässt die Marke eines Kontos stehen – dessen Sicherung löscht der Server dabei nicht", () => {
    const account = synced("user:42");
    assert.equal(forgetServerBackup(account, "device:geraet-0001"), account);
  });
});

describe("Ob der Server die Sicherung eines Geräts löschen kann", () => {
  it("nur, wenn er es in /api/health nennt – ältere Server kennen DELETE /api/diary/device nicht", () => {
    assert.equal(serverDeletesBackup({ ok: true, diary: { deleteDevice: true } }), true);
    for (const health of [undefined, null, { ok: false, diary: { deleteDevice: true } }, { ok: true }, { ok: true, diary: {} }, { ok: true, contact: true }]) {
      assert.equal(serverDeletesBackup(health), false, JSON.stringify(health));
    }
  });
});

describe("„Sicherung auf dem Server löschen“", () => {
  /** Nachgebaute Schritte; `calls` zeigt die Reihenfolge. */
  function steps(remove: () => Promise<void>) {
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
          await remove();
        },
        deleted: () => calls.push("gelöscht"),
        restore: () => calls.push("zurück"),
      },
    };
  }

  it("schaltet erst aus, wartet auf einen laufenden Abgleich und löscht dann – sonst legte der ihn gleich wieder an", async () => {
    const t = steps(async () => {});
    const result = deleteServerBackup(t.steps);
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.deepEqual(t.calls, ["aus", "warten"], "vor dem Ende des Abgleichs wird nichts gelöscht");
    t.finishSync();
    assert.equal(await result, "deleted");
    assert.deepEqual(t.calls, ["aus", "warten", "Abgleich fertig", "löschen", "gelöscht"]);
  });

  it("stellt ohne Verbindung den vorigen Stand wieder her und sagt es", async () => {
    const t = steps(async () => {
      throw Object.assign(new Error("network"), { code: "network" });
    });
    t.finishSync();
    assert.equal(await deleteServerBackup(t.steps), "offline");
    assert.deepEqual(t.calls, ["aus", "warten", "Abgleich fertig", "löschen", "zurück"]);
  });

  it("stellt auch bei anderen Fehlern den vorigen Stand wieder her", async () => {
    const t = steps(async () => {
      throw Object.assign(new Error("rate_limited"), { code: "rate_limited" });
    });
    t.finishSync();
    assert.equal(await deleteServerBackup(t.steps), "failed");
    assert.deepEqual(t.calls.at(-1), "zurück");
    assert.ok(!t.calls.includes("gelöscht"));
  });
});
