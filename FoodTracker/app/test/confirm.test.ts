import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { askToConfirm, type ConfirmRequest, type Dialogs } from "../src/lib/confirm";

const request: ConfirmRequest = { title: "Rezept wirklich löschen?", message: "Linsen-Bolognese", confirm: "Löschen", cancel: "Abbrechen" };

type AlertCall = Parameters<Extract<Dialogs, { kind: "alert" }>["alert"]>;

/** Alert.alert wie in React Native: merkt sich Titel, Text, Knöpfe und Optionen jedes Aufrufs. */
function fakeAlert() {
  const calls: AlertCall[] = [];
  const dialogs: Dialogs = { kind: "alert", alert: (...args) => void calls.push(args) };
  return { calls, dialogs };
}

describe("Rückfragen vor dem Löschen", () => {
  it("fragen im Browser mit window.confirm – Titel, Leerzeile, Name", async () => {
    const asked: string[] = [];
    const yes: Dialogs = { kind: "browser", confirm: (text) => (asked.push(text), true) };
    assert.equal(await askToConfirm(yes, request), true);
    assert.deepEqual(asked, ["Rezept wirklich löschen?\n\nLinsen-Bolognese"]);
    assert.equal(await askToConfirm({ kind: "browser", confirm: () => false }, request), false);
    // Ohne Text darunter steht nur der Titel da.
    await askToConfirm(yes, { ...request, message: undefined });
    assert.equal(asked[1], "Rezept wirklich löschen?");
  });

  it("gelten als Nein, wenn der Browser keine Rückfrage zulässt", async () => {
    const blocked: Dialogs = {
      kind: "browser",
      confirm: () => {
        throw new Error("Ignored call to 'confirm()'. The document is sandboxed.");
      },
    };
    assert.equal(await askToConfirm(blocked, request), false);
  });

  it("fragen in der App mit Alert.alert: „Abbrechen“ zuerst, „Löschen“ als destructive", async () => {
    const { calls, dialogs } = fakeAlert();
    const answer = askToConfirm(dialogs, request);
    assert.equal(calls.length, 1);
    const [title, message, buttons, options] = calls[0];
    assert.equal(title, "Rezept wirklich löschen?");
    assert.equal(message, "Linsen-Bolognese");
    assert.deepEqual(
      buttons.map((b) => [b.text, b.style]),
      [
        ["Abbrechen", "cancel"],
        ["Löschen", "destructive"],
      ],
    );
    assert.equal(options.cancelable, true);
    buttons[1].onPress?.();
    assert.equal(await answer, true);
  });

  it("„Abbrechen“ und Wegtippen unter Android heißen Nein", async () => {
    const choices: ((call: AlertCall) => void)[] = [([, , buttons]) => buttons[0].onPress?.(), ([, , , options]) => options.onDismiss?.()];
    for (const choose of choices) {
      const { calls, dialogs } = fakeAlert();
      const answer = askToConfirm(dialogs, request);
      choose(calls[0]);
      assert.equal(await answer, false);
    }
  });

  it("laufen nur über lib/confirmDialog.ts – Alert.alert zeigt im Browser nichts", () => {
    const src = join(__dirname, "../src");
    const glue = join("lib", "confirmDialog.ts");
    const direct = readdirSync(src, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.tsx?$/.test(file) && file !== glue)
      .filter((file) => /\bAlert\.(alert|prompt)\s*\(/.test(readFileSync(join(src, file), "utf8")));
    assert.deepEqual(direct, []);
  });
});
