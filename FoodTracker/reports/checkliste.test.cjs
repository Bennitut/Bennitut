const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { checklist, compare, usage, runsOf } = require("./checkliste.cjs");

const TEXT = `## Vorrang 5: Auswahl (im Chat)
- [x] **V5.1 Kochmodus.** Text
- [x] **V5.1 Teil 1: Logik.** – erledigt 01.01.2027: x
- [ ] **V5.2 Erinnerungen.** Text
- [x] **V5.2 Teil 1: Logik.** x
- [ ] **V5.2 Teil 2: Profil.** x
- [x] **V5.3 = Aufgabe 2** (fertig)
## Vorrang 2: Antworten
- [x] 1. Etwas
## Aufgaben
- [x] **1. Erste:**
- [ ] **2. Zweite**
`;

test("Checkliste: Teile zählen zum Punkt, Verweise auf Aufgaben werden aufgelöst", () => {
  const [v5, v2, tasks] = checklist(TEXT);
  assert.deepEqual(v5.items.map((i) => [i.id, i.title, i.done, i.partsDone, i.parts]), [["V5.1", "Kochmodus", true, 1, 1], ["V5.2", "Erinnerungen", false, 1, 2], ["V5.3", "Zweite", true, 0, 0]]);
  assert.deepEqual([v5.done, v5.total, v2.done, v2.total, tasks.done, tasks.total], [2, 3, 1, 1, 1, 2]);
});

test("Vergleich: neu Erledigtes und der aktuelle Punkt", () => {
  const before = checklist(TEXT.replace("[x] **V5.1 Kochmodus", "[ ] **V5.1 Kochmodus").replace("[x] **V5.2 Teil 1", "[ ] **V5.2 Teil 1"));
  const [v5] = compare(checklist(TEXT), before, "V5.2");
  assert.deepEqual(v5.items.map((i) => [i.fresh, i.freshParts, Boolean(i.current)]), [[true, 0, false], [false, 1, true], [false, 0, false]]);
});

test("Modelle und ECC: Zeile im Commit, „keine“ und ältere Notizen", () => {
  assert.deepEqual(usage("Titel\n\nModelle-ECC: Agents: react-reviewer (sonnet), Suche (haiku) | Skills: i18n-sync\n"), { agents: ["react-reviewer (sonnet)", "Suche (haiku)"], skills: ["i18n-sync"] });
  assert.deepEqual(usage("Modelle-ECC: keine"), { agents: [], skills: [] });
  assert.deepEqual(usage("x", "Review (Unter-Agent `sonnet` mit der\n  Rolle `react-reviewer`)"), { agents: ["react-reviewer (sonnet)"], skills: [] });
  assert.equal(usage("x", "nichts"), null);
});

test("Läufe: unter 30 Minuten Abstand gehört zusammen", () => {
  const at = (m) => ({ date: new Date(m * 60_000), usage: null });
  assert.deepEqual(runsOf([at(0), at(20), at(60)]).map((r) => r.commits.length), [2, 1]);
});

test("Die echte Aufgabenliste wird gelesen", () => {
  const groups = checklist(fs.readFileSync(path.join(__dirname, "..", "BACKLOG.md"), "utf8"));
  assert.ok(groups.find((g) => g.key === "Aufgaben").total >= 22);
  assert.ok(groups.some((g) => g.items.some((i) => i.id.startsWith("V"))));
  for (const i of groups.flatMap((g) => g.items)) assert.ok(i.title && !i.title.startsWith("="), `${i.id} ohne lesbaren Titel`);
});
