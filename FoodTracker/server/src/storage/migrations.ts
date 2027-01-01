import type { Db } from "./db.js";

// Versionierte Änderungen am Aufbau der Datenbank. Beim Start führt der Server alle aus, die noch fehlen – jede in
// einer eigenen Transaktion, gemerkt in schema_migrations. Regeln: nur hinten anhängen, eine schon eingecheckte nie
// mehr ändern (Server, die sie schon ausgeführt haben, führen sie kein zweites Mal aus); SQL so schreiben, dass SQLite
// und Postgres es gleich verstehen (siehe db.ts).

export interface Migration {
  version: number;
  name: string;
  up: string[];
}

export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    name: "Konten, Sitzungen und Codes zum Zurücksetzen",
    up: [
      `CREATE TABLE users (
        id TEXT PRIMARY KEY,
        provider TEXT NOT NULL,
        provider_sub TEXT NOT NULL,
        email TEXT,
        name TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user',
        blocked INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        last_login_at TEXT NOT NULL,
        password_hash TEXT,
        email_verified INTEGER,
        UNIQUE (provider, provider_sub)
      )`,
      `CREATE TABLE sessions (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        expires_at TEXT NOT NULL
      )`,
      "CREATE INDEX sessions_by_user ON sessions (user_id)",
      "CREATE INDEX sessions_by_expiry ON sessions (expires_at)",
      `CREATE TABLE password_resets (
        user_id TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
        code_hash TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0
      )`,
      // Merkzettel der Speicherschicht, z. B. wann alte JSON-Dateien übernommen wurden.
      `CREATE TABLE storage_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )`,
    ],
  },
  {
    version: 2,
    name: "Abgleich mit der App (zuerst die Sicherung der Ernährungshistorie)",
    up: [
      // Ein Datensatz pro Besitzer („user:<Konto-ID>“ bzw. „device:<Geräte-ID>“), Art (z. B. „diary“) und Eintrags-ID:
      // Revision der letzten Änderung, deren Zeitpunkt (ISO-Text) und Inhalt als JSON – NULL ist eine Löschmarke.
      `CREATE TABLE sync_records (
        owner TEXT NOT NULL,
        kind TEXT NOT NULL,
        id TEXT NOT NULL,
        rev INTEGER NOT NULL,
        updated_at TEXT NOT NULL,
        data TEXT,
        PRIMARY KEY (owner, kind, id)
      )`,
      "CREATE INDEX sync_records_by_rev ON sync_records (owner, kind, rev)",
      // Zähler pro Besitzer und Art: die zuletzt vergebene Revision (storage/sync.ts).
      `CREATE TABLE sync_revisions (
        owner TEXT NOT NULL,
        kind TEXT NOT NULL,
        rev INTEGER NOT NULL,
        PRIMARY KEY (owner, kind)
      )`,
    ],
  },
  {
    version: 3,
    name: "Community-Rezepte, Favoriten, Fotos, Sterne, Meldungen und Admin-Änderungen",
    // Wer etwas getan hat, steht in author bzw. actor wie bisher in den JSON-Dateien: „user:<Konto-ID>“ oder die
    // Geräte-ID ohne Konto. Fotos liegen im Bildspeicher (storage/images.ts), hier nur ihr Schlüssel (image_key).
    up: [
      // Geteilte Rezepte: das Rezept als JSON, dazu Name (für die Suche) und das eigene Foto im Bildspeicher.
      `CREATE TABLE community_recipes (
        id TEXT PRIMARY KEY,
        author TEXT NOT NULL,
        author_name TEXT NOT NULL,
        name TEXT NOT NULL,
        created_at TEXT NOT NULL,
        recipe TEXT NOT NULL,
        image_key TEXT
      )`,
      "CREATE INDEX community_recipes_by_author ON community_recipes (author)",
      // Favoriten („Likes“) für geteilte Rezepte.
      `CREATE TABLE community_likes (
        recipe_id TEXT NOT NULL REFERENCES community_recipes (id) ON DELETE CASCADE,
        actor TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (recipe_id, actor)
      )`,
      "CREATE INDEX community_likes_by_actor ON community_likes (actor)",
      // Öffentliche Fotos in der Galerie eines Rezepts (Katalog, eigene und Community-Rezepte).
      `CREATE TABLE recipe_photos (
        id TEXT PRIMARY KEY,
        recipe_id TEXT NOT NULL,
        author TEXT NOT NULL,
        author_name TEXT NOT NULL,
        image_key TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
      "CREATE INDEX recipe_photos_by_recipe ON recipe_photos (recipe_id)",
      "CREATE INDEX recipe_photos_by_author ON recipe_photos (author)",
      `CREATE TABLE photo_ratings (
        photo_id TEXT NOT NULL REFERENCES recipe_photos (id) ON DELETE CASCADE,
        actor TEXT NOT NULL,
        stars INTEGER NOT NULL,
        PRIMARY KEY (photo_id, actor)
      )`,
      "CREATE INDEX photo_ratings_by_actor ON photo_ratings (actor)",
      // Sterne für Rezepte; das Rezept kann im Katalog, in der Community oder nur auf einem Gerät liegen.
      `CREATE TABLE recipe_ratings (
        recipe_id TEXT NOT NULL,
        actor TEXT NOT NULL,
        stars INTEGER NOT NULL,
        PRIMARY KEY (recipe_id, actor)
      )`,
      "CREATE INDEX recipe_ratings_by_actor ON recipe_ratings (actor)",
      // „Problem melden“.
      `CREATE TABLE recipe_flags (
        id TEXT PRIMARY KEY,
        recipe_id TEXT NOT NULL,
        author TEXT NOT NULL,
        reason TEXT NOT NULL,
        note TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
      "CREATE INDEX recipe_flags_by_recipe ON recipe_flags (recipe_id)",
      "CREATE INDEX recipe_flags_by_author ON recipe_flags (author)",
      // Änderungen von Admins an Katalogrezepten (admin/recipePatch.ts), die geänderten Felder als JSON.
      `CREATE TABLE recipe_overrides (
        recipe_id TEXT PRIMARY KEY,
        patch TEXT NOT NULL,
        updated_by TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
    ],
  },
  {
    version: 4,
    name: "Nachrichten aus dem Kontaktformular",
    // Nachrichten an den Betreiber (contact/messages.ts): liegen hier, bis sie per E-Mail weitergeleitet oder im
    // Admin-Bereich erledigt sind, höchstens CONTACT_KEEP_DAYS Tage. Mit Konto gehört die Nachricht dem Konto und geht
    // beim Löschen des Kontos mit; ohne Konto merkt sich der Server weder Geräte-ID noch IP-Adresse.
    up: [
      `CREATE TABLE contact_messages (
        id TEXT PRIMARY KEY,
        created_at TEXT NOT NULL,
        topic TEXT NOT NULL,
        name TEXT NOT NULL,
        email TEXT,
        message TEXT NOT NULL,
        language TEXT NOT NULL,
        platform TEXT,
        account_id TEXT REFERENCES users (id) ON DELETE CASCADE
      )`,
      "CREATE INDEX contact_messages_by_created ON contact_messages (created_at)",
      "CREATE INDEX contact_messages_by_account ON contact_messages (account_id)",
    ],
  },
  {
    version: 5,
    name: "KI-Kosten je Monat (Monatsdeckel)",
    // Geschätzte Kosten der Anfragen an Claude je Kalendermonat (UTC) in Millionstel Dollar und ihre Zahl (ai/budget.ts):
    // „all“ für alle zusammen, „anonymous“ für alle ohne Konto zusammen, „user:<id>“ je Konto. Je Konto und ohne Konto
    // nur bis zum Ende des Folgemonats, mit dem Konto sofort; die Summen für alle zusammen bleiben.
    up: [
      `CREATE TABLE ai_spend (
        month TEXT NOT NULL,
        payer TEXT NOT NULL,
        micro_usd INTEGER NOT NULL,
        requests INTEGER NOT NULL,
        PRIMARY KEY (month, payer)
      )`,
      "CREATE INDEX ai_spend_by_payer ON ai_spend (payer)",
    ],
  },
  {
    version: 6,
    name: "Google mit einem Konto mit Passwort verknüpft",
    // Weitere Anmeldungen eines Kontos (auth/users.ts, loginGoogle): Meldet sich jemand mit Google an, dessen von Google
    // bestätigte Adresse schon ein Konto mit Passwort hat, und bestätigt das mit dem Passwort, meldet diese
    // Google-Kennung (provider_sub = „sub“ im Token) danach immer dieses Konto an. Geht mit dem Konto.
    up: [
      `CREATE TABLE user_logins (
        provider TEXT NOT NULL,
        provider_sub TEXT NOT NULL,
        user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        PRIMARY KEY (provider, provider_sub)
      )`,
      "CREATE INDEX user_logins_by_user ON user_logins (user_id)",
    ],
  },
  {
    version: 7,
    name: "Tag der letzten Anfrage je Gerät mit Sicherung (Speicherfrist)",
    // Speicherfrist der Tagebuch-Sicherung ohne Konto (storage/retention.ts, Datenschutzerklärung B5): Tag (UTC,
    // JJJJ-MM-TT) der letzten Anfrage je Geräte-Kennung, nur für Geräte mit Sicherung. Kam 12 Monate keine Anfrage,
    // löscht der Server die Sicherung samt dieser Zeile; ist die Sicherung weg, auch nur die Zeile.
    up: [
      `CREATE TABLE device_activity (
        device TEXT PRIMARY KEY,
        last_seen TEXT NOT NULL
      )`,
      "CREATE INDEX device_activity_by_last_seen ON device_activity (last_seen)",
    ],
  },
  {
    version: 8,
    name: "Einwilligungen mit Fassung, Zeitpunkt und Widerruf (Nachweis)",
    // Nachweis der Einwilligungen (Art. 7 Abs. 1 DSGVO, consent/store.ts): je Besitzer („user:<id>“ bzw.
    // „device:<Geräte-Kennung>“) und Art (diary, sync, ai) jedes Zustimmen und jeder Widerruf mit der Fassung des Texts
    // und dem Zeitpunkt – ohne Inhalte. `at` ist je Besitzer und Art streng steigend (ISO mit Millisekunden, Textvergleich
    // = Zeitvergleich). Geht mit dem Konto; die eines Geräts löscht die Speicherfrist (storage/retention.ts).
    up: [
      `CREATE TABLE consent_events (
        owner TEXT NOT NULL,
        kind TEXT NOT NULL,
        at TEXT NOT NULL,
        action TEXT NOT NULL,
        version INTEGER NOT NULL,
        PRIMARY KEY (owner, kind, at)
      )`,
    ],
  },
  {
    version: 9,
    name: "Nach dem Löschen von vorn abgleichen (Grenze je Besitzer und Art)",
    // Widerruf mit Konto (storage/sync.ts, clear): Der Server löscht die Datensätze, behält aber den Zähler – er springt
    // um eins weiter, und cleared_rev merkt sich diese Grenze. Kennt eine App nur Revisionen davor, hat sie vor dem
    // Löschen abgeglichen und gleicht von vorn ab (reset); sonst ginge, was sie schon hochgeladen hatte, nie wieder hoch.
    // 0 = nie gelöscht.
    up: ["ALTER TABLE sync_revisions ADD COLUMN cleared_rev INTEGER NOT NULL DEFAULT 0"],
  },
  {
    version: 10,
    name: "Größe der Fotos im Bildspeicher (Platz je Konto)",
    // Speicherplatz für Fotos je Konto (storage/photoQuota.ts, Backlog Aufgabe 19): je Datei im Bildspeicher ihre Größe,
    // ohne Besitzer – wem ein Foto gehört, steht weiter nur bei den Daten selbst. Fotos von vor dieser Migration liest der
    // Server beim ersten Zählen einmal aus dem Bildspeicher.
    up: ["CREATE TABLE image_sizes (image_key TEXT PRIMARY KEY, bytes INTEGER NOT NULL)"],
  },
  {
    version: 11,
    name: "Haushalte: Mitglieder und Einladungen",
    // Haushalt teilen (Backlog V5.8, household/store.ts): Ein Konto ist höchstens in einem Haushalt (user_id ist der
    // Schlüssel der Mitgliedschaft), Rolle „owner“ (Verwaltung) oder „member“. Einladungen nur mit der SHA-256-Prüfsumme
    // des Codes, 7 Tage gültig; eine benutzte bzw. zurückgezogene Einladung löscht der Server. Mitgliedschaften gehen mit
    // dem Konto, Einladungen mit dem Haushalt.
    up: [
      `CREATE TABLE households (
        id TEXT PRIMARY KEY,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE household_members (
        user_id TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
        household_id TEXT NOT NULL REFERENCES households (id) ON DELETE CASCADE,
        role TEXT NOT NULL,
        joined_at TEXT NOT NULL
      )`,
      "CREATE INDEX household_members_by_household ON household_members (household_id)",
      `CREATE TABLE household_invites (
        id TEXT PRIMARY KEY,
        household_id TEXT NOT NULL REFERENCES households (id) ON DELETE CASCADE,
        code_hash TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL
      )`,
      "CREATE INDEX household_invites_by_household ON household_invites (household_id)",
    ],
  },
];

/** Die Datenbank wurde schon von einer neueren Server-Fassung umgebaut – lieber nicht starten als Daten verderben. */
export class DatabaseTooNewError extends Error {
  constructor(
    readonly found: number,
    readonly known: number,
  ) {
    super(
      `Die Datenbank ist neuer als dieser Server (Stand ${found}, dieser Server kennt bis ${known}). ` +
        "Bitte den neuesten Stand holen (start-test.cmd macht das beim Start selbst) und neu starten.",
    );
  }
}

/** Führt fehlende Migrationen aus und liefert deren Nummern (leer, wenn alles auf dem Stand war). */
export async function migrate(db: Db, migrations: readonly Migration[] = MIGRATIONS): Promise<number[]> {
  const applied = await appliedVersions(db);
  const known = Math.max(0, ...migrations.map((m) => m.version));
  const newest = Math.max(0, ...applied);
  if (newest > known) throw new DatabaseTooNewError(newest, known);
  const done: number[] = [];
  for (const migration of [...migrations].sort((a, b) => a.version - b.version)) {
    if (applied.has(migration.version)) continue;
    await db.transaction(async (tx) => {
      for (const sql of migration.up) await tx.run(sql);
      await tx.run("INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)", [
        migration.version,
        migration.name,
        new Date().toISOString(),
      ]);
    });
    done.push(migration.version);
  }
  return done;
}

/** Schon ausgeführte Migrationen; beim allerersten Start wird die Tabelle dafür angelegt. */
async function appliedVersions(db: Db): Promise<Set<number>> {
  const read = async () => new Set((await db.all<{ version: number | string }>("SELECT version FROM schema_migrations")).map((r) => Number(r.version)));
  try {
    return await read();
  } catch {
    // Noch keine Tabelle (erst nachsehen statt immer CREATE … IF NOT EXISTS – das versteht pg-mem in den Tests nicht).
    await db.run("CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)");
    return read();
  }
}
