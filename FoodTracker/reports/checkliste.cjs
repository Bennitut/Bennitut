// Erste Seite des 4-Stunden-Berichts: Zahlen, Fortschritt, „Modelle und ECC“ und die Checkliste – im Stil des Tagesberichts.
//
//   node FoodTracker/reports/checkliste.cjs --seit 2027-01-01T14:14 --bis 2027-01-01T18:14 --aus /tmp/checkliste.pdf
//
// Zeiten in Japan-Zeit; ohne --bis: jetzt. Quellen: Commits und BACKLOG.md auf origin/claude/nightly (nicht der
// ausgecheckte Stand). Ändert nichts im Repo. Braucht git und Playwright mit Chromium.
//
// Checkliste: Punkte „- [x] **V5.6 Titel.**“ in den Abschnitten „## Vorrang …“ und die Aufgaben „- [ ] **15. Titel**“.
// „V5.6 Teil 1“ zählt als Teil von V5.6. „neu“ = vor --seit noch nicht abgehakt.
//
// Modelle und ECC: Jeder Lauf schreibt in seinen letzten Backlog-Commit eine Zeile wie
//   Modelle-ECC: Agents: react-reviewer (sonnet), Suche (haiku) | Skills: i18n-sync
// oder „Modelle-ECC: keine“. Fehlt sie, zählen neue Notizen „(Unter-Agent `sonnet` mit der Rolle `react-reviewer`)“.
const { execFileSync } = require("node:child_process");
const path = require("node:path");

const REPO_ROOT = path.resolve(__dirname, "..", "..");
const REF = "origin/claude/nightly";
const FILE = "FoodTracker/BACKLOG.md";
const WEEK = 7 * 24 * 3600_000;
const sh = (args) => execFileSync("git", args, { cwd: REPO_ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const plain = (s) => s.replace(/\*\*/g, "").replace(/`([^`]+)`/g, "$1");

/** Kurzer Titel: ohne Klammern am Ende und ohne Schlusszeichen. */
const short = (s) => plain(s).replace(/\s*\([^)]*\)\s*[.:]?\s*$/, "").replace(/[.:\s]+$/, "").trim();

/** Alle Punkte der Checkliste aus BACKLOG.md: Gruppen mit { title, items: [{ id, title, done, parts, partsDone }] }. */
function checklist(text) {
  const groups = [];
  let group = null;
  const tasks = { title: "Weitere Aufgaben", items: [] };
  for (const line of text.split("\n")) {
    if (line.startsWith("## ")) {
      const m = line.match(/^## (Vorrang \d+): (.+)$/);
      group = m ? { key: m[1], title: `${m[1]}: ${short(m[2])}`, items: [], loose: [] } : null;
      if (group) groups.push(group);
      continue;
    }
    const task = line.match(/^- \[( |x)\] \*\*(\d+)\. (.+?)\*\*/);
    if (task && !group) {
      tasks.items.push({ id: `${task[2]}.`, title: short(task[3]), done: task[1] === "x", parts: 0, partsDone: 0 });
      continue;
    }
    if (!group) continue;
    const step = line.match(/^- \[( |x)\] \*\*(V\d+\.\d+)\b(.*?)(?:\*\*|$)/);
    if (step) {
      const [, mark, id, rest] = step;
      const parent = group.items.find((i) => i.id === id);
      if (parent && /^ (Teil|Schluss)\b/.test(rest)) {
        parent.parts++;
        if (mark === "x") parent.partsDone++;
      } else if (!parent) {
        group.items.push({ id, title: short(rest), done: mark === "x", parts: 0, partsDone: 0 });
      }
    } else if (/^- \[( |x)\] /.test(line)) {
      group.loose.push(line.startsWith("- [x]"));
    }
  }
  for (const item of groups.flatMap((g) => g.items)) {
    const ref = item.title.match(/^= Aufgabe (\d+)$/);
    if (ref) item.title = tasks.items.find((t) => t.id === `${ref[1]}.`)?.title ?? item.title;
  }
  return [...groups, { ...tasks, key: "Aufgaben", loose: [] }].map((g) => {
    const done = g.items.filter((i) => i.done).length + g.loose.filter(Boolean).length;
    return { key: g.key, title: g.title, items: g.items, done, total: g.items.length + g.loose.length };
  }).filter((g) => g.total);
}

/** Markiert, was seit dem älteren Stand fertig wurde („neu“), und den nächsten Punkt („jetzt“). */
function compare(now, before, next) {
  const old = new Map(before.flatMap((g) => g.items.map((i) => [`${g.key} ${i.id}`, i])));
  for (const g of now) {
    for (const i of g.items) {
      const was = old.get(`${g.key} ${i.id}`);
      i.fresh = i.done && !was?.done;
      i.freshParts = i.done ? 0 : Math.max(0, i.partsDone - (was?.partsDone ?? 0));
    }
  }
  const open = now.flatMap((g) => g.items).filter((i) => !i.done);
  const current = open.find((i) => i.id === next) ?? open.find((i) => i.partsDone) ?? open[0];
  if (current) current.current = true;
  return now;
}

/** „Modelle-ECC: …“ bzw. Notizen zu Unter-Agenten → { agents: [], skills: [] } oder null ohne Angabe. */
function usage(message, addedText = "") {
  const line = message.match(/^Modelle-ECC:\s*(.+)$/m)?.[1];
  if (line) {
    const part = (name) => (line.match(new RegExp(`${name}:\\s*([^|]*)`, "i"))?.[1] ?? "").split(/,\s*/).map((s) => plain(s).trim()).filter((s) => s && !/^keine?$/i.test(s));
    return { agents: part("Agents"), skills: part("Skills") };
  }
  const agents = [...addedText.replace(/\s+/g, " ").matchAll(/Unter-Agent `(\w+)`(?: mit der Rolle `([\w-]+)`)?/g)].map((m) => `${m[2] ?? "Review"} (${m[1]})`);
  return agents.length ? { agents: [...new Set(agents)], skills: [] } : null;
}

/** Commits zu Läufen bündeln: weniger als 30 Minuten Abstand = ein Lauf. */
function runsOf(commits) {
  const runs = [];
  for (const c of commits) {
    const last = runs[runs.length - 1];
    if (last && c.date - last.end < 30 * 60_000) {
      last.end = c.date;
      last.commits.push(c);
    } else runs.push({ start: c.date, end: c.date, commits: [c] });
  }
  for (const run of runs) {
    const found = run.commits.map((c) => c.usage).filter(Boolean);
    run.usage = found.length ? { agents: [...new Set(found.flatMap((u) => u.agents))], skills: [...new Set(found.flatMap((u) => u.skills))] } : null;
  }
  return runs;
}

function commitsSince(since, until) {
  const out = sh(["log", REF, "--no-merges", "--reverse", `--since=${since.toISOString()}`, `--until=${until.toISOString()}`, "--format=%x1e%H%x1f%cI%x1f%s%x1f%B%x1f", "--numstat"]);
  return out.split("\x1e").slice(1).map((raw) => {
    const [hash, date, subject, body, stat] = raw.split("\x1f");
    let lines = 0;
    let backlog = false;
    for (const row of stat.trim().split("\n")) {
      const [add, del, file] = row.split("\t");
      if (file === FILE) backlog = true;
      if (!file || add === "-" || /package-lock\.json$/.test(file)) continue;
      lines += Number(add) + Number(del);
    }
    let added = "";
    if (backlog && /^Backlog/.test(subject) && !/^Modelle-ECC:/m.test(body)) {
      const diff = sh(["show", "--format=", "--unified=0", hash, "--", FILE]);
      added = diff.split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++")).map((l) => l.slice(1)).join("\n");
    }
    return { hash, date: new Date(date), subject, lines, usage: usage(body, added) };
  });
}

const tokyo = (d) => new Date(d.getTime() + 9 * 3600_000).toISOString();
const clock = (d) => tokyo(d).slice(11, 16);
const german = (d) => tokyo(d).slice(0, 10).split("-").reverse().join(".");
const count = (names) => [...names.reduce((m, n) => m.set(n, (m.get(n) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1]);

function html({ since, until, runs, week, groups }) {
  const done = groups.reduce((s, g) => s + g.done, 0);
  const total = groups.reduce((s, g) => s + g.total, 0);
  const commits = runs.flatMap((r) => r.commits);
  const fresh = groups.flatMap((g) => g.items).reduce((s, i) => s + (i.fresh ? 1 : 0) + i.freshParts, 0);
  const tiles = [
    ["Neu erledigt", String(fresh), "Punkte und Teile"],
    ["Läufe", String(runs.length), runs.length ? `zuletzt ${clock(runs[runs.length - 1].end)} Uhr` : "keine neuen Commits"],
    ["Commits", String(commits.length), "auf claude/nightly"],
    ["Zeilen geändert", commits.reduce((s, c) => s + c.lines, 0).toLocaleString("de-DE"), "ohne Lockfiles und Medien"],
  ];
  const chips = (list, cls = "") => list.map((n) => `<span class="chip ${cls}">${esc(n)}</span>`).join("");
  const runRows = runs.map((r) => {
    const u = r.usage;
    const what = !u ? "<span class='muted'>keine Angabe der Nachtschicht</span>"
      : u.agents.length + u.skills.length ? `${u.agents.length ? `Agents ${chips(u.agents)}` : ""}${u.skills.length ? ` Skills ${chips(u.skills, "skill")}` : ""}` : "<span class='muted'>nicht benutzt</span>";
    return `<div class="run"><b>${clock(r.end)} Uhr</b> ${what}</div>`;
  }).join("") || "<div class='run muted'>Kein Lauf mit Commits in diesem Zeitraum.</div>";
  const used = week.filter((r) => r.usage && r.usage.agents.length + r.usage.skills.length);
  const names = count(used.flatMap((r) => [...r.usage.agents, ...r.usage.skills])).map(([n, c]) => `${n} ${c}×`).join(", ");
  const row = (i) => {
    const state = i.done ? "done" : i.partsDone ? "partial" : "open";
    const notes = [i.fresh ? "neu" : "", !i.done && i.parts ? `${i.partsDone} von ${i.parts} Teilen${i.freshParts ? `, ${i.freshParts} neu` : ""}` : ""].filter(Boolean);
    return `<li class="${state}${i.current ? " current" : ""}"><span class="dot">${{ done: "✓", partial: "◐", open: "" }[state]}</span><span>${esc(i.id)} ${esc(i.title)}${notes.map((n) => ` <em>${esc(n)}</em>`).join("")}${i.current ? " <strong>← jetzt</strong>" : ""}</span></li>`;
  };
  const bar = (g) => `<div class="progress"><div style="width:${(100 * g.done) / g.total}%"></div></div>`;
  const block = (g) => `<section><h3>${esc(g.title)} <span>${g.done} von ${g.total}</span></h3>${bar(g)}<ul class="tasks">${g.items.map(row).join("")}</ul></section>`;
  const openGroups = groups.filter((g) => g.done < g.total);
  const finished = groups.filter((g) => g.done === g.total);
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><style>
    @page { size: A4; margin: 14mm 14mm 12mm; }
    :root { --green:#1E9E5A; --ink:#17201B; --muted:#5F6862; --line:#E4E9E2; --tint:#DFF3E7; --warn:#A85B10; }
    body { font-family: Inter, "DejaVu Sans", sans-serif; color: var(--ink); font-size: 11pt; margin: 0; }
    header { display:flex; align-items:center; gap:14px; border-bottom: 3px solid var(--green); padding-bottom: 10px; }
    .logo { width:42px; height:42px; border-radius:10px; background:var(--green); display:flex; align-items:center; justify-content:center; font-size:22px; }
    h1 { font-size: 18pt; margin: 0; } .sub, .muted { color: var(--muted); } .sub { font-size: 9.5pt; }
    h2 { font-size: 13pt; margin: 12px 0 5px; break-after: avoid; } h3 { font-size: 11pt; margin: 10px 0 4px; break-after: avoid; } h3 span { color: var(--green); }
    .tiles { display:grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 12px; }
    .tile { background: var(--tint); border-radius: 10px; padding: 8px 10px; } .tile .v { font-size: 20pt; font-weight: 800; color: #167A45; } .tile .l { font-weight: 700; font-size: 9.5pt; } .tile .h { color: var(--muted); font-size: 8.5pt; }
    .progress { height: 9px; background: var(--line); border-radius: 5px; overflow: hidden; break-after: avoid; } .progress > div { height: 100%; background: var(--green); }
    ul.tasks { list-style: none; padding: 0; margin: 6px 0 0; columns: 2; column-gap: 18px; font-size: 10pt; }
    ul.tasks li { display:flex; gap:7px; align-items:flex-start; padding: 1.5px 0; break-inside: avoid; }
    .dot { width: 14px; height: 14px; border-radius: 50%; border: 1.5px solid #C9D2CB; flex: none; font-size: 9px; line-height: 14px; text-align: center; color:#fff; margin-top: 1px; }
    li.done .dot { background: var(--green); border-color: var(--green); } li.partial .dot { border-color: var(--green); color: var(--green); }
    li.open > span:last-child { color: var(--muted); } li.current > span:last-child { color: var(--ink); font-weight: 600; }
    em { font-style: normal; font-weight: 700; font-size: 8.5pt; color: var(--warn); } li strong { color: #167A45; }
    .ecc { border-left: 3px solid var(--green); padding: 2px 0 2px 10px; } .run { margin: 4px 0; }
    .chip { display:inline-block; font-size: 9pt; padding: 2px 8px; border-radius: 999px; background: var(--tint); margin: 1px 3px 1px 0; } .chip.skill { background: #E6ECFA; }
    .week { font-size: 9.5pt; color: var(--muted); margin: 6px 0 0; } .finished { font-size: 9.5pt; margin: 0; }
  </style></head><body>
    <header><div class="logo">🥣</div><div><h1>FoodTracker · Bericht ${german(until)}, ${clock(since)}–${clock(until)}</h1><div class="sub">Automatisch aus der Aufgabenliste der Nachtschicht · Zeiten in Japan-Zeit</div></div></header>
    <div class="tiles">${tiles.map(([l, v, h]) => `<div class="tile"><div class="v">${esc(v)}</div><div class="l">${esc(l)}</div><div class="h">${esc(h)}</div></div>`).join("")}</div>
    <h2>Modelle und ECC</h2><div class="ecc">${runRows}<p class="week">Letzte 7 Tage: in ${used.length} von ${week.length} Läufen benutzt${names ? ` – ${esc(names)}` : ""}. Angaben der Nachtschicht.</p></div>
    <h2>Checkliste: ${done} von ${total} erledigt</h2><div class="progress"><div style="width:${(100 * done) / Math.max(1, total)}%"></div></div>
    ${openGroups.map(block).join("")}
    ${finished.length ? `<h3>Ganz fertig</h3>${`<p class="finished">${finished.map((g) => `✓ ${esc(g.title)} (${g.total})`).join(" · ")}</p>`}` : ""}
  </body></html>`;
}

function playwright() {
  try {
    return require("playwright");
  } catch {
    return require(path.join(execFileSync("npm", ["root", "-g"], { encoding: "utf8", shell: process.platform === "win32" }).trim(), "playwright"));
  }
}

async function main() {
  const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
  const time = (s) => new Date(`${s}${s.length === 16 ? ":00" : ""}+09:00`);
  if (!arg("--seit") || Number.isNaN(+time(arg("--seit")))) throw new Error("--seit JJJJ-MM-TTThh:mm (Japan-Zeit) fehlt");
  const since = time(arg("--seit"));
  const until = arg("--bis") ? time(arg("--bis")) : new Date();
  const weekCommits = commitsSince(new Date(until - WEEK), until);
  const runs = runsOf(weekCommits.filter((c) => c.date >= since));
  const before = sh(["rev-list", "-1", `--before=${since.toISOString()}`, REF]).trim();
  const next = weekCommits.map((c) => c.subject.match(/als Nächstes (?:Aufgabe )?(V\d+\.\d+|\d+)/)?.[1]).filter(Boolean).pop();
  const now = checklist(sh(["show", `${REF}:${FILE}`]));
  const groups = compare(now, before ? checklist(sh(["show", `${before}:${FILE}`])) : now, /^\d+$/.test(next ?? "") ? `${next}.` : next);
  const browser = await playwright().chromium.launch();
  const page = await browser.newPage();
  await page.setContent(html({ since, until, runs, week: runsOf(weekCommits), groups }), { waitUntil: "load" });
  const out = path.resolve(arg("--aus") ?? "checkliste.pdf");
  await page.pdf({ path: out, format: "A4", printBackground: true });
  await browser.close();
  console.log(`${out}: ${runs.length} Läufe, ${groups.reduce((s, g) => s + g.done, 0)} von ${groups.reduce((s, g) => s + g.total, 0)} erledigt`);
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}

module.exports = { checklist, compare, usage, runsOf, html };
