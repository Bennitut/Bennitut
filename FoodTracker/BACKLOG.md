# FoodTracker – Backlog

Priorisierte Aufgabenliste für die automatische „Nachtschicht“. Pro Lauf wird die oberste offene
Aufgabe erledigt (bei großen Aufgaben ein abgeschlossener Teilschritt), abgehakt und mit Datum und
einer Zeile Notiz versehen. Neue Bugs und Ideen landen unter „Ideen und Erkenntnisse“ und werden
später priorisiert – Stabilität und Bedienbarkeit vor neuen Funktionen.

Vor jedem Commit: `cd server && npm run check` und `cd app && npm run check` (Typecheck, Lint und `npm test`),
bei Web-relevanten Änderungen zusätzlich `cd app && npm run web:export && npm run web:smoke`
(Rauchtest im headless Chromium, braucht Playwright). Nach Änderungen an dieser Datei oder an `reports/`:
`node --test reports/make-report.test.cjs` – prüft, dass der Tagesbericht alles Erledigte findet. Erledigtes
heißt hier immer „✅ … erledigt TT.MM.JJJJ“, neue Punkte unter „Ideen und Erkenntnisse“ enden mit „(TT.MM.JJJJ)“
(Einzelheiten im Kopf von `reports/make-report.cjs`).
**Arbeitsweise: Modelle und ECC (Benjamins Wunsch vom 27.12.2026, im Chat).** Ziel: weniger Nutzungslimit je Lauf. Gilt
für jeden Lauf und ersetzt das bisherige Verbot von Unter-Agenten für das, was hier steht; alle übrigen Regeln bleiben.
(1) **Das Hauptmodell** plant, teilt die Arbeit auf, entscheidet, prüft jedes Ergebnis am Diff und an den Checks und
schreibt schwierige Logik selbst (Planer, Abgleich, Anmeldung, Datenbank, Datenschutz).
(2) **Abgeben** mit dem Agent-Werkzeug und ausdrücklich gesetztem `model`: `haiku` für Suchen im Code, lange Checks
und Rauchtests ausführen und nur Fehler melden, README und Tagesbericht; `sonnet` für klar beschriebene
Umsetzung nach Muster, Tests, Übersetzungen, Screenshots und Review. Nie ein stärkeres Modell als das Hauptmodell.
(3) **Sparsam:** ein Unter-Agent nach dem anderen, höchstens etwa vier je Lauf, mit genauem Auftrag (Dateien, Ziel, Checks)
und kurzer Antwort (höchstens 15 Zeilen). Kleinigkeiten selbst erledigen – ein neuer Agent liest sich erst ein. Unter-Agenten
committen und pushen nicht.
(4) **ECC** liegt in `.claude/` (`.claude/ECC.md`): Nach dem Auschecken von `claude/nightly` mit register_repo_root laden. Sind
Skills oder Agents danach nicht gelistet, die passende Datei lesen (`.claude/skills/<Name>/SKILL.md`,
`.claude/agents/<Name>.md`) und einem `general-purpose`-Agenten als Rolle mitgeben. **Ändert ein Lauf Code, gehören
dazu** (Benjamins Wunsch vom 01.01.2027: ECC soll wirklich genutzt werden): vor der Arbeit ein bis drei passende Skills
lesen, nie alle, und vor dem Commit ein Review durch den passenden ECC-Agenten. Reine Logik: `typescript-reviewer`,
Bildschirme: `react-reviewer`, Anmeldung, Rechte und persönliche Daten: `security-reviewer`, Migrationen:
`database-reviewer`. Passend sind oft `ecc-react-native-rules`, `i18n-sync`, `database-migrations`, `accessibility`,
`security-review` sowie die Agents `code-explorer`, `react-reviewer`, `typescript-reviewer` und `security-reviewer`.
(5) **Vorrang:** Die Anweisungen der Nachtschicht und dieses Repo gehen ECC vor: nichts global installieren, keine
MCP-Server einrichten, keine Rückfragen im Lauf, deutsche Commit-Messages, nicht mergen, kein `package-lock.json` löschen.
(6) **Nachweis:** Der letzte Backlog-Commit jedes Laufs endet im Text mit genau einer Zeile, vor den Co-Authored-By-Zeilen:
`Modelle-ECC: Agents: react-reviewer (sonnet), Suche (haiku) | Skills: i18n-sync` – Unter-Agenten mit Modell, Skills mit
Namen, nur was in diesem Lauf wirklich lief bzw. gelesen wurde, auch Skills anderer Plugins; sonst `Modelle-ECC: keine`.
Daraus baut `reports/checkliste.cjs` die erste Seite des 4-Stunden-Berichts (Test: `node --test reports/checkliste.test.cjs`).
Dieselbe Zeile steht in der Abschlusszusammenfassung.
**Nur noch ein Bericht am Tag (Benjamins Wunsch vom 01.01.2027, gegen 22:40 Uhr, im Chat):** Der „FoodTracker
4-Stunden-Bericht“ heißt jetzt „FoodTracker Tagesbericht“ und kommt einmal täglich gegen 22 Uhr. Wo hier oder in den
Anweisungen der Nachtschicht „4-Stunden-Bericht“ steht, ist er gemeint. Die Nachtschicht schickt Benjamin selbst nichts mehr:
keine PDF, kein SendUserFile, keine Push-Benachrichtigung; sie arbeitet und hält BACKLOG.md und den PR aktuell. Das Widget
„Pantry Mate Status“ liest diese Datei alle 30 Minuten: Checkboxen `- [ ] **V5.6 …**` und „erledigt TT.MM.JJJJ“ deshalb im
bisherigen Format lassen und nach jedem fertigen Teilschritt pushen.
**Benjamins Antworten vom 01.01.2027 (gegen 22:40 Uhr, im Chat per Auswahlmenü):** (1) Erste Einnahme: **Premium-Abo**.
(2) Zielgruppen: Fitness, Familien, Studierende, vegetarisch/vegan; Werbung startet mit **Studierenden mit kleinem Budget**.
(3) Testteam: Er sucht noch Leute. (4) Store-Gebühren erst ab etwa **20 aktiven Nutzern**. (5) Bekannt machen über TikTok und
Instagram Reels, YouTube Shorts, Reddit und Foren, Google-Suche mit Rezeptseiten; veröffentlichen nur er selbst. (6) Nur im
Premium: **KI-Funktionen** sowie **detaillierte Nährwerte und Verlauf**; die genaue Grenze und der Preis sind noch offen,
deshalb vorerst nichts sperren und keine Zahlung einbauen. (7) Wird das Nutzungslimit knapp, gehen **neue Funktionen** vor:
Die Reihenfolge Vorrang 5, Vorrang 6, Aufgaben, Vorrang 7 bleibt.
Die Nachtschicht läuft seit 27.12.2026 alle 4 Stunden (Benjamins Entscheidung); PR #3 ist am 27.12.2026 gemergt, die
Adresse des Render-Servers steht seitdem als Vorgabe im Pages-Workflow (Variable `FOODTRACKER_API_URL` nicht mehr nötig).

Der Nachtschicht-PR hat keine Größengrenze mehr (Benjamins Entscheidung vom 24.11.2026): Neue Funktionen kommen in den
offenen PR, Benjamin mergt, wann er Zeit hat. Die PR-Beschreibung trotzdem kurz halten.
PR #2 (Nachtschicht KW 48) ist am 08.12.2026 gemergt, PR #3 (KW 50) am 27.12.2026 um 0:22 Uhr; seitdem ist #4 (KW 52,
als Entwurf angelegt) der offene Nachtschicht-PR (`claude/nightly` → `feature/food-tracker-app`). Die Web-Version läuft unter https://bennitut.github.io/Bennitut/.
Antwort zur Telefonnummer im Impressum (08.12.2026): Variante 1 – sie bleibt bis Weg (b), dann aufs Kontaktformular umstellen
(umgestellt am 18.12.2026 mit dem Schluss von V0.2; seitdem braucht der Pages-Workflow die Variable `FOODTRACKER_API_URL`).

**Stand 05.12.2026, 5 Uhr:** Seit Benjamins Wunsch vom 24.11.2026, 23:22 Uhr, ist der **Server im Internet mit
Konten, dauerhafter Speicherung und Reel-Import Vorrang 1** (Abschnitt gleich unten): pro Lauf ein abgeschlossener, grüner
Teilschritt in der Reihenfolge 9.1 bis 9.5. 9.1 ist seit 26.11. fertig (Konten mit E-Mail und Passwort in Server und App,
Übernahme der Gerätedaten beim Anmelden, Einwilligung vor der ersten KI-Funktion mit Eltern-Hinweis, kein Mindestalter).
Seit 27.11. gibt es die Speicherschicht (SQLite-Datei oder Postgres mit `DATABASE_URL`, versionierte Migrationen); dort
liegt alles, was der Server speichert – Konten, Sitzungen, Tagebuch-Sicherung (in einer allgemeinen Tabelle für den
Abgleich), Community-Rezepte, Favoriten, Fotos, Sterne, Meldungen und Admin-Änderungen –, die Fotos selbst als Dateien
im Bildspeicher (`data/photos/`). Seit 27.11., 6 Uhr gleicht die App mit Konto auch **Plan mit Einkaufsliste, Vorrat und
Essgewohnheiten** zwischen den Geräten ab (9.2 Teil 4), seit 7 Uhr auch **eigene und importierte Rezepte mit Fotos,
Favoriten und Rezepttexte** (Teil 5; die Fotos legt der Server in den Bildspeicher des Kontos, auf dem Gerät bleiben sie
offline sichtbar), seit 11 Uhr auch **eigene Fotos der Galerie** („Nur ich“ und öffentliche, Teil 6), seit 12 Uhr die
**Server-Adresse** (Teil 7: unter 👤 Profil → Server änderbar, fest mit `EXPO_PUBLIC_API_URL`, Abgleich-Marken an die
Kennung der Datenbank gebunden) – damit ist 9.2 fertig. Seit 16 Uhr gibt es das **Dockerfile** für den Server im
Internet (9.3 Teil 1: Health-Check `/api/health/live`, Web-Version auf GitHub Pages per CORS voreingestellt, Dev-Login im
Betrieb aus; `npm run docker:smoke`), seit 17 Uhr den **Objektspeicher für Fotos** (9.3 Teil 2: Bucket mit
S3-Schnittstelle über `S3_*`, z. B. bei Neon, Cloudflare R2, Backblaze B2 oder Supabase; Umzug mit `npm run
photos:copy`), seit 18 Uhr die **Anleitung `docs/SERVER-HOSTING.md`** (9.3 Teil 3: Weg (a) Laptop mit Cloudflare
Tunnel, Weg (b) Render mit Neon, „KI vom Laptop“ über die neue Weiterleitung `npm run ollama:relay` mit Schlüssel; kein
Dev-Login über Tunnel oder Proxy), seit 21 Uhr die **Sicherheit im Server** (9.3 Teil 4: nur über https,
Rate-Limits für alle Anfragen, KI und Uploads, Größengrenzen je Schnittstelle, Protokolle ohne Geheimnisse,
`TRUST_PROXY=cloudflare`; die App nimmt kein `http://` ins Internet mehr an), seit 22 Uhr **Teil B der
Datenschutzerklärung für beide Wege** (9.3 Teil 5: `BETRIEB` in `app/src/legal/angaben.ts` wählt Weg a oder b und die
KI, Texte zu Cloudflare, Render, Neon und Anthropic nach deren Verträgen; Einwilligung in Fassung 2 mit „KI vom
Laptop“). Seit 03.12. gleicht die App auch mit einem **älteren Server** ab (9.3 Teil 6: der Server übergeht Arten, die er
nicht kennt, die App lässt sie warten, ohne ständig neu zu fragen, und sagt es im Profil) – damit ist 9.3 fertig. Seit
03.12., 21 Uhr gibt es den **Reel-Import in der App** (9.4 Teil 1: Knopf „📋 Einfügen“ – auf dem iPhone der von iOS
ohne Rückfrage –, der Link kommt aus geteiltem Text ohne Tracking-Angaben, „Teilen“ an die installierte Web-App auf
Android, gespeichertes Video auch im Browser; YouTube-Links nimmt die App, sobald der Server sie in `/api/health`
nennt). Seit 22 Uhr **liest der Server Links mit öffentlichen Angaben, auch YouTube** (9.4 Teil 2: Titel, Kanal,
Vorschaubild über oEmbed, die Beschreibung mit `YOUTUBE_API_KEY` über die offizielle API, sonst aus der öffentlichen
Seite; ohne lesbare Beschreibung bittet die App um Caption oder Video, statt die KI raten zu lassen). Seit 04.12., 1 Uhr
**wertet der Server hochgeladene Videos aus** (9.4 Teil 3, Server: Hintergrundauftrag mit Hochladen in eine Datei,
Standbilder und Ton mit ffmpeg, Gesprochenes über einen Whisper-Server unter `WHISPER_URL`, dann die KI; Einwilligung
in Fassung 3, ffmpeg im Docker-Image). Seit 3 Uhr **lädt die App das Video hoch** (9.4 Teil 3, App: Fortschritt,
Schritte der Auswertung, „Abbrechen“, Hinweis zum Ton; Einwilligung in Fassung 3) – damit ist 9.4 fertig. Seit 7 Uhr
ist **9.5 fertig** (alle Checks grün; `npm run web:e2e` spielt Konto, Abmelden, Browserdaten löschen, Anmelden und den
Reel-Import mit Testvideo Ende zu Ende durch) – **damit ist Vorrang 1 fertig**. Benjamins Antwort auf die Frage nach dem
Hosting-Weg (04.12.2026, 07:18): **erst Weg (a), Laptop mit Cloudflare Tunnel und Ollama, später Render mit Neon (b)** –
in `BETRIEB` eingetragen (unter „Offene Fragen“). Seit 04.12., 9 Uhr kommen **alle 177 Rezeptfotos aus dem eigenen
Projekt** (Vorrang 2, Antwort 2: verkleinert in `app/assets/recipes/`, zusammen 12 MB, `cd server && npm run
photos:recipes`; keine Anfrage mehr an Wikimedia oder Flickr, Datenschutzerklärung angepasst). Seit 04.12., 13 Uhr gibt
es das **Kontaktformular** (Antwort 6: 👤 Profil → ✉️ Kontakt; mit Server an `POST /api/contact` und von dort per E-Mail an
`CONTACT_EMAIL` oder in den Admin-Bereich, ohne Server über die E-Mail-App) – damit ist Vorrang 2 fertig. Die Frage nach
der Telefonnummer im Impressum steht unter „Offene Fragen“. Seit 04.12., 15 Uhr läuft die Daueraufgabe „Videos je
Sprache“ (der Rest von 8.3) wieder: Englisch 188 von 236 (Stand 21 Uhr). Seit 04.12., 17 Uhr gibt es das
**Monetarisierungskonzept** (Punkt 8, `docs/MONETARISIERUNG.md`), seit 19 Uhr nimmt Claude **je Funktion das günstigste
Modell, das taugt**, und das Serverfenster zeigt die geschätzten Kosten jeder KI-Anfrage (Punkt 9, Teil 1); seit 21 Uhr
beantwortet der Server **gleiche KI-Anfragen 24 Stunden lang aus dem Zwischenspeicher** (Punkt 9, Teil 2; nicht die
KI-Wünsche im Plan). Seit 05.12., 1 Uhr gilt mit Claude ein **Monatsdeckel für die KI-Kosten** (Punkt 9, Teil 3:
Standard 5 $ für alle zusammen und 1 $ je Konto, ohne Konto alle gemeinsam; danach meldet die App bis zum Monatsersten,
dass das KI-Budget aufgebraucht ist) – damit ist Punkt 9 fertig. Seit 05.12., 3 Uhr ist **Punkt 10 fertig**
(Store-Vorbereitung ohne Konten: `app/eas.json` mit development, preview und production, geprüft mit EAS CLI 27.11.0;
Store-Texte Deutsch und Englisch in `docs/store/` mit Test der Grenzen; Kosten, Hürden und Ablauf in
`docs/store/README.md`; nichts gebaut oder eingereicht) – damit sind alle zehn Aufgaben erledigt. Seit 05.12., 5 Uhr
sind die **Ideen priorisiert** (Aufgaben 11–21 unten: zuerst Fehler und Bedienbarkeit, dann Datenschutz und Grenzen,
bevor andere den Server nutzen, dann die Store-Vorbereitung); seit 6 Uhr fragt **„Löschen“ auch im Browser nach**
(Aufgabe 11, vorher tat es dort nichts). Seit 08.12., 11 Uhr sind die **kleinen Fehler in der Oberfläche** behoben
(Aufgabe 12: Tab-Leiste bei 360 px in fünf Sprachen, Orange mit genug Kontrast, Chips mit Zustand im Browser,
Anzeigename nur mit Server, KI-Fehlermeldungen ohne Hinweise für den Betrieb, Englisch amerikanisch, französische
Mail mit „vous“). Seit 08.12., 17 Uhr ist **V3.1 fertig** (KI-Zeitüberschreitung beim Import: Der Server lädt das
Modell vorher eigens und meldet, ob es auf der Grafikkarte rechnet; die App zeigt „Die KI wird gestartet …“). Seit
08.12., 19 Uhr ist **V3.2 fertig** (ffmpeg für den Video-Upload: `start-test.cmd` installiert es bei Bedarf mit
winget, der Server findet es im Ordner von winget auch ohne PATH). Seit 08.12., 23 Uhr ist **V3.3 Teil 1 fertig**
(Server: Die Google-Anmeldung legt neben einem Konto mit Passwort zur selben Adresse kein zweites an, sondern verknüpft
nach dem Passwort; geprüft: in Expo Go geht Google nicht, im Browser kommt der Knopf mit Teil 2). Seit 09.12., 1 Uhr
ist **V3.3 Teil 2 fertig** (App: im Browser nach dem eigenen Knopf der von Google, Frage nach dem Passwort zum
Verknüpfen oder eigenes Konto, in Expo Go ein Satz statt des Knopfs; `npm run web:google`). Seit 09.12., 3 Uhr ist
**V3.3 fertig** (Teil 3: Anleitung `docs/GOOGLE-ANMELDUNG.md`, Datenschutzerklärung B2, Zeile „Google-Anmeldung“ im
Serverfenster); die Client-ID hat Benjamin am 09.12. angelegt (steht in `.env.example` und im Pages-Workflow). Seit 09.12., 5 Uhr ist **V3.4 Teil 1
fertig** (Farbschema hell und dunkel für alle Bildschirme, die App folgt dem Gerät; Kontrast nach WCAG AA in beiden
Schemata, hell dafür ein dunkleres Grün). Seit 09.12., 7 Uhr ist **V3.4 fertig** (Teil 2: Auswahl „Darstellung“ im
Profil – Automatisch, Hell, Dunkel –, mit Konto abgeglichen, am Handy auch für Tastatur und Systemdialoge, im Browser
für die Browserleiste; Screenshots beider Modi für den Tagesbericht) – **damit ist Vorrang 3 fertig**.
Seit 09.12., 11 Uhr ist **Aufgabe 13 fertig** (Wünsche im Plan und Anzeigename zeigen nach einem Abgleich den neuen
Text, Weitertippen baut darauf auf), seit 13 Uhr **Aufgabe 14** (Tauschen und „Neu planen“ lassen Vergangenes und
Gegessenes, wie es war, ohne 🔒; der Haken „Gegessen“ wandert mit dem Gericht). Danach hat Benjamin am 09.12. im Chat
neue Wünsche geschickt: **Vorrang 4** (Historie für immer, Tage einzeln ändern, Gäste pro Tag) und **Vorrang 5**
(Kochmodus bis Haushalt teilen) gehen deshalb Aufgabe 15 vor. Seit 09.12., 17 Uhr ist **V4.1 Teil 1 fertig** (geprüft,
was die Historie begrenzt; die Ansicht öffnet mit „Alles“ und merkt sich die Wahl; „Wird für immer gespeichert“), seit
19 Uhr **Teil 2** (vergangene Plan-Tage bleiben nach einem neuen Plan unter „🕘 Verlauf“ im Plan, vorerst nur auf dem
Gerät). Seit 10.12., 21 Uhr ist **V4.1 fertig** (Teil 3: der Verlauf gleicht sich mit dem Konto ab – je Tag ein
Eintrag, ohne Löschmarken, im Export, mit dem Konto gelöscht). Seit 11.12.2026, 3 Uhr ist **V0.1 Teil 1 fertig** (Rechtstexte auf Weg b ohne KI: Brevo, Neon, Protokoll bei
Render, Google mit Einwilligung durch das Tippen), seit 5 Uhr **V0.1 Teil 2a** (der Server löscht die Sicherung ohne
Konto nach 12 Monaten ohne Anfrage und Meldungen nach 12 Monaten), seit 9 Uhr **Teil 2b, Schritt 1** („Sicherung auf
dem Server löschen“ im Profil ohne Konto, danach bleibt die Sicherung auf dem Gerät aus, bis man sie einschaltet;
Speicherdauer in B6), seit 11 Uhr **Schritt 2** („Bewertung zurücknehmen“ für Rezepte und Fotos, Speicherdauer in B4)
– damit ist V0.1 Teil 2 fertig. Seit 15 Uhr ist **V0.1 fertig** (Teil 3: „Liefern lassen“ nur, wenn der Server einen
Anbieter nennt, den Demo-Lieferdienst nur mit `DELIVERY_DEMO=1`; der Abschnitt zum Lieferdienst in Teil B ist entfallen,
**seitdem heißen B6–B8 jetzt B5–B7** – ältere Einträge hier nennen die alten Nummern). Seit 17 Uhr ist **V0.2 Teil 1
fertig** (Server: Einwilligungen je Konto bzw. Gerät mit Fassung, Zeitpunkt und Widerruf nachweisbar, `/api/consents`;
ein Widerruf löscht die Sicherung bzw. das Abgeglichene). Seit 21 Uhr ist **V0.2 Teil 2a fertig** (App: das Tagebuch geht
erst nach „Ja, sichern“ auf den Server – Frage auf „Heute“ und im Profil, „Sicherung ausschalten“ widerruft und löscht,
mit Konto gilt die Einwilligung des Kontos; B5 ohne Platzhalter). Seit 23 Uhr ist **V0.2 Teil 2b fertig** (Server: das
Tagebuch nur mit Einwilligung, sonst 403 `consent_required` – die App fragt dann neu bzw. bleibt nach einem Widerruf aus,
auch wenn der mitten in einen Abgleich fällt; beim Anmelden kommt die Sicherung des Geräts nur mit Einwilligung ins
Konto, sonst löscht der Server sie). Seit 12.12.2026, 3 Uhr ist **V0.2 Teil 3a fertig** (Server: Nach einem Widerruf mit
Konto gleichen die anderen Geräte des Kontos von vorn ab – der Zähler bleibt als Grenze, Migration 9), seit 5 Uhr **Teil
3b** (App: Abgleich mit dem Konto erst nach „Ja, abgleichen“ – Frage nach der Anmeldung auf „Heute“, im Plan und oben im
Profil, „Abgleich ausschalten“ widerruft und löscht; B6 ohne Platzhalter). Seit 17.12.2026, 21 Uhr ist **V0.2 Teil 3
fertig** (Teil 3c: der Server nimmt den Abgleich mit dem Konto nur mit dessen Einwilligung an, sonst 403 – nach einem
Widerruf auf einem anderen Gerät bleibt die App auch hier aus, kennt der Server keine Einwilligung, fragt sie neu),
seit 21 Uhr auch **Aufgabe 21** (npm audit in `app/`: `cross-spawn` 7.1.2 und `minimatch` für ESLint; was noch auf
Expo bzw. zwei Wochen alte Fassungen wartet, ist Aufgabe 22, frühestens 30.12.2026). Seit 23 Uhr ist **V0.2 Teil 4
fertig** (die Einwilligung in die KI-Funktionen weist der Server nach; mit Konto gilt die des Kontos – wer sich mit einem
anderen Konto anmeldet, wird gefragt –, eine ältere Zustimmung trägt die App einmal nach; B3). Seit 18.12.2026, 3 Uhr
ist **V0.2 Teil 5 fertig** (ins Nutzerverzeichnis nur mit Zustimmung – beim Registrieren oder im Profil, voreingestellt
aus; die Suche dort findet niemanden mehr über die E-Mail-Adresse; B2). Seit 5 Uhr ist **V0.2 fertig** (Schluss: Teil
B ohne Platzhalter, im Impressum das Kontaktformular statt der Telefonnummer – **vor dem Mergen muss die
Repository-Variable `FOODTRACKER_API_URL` stehen**, sonst baut der Pages-Workflow keine neue Web-Version; anlegen
Benjamin bzw. Claude im Chat); weiter mit V0.3 (Aufgabe 19). Seit 18.12.2026, 9 Uhr ist **V0.3 Teil 1a fertig** (Server:
höchstens 50 MB Fotos je Konto – eigene Rezepte, „Nur ich“-Fotos, Galerie und geteilte Rezepte zusammen, `PHOTO_QUOTA_MB`;
der Abgleich speichert darüber das Rezept ohne das neue Foto, Galerie und Teilen melden 413 `storage_full`), seit 11 Uhr
**Teil 1b** (die App zeigt im Profil „📷 Fotos im Konto: 12,3 von 50 MB“, nach einem Abgleich ohne Platz auf „Heute“ und
im Profil den Hinweis, dass neue Fotos vorerst auf dem Gerät bleiben, und bei der Galerie die Meldung des Servers), seit
15 Uhr **Teil 2a** (App: öffentliche Fotos und Teilen nur mit Konto – ohne Konto bleibt ein neues Foto „Nur ich“ mit
Hinweis, das eigene Rezept zeigt „Teilen geht nur mit Konto“ und „Anmelden oder registrieren“; B4 angepasst), seit
17 Uhr **Teil 2b** (der Server nimmt öffentliche Fotos und geteilte Rezepte nur noch mit Konto an, sonst `401
account_required`; eine abgelaufene Sitzung meldet sich, statt still unter der Geräte-Kennung zu speichern) – damit ist
V0.3 Teil 2 fertig. Seit 21 Uhr ist **Teil 3** fertig (Fotos für die Erkennung gehen verkleinert als JPEG hinaus: eine
Mahlzeit mit höchstens 1600 Pixeln, ein Kassenbon mit höchstens 2576 – mehr liest Claude nicht; ein Foto, das sich nicht
öffnen lässt, gar nicht), seit 23 Uhr **Teil 4** (Admin-Änderungen an Katalogrezepten nehmen als Foto nur ein
Katalogfoto mit dessen Bildnachweis oder ein eigenes als data-URI, sonst `400 foreign_image`). Seit 19.12.2026, 1 Uhr
ist **V0.3 fertig** (Teil 5: „Abbrechen“ beim Video-Import trennt auch die Verbindung zu Claude, Ollama und Whisper;
eine abgebrochene Anfrage an Claude zählt geschätzt zum Monatsdeckel). Seit 3 Uhr ist **V0.4 fertig** (Anleitung
`docs/TESTER.md` auf Deutsch und Englisch, Promo-Clips neu aufgenommen) – **damit ist „Vorrang 0: Testversion für das
Testteam“ fertig**. Seit 5 Uhr ist **V4.2 Teil 1 fertig** (Logik `lib/dayEdit.ts`: ein Gericht eines Tages ersetzen,
entfernen oder hinzufügen, ohne dass sich andere Tage ändern; die Einkaufsliste rechnet nur die betroffenen Zutaten nach,
auch in den Folgewochen). Seit 7 Uhr ist **V4.2 Teil 2 fertig** (Tagesdialog im Plan: Kopfzeile „✏️ Ändern“ für heute und
später, je Gericht „Ersetzen“ aus allen Rezepten mit Suche und Hinweis bei unpassenden, „Entfernen“ mit Rückfrage und
„… entfällt“ im Plan, „Hinzufügen“, Kalorien des Tages neben dem Ziel). Nach fünf Tagen ohne Lauf ist seit 24.12.2026,
22 Uhr **V4.2 Teil 3a fertig** („Neu planen“ und Tauschen behalten entfernte Mahlzeiten und hinzugefügte Gerichte, auch
Mahlzeiten, die der Fragebogen nicht plant; fehlt eine Mahlzeit, bekommen die übrigen keine größeren Portionen; der Plan
merkt sich seine Mahlzeiten in `mealTypes`). Seit 24.12.2026, 23 Uhr ist **V4.2 fertig** (Teil 3b: „🔄 Rest der Woche
neu berechnen“ im Tagesdialog plant nur die Woche des Tages um die Änderungen herum neu, die anderen Wochen behalten ihre
Gerichte; mit Konto auf allen Geräten). Seit 25.12.2026, 1 Uhr ist **V4.3 Teil 1 fertig** (Logik für Gäste: eine
Mahlzeit oder ein ganzer Tag für mehr oder weniger Personen – dieselbe Portion je Person, die Einkaufsliste rechnet
nach, die Kalorien je Person bleiben; in der App noch nicht sichtbar). Seit 25.12.2026, 3 Uhr ist **V4.3 Teil 2 fertig**
(der Planer plant Plätze mit Gästen für deren Personen, `POST /api/plan` prüft sie, „Neu planen“, Tauschen und „Rest der
Woche neu berechnen“ behalten sie an ihrem Kalendertag; ohne Gäste genau wie bisher). Seit 25.12.2026, 5 Uhr ist **V4.3
Teil 3a fertig** (Gäste im Tagesdialog – „👥 2“ je Gericht und „Personen am Tag“, Auswahl 1 bis 20 mit Hinweis zu
Allergien der Gäste – und im Plan „· 👥 6“ mit „👥 Zurück auf …“; jede Woche merkt sich, für wie viele Personen sie
geplant ist). Seit 25.12.2026, 7 Uhr ist **V4.3 fertig** (Teil 3b: ein Tipp aufs Gericht im Plan, unter „Heute“ oder im
Tagesdialog öffnet das Rezept mit den Mengen für alle am Platz samt Resteverwertung, umschaltbar auf eine Portion; Gäste
kommen mit Konto samt der Zahl jeder Woche auf dem anderen Gerät an) – **damit ist Vorrang 4 fertig**. Seit 25.12.2026,
9 Uhr ist **V5.1 Teil 1 fertig** (Logik für den Kochmodus: Zeitangaben in fünf Sprachen werden Timer, mehrere laufen
gleichzeitig über ihre Endzeit, jeder Schritt kennt seine Zutaten mit den Mengen des Rezepts; in der App noch nicht
sichtbar). Seit 25.12.2026, 11 Uhr ist **V5.1 Teil 2 fertig** (der Bildschirm „👩‍🍳 Kochen“: oben im Rezept, vorab alle
Zutaten in den Mengen des Rezepts – aus dem Plan für alle am Platz –, dann ein Schritt je Seite in großer Schrift mit
seinen Zutaten; Wischen, Knöpfe und Pfeiltasten; der Bildschirm bleibt an). Seit 25.12.2026, 13 Uhr ist **V5.1 Teil 3
fertig** (Timer: „⏱ 5:00“ bei jeder Zeitangabe, Leiste über allen Schritten mit Anhalten, „+1 Min.“ und Beenden, Ton und
Vibration am Ende – am Handy über `expo-audio`, im Browser über Web Audio –, Hinweis, dass Timer nur bei offener App
klingeln; die Timer laufen weiter, wenn man den Kochmodus verlässt). Seit 25.12.2026, 15 Uhr ist **V5.1 fertig** (Teil 4:
„✓ Als gegessen abhaken“ unter dem letzten Schritt – aus dem Plan wie „Gegessen“ im Plan, sonst eine Portion ins
Tagebuch). Seit 25.12.2026, 17 Uhr ist **V5.2 Teil 1 fertig** (Logik für „Was kann ich damit kochen?“: Rezepte nach dem
Anteil ihrer Zutaten im freien Vorrat – was der Plan ab heute noch braucht, ist verplant –, bald Ablaufendes zuerst,
Essgewohnheiten wie im Planer; die Karte „Damit kannst du kochen“ im Vorrat nutzt sie schon und schlägt nichts mehr vor,
was nicht zur Ernährungsweise passt). Seit 25.12.2026, 19 Uhr ist **V5.2 Teil 2 fertig** (der Bildschirm „Was kann ich
damit kochen?“: oben die Rezepte, die bald Ablaufendes verbrauchen, darunter die, für die das meiste da ist; je Rezept,
was bald abläuft, was fehlt und was für den Plan verplant ist; über „Alle Vorschläge ›“ im Vorrat und „🧺 Mit dem
Vorrat kochen“ unter Rezepte). Seit 25.12.2026, 21 Uhr ist **V5.2 Teil 3a fertig** („📅 Einplanen“ unter jedem
Vorschlag: Tag ab heute und Mahlzeit wählen – „＋ Hinzufügen“ bzw. „⇄ Ersetzen“ wie im Tagesdialog –, Warnung, wenn bald
Ablaufendes nicht bis dahin hält, danach was sich auf der Einkaufsliste ändert und „📅 Im Plan ansehen“; ohne Plan ein
Hinweis). Seit 25.12.2026, 23 Uhr ist **V5.2 Teil 3 fertig** (Teil 3b: Was erst nach dem Planen in den Vorrat kam, kauft
die Einkaufsliste beim Einplanen und im Tagesdialog nicht noch einmal – das Gericht merkt sich, was es daraus nimmt, auch
über spätere Änderungen, Gäste, Tauschen und „Rest der Woche neu berechnen“ hinweg). Seit 26.12.2026, 1 Uhr ist geklärt,
warum `web:account` bei „Konto löschen“ scheiterte: Der Test war zu schnell, die App verwechselt Adresse und Bildschirm
nicht (unter „Ideen und Erkenntnisse“; der Test wartet jetzt auf die Adresse und besteht). Seit 26.12.2026, 3 Uhr ist
**V5.2 Teil 4a fertig** („🛒 Fehlendes auf die Liste“ unter jedem Vorschlag, dem etwas fehlt: eigene Zeilen „Zusätzlich“
in der Einkaufsliste, auch ohne Plan – abhaken, „✕“ und „Abgehaktes in den Vorrat“ wie die übrigen, nichts doppelt;
vorerst nur auf dem Gerät). Seit 26.12.2026, 5 Uhr ist **V5.2 fertig** (Teil 4b: die Zeilen „Zusätzlich“ gleichen sich
mit dem Konto ab – Abhaken, „✕“ und Buchen kommen auf den anderen Geräten an, eine gebuchte Zeile bucht dort keiner ein
zweites Mal; im Export, ältere Server lassen sie warten). Seit 26.12.2026, 7 Uhr ist **V5.3 Teil 1 fertig** (Logik für
„Doppelt kochen“: Das Gericht kocht für Reste an einem späteren Platz mit – bis drei Tage danach –, die Reste kaufen
nichts ein; Ersetzen, Entfernen und Gäste halten beide stimmig; in der App noch nicht sichtbar). Seit 26.12.2026, 9 Uhr
ist **V5.3 Teil 2 fertig** (Planer, Neuplanen und Abgleich kennen Gericht und Reste als Paar, auch über eine Wochengrenze:
Das Gericht kauft für beide ein, die Reste nichts; „Neu planen“, Tauschen und „Rest der Woche neu berechnen“ behalten
beide – fällt eines weg, ist das andere ein eigenes Gericht; der Abgleich nimmt nur gültige Paare, der Verlauf merkt sich
Reste; in der App noch nicht sichtbar). Seit 26.12.2026, 11 Uhr ist **V5.3 Teil 3a fertig** („🍳 Doppelt kochen“ im
Tagesdialog: Auswahl bis drei Tage danach, vorgewählt das Mittagessen am nächsten Tag; „🥡 Reste von …“ mit dem Hinweis zur
Haltbarkeit im Tagesdialog, im Plan und unter „Heute“; Rückfragen nennen die Reste; Rezept und Kochmodus zeigen die Mengen
für beide Mahlzeiten). Seit 26.12.2026, 13 Uhr ist **V5.3 Teil 3 fertig** (Teil 3b: „🍳 Doppelt kochen“ in der
Bestätigung nach dem „📅 Einplanen“ – dieselbe Auswahl wie im Tagesdialog, danach Reste, was dafür wegfällt, und die
Änderungen der Einkaufsliste; freien Vorrat, den der Plan nicht kennt, nimmt das Gericht auch für die Reste). Seit
26.12.2026, 15 Uhr ist **V5.3 Teil 4a fertig** (der Planer kocht mit „Reste einplanen“ freie Abendessen doppelt für das
Mittagessen am nächsten Tag, wenn das Rezept dazu passt – Reste ohne Einkauf, beide ohne 🔒; Reste zählen nicht als
Wiederholung; Neuplanen behält die Reste eines schon gekochten Abendessens; die Einstellung steht in den Daten und
gleicht sich ab, in der App noch nicht einstellbar). Seit 26.12.2026, 17 Uhr ist **V5.3 Teil 4 fertig** (Teil 4b: „🥡 Reste
einplanen“ im Fragebogen unter „Dein Alltag“ mit einem Satz dazu, Hinweisen ohne Mittag- bzw. Abendessen und zu „Neu
planen“, Zeile bei den Essgewohnheiten im Profil). Seit 26.12.2026, 19 Uhr ist **V5.3 fertig** (Teil 5: Beginnt „Neu
planen“ heute, bleiben die Reste eines Gerichts von gestern bzw. bis drei Tage davor Reste – ohne Einkauf, mit den
Portionen, die es für sie gekocht hat, auch ohne Haken „Gegessen“; Tagesdialog mit „… ist schon gekocht“). Seit
26.12.2026, 21 Uhr ist **V5.4 Teil 1 fertig** („🏪 Reihenfolge im Laden“ in der Einkaufsliste: Bereiche mit Pfeilen
verschieben, gespeichert und mit Konto abgeglichen, „Standardreihenfolge“ mit Rückfrage; Abgehaktes rutscht in seinem
Bereich nach unten, ein ganz abgehakter Bereich ans Ende). Seit 26.12.2026, 23 Uhr ist **V5.4 fertig** (Teil 2: mehrere
Läden – je Laden ein Chip über der Liste, „＋ Laden“ mit Namen, Umbenennen und Löschen mit Rückfrage, der letzte bleibt;
der gewählte Laden gilt mit Konto auf allen Geräten). Seit 27.12.2026, 1 Uhr ist **V5.5 Teil 1 fertig** (Wasser im
Tagebuch: jedes Glas ein Eintrag mit Menge, Glasgröße und Tagesziel in den Einstellungen, Sicherung und Abgleich – ein
älterer Server bekommt kein Wasser, es wartet auf dem Gerät; in der App noch nicht sichtbar). Seit 27.12.2026, 5 Uhr ist
**V5.5 Teil 2 fertig** (Karte „💧 Wasser“ auf „Heute“: ein Tipp gibt ein Glas dazu, „Rückgängig“ nimmt das letzte von heute
zurück, Glasgröße zum Aufklappen, Fortschritt zum Tagesziel; im Profil das Tagesziel in Schritten zu 250 ml mit dem
Richtwert der DGE). Seit 27.12.2026, 9 Uhr ist **V5.5 fertig** (Teil 3: Wasser in der Ernährungshistorie – je Tag, im Ø
an Tagen mit Wasser und mit eigenen Balken samt Tagesziel, Tage nur mit Wasser in der Liste; Hinweis im Profil, solange
ein älterer Server Wasser nicht annimmt; Wasser in der Datenschutzerklärung, Abschnitt 2 und B5). Seit 31.12.2026, 21 Uhr
ist **Aufgabe 22 fertig** (Abhängigkeiten: in der App der Expo-Patchstand vom 16.12. – expo 58.1.4, expo-router 58.1.1,
react-native 0.88.2 –, im Server vite 8.4.4 und hono 4.13.27; nur Fassungen, die mindestens zwei Wochen alt sind, der
Rest folgt mit Aufgabe 23 ab 10.01.2027). **Sobald Expo SDK 59 stabil ist, geht Aufgabe 24 allem vor** (zu Beginn
jedes Laufs `npm view expo dist-tags.latest` prüfen; am 01.01.2027 noch 58.1.5, SDK 59 ist als `next` 59.0.7 Beta).
Seit 01.01.2027, 1 Uhr ist **V5.6 Teil 1 fertig** (Gewicht im Tagebuch: jedes Wiegen ein Eintrag in kg, je Tag ein Wert,
kg oder lb in den Einstellungen, CSV und JSON; der Server nimmt es nur mit Konto und der Einwilligung in Fassung 2 an,
sonst wartet es auf dem Gerät; in der App noch nicht sichtbar). Seit 01.01.2027, 5 Uhr ist **V5.6 Teil 2 fertig** (Karte
„⚖️ Gewicht“ im Profil: heute oder einen Tag davor eintragen, ändern und mit Rückfrage löschen, kg oder lb; in der
Ernährungshistorie zuletzt, die Änderung im Zeitraum, eine Kurve und je Tag das Gewicht; vorerst nur auf dem Gerät).
Seit 01.01.2027, 9 Uhr ist **V5.6 Teil 3a fertig** (Einwilligung in die Sicherung in Fassung 2 mit Wasser und Gewicht –
wer Fassung 1 zugestimmt hatte, wird einmal neu gefragt, bis dahin pausiert die Sicherung; mit Konto und Ja geht das
Gewicht ins Konto, die Karte „⚖️ Gewicht“ sagt, wo es liegt; Datenschutzerklärung B5). Seit 01.01.2027, 13 Uhr ist
**V5.6 fertig** (Teil 3b: weicht das Gewicht deutlich vom Fragebogen ab, schlägt die Karte „⚖️ Gewicht“ das neu berechnete
Kalorienziel vor – nur mit Knopf, danach „Rückgängig“; „Nein, danke“ merkt sich nur das Gerät). Seit 01.01.2027, 17 Uhr
ist **V5.7 Teil 1 fertig** (Logik für Erinnerungen: was die App für heute und die sechs Tage danach plant – Mahlzeiten mit
dem Gericht aus dem Plan, Einkaufen, Vorrat, der nur noch bis morgen hält, und Wasser –, alles standardmäßig aus, nur auf
diesem Gerät; in der App noch nicht sichtbar). Seit 01.01.2027, 21 Uhr ist **V5.7 Teil 2 fertig** (Karte „🔔 Erinnerungen“
im Profil: je Erinnerung ein Schalter mit Uhrzeit, die Erlaubnis erst beim ersten Einschalten, abgelehnt „Einstellungen
öffnen“; die App plant über `expo-notifications` nur Geändertes – beim Start, bei der Rückkehr in die App und nach jeder
Änderung; im Browser „nur in der App auf dem Handy“). Seit 02.01.2027, 1 Uhr ist **V5.7 fertig** (Teil 3: ein Tipp auf
die Erinnerung öffnet „Heute“, die Einkaufsliste bzw. den Vorrat, auch wenn die App dafür erst startet; Rezept-Editor,
Import und Fragebogen bleiben dabei offen; Abschnitt 2 der Datenschutzerklärung nennt die Erinnerungen). Seit
02.01.2027, 5 Uhr ist **V5.8 Teil 1 fertig** (Server: Haushalt anlegen, per Code einladen – 7 Tage gültig, einmal
verwendbar –, beitreten, Mitglieder entfernen, Verwaltung übergeben, verlassen; nur mit Einwilligung in den Abgleich; in
der App noch nicht sichtbar). Seit 02.01.2027, 9 Uhr ist **V5.8 Teil 2 fertig** (Server: Plan mit Einkaufsliste, Vorrat
und „Zusätzlich“ liegen für Mitglieder beim Haushalt; „mitnehmen“ führt zusammen, „ersetzen“ nicht; wer geht oder entfernt
wird, bekommt eine Kopie, beim Widerruf und beim Löschen des Kontos nicht; in der App noch nicht sichtbar). Seit
02.01.2027, 13 Uhr ist **V5.8 Teil 3a fertig** (Karte „🏠 Haushalt“ im Profil: anlegen, einladen mit Code zum Teilen,
mit Code beitreten samt „Mitnehmen“ oder „Ersetzen“, Mitglieder entfernen und Verwaltung übergeben mit Rückfrage,
verlassen; vorher die Einwilligung in den Abgleich; Plan, Einkaufsliste und Vorrat teilt die App erst mit Teil 4). Seit
02.01.2027, 17 Uhr ist **V5.8 Teil 3 fertig** (Teil 3b: die geteilte Einladung nennt einen Link zum Beitreten – in der
Web-Version die eigene Adresse, in der App `foodtracker://…`, in Expo Go `exp://…` nur im selben WLAN –, der die Karte mit
eingetragenem Code öffnet, ohne Konto erst „Anmelden oder registrieren“; beitreten tippt man selbst; Abschnitt B8
„Haushalt“ in der Datenschutzerklärung). Seit 02.01.2027, 21 Uhr ist **V5.8 Teil 4a fertig** (die App gleicht als
Mitglied Plan mit Einkaufsliste, Vorrat und „Zusätzlich“ über den Haushalt ab: wechselt der Besitzer – anlegen, beitreten,
gehen, entfernt –, gilt der Stand des Servers; vor dem Anlegen, Beitreten und Gehen gleicht die Karte einmal ab). Seit
03.01.2027, 1 Uhr ist **V5.8 Teil 4b fertig** (eigene und importierte Rezepte, die der gemeinsame Plan nutzt, fahren ohne
Foto im Plan mit – die anderen sehen sie im Plan, im Rezept, beim Kochen und für die Einkaufsliste, mit der Quelle „Aus
dem gemeinsamen Plan“; Änderungen und Löschen gelten bei allen; die Karte „🏠 Haushalt“ und B8 sagen es).
**Jetzt** weiter mit **Vorrang 5** (V5.8 Teil 4c: gleichzeitig abhaken und „Zusätzlich“ auf zwei Geräten, dann Teil 5), dann
Vorrang 6, danach Aufgabe 15
(„Daten auf diesem Gerät löschen“, unter „Aufgaben“) und die übrigen nummerierten Aufgaben, **ganz zum Schluss
Vorrang 7** (Sicherheit, Benjamins Wunsch vom 01.01.2027, direkt unter „Aufgaben“);
die Videos je Sprache sind seit 18.12.2026, 5 Uhr im ersten Durchgang fertig (Englisch seit 05.12., 3 Uhr: 231 von 236,
die übrigen fünf ohne passendes Video; Spanisch seit 09.12., 11 Uhr: 201 von 236; Französisch seit 11.12., 11 Uhr: 200
von 236; Italienisch seit 12.12., 5 Uhr: 161 von 236; Deutsch seit 18.12., 5 Uhr: 232 von 236) – die Daueraufgabe ruht,
bis neue Katalogrezepte dazukommen (Idee „Videos: zweiter Durchgang für die Lücken“).
Den Tagesbericht macht seit 01.01.2027 nicht mehr die Nachtschicht (siehe oben). Schon erledigt (Abschnitte weiter unten): Punkte
1–10, Benjamins Entscheidungen vom 24.11. (PR-Grenze aufgehoben, Rezeptfotos geprüft, Vorrat Variante (b)), Expo SDK 58,
die Wünsche 8.1–8.3 (Server zum Testen mit Ollama und `start-test.cmd`, Ernährungshistorie, Videos in der gewählten
Sprache), „Impressum & Datenschutz in App und Web-Version“, Impressum Variante B, die Rezeptfotos (Antwort 2) und das
Kontaktformular (Antwort 6).
**Benjamins Antworten vom 24.11.2026 (gegen 23:30 Uhr, im Chat per Auswahlmenü):** (1) Impressum **Variante B** –
umgestellt; seine Angaben hat Claude im Chat in `app/src/legal/angaben.ts` eingetragen (Commit 69027d1), nur noch
prüfen. (2) Rezeptfotos **Variante (a), selbst ausliefern** (fertig seit 04.12.). (3) **Kein Mindestalter** – die App bleibt für alle offen,
auch Konto und KI-Funktionen; keine Altersgrenze und keine Altersprüfung, aber der Hinweis zur Zustimmung eines
Elternteils. (4) „Löschen geht in der Web-Version nicht“: nicht dringend, nicht vorziehen. (5) `start-test.cmd` holt
den neuesten Stand selbst (erledigt). (6) **Kontaktformular** (fertig seit 04.12.). Einzelheiten: Vorrang 2.

## Vorrang 0: Testversion für das Testteam (Benjamins Antworten vom 10.12.2026, gegen 21 Uhr, im Chat per Auswahlmenü)

Benjamin will eine erste Testversion für ein Testteam. Seine Antworten: (1) **Aufgaben 18 und 19 vor Vorrang 4 und 5**;
(2) **Server mit fester Adresse jetzt** – Claude hat ihn im Chat eingerichtet: Render-Dienst `foodtracker` (Frankfurt,
Gratis-Tarif, Docker aus `FoodTracker/server`, Branch `feature/food-tracker-app`, Auto-Deploy) unter
**https://foodtracker-wxkk.onrender.com**, Datenbank bei Neon (Projekt `foodtracker`, Frankfurt) mit Bucket
`foodtracker-fotos`; Zugangsdaten nur bei Render, nie ins Repository; (3) **vorerst ohne KI** (kein `ANTHROPIC_API_KEY`,
keine Weiterleitung). Damit gilt Weg (b) mit KI „keine“. Pro Lauf ein abgeschlossener, grüner Teilschritt, in dieser
Reihenfolge:

- [x] **V0.1 Rechtstexte auf Weg (b) ohne KI:** (Teile 1 bis 3 fertig seit 11.12.2026; `zweiterKontakt` stellt der Schluss
  von V0.2 um, siehe die vorläufige Entscheidung unten.) `BETRIEB` in `app/src/legal/angaben.ts` auf `weg: "b"`, `ki: "keine"`;
  `zweiterKontakt` auf „Kontaktformular“ (Benjamins Antwort vom 08.12.: Nummer raus, sobald der Server eine feste
  Adresse hat). Alle `[[PRÜFEN]]`/Platzhalter in Teil B auflisten, die nur Benjamin klären kann (z. B. Verträge zur
  Auftragsverarbeitung mit Render und Neon), und per Auswahlmenü fragen. Die Repository-Variable
  `FOODTRACKER_API_URL` für den Pages-Workflow legt Benjamin bzw. Claude im Chat an – nicht die Nachtschicht.
  - **Benjamins Antworten zu Teil B (10.12.2026, gegen 21:40 Uhr, im Chat per Auswahlmenü):** (1) Tagebuch-Sicherung
    (B6) und Abgleich von Fragebogen-Daten mit Unverträglichkeiten und Körperdaten (B7): **ausdrückliche Einwilligung**
    (Art. 6 Abs. 1 lit. a, Art. 9 Abs. 2 lit. a DSGVO), Abgleich erst nach dem Ja, im Profil abschaltbar – das baut
    V0.2/Aufgabe 18. (2) Speicherdauer B6: **bis das Konto gelöscht wird**; ohne Konto bis die Sicherung im Profil
    gelöscht wird oder 12 Monate keine Anfrage dieses Geräts kam (automatisch löschen, mit Test). (3) B4: **bis
    gelöscht** – Fotos, geteilte Rezepte und Sterne bis du sie oder dein Konto löschst; erledigte Meldungen nach 12
    Monaten löschen (automatisch, mit Test). (4) **Mail-Dienst Brevo** (SMTP Port 2525): am 10.12.2026 gegen 22 Uhr
    im Chat bei Render eingetragen und geprüft (Testnachricht des Kontaktformulars kam an; Absender erscheint als
    `…@…brevosend.com`, weil Gmail-Adressen DMARC haben – später ggf. eigene Domain); Text in B2 und B8: „über Brevo (Sendinblue SAS,
    Paris)“ mit Verweis auf deren Auftragsverarbeitungsvertrag. (5) **Demo-Lieferdienst ausblenden**, solange es keinen
    echten Anbieter gibt; B5 entfällt dann. (6) **„Mit Google anmelden“: Fenster erst nach dem Tippen laden**, davor ein
    Satz zu Google; Grundlage im Text Einwilligung durch das Tippen (lit. a) mit Hinweis auf die gemeinsame
    Verantwortung für das Laden (Art. 26 DSGVO). (7) Von Claude recherchiert, keine Frage nötig: Render hält
    Protokolle im Gratis-/Hobby-Tarif **7 Tage** (render.com/docs/logging), HTTP-Zugriffsprotokolle mit IP gibt es erst
    ab Pro – also keine; Neon: es gelten der Auftragsverarbeitungsvertrag von Databricks (databricks.com/dpa, mit
    Standardvertragsklauseln) und die Unterauftragsverarbeiter unter databricks.com/legal/databricks-subprocessors plus
    Grafana Labs (USA) laut neon.com/msa – vor dem Eintragen beide Seiten selbst prüfen.
  - **Vorläufige Entscheidung der Nachtschicht (11.12.2026):** `zweiterKontakt` erst umstellen, wenn Teil B keinen
    Platzhalter mehr hat (Schluss von V0.2). Vorher baute `npm run web:pages` – und damit der Pages-Workflow nach einem
    Merge – weder ohne Server-Adresse (das Formular erreicht dann niemanden) noch mit `FOODTRACKER_API_URL` (Teil B
    unfertig). So bleibt die Web-Version ohne Server baubar, bis Teil B fertig ist.
- [x] **V0.1 Teil 1: Rechtstexte für Weg b ohne KI – Brevo, Neon, Protokoll bei Render, Google** – erledigt
  11.12.2026: `BETRIEB` auf `weg: "b"`, `ki: "keine"` und neu `mail: "brevo"` (Mail-Dienst für B2 und B8, ohne Angabe
  ein Platzhalter), `stand` 11. Dezember 2026. Nachgeprüft vor dem Eintragen (Antwort 7): Neon-FAQ vom 07.12.2026 und
  Produktbedingungen vom 14.10.2026 – Vertrag mit der Databricks, Inc., deren Auftragsverarbeitungsvertrag über das
  Master Cloud Services Agreement, Standardvertragsklauseln, Unterauftragsverarbeiter von Databricks plus Grafana Labs
  (USA); render.com/docs/logging – Hobby 7 Tage, HTTP-Request-Logs erst ab Pro. Brevo (Antwort 4) laut Nutzungsbedingungen
  vom 01.10.2025: Vertragspartner heißt jetzt „Brevo“ (SAS, Paris; früher Sendinblue), Auftragsverarbeitungsvertrag in
  Anhang 3, Server in Frankreich und Belgien, Standardvertragsklauseln bzw. Data Privacy Framework – in B8 ein Absatz,
  B2 verweist darauf. Google (Antwort 6): fürs Laden Einwilligung durch das Tippen (lit. a) und gemeinsame Verantwortung
  (Art. 26), für die Anmeldung weiter lit. b; der Satz unter dem Knopf sagt jetzt in fünf Sprachen, dass Google dabei
  die IP-Adresse erfährt, mit Link zur Datenschutzerklärung. Die übrigen Platzhalter (B4, B5, B6, B7) nennen Benjamins
  Entscheidung und warten auf Teil 2, Teil 3 bzw. V0.2. `docs/recht/` nachgezogen (Quellen vom 11.12.2026). 3 neue und
  5 angepasste App-Tests (407); Web-Rauchtest, `web:google`, `web:account`, `web:pages` ohne Server-Adresse und Bundles
  für iOS und Android grün; mit `https://foodtracker-wxkk.onrender.com` bricht `web:pages` wie erwartet mit genau den
  7 offenen Punkten ab.
- [x] **V0.1 Teil 2a (Server): Speicherfristen mit automatischem Löschen (Antworten 2 und 3)** – erledigt
  11.12.2026: Neu `server/src/storage/retention.ts`: Der Server löscht die Tagebuch-Sicherung eines Geräts ohne Konto
  (Einträge, Löschmarken und Revision), wenn 12 Monate keine Anfrage dieses Geräts kam, und Meldungen, die älter als 12
  Monate sind – beim Start und einmal am Tag wie beim Monatsdeckel, die Startmeldung nennt die Zahl. Dafür Tabelle
  `device_activity` (Migration 7) mit dem Tag (UTC, ohne Uhrzeit) der letzten Anfrage, nur für Geräte mit Sicherung:
  Jede Anfrage mit `X-Device-Id` setzt ihn, je Gerät höchstens ein Schreiben am Tag; neue Sicherungen zählen ab dem Tag,
  an dem der Server sie zum ersten Mal sieht (lieber später als zu früh löschen), gelöschte vergisst er. Neu `DELETE
  /api/diary/device` für „Sicherung auf dem Server löschen“ (nur, was unter der Geräte-Kennung liegt, nie die Sicherung
  eines Kontos). Gleicht ein Gerät danach mit einer Revision ab, die der Server nicht mehr hat, antwortet er mit
  `reset`, und die App lädt alles wieder hoch (nur für Apps, die die Kennung der Datenbank schicken – ältere kennen
  `reset` nicht). Vorläufige Entscheidung: kein „erledigt am“ je Meldung – erledigte Meldungen löscht der Server schon
  seit 27.11. sofort beim Erledigen (`resolveFlags`); die 12 Monate gelten jetzt für alle Meldungen, damit auch nie
  erledigte nicht ewig bleiben. 22 neue Server-Tests (590) in SQLite und Postgres; Start mit gefüllter Datenbank
  geprüft (löscht Sicherung und Meldung, merkt sich das aktive Gerät); `web:account` grün.
- [x] **V0.1 Teil 2b, Schritt 1 (App): „Sicherung auf dem Server löschen“ und Speicherdauer in B6 (Antwort 2)** – erledigt
  11.12.2026: Im Profil unter 💾 Sicherung ohne Konto „🗑️ Sicherung auf dem Server löschen“ mit Rückfrage (auch im
  Browser), nur wenn der Server es in `/api/health` nennt (neu `diary.deleteDevice`) – ein älterer Server, etwa Render
  vor dem Mergen, zeigt keinen Knopf statt eines Fehlers. Neu `lib/diaryBackup.ts`: Schalter `diaryBackup` (an oder aus
  mit Zeitpunkt, nur dieses Gerät, kein Abgleich; ohne Angabe an wie bisher, Unlesbares aus). Ablauf: erst aus, dann auf
  einen laufenden Abgleich warten, dann `DELETE /api/diary/device` – sonst legte ein Abgleich, der gerade unterwegs ist,
  die Sicherung gleich wieder an; klappt das Löschen nicht, gilt wieder der vorige Stand mit Meldung (ohne Verbindung
  bzw. sonst). Danach vergisst die App die Marke des letzten Abgleichs; „☁️ Automatische Sicherung einschalten“ gleicht
  von vorn ab (alles hoch, alles zurück). Aus gilt auch nach einer Anmeldung (kein Abgleich des Tagebuchs, bis man
  einschaltet). Für V0.2 bleibt: Einwilligung vor dem Einschalten bzw. der ersten Sicherung, Ausschalten auch mit Konto,
  nach „Konto löschen“ aus. B6 in App und `docs/recht/`: wie man ohne Konto löscht, Speicherdauer statt Platzhalter (mit
  Konto bis zum Löschen des Kontos, ohne bis zum Löschen im Profil oder 12 Monate ohne Anfrage, dafür der Tag der
  letzten Anfrage ohne Uhrzeit); mit `FOODTRACKER_API_URL` bricht `web:pages` jetzt mit 6 statt 7 offenen Punkten ab.
  Texte in fünf Sprachen. 1 Server-Test (591), 12 App-Tests (419); `web:account` spielt es mit echtem Server durch
  (Abbrechen, älterer Server ohne Knopf, gelöscht, nach dem Neuladen kein Abgleich, wieder einschalten) – ohne die
  Sperre im Store rot (Sicherung wieder auf dem Server, ein Abgleich nach dem Neuladen); Web-Rauchtest, `web:pages`
  mit Rauchtest und Bundles für iOS und Android grün.
- [x] **V0.1 Teil 2b, Schritt 2: „Bewertung zurücknehmen“ und Speicherdauer in B4 (Antwort 3)** – erledigt
  11.12.2026: Server: `DELETE /api/recipes/:id/rating` und `DELETE /api/photos/:id/rating` löschen nur die eigenen
  Sterne (ohne eigene ändert sich nichts) und liefern den neuen Schnitt; `/api/health` nennt es unter `ratings.remove`.
  App: „Bewertung zurücknehmen“ unter den eigenen Sternen beim Rezept und bei fremden Fotos der Galerie, nur wenn der
  Server es nennt (neu `lib/ratings.ts` und `lib/useServerHealth.ts`, eine Abfrage je Rezeptseite) – ein älterer
  Server, etwa Render vor dem Mergen, zeigt keinen Knopf. Texte in fünf Sprachen. B4 in App und `docs/recht/`: wie man
  Sterne und Favoriten zurücknimmt (ohne Konto nur auf dem Gerät bzw. im Browser, von dem sie stammen), Speicherdauer
  statt Platzhalter (Fotos, geteilte Rezepte, Favoriten und Sterne, bis man sie oder das Konto löscht; Meldungen
  höchstens 12 Monate, ein Admin kann sie vorher erledigen); mit `FOODTRACKER_API_URL` bricht `web:pages` jetzt mit 5
  statt 6 offenen Punkten ab. 6 Server-Tests (597) in SQLite und Postgres, 6 App-Tests (425); `web:account` spielt es
  mit echtem Server durch (Rezept und Foto bewerten, älterer Server ohne Knopf, zurücknehmen, fremde Sterne bleiben);
  Web-Rauchtest, `web:pages` mit Rauchtest und Bundles für iOS und Android grün. Damit ist V0.1 Teil 2 fertig.
- [x] **V0.1 Teil 3: Demo-Lieferdienst ausblenden (Antwort 5)** – erledigt 11.12.2026: Server: `createApp` bekommt die
  Lieferdienste als `delivery` (ohne Angabe keiner), `index.ts` nimmt den Demo-Anbieter nur mit `DELIVERY_DEMO=1` (neu in
  `.env.example`, „nur zum Testen“). Ohne Anbieter antwortet `GET /api/delivery/providers` mit `[]`, Bestellung und
  Status beim Demo-Anbieter mit 404; das Serverfenster hat eine Zeile „Lieferdienst“ (keiner, „Liefern lassen“
  ausgeblendet – bzw. Demo, nur zum Testen). App: „Liefern lassen“ erscheint nur, wenn der Server einen Anbieter nennt –
  ohne Server, ohne Antwort oder bei leerer Liste keine Karte (vorher ohne Server „Bald verfügbar“, bei nicht
  erreichbarem Server „Keine Verbindung zum Server.“). „Status prüfen“ bei älteren Bestellungen nur, solange der Server
  deren Anbieter nennt (neu `canCheckOrder` in `lib/shopping.ts`); Fehler dabei stehen unter „Bestellungen“ statt in der
  ausgeblendeten Karte. Texte (fünf Sprachen): der Hinweis „Bald verfügbar“ zum Lieferdienst und ein ungenutzter Text
  entfallen, der leere Vorrat sagt nicht mehr „lass dir eine Bestellung liefern“, die Warnung zu Verderblichem im Plan
  „zweiten Einkauf einplanen“ statt „zweite Lieferung“. Datenschutzerklärung: B5 entfällt, **B6–B8 heißen jetzt B5–B7**
  (Sicherung der Ernährungshistorie, Abgleich mit Konto, Kontaktformular) – Querverweise, `docs/recht/`, Kommentare im
  Server und die offenen Punkte hier angepasst. Mit `FOODTRACKER_API_URL` bricht `web:pages` jetzt mit 4 statt 5 offenen
  Punkten ab (nur noch V0.2). README und `marketing/clips/clips.md` nachgezogen. Vorläufige Entscheidung: B6–B8
  umnummeriert statt eine Lücke zu lassen (Teil B soll sich ohne Vorgeschichte lesen); kommt ein echter Anbieter, bekommt
  er wieder einen eigenen Abschnitt. 3 Server-Tests (600), App-Tests 427 (2 neu für `canCheckOrder`, 1 neu für Teil B
  ohne Lieferdienst und ohne Lücke in der Nummerierung, 1 entfallen mit dem Hinweis); der Web-Rauchtest prüft den Einkauf
  ohne Server ohne „Liefern lassen“ (mit dem alten Stand rot), `web:account` mit echtem Server ohne Anbieter keine Karte
  und mit nachgestelltem Anbieter die Karte samt „Einkauf bestellen“. Damit ist V0.1 fertig.
- [x] **V0.2 = Aufgabe 18** (Teile 1 bis 5 und der Schluss fertig seit 18.12.2026.) (Datenschutz, bevor andere den Server nutzen), am 11.12.2026 in die Teilschritte unten
  zerlegt. Es gilt Benjamins Antwort (1) zu Teil B: ausdrückliche Einwilligung vor der Sicherung des Tagebuchs (B5) und
  vor dem Abgleich mit dem Konto (B6), erst nach dem Ja, im Profil abschaltbar. **Zum Schluss**, sobald Teil B keinen
  Platzhalter mehr hat: den Hinweis oben in Teil B entfernen und `zweiterKontakt` auf „Kontaktformular“ stellen
  (Benjamins Antwort vom 08.12.2026: Nummer raus) – ab dann braucht der Pages-Workflow `FOODTRACKER_API_URL`.
  - **Vorläufige Entscheidungen der Nachtschicht (11.12.2026):** Die Einwilligungen liegen zum Nachweis auf dem Server
    (Art. 7 Abs. 1 DSGVO – Aufgabe 18 b gleich für alle Arten), je Konto, ohne Konto je Gerät. Mit Konto gilt die des
    Kontos, damit ein Widerruf auf einem Gerät auch die anderen anhält. Ein Widerruf löscht auf dem Server, was darauf
    beruht (Art. 17 Abs. 1 lit. b), auf den Geräten bleibt alles. Die Einwilligungen eines Geräts löscht der Server wie
    dessen Sicherung nach 12 Monaten ohne Anfrage, die eines Kontos mit dem Konto – keine längere Aufbewahrung als Beleg.
- [x] **V0.2 Teil 1 (Server): Einwilligungen nachweisen und widerrufen** – erledigt 11.12.2026: Neu
  `server/src/consent/store.ts` mit Tabelle `consent_events` (Migration 8): je Besitzer (Konto bzw. Gerät) und Art –
  `diary` (Sicherung des Tagebuchs, B5), `sync` (Abgleich mit dem Konto, B6, nur mit Konto), `ai` (KI-Funktionen, B3) –
  jedes Zustimmen und jeden Widerruf mit Fassung und Zeitpunkt, ohne Inhalte; es gilt das neueste Ereignis je Art, je Art
  höchstens 50 (gegen endloses Ein- und Ausschalten), jedes mindestens 1 ms nach dem vorigen (Reihenfolge auch bei
  gleicher Uhrzeit). `GET /api/consents`, `PUT /api/consents/:kind` mit `{ version }` (dieselbe oder ältere Fassung
  noch einmal schreibt nichts), `DELETE /api/consents/:kind`; abgelaufene Sitzung 401 statt still beim Gerät. Ein
  Widerruf löscht gleich mit: beim Tagebuch die Sicherung (auch ohne gespeicherte Einwilligung – Sicherungen von vor V0.2
  haben keine), beim Abgleich alles Abgeglichene samt Fotos (neu `removeSyncedData`; Tagebuch und Konto bleiben).
  `DELETE /api/diary/device` zählt jetzt auch als Widerruf. Beim Anmelden kommen die Einwilligungen des Geräts ins Konto
  (je Art gilt das neueste Ereignis aus beiden, ein späterer Widerruf im Konto also auch gegen eine frühere Zustimmung
  auf dem Gerät); mit dem Konto gelöscht, im Export; die eines Geräts löscht die Speicherfrist nach 12 Monaten ohne
  Anfrage, auch ohne Sicherung (`device_activity` gilt jetzt für Geräte mit Sicherung oder Einwilligung, Startmeldung
  angepasst). `/api/health` nennt die Arten unter `consents`. Noch prüft der Server keine Einwilligung vor Sicherung
  und Abgleich – das kommt mit der App (Teile 2 und 3), sonst bräche die heutige App. Die Datenschutzerklärung beschreibt
  den Nachweis ab Teil 2, sobald die App ihn nutzt. 32 Server-Tests (632) in SQLite und Postgres; Server kurz mit
  frischer Datei gestartet und die Schnittstelle von Hand durchgespielt; `web:account` grün.
- [x] **V0.2 Teil 2a (App): Einwilligung vor der Sicherung des Tagebuchs (B5, Benjamins Antwort 1)** – erledigt
  11.12.2026: Ohne „Ja, sichern“ geht kein Tagebuch mehr auf den Server. `lib/diaryBackup.ts` neu: Antwort je Besitzer
  (Konto bzw. Geräte-Kennung des Servers – ein anderes Konto oder ein anderer Server fragt neu) mit der Fassung der
  Einwilligung (`DIARY_CONSENT_VERSION` 1), Voreinstellung „noch nicht gefragt“ – auch für alle, die bisher automatisch
  sicherten (`{ on, at }` von vor V0.2 gilt als nicht gefragt, nur „aus nach dem Löschen“ bleibt aus). Neu
  `components/DiaryConsent.tsx`: die Frage mit dem Kern von B5 (was gesichert wird, Gesundheitsdaten nach Art. 9,
  Widerruf jederzeit, Eltern-Hinweis bis 18, Link zur Datenschutzerklärung) als Karte auf „Heute“ nach dem ersten Eintrag,
  sobald ein Server eingestellt ist (mit Konto erst nach der Übernahme des Geräts, damit sie nicht kurz aufblitzt), und im
  Profil unter 💾 Sicherung hinter „☁️ Automatische Sicherung einschalten“ (dort mit „Abbrechen“ statt „Nein“). „Ja,
  sichern“ → `PUT /api/consents/diary`, erst danach beginnt der Abgleich; ein älterer Server ohne `/api/consents` (404,
  `ApiError` hat jetzt den HTTP-Status) → Einwilligung nur auf dem Gerät. „Nein“ merkt sich die Antwort (die Karte kommt
  nicht wieder); gibt es schon eine Sicherung (mit Konto bzw. nach einem Abgleich von vor V0.2), widerruft es auch auf
  dem Server und löscht sie. „Sicherung ausschalten“ mit Rückfrage, mit und ohne Konto → `DELETE /api/consents/diary`
  (ersetzt „Sicherung auf dem Server löschen“; ein älterer Server löscht ohne Konto über `DELETE /api/diary/device`,
  sonst „ausgeschaltet, kann noch nicht löschen“). Mit Konto gilt die Einwilligung des Kontos: `GET /api/consents` nach
  der Übernahme beim Anmelden und beim Öffnen des Profils – eine Zustimmung auf einem anderen Gerät schaltet hier ein, ein
  Widerruf hält die Sicherung hier an. Nach „Konto löschen“ bleibt sie aus. Texte in fünf Sprachen (`diaryConsent.*`, die
  Texte zu „Sicherung auf dem Server löschen“ entfallen). B5 in App und `docs/recht/`: Rechtsgrundlage ausdrückliche
  Einwilligung statt Platzhalter, Absatz zum Nachweis (Art, Fassung, Zeitpunkt, ohne Inhalte und IP-Adresse, wie lange),
  „Tag der letzten Anfrage“ auch bei Einwilligung, „Sicherung ausschalten“ und „Konto löschen“; „Kurz gesagt“ und B2
  angepasst – mit `FOODTRACKER_API_URL` bricht `web:pages` jetzt mit 3 statt 4 offenen Punkten ab. App-Tests 449 (22 mehr:
  Antwort je Besitzer, ältere Werte, Einwilligung des Kontos, Frage auf „Heute“, Nachweis, Ausschalten, B5). `web:account`
  spielt es mit echtem Server durch (ohne Antwort nichts auf dem Server, Frage auf „Heute“,
  „Abbrechen“, „Ja, sichern“ mit Nachweis, eine Sicherung von vor V0.2 bleibt bis „Nein“ und wird dann gelöscht,
  ausschalten mit Rückfrage, bleibt nach dem Neuladen aus, älterer Server ohne Einwilligungen; Registrieren erst nach dem
  Ja mit Tagebuch im Konto; nach „Konto löschen“ keine Sicherung unter der Geräte-Kennung; Server-Wechsel fragt neu),
  `web:e2e` antwortet auf „Heute“ mit „Ja, sichern“ und bekommt das Tagebuch nach dem Löschen der Browserdaten zurück.
  Vorläufige Entscheidung: Teil 2 geteilt – die Pflicht im Server kommt mit Teil 2b, damit jeder Stand für sich läuft.
- [x] **V0.2 Teil 2b (Server): Sicherung nur mit Einwilligung** – erledigt 11.12.2026: `/api/diary/sync` nimmt das
  Tagebuch nur noch mit geltender Einwilligung an (mit Konto die des Kontos, sonst die des Geräts), sonst 403
  `consent_required` mit `kind` und dem letzten Ereignis (null, wenn es keins gibt). Neu `ConsentStore.whileConsented`:
  prüft vor und nach dem Schreiben – fällt ein Widerruf mitten in einen Abgleich (etwa am Laptop, während das Handy
  abgleicht), löscht der Server, was der Abgleich danach noch geschrieben hat, und antwortet ebenfalls mit 403 (Teil 3
  nimmt dasselbe für `/api/sync`). Die Übernahme beim Anmelden (`claim-device`) nimmt die Sicherung des Geräts nur mit,
  wenn danach im Konto eine Einwilligung gilt (neu `ConsentStore.merged`: je Art das neueste Ereignis aus Gerät und
  Konto), sonst löscht sie sie samt Tag der letzten Anfrage; die Einwilligungen kommen wie bisher ins Konto. App: Auf
  `consent_required` fragt sie neu (der Server kennt keine Einwilligung, z. B. nach dem Umzug auf eine leere Datenbank
  oder weil ein älterer Server sie nicht speichern konnte) bzw. bleibt nach einem Widerruf aus und vergisst die Marke
  des Abgleichs (`consentRequired` und `afterConsentRequired` in `lib/diaryBackup.ts`); ohne Ja kein neuer Versuch. B2
  und B5 in App und `docs/recht/`: beim Anmelden nur mit Einwilligung ins Konto, sonst gelöscht; ein Widerruf gilt auch
  für das, was ein anderes Gerät gerade noch hochlädt. 20 neue Server-Tests (652) in SQLite und Postgres (13 ältere
  stimmen jetzt vor dem Abgleich zu), 5 neue App-Tests (458); `web:account` spielt den Umzug auf eine leere Datenbank
  durch (die App fragt neu, nach dem Ja ist das Tagebuch wieder da), direkte Abgleiche im Skript stimmen vorher zu.
  Vorläufige Entscheidungen: Jede Fassung der Einwilligung genügt dem Server (welche sie braucht, prüft die App selbst);
  Apps von vor Teil 2a sichern nicht mehr, bis sie aktualisiert sind – Render und GitHub Pages kommen mit demselben
  Merge, Expo Go lädt vom Laptop.
- [x] **V0.2 Teil 3 (App und Server): Einwilligung vor dem Abgleich mit dem Konto (B6, Antwort 1).** (Teile 3a bis 3c
  fertig seit 17.12.2026.) Abgleich von
  Fragebogen (mit Unverträglichkeiten und Körperdaten), Plan, Vorrat, Rezepten und Fotos erst nach dem Ja: Frage nach
  der Anmeldung bzw. vor dem ersten Abgleich mit dem Kern von B6, `PUT /api/consents/sync`; ohne Ja bleibt alles auf dem
  Gerät (Profil: „Nur auf diesem Gerät“). Im Profil abschaltbar mit Rückfrage → `DELETE /api/consents/sync` (löscht das
  Abgeglichene auf dem Server). Server: `/api/sync` nur mit geltender Einwilligung (403 `consent_required`). B6: beide
  Platzhalter ersetzen. Idee „Sicherung der Historie startet ohne Nachfrage“ (Teil Abgleich). Am 12.12.2026 in die
  Teilschritte 3a bis 3c zerlegt (vorläufige Entscheidung wie bei Teil 2: erst was der Server danach braucht, dann die
  App, zuletzt die Pflicht im Server – so läuft jeder Stand für sich).
- [x] **V0.2 Teil 3a (Server): Nach dem Löschen von vorn abgleichen** – erledigt 12.12.2026: Ein Widerruf mit Konto
  (`DELETE /api/consents/sync`, beim Tagebuch auch `DELETE /api/consents/diary`) löscht weiter alles Abgeglichene, behält
  aber den Zähler: Neu `SyncStore.clear` – die Revision springt um eins weiter und gilt als Grenze (Spalte `cleared_rev`
  in `sync_revisions`, Migration 9). Neu `SyncStore.stale`: Kennt eine App bei einer Art eine Revision vor dieser Grenze
  oder über der des Servers, antworten `/api/sync` und `/api/diary/sync` mit `reset`, ohne etwas zu übernehmen, und die App
  gleicht von vorn ab (alles hoch, alles zurück; das kann sie schon). Warum nicht wie im Plan nur „`since` über der
  Revision“: Hätte ein Gerät nach dem erneuten Ja schon mehr hochgeladen, als ein anderes kannte, bekäme das andere nur
  einen Teil davon, und was es selbst hochgeladen hatte, ginge nie wieder hoch – das betraf auch schon „Sicherung
  ausschalten“ mit Konto (seit Teil 2a), jetzt behoben. Durch den Sprung um eins gleicht ein Konto ohne neue Daten nach dem
  Löschen nur einmal von vorn ab, nicht bei jedem Abgleich. Ohne Konto bleibt es beim Löschen samt Zähler (nur ein Gerät,
  das seinen Stand selbst vergisst). B5 in App und `docs/recht/`: „Mit Konto behält er nur eine Zahl ohne Inhalt – den
  Zählerstand des Abgleichs –“, geht mit dem Konto. 13 neue Server-Tests (665) in SQLite und Postgres – gegen den alten
  Stand rot (kein `reset`), ein Gegentest mit Grenze ohne Sprung rot (`reset` bei jedem Abgleich) –, darunter der Umbau
  einer bestehenden Datenbank auf Migration 9 (Zähler bleiben, Grenze 0); 1 App-Test (455). Server mit frischer Datei
  gestartet (Migration 9), Web-Export, Web-Rauchtest und `web:account` grün.
- [x] **V0.2 Teil 3b (App): Einwilligung vor dem Abgleich mit dem Konto (B6)** – erledigt 12.12.2026: Ohne „Ja,
  abgleichen“ geht nichts mehr an `/api/sync`. Neu `lib/syncConsent.ts`: Antwort je Konto mit der Fassung
  (`SYNC_CONSENT_VERSION` 1), Voreinstellung „noch nicht gefragt“ – auch für alle, die bisher ohne Frage abglichen (ihre
  Daten bleiben auf dem Server bis zum „Nein“). Neu `components/SyncConsent.tsx`: die Frage mit dem Kern von B6 (was
  abgeglichen wird, Unverträglichkeiten und Körperdaten als Gesundheitsdaten nach Art. 9, Widerruf jederzeit,
  Eltern-Hinweis bis 18, Link zur Datenschutzerklärung) als Karte auf „Heute“, im Plan vor dem Fragebogen (neues Gerät)
  und oben im Profil – erst, wenn das Gerät übernommen ist und die App die Einwilligung des Kontos kennt (`GET
  /api/consents` jetzt auch beim Start und beim Zurückkehren in die App; ein älterer Server ohne Einwilligungen zählt als
  bekannt); im Profil unter 💾 Sicherung hinter „🔄 Abgleich mit dem Konto einschalten“ (mit „Abbrechen“). „Ja,
  abgleichen“ → `PUT /api/consents/sync`, erst danach `POST /api/sync` (404 eines älteren Servers: Einwilligung nur auf
  dem Gerät). „Nein, nicht abgleichen“ und „Abgleich ausschalten“ (mit Rückfrage): erst aus, auf einen laufenden
  Abgleich warten, dann `DELETE /api/consents/sync` – der Server löscht alles Abgeglichene samt Fotos, die App vergisst
  ihre Marken und gleicht nach dem nächsten Ja von vorn ab; klappt es nicht, gilt der vorige Stand mit Meldung. Im
  Profil „… liegen nur auf diesem Gerät … erst ab, wenn du zustimmst“ bzw. „… ist ausgeschaltet“. Gemeinsames mit dem
  Tagebuch steht in neu `lib/consent.ts` (`diaryBackup.ts` nutzt es, Teil 4 kann es für die KI nehmen). Eine Antwort von
  `GET /api/consents`, die vor einer Antwort auf dem Gerät losging (etwa während Render aufwacht), überschreibt diese
  nicht mehr – für Tagebuch und Abgleich. Texte in fünf Sprachen (`syncConsent.*`). B6 in App und `docs/recht/`: beide
  Platzhalter ersetzt – erst nach dem Ja, die Antwort gilt fürs Konto, „Abgleich ausschalten“ widerruft und löscht (nur
  der Zählerstand bleibt, Teil 3a), Rechtsgrundlage ausdrückliche Einwilligung (Antwort 1), Nachweis wie in B5,
  Speicherdauer bis zum Ausschalten, spätestens bis zum Löschen des Kontos; „Kurz gesagt“ angepasst. Mit
  `FOODTRACKER_API_URL` bricht `web:pages` jetzt mit 1 statt 3 offenen Punkten ab (nur der Hinweis oben in Teil B,
  Schluss von V0.2). App-Tests 473 (18 neu: 14 für `syncConsent.ts`, 4 für B6). `web:account` spielt es mit echtem
  Server durch (vor dem Ja kein `/api/sync`, Frage oben im Profil, Einwilligung beim Konto, frische Browser ohne neue
  Frage, „Abgleich ausschalten“ – „Abbrechen“ in der Rückfrage löscht nichts, „Ausschalten“ löscht alles samt Fotos,
  danach geht nichts mehr hoch, auch nach dem Neuladen –, „Abbrechen“ beim Einschalten, wieder eingeschaltet von vorn);
  `web:e2e` beantwortet die Frage nach dem Registrieren und bekommt nach dem Löschen der Browserdaten alles ohne neue
  Frage zurück. Vorläufige Entscheidungen: ein Schalter und eine Rechtsgrundlage (Einwilligung) für den ganzen Abgleich,
  nicht nur für die Gesundheitsdaten – der Fragebogen steckt in denselben Einstellungen wie Sprache und Anzeigename, und
  Antwort 1 nennt die Einwilligung; „Nein“ widerruft auch auf dem Server (die anderen Geräte des Kontos fragen dann
  nicht wieder, und was vor 3b ohne Frage abgeglichen wurde, ist gelöscht); die Frage an drei Stellen, damit ein neues
  Gerät nicht den Fragebogen neu ausfüllt, statt Plan und Essgewohnheiten vom Konto zu holen.
- [x] **V0.2 Teil 3c (Server): Abgleich nur mit Einwilligung** – erledigt 17.12.2026: `POST /api/sync` nimmt den Abgleich
  nur noch mit geltender Einwilligung des Kontos an, sonst 403 `consent_required` mit `kind: "sync"` und dem letzten
  Ereignis (null, wenn es keins gibt) – wie `/api/diary/sync` über `whileConsented`, Rückgängig mit `removeSyncedData`:
  Fällt ein Widerruf mitten in einen Abgleich (etwa am Laptop, während das Handy hochlädt), löscht der Server, was danach
  noch ankam, samt Fotos. Bisher nahm der Server von einem Gerät, das vom Widerruf noch nichts wusste, alles wieder an
  (nach `reset` sogar alles von vorn) – das ist damit zu. Neu in `whileConsented`: Scheitert der Abgleich, nachdem
  währenddessen widerrufen wurde, macht der Server trotzdem rückgängig und antwortet mit 403 – der Abgleich speichert Art
  für Art, ist das Konto bei einer späteren Art voll (`sync_full`), lagen die früheren schon da. App: Auf
  `consent_required` vom Abgleich bleibt er nach einem Widerruf auch auf diesem Gerät aus (Profil „ausgeschaltet“, die
  Marken gelten nicht mehr) statt „keine Verbindung“ mit einem neuen Versuch jede Minute; kennt der Server keine
  Einwilligung (etwa weil ein älterer Server das Ja nicht speichern konnte – so bei Render bis zum Mergen), fragt die App
  neu. Neu `afterSyncConsentRequired` in `lib/syncConsent.ts`, die Regel steht jetzt einmal in `lib/consent.ts`
  (`afterConsentRefused`) und gilt auch fürs Tagebuch. B6 in App und `docs/recht/`: „auch was ein anderes Gerät gerade
  noch hochlädt; danach nimmt er von keinem deiner Geräte mehr etwas an, bis du wieder zustimmst“. 5 neue Server-Tests
  (670) in SQLite und Postgres – gegen den alten Stand rot (200 statt 403 bzw. der Fehler ging ohne Rückgängig weiter),
  mit einem Rückgängig ohne Wirkung rot (Einstellungen und Rezept blieben); die übrigen Abgleich-Tests stimmen vorher
  zu. 3 neue App-Tests (476), 2 Prüfungen mehr für B6. `web:account` spielt es mit echtem Server durch (Widerruf auf einem
  anderen Gerät, die nächste Änderung bekommt 403, die App schaltet aus und sendet nichts mehr; nachgestellt ohne
  Einwilligung fragt sie neu, nach dem Ja ist der Plan wieder im Konto) – mit der App von vor diesem Teil rot;
  Web-Rauchtest, `web:e2e`, `web:pages` und Bundles für iOS und Android grün. Damit ist V0.2 Teil 3 fertig.
- [x] **V0.2 Teil 4 (App): Einwilligung in die KI-Funktionen auf dem Server und mit dem Konto (B3)** – erledigt
  17.12.2026: Die Antwort gilt jetzt je Besitzer wie bei Tagebuch und Abgleich (`lib/aiConsent.ts` auf `lib/consent.ts`):
  mit Konto fürs Konto, ohne Konto fürs Gerät. „Einverstanden“ weist die Einwilligung zuerst auf dem Server nach (`PUT
  /api/consents/ai`, Fassung 3; ein älterer Server ohne Einwilligungen, etwa Render bis zum Mergen, antwortet mit 404 –
  dann nur auf dem Gerät), erst danach geht die KI-Anfrage los; klappt es nicht, bleibt der Dialog mit „Der Server ist
  gerade nicht erreichbar …“ offen. „Erlaubnis widerrufen“ im Profil: sofort aus, dann `DELETE /api/consents/ai`; ohne
  Verbindung bleibt die Erlaubnis mit Meldung (sonst brächte `GET /api/consents` sie zurück). Nach der Anmeldung gilt die
  Einwilligung des Kontos (`GET /api/consents` nach der Übernahme des Geräts): Wer sich mit einem anderen Konto anmeldet,
  wird gefragt; wer sich auf dem eigenen Gerät registriert, behält die des Geräts (der Server übernimmt sie beim Anmelden
  wie seit Teil 1). Eine Zustimmung von vor Teil 4 (galt für das ganze Gerät) gehört dem, der beim ersten Start
  angemeldet ist; kennt der Server für ihn keine, weist die App sie einmal nachträglich nach (`aiConsentToRecord` – ohne
  Konto gleich beim Start, mit Konto nach dem Holen der Einwilligungen); kennt er eine Zustimmung oder einen Widerruf,
  gilt seins. Im Profil mit Konto „Die Erlaubnis gilt für dein Konto …“. Texte in fünf Sprachen
  (`aiConsent.profileAccount`, `revokeOffline`, `revokeFailed`). B3 in App und `docs/recht/`: für wen die Antwort gilt,
  „Erlaubnis widerrufen“ mit Konto für alle Geräte, Nachweis wie in B5 (Art: KI-Funktionen); ohne KI auf dem Server ein
  Satz, dass FoodTracker trotzdem fragt und der Server dann nur die Antwort speichert; B2: die Einwilligungen (B3, B5)
  kommen beim Anmelden ins Konto. App-Tests 493 (17 neu: 13 für `aiConsent.ts`, 4 für B2 und B3), Server unverändert
  (670). `web:account` spielt es mit echtem Server durch (Nachweis nach „Einverstanden“ für das Gerät, Widerruf auch auf
  dem Server, eine ältere Zustimmung genau einmal nachgetragen und ohne neue Frage, Registrieren nimmt sie ins Konto mit,
  ein anderes Konto auf demselben Gerät wird gefragt); Web-Rauchtest, `web:e2e`, `web:pages` und Bundles für iOS und
  Android grün. Vorläufige Entscheidungen: (1) Vor KI-Anfragen prüft der Server weiter nur den Header, nicht den
  gespeicherten Nachweis – zur KI speichert er nichts, was ein Widerruf löschen müsste, und eine Prüfung je Anfrage
  bräuchte eine Abfrage mehr. (2) Die Einwilligung eines Geräts ohne Konto kommt beim Anmelden ins Konto (wie seit Teil 1
  für alle Arten, wie Tagebuch und Sterne): „Wer sich auf einem fremden Gerät anmeldet, wird gefragt“ gilt damit für
  Geräte, auf denen jemand mit seinem Konto zugestimmt hat; was ein Gerät ohne Konto hat, gehört dem, der sich darauf
  anmeldet (siehe „Geteilte Geräte“). (3) „Einverstanden“ wartet auf den Server, statt erst lokal zuzustimmen und später
  nachzutragen – sonst könnte eine Antwort auf dem Gerät einen neueren Widerruf auf einem anderen Gerät überschreiben.
  Ideen „Einwilligung nachweisen“, „Einwilligung gilt pro Gerät“.
- [x] **V0.2 Teil 5 (Server und App): Nutzerverzeichnis nur mit Zustimmung (B2)** – erledigt 18.12.2026: Neue Art
  `directory` in `consent/store.ts`, nur mit Konto (sonst 401, neu `ACCOUNT_ONLY_CONSENTS` wie bei `sync`).
  `/api/users` zeigt nur Konten, deren letzte Antwort ein Ja ist (neu `ConsentStore.consenting`), gesperrte weiter
  nicht; „Im Nutzerverzeichnis zeigen“ gilt mit `PUT /api/consents/directory` sofort, `DELETE` nimmt das Konto sofort
  heraus – außer dem Nachweis speichert der Server dazu nichts. Beim Registrieren mit E-Mail und Passwort nimmt
  `/api/auth/register` die Fassung unter `directory` mit (eine ungültige: 400, ohne Konto anzulegen). Dabei gefunden und
  behoben: Die Suche im Verzeichnis fand Konten auch über ihre E-Mail-Adresse – so ließ sich prüfen, wem eine Adresse
  gehört; jetzt nur noch im Namen (`UserStore.list` mit `byEmail`, der Admin-Bereich sucht weiter auch nach Adressen).
  App: neu `lib/directoryConsent.ts` (Fassung 1, Stand nur im Speicher aus `GET /api/consents` bzw. der Antwort auf
  `PUT`/`DELETE`) und `components/DirectoryListing.tsx` – Chip „👥 Im Nutzerverzeichnis zeigen“ mit dem, was andere
  dort sehen, beim Registrieren (voreingestellt aus), im Profil unter 🔐 Konto und oben im Verzeichnis; nur, wenn
  `/api/health` die Art nennt (ältere Server zeigen alle Konten, dort kein Chip). Ein leeres Verzeichnis sagt „Niemand
  gefunden – hier stehen nur Konten, die zugestimmt haben.“; der Hinweis beim Namen passt dazu. Texte in fünf Sprachen.
  B2 in App und `docs/recht/` (README ergänzt): nur mit Zustimmung, voreingestellt aus, Suche nur nach Namen, jederzeit
  wieder heraus, Nachweis wie in B5, Rechtsgrundlage Einwilligung (lit. a); Admins sehen zum Verwalten alle Konten.
  8 neue Server-Tests (678) in SQLite und Postgres – gegen den alten Stand rot (alle Konten im Verzeichnis, Suche über
  die Adresse) –, 11 neue App-Tests (504). `web:account` spielt es mit echtem Server durch (Haken beim Registrieren
  voreingestellt aus und angehakt – gleich im Verzeichnis mit Nachweis –, im Profil heraus, oben im Verzeichnis wieder
  hinein); Web-Rauchtest, `web:e2e`, `web:pages` (mit Render-Adresse wie bisher nur der Hinweis oben in Teil B offen)
  und Bundles für iOS und Android grün. Vorläufige Entscheidungen: (1) Das Verzeichnis sehen alle Angemeldeten, auch wer
  selbst nicht drinsteht – das zeigt von ihnen nichts. (2) Bestehende Konten stehen nach dem Update nicht mehr drin, bis
  sie zustimmen (voreingestellt aus, wie geplant). (3) Bei Google und Apple entsteht das Konto ohne Formular – dort
  nach der Anmeldung im Profil. Idee „Nutzerverzeichnis nur mit Zustimmung“.
- [x] **V0.2 Schluss: Teil B ohne Platzhalter, Kontaktformular im Impressum** – erledigt 18.12.2026: Der Hinweis oben in
  Teil B („… bis dahin nur zum Testen“) ist entfallen – Teil B hat für den Betrieb in `angaben.ts` (Weg b ohne KI,
  Brevo) keinen Platzhalter mehr. `zweiterKontakt` ist jetzt „Kontaktformular“ (Benjamins Antwort vom 08.12.2026: Nummer
  raus, sobald der Server eine feste Adresse hat – Render seit 10.12.2026), `stand` 18. Dezember 2026. Damit baut `npm
  run web:pages` mit `FOODTRACKER_API_URL` (geprüft mit der Render-Adresse) ohne offenen Punkt; ohne Server-Adresse
  bricht es ab und nennt jetzt die Variable statt „in angaben.ts eintragen“ (neu `contactFormNeedsServer` in
  `texte.ts`). **Vor dem Mergen muss die Repository-Variable `FOODTRACKER_API_URL` stehen** (legen Benjamin bzw. Claude
  im Chat an, nicht die Nachtschicht), sonst baut der Pages-Workflow keine neue Web-Version – die bisherige bleibt
  online. `docs/recht/` (Hinweise für Benjamin, Entscheidungen, „Wichtig vor dem Mergen“), README,
  `docs/SERVER-HOSTING.md` und die Kommentare im Pages-Workflow nachgezogen. App-Tests 506 (2 neu: echtes Impressum mit
  Kontaktformular und was `web:pages` mit und ohne Server-Adresse findet, `contactFormNeedsServer`; „nur der Hinweis
  oben offen“ jetzt „kein Platzhalter mehr“), Server 678 unverändert. Die Pages-Version mit Render-Adresse im Browser
  geprüft (kein „Entwurf“, keine Telefonnummer, Teil B ohne Platzhalter, der Link führt zu `/Bennitut/contact`);
  `web:account` prüft jetzt mit echtem Server das Impressum ohne „Entwurf“ und den Link zum Formular. Ohne Server zeigt
  die App „Entwurf“ mit dem fehlenden zweiten Kontaktweg (der Web-Rauchtest erwartet das so). Damit ist V0.2 (Aufgabe
  18) fertig.
- [x] **V0.3 = Aufgabe 19** (Teile 1 bis 5 fertig seit 19.12.2026.) (Grenzen für einen Server für andere), in diesen Teilschritten:
- [x] **V0.3 Teil 1a (Server): höchstens 50 MB Fotos je Konto** – erledigt 18.12.2026: Neu `storage/photoQuota.ts`. Es
  zählen alle Dateien im Bildspeicher, die einem Besitzer gehören: Fotos eigener Rezepte und „Nur ich“-Fotos aus dem
  Abgleich, Fotos in der Galerie (`recipe_photos`) und Fotos geteilter Rezepte; öffentliche Fotos im Abgleich zeigen auf
  die Datei der Galerie und zählen dort einmal. Die Größe je Datei merkt sich die neue Tabelle `image_sizes` (Migration
  10, nur Schlüssel und Bytes, ohne Besitzer) – wem ein Foto gehört, steht weiter nur bei den Daten, deshalb stimmt die
  Zählung auch nach Übernahme ins Konto, Löschen oder Widerruf ohne eigene Buchführung; Fotos von vor dem Update liest der
  Server beim ersten Zählen einmal aus dem Bildspeicher. Grenze `PHOTO_QUOTA_MB` (Standard 50 – Benjamins Antwort vom
  11.12.2026; 0 = keine; Unklares lässt den Server nicht starten), im Serverfenster hinter „Fotos:“. Was darüber geht:
  Der Abgleich speichert den Eintrag ohne das neue Foto und sagt es in der Antwort (`photoQuota: { refused, usedBytes,
  limitBytes }`) – die App behält das Foto dann auf dem Gerät (so schon heute bei Fotos, die der Server nicht lesen
  kann); ersetzte und gelöschte Fotos zählen im selben Abgleich gleich nicht mehr. Fotos für die Galerie und geteilte
  Rezepte mit neuem Foto lehnt der Server mit `413 storage_full` (samt `usedBytes`, `limitBytes`) ab, ohne etwas zu
  speichern; ein Rezept ohne Foto geht weiter. Neu `GET /api/storage` (nur mit Konto) für die Zeile im Profil (Teil
  1b). App: Text `errors.storage_full` mit der Grenze in fünf Sprachen (beim Teilen sichtbar), `errorParams` nennt
  `limit`. 15 neue Server-Tests in SQLite und Postgres (694) – jede Regel gegen eine absichtlich kaputte Fassung geprüft
  (Galerie nicht gezählt, `>=` statt `>`, ersetztes Foto nicht herausgerechnet, Größe nicht gemerkt, keine Prüfung beim
  Teilen: rot) –, 2 neue App-Tests (508); Web-Export und Web-Rauchtest grün. Vorläufige Entscheidungen: (1) Im Abgleich
  kein `413 sync_full` für die ganze Anfrage wie in der Idee vorgeschlagen – sonst stünde wegen eines Fotos der
  Abgleich von Favoriten, Texten, Fotos und Verlauf still, und die App meldete jede Minute „keine Verbindung“; stattdessen
  ohne das Foto, das auf dem Gerät bleibt. (2) 50 MB = 50 × 1024 × 1024 Bytes. (3) Ohne Konto gilt die Grenze je
  Geräte-ID (frei erfindbar, also kein Schutz) – das schließt Teil 2. (4) Zwei Anfragen desselben Kontos genau
  gleichzeitig können die Grenze um ein paar Fotos überschreiten (Schutz vor Missbrauch, keine Abrechnung).
- [x] **V0.3 Teil 1b (App): Platz für Fotos zeigen** – erledigt 18.12.2026: Neu `lib/photoSpace.ts` und
  `components/PhotoSpace.tsx`. Im Profil unter 🔐 Konto „📷 Fotos im Konto: 12,3 von 50 MB“ (bei jedem Öffnen `GET
  /api/storage`; MB mit einer Nachkommastelle, mit Fotos mindestens 0,1; ohne Grenze „… 12,3 MB“; ältere Server ohne die
  Schnittstelle bzw. ohne Antwort: keine Zeile). `syncData` zählt Fotos ohne Platz über alle Anfragen eines Abgleichs
  zusammen (`photoQuota`) und dazu neue Fotos (`imagesSent`: data-URIs eigener Rezepte und privater Fotos). Hatte im
  Abgleich ein Foto keinen Platz, steht auf „Heute“ (Kasten) und im Profil unter 💾 Sicherung „Dein Platz für Fotos im
  Konto ist voll (bis 50 MB): Neue Fotos bleiben vorerst nur auf diesem Gerät. …“ – bis ein neues Foto wieder Platz hat,
  nur für das Konto, bei dem es passiert ist, und nur in dieser Sitzung. Galerie: Lehnt der Server ein öffentliches Foto
  ab, zeigt die App seine Meldung (z. B. Platz voll, genug Fotos zum Rezept) und „Das Foto wurde nur privat
  gespeichert.“; „Ohne Verbindung …“ nur noch ohne Verbindung. Texte in fünf Sprachen. 12 neue App-Tests (520), jede
  Regel gegen eine absichtlich kaputte Fassung geprüft (nicht zusammengezählt, Pfade als neue Fotos gezählt, private
  Fotos nicht gezählt, ohne Mindestwert 0,1, Hinweis bleibt trotz Platz, Grenze 0 als Angabe, Hinweis für andere Konten:
  rot). `web:account` läuft jetzt mit `PHOTO_QUOTA_MB=1` und spielt es mit echtem Server durch (älterer Server ohne Zeile,
  Zeile mit den Zahlen, bis auf 2 KB gefüllt, öffentliches Foto nur privat mit der Meldung, im Konto ohne Foto und auf dem
  Gerät mit, Hinweis auf „Heute“ und im Profil, nach dem Löschen hat ein neues Foto Platz und der Hinweis ist weg). Server
  694, Web-Export, Web-Rauchtest und Bundles für iOS und Android grün. Vorläufige Entscheidungen: (1) Der Hinweis gilt
  für die Sitzung – nach einem Neustart erst wieder, wenn ein neues Foto keinen Platz hat. (2) Fotos, die keinen Platz
  hatten, gehen erst wieder mit, wenn sich ihr Rezept bzw. Foto ändert (Idee „Fotos ohne Platz nachreichen“). (3) Belegt
  wird gerundet (49,96 MB zeigt „50 von 50 MB“), mit Fotos mindestens 0,1 MB.
- [x] **V0.3 Teil 2: Öffentliche Fotos und geteilte Rezepte nur mit Konto** (Moderation, Löschen und der Platz aus Teil 1
  hängen dann an einem Konto; ohne Konto sagt die App, wofür es eins braucht). Datenschutzerklärung prüfen. (Teile 2a
  und 2b fertig seit 18.12.2026.) Am 18.12.2026 geteilt wie bei V0.2 (vorläufige Entscheidung: erst die App, zuletzt die
  Pflicht im Server – so läuft jeder Stand für sich):
- [x] **V0.3 Teil 2a (App): Öffentliche Fotos und Teilen nur mit Konto** – erledigt 18.12.2026: Neu `lib/sharing.ts`
  (`shareAccess`: mit Server und Konto „ok“, ohne Konto „account“, ohne Server „server“; `canMakePublic`; `sharedName`).
  Galerie: ohne Konto statt der Wahl „🌍 Öffentlich“/„🔒 Nur ich“ das Abzeichen „🔒 Nur ich“ und „Öffentliche Fotos gehen
  nur mit Konto (👤 Profil → Anmelden oder registrieren) – dann kannst du sie von jedem Gerät aus wieder löschen. Ohne
  Konto bleibt dein Foto auf diesem Gerät.“; das Foto bleibt privat, „Öffentlich machen“ gibt es nur mit Konto. Eigenes
  Rezept: ohne Konto statt „In der Community teilen“ „Teilen geht nur mit Konto – …“ und „Anmelden oder registrieren“
  (führt zur Anmeldung); „Aus der Community entfernen“ geht weiter ohne Konto – für Rezepte, die ein Gerät früher ohne
  Konto geteilt hat. Der Hinweis „Lege in den Einstellungen einen Anzeigenamen fest …“ entfällt: Mit Konto nimmt der
  Server ohnehin dessen Namen, die App schickt den Anzeigenamen, sonst den Namen des Kontos. Texte in fünf Sprachen
  (`recipes.shareNeedsAccount`, `feedback.publicNeedsAccount`; `recipes.needName` entfällt). B4 in App und
  `docs/recht/`: „Rezepte teilen und öffentliche Fotos gehen nur mit Konto (B2)“, warum, was mit früher ohne Konto
  Geteiltem geschieht, „mit dem Namen deines Kontos“ statt „mit deinem Anzeigenamen“; „Kurz gesagt“ „(nur mit Konto)“.
  README nachgezogen. 7 neue App-Tests (527) – jede Regel gegen eine absichtlich kaputte Fassung geprüft (ohne Konto
  „ok“, ohne Server nicht „server“, „Öffentlich machen“ ohne Konto bzw. für Pfade, Anzeigename ohne Trimmen: rot).
  `web:account` spielt es mit echtem Server durch (ohne Konto: Hinweis im Foto-Dialog, kein „🌍 Öffentlich“, Foto „Nur
  ich“, kein „Öffentlich machen“, eigenes Rezept mit Hinweis und Weg zur Anmeldung, keine Anfrage an Galerie oder
  Community; mit Konto „In der Community teilen“ und „🌍 Öffentlich“ ohne Hinweis); Web-Export, Web-Rauchtest und Bundles
  für iOS und Android grün, Server unverändert (694). Vorläufige Entscheidungen: (1) Die App verlangt das Konto immer,
  auch von einem älteren Server, der noch ohne annimmt – Render und GitHub Pages kommen mit demselben Merge, Expo Go lädt
  vom Laptop. (2) Im Foto-Dialog kein Knopf zur Anmeldung (er läge über dem offenen Dialog, das Foto ginge verloren), der
  Text nennt den Weg. (3) Sterne, Favoriten und „Problem melden“ bleiben ohne Konto möglich.
- [x] **V0.3 Teil 2b (Server): öffentliche Fotos und geteilte Rezepte nur mit Konto** – erledigt 18.12.2026: `POST
  /api/recipes/:id/photos` und `POST /api/community/recipes` antworten ohne Anmeldung mit `401 account_required` (neu
  `requireAccount` in `server/src/app.ts`), mit abgelaufener Sitzung mit `401 auth_invalid_token` wie beim Tagebuch –
  vorher speicherte der Server dann still unter der Geräte-Kennung (gegen den alten Stand geprüft: 201, beim Foto mit
  leerem Namen). Gespeichert wird unter dem Konto, mit dessen Namen. Löschen (`DELETE /api/photos/:id`) und „Aus der
  Community entfernen“ gehen für Älteres weiter mit der Geräte-Kennung, beim Anmelden kommt es wie bisher ins Konto;
  Sterne, Favoriten und „Problem melden“ weiter ohne Konto. App: Text `errors.account_required` in fünf Sprachen („Das
  geht nur mit Konto (👤 Profil → Anmelden oder registrieren).“) – für ältere Apps, die noch ohne Konto teilen ließen,
  bzw. falls eine Anfrage doch ohne Anmeldung hinausgeht. Neu `server/test/sharing.test.ts` (5 Tests: ohne Konto beides
  abgelehnt und nichts gespeichert, abgelaufene Sitzung, mit Konto unter dessen Namen, Altes ohne Konto löschen; gegen
  den alten Stand rot, die abgelaufene Sitzung auch gegen eine Fassung ohne deren Prüfung); `api`, `claim`,
  `communityStorage` und `objectStorage` teilen jetzt mit Konto bzw. legen Altdaten direkt über die Stores an (Server
  699). 1 App-Test (528: Text da, nennt „👤 Profil“ und „Anmelden oder registrieren“ so, wie sie heißen). `web:account`
  prüft mit echtem Server 401 `account_required` für beide (nichts gespeichert) und löscht Foto und Rezept aus den alten
  JSON-Dateien ohne Konto. README (Sicherheit im Internet) ergänzt; B4 stimmt schon („nur mit Konto“, früher Geteiltes
  bleibt bis zum Löschen). Web-Export, Web-Rauchtest und Bundles für iOS und Android grün; `web:account` im zweiten
  Lauf grün, im ersten einmal rot an einer Stelle, die diese Änderung nicht berührt (Idee „`web:account` einmal rot bei
  „Konto löschen““; der Test nennt bei einem Fehler jetzt die letzten Navigationen). Vorläufige
  Entscheidungen: (1) Die Prüfung kommt vor dem Lesen des Inhalts und vor der Grenze für Uploads – ohne Konto 401 auch
  bei ungültigem Inhalt, abgelehnte Anfragen zählen nicht gegen die 60 Uploads pro Stunde. (2) `authorName` bleibt im
  Format der Anfrage: Die App schickt ihn, ältere Server brauchen ihn, und die Idee „Anzeigename wirkt mit Konto nicht“
  könnte ihn wieder nutzen; mit Konto nimmt der Server weiter den Namen des Kontos. (3) Ältere Apps ohne den neuen Text
  zeigen bei `account_required` „Etwas ist schiefgelaufen“ – Render und GitHub Pages kommen mit demselben Merge.
- [x] **V0.3 Teil 3: Fotos für die Erkennung vorher auf etwa 1600 px verkleinern** (Mahlzeit, Kassenbon) – erledigt
  18.12.2026: Neu `scanPhoto` in `lib/photos.ts`: Das Foto wird schon beim Laden verkleinert (`ImageManipulator.manipulate`
  mit `maxWidth`/`maxHeight`, neu in SDK 58 und in Expo Go – das volle Foto kommt nie in den Speicher, Hochformat bleibt
  Hochformat, auch mit EXIF-Drehung) und geht als JPEG hinaus: Mahlzeit höchstens 1600 Pixel (Qualität 0,7), Kassenbon
  höchstens 2576 (0,8). Vorher ging es in voller Größe hinaus (bis rund 5 MB als Base64, im Browser die Originaldatei
  ohne jede Kompression). Die Auswahl liefert kein Base64 mehr und kodiert nicht mehr in voller Größe neu. Lässt sich ein
  Foto nicht öffnen (im Browser z. B. HEIC außerhalb von Safari), zeigt die App „Das Foto ließ sich nicht lesen …“
  (vorhandener Text `errors.invalid_image`, fünf Sprachen) ohne leere Vorschau, und nichts geht an den Server – vorher
  ging die Datei als „JPEG“ hinaus und scheiterte erst bei der KI. `toMediaType` in `lib/api.ts` entfällt. Web-Rauchtest
  neu mit nachgestelltem Server (`smokeScan`): Handyfoto 4032 × 3024 kommt als 1600 × 1200, Bildschirmfoto 800 × 600
  (PNG) als JPEG in derselben Größe, Kassenbon 3024 × 4032 über „📷 Foto aufnehmen“ als 1932 × 2576, eine unlesbare
  Datei mit Meldung, ohne Anfrage und ohne Vorschau – gegen den alten Stand rot (4032 × 3024 an den Server), die
  Vorschau gegen eine Fassung, die sie stehen lässt. App 528 Tests, Server 699 (nur der Kommentar zur Größengrenze),
  Web-Export, Web-Rauchtest und Bundles für iOS und Android grün. Vorläufige Entscheidungen: (1) Kassenbon 2576 statt
  1600 Pixel: Seit Claude 4.7 liest Claude Bilder bis 2576 Pixel (vorher 1568 – darauf beruhte „etwa 1600“), bei langen
  Bons bleibt so die Schrift lesbar; für Mahlzeiten reichen 1600, das halbiert mit Claude die Bild-Tokens. (2) Die
  Größengrenze für `/api/analyze/*` bleibt 12 MB, weil ältere Fassungen der App das Foto in voller Größe schicken.
  (3) Einzelbilder aus Videos bleiben auf dem Handy, wie sie sind (Idee „Einzelbilder aus Videos auf dem Handy in voller
  Größe“).
- [x] **V0.3 Teil 4: Fremde Bildadressen in Admin-Änderungen ablehnen** (`PUT /api/admin/recipes/:id`) – erledigt
  18.12.2026: Neu `server/src/admin/recipeImage.ts`. Ändert ein Admin ein Katalogrezept, nimmt der Server als Foto nur
  ein Katalogfoto (Adresse aus `recipeImages.ts`, auch das eines anderen Rezepts – Bildnachweis und Quelle setzt er aus
  `recipeImages.ts`, damit die Lizenz erfüllt bleibt) oder ein eigenes Foto als data-URI mit einem echten JPEG, PNG oder
  WebP darin (`decodeDataUri`), so wie es der Editor schickt. Alles andere – fremde Adressen, `//…`, Adressen im
  eigenen Netz, Pfade im Bildspeicher, `javascript:`, `file:`, dasselbe Flickr-Foto in anderer Größe – lehnt er mit
  `400 foreign_image` ab, eine data-URI ohne Bild mit `400 invalid_image`; von der Änderung wird dann nichts
  gespeichert. App: Text `errors.foreign_image` in fünf Sprachen („Dieses Foto kommt von einer fremden Adresse. …
  Tippe auf „Foto entfernen“ oder wähle ein eigenes.“), 1 App-Test (529: nennt den Knopf so, wie er heißt; gegen einen
  falschen Knopfnamen rot). Neu `server/test/adminRecipes.test.ts` (6 Tests, Server 705): gegen den alten Stand 4 rot,
  jede Regel gegen eine absichtlich kaputte Fassung geprüft (Bildnachweis wie geschickt, jede Adresse auf den Hosts der
  Katalogfotos, data-URI ohne Prüfung der Bytes, Pfade im Bildspeicher erlaubt: jeweils rot); mit echtem Server per
  curl nachgespielt. README (Sicherheit im Internet, Tests) und `docs/recht/README.md` (Entscheidung 2) ergänzt;
  Abschnitt 4 der Datenschutzerklärung stimmt so weiter. Web-Export, Web-Rauchtest und Bundles für iOS und Android grün.
  Vorläufige Entscheidungen: (1) Ein eigenes Foto des Admins bleibt erlaubt – es geht an niemanden sonst, und der
  Editor bietet „📷 Foto aufnehmen“ und „🖼️ Aus Galerie“ auch für Katalogrezepte an (die Idee nahm an, die Admin-Ansicht
  biete das nicht an). (2) Schon gespeicherte Änderungen bleiben, wie sie sind: Die App konnte nie eine fremde Adresse
  schicken, nur ein Aufruf der Schnittstelle von Hand; speichert ein Admin so ein Rezept, kommt der neue Hinweis.
  (3) Pfade im Bildspeicher gelten als fremd, solange der Server Admin-Fotos nicht selbst dort ablegt (Idee
  „Admin-Fotos in den Bildspeicher“).
- [x] **V0.3 Teil 5: „Abbrechen“ beendet auch die laufende KI-Anfrage** (AbortSignal bis zu Claude bzw. Ollama) – erledigt
  19.12.2026: `AiRequest` hat jetzt `signal`. „Abbrechen“ beim Video-Import (`DELETE /api/recipes/import/video/<id>`)
  trennt damit auch die Verbindung zu Claude (Option `signal` des SDK), zu Ollama (zusammen mit dem Zeitlimit – Ollama
  hört dann auf zu rechnen) und zu Whisper; vorher beendete es nur ffmpeg, Spracherkennung und KI-Anfrage liefen bis zum
  Ende weiter (die Idee nahm an, Whisper sei schon dabei). Lädt Ollama gerade das Modell, wartet eine abgebrochene Anfrage
  nicht weiter, das Laden läuft für die nächste weiter; schon vorher Abgebrochenes geht gar nicht hinaus. Gleiche
  Anfragen, die gemeinsam auf eine Antwort warten (Zwischenspeicher), bricht der Server erst ab, wenn keine mehr wartet –
  „Abbrechen“ auf einem Gerät nimmt einem anderen die Antwort nicht. Im Serverfenster „…: abgebrochen nach 3.2 s“.
  Abgebrochene Anfragen an Claude zählen zum Monatsdeckel geschätzt wie eine vollständige Antwort (`abortedUsage` in
  `ai/models.ts`: ein Token je 3 Zeichen, 2600 je Bild, 2000 Tokens Antwort) – was Anthropic davon berechnet, verrät die
  API nicht. Neu `server/test/aiAbort.test.ts` (9 Tests; Claude über das echte SDK gegen eine nachgebaute API, die
  Verbindung wird getrennt) und 2 Tests in `videoImport.test.ts` (mit ffmpeg: „Abbrechen“ während KI bzw. Spracherkennung
  trennt die Verbindung binnen einer Sekunde, danach geht nichts mehr an die KI); alle gegen den alten Stand rot, die
  Zählung der Wartenden auch gegen eine Fassung ohne sie (Server 716). App unverändert (529); kein Web-Export nötig (nur
  Server). README ergänzt. Vorläufige Entscheidungen: (1) Abgebrochene Anfragen an Claude lieber zu hoch zählen als gar
  nicht – ohne Zählung ließe sich der Monatsdeckel mit „Abbrechen“ umgehen (Idee „Kosten abgebrochener Claude-Anfragen
  genauer“). (2) Import aus einem Link, Foto und Kassenbon haben kein „Abbrechen“ – dafür die Idee „Abbrechen auch ohne
  Video“.
- [x] **V0.4 Anleitung für Tester:innen:** in `marketing/clips.md` den echten Link (https://bennitut.github.io/Bennitut/)
  statt Platzhalter; kurze Anleitung `docs/TESTER.md` in Deutsch und Englisch: Web-Version öffnen, am iPhone „Zum
  Home-Bildschirm“, Konto anlegen, erste Anfrage kann bis zu einer Minute dauern (Render schläft), KI-Funktionen sind
  vorerst aus, Fehler über 👤 Profil → ✉️ Kontakt melden. Dabei die Promo-Clips neu aufnehmen (`npm run web:export`,
  dann in `marketing/clips/` `node make-clips.cjs`): Clip 02 zeigt nach „Abgehaktes in den Vorrat“ noch kurz „Liefern lassen – Bald
  verfügbar“, das es seit V0.1 Teil 3 nicht mehr gibt. Danach weiter mit V4.2. – erledigt 19.12.2026: Neu
  `docs/TESTER.md`, Deutsch und Englisch in je sechs kurzen Abschnitten: Web-Version öffnen, auf den Home-Bildschirm
  (iPhone seit iOS 26 über die drei Punkte neben der Adresse → „Teilen“ → „Zum Home-Bildschirm“, Android „App
  installieren“), Plan, Einkauf und „Gegessen“ ausprobieren, Konto freiwillig samt den Rückfragen zu Abgleich und
  Sicherung, Render schläft (erste Anfrage bis zu einer Minute; bei „Keine Verbindung zum Server.“ noch einmal tippen),
  KI-Funktionen in der Testphase aus (mit der Meldung der App), Fehler über 👤 → „✉️ Kontakt“ → „Fehler“. Neu
  `app/test/testerGuide.test.ts` (3 Tests, App 532): beide Teile mit dem Link, 23 Knöpfe und Meldungen in beiden Sprachen
  so, wie sie in der App heißen, und nichts in Anführungszeichen, was es weder in der App noch bei iOS bzw. Android gibt –
  gegen kaputte Fassungen rot (Link fehlt, Knopf umbenannt, erfundener Knopf, deutscher Knopf im englischen Teil).
  `marketing/clips/clips.md`: Der Link stand schon drin; neu der Verweis auf `docs/TESTER.md` und eine Kurzfassung mit
  Konto statt „es wird nichts hochgeladen“, KI aus, Render schläft. Clips neu aufgenommen (20, 23 und 18 s; 0,76, 1,31
  und 0,78 MB): Clip 02 zeigt nach dem Buchen „✓ 3 Lebensmittel in den Vorrat gebucht.“, kein „Liefern lassen“ mehr.
  Dabei behoben: `make-clips.cjs` erkannte Rezeptfotos nur an Anfragen an Wikimedia und Flickr – seit 04.12. kommen sie
  aus dem eigenen Projekt, die Neuaufnahme hätte in `bildnachweise.md` „Keine Rezeptfotos.“ geschrieben und die
  Namensnennung (CC BY, CC BY-SA) verloren. Jetzt erkennt `creditsFor` sie am Dateinamen (über `recipePhotoFiles.ts`)
  und bricht bei einem Foto ohne Nachweis ab; `main()` läuft nur noch beim Aufruf mit node. Neu
  `marketing/clips/make-clips.test.cjs` (6 Tests, jede Regel gegen eine kaputte Fassung geprüft). README ergänzt.
  Vorläufige Entscheidung: Die Anleitung beschreibt den Stand nach dem Merge von PR #3 mit `FOODTRACKER_API_URL` (Konto
  und Kontakt über Render); die Web-Version von heute hat noch keinen Server. Damit ist Vorrang 0 fertig.

## Vorrang 3: Benjamins Wünsche vom 08.12.2026 (nach dem gemeinsamen Test mit Claude im Chat)

Am 08.12.2026 gegen 11 Uhr hat Claude im Chat mit Benjamin auf seinem Windows-Laptop getestet (Stand nach dem Merge von
PR #2): Konto, Abgleich, Reel-Import per Link, Kontaktformular und Expo Go am iPhone laufen. Drei Wünsche, in dieser
Reihenfolge, pro Lauf ein abgeschlossener, grüner Teilschritt:

- [x] **V3.1 Import: „The AI took too long“ beheben.** Beobachtet: Der erste Import (YouTube-Link, Ollama mit
  `gemma4:e4b`) brach nach gut 4 Minuten mit `ai_timeout` ab; der zweite Versuch direkt danach war in rund einer Minute
  fertig. Vermutlich lädt Ollama beim ersten Aufruf das Modell. Auffällig: `GET /api/ps` meldete für `gemma4:e4b`
  nur `size_vram` 406700686 (rund 0,4 GB) – das Modell läuft womöglich größtenteils auf der CPU statt auf der RTX 4070.
  Ursache klären und beheben, z. B.: Modell beim Serverstart im Hintergrund vorladen (`keep_alive`) und im
  Serverfenster melden, wann es bereit ist; beim ersten Aufruf ein längeres Zeitlimit oder automatisch ein zweiter
  Versuch; in der App während des Wartens „Die KI wird gestartet …“ statt eines Fehlers. Im Serverfenster und in
  `/api/health` anzeigen, ob Ollama das Modell auf der Grafikkarte oder der CPU rechnet (`size_vram` gegenüber
  `size`), mit einem Hinweis, was Benjamin tun kann (z. B. Ollama aktualisieren, Treiber, `OLLAMA_*`-Einstellungen –
  vorher in der Ollama-Doku prüfen). Mit Tests (nachgebautes Ollama, auch der langsame erste Aufruf). – erledigt
  08.12.2026: Ursache: Das Laden des Modells zählte zum Zeitlimit der Antwort (240 s), und das Modell lag fast ganz im
  Arbeitsspeicher – auf dem Prozessor brauchen Laden, rund 7.700 Zeichen Anweisungen mit Zutatenkatalog und Schema, das
  Vorschaubild und die Antwort zusammen Minuten; der zweite Versuch war schnell, weil Ollama den schon gelesenen Anfang
  der Anfrage behält. Jetzt prüft der Server vor jeder Anfrage mit `GET /api/ps`, ob das Modell mit derselben
  Kontextlänge geladen ist, und lädt es sonst eigens (`POST /api/generate` nur mit Modell, wie „Load model“ in der
  Ollama-Doku) mit eigenen 5 Minuten; `OLLAMA_TIMEOUT_SECONDS` gilt nur noch für die Antwort (höchstens 300 wie
  dokumentiert). Beim Start lädt er es im Hintergrund vor; das Fenster meldet, wann es bereit ist und ob es auf der
  Grafikkarte oder größtenteils auf dem Prozessor rechnet (unter 50 % im Grafikspeicher), dann mit Hinweisen nach der
  Ollama-Doku (`ollama ps`, Treiber ab 551.61, `server.log`, README „KI ist langsam“). `/api/health` meldet `ai.memory`,
  das Profil „rechnet größtenteils auf dem Prozessor“. Die App ruft vor jeder KI-Funktion `POST /api/ai/warmup` auf und
  zeigt nach 1,5 s „⏳ Die KI wird gestartet …“ (fünf Sprachen). `OLLAMA_KEEP_ALIVE` wie bei Ollama (Standard 30m); die
  Weiterleitung lässt `GET /api/ps` und Laden ohne Prompt durch. Kein automatischer zweiter Versuch (verdoppelte die
  Wartezeit). 21 Server-Tests (535), 5 App-Tests (326), `web:e2e` prüft Vorladen, Laden vor dem Import mit Hinweis und
  die Zeile im Serverfenster. Ob Benjamins Modell auf der Grafikkarte rechnet, zeigt erst sein Laptop (Rückmeldung im PR).
- [x] **V3.2 ffmpeg, damit der Video-Upload funktioniert.** Beobachtet: Das Serverfenster meldet „Video-Import: aus –
  ffmpeg nicht gefunden (nicht im PATH)“. Ziel: Benjamin muss nichts von Hand installieren. Wege prüfen und den
  passenden wählen, im PR begründen: (a) `start-test.cmd` prüft ffmpeg und installiert es bei Bedarf mit
  `winget install --id Gyan.FFmpeg -e` (danach wirkt der PATH erst in einem neuen Fenster – also den neuen Pfad im
  Skript selbst ergänzen oder den Server mit vollem Pfad starten); (b) ein npm-Paket mit fertigem ffmpeg (z. B.
  `ffmpeg-static`, `@ffmpeg-installer/ffmpeg`) nur im Server – Lizenz, Größe und Windows-Unterstützung prüfen; der
  Server sucht dann zuerst `FFMPEG_PATH`, dann PATH, dann das Paket. Danach im PR „In 5 Minuten testen“ den
  Video-Upload als Schritt aufnehmen. Den Upload selbst mit einem echten, kurzen Testvideo über `npm run web:e2e`
  prüfen. – erledigt 08.12.2026: Weg (a). Die npm-Pakete holen ffmpeg per Installationsskript (`ffmpeg-static` mit
  Fassung 6.1.1 von Ende 2023, dazu `@derhuerst/ffprobe-static`) – npm 12 führt solche Skripte seit Juli 2026 nur
  noch nach Freigabe aus – oder bringen alte Fassungen mit (`@ffmpeg-installer`: 4.1 von 2018); der Server liest
  aber Videos von anderen, sobald er über den Tunnel erreichbar ist. Gyan.FFmpeg über winget ist aktuell, lässt sich mit
  `winget upgrade` aktualisieren und bringt ffprobe mit. Das bekannte PATH-Problem dieses Pakets (gilt erst in neuen
  Fenstern, zeigt manchmal auf den falschen Ordner, winget-pkgs Issue 120360) umgeht der Server: Mit `FFMPEG_PATH` sucht
  er nur dort, sonst im PATH und danach selbst in den Ordnern von winget (`Links`, dann Pakete mit „ffmpeg“ im Namen,
  neueste Fassung zuerst, Benutzer vor allen; `src/video/tools.ts`). `start-test.cmd` prüft vor dem Serverstart mit
  `npm run ffmpeg:check` (dieselbe Suche; Exit-Code 0 gefunden, 1 fehlt, 2 falscher `FFMPEG_PATH`) und installiert nur
  bei 1 mit `winget install --id Gyan.FFmpeg -e --source winget` samt Zustimmungen; klappt das nicht, startet alles ohne
  Video-Import. Startmeldung „an (ffmpeg 8.0.1 aus dem Ordner von winget)“, Fassung ohne Zusätze der Builds; bei falschem
  `FFMPEG_PATH` der Hinweis auf `server/.env`. 13 neue Server-Tests (548); `web:e2e` startet den Server ohne ffmpeg im
  PATH, nur mit einem nachgebauten Ordner von winget, und wertet das Testvideo aus. `start-test.cmd` selbst ist ungeprüft
  (kein Windows in der Nachtschicht) – Rückmeldung im PR.
- [x] **V3.3 Anmeldung mit Google.** (Alle drei Teile fertig seit 09.12.2026; Benjamins Client-ID ist seit 09.12.2026
  eingetragen, siehe „Offene Fragen“.) Server (`verifyGoogleToken`) und App (`expo-auth-session`, Knopf nur mit
  `EXPO_PUBLIC_GOOGLE_*_CLIENT_ID`) haben Teile davon schon. Ziel: Google-Anmeldung in der Web-Version, im Browser auf
  dem Laptop und – soweit möglich – in Expo Go am iPhone. Vorher in der Doku von Expo und Google prüfen, was in Expo Go
  geht (native Google-Anmeldung braucht oft einen eigenen Build; dann in Expo Go über den Web-Ablauf oder ehrlich
  „im eigenen Build“). Benjamin muss die OAuth-Client-IDs in der Google Cloud Console selbst anlegen (kostenlos):
  dafür `docs/GOOGLE-ANMELDUNG.md` Schritt für Schritt auf Deutsch (Projekt, Zustimmungsbildschirm, Client-IDs für
  Web, iOS und Android, erlaubte Adressen wie `http://localhost:8081` und `https://bennitut.github.io`, wo die IDs in
  `server/.env` und `app/.env` hinkommen). Konto verknüpfen: Meldet sich jemand mit Google an, dessen bestätigte
  Adresse schon ein Konto mit Passwort hat, nicht still ein zweites Konto anlegen – sicheren Weg wählen (z. B. nach
  dem Passwort fragen) und begründen. Datenschutzerklärung (Google als Anmeldedienst) ergänzen. Mit Tests. Fehlen
  Benjamins Client-IDs, ihn wie in Abschnitt 5a fragen, ob er sie anlegen will; bis dahin bleibt der Knopf aus.
  **Geprüft am 08.12.2026 (Expo-Doku für SDK 58, Google-Doku):** In **Expo Go geht es nicht** – Expo: „Expo Go cannot
  be used for local development and testing of OAuth or OpenID Connect-enabled apps“; die Google-Einstellungen von
  `expo-auth-session` sind als veraltet markiert, empfohlen sind native Bibliotheken (`react-native-nitro-google-signin`
  oder `@react-native-google-signin/google-signin`), die einen eigenen Build brauchen. Google lässt außerdem nur
  https-Adressen oder `localhost` als Rückkehradresse zu, das iPhone im WLAN erreicht den Laptop aber über
  `192.168.…`. Ein Umweg über eine eigene Weiterleitungsseite (wie früher `auth.expo.io`) gäbe das Google-Token an
  beliebige `exp://`-Adressen weiter – deshalb nicht. Für den **Browser** empfiehlt Google statt eines selbst gebauten
  Ablaufs „Google Identity Services“ (`accounts.google.com/gsi/client`, Knopf von Google, ID-Token direkt an die Seite,
  nur „Autorisierte JavaScript-Quellen“ nötig: `http://localhost`, `http://localhost:8081`,
  `https://bennitut.github.io`). Plan in drei Teilen:
- [x] **V3.3 Teil 1: Server legt kein zweites Konto an, sondern verknüpft mit dem Passwort.** – erledigt 08.12.2026:
  Hat die von Google bestätigte Adresse schon ein Konto mit Passwort, antwortet `POST /api/auth/google` mit 409
  `auth_link_required` (samt der Adresse aus dem eigenen Token). Mit `password` verknüpft der Server die Google-Kennung
  mit diesem Konto (Tabelle `user_logins`, Migration 6) und bestätigt die Adresse (ab dann wirkt `ADMIN_EMAILS`), danach
  meldet Google ohne Passwort an; mit `separate: true` entsteht bewusst ein eigenes Konto (Ausweg, wenn jemand das
  Konto mit fremder Adresse angelegt hat und es kein „Passwort vergessen?“ gibt). Warum nicht automatisch verknüpfen:
  Konten mit Passwort entstehen ohne Bestätigungs-Mail – wer sich vorher mit fremder Adresse registriert, behielte sonst
  über das Passwort Zugang zum Konto der echten Inhaber:in. Fehlversuche zählen wie bei der Anmeldung mit Passwort für die
  Adresse. Neu `GOOGLE_WEB_CLIENT_ID` (zählt zu den Client-IDs, die App bekommt sie über `/api/auth/config`); die
  Verknüpfung steht in „Meine Daten exportieren“ (`linkedLogins`) und geht mit dem Konto. 11 Server-Tests (559) mit
  eigenem Schlüssel statt der Schlüssel von Google.
- [x] **V3.3 Teil 2: App – Knopf in der Web-Version, Passwort zum Verknüpfen, Hinweis in Expo Go.** Im Browser
  „Google Identity Services“ mit zwei Schritten: erst der eigene Knopf „Mit Google anmelden“, danach lädt die App das
  Skript von Google und zeigt dessen Knopf (vorher keine Anfrage an Google, wie bei den selbst ausgelieferten Fotos).
  Client-ID aus `/api/auth/config` (sonst `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`). Bei `auth_link_required` die Frage nach
  dem Passwort des vorhandenen Kontos, dazu „Passwort vergessen?“ (wenn es das gibt) und „Eigenes Konto nur für Google
  anlegen“. In Expo Go statt des Knopfs ein Satz, warum es dort nicht geht (Anmeldung mit E-Mail und Passwort oder im
  Browser am Laptop – danach dasselbe Konto). Den veralteten Google-Teil von `expo-auth-session` ablösen. Fünf
  Sprachen, Logik in `app/src/lib` mit Tests, Web-Rauchtest bzw. `web:e2e` mit nachgebautem Google-Skript und
  Testschlüssel. – erledigt 09.12.2026: `components/GoogleSignIn.tsx`, Logik in `lib/googleSignIn.ts`. Im Browser
  erst der eigene Knopf mit dem Satz „Erst wenn du tippst, lädt die App das Anmeldefenster von Google.“; nach dem
  Tippen lädt die App `accounts.google.com/gsi/client` (einmal je Seite, 20 s Zeitlimit; lädt es nicht, etwa wegen
  eines Werbeblockers, eine Meldung und beim nächsten Tippen ein neuer Versuch) und zeigt den Knopf von Google in der
  Sprache der App: Popup, keine automatische Anmeldung, `initialize` nur einmal je Seite (so verlangt es Google), die
  Antwort geht an die gerade offene Anmeldeseite. Bei `auth_link_required` die Frage nach dem Passwort mit der Adresse,
  dazu „Passwort vergessen?“ (nur mit Mail-Dienst; öffnet das Zurücksetzen mit der Adresse) und „Eigenes Konto nur für
  Google anlegen“ mit Hinweis; ein abgelaufenes Token (Google: eine Stunde) schließt die Frage. In Expo Go ein Satz statt
  des Knopfs (E-Mail und Passwort, danach im Browser verknüpfen), ebenso im Browser über `http://192.168.…` (Google
  nimmt als JavaScript-Quelle nur https oder localhost). `expo-auth-session` entfernt (nur noch für den veralteten
  Google-Teil genutzt; expo-doctor 20/20), README angepasst. 19 App-Tests (345); neu `npm run web:google`: nachgebautes
  Skript von Google, ID-Tokens mit eigenem Schlüssel, der Server prüft sie wie im Betrieb (die Schlüssel kommen über ein
  Vorlademodul vom Test) – vor dem Tippen keine Anfrage nach draußen, gesperrtes Skript, neues Konto, Verknüpfen
  (falsches und richtiges Passwort, danach ohne Frage), eigenes Konto; `web:account`, Web-Rauchtest und die Bundles für
  iOS und Android grün.
- [x] **V3.3 Teil 3: Anleitung, Datenschutz, Frage an Benjamin.** `docs/GOOGLE-ANMELDUNG.md` Schritt für Schritt
  (Projekt, Branding, Client-ID „Webanwendung“ mit den JavaScript-Quellen, Eintrag in `server/.env`), Teil B der
  Datenschutzerklärung (Google als Anmeldedienst, Laden des Google-Skripts erst nach dem Tippen) in App und
  `docs/recht/`, README, Startmeldung des Servers, PR „In 5 Minuten testen“; danach Benjamin wie in 5a fragen, ob er
  die Client-ID anlegen will. – erledigt 09.12.2026: `docs/GOOGLE-ANMELDUNG.md` nach der Google-Doku vom 09.12.2026
  (Setup-Seite Stand 18.11.2026, Hilfe zu Clients, Zielgruppe und Branding): Projekt, Branding ohne Logo (mit Logo erst
  eine Markenüberprüfung; ohne zeigt das Fenster von Google die Domain statt „FoodTracker“), Zielgruppe „Extern“ im
  Status „Testen“ – laut Google braucht eine App, die nur Name, E-Mail und Profil abfragt, weder Testnutzerliste noch
  Veröffentlichen –, Client-ID „Webanwendung“ mit den JavaScript-Quellen `http://localhost`, `http://localhost:8081`
  und `https://bennitut.github.io` ohne Weiterleitungs-URIs, Eintrag in `server/.env`, Ausprobieren, Hilfe bei Fehlern.
  Datenschutzerklärung B2 (App und `docs/recht/`): Anmeldefenster erst nach dem Tippen, was Google dabei erfährt
  (Google Ireland Limited, deren Datenschutzerklärung gültig ab 30.11.2026, Data Privacy Framework), was der Server aus
  dem Token speichert (Kennung, Name, bestätigte Adresse, kein Profilbild), Verknüpfen mit dem Passwort,
  Rechtsgrundlage mit Prüfpunkt zur gemeinsamen Verantwortung (Art. 26 DSGVO, „Fashion ID“); „Kurz gesagt“ mit Server
  nennt es, Quellen in `docs/recht/README.md`. Serverfenster: Zeile „Google-Anmeldung“ (an, nur für eigene Builds oder
  aus mit Verweis auf die Anleitung); den Clientschlüssel (`GOCSPX-…`) nimmt der Server nicht als Client-ID an, weil
  die App diese über `/api/auth/config` bekommt (`auth/googleClients.ts`). README und `.env.example` verweisen auf die
  Anleitung. 4 Server-Tests (563), 5 App-Tests (350); Web-Rauchtest und `web:google` grün. Frage an Benjamin unter
  „Offene Fragen“.
- [x] **V3.4 Dunkelmodus (Benjamins Wunsch vom 08.12.2026, 11:29 Uhr).** (Beide Teile fertig seit 09.12.2026.) Die App folgt standardmäßig der Einstellung
  des Geräts (iPhone, Android, Browser über `prefers-color-scheme`) und wechselt mit, wenn sie sich ändert. Dazu unter
  👤 Profil (z. B. bei „Sprache & Region“ oder als eigene Zeile „Darstellung“) die Auswahl **Automatisch (wie das
  Gerät)** · **Hell** · **Dunkel**, gespeichert auf dem Gerät und mit Konto mit abgeglichen; Standard „Automatisch“.
  Heute steht in `app/app.json` `"userInterfaceStyle": "light"` – auf `"automatic"` stellen, sonst meldet iOS dem
  Gerät immer hell. Farben zentral als helles und dunkles Farbschema (Hintergründe, Karten, Text, Ränder, Grün der
  Kalorienkarte, Tab-Leiste, Statusleiste, Eingabefelder, Dialoge, Web-Manifest `theme_color`), keine fest
  eingetragenen Farben mehr in den Bildschirmen; Kontrast in beiden Modi mindestens WCAG AA (wie bei Aufgabe 12).
  Rezeptfotos und Emojis bleiben, wie sie sind. Texte für die Auswahl in allen fünf Sprachen. Prüfen: Tests für die
  Wahl des Schemas, Web-Rauchtest in hell und dunkel, Screenshots beider Modi in den Tagesbericht. Expo-Skills und die
  Doku zur passenden SDK-Version nutzen (`useColorScheme`, `Appearance`); nur Pakete, die Expo Go enthält. In zwei
  Teilen:
- [x] **V3.4 Teil 1: Farbschema hell und dunkel, alle Bildschirme umgestellt, die App folgt dem Gerät.** – erledigt
  09.12.2026: Beide Schemata zentral in `components/colors.ts` (Seite, Karten, Text, Ränder, Hauptkarte, Tab-Leiste,
  Eingabefelder, Dialoge, Sterne, Farben der Kategorien in Einkauf und Vorrat); Bildschirme holen Farben und Stile über
  `useAppTheme()` (`components/theme.tsx`: Stile je Schema einmal angelegt, Farben der Navigation, Statusleiste,
  Hintergrund hinter der App über `expo-system-ui`, im Browser `color-scheme`). Außerhalb von `colors.ts` stehen keine
  Farbwerte mehr (ein Test sucht sie), Eingabefelder sind jetzt `Input` mit Platzhalter in `muted`. `app.json`:
  `userInterfaceStyle: "automatic"` und das Plugin `expo-system-ui` (laut Expo-Doku nötig, damit Android in eigenen
  Builds dem Gerät folgt; Expo Go bringt es mit, expo-doctor 20/20). Kontrast nach WCAG AA in beiden Schemata, ein Test
  rechnet jede Kombination von Schrift und Hintergrund nach: hell dafür ein dunkleres Grün (#167A4A statt #1E9E5A, das
  auf Weiß und mit weißer Schrift auf Knöpfen nur 3,4 : 1 hatte), `muted` #5F6862, vier Kategorie-Farben, Sterne
  #C98500, die Kacheln der Hauptkarte dunkel statt hell überlagert; dunkel: helles Grün mit dunkler Schrift auf
  Knöpfen, Hauptkarte dunkelgrün. Web: `<meta name="color-scheme">`, die Browserleiste im Dunkeln dunkel, Manifest und
  `web.themeColor` im neuen Grün. Der Web-Rauchtest öffnet jetzt alle 18 Seiten mit Plan in hell und dunkel (wie der
  Browser eingestellt ist) und misst den Kontrast jedes sichtbaren Texts – beim alten Stand fand dieselbe Messung
  109 Texte unter 4,5 : 1, jetzt keinen. 11 App-Tests (361), Web-Rauchtest (auch für GitHub Pages), Bundles für iOS und
  Android grün. Bis Teil 2 folgt die App immer dem Gerät.
- [x] **V3.4 Teil 2: Auswahl im Profil.** Unter 👤 Profil die Zeile „Darstellung“ mit **Automatisch (wie das Gerät)** ·
  **Hell** · **Dunkel** (fünf Sprachen), gespeichert in den Einstellungen und damit mit Konto abgeglichen
  (`lib/theme.ts` hat `resolveScheme` schon mit Tests). Auf dem Handy dazu `Appearance.setColorScheme` (Doku zu
  React Native 0.88 prüfen), damit Tastatur und Systemdialoge mitwechseln; im Browser die Farbe der Browserleiste, wenn
  die Wahl vom Gerät abweicht. Web-Rauchtest: umschalten, Neuladen behält die Wahl. Screenshots beider Modi in den
  Tagesbericht (ohne die Seite „Impressum“). – erledigt 09.12.2026: Karte „🌓 Darstellung“ im Profil vor „Sprache &
  Region“ mit den drei Chips, bei „Automatisch“ der Satz „Dein Gerät ist gerade hell (dunkel) eingestellt.“ (fünf
  Sprachen). Die Wahl steht in den Einstellungen (`settings.theme`, Standard „auto“) und geht wie alle Einstellungen nach
  dem Fragebogen mit dem Konto auf die anderen Geräte; `readSettings` nimmt nur die drei Werte an, eine unbekannte
  Einstellung gilt überall als „Automatisch“. Handy: `Appearance.setColorScheme` mit „auto“, „light“ oder „dark“ (Doku
  zu React Native 0.88: „auto“ hebt die Wahl wieder auf, „unspecified“ ist veraltet; im Quelltext von 0.88.1 setzt iOS
  `overrideUserInterfaceStyle` aller Fenster, Android `AppCompatDelegate.setDefaultNightMode`, beide kennen „auto“).
  Browser: `react-native-web` kennt `setColorScheme` nicht; die App setzt die beiden `<meta name="theme-color">` aus
  `index.html` auf die Farbe der Wahl und mit „Automatisch“ zurück. Web-Rauchtest: „Dunkel“ bei hellem Gerät, Neuladen
  und eine andere Seite behalten die Wahl, „Hell“ bei dunklem Gerät, „Automatisch“ folgt dem Gerät und wechselt mit, wenn
  es umstellt; jeweils Browserleiste und Kontrast des Profils (ohne die neue Leistenfarbe schlägt er fehl, geprüft).
  Screenshots von Heute, Plan und Profil in hell und dunkel in `reports/screens/2026-12-09/` (219 KB), `make-report.cjs`
  nimmt sie in den Tagesbericht auf (`WEB_SMOKE_SCREENS=… npm run web:smoke`). 4 App-Tests (365), 2 Tests für den
  Tagesbericht (10); Web-Rauchtest, `web:pages` mit Rauchtest, Bundles für iOS und Android und expo-doctor (20/20) grün.
  Am Gerät ungeprüft (kein iPhone in der Nachtschicht) – Rückmeldung im PR.

Nebenbei beim Test aufgefallen: drei Punkte, seit 08.12.2026 unter „Ideen und Erkenntnisse“ (Originallink importierter
Videos, Plan unter dem Kalorienziel, integrierter Browser der Claude-App).

## Vorrang 4: Benjamins Wünsche vom 09.12.2026, 12:59 Uhr (im Chat)

Kommt direkt nach Vorrang 3 und geht den Daueraufgaben (Videos je Sprache) vor. Pro Lauf ein abgeschlossener, grüner
Teilschritt, in dieser Reihenfolge. Fünf Sprachen, Abgleich mit Konto, Tests, Web-Rauchtest; Screenshots in den Tagesbericht.

- [x] **V4.1 Historie standardmäßig für immer.** Benjamins Wunsch: Die Standard-Einstellung, wie lange die Historie der
  Speisen gespeichert wird, soll „für immer“ sein. Erst prüfen, wo die App oder der Server heute etwas begrenzt oder
  wegwirft: Tagebuch (`lib/diary.ts`, Sicherung auf dem Server), vergangene Tage und Monate im Plan (gehen sie beim
  Neuplanen oder bei einem neuen Monat verloren? `lib/replan.ts`, Store), Abgleich, Löschmarken. Gibt es eine
  Aufbewahrungsdauer oder Bereinigung, wird der Standard „Für immer“; gibt es keine Einstellung, im Profil bei der
  Ernährungshistorie den Satz „Wird für immer gespeichert“ ergänzen. Die Ansicht der Ernährungshistorie öffnet standardmäßig
  mit „Alles“ statt „7 Tage“ (`app/profile.tsx`, `useState<HistoryRange>(7)`), die Wahl merkt sich das Gerät. Vergangene
  Plan-Tage bleiben als Verlauf sichtbar (was geplant und gegessen war). Im PR knapp schreiben, was vorher begrenzt war.
  In drei Teilen (aufgeteilt am 09.12.2026, unten) – erledigt 10.12.2026: Alle drei Teile fertig – Tagebuch und Verlauf
  der Plan-Tage werden für immer gespeichert, die Ansicht öffnet mit „Alles“, mit Konto auf allen Geräten.
- [x] **V4.1 Teil 1: Prüfen, Ansicht „Alles“, Satz „Wird für immer gespeichert“.** – erledigt 09.12.2026: Geprüft, was
  die Historie bisher begrenzte. (1) Die Ansicht öffnete mit „7 Tage“ und vergaß die Wahl: Jetzt öffnet sie mit „Alles“,
  die Wahl merkt sich das Gerät (`historyRange` im gespeicherten Zustand, ohne Abgleich; `readHistoryRange` nimmt
  Unbekanntes als „Alles“). (2) Tagebuch: keine Aufbewahrungsdauer und keine Bereinigung – in der App entfernt nur
  „Löschen“ unter „Heute“ einen Eintrag (Löschmarken bleiben), der Server löscht die Sicherung nur mit dem Konto; dort
  gilt eine Grenze von 200.000 Einträgen samt Löschmarken je Konto bzw. Gerät (bei 10 Einträgen am Tag über 50 Jahre).
  Weil es keine Einstellung gibt, steht im Profil „♾️ Wird für immer gespeichert – die App löscht keinen Eintrag von
  selbst.“ (fünf Sprachen). (3) Plan: Er umfasst 30 Tage; „Neu planen“ und jeder neue Monat ersetzen ihn, die vergangenen
  Tage des alten Plans verschwinden. Gegessenes steht im Tagebuch, was geplant und nicht gegessen war, ist weg, und der
  Server löscht die Häkchen eines abgelösten Plans (`pruneMarks`) – das lösen Teil 2 und 3. (4) Grenzen des Geräts: Im
  Browser teilt sich das Tagebuch den Speicher der Website (meist etwa 5 MB) mit Plan und Fotos, ein Eintrag braucht rund
  110 Zeichen; scheitert das Speichern, erscheint ein Hinweis (Aufgabe 16 nimmt die Fotos heraus). Safari löscht Daten
  einer Website nach sieben Tagen Safari-Nutzung ohne Besuch (neu unter „Ideen und Erkenntnisse“). Die Speicherdauer in
  Teil B6 der Datenschutzerklärung bleibt ein Platzhalter (Aufgabe 18). 3 App-Tests (389); Web-Rauchtest: öffnet mit
  „Alles“ und dem Satz, „7 Tage“ bleibt nach dem Neuladen, nach gelöschten Browserdaten wieder „Alles“ – gegen den alten
  Stand rot, jetzt grün. Bundles für iOS und Android grün.
- [x] **V4.1 Teil 2: Vergangene Plan-Tage als Verlauf (auf dem Gerät).** Ersetzt ein neuer Plan den alten (auf diesem
  Gerät oder über den Abgleich), kommen dessen vergangene Tage in einen Verlauf: je Tag Datum, Mahlzeit, Rezept (ID und
  Name), Portionen, kcal pro Portion und ob es gegessen wurde. Nichts daraus wird automatisch gelöscht, ein Tag kommt nur
  einmal vor. Im Plan neben den Wochen ein Chip „🕘 Verlauf“: alle vergangenen Tage, neueste zuerst, in Seiten zu 30, nur
  zum Ansehen (Rezept öffnen geht). Logik in `app/src/lib/planHistory.ts` mit Tests, eigener Speicherschlüssel wie beim
  Tagebuch, falls der übrige Zustand voll ist; Web-Rauchtest mit Playwrights Uhr (Plan, ein Gericht gegessen, später neu
  planen → Verlauf zeigt beide Tage). – erledigt 09.12.2026: Ändern sich Plan oder Gegessenes (neuer Plan, „Neu planen“,
  Tauschen, Abgleich, ein Haken), kommen die vergangenen Tage des bisherigen Stands in den Verlauf (`keepPastDays` in
  `update` und beim Abgleich im Store) – gerechnet ab dem Tag der Änderung, so sind auch Tage dabei, die seit der letzten
  Änderung vergangen sind. Je Tag und Mahlzeit gilt die neuere Fassung, was sie nicht hat (z. B. ein abgewähltes
  Frühstück), bleibt; gelöscht wird nichts. „🕘 Verlauf“ im Plan zeigt den Verlauf und die vergangenen Tage des aktuellen
  Plans, neueste zuerst, in Seiten zu 30 Tagen: Mahlzeit, Rezept (öffnet sich, solange es das Rezept gibt, sonst der Name
  vom Planen), Portionen, kcal p. P. und „✓ Gegessen“ – ohne Fotos, damit 30 Tage nicht 90 Bilder laden. Gespeichert unter
  `foodtracker/planHistory/v1` (Übersicht) und einem Teil pro Jahr (rund 80 KB je Jahr bei drei Mahlzeiten), nicht im
  übrigen Zustand; ist er unlesbar oder scheitert das Speichern, kommt ein Hinweis unter „Heute“ und im Profil (fünf
  Sprachen). 10 App-Tests (399); Web-Rauchtest: zwei Tage später „Neu planen“ → „🕘 Verlauf“ zeigt beide Tage, neueste
  zuerst, mit 1× „✓ Gegessen“, auch nach dem Neuladen, unter eigenen Schlüsseln, Kontrast hell und dunkel – gegen den alten
  Stand rot, jetzt grün; Screenshots 9 und 10 für den Tagesbericht. Bundles für iOS und Android grün.
- [x] **V4.1 Teil 3: Verlauf mit dem Konto abgleichen.** Neue Art „history“ in `POST /api/sync` (ein Eintrag je Tag,
  ID = Datum) und in `lib/dataSync.ts`, im Export „Meine Daten exportieren“ und bei „Konto löschen“; ältere Server
  übergehen die Art (wie seit 9.3 Teil 6). Server- und App-Tests, `web:account` mit zwei Browsern. Danach ist V4.1 fertig.
  – erledigt 10.12.2026: Je vergangenem Tag ein Eintrag (ID = Datum, `{ meals }` mit Rezept, Portionen, kcal, gegessen),
  im Server bis 40.000 Tage (rund 109 Jahre); der Server prüft nur die Form, Mahlzeiten und Felder einer neueren App
  bleiben. Über den Abgleich verschwindet nichts: Die App schickt keine Löschmarken und übernimmt keine, ein Tag, der auf
  dem Gerät fehlt (z. B. Speicher unlesbar), bleibt im Konto. Kommt eine neuere Fassung eines Tages, behält die App die
  Mahlzeiten, die nur sie an dem Tag kennt, und schickt den Tag zusammen wieder hoch. Ersetzt ein Abgleich den Plan,
  kommen dessen vergangene Tage in den Verlauf und jetzt auch ins Konto (`withPastDaysKept` in `store.tsx`). Export
  `planHistory` nach Datum, „Konto löschen“ löscht ihn. Im Profil sagen die Zeilen zum Abgleich „Plan mit Verlauf …“, ein
  älterer Server nennt „Verlauf der Plan-Tage“ als wartend; „🕘 Verlauf“ im Plan: „Mit Konto hast du sie auf allen deinen
  Geräten.“ (fünf Sprachen); Datenschutzerklärung B7 und README ergänzt. 4 Server-Tests (567), 5 App-Tests (404);
  `web:account`: zwei Tage später „Neu planen“ in einer Kopie des Browsers → beide Tage im Konto, im frischen Browser
  unter „🕘 Verlauf“ und im Export – gegen den alten Stand rot (0 statt 2 Tage), jetzt grün. Web-Rauchtest und Bundles
  für iOS und Android grün.
- [x] **V4.2 Gerichte einzelner Tage ändern.** Benjamin will für einen bestimmten Tag die Speisen ändern können. Heute
  gibt es „Tauschen“ (`plan.swapHint`: fixiert das Gericht und rechnet ab dieser Woche neu). Ziel: Im Plan einen Tag
  antippen und dort jedes Gericht dieses Tages direkt ersetzen (aus allen Rezepten mit Suche, Favoriten, eigenen und
  importierten Rezepten), eine Mahlzeit entfernen oder hinzufügen – ohne dass sich andere Tage ändern, außer man wählt
  ausdrücklich „Rest der Woche neu berechnen“. Einkaufsliste und Kalorien des Tages passen sich an; bereits Gegessenes
  bleibt. Mit Konto abgeglichen. In drei Teilen (aufgeteilt am 19.12.2026, unten) – erledigt 24.12.2026: Alle drei Teile
  fertig – Gerichte einzelner Tage ersetzen, entfernen und hinzufügen, „Neu planen“ und Tauschen behalten die Änderungen,
  „Rest der Woche neu berechnen“ plant nur die Woche des Tages neu; mit Konto abgeglichen.
- [x] **V4.2 Teil 1: Logik in `lib/dayEdit.ts`.** `replaceMeal`, `removeMeal`, `addMeal` für einen Platz (Tag,
  Mahlzeit); andere Tage bleiben, die Einkaufsliste rechnet nur nach, was die Änderung betrifft – auch in den Folgewochen,
  deren Vorrat sich dadurch ändert. Entfernte Mahlzeiten merkt sich der Plan (`skipped`), der Abgleich prüft sie. –
  erledigt 19.12.2026: Vorläufige Entscheidungen (im PR): Das neue Gericht bekommt so viele Portionen, dass es etwa die
  Kalorien des alten liefert (wie im Planer 0,7 bis 1,5 je Person) – so bleibt der Tag beim Ziel, ohne die anderen
  Gerichte des Tages anzufassen; ein hinzugefügtes bekommt die Portion der übrigen Gerichte des Tages. Geänderte Gerichte
  sind fixiert (🔒), damit ein späteres Neuplanen sie behält. Vergangene Tage und Gegessenes lassen sich nicht ändern
  (Gründe `past`, `eaten`, dazu `outside`, `missing`, `occupied`). Die Einkaufsliste: Zeilen, die die Änderung nicht
  betrifft, bleiben genau, wie sie waren (auch abgehakte); betroffene rechnen wie der Planer (Rezeptmengen × Portionen
  plus Resteverwertung der übrigen Gerichte, zuerst aus dem Vorrat, Rest in ganzen Packungen), den Vorrat zu Beginn der
  ersten Woche aus der alten Liste; ändert sich, was nach der Woche übrig bleibt, rechnen die folgenden Wochen dieselben
  Zutaten nach. Gelöschte Rezepte im Plan: deren Anteil bleibt aus der alten Liste. Kalorien des Tages neu, Preis und
  Verschwendung der Woche neu. `MonthPlan.skipped` („Tag:Mahlzeit“) im Server-Typ; `readPlanRecord` nimmt vom Server nur
  Plätze innerhalb des Plans. 15 App-Tests in `test/dayEdit.test.ts` (eine unabhängige Nachrechnung jeder Woche, die auch
  den Plan des Planers prüft; Einkaufen und Kochen nach den Listen; 40 zufällige Änderungen hintereinander; Vorrat zu
  Beginn; gelöschtes Rezept; Ablehnungen), 2 im Abgleich (Prüfen, Weg über den Server-Code zum zweiten Gerät) – zusammen
  549; gegengeprüft mit vier absichtlich eingebauten Fehlern (ohne Folgewochen, ohne Startvorrat, ohne gelöschte Rezepte,
  ohne Resteverwertung), die alle auffallen. Web-Rauchtest und Bundles für iOS und Android grün; in der App noch nicht
  sichtbar (Teil 2).
- [x] **V4.2 Teil 2: Tagesdialog im Plan.** Kopfzeile eines Tages antippen (heute und später; vergangene Tage und
  Gegessenes nur ansehen): Dialog mit den Mahlzeiten des Tages – je Gericht „Ersetzen“ (Auswahl aus allen Rezepten mit
  Suche, Favoriten zuerst, eigene und importierte dabei; Hinweis, wenn ein Rezept nicht zu Ernährungsweise, Allergien oder
  Abneigungen passt) und „Entfernen“ (mit Rückfrage), für leere bzw. entfernte Mahlzeiten „+ Hinzufügen“; Kalorien des
  Tages neben dem Ziel. Im Plan bei entfernten Mahlzeiten „… entfällt“. Store-Aktion über `update` (Abgleich mit Konto,
  Verlauf). Fünf Sprachen, Web-Rauchtest, hell und dunkel, README, Screenshots für den Tagesbericht. – erledigt
  19.12.2026: Kopfzeile mit „✏️ Ändern“ für heute und später; vergangene Tage öffnen nichts (ihre Gerichte stehen im Plan),
  bleibt der Dialog über Mitternacht offen, zeigt er den Tag nur noch zum Ansehen. Der Dialog (`components/DayDialog.tsx`)
  zeigt immer Frühstück, Mittag- und Abendessen – nicht geplante als „… – nicht geplant“ mit „＋ Hinzufügen“, entfernte
  als „… entfällt“ –, Gegessenes mit „✓ Gegessen“ ohne Knöpfe und „🔥 1075 von 2000 kcal p. P.“. Vorläufige
  Entscheidungen (im PR): Die Auswahl umfasst alle Rezepte (Katalog, eigene, gespeicherte und KI-Rezepte des Plans) ohne
  das Gericht, das dort steht: Favoriten zuerst, dann die für diese Mahlzeit, die zu den Angaben passen, dann unpassende,
  zuletzt Rezepte anderer Mahlzeiten; die Suche achtet nicht auf Groß- und Kleinschreibung, Akzente und die Reihenfolge
  der Wörter und findet auch den Originalnamen. Der Hinweis nennt die Begriffe aus dem Fragebogen („⚠️ Passt nicht zu
  deinen Angaben: Vegetarisch · Gluten · Champignons · Halal“) und kommt genau dann, wenn der Planer das Rezept nicht
  nähme (ohne Kochzeit, die steht bei jedem Rezept). Logik in `lib/dayDialog.ts` (`dayOverview`, `preferenceConflicts`,
  `recipeChoices`), Store-Aktion `editPlanDay` über `update` (Abgleich mit Konto, Verlauf). Bis Teil 3 füllen „Neu
  planen“ und Tauschen entfernte Mahlzeiten wieder auf und verwerfen hinzugefügte, die der Fragebogen nicht plant (im
  README). 17 App-Tests (566; gegengeprüft mit vier absichtlich eingebauten Fehlern); Web-Rauchtest einen Tag später:
  vergangener Tag ohne „✏️ Ändern“, Ersetzen mit Suche (22 Hähnchengerichte mit Hinweis „Vegetarisch“), Entfernen mit
  Rückfrage, „Mittagessen entfällt“, Hinzufügen, die übrigen 88 Gerichte unverändert, Kontrast hell und dunkel – gegen
  den alten Stand rot, jetzt grün; Screenshots 11–13 für den Tagesbericht. Bundles für iOS und Android grün.
- [x] **V4.2 Teil 3: Neuplanen behält Tagesänderungen, „Rest der Woche neu berechnen“.** Der Planer kennt entfernte
  Plätze (`PlanRequest.skipped`) und plant zusätzliche Mahlzeiten einzelner Tage mit (Plätze je Tag: Mahlzeiten des
  Fragebogens plus fixierte, minus entfernte – ohne Unterschied für Pläne ohne Änderungen); `prepareReplan` überträgt
  `skipped` und hinzugefügte Gerichte, auch wenn deren Mahlzeit nicht im Fragebogen steht. Im Tagesdialog „Rest der Woche
  neu berechnen“ (plant wie Tauschen ab dieser Woche um den Tag herum neu). Server- und App-Tests, `web:account` mit
  zwei Browsern. Danach ist V4.2 fertig. In zwei Teilen (aufgeteilt am 24.12.2026, unten) – erledigt 24.12.2026: Beide
  Teile fertig.
- [x] **V4.2 Teil 3a: Planer und Neuplanen kennen die Tagesänderungen.** – erledigt 24.12.2026: Der Planer plant je Tag
  die Mahlzeiten des Fragebogens ohne entfernte (`PlanRequest.skipped`, im Monat je Woche umgerechnet, auch in `POST
  /api/plan` mit Prüfung) plus fixierte Gerichte anderer Mahlzeiten; ein fixiertes Gericht auf einem entfernten Platz
  bleibt. Abwechslung (gleiches Gericht am Vortag bzw. am selben Tag) jetzt je Mahlzeit und Tag statt über feste
  Abstände. Vorläufige Entscheidungen (im PR): Fehlt eine Mahlzeit, zielt der Tag auf den Anteil des Kalorienziels (zwei
  von drei Mahlzeiten: zwei Drittel), die übrigen Gerichte bekommen dafür keine größeren Portionen – wie beim Entfernen
  im Tagesdialog; ein hinzugefügtes Gericht kommt mit derselben Portion je Person obendrauf, zählt nicht zum Ziel und
  bekommt keine Reste aus der Resteverwertung; ein Tag nur mit Hinzugefügtem plant normale Portionen. Der Plan merkt sich
  die Mahlzeiten, mit denen er geplant wurde (`MonthPlan.mealTypes`, vom Abgleich nur ganz oder gar nicht übernommen);
  `prepareReplan` behält daran erkannt hinzugefügte Gerichte (fixiert, andere Mahlzeit) und überträgt `skipped` an den
  Kalendertag, auch vergangene, außer die Mahlzeit fällt aus dem Fragebogen; ein hinzugefügtes Gericht ohne 🔒 behandelt
  er wie jedes andere, ältere Pläne ohne `mealTypes` nehmen die des Fragebogens. 7 Server-Tests im Planer und 2 für
  `/api/plan` (725), 6 App-Tests (572); zwei bestehende angepasst: „ohne Plan“ (neues Feld `skipped`) und „Fixierte
  Gerichte von Mahlzeiten, die nicht mehr geplant werden“ (braucht jetzt einen Plan, der weiß, dass er mit Frühstück
  geplant wurde); gegengeprüft: sieben Pläne ohne
  Änderungen (auch fixiert, Vorrat, zwei bzw. eine Mahlzeit, ungewohnte Reihenfolge) sind genau wie vorher, zwei
  absichtlich eingebaute Fehler (volles Tagesziel trotz entfernter Mahlzeit, Hinzugefügtes zählt zum Ziel) fallen auf.
  Web-Rauchtest: einen Tag später entfernen, „Neu planen“ – „… entfällt“ und das ersetzte Gericht 🔒 bleiben am
  Kalendertag.
- [x] **V4.2 Teil 3b: „Rest der Woche neu berechnen“ im Tagesdialog.** Knopf im Dialog (heute und später): plant wie
  Tauschen ab der Woche des Tages um die Änderungen herum neu, das Startdatum bleibt (`prepareReplan` braucht dafür eine
  Angabe wie beim Tauschen); Fortschritt im Plan, fünf Sprachen, README, Web-Rauchtest, `web:account` mit zwei Browsern
  (die Änderungen eines Tages kommen nach dem Neuberechnen auf dem zweiten Gerät an). Danach ist V4.2 fertig. – erledigt
  24.12.2026: „🔄 Rest der Woche neu berechnen“ unten im Tagesdialog: `replanWeek` in `lib/dayEdit.ts` lässt den Planer
  die Woche des Tages neu planen, mit den Vorgaben wie beim Tauschen (`prepareReplan` mit `keepStart`: das Startdatum
  bleibt auch in der ersten Woche; Ersetztes und Hinzugefügtes fixiert, entfernte Plätze frei, Vergangenes und Gegessenes
  bleibt ohne 🔒). Vorläufige Entscheidungen (im PR): (1) Nur diese Woche, nicht wie Tauschen bis zum Monatsende – die
  Wochen danach behalten Gerichte und Portionen und rechnen wie nach einer Tagesänderung nur die Zutaten nach, deren
  Vorrat zu Wochenbeginn sich ändert (`keepLaterWeeks`; den Teil dafür teilt es sich jetzt mit dem Tagesdialog,
  `carryForward`); die Wochen davor bleiben ganz. (2) Die erste Woche beginnt mit dem Vorrat, mit dem sie geplant wurde
  (`weekStartPantry`, aus ihrer Liste), nicht mit dem von heute – sonst stünde, was an den vergangenen Tagen gekocht
  wurde, ein zweites Mal auf der Liste (beim Tauschen ist das so, neue Idee). (3) Ohne KI-Wünsche, die gelten nur für den
  ganzen Monat. (4) Gegessenes von heute bekommt wie beim Tauschen die Portion, die der Planer dem Tag gibt (neue Idee).
  Während des Rechnens zeigt der Dialog „Woche 1 wird neu berechnet …“ und sperrt Ersetzen, Entfernen und Hinzufügen,
  danach „✓ Woche 1 ist neu berechnet.“, einen Fehler des Planers im Dialog; im Plan der Fortschritt (fünf Sprachen).
  8 App-Tests (580): `keepStart`, Startvorrat aus der Liste (mit Resteverwertung, auch nach zehn Tagesänderungen), die
  Woche neu geplant – Änderungen bleiben, der geänderte Tag bekommt wieder die Portion des Planers, Vergangenes und
  Gegessenes ohne 🔒, die Wochen danach mit denselben Gerichten und unberührten Zeilen, jede Woche nachgerechnet und
  kochbar –, eine spätere Woche, der heutige Vorrat zählt nicht, der Plan bleibt unverändert; gegengeprüft mit fünf
  absichtlich eingebauten Fehlern (heutiger Vorrat, Wochen danach ohne Nachrechnen, alle Wochen neu, ohne `keepStart`,
  Startvorrat ohne Resteverwertung), die alle auffallen. Web-Rauchtest einen Tag später: beide geänderten Gerichte 🔒,
  der vergangene Tag, die 69 Gerichte der anderen Wochen und das Startdatum bleiben, Kontrast hell und dunkel – gegen den
  alten Stand rot, jetzt grün; `web:account`: einen Tag später ein Gericht entfernt und die Woche neu berechnet, im Konto
  und im frischen Browser derselbe Plan mit „Frühstück entfällt“; Screenshots 14 und 15 für den Tagesbericht. Bundles für
  iOS und Android grün.
- [x] **V4.3 Einzelne Tage für mehr Personen planen (Gäste einladen).** Lädt Benjamin Leute ein, soll er für einen Tag
  (oder eine einzelne Mahlzeit) eine andere Personenzahl angeben können als in den Einstellungen (`settings.people`),
  z. B. „Samstag Abend: 6 Personen“. Daraus folgen Portionen bzw. Mengen im Rezept dieses Tages und die Einkaufsliste;
  die Kalorien im Tagebuch zählen weiter nur Benjamins Portion. Im Plan sichtbar markieren (z. B. „👥 6“), leicht
  zurückzusetzen. Optional beim Ändern fragen, ob für Gäste ein anderes Gericht passt (Allergien der Gäste sind nicht
  bekannt – nur ein Hinweis, keine Abfrage). Mit Konto abgeglichen; mit V4.2 zusammen im selben Tagesdialog.
  In drei Teilen (aufgeteilt am 25.12.2026, unten): erst die ganze Logik (Teile 1 und 2), dann der Tagesdialog (Teil 3)
  – so zeigt die App Gäste erst, wenn auch „Neu planen“, Tauschen und „Rest der Woche neu berechnen“ sie behalten. Teil 3
  am 25.12.2026 geteilt: 3a Tagesdialog und Plan, 3b das Rezept mit den Mengen für alle und der Abgleich mit zwei Browsern
  – erledigt 25.12.2026: Alle Teile fertig – Gäste je Mahlzeit oder Tag im Tagesdialog und im Plan, Planer und Neuplanen
  behalten sie, jede Woche kennt ihre Personenzahl, das Rezept aus dem Plan zeigt die Mengen für alle; mit Konto auf
  allen Geräten.
- [x] **V4.3 Teil 1: Logik in `lib/dayEdit.ts`.** Personen je Mahlzeit bzw. Tag setzen und zurücksetzen; Portionen und
  Einkaufsliste rechnen nach, die Kalorien je Person bleiben; Ersetzen und Hinzufügen kennen die Personen des Platzes; der
  Abgleich prüft sie. – erledigt 25.12.2026: `setMealPeople` und `setDayPeople` (auch als `kind: "people"` bzw.
  `"dayPeople"` über `applyDayEdit`, die Store-Aktion `editPlanDay` kann sie damit schon). Vorläufige Entscheidungen (im
  PR): (1) Der Plan merkt sich die Zahl je Platz (`MonthPlan.slotPeople`, „Tag:Mahlzeit“ → Personen, nur wo sie vom
  Fragebogen abweicht), nicht am Gericht – so bleibt sie beim Ersetzen, Entfernen und Hinzufügen, und ein ganzer Tag gilt
  auch für Mahlzeiten, die erst dazukommen (z. B. ein Frühstück für Gäste). (2) Jede Person bekommt dieselbe Portion:
  Portionen × neue durch alte Personenzahl; die Kalorien je Person (`nutrientsPerPortion` – das bucht „Gegessen“ ins
  Tagebuch) bleiben. (3) Die Resteverwertung des Gerichts entfällt beim Ändern: Sie war für die alte Menge gerechnet;
  behalten oder mitwachsen lassen hätte in Beispielen eine Packung nur für die Reste kaufen lassen. Die Kalorien je
  Person sind dann die des Rezepts ohne Reste. (4) Höchstens 20 Personen (`MAX_MEAL_PEOPLE`; der Fragebogen erlaubt 10).
  (5) Gegessenes, vergangene Tage und Gerichte, deren Rezept gelöscht ist, behalten ihre Zahl (neue Gründe `invalid` und
  `unknown`); `setDayPeople` übergeht sie. Ersetzen und Hinzufügen rechnen jetzt mit den Personen des Platzes (vorher immer
  mit denen des Fragebogens); der Abgleich nimmt nur ganze Zahlen von 1 bis 20 an Plätzen innerhalb des Plans. 14
  App-Tests in `test/dayEdit.test.ts` (eine Mahlzeit für 6 bzw. 1 Person, zurück auf 2 wie vorher, mit Resteverwertung,
  ganzer Tag mit Gegessenem, Frühstück für Gäste hinzufügen, Ersetzen, Entfernen und Hinzufügen an Plätzen mit Gästen,
  40 zufällige Änderungen samt Nachrechnung jeder Woche und Kochen nach den Listen, Ablehnungen, Plan unverändert,
  `applyDayEdit`) und 2 im Abgleich (Prüfen, Weg zum zweiten Gerät) – zusammen 596; gegengeprüft mit sechs absichtlich
  eingebauten Fehlern (Hinzufügen bzw. Ersetzen mit den Personen des Fragebogens, Reste bleiben, Tageskalorien nicht neu,
  Zurücksetzen merkt sich die Zahl, Gegessenes änderbar), die alle auffallen. Server-Tests (725), Web-Rauchtest und
  Bundles für iOS und Android grün; in der App noch nicht sichtbar (Teil 3).
- [x] **V4.3 Teil 2: Planer und Neuplanen kennen die Gäste.** `PlanRequest.slotPeople` im Planer (Portionen je Platz mit
  dessen Personen, Resteverwertung mit `extra / Personen des Platzes`), `POST /api/plan` prüft sie (1 bis 20, Plätze im
  Monat), `planMonth` rechnet sie je Woche um und gibt sie im Plan zurück; `prepareReplan` überträgt sie wie `skipped` an
  den Kalendertag („Neu planen“, Tauschen), `replanWeek` bzw. `keepLaterWeeks` behalten sie für die übrigen Wochen.
  Ohne Gäste genau wie bisher. Server- und App-Tests. – erledigt 25.12.2026: Jeder Platz des Planers kennt seine
  Personen (`slotPeople`, sonst `people`): Portionen und Einkaufsliste für alle, dieselbe Portion je Person wie bei den
  übrigen Gerichten des Tages, das Kalorienziel je Person wie bisher; Reste, die ein Gericht dort verwertet, teilen sich
  alle am Tisch (Kalorien und Grenze mit `extra / Personen des Platzes`). `planMonth` rechnet die Plätze je Woche um und
  gibt sie mit dem Plan zurück (nach Tag und Mahlzeit, auch für entfernte und noch leere Plätze). `POST /api/plan` nimmt
  `slotPeople` nur mit ganzen Zahlen von 1 bis 20 an Plätzen im Monat an, sonst 400 (`MAX_MEAL_PEOPLE` jetzt auch im
  Server, ein App-Test prüft, dass beide gleich sind). `prepareReplan` überträgt Gäste an den Kalendertag wie entfernte
  Mahlzeiten, auch an vergangenen Tagen (deren Gerichte plant der Planer mit – sonst wäre das Mittagessen für sechs danach
  eines für zwei); `replanWeek` gibt sie dem Planer, die Wochen danach behalten sie mit dem Plan; der Plan-Tab schickt
  sie bei „Neu planen“ und Tauschen mit, auch an den Server (KI-Wünsche). Vorläufige Entscheidungen (im PR): (1) Gäste
  sind eine feste Zahl je Platz – ändert sich die Personenzahl im Fragebogen, bleibt sie; ist sie danach dieselbe wie im
  Fragebogen, fällt der Eintrag weg. (2) Gäste an Mahlzeiten, die der Fragebogen nicht (mehr) plant, bleiben – anders als
  entfernte Plätze: Kommt dort ein Gericht dazu, ist es für die Gäste (wie `setDayPeople` in Teil 1). 5 Server-Tests im
  Planer und 2 für `/api/plan` (732), 5 App-Tests (601; einer angepasst: „ohne Plan“ mit dem neuen Feld `slotPeople`);
  gegengeprüft mit sieben absichtlich eingebauten Fehlern (Einkaufsliste ohne Gäste, Reste je Person durch die Zahl des
  Fragebogens, Zahl des Fragebogens als Gast, nicht je Woche umgerechnet, nicht an den Kalendertag verschoben, vergangene
  Gäste verworfen, Zahlen ungeprüft), die alle auffallen. Web-Rauchtest und Bundles für iOS und Android grün; in der App
  noch nicht sichtbar (Teil 3).
- [x] **V4.3 Teil 3a: Gäste im Tagesdialog und im Plan.** Je Gericht und für den ganzen Tag „👥 2“ mit Auswahl (1 bis 20),
  im Plan „👥 6“ an Gerichten mit anderer Zahl, leicht zurückzusetzen; Hinweis, dass die App Allergien der Gäste nicht
  kennt (keine Abfrage); bei gelöschtem Rezept keine Auswahl (`unknown`). Dazu die Idee „Plan merkt sich nicht, für wie
  viele Personen er geplant wurde“, die mit der Auswahl sichtbar würde. Fünf Sprachen, README, Web-Rauchtest, hell und
  dunkel, Screenshots. – erledigt 25.12.2026: Im Tagesdialog hat jedes Gericht (heute und später, nicht gegessen, Rezept
  vorhanden) „👥 2“, oben steht „👥 Personen am Tag: 2“ (bei verschiedenen Zahlen „1–6“); beides öffnet die Auswahl 1 bis
  20 mit „↺ Zurück auf …“, einem Satz zu Portion, Einkaufsliste und Tagebuch und „⚠️ Allergien und Vorlieben deiner Gäste
  kennt die App nicht – frag am besten vorher nach.“ Im Plan „Abendessen · 👥 6“ und der Chip „👥 Zurück auf 2“; Gegessenes,
  Vergangenes und Gerichte mit gelöschtem Rezept zeigen die Zahl nur (`DaySlot.people`, `peopleEditable`, `peopleRange`
  in `lib/dayDialog.ts`). Vorläufige Entscheidungen (im PR): (1) Die Personenzahl merkt sich **jede Woche**
  (`WeekPlan.people`, vom Planer gesetzt), nicht der ganze Plan wie in der Idee vorgeschlagen – Tauschen und „Rest der
  Woche neu berechnen“ planen nur einen Teil des Monats neu, und zwar mit der Zahl im Fragebogen; so stimmt jede Woche
  für sich. Gäste zählen gegen die Zahl ihrer Woche (Planer und `setMealPeople`), „Rest der Woche“ nimmt die Gäste der
  Wochen danach aus dem bisherigen Plan (`keepLaterWeeks`), der Abgleich nimmt nur ganze Zahlen von 1 bis 20, ältere
  Pläne ohne die Angabe die Zahl des Fragebogens. Steht im Fragebogen eine andere Zahl, sagt der Tagesdialog „Diese Woche
  ist für 2 Person(en) geplant, im Fragebogen steht 3. „Neu planen“ übernimmt die neue Zahl.“ (2) Zurücksetzen im Plan
  mit einem Tipp, ohne Rückfrage – im Tagesdialog leicht wieder zu setzen. (3) Kein Vorschlag „anderes Gericht für
  Gäste“ (im Backlog optional), nur der Hinweis. (4) Die Auswahl als Zahlen 1 bis 20 statt Plus und Minus: ein Tipp auch
  für zwölf Personen, mit den Bausteinen der App, ohne neues Paket. 2 Server-Tests (734), 11 App-Tests (612): Personen
  je Woche im Planer und mit behaltenen Wochen, Gäste, Ersetzen und Zurücksetzen mit der Zahl der Woche bei geänderter
  Zahl im Fragebogen, ältere Pläne, „Rest der Woche“ mit neuer Zahl, Abgleich, Tagesdialog (Zahlen je Mahlzeit, Spanne,
  wann sich nichts ändern lässt). Web-Rauchtest einen Tag später: ein Frühstück für 6 statt 1 (6,3 Portionen, gleiche
  Kalorien je Person, nur die Einkaufsliste wächst, andere Gerichte unverändert), „· 👥 6“ und „👥 Zurück auf 1“ im Plan,
  der ganze Tag für 4 und zurück, „Neu planen“ behält die Gäste am Kalendertag, Kontrast hell und dunkel; Screenshots
  16–18 für den Tagesbericht. Bundles für iOS und Android grün.
- [x] **V4.3 Teil 3b: Das Rezept aus dem Plan zeigt die Mengen für alle.** Ein Tipp aufs Gericht im Plan (und im
  Tagesdialog) öffnet das Rezept mit dem Platz (z. B. `/recipe/<id>?slot=4:dinner`): Zutaten für die Portionen des Plans
  samt Resteverwertung („für 6 Personen, 6,6 Portionen“), umschaltbar auf eine Portion; steht dort inzwischen ein anderes
  Gericht, wie bisher je Portion. `web:account` mit zwei Browsern (Gäste auf einem Gerät kommen samt Zahl der Woche auf
  dem anderen an), hell und dunkel, Screenshots für den Tagesbericht. Danach ist V4.3 fertig. – erledigt 25.12.2026: Ein
  Tipp aufs Gericht im Plan, unter „Heute“ oder im Tagesdialog öffnet das Rezept mit seinem Platz
  (`/recipe/<id>?slot=2026-12-29:breakfast`, `plannedRecipeHref` in `lib/recipeAmounts.ts`). Die Karte heißt dann
  „Zutaten für 6 Person(en)“, darunter „📅 Di., 29.12., Frühstück · 6,3 Portion(en) laut Plan“ und der Umschalter
  „👥 6 Person(en)“ / „1 Portion“; jede Zeile ist Rezeptmenge × Portionen plus die Resteverwertung des Gerichts
  („♻️ davon 50 g Reste“) – genau das, was „Gegessen“ aus dem Vorrat bucht (`plannedAmounts`). Ein anderes Gericht am
  Platz, ein leerer Platz oder ein Tag außerhalb des Plans: wie bisher je Portion. Vorläufige Entscheidungen (im PR):
  (1) Der Link nennt den Kalendertag statt des Tags ab Planbeginn – „Neu planen“ lässt den Plan an einem anderen Tag
  beginnen, im Browser bleibt der Link aber in der Adresse und im Verlauf. (2) Auch „Heute“ öffnet das Rezept mit dem
  Platz (dieselben Gerichte). (3) Der Tagesdialog schließt vor dem Öffnen des Rezepts, sonst läge er darüber; „Zurück“
  führt in den Plan (Idee unten). (4) Die Nährwerte oben im Rezept bleiben je Portion; was „Gegessen“ ins Tagebuch
  bucht, steht wie bisher am Gericht im Plan („kcal p. P.“). (5) Der Verlauf vergangener Plan-Tage öffnet das Rezept
  weiter je Portion (die Tage gehören oft zu einem älteren Plan). 10 App-Tests in `test/recipeAmounts.test.ts` (Link
  schreiben und lesen, ungültige Angaben, Sonderzeichen in der Rezept-ID, Mengen mit Gästen und Resten, Personen der
  Woche bzw. aus den Einstellungen, Reste einer Zutat, die das Rezept nicht mehr hat, anderes Gericht, leerer Platz und
  Tage außerhalb, Kalendertag nach „Neu planen“, eine Portion, ein echter Plan mit Gästen: jede Zeile ist das, was
  `consumeMeal` bucht) – zusammen 622; gegengeprüft mit zehn absichtlich eingebauten Fehlern (ohne Reste, Personen aus
  den Einstellungen, anderes Gericht nicht erkannt, Tag ab festem Start, ungerundet, Reste fremder Zutaten fehlen,
  30. Februar, Liste statt erstem Wert, Rezept-ID nicht kodiert, Wochenende), die alle auffallen. Web-Rauchtest: das
  Frühstück mit Gästen aus dem Plan und aus dem Tagesdialog (4 Zutaten, je Zeile × 6,3 gegenüber „1 Portion“), ein
  Gericht mit Resteverwertung („♻️ davon … Reste“, bei „1 Portion“ nicht), ein anderes Gericht am Platz je Portion,
  Kontrast hell und dunkel; Screenshots 19 und 20 für den Tagesbericht. `web:account`: ein Gericht für sechs auf einem
  Gerät – im Konto und im frischen Browser derselbe Plan samt Gästen und der Zahl jeder Woche, „· 👥 6“ im Plan, das
  Rezept dort mit den Mengen für alle. Server-Tests (734) und Bundles für iOS und Android grün.

## Vorrang 5: Benjamins Auswahl vom 09.12.2026, 13:58 Uhr (im Chat per Auswahlmenü)

Kommt nach Vorrang 4 und geht den Daueraufgaben vor. Pro Lauf ein abgeschlossener, grüner Teilschritt, in dieser
Reihenfolge (kleine, rein lokale Funktionen zuerst, das Teilen mit dem Server zuletzt). Wie immer: fünf Sprachen, Abgleich
mit Konto, Logik in `app/src/lib` mit Tests, Web-Rauchtest, dunkler Modus und Kontrast, Screenshots in den Tagesbericht,
nur Pakete, die Expo Go enthält (Expo-Doku zu SDK 58 prüfen). Große Punkte selbst in Teile aufteilen.

- [x] **V5.1 Kochmodus.** Im Rezept „👩‍🍳 Kochen“: ein Schritt pro Bildschirm in großer Schrift, Wischen bzw. Knöpfe vor
  und zurück, Zutaten des Schritts mit Mengen für die geplante Personenzahl (V4.3), Timer bei Zeitangaben im Text
  („10 Minuten köcheln“ → Knopf „⏱ 10:00“, mehrere Timer gleichzeitig, Ton bzw. Vibration am Ende), der Bildschirm
  bleibt an (`expo-keep-awake`). Am Ende „Als gegessen abhaken“.
  In vier Teilen (aufgeteilt am 25.12.2026, unten): erst die Logik, dann der Bildschirm, dann die Timer, zuletzt „Als
  gegessen abhaken“ – erledigt 25.12.2026: Alle vier Teile fertig – ein Schritt je Seite in großer Schrift mit seinen
  Zutaten in den Mengen des Rezepts (aus dem Plan für alle am Platz), Timer mit Ton und Vibration, der Bildschirm bleibt
  an, am Ende „✓ Als gegessen abhaken“.
- [x] **V5.1 Teil 1: Logik in `lib/cooking.ts`.** Zeitangaben im Text werden Timer, mehrere Timer laufen gleichzeitig,
  jeder Schritt kennt seine Zutaten und sonstigen Zutaten mit den Mengen, die das Rezept zeigt. – erledigt 25.12.2026:
  `timeMentions` findet Minuten, Stunden und Sekunden in allen fünf Sprachen (auch „10–12 Minuten“, „1 Std. 30 Min.“,
  „1 h 30“, „eine halbe Stunde“, „mezz'ora“, „media hora“, Zahlwörter und Brüche) und übersieht Temperaturen, Mengen,
  Tage und „über Nacht“; alle Zeitangaben der Katalogrezepte auf Deutsch und Englisch werden erkannt. `startTimer`,
  `pauseTimer`, `resumeTimer`, `addTime`, `stopTimer`, `dueTimers` und `formatTimer` („9:59“, „1:30:00“) für mehrere
  Timer; `cookSteps` ordnet jedem Schritt die Zutaten zu, die er nennt (Einzahl und Mehrzahl, zusammengesetzte Wörter wie
  „Vollkornbrot“ – „Brot“, Sammelwörter wie „Gemüse“), dazu Gewürze aus den sonstigen Zutaten; `stepsLanguage` (in
  `lib/recipeText.ts`) nennt die Sprache der gezeigten Schritte. Im Katalog stehen 99,0 % der Zutaten in mindestens einem
  Schritt (1544 von 1560, Deutsch wie Englisch). Vorläufige Entscheidungen (im PR): (1) Bei einer Spanne gilt die kürzere
  Zeit – nachsehen geht immer, verkocht ist verkocht. (2) Mehr als 12 Stunden, Tage und „über Nacht“ werden kein Timer.
  (3) Timer laufen über ihre Endzeit, nicht über ein Herunterzählen – so stimmen sie auch, wenn das Handy kurz gesperrt
  war. (4) Zutaten, die kein Schritt nennt, zeigt der Kochmodus vorab in einer Übersicht (Teil 2). (5) Im Englischen ist
  „pepper“ die Paprika, außer in Wendungen wie „salt and pepper“ oder „black pepper“; „Paprika“ neben Salz und Pfeffer
  ist im Deutschen das Gewürz. In der App noch nicht sichtbar.
- [x] **V5.1 Teil 2: Bildschirm „👩‍🍳 Kochen“.** Knopf im Rezept, Route `/recipe/cook` mit Rezept und – aus dem Plan –
  Platz (`slot` wie V4.3 Teil 3b): vorab eine Übersicht aller Zutaten mit den Mengen des Rezepts (für alle am Platz bzw.
  eine Portion), dann ein Schritt je Bildschirm in großer Schrift, Wischen und Knöpfe vor und zurück, Zutaten des Schritts
  mit Mengen, Bildschirm bleibt an (`expo-keep-awake`; vorher Expo-Doku zu SDK 58 und zum Browser prüfen). Fünf Sprachen,
  hell und dunkel, Web-Rauchtest, Screenshots. – erledigt 25.12.2026: „👩‍🍳 Kochen“ oben im Rezept (bei Rezepten mit
  Schritten) öffnet `/recipe/cook?id=…`, aus dem Plan mit `&slot=…` und – steht das Rezept auf „1 Portion“ – mit
  `&portion=1` (`cookHref`, `parseCookParams`). Übersicht mit allen Zutaten wie im Rezept (für alle am Platz samt
  Resteverwertung, umschaltbar auf eine Portion) und „Außerdem“, dann je Seite ein Schritt in großer Schrift (24 statt 15) mit
  „Für diesen Schritt“ (Zutaten und Gewürze aus `cookSteps` in denselben Mengen); Blättern per Wischen (waagrechte Bildlaufleiste mit
  `pagingEnabled`, im Browser Scroll-Snap), „Weiter“/„Zurück“, „Los geht's“, „✓ Fertig“ zurück ins Rezept und im Browser
  die Pfeiltasten; Kopfzeile „Schritt 2 von 5“ mit Fortschrittsbalken folgt immer der Bildlaufposition (`pageAt`, 7 neue
  Tests). Bildschirm bleibt an: `expo-keep-awake` ~58.0.4 (laut Doku zu SDK 58 in Expo Go enthalten, mit `npx expo install`
  eingetragen), Hook `useKeepScreenOn` – im Browser über Wake Lock, nach dem Verdecken des Tabs neu angefordert, Fehler
  still; „🔆 Bildschirm bleibt an“ nur, wenn es klappt. Fünf Sprachen, hell und dunkel ohne Schrift unter 4,5 : 1;
  Web-Rauchtest spielt es aus dem Plan mit sechs Personen durch (Mengen wie im Rezept, „1 Portion“, Knöpfe, Pfeiltasten,
  Wischen, Wake Lock angefordert, neu nach dem Verdecken, beim Verlassen frei); iOS-Bundle gebaut. Vorläufige
  Entscheidungen (im PR): (1) Der Knopf steht oben im Rezept statt bei der Zubereitung – Kochen ist dort die
  Hauptsache. (2) Die Übersicht zeigt alle Zutaten statt nur der, die kein Schritt nennt – so prüft man vorab, ob alles
  da ist. (3) Wischen mit der Maus gibt es im Browser nicht, dafür Pfeiltasten. Timer kommen mit Teil 3.
- [x] **V5.1 Teil 3: Timer.** Taste „⏱ 10:00“ bei jeder Zeitangabe, mehrere Timer gleichzeitig in einer Leiste über allen
  Schritten (Pause, „+1 Min.“, Beenden), Ton und Vibration am Ende (Expo Go: Vibration aus `react-native`, Ton z. B.
  `expo-audio` – vorher prüfen, was Expo Go für SDK 58 enthält; im Browser Web Audio und `navigator.vibrate`), Hinweis,
  dass der Timer nur bei offener App klingelt. – erledigt 25.12.2026: Jede Zeitangabe steht fett im Schritt und hat eine
  Taste „⏱ 5:00“: ein Tipp startet, läuft er („⏳ 4:59“), hält ein Tipp an, angehalten („⏸️“) setzt einer fort, abgelaufen
  („⏰ 0:00“) beendet einer ihn (`tapTimer` in `lib/cooking.ts`). Leiste über allen Schritten: Restzeit, „Schritt 1 ·
  5:00“ (ein Tipp blättert dorthin), Anhalten bzw. Fortsetzen, „+1 Min.“, „✕“ und der Hinweis „Timer klingeln nur, solange
  die App offen ist – nicht bei gesperrtem Handy oder in einer anderen App.“ Die Timer gehören der App
  (`lib/cookTimers.ts`, je Rezept, Uhr alle 0,5 s in `lib/useCookTimers.ts`): Sie laufen weiter, wenn man den Kochmodus
  verlässt, klingeln auch im Rezept und stehen beim Zurückkommen wieder in der Leiste. Ton und Vibration
  (`lib/timerAlarm.ts`): am Handy ein selbst erzeugter Signalton (`assets/sounds/timer.wav`, `scripts/timer-sound.cjs`)
  über `expo-audio` ~58.0.12 (laut Doku zu SDK 58 in Expo Go enthalten; dazu `expo-asset` ~58.0.21, die Peer-Abhängigkeit,
  die expo-doctor verlangt) und `Vibration` aus React Native; im Browser dieselbe Tonfolge über Web Audio und
  `navigator.vibrate` (`lib/timerAlarm.web.ts`, ohne Datei). Plugin von `expo-audio` in `app.json` ohne Mikrofon, ohne
  `RECORD_AUDIO` und ohne Wiedergabe im Hintergrund. Fünf Sprachen, hell und dunkel ohne Schrift unter 4,5 : 1, 13 neue
  Tests; der Web-Rauchtest spielt die Timer mit Playwrights Uhr durch (Ton und Vibration nachgestellt und gezählt);
  Bundles für iOS und Android mit dem Ton gebaut. Vorläufige Entscheidungen (im PR): (1) Ein abgelaufener Timer klingelt
  sofort, dann alle 10 Sekunden wieder, bis man ihn beendet oder verlängert – höchstens eine Minute lang; war die App im
  Hintergrund, klingelt er beim Zurückkommen einmal. (2) Die Timer gehören der App statt dem Bildschirm: Wer kurz ins
  Rezept zurückgeht, verliert sie nicht; sie bleiben bis zum Beenden der App (nicht über einen Neustart). (3) Ein Tipp
  auf einen klingelnden Timer beendet ihn, statt ihn neu zu starten – wer es klingeln hört, will meist Ruhe. (4) Der Ton
  klingt auch im Lautlos-Modus (wie ein Wecker) und macht Musik nur kurz leiser. (5) Im Browser schaltet der erste Tipp auf
  eine Timer-Taste den Ton frei; ohne diesen Tipp erlauben Browser keinen Ton.
- [x] **V5.1 Teil 4: „Als gegessen abhaken“.** Am Ende des Kochmodus: aus dem Plan geöffnet wie „Gegessen“ im Plan
  (Tagebuch und Vorrat), sonst eine Portion ins Tagebuch; README, Screenshots für den Tagesbericht. Danach ist V5.1
  fertig. – erledigt 25.12.2026: Unter dem letzten Schritt (bei einem Rezept ohne Schritte unter der Übersicht) steht
  „Guten Appetit!“ mit „✓ Als gegessen abhaken“. Aus dem Plan geöffnet – am Platz steht noch dieses Rezept
  (`plannedMealAt` in `lib/recipeAmounts.ts`) – bucht der Knopf wie „Gegessen“ im Plan (`markMealEaten`): eine Portion
  mit den Nährwerten des Plans ins Tagebuch, die Zutaten für alle am Platz aus dem Vorrat, „✓“ im Plan. Sonst kommt eine
  Portion mit den Nährwerten des Rezepts ins Tagebuch, gerundet wie im Plan (`cookEaten` in `lib/cooking.ts`); Vorrat und
  Plan bleiben. Danach steht dort, was gebucht ist („✓ Im Plan abgehakt …“ bzw. „✓ Eine Portion steht im Tagebuch …“),
  und ein zweiter Tipp bucht nichts doppelt. Fünf Sprachen, hell und dunkel ohne Schrift unter 4,5 : 1, 7 neue Tests;
  der Web-Rauchtest hakt dasselbe Gericht in zwei Browsern mit demselben Vorrat ab – einmal im Kochmodus, einmal im Plan
  – und vergleicht Vorrat, „✓“ und Tagebucheintrag, dazu das Neuladen und den Fall ohne Plan; Bundles für iOS und
  Android gebaut. Vorläufige Entscheidungen (im PR): (1) Ohne Plan bekommt der Eintrag die Quelle „manuell“ („✍️
  Manuell“ auf „Heute“) – eine eigene Quelle bräuchte einen neuen Server, und der bisherige (auch bei Render bis zum
  Mergen) lehnt unbekannte Quellen beim Sichern ab. (2) Aus dem Plan bucht der Knopf auch dann wie im Plan, wenn der
  Kochmodus gerade „1 Portion“ zeigt – die Umschaltung ändert nur die Anzeige. (3) Ohne Plan genau eine Portion, ohne
  Auswahl der Menge (Idee „Kochmodus: Portionen beim Abhaken wählen“). (4) Der Knopf steht unter dem letzten Schritt
  statt in der Leiste unten – drei Knöpfe neben „Zurück“ und „✓ Fertig“ passen bei 360 px in fünf Sprachen nicht.
- [x] **V5.2 Reste verwerten.** Unter Vorrat bzw. Rezepte „Was kann ich damit kochen?“: Rezepte nach Anteil der Zutaten,
  die schon im Vorrat sind, bald Ablaufendes zuerst (der Vorrat kennt „hält noch ca. X Tage“); Essgewohnheiten,
  Allergien und Ernährungsweise gelten weiter. Fehlende Zutaten mit einem Tipp auf die Einkaufsliste, Rezept mit einem
  Tipp für einen Tag einplanen (V4.2). Ohne KI, damit es offline und kostenlos geht.
  In vier Teilen (aufgeteilt am 25.12.2026, unten): erst die Logik, dann der Bildschirm, dann „Einplanen“, zuletzt
  „Fehlendes auf die Einkaufsliste“. – erledigt 26.12.2026: Alle vier Teile fertig – „Was kann ich damit kochen?“ mit
  bald Ablaufendem zuerst, „📅 Einplanen“ (auch mit Vorrat, den der Plan nicht kennt) und „🛒 Fehlendes auf die Liste“
  mit Zeilen „Zusätzlich“ in der Einkaufsliste, mit dem Konto abgeglichen.
- [x] **V5.2 Teil 1: Logik in `lib/pantryRecipes.ts`.** Welche Rezepte mit dem Vorrat gehen, wie viel davon da ist, was
  fehlt und was bald abläuft; was der Plan noch braucht, zählt nicht. – erledigt 25.12.2026: `splitStock` teilt den
  Vorrat in Verplantes und Freies: Die Gerichte ab heute, die noch nicht gegessen sind, nehmen der Reihe nach, was
  „Gegessen“ abbuchen würde (Rezeptmengen × Portionen plus Resteverwertung), die ältesten Posten zuerst – ein Posten,
  der bis zum Tag des Gerichts verdorben ist, nicht (dafür kauft der Plan frisch ein), für heute alles. `pantryRecipes`
  nimmt die Rezepte, die zu den Essgewohnheiten passen (`matchesPreferences` wie im Planer: Ernährungsweise, Allergien,
  Abneigungen, halal/koscher, Kochzeit) und von denen etwas im freien Vorrat ist, mit den Mengen für die Personen aus
  dem Fragebogen: je Zutat Bedarf, davon da, verplant und „hält noch“; Anteil im Vorrat, „3 von 5 Zutaten da“, bald
  Ablaufendes (höchstens 2 Tage wie „Bald verbrauchen“, auch Überfälliges) und was fehlt, mit ganzen Packungen und
  Richtpreis. Reihenfolge: zuerst Rezepte mit bald Ablaufendem (nach Anteil, dann wie viel davon sie verbrauchen, dann
  das Dringendste), danach die übrigen nach Anteil. Die Karte „Damit kannst du kochen“ im Vorrat nutzt die Logik schon
  (vorher ohne Mengen, Plan und Essgewohnheiten – eine vegane Person bekam Rezepte mit Lachs und Käse vorgeschlagen);
  19 neue Tests, der Web-Rauchtest prüft die Karte mit allem Nicht-Veganen im Vorrat („alles“: Vorschläge, vegan: keine).
  Vorläufige Entscheidungen (im PR): (1) Verplant ist, was der Plan ab heute noch aus dem Vorrat nimmt – nach dem
  Wocheneinkauf sind die Reste die Rest-Mengen der Packungen, nicht die geplanten Gerichte. (2) Eine Zutat zählt ab 90 %
  der Menge als da; Mengen im Rezept sind Richtwerte. (3) Der Anteil zählt jede Zutat gleich, ob Lachs oder Zwiebel.
  (4) Rezepte mit bald Ablaufendem kommen zuerst; der Bildschirm (Teil 2) zeigt sie getrennt von den übrigen, damit
  ein Rezept, für das alles da ist, nicht hinter vielen mit einer einzigen bald ablaufenden Zwiebel verschwindet.
  (5) Auch die Kochzeit aus dem Fragebogen gilt, wie im Planer. In der Karte bleibt es bei höchstens sechs Rezepten,
  die mindestens zur Hälfte da sind.
- [x] **V5.2 Teil 2: Bildschirm „Was kann ich damit kochen?“.** Knopf im Vorrat (bei der Karte „Damit kannst du kochen“)
  und oben unter Rezepte, eigene Route: oben „⏳ Verbraucht, was bald abläuft“, darunter „🧺 Das meiste ist schon da“; je
  Rezept „3 von 5 Zutaten da“, was bald abläuft („Spinat hält noch 1 Tag“), was fehlt, und ein Hinweis, wenn etwas im
  Vorrat für den Plan verplant ist; „Mehr anzeigen“ wie in „Entdecken“, Tipp öffnet das Rezept. Leerer Vorrat: Hinweis
  mit Weg zu „＋ Lebensmittel hinzufügen“. Fünf Sprachen, hell und dunkel, Web-Rauchtest, Screenshots. – erledigt
  25.12.2026: Eigene Route `/leftovers` („Was kann ich kochen?“ in der Kopfzeile): oben „⏳ Verbraucht, was bald
  abläuft“ – jedes Rezept mit bald Ablaufendem aus dem freien Vorrat –, darunter „🧺 Das meiste ist schon da“ – die
  übrigen ab der Hälfte (`pantrySections`). Je Rezept „4 von 5 Zutaten da“, was bald abläuft („Babyspinat hält noch 1
  Tag“, „Feta heute verbrauchen“, „Paradeiser: Haltbarkeit prüfen“, orange bzw. rot wie im Vorrat), „Fehlt: Feta (100 g),
  …“ und – liegt Fehlendes verplant im Vorrat – „📅 Im Vorrat, aber für den Plan verplant: Haferflocken (140 g)“
  (`reservedMissing`); 30 je Abschnitt und „Mehr anzeigen“, ein Tipp öffnet das Rezept. Wege: „Alle Vorschläge ›“ in der
  Karte „Damit kannst du kochen“, ohne Vorschlag zur Hälfte, aber mit bald Ablaufendem der Knopf „🧺 Mit dem Vorrat
  kochen“ allein; derselbe Knopf oben unter Rezepte. Leerer Vorrat: Hinweis und „＋ Lebensmittel hinzufügen“ zurück in den
  Vorrat mit offener Auswahl (`?add=…`, nach dem Schließen aus der Adresse, ein Satz Tabs). Karte und Bildschirm rechnen
  über denselben Hook (`usePantryRecipes`). Fünf Sprachen, hell und dunkel ohne Schrift unter 4,5 : 1, 6 neue Tests; der
  Web-Rauchtest prüft beide Abschnitte nach ihren Regeln, „Fehlt“ nur bei Fehlendem, „Mehr anzeigen“ (50 Rezepte mit
  bald Ablaufendem), den Tipp, beide Wege, den leeren Vorrat und mit Porridge im Plan die verplanten Haferflocken;
  Bundles für iOS und Android gebaut. Vorläufige Entscheidungen (im PR): (1) Oben steht jedes Rezept mit bald
  Ablaufendem, egal wie viel sonst da ist – wer etwas retten will, kauft lieber zwei Zutaten dazu; die Reihenfolge nach
  Anteil bringt das Kochbare nach oben. (2) Die Kopfzeile heißt kürzer „Was kann ich kochen?“ (mit „←“ lief der längere
  Titel bei 390 px in „Impressum“), der Knopf unter Rezepte „🧺 Mit dem Vorrat kochen“ (dort hätte „damit“ keinen
  Bezug). (3) Den Hinweis auf Verplantes gibt es nur bei Zutaten, die fehlen; wovon frei genug da ist, braucht ihn nicht.
  (4) „Fehlt“ nennt die Menge fürs Rezept – ganze Packungen und Preise kommen mit Teil 4 auf die Einkaufsliste.
  (5) „＋ Lebensmittel hinzufügen“ führt in den Vorrat und öffnet dort die Auswahl, statt sie im Bildschirm nachzubauen.
- [x] **V5.2 Teil 3: „Einplanen“.** Je Vorschlag mit einem Tipp für einen Tag einplanen: Tag und Mahlzeit wählen, das
  Rezept kommt über den Tagesdialog (V4.2: Hinzufügen bzw. Ersetzen) in den Plan, die Einkaufsliste rechnet nach;
  ohne Plan ein Hinweis. Fünf Sprachen, Web-Rauchtest.
  In zwei Teilen (aufgeteilt am 25.12.2026, unten): erst der Dialog mit der Rechnung des Tagesdialogs, dann der Vorrat,
  den der Plan nicht kennt – sonst kauft die Einkaufsliste, was nach dem Planen in den Vorrat kam, noch einmal. –
  erledigt 25.12.2026: Beide Teile fertig – „📅 Einplanen“ unter jedem Vorschlag (Tag und Mahlzeit, Hinzufügen bzw.
  Ersetzen wie im Tagesdialog, was sich auf der Einkaufsliste ändert, „Im Plan ansehen“), und was erst nach dem Planen in
  den Vorrat kam, kauft die Einkaufsliste dabei nicht noch einmal.
- [x] **V5.2 Teil 3a: Dialog „📅 Einplanen“.** Tag und Mahlzeit wählen, Hinzufügen bzw. Ersetzen wie im Tagesdialog,
  Warnung bei bald Ablaufendem, was sich auf der Einkaufsliste ändert, „Im Plan ansehen“, ohne Plan ein Hinweis. Fünf
  Sprachen, hell und dunkel, Web-Rauchtest, Screenshots. – erledigt 25.12.2026: Unter jedem Vorschlag in „Was kann ich
  damit kochen?“ steht „📅 Einplanen“ (für Screenreader „<Rezept> einplanen“). Der Dialog
  (`components/PlanRecipeDialog.tsx`, Logik in `lib/planRecipe.ts`) zeigt die Tage ab heute bis zum Ende des Plans –
  zuerst sieben („Heute“, „Morgen“, dann „So., 27.12.“), „Weitere Tage (23)“ zeigt den Rest (`planDays`) –, „Heute“ ist
  vorausgewählt; hält bald Ablaufendes des Rezepts nicht bis zum gewählten Tag, warnt er („⚠️ Hält nicht bis dahin: Feta.
  Plane das Rezept lieber früher ein.“, `spoilsBefore`). Darunter Frühstück, Mittag- und Abendessen des Tages
  (`recipeSlots`): frei bzw. entfallen „＋ Hinzufügen“, geplant „⇄ Ersetzen“ – beides über `editPlanDay` wie im
  Tagesdialog: Die anderen Gerichte bleiben, das neue ist fixiert 🔒, die Einkaufsliste rechnet nach –, wo das Rezept
  schon steht „✓ Steht schon im Plan“, Gegessenes bleibt. Danach „✓ Eingeplant: <Rezept> – Frühstück, So., 27.12.“,
  „Statt …“ und je Woche, was auf der Einkaufsliste dazukommt bzw. nicht mehr nötig ist, in ganzen Packungen
  (`shoppingChanges`), sonst „🛒 Die Einkaufsliste bleibt gleich.“; „📅 Im Plan ansehen“ öffnet im Plan-Tab die Woche und
  den Tagesdialog des Tages (`/plan?date=<Kalendertag>&open=…`, `parseDayParam`; nach dem Schließen ohne `date` in der
  Adresse, auch nach dem Neuladen zu). Ohne Plan bzw. nach seinem Ende ein Hinweis mit „📅 Zum Plan“. Fünf Sprachen,
  hell und dunkel ohne Schrift unter 4,5 : 1, 17 neue Tests (gegengeprüft mit fünf absichtlich eingebauten Fehlern); der
  Web-Rauchtest spielt es mit einem Plan nur für Mittag- und Abendessen durch: Hinweis ohne Plan, die Tage (erst 7, dann
  alle), die Warnung für Feta am nächsten Tag, ein Frühstück hinzufügen und ein Mittagessen ersetzen – jedes andere
  Gericht bleibt, die Bestätigung nennt genau die Packungen, um die sich die Listen geändert haben (aus dem gespeicherten
  Plan nachgerechnet) –, „Im Plan ansehen“ und „Steht schon im Plan“. Bundles für iOS und Android gebaut. Vorläufige
  Entscheidungen (im PR): (1) „📅 Einplanen“ steht im Bildschirm, nicht in der Karte im Vorrat – die bleibt kurz, „Alle
  Vorschläge ›“ führt hin. (2) Ersetzen ohne Rückfrage: Die Mahlzeit nennt das Gericht, das ersetzt wird, und „Im Plan
  ansehen“ führt in den Tagesdialog, um es zu ändern. (3) Die Portionen rechnet der Tagesdialog: beim Ersetzen so viele,
  dass der Tag bei seinen Kalorien bleibt, beim Hinzufügen die Portion der übrigen Gerichte des Tages. (4) Zuerst sieben
  Tage – Reste verwertet man bald. (5) Ein Rezept darf an einem Tag zweimal stehen (z. B. mittags und abends), nur nicht
  noch einmal am selben Platz. (6) Die Einkaufsliste rechnet in Teil 3a genau wie der Tagesdialog – Vorrat, der nach dem
  Planen dazukam, kennt sie erst mit Teil 3b.
- [x] **V5.2 Teil 3b: Vorrat, den der Plan nicht kennt.** Die Einkaufsliste rechnet beim Einplanen – wie bei
  „Hinzufügen“ und „Ersetzen“ im Tagesdialog – mit dem Vorrat zu Beginn der Woche, wie ihn der Plan beim Planen kannte.
  Was danach in den Vorrat kam (von Hand hinzugefügt, über den Kassenbon, Reste eines früheren Plans), kauft sie noch
  einmal: Geprüft am 25.12.2026 – Feta, der nach dem Planen in den Vorrat kam, steht nach dem Einplanen eines Omeletts mit
  1 Packung auf der Einkaufsliste. Ziel: Was das eingeplante Rezept aus dem freien Vorrat nimmt (`splitStock`, nur
  Posten, die bis zu seinem Tag halten) und der Plan nicht ohnehin übrig hat (Rest der Packungen, ungenutzter Vorrat der
  Woche), kommt nicht auf die Einkaufsliste. Am Gericht merken (z. B. `PlannedMeal.fromStock`), damit es spätere
  Änderungen, „Rest der Woche neu berechnen“ und Tauschen übersteht; Tests mit der unabhängigen Nachrechnung aus
  `test/dayEdit.test.ts`, Web-Rauchtest mit Vorrat, der nach dem Planen dazukam. Klären, ob der Tagesdialog dasselbe tun
  soll (dort wählt man jedes Rezept, nicht nur Reste). – erledigt 25.12.2026: `PlannedMeal.fromStock` (in
  `server/src/types.ts`) hält je Zutat fest, was ein Gericht aus Vorrat nimmt, den der Plan nicht kennt – höchstens seinen
  Bedarf. `unknownStock` (`lib/planRecipe.ts`) sucht ihn beim Einplanen: was im freien Vorrat liegt (`splitStock`) und
  bis zum Tag hält (für heute alles), ohne das, was der Plan in der Woche ohnehin übrig hat (ungenutzter Vorrat, Rest der
  Packungen). `lib/dayEdit.ts` kauft dafür nichts ein (ein Gericht, das eine Zutat ganz daraus nimmt, zählt für den
  Hinweis „verdirbt“ nicht), Gäste kürzen es auf den neuen Bedarf. Der Planer kauft für fixierte Gerichte mit
  `LockedMeal.fromStock` ebenso nichts ein; `prepareReplan` gibt es mit `fromStock: true` mit – bei „Rest der Woche neu
  berechnen“ und beim Tauschen ab einer späteren Woche; „Neu planen“ und Tauschen in Woche 1 rechnen mit dem Vorrat von
  heute, der ihn schon enthält. Mit Konto gleicht es sich mit dem Plan ab (`readPlanRecord` übernimmt nur gültige
  Angaben; der Server speichert den Plan ohnehin, wie er kommt). Das Beispiel vom 25.12. stimmt jetzt: Feta nach dem
  Planen, Omelett eingeplant – keine Packung Feta. 12 neue Tests in `dayEdit.test.ts` (die unabhängige Nachrechnung kennt
  `fromStock`; nach einer Serie von 40 Änderungen mit Vorrat ist jedes Gericht mit genau dem gemerkten Vorrat kochbar), 6
  in `planRecipe.test.ts`, 1 in `dataSync.test.ts`, 4 für den Planer im Server; der Web-Rauchtest legt nach dem Planen
  5 kg Feta in den Vorrat, plant einen Vorschlag mit Feta morgen zum Frühstück ein (die Einkaufsliste kauft keinen Feta,
  die Bestätigung nennt genau die übrigen Änderungen), prüft „Rest der Woche neu berechnen“ und ersetzt im Tagesdialog das
  Abendessen durch ein Gericht mit Feta; Bundles für iOS und Android gebaut. Vorläufige Entscheidungen (im PR):
  (1) Der Tagesdialog macht es genauso (Ersetzen und Hinzufügen) – der Vorrat liegt da, egal, wo man das Rezept wählt.
  (2) Den Rest der Packungen zieht die App immer ab, auch wenn noch nicht eingekauft ist – das weiß sie nicht; im Zweifel
  kauft die Liste einmal zu viel statt zu wenig. Ebenso bleibt beim Ersetzen verplant, was das alte Gericht brauchte.
  (3) Ein Gericht merkt sich höchstens seinen Bedarf: Mit weniger Gästen wird es weniger und wächst mit mehr Gästen nicht
  wieder – was frei wird, ist wieder freier Vorrat, und derselbe Feta wird nicht zweimal verplant. (4) Tauschen selbst
  (über den Planer) nimmt für das neue Rezept keinen solchen Vorrat; ab der zweiten Woche bleibt das eine Idee (unten).
- [x] **V5.2 Teil 4: „Fehlendes auf die Einkaufsliste“.** Die fehlenden Zutaten eines Vorschlags mit einem Tipp auf die
  Einkaufsliste, auch ohne Plan: eigene Zeilen „Zusätzlich“, abhaken und in den Vorrat buchen wie die übrigen, nichts
  doppelt; mit Konto abgeglichen (neue Art im Abgleich – ältere Server lassen sie warten, 9.3 Teil 6). README,
  Screenshots für den Tagesbericht. Danach ist V5.2 fertig.
  In zwei Teilen (aufgeteilt am 26.12.2026, unten): erst die Zeilen „Zusätzlich“ auf dem Gerät, dann der Abgleich mit
  dem Konto (Server und App, `web:account`). – erledigt 26.12.2026: Beide Teile fertig – „🛒 Fehlendes auf die Liste“
  unter jedem Vorschlag, dem etwas fehlt, eigene Zeilen „Zusätzlich“ in der Einkaufsliste (abhaken, „✕“, buchen, nichts
  doppelt), auf allen Geräten des Kontos gleich.
- [x] **V5.2 Teil 4a: Zeilen „Zusätzlich“ auf dem Gerät.** Knopf je Vorschlag, eigene Zeilen in der Einkaufsliste, auch
  ohne Plan; abhaken, entfernen und in den Vorrat buchen wie die übrigen, nichts doppelt. Fünf Sprachen, hell und dunkel,
  Web-Rauchtest, Screenshots. – erledigt 26.12.2026: Unter jedem Vorschlag in „Was kann ich damit kochen?“, dem etwas
  fehlt, steht neben „📅 Einplanen“ „🛒 Fehlendes auf die Liste“ (für Screenreader „Fehlendes für <Rezept> auf die
  Einkaufsliste setzen“). Ein Tipp setzt es unter „Zusätzlich“ auf die Einkaufsliste (`lib/shoppingExtras.ts`, im Store
  `shoppingExtras`, gespeichert mit dem übrigen Zustand): je Zutat eine Zeile, die sich je Rezept die fehlende Menge
  merkt (`addMissing`) – dasselbe Rezept noch einmal ändert nichts, zwei Rezepte mit derselben Zutat zählen zusammen,
  wird eine abgehakte Zeile dadurch eine Packung größer, ist der Haken weg. Darunter „🛒 Steht jetzt unter „Zusätzlich“
  auf der Einkaufsliste: Babyspinat (1 × 200 g), …“, der Knopf heißt danach „✓ Auf der Einkaufsliste“ und führt hin
  (`missingOnList`, auch nach dem Neuladen). In der Einkaufsliste die Karte „➕ Zusätzlich“ nach dem Wocheneinkauf: ganze
  Packungen mit Richtpreis und „für <Rezept>“ (zwei Namen, dann „und 2 weitere“), nach Kategorie wie im Laden
  (`extraLines`); abhaken wie die übrigen Zeilen, „✕“ nimmt eine Zeile von der Liste. „Abgehaktes in den Vorrat“ bucht
  Abgehaktes aus der Woche und aus „Zusätzlich“ mit einem Tipp als Packungen × Packungsgröße (`bookExtras`); gebuchte
  Zeilen „Zusätzlich“ sind danach weg. Ohne Plan steht über „Zusätzlich“, dass die App mit einem Plan hier den
  Wocheneinkauf berechnet. Fünf Sprachen, hell und dunkel ohne Schrift unter 4,5 : 1, 17 neue Tests (gegengeprüft mit
  fünf absichtlich eingebauten Fehlern); der Web-Rauchtest prüft den Knopf bei allen 31 Vorschlägen mit „Fehlt:“, setzt
  einem Rezept drei fehlende Zutaten auf die Liste, bucht eine (1 × 200 g in den Vorrat, die Zeile ist weg), entfernt eine
  mit „✕“ (nichts gebucht; zurück in „Was kann ich kochen?“ fehlt das Gebuchte nicht mehr, das Entfernte wieder) und bucht
  nach „Monatsplan erstellen“ – die Zeilen bleiben – eine Zeile der Woche und eine „Zusätzlich“ mit einem Tipp; Bundles für
  iOS und Android gebaut. Vorläufige Entscheidungen (im PR): (1) Je Rezept zählt die größere Menge von bisher und jetzt,
  nie weniger – nichts verschwindet von selbst von der Liste, nur über „✕“ oder das Buchen. (2) Gebuchte Zeilen
  „Zusätzlich“ verschwinden (anders als die Zeilen der Woche, die mit „🧺 im Vorrat“ stehen bleiben): Sie gehören zu keinem
  Plan, der sie einmal ablöst, und sammelten sich sonst an. (3) Ein neuer Plan lässt die Zeilen stehen; „Liefern lassen“
  bestellt weiter nur den Wocheneinkauf. (4) Einplanen und „Fehlendes auf die Liste“ sind getrennte Wege: Wer beides
  tippt, hat das Fehlende zweimal auf der Liste (Idee unten). (5) Fehlt zwei Vorschlägen dieselbe Zutat, zählen ihre
  Mengen zusammen, auch wenn beide mit demselben Vorrat gerechnet haben (Idee unten). (6) Der Knopf bleibt in den
  Vorschlägen; die Karte im Vorrat bleibt kurz.
- [x] **V5.2 Teil 4b: „Zusätzlich“ im Abgleich.** Eine neue Art im Abgleich (App `lib/dataSync.ts`, Server
  `sync/userData.ts`): je Zutat ein Eintrag mit `needs`, `checked` und `addedAt`, Löschmarke beim Buchen bzw. „✕“ – ältere
  Server lassen die Art warten (9.3 Teil 6), der Test vergleicht die IDs von App und Server. „Meine Daten exportieren“ und
  Teil B der Datenschutzerklärung (was abgeglichen wird) ergänzen; `web:account` Ende zu Ende mit zwei Browsern
  (hinzufügen, abhaken, buchen, „✕“). README, Screenshots für den Tagesbericht. Danach ist V5.2 fertig. – erledigt
  26.12.2026: Neue Art `extras` in `POST /api/sync`: je Zutat ein Eintrag mit der ID der Zutat und `{ needs, checked,
  addedAt }`; Buchen und „✕“ werden Löschmarken, die gebuchte Menge kommt über den Vorrat – so bucht ein anderes Gerät
  eine gebuchte Zeile nicht noch einmal. Der Server prüft wie die App (`readShoppingExtra` in `lib/shoppingExtras.ts`):
  1 bis 200 Rezepte mit einer Menge über 0 (höchstens 1.000.000), Haken, Zeitpunkt bis 40 Zeichen (auch leer, wie bei
  Zeilen von vor dem Abgleich), Felder einer neueren App bleiben; höchstens 2000 Einträge (je Zutat einer). „Meine Daten
  exportieren“ mit `shoppingExtras` (in der Reihenfolge, in der sie dazukamen), „Konto löschen“ und „Abgleich
  ausschalten“ löschen sie; mit einem älteren Server warten sie, und das Profil nennt „Zeilen „Zusätzlich“ der
  Einkaufsliste“ (fünf Sprachen). Beim Lesen fallen Mengen weg, die gerundet 0 sind (vorher blieb dort 0 stehen). B6 der
  Datenschutzerklärung in der App und in `docs/recht`, README. 4 Server- und 8 App-Tests (gegengeprüft mit sechs
  absichtlich eingebauten Fehlern); `web:account` mit zwei Browsern: 100 Semmeln in den Vorrat, „🛒 Fehlendes auf die
  Liste“ bis zwei Zeilen dastehen (im Konto), im frischen Browser eine abgehakt und eine mit „✕“ entfernt, im ersten
  angekommen und gebucht – im frischen danach weg und genau einmal im Vorrat, der Rest im Export; Screenshot der Karte im
  frischen Browser. Vorläufige Entscheidungen (im PR): (1) Je Zeile gewinnt die neuere Fassung, wie bei Vorratsposten –
  ergänzen zwei Geräte ohne Verbindung dieselbe Zutat für verschiedene Rezepte, zählt nur die neuere (Idee unten).
  (2) Beim ersten Abgleich gilt bei derselben Zutat die Zeile des ersten Geräts (Zeitpunkt 0 wie beim Plan). (3) Die
  Zeilen gehen nur mit Konto auf den Server, wie Plan und Vorrat.
- [x] **V5.3 Vorkochen und Reste einplanen.** Beim Einplanen bzw. im Tagesdialog „Doppelt kochen“: Menge für zwei
  Mahlzeiten einkaufen und kochen, die zweite Portion als „Reste von …“ auf einen späteren Tag (Standard: Mittagessen am
  nächsten Tag) – dort ohne eigene Einkäufe. Der Planer kann das auf Wunsch selbst vorschlagen (Einstellung „Reste
  einplanen“, Standard aus). Hinweis zur Haltbarkeit im Kühlschrank (allgemein, z. B. 2–3 Tage).
  In vier Teilen (aufgeteilt am 26.12.2026, unten): erst die Logik, dann Planer, Neuplanen und Abgleich, dann die App,
  zuletzt die Vorschläge des Planers. – erledigt 26.12.2026: alle Teile fertig, dazu Teil 5 (Reste nach „Neu planen“) –
  doppelt kochen im Tagesdialog und nach dem „📅 Einplanen“, „🥡 Reste einplanen“ im Fragebogen, Reste ohne Einkauf auch
  über eine Wochengrenze und nach „Neu planen“.
- [x] **V5.3 Teil 1: Logik in `lib/dayEdit.ts` und `lib/leftovers.ts`.** „Doppelt kochen“: Das Gericht kocht für einen
  späteren Platz mit, dort stehen Reste mit derselben Portion je Person, die nichts einkaufen; die Einkaufsliste kauft beim
  Gericht mit ein, auch über eine Wochengrenze. Ersetzen, Entfernen und Gäste halten beide stimmig; „Gegessen“, „Was kann
  ich damit kochen?“ und die Mengen im Rezept rechnen mit dem, was gekocht wird. In der App noch nicht sichtbar. –
  erledigt 26.12.2026: Neue Angaben `leftovers` (`{ day, mealType, portions }`) und `leftoverOf` (`{ day, mealType }`) an
  `PlannedMeal` (`server/src/types.ts`); `cookDouble` in `lib/dayEdit.ts`, auch über `applyDayEdit` mit `kind:
  "leftovers"`: Reste später am selben Tag oder bis drei Tage danach (`LEFTOVER_MAX_DAYS` in `lib/leftovers.ts` – im
  Kühlschrank allgemein 2–3 Tage), ein Gericht am Platz der Reste fällt weg, beide sind fixiert, die Resteverwertung des
  Gerichts entfällt wie bei Gästen; noch einmal mit einem anderen Platz ziehen die Reste um. Entfernen nimmt die Reste
  mit (beide Plätze frei), Ersetzen kocht das neue Gericht doppelt, ersetzte oder entfernte Reste lassen das Gericht nur
  noch für sich kochen, Gäste bei den Resten lassen es mehr kochen; sind die Reste schon gegessen, bleibt das Gericht, wie
  es war. Änderungen in mehreren Wochen rechnet `lib/dayEdit.ts` jetzt in einem Durchgang nach (`setSlot`,
  `applyChanges`; Ersetzen, Entfernen, Hinzufügen und Gäste laufen über denselben Weg). `cookedPortions` für „Gegessen“
  (`lib/pantry.ts`), das Verplante in „Was kann ich damit kochen?“ (`lib/pantryRecipes.ts`) und die Mengen im Rezept aus
  dem Plan (`lib/recipeAmounts.ts`: beim Gericht für beide Mahlzeiten, bei den Resten ihre). 21 neue Tests (die
  unabhängige Nachrechnung in `dayEdit.test.ts` kennt Reste; Serie aus 60 zufälligen Änderungen mit Resten; gegengeprüft
  mit 14 absichtlich eingebauten Fehlern), Web-Rauchtest. Vorläufige Entscheidungen (im PR): (1) Ersetzt man ein doppelt
  gekochtes Gericht, wird das neue doppelt gekocht – die Reste sind dann von ihm, statt dass ihre Mahlzeit leer wird.
  (2) Entfernt man es, entfallen seine Reste; ihr Platz bleibt frei wie nach „Entfernen“. (3) Reste bekommen dieselbe
  Portion je Person wie das Gericht, für alle an ihrem Platz. (4) Höchstens drei Tage nach dem Kochen; was am Platz der
  Reste geplant war, fällt weg. (5) Ändert man Reste, nachdem das Gericht schon gekocht ist, rechnet die Einkaufsliste
  trotzdem nach – wie bei jeder Änderung von heute.
- [x] **V5.3 Teil 2: Planer, Neuplanen und Abgleich.** Der Planer (`server/src/planner/zeroWastePlanner.ts`) kennt
  fixierte Gerichte mit Resten (`LockedMeal`): Er kauft beim Gericht für die Reste mit, für die Reste nichts, auch über
  eine Wochengrenze; `POST /api/plan` prüft die Angaben. „Neu planen“, Tauschen und „Rest der Woche neu berechnen“
  behalten Gericht und Reste (`lib/replan.ts`, auch wenn sich das Startdatum verschiebt); fällt eines von beiden weg
  (vorbei, getauscht), plant der Planer den anderen Platz wie üblich. Abgleich mit dem Konto: `readPlanRecord` übernimmt
  Reste nur als gültiges Paar; der Verlauf (`lib/planHistory.ts`) merkt sich Reste. Bis dahin plant ein Neuplanen Gericht
  und Reste wie zwei eigene Gerichte (nicht sichtbar, solange die App keine Reste anlegt). – erledigt 26.12.2026: Neue
  Angaben `LockedMeal.leftovers` und `leftoverOf` (Platz der Reste bzw. des Gerichts); ein Paar gilt nur, wenn beide
  aufeinander zeigen, dasselbe Rezept haben und die Reste passen (`leftoverPairs` in `server/src/planner/leftovers.ts`,
  dort jetzt auch `LEFTOVER_MAX_DAYS` und `leftoverFits` für App und Planer). Der Planer kauft beim Gericht für beide ein,
  die Reste kaufen nichts und zählen nicht für „verdirbt“, sie haben die Portion je Person ihres Gerichts – die übrigen
  Gerichte ihres Tages gleichen die Kalorien aus –, die Resteverwertung lässt beide, wie sie sind. Über eine Wochengrenze
  (`planMonth`) kauft die Woche des Gerichts für beide ein, die Reste bekommen in ihrer Woche, was das (auch behaltene)
  Gericht für sie kocht; schrittweise geplant wie in der App kommt dasselbe heraus wie in einem Zug. `POST /api/plan`
  lehnt Angaben, die kein Paar sind, mit 400 ab. Pläne ohne Reste plant er genau wie bisher (zwei Monatspläne mit und
  ohne Tagesänderungen, Gästen und Vorrat mit einem Abzug von vor der Änderung verglichen). `prepareReplan` gibt Paare
  mit, `linkLeftovers` (`lib/dayEdit.ts`) hält danach auch Wochen stimmig, die beim Neuplanen blieben (Reste bekommen, was
  ihr Gericht jetzt kocht; zeigt eines ins Leere, ist es ein eigenes Gericht, die Einkaufsliste rechnet nach) – im
  Plan-Tab nach „Neu planen“ und Tauschen und in `replanWeek`, das für Reste in der nächsten Woche so viele Personen
  rechnet, wie dort essen. `readPlanRecord` nimmt nur gültige Paare; der Verlauf speichert Datum und Mahlzeit des
  Gegenstücks (achte Angabe der Zeile, im Abgleich je Tag). 38 neue Tests (16 im Server, 22 in der App; eine Serie aus
  Doppelt-Kochen und Neuplanen mit unabhängiger Nachrechnung; drei Prüfungen gegengeprüft mit absichtlich eingebauten
  Fehlern), Web-Rauchtest. Vorläufige Entscheidungen (im PR): (1) Fällt das Gericht weg (vorbei nach „Neu planen“,
  getauscht, Mahlzeit abgewählt), ist der Platz der Reste frei – sie waren nur seinetwegen fixiert; vorbei oder gegessen
  bleiben sie wie ein Gericht ohne 🔒. Fallen die Reste weg, bleibt das Gericht fixiert und kocht nur für sich (Idee
  „Reste nach „Neu planen““ unten). (2) Tauschen eines doppelt gekochten Gerichts kocht das neue nicht doppelt – anders als
  „Ersetzen“ im Tagesdialog: Tauschen plant den Rest um das neue Gericht herum. (3) Reste in einer Woche, deren Gericht
  in einer früheren steht, bekommen genau die Portionen, die es für sie kocht. (4) Reste zählen für die Abwechslung wie
  ein Gericht (Wiederholungen, dasselbe am Vortag): Das Rezept kommt zweimal auf den Tisch. (5) `POST /api/plan` lehnt
  ungültige Paare ab; App und Planer machen daraus zwei eigene Gerichte.
- [x] **V5.3 Teil 3: In der App.** „🍳 Doppelt kochen“ im Tagesdialog und beim „📅 Einplanen“ (Standard: Mittagessen am
  nächsten Tag, wählbar bis drei Tage danach), im Plan, unter „Heute“ und im Tagesdialog „🥡 Reste von …“ mit dem Hinweis
  zur Haltbarkeit im Kühlschrank (allgemein 2–3 Tage), beim Gericht, wann die Reste kommen; Rückfragen beim Entfernen und
  Ersetzen nennen die Reste; Rezept und Kochmodus zeigen die Mengen für beide Mahlzeiten. Fünf Sprachen, hell und dunkel,
  Web-Rauchtest, Screenshots für den Tagesbericht.
  In zwei Teilen (aufgeteilt am 26.12.2026, unten): erst der Tagesdialog samt allem, was Gericht und Reste anzeigt, dann
  „Doppelt kochen“ beim „📅 Einplanen“. – erledigt 26.12.2026: Beide Teile fertig – „🍳 Doppelt kochen“ im Tagesdialog und
  in der Bestätigung nach dem „📅 Einplanen“ (dieselbe Auswahl), Gericht und Reste im Tagesdialog, im Plan, unter „Heute“,
  im Rezept und im Kochmodus.
- [x] **V5.3 Teil 3a: Tagesdialog, Plan, „Heute“, Rezept und Kochmodus.** „🍳 Doppelt kochen“ im Tagesdialog mit Auswahl
  (Standard: Mittagessen am nächsten Tag, bis drei Tage danach), „🥡 Reste von …“ mit dem Hinweis zur Haltbarkeit, beim
  Gericht, wann die Reste kommen, Rückfragen mit den Resten, Mengen für beide Mahlzeiten in Rezept und Kochmodus. Fünf
  Sprachen, hell und dunkel, Web-Rauchtest, Screenshots. – erledigt 26.12.2026: Im Tagesdialog hat jedes Gericht, das sich
  doppelt kochen lässt, den Chip „🍳 Doppelt kochen“ (nicht bei Resten, Vergangenem, Gegessenem, gelöschten Rezepten, schon
  gegessenen Resten und am Ende des Plans; hervorgehoben, wenn das Gericht schon für Reste mitkocht). Er öffnet die Auswahl:
  die Tage später am selben Tag bis drei Tage danach und die Mahlzeiten des Tages als Chips, vorgewählt, wo die Reste schon
  stehen, sonst das Mittagessen am nächsten Tag (`leftoverChoices`, `defaultLeftoverChoice`, beim Wechsel des Tages
  `leftoverDayChoice` in `lib/dayDialog.ts`); darunter, was dort wegfällt („Dafür fällt … weg.“) bzw. warum es nicht geht
  (schon gegessen, dort stehen Reste bzw. ein doppelt gekochtes Gericht – genau, was `cookDouble` ablehnt), und „🧊 Gekochte
  Reste halten im Kühlschrank allgemein 2–3 Tage: rasch abkühlen lassen, abgedeckt aufbewahren und vor dem Essen gut
  durcherhitzen.“ Erst der Knopf „🍳 Doppelt kochen“ ändert den Plan; bei einem doppelt gekochten Gericht ziehen die Reste
  um. Beim Gericht steht „🍳 Doppelt gekocht · 🥡 Reste: Mo., 28.12., Mittagessen“, bei den Resten „🥡 Reste von So.,
  27.12., Abendessen“ – im Tagesdialog, im Plan und unter „Heute“, bei den Resten mit dem Hinweis zur Haltbarkeit
  (`leftoverLink` in `lib/dayEdit.ts`, nur bei einem gültigen Paar mit demselben Rezept). Die Rückfrage beim Entfernen nennt
  die Reste („… seine Reste (…) entfallen mit.“ bzw. „… dort kochst du dann nur für eine Mahlzeit.“), beim Ersetzen steht
  es oben in der Auswahl der Rezepte. Rezept und Kochmodus aus dem Plan: „Zutaten für 2 Person(en) und die Reste“ mit den
  Mengen für beide Mahlzeiten und „🍳 Doppelt gekocht: davon 2 Portion(en) für die Reste (…)“, bei den Resten „🥡 Reste von
  … – dort gekocht, hier nur aufwärmen.“ (`PlannedAmounts.link`, Komponente `LeftoverNote`). Fünf Sprachen, hell und
  dunkel ohne Schrift unter 4,5 : 1, 16 neue Tests (gegengeprüft mit neun absichtlich eingebauten Fehlern; die Auswahl
  bietet genau die Plätze ohne Grund an, die `cookDouble` annimmt); der Web-Rauchtest spielt es mit dem Abendessen von
  heute durch (drei Tage zur Wahl, vorgewählt morgen mittags, Tag und Mahlzeit gewechselt, danach sonst kein Gericht
  geändert, Anzeige im Tagesdialog, im Plan und unter „Heute“ – morgen mit Playwrights Uhr –, Rückfragen abgebrochen,
  Rezept mit den Mengen × beide Mahlzeiten, Kochmodus); Bundles für iOS und Android gebaut. Vorläufige Entscheidungen (im
  PR): (1) Die Auswahl ändert den Plan erst mit dem Knopf – vorgewählt ist morgen mittags, für den Standard genügt also ein
  Tipp. (2) Ersetzen bekommt keine zusätzliche Rückfrage; was mit den Resten geschieht, steht oben in der Auswahl der
  Rezepte, und erst die Wahl eines Rezepts ändert etwas. (3) Zurücknehmen geht über „Entfernen“ bzw. „Ersetzen“ bei den
  Resten, ohne eigenen Knopf (Idee unten). (4) Der Hinweis zur Haltbarkeit steht ausführlich im Tagesdialog und in der
  Auswahl, im Plan und unter „Heute“ kurz („🧊 Hält im Kühlschrank allgemein 2–3 Tage.“). (5) Reste gehen auch zum
  Frühstück und an Mahlzeiten, die der Fragebogen nicht plant – wie Hinzufügen im Tagesdialog.
- [x] **V5.3 Teil 3b: „Doppelt kochen“ beim „📅 Einplanen“.** Im Dialog „📅 Einplanen“ aus „Was kann ich damit kochen?“
  dieselbe Auswahl wie im Tagesdialog (Standard: Mittagessen am nächsten Tag, bis drei Tage danach) – etwa als „🍳 Doppelt
  kochen“ in der Bestätigung nach dem Einplanen; danach nennt sie die Reste und die Änderungen der Einkaufsliste. Fünf
  Sprachen, hell und dunkel, Web-Rauchtest, Screenshots. Danach ist V5.3 Teil 3 fertig. – erledigt 26.12.2026: Unter der
  Bestätigung „✓ Eingeplant: …“ steht „Gleich für eine spätere Mahlzeit mitkochen? Dort isst du dann die Reste.“ mit dem
  Chip „🍳 Doppelt kochen“ (`plannedDish` in `lib/planRecipe.ts`: wie im Tagesdialog, solange das Rezept dort steht und es
  einen Platz für Reste gibt). Er öffnet dieselbe Auswahl wie im Tagesdialog – sie ist jetzt eine eigene Komponente
  (`components/LeftoverPicker.tsx`), die beide Dialoge nutzen –, vorgewählt das Mittagessen am nächsten Tag; „Zurück“ führt
  zur Bestätigung. Danach nennt sie „🍳 Doppelt gekocht · 🥡 Reste: Mo., 28.12., Mittagessen“, was für die Reste wegfällt
  („Dafür entfällt … (Mo., 28.12., Mittagessen).“, `droppedMeals`: auch der frühere Platz, wenn die Reste umziehen, nicht
  die Reste eines ersetzten Gerichts, die jetzt zum neuen gehören), „🧊 Hält im Kühlschrank allgemein 2–3 Tage.“ und die
  Änderungen der Einkaufsliste seit dem Einplanen; der Chip ist dann hervorgehoben, ein weiterer Tipp lässt die Reste
  umziehen. Dazu nimmt ein doppelt gekochtes Gericht Vorrat, den der Plan nicht kennt und der noch frei ist, auch für die
  Reste (`cookDouble` mit `stock`, `cookDoubleEdit`; zu dem, was es schon daraus nimmt, je Zutat höchstens sein Bedarf) –
  in der Bestätigung wie im Tagesdialog; vorher kaufte die Liste z. B. Feta für die Reste, obwohl 5 kg im Vorrat lagen.
  Fünf Sprachen, hell und dunkel ohne Schrift unter 4,5 : 1, 14 neue Tests (gegengeprüft mit drei absichtlich eingebauten
  Fehlern; die Serie zufälliger Änderungen mit Vorrat kocht jetzt auch doppelt); der Web-Rauchtest plant den Feta-Vorschlag
  morgen zum Frühstück ein und kocht ihn in der Bestätigung doppelt (morgen nur Mittag- und Abendessen zur Wahl, dazu drei
  Tage, vorgewählt übermorgen mittags; danach Gericht und Reste im gespeicherten Plan, sonst kein Gericht geändert, die
  Zeilen der Bestätigung mit den Packungen unabhängig nachgerechnet, Feta für beide Mahlzeiten aus dem Vorrat), prüft
  „Rest der Woche neu berechnen“ samt Resten und kocht im Tagesdialog ein Abendessen mit Feta doppelt – ohne Feta auf der
  Liste; Bundles für iOS und Android gebaut. Vorläufige Entscheidungen (im PR): (1) „🍳 Doppelt kochen“ steht in der
  Bestätigung, nicht schon in der Auswahl vor dem Einplanen – erst steht das Gericht, dann kommen die Reste, wie im
  Tagesdialog. (2) Die Bestätigung nennt die Änderungen der Einkaufsliste seit dem Einplanen, Einplanen und Doppelt-Kochen
  zusammen. (3) Doppelt kochen nimmt auch im Tagesdialog freien Vorrat, den der Plan nicht kennt, für die Reste – wie
  Ersetzen und Hinzufügen (V5.2 Teil 3b, Entscheidung 1): Der Vorrat liegt da, egal, wo man es tippt. (4) Was das Gericht
  am Platz der Reste aus dem Vorrat genommen hätte, zählt dabei noch als verplant – im Zweifel kauft die Liste einmal zu
  viel (Idee unten).
- [x] **V5.3 Teil 4: Der Planer schlägt Reste selbst vor.** Einstellung „Reste einplanen“ (Standard aus, bei den
  Essgewohnheiten im Profil, mit Konto abgeglichen): Der Planer kocht passende Gerichte doppelt für das Mittagessen am
  nächsten Tag, nach denselben Regeln wie Teil 1. Danach ist V5.3 fertig.
  In zwei Teilen (aufgeteilt am 26.12.2026, unten): erst der Planer samt Neuplanen und der Einstellung in den Daten, dann
  die Einstellung im Fragebogen und im Profil. – erledigt 26.12.2026: Beide Teile fertig – mit „🥡 Reste einplanen“ im
  Fragebogen kocht der Planer passende Abendessen für das Mittagessen am nächsten Tag mit; das Profil nennt die
  Einstellung. Für V5.3 fehlt noch Teil 5 (unten).
- [x] **V5.3 Teil 4a: Planer, Neuplanen und die Einstellung in den Daten.** `PlanRequest.planLeftovers`: freie Abendessen
  kochen doppelt für das freie Mittagessen am nächsten Tag, wenn das Rezept auch zum Mittagessen passt – nach denselben
  Regeln wie fixierte Paare (Teil 2); `POST /api/plan` nimmt die Angabe an; `Settings.planLeftovers` (Standard aus) geht
  über `planOptions` an den Planer und gleicht sich mit dem Konto ab wie die übrigen Essgewohnheiten; Neuplanen behält
  Reste eines schon gekochten Abendessens. In der App noch nicht einstellbar. – erledigt 26.12.2026: Der Planer
  (`leftoverOptions`, `withLeftovers` in `server/src/planner/zeroWastePlanner.ts`) entscheidet bei jeder Bewertung neu,
  welche Abendessen mitkochen: Passt das Rezept zum Mittagessen, kauft das Abendessen für beide ein, und mittags stehen
  seine Reste (ohne Einkauf, mit seiner Portion je Person – auch mit Gästen –, ohne Resteverwertung, beide ohne 🔒);
  sonst plant er das Mittagessen wie üblich. Fixierte und entfernte Plätze bleiben, wie sie sind. Wiederholungen zählen
  jetzt, wie oft ein Gericht gekocht wird (Reste nicht, auch bei fixierten Paaren); „dasselbe am Vortag“ und „am selben
  Tag“ zählen Reste weiter. Proben mit sechs Essgewohnheiten: 25 bis 26 von 30 Abendessen eines Monats kochen doppelt,
  der Einkauf wird günstiger (z. B. 368 € → 353 € für zwei Personen), die Reste der Packungen bleiben unter 2 %, die
  Rechenzeit sinkt etwas. Pläne ohne Reste plant er genau wie bisher (mit einem Abzug von vor der Änderung verglichen);
  Pläne mit fixierten Paaren ändern sich durch die neue Zählung. `POST /api/plan` nimmt `planLeftovers` (nur Ja oder
  Nein). App: `Settings.planLeftovers` (Standard aus, `readSettings` nimmt nur Ja oder Nein), `planOptions` gibt es an
  den Planer, also auch an „Rest der Woche neu berechnen“ und an den Server mit Wünschen; `prepareReplan` behält ein
  Paar, sobald eines von beiden bleibt (fixiert, vorbei oder gegessen) – so bleiben nach dem Tauschen die Reste eines
  schon gekochten Abendessens stehen. 12 Server- und 8 App-Tests (gegengeprüft mit sechs absichtlich eingebauten
  Fehlern), README. Vorläufige Entscheidungen (im PR): (1) Nur Abendessen → Mittagessen am nächsten Tag derselben Woche:
  Das letzte Abendessen einer Woche kocht nur für sich, weil die nächste Woche ihren eigenen Einkauf hat (Idee unten).
  (2) Fixierte Abendessen kochen nicht von selbst doppelt – auch ein getauschtes nicht (wie Teil 2, Entscheidung 2); der
  Planer erkennt nicht, ob ein fixiertes Gericht schon vorbei ist (Idee unten). (3) „Passend“ heißt: Das Rezept ist auch
  ein Mittagessen (179 von 189 Abendessen im Katalog); ob sich ein Gericht zum Aufwärmen eignet, weiß der Katalog nicht.
  (4) Kein Bonus für Paare: Ohne ihn kochen schon fast alle passenden Abendessen doppelt, weil es Packungen besser
  aufbraucht. (5) Reste zählen nicht als Wiederholung – sonst wiche der Planer bei hoher Abwechslung auf Gerichte nur
  fürs Abendessen aus; das gilt auch für fixierte Paare (Teil 2, Entscheidung 4, nur noch für „dasselbe am Vortag“).
- [x] **V5.3 Teil 4b: „Reste einplanen“ im Fragebogen und im Profil.** Chip „🥡 Reste einplanen“ im Schritt „Alltag“ des
  Fragebogens mit einem Satz, was er tut (Standard aus; nur sinnvoll mit Mittag- und Abendessen – sonst ein Hinweis),
  im Profil bei den Essgewohnheiten eine Zeile; nach dem Ändern wie bei den übrigen Essgewohnheiten erst mit „Neu planen“
  im Plan. Fünf Sprachen, hell und dunkel, Web-Rauchtest (einschalten, Monatsplan, Reste im Plan und unter „Heute“,
  Tauschen am Tag danach), Screenshots für den Tagesbericht, README. – erledigt 26.12.2026: Im Schritt „Dein Alltag“
  steht unter der Kochzeit die Frage „Abends gleich für morgen mitkochen?“ mit dem Chip „🥡 Reste einplanen“ (Standard
  aus) und dem Satz „Passende Abendessen kochst du dann gleich für das Mittagessen am nächsten Tag mit – mittags nur
  aufwärmen, ohne eigenen Einkauf.“ Eingeschaltet ohne Mittag- oder Abendessen bei den Mahlzeiten sagt ein Hinweis „Wirkt
  nur, wenn Mittag- und Abendessen in den Plan kommen.“ (`leftoverPlanning` in `lib/profile.ts`: aus, an oder an ohne
  Wirkung); gibt es schon einen Plan und ändert man die Einstellung, steht darunter „Für deinen Plan gilt das ab dem
  nächsten „Neu planen“.“ – Speichern ändert den Plan nicht. Im Profil bei den Essgewohnheiten „🥡 Reste einplanen: an“,
  „aus“ bzw. „an, wirkt aber nur mit Mittag- und Abendessen“. Fünf Sprachen, hell und dunkel ohne Schrift unter 4,5 : 1,
  3 neue Tests; der Web-Rauchtest spielt es durch (Profil „aus“, Chip und Satz, beide Hinweise, Speichern lässt den Plan,
  Profil „an“; „Neu planen“ kocht 26 Abendessen für das Mittagessen am nächsten Tag derselben Woche mit, alle ohne 🔒;
  „🍳 Doppelt gekocht“ und „🥡 Reste von …“ im Plan, am Tag danach mit Playwrights Uhr die Reste unter „Heute“; Tauschen
  des Abendessens dort lässt die Reste von gestern stehen, das getauschte kocht nicht doppelt), gegengeprüft mit zwei
  absichtlich eingebauten Fehlern (Hinweis aus den gespeicherten statt den gewählten Mahlzeiten, Profilzeile immer „aus“);
  Bundles für iOS und Android gebaut. Vorläufige Entscheidungen (im PR): (1) Der Hinweis zu Mittag- und Abendessen
  erscheint nur eingeschaltet – ausgeschaltet wirkt die Einstellung ohnehin nicht, und der Satz nennt beide Mahlzeiten.
  (2) Ohne Mittag- oder Abendessen bleibt der Chip antippbar: Die Wahl bleibt erhalten und wirkt, sobald beide Mahlzeiten
  wieder im Plan sind. (3) Den Hinweis zu „Neu planen“ gibt es nur bei dieser Einstellung, weil sie den Plan sichtbar
  umbaut; ein allgemeiner Hinweis für alle Essgewohnheiten steht unter „Ideen und Erkenntnisse“.
- [x] **V5.3 Teil 5: Reste nach „Neu planen“** (aus „Ideen und Erkenntnisse“ vorgezogen am 26.12.2026, weil „Reste
  einplanen“ den Fall alltäglich macht): Beginnt „Neu planen“ heute und stehen heute die Reste eines Gerichts von gestern
  bzw. von vorher, bleiben sie „Reste von …“ ohne Einkauf, wenn das Gericht gekocht ist (gegessen abgehakt; mit „Reste
  einplanen“ auch ohne Haken? – vorher abwägen und im PR begründen); der Planer bekommt sie mit `leftoverOf` auf einen Tag
  vor dem Plan und der Portion, die das Gericht für sie gekocht hat. Mit Tests (Planer, `prepareReplan`, Plan-Tab) und
  Web-Rauchtest. Danach ist V5.3 fertig. – erledigt 26.12.2026: Liegt das Gericht vor dem neuen Plan (gestern bzw. bis
  drei Tage davor), gilt es als gekocht – mit oder ohne Haken, mit oder ohne „Reste einplanen“ –, und seine Reste bleiben
  Reste: `prepareReplan` gibt sie mit `LockedMeal.leftoverOf` auf den Tag vor dem Plan (< 0) und den Portionen, die das
  Gericht für sie gekocht hat (`leftoverOf.portions`), an den Planer; `planMonth` (`cookedBefore`) behandelt sie wie Reste
  aus einer früheren Woche (kein Einkauf, genau diese Portionen, die übrigen Gerichte des Tages gleichen die Kalorien aus).
  Im Plan stehen sie mit `leftoverOf.day` < 0 (`leftoversBeforePlan` in `lib/leftovers.ts`, nur wenn sie passen und
  Portionen haben): `linkLeftovers` lässt sie, `leftoverLink` zeigt „🥡 Reste von …“ mit dem Tag vor dem Plan im Plan,
  unter „Heute“, im Tagesdialog, Rezept und Kochmodus; noch einmal „Neu planen“ am selben Tag und „Rest der Woche neu
  berechnen“ behalten sie, bis ihr Tag vorbei ist; der Abgleich (`readPlanRecord`) übernimmt sie nur, wenn sie passen.
  Im Tagesdialog sagen Rückfrage beim Entfernen und Hinweis beim Ersetzen „… ist schon gekocht“ (fünf Sprachen), Gäste
  teilen sich, was gekocht ist (die Portion je Person ändert sich, wie im Planer). `POST /api/plan` nimmt solche Reste
  nur mit Portionen über 0 an, die passen, sonst 400. 7 Server- und 9 App-Tests (die unabhängige Nachrechnung in
  `dayEdit.test.ts` kennt solche Reste; Prüfung der Schnittstelle und des Abgleichs gegengeprüft, indem die neue Prüfung
  abgeschwächt bzw. entfernt wurde); der Web-Rauchtest tippt am Tag nach „Reste einplanen“ „Neu planen“ (Reste von gestern
  mittags, ohne 🔒, mit ihren Portionen; Texte im Tagesdialog, abgebrochen). Vorläufige Entscheidungen (im PR):
  (1) Ohne Haken bleiben sie auch – alles Vergangene gilt im Plan als so gegessen, wie es geplant war; wer nicht gekocht
  hat, sieht „🥡 Reste von …“ und ersetzt sie im Tagesdialog, verlorene Reste ließen sich dagegen nicht zurückholen
  (Idee unten). (2) Ihr 🔒 behalten sie, wie sie es hatten (doppelt gekocht von Hand mit, vom Planer ohne); sie bleiben
  ohnehin, bis ihr Tag vorbei ist. (3) Gäste bei solchen Resten teilen sich, was gekocht ist, statt dass die App mehr
  Reste annimmt.
- [x] **V5.4 Einkaufsliste nach Laden sortieren.** Die Reihenfolge der Kategorien lässt sich per Ziehen bzw. Pfeilen
  ändern und wird gespeichert (mit Konto abgeglichen); optional mehrere Läden mit eigener Reihenfolge. Abgehaktes
  rutscht nach unten.
  In zwei Teilen (aufgeteilt am 26.12.2026, unten): erst die Reihenfolge für einen Laden samt „Abgehaktes rutscht nach
  unten“, dann mehrere Läden – erledigt 26.12.2026: Beide Teile fertig – die Einkaufsliste folgt der Reihenfolge des
  gewählten Ladens (Pfeile, gespeichert und mit Konto abgeglichen), Abgehaktes rutscht nach unten, mehrere Läden mit
  Chips, „＋ Laden“, Umbenennen und Löschen.
- [x] **V5.4 Teil 1: Reihenfolge im Laden und Abgehaktes unten.** Logik in `lib/shopOrder.ts` mit Tests, die Reihenfolge
  in den Einstellungen (mit Konto abgeglichen, schon für mehrere Läden angelegt), in der Einkaufsliste „🏪 Reihenfolge im
  Laden“ mit Pfeilen; Abgehaktes rutscht nach unten. Fünf Sprachen, hell und dunkel, Web-Rauchtest, Screenshots. –
  erledigt 26.12.2026: Die Bereiche der Einkaufsliste (Kategorien der Zutaten) stehen in der Reihenfolge des gewählten
  Ladens (`Settings.shops` mit `{ id, name, order }` und `Settings.shopId`; ohne Laden wie bisher frisch zuerst,
  Vorratsschrank zuletzt). „🏪 Reihenfolge im Laden“ über der Liste klappt alle zehn Bereiche mit Pfeilen nach oben und
  unten auf (am Rand gesperrt, 44 × 44 groß, „Gemüse nach oben“ für Screenreader); die erste Änderung legt den ersten
  Laden an (`withShopOrder`, im Store `changeShopOrder` aus der aktuellen Reihenfolge, damit schnelle Tipps nichts
  verlieren), „Standardreihenfolge“ fragt vorher nach, „✓ Fertig“ klappt zu. In jedem Bereich steht zuerst, was noch
  fehlt, ganz abgehakte Bereiche rutschen ans Ende (`shopGroups`), in „Zusätzlich“ Abgehaktes ans Ende der Karte
  (`shopSorted`); der Hinweis oben sagt es. Eine Reihenfolge aus dem Speicher oder von einem anderen Gerät wird ergänzt
  statt Bereiche zu verlieren (`readOrder`), Läden prüft `readShops` (Kennung, Name bis 40 Zeichen, höchstens zehn),
  `readSettings` nimmt sie damit an. 25 neue Tests (darunter ein Fall, in dem die Läden unverändert bleiben, damit nichts
  abgeglichen wird); der Web-Rauchtest schiebt den Vorratsschrank nach oben, prüft Woche und „Zusätzlich“ auch nach dem
  Neuladen, hakt ab, bis „Gemüse“ ans Ende rutscht, und setzt mit Rückfrage zurück. Rauchtest, Konto-Test und
  Ende-zu-Ende-Test haken jetzt zweimal die oberste Zeile ab bzw. zählen Abgehaktes, statt feste Plätze zu erwarten.
  Vorläufige Entscheidungen (im PR): (1) Pfeile statt Ziehen – sie gehen in Expo Go, im Browser und mit Screenreader
  gleich und brauchen keine weitere Bibliothek (Ziehen unten als Idee). (2) Abgehaktes rutscht in seinem Bereich nach
  unten, ein ganz abgehakter Bereich ans Ende – Überschriften und Farben bleiben, oben steht, was noch fehlt.
  (3) Die Reihenfolge gehört zu den Einstellungen und gleicht sich mit ihnen ab – das kann auch der Server bei Render
  schon vor dem Merge. (4) Der Vorrat bleibt in der Standardreihenfolge (zu Hause zählt der Laden nicht).
- [x] **V5.4 Teil 2: Mehrere Läden.** Über der Liste je Laden ein Chip (z. B. „Hofer“, „Billa“) und „＋ Laden“ mit Namen;
  jeder Laden mit eigener Reihenfolge (Daten aus Teil 1: `Settings.shops`, `shopId`), umbenennen und löschen mit Rückfrage
  (der letzte bleibt); der gewählte Laden gilt mit Konto auf allen Geräten. Fünf Sprachen, hell und dunkel, Web-Rauchtest,
  Screenshots. – erledigt 26.12.2026: Über der Einkaufsliste steht je Laden ein Chip, sobald es zwei Läden gibt oder der
  einzige einen Namen hat (`showShopChips` in `lib/shopOrder.ts`); ein Tipp wählt ihn (`chooseShop`), die Liste folgt
  seiner Reihenfolge. „＋ Laden“ (bei den Chips, sonst neben „🏪 Reihenfolge im Laden“; höchstens zehn) fragt nach dem
  Namen, legt den Laden mit der Standardreihenfolge an, wählt ihn und klappt seine Reihenfolge auf (`addShop`, Kennung die
  kleinste freie Zahl). In der Karte „Reihenfolge im Laden“ steht der Name des gewählten Ladens mit „✏️ Umbenennen“
  (`renameShop`; der Laden ohne Namen aus Teil 1 heißt dort „Laden 1“), ab zwei Läden „🗑️ Laden löschen“ mit Rückfrage
  (`removeShop`: nie den letzten; war er gewählt, gilt danach der erste). Leere und doppelte Namen (Groß- und
  Kleinschreibung zählt nicht) meldet das Feld gleich und sperrt den Knopf (`shopNameProblem`; `cleanShopName`: ohne
  Leerraum am Rand, bis 40 Zeichen). Im Store `changeShops` – bleibt alles gleich, wird nichts gespeichert oder
  abgeglichen; Läden und Wahl gleichen sich mit den Einstellungen ab. Fünf Sprachen, 16 neue Tests (896); der
  Web-Rauchtest benennt „Laden 1“ in „Hofer“ um, legt „Billa“ an (ohne Namen und mit doppeltem Namen gesperrt), wechselt
  zwischen beiden (auch nach dem Neuladen) und löscht mit Rückfrage bis zum letzten, Kontrast hell und dunkel;
  `web:account` prüft zwei Läden samt Wahl im Konto und im frischen Browser. Vorläufige Entscheidungen (im PR): (1) Ein
  neuer Laden beginnt mit der Standardreihenfolge, nicht mit der des gewählten – das ist vorhersehbar, und seine
  Reihenfolge klappt gleich zum Einrichten auf (Idee „Neuer Laden mit der Reihenfolge eines anderen“ unten). (2) Chips
  erst ab zwei Läden oder sobald der einzige einen Namen hat – den Laden ohne Namen aus Teil 1 gibt es dann nur in der
  Karte. (3) „Laden löschen“ grau statt rot: Es geht nur die Reihenfolge verloren, die Liste bleibt. (4) „＋ Laden“ ist
  nie hervorgehoben – neben den Läden hieße das „gewählt“.
- [x] **V5.5 Wasser trinken.** Auf „Heute“ eine kleine Karte: Glas per Tipp dazu (Größe einstellbar, Standard 250 ml),
  Rückgängig, Tagesziel (Standard 2 l, im Profil änderbar), im Tagebuch und in der Historie mit gespeichert
  (für immer, V4.1) und mit Konto gesichert.
  In drei Teilen (aufgeteilt am 27.12.2026, unten): erst Daten, Speicher und Sicherung, dann die Karte auf „Heute“ samt
  Tagesziel im Profil, zuletzt Historie, Hinweis im Profil und Datenschutzerklärung. – erledigt 27.12.2026: Alle drei
  Teile fertig – jedes Glas ein Eintrag im Tagebuch (gesichert, abgeglichen, auch mit älteren Servern), die Karte
  „💧 Wasser“ auf „Heute“ mit Glasgröße und „Rückgängig“, das Tagesziel im Profil und Wasser in der Ernährungshistorie.
- [x] **V5.5 Teil 1: Wasser im Tagebuch – Daten, Speicher und Sicherung.** Jedes Glas ein Eintrag im Tagebuch
  (`lib/water.ts`), Glasgröße und Tagesziel in den Einstellungen, Sicherung und Abgleich mit dem Server (auch mit älteren
  Servern), Historie und „Heute“ zählen Wasser nicht als Mahlzeit, Spalte in der CSV. In der App noch nicht sichtbar. –
  erledigt 27.12.2026: Jedes Glas ist ein Eintrag im Tagebuch (`source: "wasser"`, Menge in `water`, ohne Nährwerte,
  Titel „💧 250 ml“; `waterEntry`, `isWater` bzw. `isMeal` in `lib/water.ts`). `waterOfDay` liefert Menge und Zahl der
  Gläser eines Tages und das zuletzt eingetragene (neuester Zeitpunkt) für „Rückgängig“. Glasgröße `waterGlassMl`
  (Standard 250, ganze ml von 50 bis 2000, Auswahl `GLASS_CHOICES` von 200 bis 1000 ml) und Tagesziel `waterGoalMl`
  (Standard 2000, 500 bis 6000) stehen in den Einstellungen, `readSettings` prüft sie. Im Speicher steht die Menge als
  elftes Feld der Zeile (Mahlzeiten wie bisher), Sicherungsdatei und Import nehmen sie mit; `normalizeEntry` verlangt bei
  Wasser eine gültige Menge und setzt die Nährwerte auf 0. Server: `/api/diary/sync` nimmt die Quelle „wasser“ nur mit
  ganzer Menge von 50 bis 2000 ml an (eine Menge bei Mahlzeiten lehnt er ab) und nennt in jeder Antwort außer `reset` die
  Quellen, die er annimmt (`sources`); „Meine Daten exportieren“ gibt Gläser mit Menge aus. App: `syncDiary` schickt nur,
  was der Server laut seiner letzten Antwort annimmt (`DiarySyncMark.sources`). Ohne dieses Wissen (erster Abgleich, von
  vorn) geht Wasser nach der ersten Antwort hinterher; ein älterer Server bekommt keins, es bleibt offen – auch nach einem
  Abgleich von vorn – und stößt keinen neuen Abgleich an (`pendingUploads`, im Store `diarySync.waitingForServer`).
  Lehnt ein Server Wasser trotz Marke ab (400 `invalid_request`), gleicht die App einmal ohne ab und vergisst die
  Quellen. Der Store gibt den Bildschirmen nur Mahlzeiten (`diary` als `MealEntry`), die Historie zählt Wasser nicht als
  Mahlzeit, die CSV hat eigene Zeilen für Gläser und die Spalte „Wasser (ml)“ (fünf Sprachen). 19 App- und 3
  Server-Tests; Web-Rauchtest, `web:account` und Bundles für iOS und Android grün. Vorläufige Entscheidungen (im PR):
  (1) Jedes Glas ein Eintrag statt einer Summe je Tag – zwei Geräte ohne Verbindung verlieren keine Gläser, und
  „Rückgängig“ geht über Geräte hinweg; dafür etwa 90 Byte je Glas im Speicher. (2) Wasser geht mit der Sicherung des
  Tagebuchs („Ja, sichern“), nicht mit dem Abgleich des Kontos; Glasgröße und Ziel gleichen sich mit den Einstellungen
  ab. (3) Ein Tag nur mit Wasser ist kein erfasster Tag der Historie. (4) Titel „💧 250 ml“, damit ältere Fassungen keinen
  leeren Eintrag zeigen (Idee „Wasser in älteren App-Fassungen“ unten).
- [x] **V5.5 Teil 2: Karte auf „Heute“ und Tagesziel im Profil.** Karte „💧 Wasser“ auf „Heute“: ein Tipp gibt ein Glas
  dazu (Größe per Auswahl aus `GLASS_CHOICES`, gemerkt in `waterGlassMl`), „Rückgängig“ nimmt das zuletzt eingetragene
  Glas des Tages zurück (`waterOfDay`), Fortschritt zum Tagesziel („1,25 von 2 l“). Tagesziel im Profil (Schritte zu
  250 ml, 0,5 bis 6 l) mit einem sachlichen Satz zum Richtwert (Quelle prüfen und nennen; wer wegen einer Erkrankung
  weniger trinken soll, folgt der ärztlichen Vorgabe). Fünf Sprachen, hell und dunkel, Web-Rauchtest, Screenshots. –
  erledigt 27.12.2026: Karte „💧 Wasser“ (`components/WaterCard.tsx`) auf „Heute“ unter den Gerichten des Tages:
  „1,25 von 2 l“ (`formatLiters`, Liter im Format der Sprache) mit blauem Balken, darunter „Noch 0,75 l bis zum
  Tagesziel.“ bzw. „✓ Tagesziel erreicht“ (`waterGoalStatus`). „＋ 250 ml“ trägt ein Glas in der eingestellten Größe ein
  (`addGlass` in `lib/diary.ts`, im Store `drinkWater`; eine Menge außerhalb von 50 bis 2000 ml zählt nicht),
  „↩️ Rückgängig“ löscht das zuletzt eingetragene Glas von heute mit Löschmarke (`undoGlass`, im Store `undoWater`, am
  aktuellen Stand gerechnet; ohne Glas gesperrt). „🥛 Glasgröße: 250 ml“ klappt die sieben Größen auf, die Wahl schließt
  sie und gilt mit Konto auf allen Geräten. Im Profil die Karte „💧 Wasser“: „Tagesziel: 2 l“ mit „－“ und „＋“ in
  Schritten zu 250 ml (`stepWaterGoal`: ein Ziel zwischen den Schritten rastet ein, bei 0,5 bzw. 6 l gesperrt), darunter
  der Richtwert der DGE – „Trinken Sie täglich rund 1,5 Liter kalorienfreie/-arme Getränke“, mehr an heißen Tagen und
  nach dem Sport (geprüft am 27.12.2026 auf dge.de, Seite „Getränke“; Referenzwerte für Erwachsene 1230–1470 ml aus
  Getränken je nach Alter) – und der Satz zur ärztlichen Vorgabe. Neue Farben `water` und `waterTint` (hell und dunkel, mindestens 3 : 1
  auf Karte und leerem Balken), `ProgressBar` nimmt eine eigene Farbe. Fünf Sprachen, 9 neue Tests (924); der
  Web-Rauchtest prüft „Rückgängig“ gesperrt, zwei Gläser und „Rückgängig“ samt Löschmarke im Speicher, Glasgröße 500 ml,
  Neuladen, „✓ Tagesziel erreicht“, das Ziel im Profil (bei 0,5 l gesperrt) und „Heute“ mit dem neuen Ziel, hell und
  dunkel; Screenshots für den Tagesbericht. Nach dem Review (Unter-Agent mit der Rolle `react-reviewer`): Menge und Ziel
  mit `aria-live`, `Chip` meldet „aufgeklappt“ (`expanded`); zwei Befunde stehen unten als Ideen. Vorläufige
  Entscheidungen (im PR): (1) Die Karte steht unter den Gerichten
  des Tages und über den Mahlzeiten – der Plan bleibt oben, ohne Plan steht sie gleich unter den Kalorien. (2) Die
  Glasgröße klappt in der Karte auf, statt dauerhaft sieben Chips zu zeigen; der Knopf nennt die Größe. (3) „Rückgängig“
  bleibt den ganzen Tag da und nimmt auch ein Glas von einem anderen Gerät zurück (wie in Teil 1 entschieden).
  (4) Als Richtwert die DGE (rund 1,5 l Getränke) in allen Sprachen statt der EFSA (2 bzw. 2,5 l samt dem Wasser im
  Essen) – die DGE zählt wie die Karte nur Getränke, und die D-A-CH-Werte gelten auch in Österreich; das Standardziel
  bleibt 2 l. (5) Wasser in Blau; der Balken bleibt über dem Ziel blau – mehr Wasser ist kein Zuviel wie bei den Kalorien.
- [x] **V5.5 Teil 3: Historie, Hinweis und Datenschutz.** Wasser in der Ernährungshistorie (je Tag in der Liste der
  Tage, Durchschnitt je Tag mit Wasser, je Balken), Hinweis im Profil, solange der Server Wasser noch nicht annimmt
  (`diarySync.waitingForServer`), Datenschutzerklärung B5 (Wasser gehört zum Tagebuch), README, `web:account` (ein Glas
  kommt auf dem zweiten Gerät an). Danach ist V5.5 fertig. – erledigt 27.12.2026: `historySummary` (`lib/history.ts`)
  liefert je Tag das Wasser (`water`), den Durchschnitt an Tagen mit Wasser (`water: { days, avg }`) und je Balken die
  Tage mit Wasser und deren Ø ml (`waterDays`, `water`); `days` bleiben die Tage mit Mahlzeiten, die neue Liste `list`
  hat auch Tage nur mit Wasser, „Alles“ beginnt mit dem ersten Eintrag, auch einem Glas. Im Profil unter der Auswertung
  der Kalorien „💧 Wasser“: „Ø 1,42 l an Tagen mit Wasser (Ziel 2 l)“, „An 3 von 4 Tagen eingetragen“, blaue Balken mit
  dem Tagesziel als Linie (eine Komponente `GoalBars` für beide Diagramme) und Legende je Tag, Woche oder Monat; in der
  Liste je Tag „💧 0,75 l Wasser“, ein Tag nur mit Wasser ohne Kalorien. Unter 💾 Sicherung „💧 Getrunkenes Wasser bleibt
  vorerst auf diesem Gerät …“, solange der Server laut seiner letzten Antwort für diesen Besitzer Wasser nicht annimmt
  (`heldBackByServer` in `lib/diary.ts`, im Store `diarySync.waitingForServer`). Datenschutzerklärung: Abschnitt 2
  („getrunkenes Wasser“) und B5 (bei Gläsern die Menge, Herkunft „Wasser“), Stand 27. Dezember 2026; README. Fünf
  Sprachen, 6 neue Tests (930); der Web-Rauchtest prüft die Historie mit Gläsern an drei Tagen und Mahlzeiten an zweien
  (hell und dunkel, Screenshots), `web:account` ein Glas im Konto und im frischen Browser (Historie und „Heute“), einen
  nachgestellten älteren Server ohne Wasser (das Glas wartet ohne Anfragen in Schleife, Hinweis im Profil, nach dem
  Update geht es hoch) und beide Gläser im Export. Nach dem Review (Unter-Agent `sonnet` mit der Rolle `react-reviewer`):
  „Jours avec de l'eau : {n} sur {total}“ bzw. „Giorni con acqua: …“ statt „1 jours“/„1 giorni“; ein Befund steht unten
  als Idee. Vorläufige Entscheidungen (im PR): (1) Tage nur mit Wasser stehen in der Liste, zählen aber nicht als
  erfasste Tage – der Durchschnitt der Kalorien bleibt, wie in Teil 1 entschieden. (2) „Alles“ beginnt mit dem ersten
  Eintrag, auch einem Glas (vorher nur Mahlzeiten) – sonst fehlten frühe Gläser in der Ansicht. (3) Wasser bekommt eigene,
  flachere Balken unter den Kalorien statt einer zweiten Farbe im selben Diagramm – andere Einheit, anderes Ziel.
  (4) Der Einwilligungstext zur Sicherung bleibt in Fassung 1: Wasser gehört zum Tagebuch, B5 nennt es jetzt
  ausdrücklich; Fassung 2 kommt mit dem Gewicht (V5.6) und nennt beides, damit niemand zweimal neu gefragt wird.
- [x] **V5.6 Gewicht und Fortschritt.** Gewicht eintragen (Datum, kg; lb je nach Region), Verlauf als Kurve in der
  Ernährungshistorie neben den Kalorien, mit Export in CSV/JSON. Sind Körperdaten eingetragen (`settings.body`),
  schlägt die App bei deutlicher Änderung vor, das Kalorienziel neu zu berechnen – nur als Vorschlag, nie automatisch.
  Gesundheitsdaten: Datenschutzerklärung (Teil B5 bzw. Abschnitt zur Historie) ergänzen, nur mit Konto auf dem Server.
  Geht das Gewicht mit der Sicherung des Tagebuchs, die Einwilligung dazu in Fassung 2 (`DIARY_CONSENT_VERSION`, Text
  `diaryConsent.what`): Gewicht und Wasser nennen – die App fragt dann einmal neu (vorgemerkt bei V5.5 Teil 3).
  Keine Diät-Versprechen, keine extremen Ziele (Mindestkalorien wie bisher).
  In drei Teilen (aufgeteilt am 01.01.2027, unten): erst Daten, Speicher und Sicherung, dann Eintragen und Kurve,
  zuletzt der Vorschlag fürs Kalorienziel, die Einwilligung in Fassung 2 und die Datenschutzerklärung. – erledigt
  01.01.2027: Alle drei Teile fertig – jedes Wiegen ein Eintrag im Tagebuch (kg oder lb, je Tag ein Wert, CSV und JSON),
  die Karte „⚖️ Gewicht“ im Profil mit Kurve in der Ernährungshistorie, die Einwilligung in Fassung 2 (Gewicht auf dem
  Server nur mit Konto) und der Vorschlag fürs Kalorienziel.
- [x] **V5.6 Teil 1: Gewicht im Tagebuch – Daten, Speicher und Sicherung.** Jedes Wiegen ein Eintrag im Tagebuch
  (`lib/weight.ts`), je Tag ein Wert, kg oder lb in den Einstellungen, Export in CSV und JSON, auf dem Server nur mit Konto
  und der Einwilligung in Fassung 2. In der App noch nicht sichtbar. – erledigt 01.01.2027: Jedes Wiegen ist ein Eintrag
  im Tagebuch (`source: "gewicht"`, Gewicht in kg in `weight`, ohne Nährwerte, Titel „⚖️ 72.5 kg“ für Sicherungsdateien
  und ältere Fassungen; `weightEntry`, `isWeight`; `isMeal` zählt es nicht als Mahlzeit). Gespeichert wird in kg mit
  höchstens zwei Nachkommastellen, 20 bis 400 kg (`readWeightKg`); `parseWeight` liest „72,5“ wie „72.5“ in kg oder lb,
  `formatWeight` zeigt eine Nachkommastelle im Format der Sprache – ein Wert in lb kommt ohne Rundungsfehler zurück
  (geprüft für 45 bis 880 lb). Je Tag ein Wert: `setWeight` (`lib/diary.ts`) ersetzt den Wert eines Tages mit derselben
  Kennung und neuem Zeitpunkt und räumt weitere Werte des Tages mit Löschmarke weg, `removeWeight` löscht ihn;
  `weightOfDay` und `weightSeries` liefern Tag und Verlauf. Im Speicher steht das Gewicht wie die Menge eines Glases als
  elftes Feld der Zeile. Einstellung `weightUnit` (kg oder lb, mit Konto abgeglichen; Vorgabe lb nur auf Geräten aus den
  USA, Liberia und Myanmar, `defaultWeightUnit`). Server: `/api/diary/sync` nimmt „gewicht“ nur mit Konto und der
  Einwilligung „diary“ in Fassung 2 an (`diarySourcesFor`, `WEIGHT_CONSENT_VERSION`; `whileConsented` reicht die geltende
  Einwilligung an den Abgleich), mit 20 bis 400 kg und höchstens zwei Nachkommastellen, sonst 400; `sources` nennt es nur
  dann – sonst wartet es auf dem Gerät (`pendingUploads`), ohne dass der Abgleich ständig neu anfängt. „Meine Daten
  exportieren“, CSV (Spalte „Gewicht (kg)“ bzw. „(lb)“, fünf Sprachen) und JSON-Sicherung nehmen es mit;
  `heldBackByServer` zählt auf Wunsch nur eine Quelle (der Hinweis zum Wasser zählt kein Gewicht). 26 neue App-Tests
  (956) und 4 Server-Tests (784); Web-Rauchtest, `web:account` und Bundles für iOS und Android grün; README. Vorläufige
  Entscheidungen (im PR): (1) Das Gewicht ist ein Eintrag im Tagebuch wie ein Glas Wasser statt einer eigenen Liste –
  Speicher, Sicherung, Abgleich, Löschmarken, Export und Import gibt es damit schon. (2) Je Tag ein Wert: Neu eintragen
  ersetzt den Wert des Tages; zwei Werte am selben Tag entstehen nur auf zwei Geräten ohne Verbindung, dann gilt der
  zuletzt eingetragene. (3) „Nur mit Konto“ und „Fassung 2“ prüft der Server selbst, nicht nur die App – auch eine ältere
  oder fremde App legt kein Gewicht unter einer Geräte-Kennung ab. (4) Statt „lb je nach Region“ eine eigene Einstellung
  mit Vorgabe aus der Region des Geräts: Die Regionen der App (DE, AT, CH, International) kennen die USA nicht.
  (5) 20 bis 400 kg fängt Tippfehler wie 7,25 oder 725 statt 72,5 ab.
- [x] **V5.6 Teil 2: Eintragen und Kurve.** Gewicht für heute oder einen anderen Tag eintragen, ändern und löschen
  (`setWeight`, `removeWeight`) in der gewählten Einheit (`parseWeight`, `formatWeight`; Platz der Karte im Lauf
  entscheiden, z. B. im Profil bei der Ernährungshistorie); Einheit kg oder lb im Profil wählbar (`weightUnit`). Verlauf
  als Kurve in der Ernährungshistorie neben den Kalorien (`weightSeries` für den gewählten Zeitraum), das Gewicht je Tag
  in der Liste zum Blättern. Fünf Sprachen, hell und dunkel, Kontrast, Web-Rauchtest, Screenshots. – erledigt
  01.01.2027: Karte „⚖️ Gewicht“ im Profil über der Ernährungshistorie (`components/WeightCard.tsx`): oben der Tag – heute
  oder mit „‹“ davor, „›“ bis heute, „↩️ Zurück zu heute“ (`stepWeightDay`: nie nach heute, nicht vor 2000; nach
  Mitternacht springt die Karte von selbst auf den neuen Tag) –, „Eingetragen: 72,4 kg“ und das Feld mit dem Wert des
  Tages; „Speichern“ bzw. die Eingabetaste ersetzt ihn (`saveWeight` im Store, `setWeight`), ein Tippfehler meldet den
  Bereich (20 bis 400 kg bzw. 44,1 bis 881,8 lb), unverändert speichert nichts (`weightToSave` – sonst rundete die Anzeige
  72,45 kg auf 72,5), „🗑️ Löschen“ mit Rückfrage (`deleteWeight`), die Einheit als Chips kg und lb (`weightUnit`, mit
  Konto abgeglichen) und der Hinweis, dass das Gewicht vorerst auf dem Gerät bleibt und in den Dateien der Sicherung
  dabei ist. In der Ernährungshistorie gleich unter den Kalorien „⚖️ Gewicht“: zuletzt, die Änderung im Zeitraum
  (`formatWeightChange`, mit echtem Minus), an wie vielen Tagen gewogen und die Kurve – je Balken ein Punkt mit dem Ø der
  Tage mit Gewicht (`weightDays`, `weight` in `HistoryBar`), Achse in ganzen kg bzw. lb mit mindestens 2 kg bzw. 4 lb um
  die Mitte der Werte (`weightAxis`), gezeichnet ohne SVG aus Punkten und gedrehten Strichen (`lib/lineChart.ts`),
  Screenreader hören den Verlauf als Satz; in der Liste je Tag „⚖️ 72,1 kg“, auch an Tagen nur mit Gewicht (`weight` in
  `HistoryDay`). Datenschutzerklärung Abschnitt 2: das Gewicht gehört zum Tagebuch auf dem Gerät (Stand 1. Jänner 2027;
  B5 folgt mit Teil 3). Fünf Sprachen, 19 neue Tests (975); der Web-Rauchtest spielt Eintragen, Tippfehler, Ändern,
  gestern, lb, unverändertes Speichern, Löschen mit Rückfrage, die Historie samt Kurve und Neuladen durch, prüft den
  Kontrast hell und dunkel und dass die Karte bei 390 px nicht zu breit ist; Screenshots; Bundles für iOS und Android
  grün. Nach dem Review (Unter-Agent `sonnet` mit der Rolle `react-reviewer`): unverändertes Speichern, der Tag nach
  Mitternacht, Live-Bereiche als View (auf Android wirkt `aria-live` nur an einer View), Getipptes beim Wechsel von Tag
  oder Einheit verwerfen, Achse um die Mitte, italienische Datumsangaben mit „in data“ statt „il/del“; dazu
  `keyboardShouldPersistTaps="handled"` für alle Bildschirme (`Screen` in `ui.tsx`): Ein Tipp auf „Speichern“ wirkt bei
  offener Tastatur – der Ziffernblock des iPhones hat keine Eingabetaste. Vorläufige Entscheidungen (im PR): (1) Die
  Karte steht im Profil über der Ernährungshistorie, nicht auf „Heute“ – man wiegt sich seltener, als man trinkt, und
  die Kurve steht dort. (2) Der Tag wird mit „‹“ und „›“ gewählt statt mit einem Kalender – geht ohne weiteres Paket in
  Expo Go und im Browser, meist trägt man heute oder gestern ein. (3) Das Gewicht steht in der Historie gleich unter den
  Kalorien, das Wasser darunter. (4) Keine Ziellinie und keine Farben für Zu- oder Abnahme – keine Wertung, keine
  Diät-Versprechen. (5) Die Achse reicht mindestens 2 kg bzw. 4 lb, damit Schwankungen von Tag zu Tag nicht dramatisch
  wirken. (6) Bis Teil 3 sagt die Karte offen, dass das Gewicht auf dem Gerät bleibt.
- [x] **V5.6 Teil 3: Vorschlag, Einwilligung und Datenschutz.** Aufgeteilt am 01.01.2027 in 3a (Einwilligung in
  Fassung 2, Hinweise, Datenschutz) und 3b (Vorschlag fürs Kalorienziel), unten. Danach ist V5.6 fertig. – erledigt
  01.01.2027: 3a und 3b fertig.
- [x] **V5.6 Teil 3a: Einwilligung in Fassung 2, Hinweise und Datenschutz.** Einwilligung in die Sicherung in Fassung 2
  (`DIARY_CONSENT_VERSION`, Text `diaryConsent.what` nennt Wasser und Gewicht; die App fragt einmal neu) und gleich danach
  abgleichen, damit wartendes Gewicht hochgeht; Hinweis im Profil, solange das Gewicht ohne Konto bzw. bis zum Ja auf dem
  Gerät bleibt (`heldBackByServer(…, "gewicht")`); Datenschutzerklärung (Abschnitt 2 und B5: Gewicht als Gesundheitsdatum,
  auf dem Server nur mit Konto), README, `web:account`. – erledigt 01.01.2027: `DIARY_CONSENT_VERSION` 2 – der Text nennt
  getrunkenes Wasser und, nur mit Konto, das Gewicht („Was du isst und wiegst …“), fünf Sprachen. Wer Fassung 1 zugestimmt
  hatte, gilt als „noch nicht gefragt“ und wird einmal neu gefragt (`diaryBackupRenewal`): Die Frage auf „Heute“ und im
  Profil sagt zuerst „🆕 Der Text hat sich geändert …“ und dass „Nein, nur auf diesem Gerät“ die Sicherung ausschaltet und
  der Server sie löscht – im Profil steht „Nein“ dann neben „Abbrechen“, weil es „Sicherung ausschalten“ bis zur Antwort
  nicht gibt; unter 💾 Sicherung „⏸️ Die Sicherung pausiert …“, bis dahin kein Abgleich. Fassung 2 aus dem Konto (anderes
  Gerät) gilt auch hier; Fassung 1 nur im Konto (neues Gerät, nach dem Anmelden) macht die Frage ebenfalls zur
  Erneuerung (`fromServerConsent`), weil es dort schon eine Sicherung gibt. Das Ja gleicht gleich ab (wie bisher), und der
  Server nennt „gewicht“ in `sources` – das wartende Gewicht geht im selben Abgleich hoch. Die Karte „⚖️ Gewicht“ sagt, wo
  es liegt (`weightBackup` in `lib/weight.ts`: ohne Server, ohne Konto, bis zum Ja, wartend bei einem älteren Server,
  gesichert mit dem Konto), dazu „In den Dateien … unter 💾 Sicherung ist es dabei“; unter 💾 Sicherung bei
  eingeschalteter Sicherung eine Zeile, solange Gewicht wartet (`diarySync.weightWaiting`). Datenschutzerklärung B5:
  der Wert in kg (nur mit Konto), Herkunft „Gewicht“, ein eigener Absatz (Gesundheitsdatum, nur mit Konto und der Fassung,
  die es nennt, ohne Konto auf dem Gerät; bei einem geänderten Text fragt FoodTracker neu, „Nein“ schaltet aus und
  löscht), Rechtsgrundlage „was du isst und wiegst“; im Entwurf `docs/recht/datenschutz.md` auch Abschnitt 2 mit dem
  Gewicht (fehlte seit Teil 2, jetzt mit Test). 14 neue App-Tests (989), Server unverändert (784); Web-Rauchtest (ohne
  Server „📱 Dein Gewicht bleibt auf diesem Gerät.“), `web:account` (Gewicht ohne Konto bleibt auf dem Gerät ohne
  Anfragen in Schleife, Konto mit Fassung 1: neue Frage samt „Nein“ im Profil, kein Abgleich bis dahin, danach Mahlzeit
  und Gewicht im Konto; Gewicht mit Konto im Konto und im frischen Browser) und Bundles für iOS und Android grün; README.
  Nach dem Review (Unter-Agent `sonnet`): „Nein“ im Profil bei der Erneuerung, Fassung 1 nur im Konto als Erneuerung,
  der Hinweis zu wartendem Gewicht behauptet nicht mehr fest einen älteren Server (gleich nach dem Ja wartet es kurz),
  „pueden“/„possono“ und „également“ in den Texten. Vorläufige Entscheidungen (im PR): (1) Alle mit Fassung 1 werden
  einmal neu gefragt, auch ohne Konto, wo das Gewicht gar nicht auf den Server geht – ein Text und eine Fassung für alle;
  bis zur Antwort pausiert die Sicherung, statt Mahlzeiten unter der alten Fassung weiterzuschicken. (2) „Nein“ bei der
  neuen Frage schaltet wie bisher die ganze Sicherung aus und löscht sie – die Frage sagt das vorher; eine Sicherung ohne
  Gewicht gibt es nicht (Idee unten). (3) Der Hinweis steht immer in der Karte „⚖️ Gewicht“ und zusätzlich unter
  💾 Sicherung, solange Gewicht wartet. (4) Kein eigener „Anmelden“-Knopf in der Karte – der Hinweis nennt den Knopf oben im
  Profil.
- [x] **V5.6 Teil 3b: Vorschlag fürs Kalorienziel.** Sind Körperdaten eingetragen (`settings.body`), bei deutlicher
  Änderung gegenüber dem Gewicht im Fragebogen vorschlagen, das Kalorienziel neu zu berechnen (`dailyKcal`) – nur als
  Vorschlag mit Knopf, nie automatisch, keine Diät-Versprechen, Mindestkalorien wie bisher (der Plan rechnet damit erst
  beim nächsten „Neu planen“ – das sagen). Logik in `lib/` mit Tests, fünf Sprachen, hell und dunkel, Web-Rauchtest,
  README. Danach ist V5.6 fertig. – erledigt 01.01.2027: In der Karte „⚖️ Gewicht“ unter dem Feld „💡 Kalorienziel neu
  berechnen?“ (`KcalSuggestionBox` in `components/WeightCard.tsx`, Logik in `lib/profile.ts`). Gewicht zurzeit ist der Ø
  der Tage mit Gewicht in der Woche bis zum letzten Wiegen (`recentWeight`; letztes Wiegen höchstens 14 Tage alt, Werte nach
  heute zählen nicht). „Deutlich“: mindestens 2 kg und 3 % des Gewichts im Fragebogen, und das mit dem Gewicht in ganzen kg
  neu berechnete Ziel (`dailyKcal`, nie unter 1200 kcal) ist ein anderes als das geltende (`kcalSuggestion`). Der Text nennt
  das Gewicht zurzeit, das im Fragebogen und das neue in kg oder lb wie die Karte (`kcalSuggestionTexts`) und beide Ziele,
  mit Plan dazu „Für deinen Plan gilt das erst ab dem nächsten „Neu planen““. „Auf … kcal anpassen“ schreibt das Gewicht in
  ganzen kg in den Fragebogen und das Ziel in die Einstellungen (`acceptKcalSuggestion`, mit Konto abgeglichen); „Heute“
  rechnet sofort damit, der Plan bleibt. Danach eine Zeile mit „↩️ Rückgängig“, nur solange Fragebogen und Ziel so sind
  (`kcalBox`, `sameBody`). „Nein, danke“ merkt sich beide Gewichte nur auf dem Gerät (`kcalDismissal` im Store,
  `readKcalDismissal`) – nicht in den Einstellungen, weil die mit dem Konto abgeglichen werden und das Gewicht aus dem
  Tagebuch nur mit Konto und Einwilligung in Fassung 2 auf den Server geht; ein neuer Vorschlag kommt, sobald sich das
  Gewicht im Fragebogen ändert oder das Gewicht zurzeit noch einmal deutlich vom Wert beim Ablehnen abweicht, auch ohne
  das Profil zu verlassen. Datenschutzerklärung Abschnitt 2 (und der Entwurf in `docs/recht`) nennt das „Nein, danke“ als
  Angabe auf dem Gerät. Fünf Sprachen, 27 neue App-Tests (1016), Server unverändert (784); der Web-Rauchtest spielt kleine
  Änderung, Vorschlag, „Nein, danke“ mit „Rückgängig“, weitere kleine und deutliche Änderung, Neuladen, Plan, lb, Annehmen,
  „Rückgängig“ und „Heute“ durch, mit Kontrast hell und dunkel; Bundles für iOS und Android grün; README. Nach dem Review
  (Unter-Agent `sonnet` mit der Rolle `react-reviewer`): Ein neuer Vorschlag verdrängt die Zeile zu „Nein, danke“ (vorher
  blieb sie bis zum Verlassen des Profils stehen), die Zeile verschwindet auch bei geändertem Fragebogen, und der Text sagt
  „Auf diesem Gerät fragt FoodTracker erst wieder …“. Vorläufige Entscheidungen (im PR): (1) Der Vorschlag steht in der
  Karte „⚖️ Gewicht“ unter dem Feld, wo man gerade gewogen hat, nicht auf „Heute“. (2) Ø der Woche statt des letzten
  Werts, damit eine einzelne Schwankung nichts auslöst; 2 kg und 3 % als Schwelle. (3) Der Knopf schreibt ganze kg in den
  Fragebogen wie dessen Eingabe. (4) „Nein, danke“ nur auf dem Gerät (Datenschutz, siehe oben); auf einem zweiten Gerät
  kann der Vorschlag deshalb noch einmal kommen. (5) Der Hinweis auf „Neu planen“ nur, wenn es einen Plan gibt.
- [x] **V5.7 Erinnerungen.** Lokale Benachrichtigungen (`expo-notifications`; vorher in der Expo-Doku prüfen, was in
  Expo Go auf iPhone und Android geht – lokale Benachrichtigungen ja, Push von außen nicht –, und im Browser ehrlich
  „nur in der App“): Mahlzeiten abhaken (Uhrzeiten je Mahlzeit), Einkaufen (Wochentag und Uhrzeit), Vorrat läuft
  morgen ab, Wasser (optional). Alles standardmäßig aus, im Profil einzeln einschaltbar, Erlaubnis erst beim Einschalten
  erfragen.
  In drei Teilen (aufgeteilt am 01.01.2027, unten): erst die Logik, dann Einschalten im Profil und Planen beim
  Betriebssystem, zuletzt das Tippen auf die Benachrichtigung, Datenschutz und Feinschliff. Geprüft in der Expo-Doku zu
  SDK 58 (01.01.2027): `expo-notifications` (empfohlen ~58.1.12) plant lokale Benachrichtigungen auch in Expo Go auf
  iPhone und Android; Push von außen geht in Expo Go auf Android seit SDK 53 nicht (brauchen wir nicht). Nur Android und
  iOS, nicht im Browser. Android 13 fragt erst nach der Erlaubnis, wenn es einen Kanal gibt (`setNotificationChannelAsync`
  vorher); auf die Minute genau bräuchte Android `SCHEDULE_EXACT_ALARM` – ohne kommt eine Erinnerung vielleicht ein paar
  Minuten später, das reicht. iOS behält nur die nächsten 64 geplanten Benachrichtigungen einer App. – erledigt
  02.01.2027: Alle drei Teile fertig – Erinnerungen an Mahlzeiten (mit dem Gericht aus dem Plan), Einkaufen, Vorrat und
  Wasser, einzeln im Profil einschaltbar und nur lokal auf dem Handy geplant; ein Tipp darauf öffnet „Heute“, die
  Einkaufsliste bzw. den Vorrat; Abschnitt 2 der Datenschutzerklärung nennt sie.
- [x] **V5.7 Teil 1: Logik in `lib/reminders.ts`.** Einstellungen (alles aus), was die App für die nächsten Tage plant,
  Texte der Benachrichtigungen in fünf Sprachen; in der App noch nicht sichtbar. – erledigt 01.01.2027: `ReminderSettings`
  mit dem Standard „alles aus“ und Uhrzeiten, die beim Einschalten schon passen (Frühstück 8:00, Mittagessen 12:30,
  Abendessen 18:30, Einkaufen Samstag 10:00, Vorrat 18:00 am Vortag, Wasser 9–19 Uhr alle 2 Stunden; Abstände 2, 3 oder 4
  Stunden); `readReminders` nimmt für Unlesbares je Angabe den Standard. Im Store als `reminders` mit `setReminders`, nur
  auf diesem Gerät (kein Abgleich). `plannedReminders` plant heute und die sechs Tage danach, nur was nach der laufenden
  Minute kommt, nach Zeitpunkt geordnet und höchstens 60 (iOS behält 64, der Rest bleibt z. B. für Timer): Mahlzeiten mit
  dem Gericht aus dem Plan („Linsen-Bolognese – schon gegessen? Auf „Heute“ hakst du es ab.“, Reste als „Reste von …“),
  nichts für Gegessenes und Entferntes; ohne Gericht an dem Platz bzw. ohne Plan die Bitte ums Eintragen, außer in den
  zwei Stunden davor steht schon eine Mahlzeit im Tagebuch. Wasser zu den Uhrzeiten von–bis, nicht mehr nach dem
  Tagesziel und nicht, wenn in der Stunde davor ein Glas dazukam. Vorrat am Vortag seines letzten Tages (Einkauf plus
  Haltbarkeit – der Tag, an dem der Vorrat „heute verbrauchen“ zeigt) mit bis zu drei Namen („Joghurt, Milch und 2
  weitere halten nur noch bis morgen.“). Einkaufen am gewählten Wochentag. Feste Kennungen
  (`ft-reminder-meal-2027-01-02-lunch`) zum Abgleich mit dem Geplanten, je Erinnerung der Bildschirm für den Tipp (`/`,
  `/shopping`, `/pantry`). Texte in fünf Sprachen, 20 neue Tests (1036), Server unverändert (784). Vorläufige
  Entscheidungen (im PR): (1) Einzelne Termine für die nächsten sieben Tage statt täglich wiederkehrender – so nennt die
  Erinnerung das Gericht, fällt für Gegessenes weg und hört nach dem Tagesziel auf; dafür pausieren die Erinnerungen, wenn
  man die App eine Woche nicht öffnet (das sagt die Karte in Teil 2). (2) Die Einstellungen gelten nur für dieses Gerät.
  (3) Wasser höchstens alle 2 Stunden. (4) Einkaufen ohne Zahl der offenen Einträge – welche Woche der Liste gemeint ist,
  hängt vom Einkaufstag ab; der Text stimmt immer. (5) Ohne geplantes Gericht bittet die Erinnerung ums Eintragen.
- [x] **V5.7 Teil 2: Einschalten im Profil und Planen beim Betriebssystem.** `npx expo install expo-notifications` (in
  `app.config.js` das Plugin mit `enableRemoteNotifications: false`, nur lokale), Karte „🔔 Erinnerungen“ im Profil: je
  Erinnerung ein Schalter und ihre Uhrzeiten (je Mahlzeit, Einkaufen mit Wochentag, Vorrat am Vortag, Wasser von–bis mit
  Abstand), Erlaubnis erst beim ersten Einschalten (Android: vorher den Kanal anlegen); abgelehnt → Hinweis mit
  „Einstellungen öffnen“, der Schalter bleibt aus; im Browser ehrlich „Erinnerungen gibt es nur in der App auf dem Handy“.
  Planen: `plannedReminders` mit dem Geplanten vergleichen (Kennung, Zeitpunkt, Text) und nur Geändertes absagen bzw.
  neu planen (`DATE`-Auslöser), beim Start, wenn die App wieder nach vorn kommt und wenn sich Plan, Gegessenes, Vorrat,
  Tagebuch, Sprache oder Einstellungen ändern (entprellt). Ein Satz in der Karte: Die App plant jeweils für die nächsten
  Tage, eine Woche nicht geöffnet, pausieren die Erinnerungen. Fünf Sprachen, hell und dunkel, Web-Rauchtest. – erledigt
  01.01.2027: `expo-notifications` ~58.1.12 mit `npx expo install` (Fassung vom 16.12.2026, also über zwei Wochen alt), das
  Plugin mit `enableRemoteNotifications: false` in `app.json` bei den anderen Plugins (ohne Push-Berechtigung für iOS).
  Karte „🔔 Erinnerungen“ unter der Karte „⚖️ Gewicht“ (`components/ReminderCard.tsx`): je Mahlzeit ein Schalter mit
  Uhrzeit in Viertelstunden, Einkaufen mit Wochentag (Mo–So in der Sprache der App) und Uhrzeit, Vorrat mit Uhrzeit,
  Wasser mit von–bis in ganzen Stunden (mindestens eine Stunde dazwischen) und „alle 2/3/4 Std.“; Uhrzeiten im Format der
  Sprache (Englisch mit AM/PM), „－“/„＋“ am Rand des Tages gesperrt, auf dem iPhone sagt VoiceOver die neue Uhrzeit an.
  Die Erlaubnis erst beim ersten Einschalten (Android legt vorher den Kanal „Erinnerungen“ an); abgelehnt bleibt der
  Schalter aus, der Hinweis mit „Einstellungen öffnen“ steht beim getippten Schalter und wird angesagt; sind Erinnerungen
  an, die Erlaubnis aber weg, steht oben „Einstellungen öffnen“ bzw. „Benachrichtigungen erlauben“; nach der Rückkehr aus
  den Einstellungen prüft die Karte neu. Darunter „Als Nächstes: morgen um 08:00 – 🍽️ Frühstück“ und der Satz zur Woche;
  im Browser nur „Erinnerungen gibt es nur in der App auf dem Handy.“. Planen (`lib/useReminders.ts`, im Wurzel-Layout):
  beim Start, bei der Rückkehr in die App und 1,5 s nach jeder Änderung, auf dem Weg in den Hintergrund sofort;
  `reminderChanges` (`lib/reminderSchedule.ts`) vergleicht Kennung und Fingerabdruck (Tag, Uhrzeit, Zeitpunkt, Bildschirm,
  Titel und Text stehen in den Daten der Benachrichtigung) und sagt nur Geändertes ab bzw. plant es mit `DATE` neu;
  Fälliges, das Android noch nicht gezeigt hat, bleibt bis zu einer Stunde stehen, nach einem Wechsel der Zeitzone wird
  neu geplant, andere Benachrichtigungen bleiben unberührt. expo-notifications lädt erst, wenn etwas eingeschaltet ist
  oder noch etwas geplant sein könnte (`foodtracker/reminders/v1`, damit Ausschalten auch nach einem Neustart absagt).
  Fünf Sprachen, 20 neue App-Tests (1056), Server unverändert (784); Web-Rauchtest „Erinnerungen im Browser“ mit Kontrast
  hell und dunkel; Bundles für iOS und Android grün; README. Nach dem Review (Unter-Agent `sonnet` mit der Rolle
  `react-reviewer`): Hinweis beim getippten Schalter statt oben in der Karte, neue Prüfung auch nach dem Ablehnen, Ansage
  für VoiceOver, Android meldet eine nie gestellte Frage nicht mehr als „abgelehnt“, Ausschalten sagt auch nach schnellem
  Beenden der App ab, gerade Fälliges bleibt stehen; der Tipp auf die Benachrichtigung bleibt Teil 3. Danach die Texte
  auf Deutsch und Englisch geprüft (Skill `unslop`): „die Erinnerung“ statt eines unklaren „sie“. Vorläufige
  Entscheidungen (im PR): (1) Schalter als Chips wie im übrigen Profil, kein neuer Baustein. (2) Uhrzeiten mit „－“/„＋“ in
  Viertelstunden (Wasser in Stunden) statt eines Uhrzeit-Wählers – ohne neues Paket und gut mit dem Screenreader. (3)
  Android-Kanal mit Wichtigkeit „Standard“ (mit Ton in der Leiste, ohne Einblenden über anderen Apps); ohne genaue Wecker
  (`SCHEDULE_EXACT_ALARM`) kann eine Erinnerung ein paar Minuten später kommen. (4) Bei offener App erscheinen die
  Benachrichtigungen wie sonst auch (Standard von expo-notifications). (5) Das Plugin steht in `app.json` statt in
  `app.config.js`, wie alle anderen.
- [x] **V5.7 Teil 3: Tippen, Datenschutz und Feinschliff.** Ein Tipp auf die Benachrichtigung öffnet „Heute“, die
  Einkaufsliste bzw. den Vorrat (auch wenn die App geschlossen war); Datenschutzerklärung Abschnitt 2 (Erinnerungen plant
  das Gerät, nichts geht an einen Server oder Push-Dienst); README; Screenshots; dann prüfen, ob der Kochmodus zum
  Timer-Ende eine Benachrichtigung planen kann (Idee „Kochmodus: Timer bei gesperrtem Handy“). – erledigt 02.01.2027:
  `useReminderTaps` (im Wurzel-Layout neben dem Planen) nimmt den Tipp, mit dem die App gestartet wurde
  (`getLastNotificationResponse`, laut Expo-Doku zu SDK 58 synchron), und danach jeden weiteren
  (`addNotificationResponseReceivedListener`); ein erledigter Tipp wird vergessen (`clearLastNotificationResponse`).
  `reminderTapTarget` (`lib/reminderSchedule.ts`) nimmt nur den Tipp selbst (`DEFAULT_ACTION_IDENTIFIER`), nur Kennungen
  `ft-reminder-…` und nur „/“, „/shopping“ oder „/pantry“ aus den Daten der Benachrichtigung; `reminderTapHandler` öffnet
  denselben Tipp (Kennung und Zeitpunkt) nur einmal. Hin geht es mit `router.dismissTo`: Rezept, Kochmodus und Profil
  schließen sich, der Tab wechselt – im Browser-Build aus Tab, Bildschirm darüber und Fenster geprüft (eine Tab-Leiste,
  keine Fehler). Den letzten Tipp öffnet die App nur beim Start und nur, wenn Erinnerungen geplant sein konnten
  (`foodtracker/reminders/v1`), sonst beobachtet sie ab dem ersten Einschalten; danach bis zum Beenden der App.
  Datenschutzerklärung Abschnitt 2 mit den Erinnerungen (Stand 2. Jänner 2027, Entwurf gleich, Test), README, Screenshots
  in `reports/screens/2027-01-02/` (die Karte im Browser und die neue Zeile hell und dunkel; die Karte am Handy und der
  Tipp selbst lassen sich aus der Cloud nicht aufnehmen). 8 neue App-Tests (1064), Server unverändert (784), Bundles für
  iOS und Android grün, Web-Export und Web-Rauchtest grün. Nach dem Review (Unter-Agent `sonnet` mit der Rolle
  `react-reviewer`): ein alter Tipp öffnet nach späterem Einschalten nichts mehr, und Bildschirme mit Eingaben bleiben
  offen. Der Timer im Kochmodus kann zum Ende eine Benachrichtigung planen – das Ergebnis steht bei der Idee
  „Kochmodus: Timer bei gesperrtem Handy“; umgesetzt wird es nicht jetzt, weil Ideen nach Benjamins Reihenfolge erst
  nach Vorrang 7 kommen. Vorläufige Entscheidungen (im PR): (1) `dismissTo` statt `push` – der Tipp führt zum Tab wie
  „Auf die Liste“ bei den Resten, statt eine zweite Tab-Leiste über den offenen Bildschirm zu legen. (2) Rezept-Editor,
  Import, Fragebogen, Anmeldung und Kontakt bleiben offen (`keepOpenOnTap`), weil dort ungespeicherte Eingaben ohne
  Rückfrage verloren gingen; die App kommt dann nur nach vorn. (3) Der Kochmodus schließt sich wie ein Rezept – die Timer
  laufen weiter. (4) Nach dem Ausschalten aller Erinnerungen öffnet ein Tipp auf eine alte, schon gezeigte Benachrichtigung
  nur die App.
- [ ] **V5.8 Haushalt teilen.** Mehrere Konten teilen Plan, Einkaufsliste und Vorrat (Tagebuch, Gewicht und
  Essgewohnheiten bleiben persönlich). Einladen per Link oder Code (Ablauf nach z. B. 7 Tagen, einmal verwendbar),
  Mitglieder sehen und entfernen, Haushalt verlassen; beim Beitreten fragen, ob die eigenen Planungsdaten übernommen oder
  ersetzt werden. Gleichzeitige Änderungen sauber zusammenführen (abgehakte Einträge auf der Einkaufsliste dürfen nicht
  verloren gehen). Server: Tabellen und Migration, Rechte je Mitglied, Grenzen aus Aufgabe 19 je Haushalt, Datenexport und
  Kontolöschung berücksichtigen, Datenschutzerklärung ergänzen. Mit Tests und `web:e2e` mit zwei Konten. Passt zu V4.3:
  Gäste zählen nur für einen Tag, ein Haushalt dauerhaft (`settings.people` kann dann aus der Mitgliederzahl kommen).
  In fünf Teilen (aufgeteilt am 02.01.2027, unten): erst die Mitgliedschaft im Server, dann das Teilen im Abgleich des
  Servers, dann der Haushalt im Profil der App, dann der Abgleich der App über den Haushalt, zuletzt der Ende-zu-Ende-Test
  mit zwei Konten und Feinschliff.
- [x] **V5.8 Teil 1: Server – Haushalt, Einladungen und Mitglieder.** Tabellen und Migration; anlegen, per Code einladen
  (7 Tage, einmal verwendbar), beitreten, Mitglieder sehen und entfernen, Verwaltung übergeben, verlassen; Rechte je
  Mitglied, Grenzen, Kontolöschung, Widerruf und Datenexport – noch ohne geteilte Daten. – erledigt 02.01.2027:
  `src/household/store.ts` mit Migration 11 (`households`; `household_members` mit dem Konto als Schlüssel, also höchstens
  ein Haushalt je Konto; `household_invites` nur mit der SHA-256-Prüfsumme des Codes). Verwaltung („owner“) und Mitglieder
  („member“): Alle sehen Anzeigename, Rolle und seit wann die anderen dabei sind (keine E-Mail-Adressen) und können gehen;
  nur die Verwaltung lädt ein, sieht und zieht offene Einladungen zurück, entfernt Mitglieder und übergibt die
  Verwaltung. Codes mit 10 Zeichen ohne I, O, 0 und 1 („ABCDE-FGHJK“, rund 50 Bit Zufall), 7 Tage gültig, einmal
  verwendbar, höchstens 5 offen und 10 Mitglieder je Haushalt; scheitert das Beitreten (schon in einem Haushalt, voll),
  gilt der Code weiter. Geht die Verwaltung, übernimmt, wer am längsten dabei ist; geht das letzte Mitglied, ist der
  Haushalt samt Einladungen weg. Schnittstelle `GET` und `POST /api/household`, `POST /api/household/invites`, `DELETE
  /api/household/invites/:id`, `POST /api/household/join` (`{ code, mode }` mit `bring` oder `replace`, wirkt ab Teil 2),
  `DELETE` und `PATCH /api/household/members/:id`, `POST /api/household/leave`; `/api/health` nennt die Grenzen.
  Anlegen und Beitreten nur mit Einwilligung in den Abgleich, auch wenn ein Widerruf mitten hineinfällt; Widerruf und
  „Konto löschen“ nehmen das Konto aus dem Haushalt, der Datenexport nennt die eigene Mitgliedschaft; falsche Codes bremst
  der Server je Konto (10 in 15 Minuten) und je Adresse. 45 neue Server-Tests (829, SQLite und pg-mem), App unverändert
  (1064); README. Nach dem Review (Unter-Agent `sonnet` mit der Rolle `security-reviewer`): Entfernen zieht alle offenen
  Einladungen zurück, ein Widerruf mitten im Beitreten bzw. Anlegen lässt niemanden ohne Einwilligung im Haushalt,
  „Konto löschen“ verlässt den Haushalt erst nach dem Löschen der Einwilligungen. Vorläufige Entscheidungen (im PR): (1)
  Nur die Verwaltung lädt ein und entfernt – eine Person behält den Überblick und kann die Verwaltung übergeben. (2)
  Höchstens 10 Mitglieder und 5 offene Einladungen je Haushalt. (3) Den Code gibt es nur einmal (der Server kennt nur die
  Prüfsumme); ist er verloren, einfach neu einladen. (4) Entfernen zieht alle offenen Einladungen zurück, auch die für
  andere – die bekommen eine neue. (5) Ein Haushalt nur mit Einwilligung in den Abgleich; ein Widerruf heißt, den Haushalt
  zu verlassen. (6) Der Datenexport nennt die eigene Mitgliedschaft und die Zahl der Mitglieder, nicht die anderen Konten.
- [x] **V5.8 Teil 2: Server – Plan, Einkaufsliste und Vorrat über den Haushalt.** `POST /api/sync` legt für Mitglieder die
  Arten `plan` (mit den Häkchen der Einkaufsliste), `pantry` und `extras` unter `household:<ID>` ab, die übrigen bleiben
  beim Konto (auch der Verlauf vergangener Plan-Tage: jedes Gerät trägt die Tage des gemeinsamen Plans wie bisher selbst
  ein); die Antwort nennt je Art den Besitzer, damit die App merkt, wenn er wechselt. Beim Anlegen kommen die Daten des
  Kontos in den Haushalt, beim Beitreten je nach `mode` dazu (die neuere Fassung gewinnt) oder gar nicht; wer geht bzw.
  entfernt wird, bekommt eine Kopie des Stands ins Konto; das letzte Mitglied löscht die Daten des Haushalts. Austritt und
  Entfernen wirken sofort (die nächste Anfrage landet wieder beim Konto). Grenzen je Haushalt statt je Konto, Datenexport
  (der gemeinsame Stand als eigener Abschnitt), Tests. – erledigt 02.01.2027: `src/sync/household.ts` und `POST
  /api/sync`: Für Mitglieder liegen `plan`, `pantry` und `extras` unter `household:<ID>`; den Haushalt liest der Server bei
  jeder Anfrage aus der Mitgliedschaft (`HouseholdStore.idOf`), nie aus der Anfrage. Die Antwort nennt ihn in `owners`;
  die App schickt ab Teil 4 `households: true` und je Art `owner` mit – weicht `owner` ab (eine Revision ohne gehört zum
  Konto), übernimmt der Server nichts und schickt den Stand von vorn; ohne `households` bleiben diese Arten bei
  Mitgliedern auf dem Gerät. Anlegen bringt die Daten des Kontos mit; „mitnehmen“ führt zusammen (der neuere Plan gilt
  samt Häkchen, die des anderen bekommen Löschmarken; derselbe Vorratsposten zählt zusammen; „Zusätzlich“ je Rezept die
  größere Menge, abgehakt nur, wenn beide es waren; keine Löschmarken aus dem Konto); „ersetzen“ lässt den Haushalt, wie
  er ist; beim Konto bleibt nichts liegen (mit Revisionsgrenze). Gehen und Entfernen: Kopie ins Konto; Widerruf und
  „Konto löschen“: keine, das letzte Mitglied löscht die Daten des Haushalts. Grenzen je Haushalt (`413 sync_full` beim
  Beitreten), Export unter `household.shared`. 42 neue Server-Tests (871, SQLite und pg-mem), App unverändert (1064);
  README. Nach dem Review (Unter-Agent `sonnet` mit der Rolle `security-reviewer`): erst sperren, dann lesen; eine
  Revision ohne Besitzer gehört zum Konto; Widerruf und „Konto löschen“ nehmen das Konto zuerst aus dem Haushalt und
  löschen danach (sonst konnte ein gleichzeitiges Entfernen eine Kopie hinterlassen); die unveränderte Kopie vom Gehen
  zählt beim erneuten Mitnehmen nicht doppelt. Vorläufige Entscheidungen (im PR): (1) Derselbe Vorratsposten (gleiche
  Zutat, gleicher Tag) zählt beim Mitnehmen zusammen, statt dass der neuere gewinnt – es sind zwei Packungen. (2) Was
  man selbst gelöscht hat, löscht beim Mitnehmen nichts im Haushalt. (3) Nach dem Beitreten liegen Plan, Vorrat und
  „Zusätzlich“ nicht noch einmal beim Konto. (4) Was jemand beigetragen hat, bleibt beim Gehen, beim Widerruf und beim
  Löschen des Kontos beim Haushalt – die anderen nutzen es weiter. (5) Ältere Apps gleichen bei Mitgliedern Plan, Vorrat
  und „Zusätzlich“ gar nicht ab, statt die Revisionen von Konto und Haushalt zu vermischen.
- [x] **V5.8 Teil 3: App – Haushalt im Profil.** Karte „🏠 Haushalt“ (nur mit Konto und einem Server, der Haushalte
  kennt): anlegen, Einladung mit Code und Link zum Teilen, beitreten mit Code oder Link samt Frage „mitnehmen oder
  ersetzen“, Mitglieder sehen, entfernen und Verwaltung übergeben mit Rückfrage, verlassen; vorher die Einwilligung in den
  Abgleich. Fünf Sprachen, hell und dunkel, Datenschutzerklärung (wer was sieht, was beim Gehen bleibt), Web-Rauchtest.
  Aus Teil 2 für die Datenschutzerklärung: Beiträge bleiben beim Haushalt, wer geht oder entfernt wird, bekommt eine Kopie
  (beim Widerruf und beim Löschen des Kontos nicht), mit „ersetzen“ sind die eigenen Planungsdaten auf dem Server weg, der
  Export nennt den gemeinsamen Stand; beim Beitreten mit „mitnehmen“ bei `413 sync_full` auf „ersetzen“ hinweisen.
  In zwei Teilen (aufgeteilt am 02.01.2027, unten): erst die Karte mit allem außer dem Link, dann Link zum Beitreten und
  Datenschutzerklärung. – erledigt 02.01.2027: Beide Teile fertig – Karte „🏠 Haushalt“ im Profil samt Link zum Beitreten
  und Abschnitt B8 der Datenschutzerklärung. Für V5.8 fehlen noch Teil 4 und 5 (unten).
- [x] **V5.8 Teil 3a: App – Karte „🏠 Haushalt“ im Profil.** Anlegen, einladen (Code zum Teilen und Kopieren, offene
  Einladungen zurückziehen), mit Code beitreten samt „mitnehmen oder ersetzen“ (413-Hinweis), Mitglieder sehen, entfernen
  und Verwaltung übergeben mit Rückfrage, verlassen; vorher die Einwilligung in den Abgleich. Fünf Sprachen, hell und
  dunkel, Web-Rauchtest. – erledigt 02.01.2027: `lib/household.ts` (Grenzen aus `/api/health`, wann die Karte was zeigt,
  Antworten des Servers – unlesbare nie als „kein Haushalt“ –, Einladungscode auch klein, mit Leerzeichen, im Link oder in
  der ganzen geteilten Einladung, wer was bei wem darf, wer beim Gehen die Verwaltung übernimmt, eigene Meldungen) und
  `components/HouseholdCard.tsx` im Profil unter „Konto verwalten“: ohne Einwilligung der Hinweis und „Abgleich
  einschalten“ (steht die Frage schon oben, kein zweiter Knopf); ohne Haushalt „🏠 Haushalt anlegen“ und „🔑 Mit Code
  beitreten“ (Chips „Mitnehmen“/„Ersetzen“ mit je einem Satz, was geschieht, vorgewählt „Mitnehmen“); im Haushalt die
  Mitglieder mit „(du)“, „Verwaltung“ und „Dabei seit“, für die Verwaltung je Mitglied „Verwaltung übergeben“ und
  „Entfernen“ (Rückfrage nennt die Kopie bzw. die neue Rolle), „＋ Jemanden einladen“ (Code groß, nur jetzt zu sehen,
  „📤 Einladung teilen“ über das Teilen-Menü, im Browser ohne Menü in die Zwischenablage, „📋 Code kopieren“), offene
  Einladungen mit „Zurückziehen“; „Haushalt verlassen“ mit Rückfrage je nach Fall (Kopie ins Konto, wer übernimmt bzw.
  dass der Haushalt gelöscht wird). Fehler des Servers in fünf Sprachen (`errors.household_*`, `sync_full`). 24 neue
  Tests (1088 in der App), Server unverändert (871); neuer Rauchtest `npm run web:household` (echter Server, zwei Konten,
  hell und dunkel mit Kontrast; `contrastScan` dafür aus `web-smoke.cjs` in `scripts/contrast-scan.cjs`); README. Nach dem
  Review (Unter-Agent `sonnet` mit der Rolle `react-reviewer`): eine Aktion nach der anderen auch über Rückfragen hinweg,
  ältere Antworten beim Laden überschreiben nichts Neueres, der Code einer Einladung verschwindet, sobald sie nicht mehr
  offen ist, nach „voll“ neu laden, Meldungen auf dem iPhone für VoiceOver ansagen. Prüfung der Texte (unslop): Deutsch
  unverändert, auf Englisch „Choose “Replace” instead“. Bundles für iOS und Android gebaut. Vorläufige Entscheidungen (im
  PR): (1) „Mitnehmen“ ist vorgewählt – dabei geht nichts verloren. (2) Keine neue Fassung der Einwilligung in den Abgleich: Geteilt
  wird erst, wenn man selbst einen Haushalt anlegt oder beitritt, und die Karte sagt vorher, was die anderen sehen. (3)
  Bis Teil 4 gleicht die App bei Mitgliedern Plan, Einkaufsliste und Vorrat nicht ab (der Server stellt sie für ältere
  Apps zurück) – auf dem Gerät bleibt alles.
- [x] **V5.8 Teil 3b: Link zum Beitreten und Datenschutzerklärung.** Die geteilte Einladung bekommt einen Link
  (`…/household?code=…`; in der Web-Version die eigene Adresse, in der App `Linking.createURL`, in Expo Go nur im selben
  WLAN), der Link öffnet die Karte mit eingetragenem Code (ohne Konto erst „Anmelden oder registrieren“). Datenschutzerklärung:
  wer was sieht (Name, keine E-Mail-Adresse), was beim Gehen bleibt, „ersetzen“, Export – die Hinweise aus Teil 2 oben.
  Web-Rauchtest, Screenshots. – erledigt 02.01.2027: `lib/household.ts` (`webInviteLink`: eigene Adresse samt Unterpfad aus
  `process.env.EXPO_BASE_URL`; `inviteFromLink`: aus dem geöffneten Link nur ein echter Code – klein und mit Leerzeichen
  ja, Text oder ein Link im Link nein –, sonst meldet die Seite es; `joinLinkView`: erst geladen, dann Server, ob er
  Haushalte kennt, dann Konto) und die neue Seite `app/household.tsx` unter `/household?code=…`: „🔑 Einladung in einen
  Haushalt“; ohne Server „Bald verfügbar“; den Server prüft sie mit bis zu einer Minute Geduld (`probeServer`,
  Gratis-Server schlafen) und bietet sonst „Noch einmal versuchen“; ohne Konto „Anmelden oder registrieren“ (die
  Anmeldung kehrt auf die Seite zurück); sonst die Frage nach dem Abgleich und die Karte mit offenem, ausgefülltem Feld –
  beitreten tippt man selbst. Wer schon in einem Haushalt ist, liest „vielleicht genau in dem aus dem Link“; „Weiter zu
  FoodTracker“ führt ohne Verlauf zur Startseite. Die geteilte Einladung nennt den Link (Web-Version: eigene Adresse; App:
  `Linking.createURL` – `foodtracker://household?code=…`, in Expo Go `exp://<Laptop>:8081/--/household?code=…`, nur im
  selben WLAN) und weiter den Code. Datenschutzerklärung B8 „Haushalt (mit Konto)“ und eine Zeile in „Kurz gesagt“ (App
  und `docs/recht/datenschutz.md`): was geteilt wird und was beim Konto bleibt, wer was sieht (Name, Rolle, seit wann –
  keine E-Mail-Adressen), Einladung (Prüfsumme, 7 Tage, eine Person, der Link nur mit dem Code), „Mitnehmen“ und
  „Ersetzen“, Gehen, Entfernen, Widerruf und „Konto löschen“, Rechtsgrundlage, Speicherdauer, Export. Fünf Sprachen, 20
  neue Tests (1108 in der App), Server unverändert (871); `web:household` spielt einen Link ohne gültigen Code, das
  Registrieren von der Seite aus, den eingetragenen Code, „schon in einem Haushalt“ (auch Anna beim eigenen Link), „Weiter
  zu FoodTracker“ und B8 durch, `web:smoke` öffnet `/household` (ohne Server „Bald verfügbar“). Nach dem Review
  (Unter-Agent `sonnet` mit der Rolle `react-reviewer`): Der Hinweis rät nicht mehr zum Verlassen (eigener Link), Geduld
  und „Noch einmal versuchen“ beim schlafenden Server, „Weiter zu FoodTracker“ auch ohne Server, Ansage für VoiceOver und
  `aria-live`; zwei Punkte unter „Ideen und Erkenntnisse“. Prüfung der Texte (unslop): Deutsch und Englisch unverändert
  bis auf einen Satz in B8. Bundles für iOS und Android gebaut; Screenshots 64–68. Vorläufige Entscheidungen (im PR): (1)
  Der Link trägt den Code nur ein – beitreten, „Mitnehmen“ oder „Ersetzen“ tippt man selbst. (2) Eine eigene Seite statt
  des Profils: Sie geht auch ohne Konto und ohne Verlauf. (3) B8 nennt als Rechtsgrundlage die Bereitstellung des
  gewünschten Haushalts (Art. 6 Abs. 1 lit. b DSGVO) wie B2; die Einwilligung in den Abgleich (B6) bleibt Voraussetzung.
  (4) In der App bleibt der Link wie geplant `foodtracker://…`; https-Links für die App sind eine Idee.
- [ ] **V5.8 Teil 4: App – Abgleich über den Haushalt.** Die App gleicht Plan, Einkaufsliste und Vorrat mit dem Besitzer ab,
  den der Server nennt; wechselt er (beitreten, gehen, entfernt), gleicht sie diese Arten von vorn ab – bei „ersetzen“
  ohne die eigenen Daten. Eigene und importierte Rezepte, die der gemeinsame Plan nutzt, reisen im Plan mit (wie die
  KI-Rezepte), damit alle sie sehen. Gleichzeitiges Abhaken auf zwei Handys geht nicht verloren; dazu die Idee
  „„Zusätzlich“: auf zwei Geräten gleichzeitig ergänzt“ lösen. Aus Teil 2: `households: true` und je Art `owner` (aus der
  Marke) schicken; nennt die Antwort (`owners`, sonst `owner`) einen anderen Besitzer als gesendet, hat der Server nichts
  übernommen und den Stand von vorn geschickt – dann den Stand dieser Art samt offener Änderungen ersetzen. Vor dem
  Beitreten und Gehen einmal abgleichen, damit nichts auf dem Gerät hängen bleibt. Arten, die eine ältere App als
  „unbekannt“ zurückgestellt hat (ein Mitglied mit älterer App), wieder versuchen. Bis dahin nennt das Profil bei
  Mitgliedern Plan, Vorrat und „Zusätzlich“ als „wartet“ wie bei einem älteren Server – mit Teil 4 stimmt das wieder.
  In drei Teilen (aufgeteilt am 02.01.2027, unten): erst der Abgleich über den Besitzer, den der Server nennt, dann die
  eigenen Rezepte im gemeinsamen Plan, dann gleichzeitiges Abhaken und „Zusätzlich“ auf zwei Geräten.
- [x] **V5.8 Teil 4a: App – Abgleich über den Besitzer.** `households: true` und je Art `owner` aus der Marke schicken;
  wechselt der Besitzer, den Stand von Plan, Vorrat und „Zusätzlich“ samt offener Änderungen durch den des Servers
  ersetzen; vor dem Anlegen, Beitreten und Gehen einmal abgleichen, danach neu holen; zurückgestellte Arten wieder
  versuchen. Tests gegen den echten Server mit Haushalten. – erledigt 02.01.2027: `lib/dataSync.ts`: `SHARED_KINDS` wie im
  Server (ein Test vergleicht beide); die Marke merkt sich `holder` („household:<ID>“, wenn die Art nicht beim Konto
  liegt); `syncData` schickt `households: true` und je Art `owner` – `holder` bzw. das Konto, von vorn keinen. Nennt die
  Antwort (`owners`, sonst `owner`) einen anderen Besitzer, ersetzt `withoutKind` den Stand von Plan, Vorrat bzw.
  „Zusätzlich“ samt offener Änderungen durch den, den der Server von vorn schickt (auch über mehrere Anfragen); die
  vergangenen Tage eines ersetzten Plans bleiben im Verlauf. Eine andere Art zieht nie um – nennt der Server doch einen
  anderen Besitzer, gleicht sie von vorn ab, ohne etwas zu verlieren. Store: der Abgleich als `runDataSync`, dazu
  `syncNow` (wartet auf einen laufenden, gleicht ab, meldet den Fehler). Die Karte „🏠 Haushalt“ gleicht vor dem Anlegen,
  Beitreten und Gehen ab und holt danach den neuen Stand (`refreshSync`, das auch zurückgestellte Arten wieder anbietet);
  `stopsHouseholdAction` in `lib/household.ts`: ohne Verbindung, bei zu vielen Anfragen, ohne Einwilligung oder Sitzung
  unterbleibt die Aktion samt Meldung – lehnt der Server den Abgleich selbst ab, geht sie trotzdem. 10 neue Tests (1118 in
  der App; gegen den echten Server samt Haushalten: anlegen und „Mitnehmen“ auf drei Geräten zweier Konten, Abhaken kommt
  beim anderen Konto an; „Ersetzen“ mit offenen Änderungen und dem Verlauf des eigenen Plans; Gehen und Entfernen mit der
  Kopie und danach getrennt; der Besitzer einer anderen Art), Server unverändert (871); `web:household` prüft, dass Ben als
  Mitglied im Profil ganz abgeglichen ist; `web:e2e` grün, `web:account` scheitert schon vor diesem Teil gegen Ende an der
  Grenze für Anfragen des Test-Servers (Idee unten); Bundles für iOS und Android gebaut; README. Nach dem Review (Unter-Agent `sonnet` mit der Rolle
  `typescript-reviewer`): Ein Abgleich, der vor dem Beitreten begann, gilt danach nicht als „geholt“ (`asks` im Store);
  ein gleich folgender Abgleich beginnt mit dem Stand nach dem vorigen; ein Abgleich, den der Server selbst ablehnt
  (etwa ein voller Haushalt), sperrt das Gehen nicht; zwei Punkte unter „Ideen und Erkenntnisse“. Vorläufige
  Entscheidungen (im PR): (1) Wechselt der Besitzer, weichen auch offene Änderungen an Plan, Vorrat und „Zusätzlich“ dem
  Stand des Servers, wie in Teil 2 geplant – vorher gleicht die Karte ab, und mit „Ersetzen“ will man die eigenen nicht
  mehr. (2) Ein neues Gerät eines Mitglieds bringt beim ersten Abgleich seine Daten wie bisher beim Konto mit: Vorrat nur
  dieses Geräts kommt in den Haushalt, beim Plan gilt der neuere (Idee unten). Bekannte Grenze: Wer mit dem Stand von
  Teil 3 schon einem Haushalt beigetreten ist, verliert Änderungen an Plan und Vorrat seitdem an den Stand des Haushalts –
  die App von Teil 3 gleicht sie als Mitglied nicht ab (nur Testgeräte vom 02.01.2027).
- [x] **V5.8 Teil 4b: App – eigene Rezepte im gemeinsamen Plan.** Eigene und importierte Rezepte, die der gemeinsame Plan
  nutzt, reisen im Plan mit (wie die KI-Rezepte, ohne Fotos vom Gerät), damit alle Mitglieder sie im Plan, im Rezept, im
  Kochmodus und auf der Einkaufsliste sehen. Mit Tests gegen den echten Server. – erledigt 03.01.2027: `lib/dataSync.ts`:
  Der Eintrag „plan“ nennt in `recipes` neben den Rezepten des Plans die eigenen und importierten, die er nutzt – in der
  Reihenfolge im Plan, ganz ohne Foto (auch ohne Pfad im Bildspeicher, den bekommt nur das eigene Konto), nur was der
  Server auch als eigenes Rezept annähme, und nur, solange der Eintrag unter 1 MB und 300 Rezepten bleibt
  (`MAX_PLAN_RECIPES`, aus dem Server exportiert; ein Test vergleicht beide); Größen merkt sich die App je Plan bzw. Rezept.
  Ändert sich ein eigenes Rezept, das der Plan nutzt, geht der Plan neu hoch (ein neues Foto nicht). Beim Übernehmen
  bleiben eigene Rezepte – auch gelöschte – aus den Rezepten des Plans heraus, ein ankommendes eigenes Rezept ersetzt
  seine Kopie, Rezepte des Plans liest die App jetzt wie eigene (`readRecipe`: ohne Quelle oder Zutaten nicht, fehlende
  Listen leer, fremder Pfad weg); eigene Rezepte übernimmt die App vor dem Plan. Fehlt einem Plan vom Server ein eigenes
  Rezept, das er nutzt (etwa von einer App vor Teil 4b hochgeladen), geht er einmal neu hoch. Store: `userRecipeList` –
  jedes Rezept einmal, das eigene vor der gespeicherten Kopie vor der im Plan. `recipeSourceKey` in `lib/household.ts`:
  Rezepte anderer heißen „Aus dem gemeinsamen Plan“ statt „Eigenes Rezept“ (Rezeptzeilen und Rezept, fünf Sprachen). Die
  Karte „🏠 Haushalt“ sagt: „Deine eigenen Rezepte sehen die anderen nur, wenn sie im gemeinsamen Plan stehen – ohne
  Foto.“ (fünf Sprachen), B8 der Datenschutzerklärung ebenso (App und `docs/recht/datenschutz.md`). 16 neue Tests (1134 in
  der App, davon 13 zum Abgleich, die meisten gegen den echten Server samt Haushalten: Ben sieht Annas Rezept samt
  Änderungen und ohne Foto, Annas zweites Gerät führt es nur als eigenes, gelöscht ist es bei allen weg, ein Plan einer
  älteren App bekommt das Rezept nachgereicht), Server 871 unverändert grün; `web:smoke` und `web:household` grün; README.
  Nach dem Review (Unter-Agent `sonnet` mit der Rolle `typescript-reviewer`): Eigene Rezepte kommen vor dem Plan an (das
  zweite Gerät lud sonst nach jeder Änderung am Rezept den Plan unnötig hoch), und nachgereicht wird nur ein fehlendes
  Rezept, keine andere Fassung – dieselbe Rezept-ID in zwei Konten (ein Gerät nahm seine Daten beim Anmelden in ein
  anderes Konto mit) ließ beide Konten sonst immer wieder hochladen; dafür je ein Test. Vorläufige Entscheidungen (im PR):
  (1) Eigene Rezepte fahren immer im Plan mit, auch ohne Haushalt – so fehlt nach dem Anlegen oder Beitreten nichts, und
  die Kopie beim Gehen ist vollständig. (2) Ohne Foto, auch ohne Pfad im Bildspeicher (Idee unten). (3) Gespeicherte
  Community-Rezepte fahren noch nicht mit (Idee unten). (4) Eine ältere Kopie nach gleichzeitigem Ändern bleibt, bis sich
  Rezept oder Plan wieder ändern (Idee unten). (5) Löscht jemand ein eigenes Rezept, das der gemeinsame Plan nutzt, fehlt es
  danach bei allen – wie bisher auf dem eigenen Gerät. (6) Importierte Rezepte anderer heißen weiter „Importiert“, mit dem
  Link zum Beitrag.
- [ ] **V5.8 Teil 4c: App – gleichzeitig abhaken und „Zusätzlich“ auf zwei Geräten.** Gleichzeitiges Abhaken auf zwei
  Handys geht nicht verloren (Test mit zwei Konten im selben Haushalt, auch dieselbe Zeile); dazu die Idee
  „„Zusätzlich“: auf zwei Geräten gleichzeitig ergänzt“ lösen.
- [ ] **V5.8 Teil 5: Zwei Konten Ende zu Ende und Feinschliff.** `web:e2e` mit zwei Konten (einladen, beitreten,
  gleichzeitig abhaken, entfernen, gehen); Personen im Plan aus der Zahl der Mitglieder vorschlagen (`settings.people`,
  V4.3); README, Screenshots.

## Vorrang 6: Genauere Nährwerte für Fitness und Ernährung (Benjamins Wunsch vom 11.12.2026, 11:36 Uhr, im Chat)

Benjamins Wortlaut: „genauere Fitness-Werte der Speisen einbauen, also Eiweiß, Fett und was sonst noch so wichtig ist für
jemanden, der großen Wert auf Fitness und Ernährung legt“. Kommt nach Vorrang 5 und geht den Daueraufgaben vor. Pro Lauf
ein grüner Teilschritt, in dieser Reihenfolge. Wie immer: fünf Sprachen, Abgleich mit Konto, Logik in `app/src/lib` bzw.
`server/src` mit Tests, Web-Rauchtest, dunkler Modus und Kontrast, Screenshots in den Tagesbericht.

Heute kennt die App je Zutat nur `[kcal, Eiweiß, Kohlenhydrate, Fett]` (`Nutrients` in `server/src/types.ts`, 125 Zutaten
in `server/src/data/ingredients.ts`, ohne Quellenangabe).

**Benjamins Antworten vorab (11.12.2026, gegen 12 Uhr, im Chat per Auswahlmenü – vor den Fragen, die sonst später kämen):**
(1) Reihenfolge bleibt: Vorrang 6 erst nach Vorrang 4 und 5. (2) Quelle der Nährwerte (V6.2): **BLS zuerst, Lücken aus
USDA FoodData Central** (Lizenz beider prüfen und nennen). (3) Findet sich für V6.9 kein Bildmodell mit Lizenz für
kommerzielle Nutzung: **selbst trainieren** – kleines Modell aus frei lizenzierten Fotos, Training per Doppelklick-Skript
auf Benjamins Laptop (RTX 4070, einmalig etwa 1–3 Stunden; Anleitung und Skript vorbereiten, dann Benjamin per Bericht
Bescheid geben). (4) Eiweißziel bei „Muskelaufbau“ (V6.4): Standard **1,8 g je kg** Körpergewicht, im Profil änderbar.
(5) Mikronährstoffe (V6.6): **ja, standardmäßig zugeklappt**, Hinweise zu B12 und Eisen bei vegetarischen und veganen
Plänen. Außerdem für Aufgabe 19: **50 MB Fotos je Konto** (statt der Beispielzahl 200 MB).

- [ ] **V6.1 Nährwerte erweitern (Datenmodell).** `Nutrients` um die Angaben der EU-Nährwerttabelle ergänzen:
  **Ballaststoffe, Zucker, gesättigte Fettsäuren, Salz** (g). Alle neuen Felder optional, damit alte Tagebuch-,
  Verlaufs- und Server-Einträge gültig bleiben (Migration bzw. Standard „unbekannt“, nicht 0). `recipeNutrients`,
  Planer (`server/src/planner/nutrition.ts`), Tagebuch, Historie, Export/Import und Abgleich mitziehen. Die
  Foto-Analyse (`server/src/ai/tasks.ts`, `NutrientsSchema`) fragt die neuen Felder mit ab, optional.
- [ ] **V6.2 Werte aus einer offenen Quelle statt geschätzt.** Für alle 125 Zutaten die Werte (auch die bestehenden
  vier prüfen) aus einer frei nutzbaren Nährwertdatenbank übernehmen, z. B. USDA FoodData Central (gemeinfrei) oder
  Bundeslebensmittelschlüssel (BLS, frei verfügbar); Lizenz vorher prüfen. Je Zutat die Quelle mit Eintrag-ID im Code
  vermerken, in der App unter „Nährwerte: Quelle“ nennen. **Keine Werte erfinden:** Kommt die Nachtschicht aus der
  Cloud nicht an die Datenbank, zuerst einen GitHub-Actions-Workflow versuchen (wie bei den Rezeptfotos), sonst Frage
  per Auswahlmenü. Abweichungen über 15 % bei den alten Werten im Tagesbericht auflisten.
- [ ] **V6.3 Anzeige im Rezept, im Plan und auf „Heute“.** Rezept: Nährwerttabelle je Portion und je 100 g (kcal,
  Eiweiß, Kohlenhydrate davon Zucker, Fett davon gesättigte, Ballaststoffe, Salz) sowie **Eiweiß pro 100 kcal**
  (Eiweißdichte) und Makro-Verteilung in % der Kalorien als kleiner Balken. Plan: je Tag Summe gegen die Tagesziele
  (Fortschrittsbalken für kcal, Eiweiß, Kohlenhydrate, Fett, Ballaststoffe). „Heute“: dieselben Balken für das
  Gegessene. Mengen folgen der geplanten Personenzahl bzw. Portion (V4.3).
- [ ] **V6.4 Tagesziele für Makros.** Im Profil Ziele für Eiweiß, Kohlenhydrate und Fett, wahlweise in g oder %.
  Vorschlag aus den Körperdaten (`settings.body`) und dem Ziel: Eiweiß in g je kg Körpergewicht (Standard etwa 0,8–1,0;
  bei „Muskelaufbau“ etwa 1,6–2,0, Spannen vorher an einer anerkannten Quelle prüfen und nennen), Ballaststoffe
  mindestens 30 g, Salz höchstens 6 g, Zucker-Hinweis nach DGE/WHO. Nur Vorschläge, alles änderbar; keine extremen
  Werte (Grenzen wie beim Kalorienziel), kein Diät-Versprechen. Gesundheitsdaten: nur mit Einwilligung, Datenschutz
  ergänzen (wie V5.6).
- [ ] **V6.5 Fitness-Funktionen im Planer und in der Suche.** Rezepte sortieren und filtern nach „viel Eiweiß“
  (z. B. ≥ 25 g je Portion bzw. hohe Eiweißdichte), „wenig Zucker“, „viele Ballaststoffe“; Abzeichen am Rezept. Der
  Planer berücksichtigt bei `proteinFocus` das Eiweißziel je Tag, nicht nur die Kalorien, und schlägt bei Lücken einen
  Snack vor (z. B. Skyr, Hüttenkäse, Edamame – passend zu Ernährungsweise und Allergien). Optional Trainingstag vs.
  Ruhetag (Einstellung „Trainingstage“, Standard aus): an Trainingstagen etwas mehr Kalorien und Kohlenhydrate.
- [ ] **V6.6 Mikronährstoffe (danach, nur wenn V6.2 eine vollständige Quelle hat).** Eisen, Calcium, Magnesium,
  Kalium, Zink, Vitamin B12, Vitamin D, Folat und Omega-3 je Rezept und Tag in % des Referenzwerts (D-A-CH). Wichtig
  besonders für vegetarische und vegane Pläne (B12, Eisen, Zink, Omega-3): dann ein sachlicher Hinweis, keine
  Heilversprechen, kein Ersatz für ärztlichen Rat. Fehlt ein Wert für eine Zutat, „unvollständig“ zeigen statt zu
  rechnen.

- [ ] **V6.7 Snacks und Süßigkeiten tracken** (Benjamins Ergänzung vom 11.12.2026, 11:41 Uhr). Neben Frühstück,
  Mittag- und Abendessen eine Mahlzeit „🍫 Snacks“ (`MealType` um `snack` erweitern, alte Daten bleiben gültig), beliebig
  viele Einträge pro Tag, mit Uhrzeit. Schnell eintragen ohne KI: (a) **Produktsuche bzw. Strichcode** über Open Food
  Facts (offene Datenbank mit Nährwerten verpackter Produkte, Lizenz ODbL prüfen und nennen; Strichcode mit der Kamera,
  sofern Expo Go das kann, sonst Nummer eintippen), Menge in g oder Stück; (b) **zuletzt und häufig gegessen** als Liste
  zum Antippen; (c) **eigene Snacks** mit Nährwerten speichern (z. B. „Proteinriegel XY“). Zählt in Tagessummen,
  Zielbalken (V6.3), Historie und Export.
- [ ] **V6.8 Auswärts essen und Bestelltes – zuerst ohne KI, KI nur für Besonderes** (Benjamins Ergänzungen vom
  11.12.2026, 11:41 und 11:44 Uhr: „Der Ausweg ohne KI soll gut ausgebaut sein, dass es meistens ohne KI funktioniert;
  nur bei sehr besonderen Speisen soll die KI verwendet werden“). Auf „Heute“ bzw. im Tagebuch „🍽️ Auswärts / bestellt“.
  In mehreren Teilschritten:
  - **a) Gerichte-Katalog ohne KI (Kern).** Eigene Datei, z. B. `server/src/data/dishes.ts`, mit mindestens 300
    typischen Auswärts- und Liefergerichten samt Getränken und Beilagen: Pizza nach Sorten, Döner, Dürüm, Falafel,
    Burger, Pommes, Schnitzel, Würstel, Kebab-Teller, Sushi und Maki je Stück, Ramen, Curry, Pad Thai, Bowls, Salate,
    Pasta, Wraps, Bäckerei (Croissant, Leberkässemmel …), Kaffee-Getränke, Softdrinks, Bier und Wein, Desserts und Eis;
    auch österreichische und japanische Küche. Je Gericht alle Werte aus V6.1 für klein, mittel und groß
    (Portionsgewicht in g), Namen und Suchwörter in allen fünf Sprachen, Allergene und Ernährungsweise. Werte aus der
    Quelle von V6.2 bzw. Open Food Facts, je Gericht mit Quelle; keine erfundenen Zahlen (siehe V6.2).
  - **b) Suche, die Tippfehler und Umgangssprache versteht.** Lokal und offline: unscharfe Suche (Tippfehler,
    Umlaute, Mehrzahl), Synonyme („Kebap“, „Döner“, „Dürüm“; „Pommes“, „Fritten“), Treffer nach Häufigkeit und zuletzt
    Gegessenem sortiert.
  - **c) Kurze Beschreibung ohne KI auswerten.** Ein einfacher Zerleger für Sätze wie „halbe große Pizza Margherita
    und eine Cola“ oder „2 Stück Sushi Lachs, Miso-Suppe“: Zahlen und Mengenwörter (halb, ein Viertel, 2 Stück, groß,
    klein, eine Dose) und Trennwörter („und“, Komma) erkennen, jedes Teil im Katalog suchen und die Treffer als
    Vorschlag zum Bestätigen zeigen. Mit vielen Tests je Sprache.
  - **d) Zusammenbauen statt finden.** Für Bowls, Salate, Teller und Ähnliches: Grundlage + Eiweiß + Beilage + Soße aus
    Bausteinen wählen; Extras wie „extra Käse“, „mit Soße“, „Mayo“ als Aufschläge.
  - **e) Merken.** Einmal eingetragene oder angepasste Gerichte als „eigenes Gericht“ speichern („Pizza vom Luigi“),
    zuletzt und häufig Gegessenes oben; mit Konto abgeglichen.
  - **f) Foto ohne KI.** Ohne KI wird das Foto nicht ausgewertet: Es wird als Erinnerung beim Eintrag gespeichert
    (nur auf dem Gerät, außer die Person will es), daneben öffnet sich die Katalogsuche.
  - **g) KI nur als letzter Schritt.** Findet die Suche nichts Passendes oder ist das Gericht sehr besonders, zeigt die
    App „🤖 Mit KI schätzen“ (Foto und/oder Beschreibung, aufbauend auf der vorhandenen Foto-Analyse in `scan.tsx` und
    der Aufgabe `photo` in `server/src/ai/tasks.ts`, neu mit Text). Nie automatisch, immer erst nach Tippen. Die
    Schätzung ist änderbar und als „geschätzt“ markiert; daraus wird auf Wunsch ein eigenes Gericht (e), damit
    dasselbe Gericht beim nächsten Mal ohne KI geht. Ohne KI auf dem Server ehrlich sagen, dass die Schätzung die KI
    braucht (Laptop mit Ollama, später Premium). KI-Aufrufe zählen gegen die Grenzen je Nutzer (Aufgabe 19). Fotos nur
    für die Analyse senden, Datenschutzerklärung prüfen.
  - **Messen:** Im Tagesbericht festhalten, wie viele Testbeschreibungen (eine Liste mit mindestens 100 typischen
    Sätzen in den Tests) ohne KI einen passenden Treffer bekommen; Ziel mindestens 90 %.

- [ ] **V6.9 Kleine Fotoerkennung direkt auf dem Gerät, ohne KI-Server** (Benjamins Auswahl vom 11.12.2026, 11:49 Uhr,
  im Chat per Auswahlmenü: „kleine Fotoerkennung“; abgelehnt bzw. nicht gewählt: Apple Intelligence/Gemini Nano und ein
  Sprachmodell im Browser). Ziel: Der Laptop muss für Fotos von auswärts nicht laufen. Nach V6.8 a–f.
  - Ein kleines Bildklassifizierungsmodell (Richtwert 10–30 MB, z. B. MobileNet/EfficientNet-Lite, auf Essen trainiert)
    läuft auf dem Gerät und liefert die 3–5 wahrscheinlichsten Gerichte; diese werden auf Einträge im Gerichte-Katalog
    (V6.8 a) abgebildet und als Vorschläge zum Antippen gezeigt, Menge wählt die Person (klein/mittel/groß). Mengen und
    Nährwerte kommen nie vom Modell, nur aus dem Katalog.
  - **Lizenz zuerst prüfen** (Modell und Trainingsdaten müssen kommerzielle Nutzung erlauben, sonst ein anderes Modell
    suchen oder per Auswahlmenü fragen); Herkunft und Lizenz in der App nennen.
  - **Zuerst in der Web-Version** (z. B. ONNX Runtime Web oder transformers.js mit WebAssembly/WebGPU). In Expo Go
    nur Pakete, die Expo Go enthält: dort über `react-native-webview` mit derselben Web-Laufzeit versuchen; geht das
    nicht flüssig, ehrlich „Fotoerkennung erst in der Web-Version bzw. mit eigenem Build“ zeigen. Vorher Expo-Doku zu
    SDK 58 prüfen.
  - Modell erst beim ersten Gebrauch laden (Hinweis mit Größe, nur im WLAN als Standard), danach offline im Cache.
    Foto verlässt das Gerät nicht.
  - Ist kein Vorschlag sicher genug (Schwelle festlegen und testen), gleich die Katalogsuche öffnen; „🤖 Mit KI schätzen“
    (V6.8 g) bleibt der letzte Schritt.
  - Testen mit einer kleinen Sammlung frei lizenzierter Essensfotos (Wikimedia, wie bei den Rezeptfotos); Trefferquote
    (richtiges Gericht unter den Top 3) im Tagesbericht nennen; Ladezeit und Dauer auf einem älteren Gerät messen
    (Benjamins iPhone 12 mini als Maßstab, sonst Browser mit gedrosselter CPU).

## Offene Fragen

Fragen an Benjamin mit den Antwortmöglichkeiten und dem, was bis zur Antwort gilt. Seit 11.12.2026 (Benjamins
Entscheidung gegen 12 Uhr, im Chat per Auswahlmenü) fragt die Nachtschicht nicht mehr selbst: Der „FoodTracker
4-Stunden-Bericht“ liest die offenen Fragen hier und stellt sie Benjamin gesammelt per Auswahlmenü; seine Antworten
kommen als Lauf mit „Benjamins Antworten aus dem Bericht“ (oder von Claude aus dem Chat). Deshalb jede Frage für sich
verständlich und in einfacher Sprache (worum es geht, warum es wichtig ist – der Bericht übernimmt sie fast wörtlich),
mit 2 bis 4 Antworten und je einem Satz, was daraus folgt – die empfohlene zuerst und mit „(Empfohlen)“ am Ende –,
dazu „**Bis zur Antwort:** …“ und „gefragt TT.MM.JJJJ HH:MM“. Vorher nachsehen, ob Benjamin es schon beantwortet hat
(auch Antworten vorab, etwa vom 11.12.2026 zu Vorrang 6 und Aufgabe 19). Kommt eine Antwort, hier „beantwortet
TT.MM.JJJJ HH:MM: …“ ergänzen (Freitext wörtlich) und die Reihenfolge anpassen. Persönliche Angaben aus Antworten nur in
`app/src/legal/angaben.ts`, nie hier.

- **Hosting-Weg für den Server im Internet (9.5)** – gefragt 04.12.2026 06:51: Welchen Weg aus `docs/SERVER-HOSTING.md`
  nimmst du? (1) **Erst Laptop mit Cloudflare Tunnel (a), später Render mit Neon (b)** – empfohlen: kein Konto nötig,
  KI kostenlos über Ollama, erreichbar, solange der Laptop läuft; die Nachtschicht trägt in `BETRIEB` Weg „a“ mit KI
  „ollama“ ein, Teil B der Datenschutzerklärung zeigt die Sätze für den Laptop; für echte Tester:innen später (b).
  (2) **Gleich Render mit Neon (b), KI vom Laptop**: immer erreichbar (schläft nach 15 Minuten, rund eine Minute
  Aufwachen), Konten bei Render und Neon ohne Kreditkarte, KI-Anfragen gehen kostenlos an Ollama auf dem Laptop (nur,
  wenn er läuft); `BETRIEB` Weg „b“ mit KI „ollama-laptop“. (3) **Noch offen – erst im WLAN testen**: nichts ändert
  sich. **Bis zur Antwort:** `BETRIEB` bleibt leer, Teil B bleibt „Entwurf“, die Nachtschicht macht mit Vorrang 2
  weiter. – beantwortet 04.12.2026 07:18 (im Chat): „1“ – erst Laptop mit Cloudflare Tunnel (a), später Render mit
  Neon (b). Umgesetzt: `BETRIEB` auf Weg „a“ mit KI „ollama“, `stand` 4. Dezember 2026 (`app/src/legal/angaben.ts`,
  Test in `app/test/legal.test.ts`), `docs/recht/README.md` Entscheidung 5 abgehakt. Einrichten macht Benjamin nach
  `docs/SERVER-HOSTING.md`, Weg (a); den Umzug auf (b) sagt er an. Reihenfolge unverändert: weiter mit Vorrang 2.
- **Telefonnummer aus dem Impressum? (Antwort 6, Kontaktformular)** – gefragt 04.12.2026 13:10: Das Kontaktformular ist
  fertig. Soll es im Impressum die Telefonnummer als zweiten Kontaktweg ersetzen (die WKO verlangt neben der E-Mail
  einen zweiten, z. B. Telefon oder Web-Formular)? Das Formular erreicht dich nur über einen Server. Bei Weg (a) ändert
  sich die Adresse des Quick Tunnels bei jedem Start; die Web-Version auf GitHub Pages bekommt deshalb keine feste
  Server-Adresse und kann dort nur die E-Mail-App öffnen. Ohne zweiten Kontaktweg baut `npm run web:pages` die
  Web-Version nicht (Schutz vor einem unvollständigen Impressum). (1) **Raus, sobald der Server eine feste Adresse hat
  (Weg b)** – empfohlen: Bis dahin bleibt die Nummer; beim Umzug auf Render stellt die Nachtschicht `zweiterKontakt` in
  `app/src/legal/angaben.ts` auf „Kontaktformular“, und du trägst `FOODTRACKER_API_URL` ein. (2) **Gleich raus:**
  `zweiterKontakt: "Kontaktformular"` – in der App mit Server steht dann der Link zum Formular; die Web-Version auf GitHub
  Pages geht erst mit fester Server-Adresse online. (3) **Nein, die Nummer bleibt.** **Bis zur Antwort:** Die Nummer
  bleibt. Das weicht von der Vorgabe „ja“ aus Antwort 6 ab, weil bei Weg (a) sonst die Web-Version nicht mehr gebaut
  würde; die Umstellung ist eine Zeile in `angaben.ts`. – beantwortet 08.12.2026 (im Chat, eingetragen 10:58): „1“ –
  die Nummer bleibt, bis der Server eine feste Adresse hat (Weg b, Render mit Neon); beim Umzug stellt die Nachtschicht
  `zweiterKontakt` in `app/src/legal/angaben.ts` auf „Kontaktformular“. Bis dahin nichts zu tun; Reihenfolge unverändert.
- **Client-ID für „Mit Google anmelden“ (V3.3)** – gefragt 09.12.2026 02:44: Die Anmeldung mit Google ist fertig, es
  fehlt nur eine kostenlose Client-ID, die nur du mit deinem Google-Konto anlegen kannst (`docs/GOOGLE-ANMELDUNG.md`,
  etwa 10 Minuten, danach eine Zeile in `server/.env`). (1) **Ja, ich lege sie an** – empfohlen: Danach geht „Mit Google
  anmelden“ im Browser am Laptop (`http://localhost:8081`) und in der Web-Version; in Expo Go weiter nicht. Rückmeldung
  im PR, ob es klappt. (2) **Später** – der Knopf bleibt aus, sonst ändert sich nichts. (3) **Nein, E-Mail und Passwort
  reichen** – der Knopf bleibt dauerhaft aus; der Absatz zu Google in der Datenschutzerklärung gilt nur mit Client-ID
  und kann bleiben. **Bis zur Antwort:** Ohne Client-ID zeigt die App den Knopf nicht; die Nachtschicht macht mit V3.4
  (Dunkelmodus) weiter. – beantwortet 09.12.2026 07:05 (im Chat, Commit 8536696 auf `feature/food-tracker-app`): „1“ –
  Benjamin hat die Client-ID „Webanwendung“ angelegt; Claude im Chat hat sie im Pages-Workflow
  (`EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`) und in `server/.env.example` eingetragen. Beim Merge in `claude/nightly`
  (09.12.2026, 10:30) steht sie in `.env.example` unter `GOOGLE_WEB_CLIENT_ID`, damit die App sie vom Server bekommt;
  steht sie in einer `server/.env` noch unter `GOOGLE_CLIENT_IDS`, sagt das Serverfenster, dass der Name genügt
  (Anleitung und Tabelle in `docs/GOOGLE-ANMELDUNG.md` ergänzt). Rückmeldung im PR, ob die Anmeldung klappt.
  Reihenfolge unverändert: weiter mit Aufgabe 13.
- **„Gegessen“ im gemeinsamen Plan (V5.8 Haushalt)** – gefragt 02.01.2027 20:47: Im Haushalt teilt ihr einen Plan. Tippt
  Anna bei einem Abendessen auf „Gegessen“, kommt es in Annas Tagebuch, und der Vorrat wird abgebucht. Ben sieht das
  Gericht danach aber auch als gegessen und kann es nicht mehr für sein eigenes Tagebuch abhaken. Das betrifft Familien
  und WGs, weil jede Person ihr eigenes Tagebuch führt. (1) **Jede Person hakt selbst ab (Empfohlen):** Das Häkchen gilt
  nur für dich und kommt in dein Tagebuch; den Vorrat bucht nur das erste Häkchen ab. Kommt mit V5.8 Teil 5.
  (2) **Ein Häkchen für alle, wie jetzt:** Ins Tagebuch kommt es nur bei der Person, die tippt; die anderen tragen ihr
  Essen selbst ein. **Bis zur Antwort:** bleibt es wie jetzt; die Nachtschicht macht mit V5.8 Teil 4b weiter.

## Vorrang 1: Server im Internet mit Konten, dauerhafter Speicherung und Reel-Import (9, Benjamins Wunsch vom 24.11.2026, 23:22 Uhr)

Benjamin will: Konten anlegen können, Daten werden dauerhaft gespeichert, und Instagram-Reels und Ähnliches lassen sich
importieren. Geht allem anderen vor; nur ein noch offenes Expo-Update käme davor. Die Nachtschicht legt keine Konten bei
Diensten an und veröffentlicht nichts: Sie macht den Server fertig, Benjamin richtet das Hosting einmalig nach
`docs/SERVER-HOSTING.md` ein. Fertiges aus 8.1 und 8.2 (CORS, `.env`, KI-Stelle mit Ollama, Historien-Sicherung)
weiterverwenden statt doppelt bauen. Pro Lauf ein abgeschlossener, grüner Teilschritt (unten von oben nach unten).

**9.1 Konten**

- [x] Server: Registrierung und Anmeldung mit E-Mail und Passwort (zusätzlich zu Apple, Google und Dev-Login):
  Passwörter mit scrypt aus `node:crypto` (keine nativen Pakete), Mindestlänge 10, Sitzungs-Token mit Ablauf, Abmelden,
  Rate-Limit für Anmeldeversuche, keine Auskunft, ob eine E-Mail schon registriert ist; Dev-Login nur mit
  `ALLOW_DEV_LOGIN=1`. Dazu Passwort ändern, Konto löschen und „Meine Daten exportieren“ (DSGVO). Passwort-Reset per
  E-Mail nur, wenn ein Mail-Dienst konfiguriert ist (optionale `SMTP_*`-Variablen in `.env.example`); sonst den Knopf
  ausblenden und unter „Ideen und Erkenntnisse“ notieren. – erledigt 25.11.2026: `POST /api/auth/register` und `/login`
  (scrypt N = 2¹⁵, r = 8, p = 3, rund 0,2 s pro Prüfung), Sitzungen 30 Tage; Rate-Limit pro IP-Adresse und pro Adresse
  (auch für Adressen ohne Konto), gleiche Antwort und Rechenzeit für unbekannte Adressen; `POST /api/auth/password`
  meldet andere Geräte ab; `DELETE /api/auth/me` löscht das Konto mit Tagebuch-Sicherung, geteilten Rezepten,
  Favoriten, Fotos, Sternen und Meldungen; `GET /api/auth/export` als JSON ohne Passwort-Hash; „Passwort vergessen?“ mit
  8-stelligem Code (30 Minuten, höchstens 5 Versuche) nur mit `SMTP_*` (nodemailer), `/api/auth/config` meldet es.
  `ADMIN_EMAILS` macht Passwort-Konten erst mit bestätigter Adresse zum Admin; ohne Namen heißt ein Konto „Nutzer:in“
  statt des Teils der Adresse vor dem „@“. `TRUST_PROXY=1` hinter einem Proxy. 21 Server-Tests (115).
- [x] App: Anmelde- und Registrierungsbildschirm in allen fünf Sprachen, Anmeldung bleibt gespeichert
  (`expo-secure-store` auf dem Handy, localStorage im Web), die App funktioniert weiter ohne Konto; im Profil Passwort
  ändern, Konto löschen und Daten exportieren. – erledigt 26.11.2026: Anmelden und Registrieren mit E-Mail und Passwort
  (`components/PasswordSignIn.tsx`) samt „Passwort vergessen?“ mit Code (nur mit Mail-Dienst); Adresse und Passwortlänge
  werden vor dem Absenden wie im Server geprüft, Fehler nennen Wartezeit bzw. Mindestlänge; bei der Registrierung der
  Hinweis zur Zustimmung eines Elternteils und ein Link zur Datenschutzerklärung. Sitzung unter eigenem Schlüssel
  (`lib/session.ts`: Schlüsselbund bzw. Keystore über `expo-secure-store`, im Browser localStorage; Umzug aus dem übrigen
  Zustand, der kein Token mehr enthält). Karte „Konto verwalten“ im Profil: Passwort ändern, „Meine Daten exportieren“,
  Konto löschen mit Rückfrage direkt in der Karte (kein `Alert`, das im Browser nichts zeigt). 15 App-Tests (174);
  `npm run web:account` spielt alles im Browser mit echtem Server durch.
- [x] Beim ersten Anmelden die lokalen Daten des Geräts ins Konto übernehmen, ohne Duplikate. – erledigt 26.11.2026:
  Nach jeder Anmeldung ruft die App einmal `POST /api/auth/claim-device` auf: Fotos, Sterne, geteilte Rezepte, Favoriten,
  Meldungen und die Tagebuch-Sicherung der Geräte-ID gehören danach dem Konto, die Sicherung unter der Geräte-ID ist weg.
  Nichts doppelt: Hat das Konto dasselbe Rezept bzw. Foto schon bewertet, favorisiert oder gemeldet, gilt seine Fassung
  (Sterne haben keinen Zeitpunkt), eigene Fotos bleiben ohne eigene Sterne, im Tagebuch gewinnt die neuere Fassung.
  Gespeichert wird, für welches Konto es geklappt hat (`claimedFor`, jede An- und Abmeldung setzt es zurück); im Profil
  einmal ein Hinweis, Anmeldebildschirm und „Nicht angemeldet“ sagen es vorher (fünf Sprachen). Das Tagebuch auf dem
  Gerät ging schon vorher beim ersten Abgleich ganz ins Konto. Plan, Vorrat, eigene Rezepte und Einstellungen liegen
  bisher nur auf dem Gerät – sie kommen mit 9.2 (Abgleich aller Daten) nach demselben Muster ins Konto. Dabei eine
  Sicherheitslücke geschlossen (Geräte-ID „user:<Konto-ID>“, unter „Ideen und Erkenntnisse“). 9 Server-Tests (124),
  2 App-Tests (176), `npm run web:account` prüft die Übernahme im Browser.
- [x] Kein Mindestalter (Vorrang 2, Antwort 3): keine Altersabfrage, aber bei der Registrierung und vor der ersten
  Nutzung der KI-Funktionen der Hinweis, dass Kinder unter 14 und – für Gesundheitsdaten wie Allergien oder das
  Ernährungstagebuch – Minderjährige unter 18 nur mit Zustimmung eines Elternteils einwilligen (§ 4 Abs. 4 DSG, Art. 8
  und 9 DSGVO). Bei der Registrierung steht der Hinweis seit 26.11.2026 (fünf Sprachen, `ParentalNotice`). – erledigt
  26.11.2026: Vor der ersten KI-Funktion (Mahlzeit, Kassenbon, Import, Übersetzen, „Text mit KI verbessern“, Wünsche im
  Plan) fragt ein Dialog um Erlaubnis: was diese Funktion an wen schickt (Claude von Anthropic oder ein Modell auf dem
  Server), ausdrückliche Einwilligung für Gesundheitsangaben, Eltern-Hinweis, Widerruf im Profil (Karte
  „KI-Funktionen“). „Nicht jetzt“ schickt nichts, Wünsche im Plan entfallen dann mit Hinweis. Die App verschickt
  KI-Anfragen nur mit Einwilligung (`lib/aiConsent.ts`, `components/AiConsent.tsx`) und nennt dem Server die Fassung im
  Header `X-AI-Consent`; ohne antwortet er mit 403 `ai_consent_required`, bevor etwas an die KI geht
  (`server/src/ai/consent.ts`). Datenschutz B3 und „Mindestalter“ ohne Platzhalter. 3 Server-Tests (127), 6 App-Tests
  (182), `npm run web:account` spielt Dialog, Widerruf und Server-Ablehnung im Browser durch.

**9.2 Dauerhafte Speicherung**

Ziel: eine Speicherschicht im Server für alle Nutzerdaten – Profil und Fragebogen, Pläne, Einkaufsliste, Vorrat,
Tagebuch/Historie, eigene und importierte Rezepte (Fotos als Dateien bzw. in einem Objektspeicher, nicht in der
Datenbank), dazu Konten und Sitzungen (auf kostenlosen Cloud-Diensten gehen Dateien beim Neustart verloren). Mit
`DATABASE_URL` Postgres (für kostenlose Anbieter wie Neon oder Supabase), ohne `DATABASE_URL` eine lokale Datei unter
`server/data/`. Versionierte Migrationen; Tests ohne echte Datenbank. In Teilschritten:

- [x] Speicherschicht mit SQLite-Datei oder Postgres, Konten und Sitzungen in der Datenbank (Teil 1) – erledigt
  27.11.2026: `server/src/storage/db.ts` – dasselbe SQL für SQLite (`node:sqlite`, in Node.js eingebaut, keine nativen
  Pakete; `data/foodtracker.db`, `DATABASE_FILE`) und Postgres (`pg`, `DATABASE_URL`; verschlüsselt, wenn die Adresse
  kein `sslmode` nennt; Verbindung beim Start geprüft, ohne die Adresse auszugeben). `migrations.ts` mit
  `schema_migrations` (Migration 1: Konten, Sitzungen, Codes, `storage_meta`); eine von einer neueren Fassung umgebaute
  Datenbank lässt den Server nicht starten. `UserStore` liegt in der Datenbank (asynchron); Codes zählen jeden Versuch
  vor dem Vergleich (auch bei gleichzeitigen Anfragen höchstens fünf). `data/users.json` übernimmt der Server beim Start
  einmal (gleiche Konto-IDs, gültige Anmeldungen) und löscht sie. Startmeldung „Daten: …“, sauberes Schließen beim
  Beenden. Tests auf SQLite und auf Postgres über pg-mem (nachgebaut im Speicher). 28 Server-Tests (155),
  `npm run web:account` mit eigener Datenbank grün.
- [x] Tagebuch-Sicherung in die Datenbank (Teil 2): Einträge und Löschmarken als Zeilen statt einer Datei pro Konto bzw.
  Gerät, mit einmaligem Umzug aus `data/diary/`. Gleich als allgemeine Tabelle für den Abgleich (Besitzer, Art,
  Eintrags-ID, Revision, Zeitstempel, Inhalt oder Löschmarke), damit Plan, Vorrat und Co. sie mitnutzen. – erledigt
  27.11.2026: Migration 2 mit `sync_records` (Besitzer, Art, Eintrags-ID, Revision, Zeitpunkt, Inhalt als JSON, NULL
  = Löschmarke) und `sync_revisions` (Zähler pro Besitzer und Art); `storage/sync.ts` (`SyncStore`: Abgleich, Übernahme
  ins Konto, Löschen – für jede Art nutzbar), `DiaryStore` darauf mit der Art „diary“, die Schnittstelle der App bleibt
  gleich. Alles oder nichts pro Anfrage (vorher blieb eine an der Grenze abgelehnte Anfrage halb im Speicher), Pakete
  fester Größe (5000 Einträge in rund 50 ms), gleichzeitige Abgleiche nacheinander (Postgres: Zeilensperre).
  `data/diary/` übernimmt der Server beim Start einmal mit denselben Revisionen (Geräte verpassen nichts) und löscht die
  Dateien, unlesbare bleiben liegen; „Konto löschen“ entfernt auch Löschmarken und Zähler des Kontos. 17 Server-Tests
  (172, SQLite und pg-mem), der App-Test gegen den echten Server-Speicher läuft jetzt mit Datenbank, `npm run
  web:account` prüft Umzug, Übernahme ins Konto, Export und Löschen im Browser.
- [x] Community-Rezepte, Favoriten, Bewertungen, Meldungen und Admin-Änderungen in die Datenbank (Teil 3), mit Umzug aus
  den JSON-Dateien; Fotos als Dateien (`data/photos/`) bzw. in einem Objektspeicher statt als data-URI. – erledigt
  27.11.2026: Migration 3 mit sieben Tabellen (geteilte Rezepte, Favoriten, Fotos, Sterne für Fotos und Rezepte,
  Meldungen, Admin-Änderungen); `CommunityStore`, `FeedbackStore` und `OverrideStore` liegen in der Datenbank, die
  Schnittstelle der App bleibt gleich. Bildspeicher `storage/images.ts` (Ordner `data/photos/`, `PHOTOS_DIR`; Schlüssel
  nur aus UUID und Endung, atomar geschrieben): Fotos der Galerie und eigene Fotos geteilter Rezepte als Dateien statt
  als data-URI (vorher bis zu 700 KB pro Community-Rezept in jeder Liste), `GET /api/images/<Schlüssel>` mit langem
  Zwischenspeicher und `nosniff`; nur JPEG, PNG und WebP, erkannt an den ersten Bytes (sonst `400 invalid_image`).
  Die App setzt erst beim Anzeigen die Server-Adresse vor den Pfad (`lib/serverImages.ts`), damit gespeicherte Pfade
  einen Umzug des Servers überstehen. Löschen (Foto, Rezept, Konto) löscht die Dateien mit, der Export enthält die
  eigenen Fotos als data-URI. `community.json`, `feedback.json` und `recipe-overrides.json` übernimmt der Server beim
  Start einmal (gleiche IDs, Fotos als Dateien) und löscht sie. 40 Server-Tests (212, SQLite und pg-mem), 5 App-Tests
  (187); `npm run web:account` prüft den Umzug und die Fotos vom Server im Browser.
- [x] Abgleich App ↔ Server wie in 8.2 (Eintrags-ID, Löschmarken, Zeitstempel) für Einstellungen (Profil und
  Fragebogen), Plan mit Einkaufsliste und Vorrat (Teil 4); offline weiter nutzbar, Abgleich sobald verbunden. Wie beim
  Tagebuch geht beim ersten Abgleich mit einem Konto alles vom Gerät hoch (Rest von 9.1 „lokale Daten ins Konto“, ohne
  Duplikate); bei Einzelstücken wie Plan und Einstellungen gewinnt die neuere Fassung. – erledigt 27.11.2026:
  `POST /api/sync` nur mit Konto (`server/src/sync/userData.ts`, Arten `settings`, `plan`, `pantry` in `sync_records`;
  ohne Konto bleibt alles auf dem Gerät – Gesundheitsangaben, und eine Sicherung unter der Geräte-ID brächte nichts
  zurück). Häkchen (gegessen, abgehakt, gebucht) als eigene Einträge mit dem Startdatum des Plans in der ID, damit zwei
  Geräte nichts überschreiben; Häkchen abgelöster Pläne löscht der Server. Je Eintrag die neuere Fassung, bei gleichem
  Zeitpunkt die des Servers (`serverWinsTies`); Daten von vor dem Abgleich tragen den Zeitpunkt 0, so gelten beim ersten
  Abgleich Plan und Einstellungen des ersten Geräts. App: `lib/dataSync.ts` leitet die Einträge aus dem Zustand ab, jede
  Änderung läuft über `update` in `store.tsx` und bekommt einen Zeitpunkt; Abgleich beim Start, nach der Anmeldung, nach
  Änderungen, beim Öffnen des Profils und beim Zurückkehren in die App. Profil: Zeile zum Abgleich; Plan: „Schon ein
  Konto? Anmelden“ vor dem Fragebogen. Export und „Konto löschen“ mit Plan, Vorrat und Essgewohnheiten; Datenschutz B7.
  13 Server-Tests (226), 13 App-Tests (200), `npm run web:account` prüft zwei Browser mit einem Konto.
- [x] Eigene und importierte Rezepte, Favoriten (samt gespeicherten Community-Rezepten), übersetzte und mit KI
  verbesserte Texte abgleichen (Teil 5), nach demselben Muster (`lib/dataSync.ts`, neue Art im Server). Fotos eigener
  Rezepte gehören nicht in die Datenbank: beim Abgleich in den Bildspeicher (dem Konto zugeordnet, Pfad statt data-URI,
  vorher verkleinern), auf dem Gerät weiter offline sichtbar. Dabei „Kopie eines geteilten Rezepts behält den Pfad zum
  Foto“ (unten) lösen. – erledigt 27.11.2026: Arten `recipes` (je Rezept `{ recipe, sharedAs? }`, bis 100 KB ohne Foto,
  höchstens 3000), `favorites` (je Favorit, bei Community-Rezepten mit der Kopie, ohne Fotos vom Gerät) und `texts`
  (`t:`/`o:<Sprache>:<Rezept>`) in `POST /api/sync`. Fotos: Die App schickt eine data-URI einmal (bis rund 1,5 MB),
  der Server legt sie beim Speichern in den Bildspeicher (neue Schnittstelle `prepare` in `SyncStore`) und schickt die
  gespeicherte Fassung mit dem Pfad zurück; die App behält ihr Foto und merkt sich den Pfad (`image.server`), den sie
  danach statt des Fotos schickt – ändert ein anderes Gerät nur den Namen, bleibt das Foto, ersetzt es das Foto, gilt
  dessen. Jeder Eintrag hat seine eigene Datei (Kopien bekommen eine; damit ist die Kopie eines geteilten Rezepts
  gelöst), Fotos im Netz bleiben verlinkt, Unlesbares fällt auf dem Server weg; ersetzte Fotos, gelöschte Rezepte und
  „Konto löschen“ löschen die Dateien, scheitert das Speichern, auch die neuen. Beim ersten Abgleich mit einem Konto
  gehen die Fotos selbst (der Server kennt den Pfad vielleicht nicht), ohne doppelte Dateien. Große Fotos verteilt die
  App auf mehrere Anfragen (bis 4 MB je Art). Export mit Rezepten (Fotos als data-URI), Favoriten und Texten; Bilder
  mit `Cache-Control: private`; Datenschutz B7. „Vorher verkleinern“: Fotos verkleinert die App schon beim Aufnehmen
  (800 px), Vorschaubilder von Importen siehe „Ideen und Erkenntnisse“. 8 Server-Tests (234), 10 App-Tests (210),
  `npm run web:account` mit einer Kopie samt eigenem Foto und einem Favoriten in einem frischen Browser.
- [x] Eigene Fotos der Galerie (`myPhotos`) abgleichen (Teil 6): private („Nur ich“) mit dem Foto im Bildspeicher wie
  bei eigenen Rezepten (`prepare`, eigene Datei je Eintrag, offline sichtbar mit `server`), öffentliche nur als Eintrag
  mit `remoteId` (das Foto liegt schon in der Galerie) – dann kann man ein eigenes öffentliches Foto auch auf einem
  anderen Gerät löschen. Im Rezept und in `imageFor` ein eigenes Foto ohne Datei auf dem Gerät über die Galerie bzw. den
  Pfad zeigen. – erledigt 27.11.2026: Art `photos` in `POST /api/sync` (je Foto `{ recipeId, createdAt, public,
  remoteId?, uri? }`, höchstens 2000). Private wie Fotos eigener Rezepte (gemeinsame Stelle `storeImage`: data-URI
  einmal, dann Pfad, eigene Datei je Eintrag, Kopie bei fremdem Pfad). Von öffentlichen schickt die App nur `remoteId`;
  der Server schlägt das Foto vor der Transaktion in der Galerie nach (`FeedbackStore.galleryPhotos`) und trägt deren
  Pfad ein, wenn es dort zum selben Rezept gehört – eigene Datei keine, die der Galerie löscht er nie (gehört ihr).
  „Öffentlich machen“ löscht die private Datei. App: `lib/dataSync.ts` (`photoRecord` nur aus einfachen Werten, damit
  große Fotos nicht als JSON verglichen werden; `readPhoto`/`mergePhoto` wie bei Rezepten: auf dem aufnehmenden Gerät
  bleibt die data-URI, daneben `server`; ohne Bild vom Server erscheint ein neues Foto nicht). `imageFor` und die
  Galerie zeigen Pfade über `imageUrl` (ohne Server ein Platzhalter bzw. das nächste Bild); „Öffentlich machen“ nur, wo
  das Foto liegt (Ideen). Export mit `myPhotos` (private als data-URI), „Konto löschen“ samt Dateien, Datenschutz B7,
  Abgleich-Zeile im Profil nennt die Fotos (fünf Sprachen). 7 Server-Tests (241, SQLite und pg-mem), 5 App-Tests
  (215, gegen den echten Abgleich), `npm run web:account` mit einem „Nur ich“-Foto im frischen Browser.
- [x] Server-Adresse (Teil 7): `EXPO_PUBLIC_API_URL` beim Start bzw. Bauen, dazu im Profil änderbar; ohne Angabe wie
  bisher der Laptop im WLAN. Dabei die Abgleich-Marken an die Datenbank binden (unter „Ideen und Erkenntnisse“: „Neuer Server,
  alte Abgleich-Marken“). – erledigt 27.11.2026: Server: zufällige Kennung der Datenbank (`storage/identity.ts`, in
  `storage_meta`), `/api/diary/sync` und `/api/sync` nennen sie; nennt die App eine andere, übernimmt der Server nichts
  und sagt `reset`. App: Marken mit Kennung (`db`), bei `reset` alles von vorn (eigene Fotos als Bild), Marken einer
  älteren Fassung einmal von vorn, ein älterer Server ohne Kennung bekommt weiter nur Neues. Dazu bei gleichem Zeitpunkt
  die Fassung mit dem Foto selbst, wenn die gespeicherte keins hat (`incomingWinsTie`, Rezepte und private Fotos der
  Galerie) – sonst verlöre ein Umzug Fotos, wenn zuerst ein Gerät abgleicht, das sie nur als Pfad kennt. Adresse
  (`lib/serverAddress.ts`): im Profil eingetragen → `EXPO_PUBLIC_API_URL` (auch `app/.env.local`, `off` = ohne Server) →
  der Rechner mit Expo → in der exportierten Web-Version keiner; Pages-Workflow mit der Repository-Variable
  `FOODTRACKER_API_URL`. Neuer Bildschirm 👤 Profil → 🖥️ Server (fünf Sprachen): Adresse prüfen (`GET /api/health` ohne
  Geräte-ID und ohne Anmeldung) und verwenden, „Trotzdem verwenden“, „Zurück zur Standard-Adresse“; ohne `http://`
  http im eigenen Netz, sonst https; aus einer https-Seite kein Server ohne https. Beim Wechsel abmelden (auch beim
  bisherigen Server; Anmeldungen gelten nur für den Server, bei dem sie entstanden), eigene Geräte-ID je Adresse
  (kryptografisch zufällig, `lib/deviceId.ts`), Anfragen erst, wenn Adresse und Geräte-ID geladen sind. Datenschutz
  (Abschnitt 2 und B1). 7 Server-Tests (248), 17 App-Tests (232); `npm run web:account` mit zweitem Test-Server:
  Wechsel, Umzug auf eine leere Datenbank, zurück.

**9.3 Bereit fürs Internet (vorbereiten, nicht deployen)**

- [x] Dockerfile und Health-Check für den Server; `CORS_ORIGINS` für die Web-Version (`https://bennitut.github.io`)
  und eigene Domains. – erledigt 27.11.2026: `server/Dockerfile` mit Node.js 26 (LTS): TypeScript mit `npm run build`
  nach `dist/` übersetzt, im Image nur `dist/`, die Pakete für den Betrieb und `package.json`; läuft als `node`,
  beschreiben darf er nur `/app/data` (Volume für SQLite und Fotos); `.dockerignore` lässt nur `package*.json`,
  `tsconfig*.json` und `src/` hinein (nie `.env` oder `data/`). Health-Check: neues Lebenszeichen `GET
  /api/health/live` ohne Datenbank und KI (eine kostenlose Datenbank wie Neon darf schlafen, Ollama hinter einem Tunnel
  bekommt keine Anfragen), `HEALTHCHECK` alle 30 s über `dist/healthcheck.js`. Im Image `NODE_ENV=production` – dann
  wirkt `ALLOW_DEV_LOGIN` nicht (`src/runtime.ts`, die Startmeldung sagt es) – und `CORS_ORIGINS=https://bennitut.github.io`;
  eigene Domains: die Variable setzen und die Pages-Adresse mit aufzählen. Startmeldung im Container mit Port statt
  WLAN, ohne Firewall und Test am iPhone; neue Zeile „Browser (CORS)“ (auch auf dem Laptop), Ollama-Adresse ohne
  Zugangsdaten. Ohne Docker: `npm run build`, `npm run start:prod`. README „Server im Internet (Docker)“. 13
  Server-Tests (261); `npm run docker:smoke` baut das Image und prüft es als Container (healthy, nicht root, CORS,
  Dev-Login aus, ein Konto bleibt nach dem Ersetzen des Containers angemeldet, rasches Ende auf SIGTERM) – grün.
- [x] Fotos auf Cloud-Diensten ohne dauerhafte Dateien (z. B. Render gratis): eine zweite Fassung von `ImageStore`
  (`storage/images.ts`) für einen Objektspeicher mit S3-Schnittstelle – aktuelle Gratis-Angebote per Websuche prüfen
  (wo eine Kreditkarte verlangt wird, ehrlich sagen); ohne neue native Pakete, Tests ohne echten Dienst. In
  `SERVER-HOSTING.md`: beim Umzug des Servers den Ordner `data/photos/` mitnehmen bzw. in den Objektspeicher kopieren.
  – erledigt 27.11.2026: `storage/objectStorage.ts` (`ObjectImageStore`) mit `S3_ENDPOINT`, `S3_BUCKET`,
  `S3_ACCESS_KEY_ID` und `S3_SECRET_ACCESS_KEY`, dazu `S3_REGION` (bei R2, Backblaze, Neon und AWS aus der Adresse) und
  `S3_PREFIX`. Ohne AWS-SDK und ohne neue Pakete: Signatur nach AWS Signature Version 4 selbst gerechnet
  (`storage/sigv4.ts`, geprüft mit den vier Beispielen der AWS-Doku), Adressen im Pfad-Stil (Neon und Supabase können
  nur den), bis zu zwei Wiederholungen bei Netzfehlern und HTTP 429/5xx. Beim Start eine Probe speichern, lesen und
  löschen und ein fehlendes Foto lesen (403 statt 404 heißt: Schlüssel ohne Recht zum Auflisten); scheitert das,
  startet der Server nicht und nennt die vermutlich falsche Variable, die Startmeldung zeigt Bucket und Adresse ohne
  Schlüssel. Der Ordner prüft beim Start, ob er beschreibbar ist. Neu `ImageStore.list()` und `npm run photos:copy --
  in-objektspeicher` bzw. `in-ordner` (kopiert nur Fehlendes, löscht nichts) – damit ist der Umzug der Fotos gelöst,
  die Anleitung dazu kommt in `SERVER-HOSTING.md`. Gratis-Angebote mit „Kreditkarte ja/nein“ im README („Fotos im
  Objektspeicher“): Neon 5 GB, Cloudflare R2 10 GB (Zahlungsmethode nötig), Backblaze B2 10 GB, Supabase 1 GB.
  Datenschutz B1 mit Platzhalter für den Ort der Fotos. 21 Server-Tests (282) gegen einen nachgebauten Objektspeicher
  über HTTP, der jede Signatur nachrechnet; zusätzlich gegen moto (Nachbau von S3 in Python, prüft Signaturen wie AWS)
  und als Docker-Container geprüft, `npm run docker:smoke` grün.
- [x] `docs/SERVER-HOSTING.md` auf Deutsch, Schritt für Schritt, zwei kostenlose Wege mit ehrlichen Grenzen:
  (a) Laptop plus Cloudflare Tunnel (KI kostenlos über Ollama auf der GPU, aber nur erreichbar, solange der Laptop
  läuft); (b) kostenloser Cloud-Dienst mit kostenloser Postgres-Datenbank (aktuelle Gratis-Angebote per Websuche prüfen,
  z. B. Render plus Neon; Schlafmodus, Speicher- und Rechenlimits, wo eine Kreditkarte verlangt wird). Ehrlich: Ohne GPU
  braucht die KI dort die Claude-API (kostet API-Geld) oder eine Weiterleitung an Ollama auf dem Laptop (`OLLAMA_URL` auf
  die Tunnel-Adresse, mit geheimem Schlüssel) – als Option vorsehen. Klar abgrenzen, was Benjamin selbst tun muss.
  – erledigt 27.11.2026: Anleitung mit Vergleichstabelle, Schritten mit 👤 für das, was nur Benjamin tun kann, und
  ehrlichen Grenzen (Stand laut den Seiten der Dienste): Quick Tunnel ohne Konto, aber neue Adresse bei jedem Start,
  höchstens 200 Anfragen gleichzeitig, Cloudflare bricht nach 125 s ohne Antwort ab (524); feste Adresse mit eigener
  Domain (kostet) oder Tailscale Funnel (gratis, Beta, ungeprüft). Render gratis ohne Zahlungsmethode: Schlaf nach
  15 min (rund 1 min Aufwachen), 750 h im Monat, 512 MB, Dateien flüchtig, Mail-Ports 25/465/587 gesperrt (Ausweg Port
  2525, z. B. Brevo); Neon gratis ohne Kreditkarte: 1 GB, 100 CU-Stunden, 5 GB Datentransfer zusammen mit den Fotos,
  Schlaf nach 5 min. Dazu Umzug (ehrlich: Konten neu registrieren), Sichern (auch `pg_dump` und `photos:copy`), Kennung
  nach einer älteren Sicherung löschen, Prüfliste und Kosten. „KI vom Laptop“: `npm run ollama:relay`
  (`server/src/ai/relay.ts`, nur 127.0.0.1:11435, nur `GET /api/tags`, `GET /api/version`, `POST /api/chat`, Schlüssel
  als Bearer-Token mit 256 Bit, beim ersten Start in `server/.env`), beim Server `OLLAMA_API_KEY` – nur über https bzw.
  im eigenen Netz, sonst startet er nicht; abgelehnter Schlüssel in Startmeldung und `/api/health`. Dev-Login gibt es
  über Tunnel oder Proxy nie (Header wie `CF-Connecting-IP`, `X-Forwarded-For`), auch mit `ALLOW_DEV_LOGIN=1`.
  17 Server-Tests (299); Weiterleitung und Server mit richtigem und falschem Schlüssel von Hand gegen ein nachgebautes
  Ollama geprüft.
- [x] Sicherheit im Server: nur über HTTPS, Rate-Limits, Größenbegrenzung für Uploads, keine Geheimnisse im Repo, Logs
  ohne Passwörter, Tokens oder E-Mail-Adressen (`OLLAMA_URL` ist seit 27.11. erledigt: Schlüssel im Header, Adressen in
  Meldungen ohne Pfad) und `TRUST_PROXY` ohne fälschbares `CF-Connecting-IP` (dabei prüfen, welche Header Render und
  Tailscale Funnel setzen). – erledigt 27.11.2026: **https** (`http/security.ts`): Meldet ein Proxy „http“
  (`X-Forwarded-Proto`, `Forwarded`, `CF-Visitor`) bei einer öffentlichen Adresse oder über Cloudflare, leitet der
  Server GET/HEAD mit 308 um, sonst 403 `https_required`; über https HSTS (ein Jahr); im eigenen Netz ohne Proxy wie
  bisher. Die App nimmt unter Profil → Server kein `http://` ins Internet an (neuer Fehler `https`; Namen ohne Punkt,
  `.local`, `.lan`, `.fritz.box` und private IPv6 zählen als eigenes Netz). **Header** jeder Antwort (nosniff,
  no-referrer, `X-Frame-Options: DENY`, CSP `default-src 'none'`). **Rate-Limits** (`http/rateLimit.ts`): alle
  Anfragen je Adresse als Token-Eimer (600, dann 2/s; nicht `/api/health/live`), KI und Plan je Adresse und Konto
  (`AI_REQUESTS_PER_HOUR`, Standard 40), Fotos/geteilte Rezepte/Meldungen 60 pro Stunde, Tagebuch-Sicherung ohne Konto
  20 000 Einträge pro Stunde; IPv6 je /64; Zähler höchstens Zeitfenster plus eine Minute im Speicher. **Größengrenzen**
  je Schnittstelle (32 MB Abgleich … 512 KB sonst, 413 `payload_too_large` statt bisher 500). **Protokolle**
  (`log.ts`): unerwartete Fehler geschwärzt und nur mit dem Muster der Route, kaputtes JSON als 400 ohne Protokoll
  (`JSON.parse` zitiert sonst z. B. das Passwort). **`TRUST_PROXY`** (`http/proxy.ts`): `cloudflare` = nur
  `CF-Connecting-IP`, Zahl n = n-ter Eintrag von hinten in `X-Forwarded-For`, Unbekanntes startet nicht; einmal ein
  Hinweis ohne Adressen, wenn der Wert nicht zum Weg passt. Render läuft laut Berichten von Nutzer:innen hinter
  Cloudflare (`X-Forwarded-For` hängt dort nur an) → `cloudflare`; welche Header Tailscale Funnel setzt, dokumentiert
  Tailscale nicht (vermutlich `1`, ungeprüft). **Repository**: `.gitignore` mit `.env.*` und Datenbanken,
  `test/repoSecrets.test.ts` prüft alle eingecheckten Dateien. Datenschutz B1 um die Zähler ergänzt. 29 Server-Tests
  (328), 1 App-Test (233), Web-Rauchtest und `npm run web:account` grün, übersetzter Server von Hand geprüft.
- [x] Datenschutz-Entwurf um Konten, Speicherung, Hosting-Anbieter und Reel-Import ergänzen – dazu B1 und B3 für die
  Wege aus `SERVER-HOSTING.md` (Cloudflare als Tunnel bei Weg a und bei „KI vom Laptop“; KI dann auf dem Laptop des
  Betreibers statt „auf dem Server“, womöglich „Fassung der Einwilligung erhöhen“). B2 („Konto“) in
  `app/src/legal/texte.ts` und `docs/recht/datenschutz.md` ist seit 26.11.2026 auf dem Stand (E-Mail und Passwort mit
  scrypt-Prüfwert, Code per Mail-Dienst, Sitzung im Schlüsselbund bzw. in localStorage, Übernahme der Gerätedaten beim
  Anmelden, Export und Löschen im Profil), B1 nennt seit 27.11.2026 die Zähler gegen Missbrauch. – erledigt
  27.11.2026: Neu in `app/src/legal/angaben.ts` `BETRIEB` (keine persönlichen Angaben): `weg` „a“ (Laptop mit
  Cloudflare Tunnel) oder „b“ (Render mit Neon), `ki` „claude“, „ollama“, „ollama-laptop“ (KI vom Laptop, nur Weg b)
  oder „keine“; leer = `[[ENTSCHEIDUNG]]`, Teil B bleibt Entwurf. Danach richten sich „Kurz gesagt“ mit Server
  (Sicherung, Abgleich, Einwilligung, Betrieb – der alte Prüfpunkt dazu ist weg), B1 und B3 in `texte.ts`;
  `docs/recht/datenschutz.md` zeigt beide Wege und alle KI-Varianten, ein Test hält die Absätze gleich. Angaben laut
  den Seiten der Dienste (abgerufen am 27.11.2026, Quellen in `docs/recht/README.md`): Cloudflare (DPA Fassung 6.4,
  Data Privacy Framework und Standardvertragsklauseln; https endet bei Cloudflare), Render (DPA Teil der
  Nutzungsbedingungen, Verarbeitung „hauptsächlich in den USA“, zertifiziert seit 06.01.2025), Neon (inzwischen
  Verträge der Databricks, Inc.), Anthropic (im EWR die Anthropic Ireland, Limited; DPA Teil der Commercial Terms,
  Standardvertragsklauseln, kein Training) – damit ist der Prüfpunkt zu Anthropic erledigt. Neue `[[PRÜFEN]]`: Vertrag
  mit Cloudflare (nur mit Konto, ein Quick Tunnel ist laut Cloudflare nur zum Testen), Vertrag und
  Unterauftragsverarbeiter bei Neon bzw. Databricks, Protokolle bei Render. Einwilligung in **Fassung 2** (App und
  Server): Der Dialog nennt „KI vom Laptop“ als dritte Möglichkeit (fünf Sprachen), die App fragt einmal neu. Der
  Reel-Import kommt mit 9.4 in B3 (dort schon vorgesehen). 10 App-Tests (243), `npm run web:account` mit Fassung 2 grün.

- [x] Abgleich über verschiedene Fassungen von App und Server (unter „Ideen und Erkenntnisse“: „Neuere App, älterer
  Server“ – dort steht, dass es vor dem Server im Internet erledigt sein soll): Der Server übergeht unbekannte Arten,
  die App merkt sich je Sitzung, welche Arten der Server kennt, und wartet bei den anderen. – erledigt 03.12.2026:
  Server: `kinds` in `UserDataSyncBody` ohne `.strict()` – unbekannte Arten fallen weg, die Antwort nennt nur die
  bekannten. App: `syncData` liefert `{ apply, unknown }` – Arten ohne Antwort und solche, wegen derer ein Server bis
  03.12.2026 mit 400 ablehnte (`unrecognized_keys` bei „kinds“, `unknownKindsIn`; dann dieselben Einträge ohne sie noch
  einmal), behalten Marke und wartende Änderungen; Option `skip`. `store.tsx` merkt sie für die Sitzung
  (`serverLacks`) und lässt sie bei `pendingChanges`, `syncedWith` und `lastSynced` aus – kein Abgleich in Schleife;
  neu gefragt beim Start, im Profil, beim Zurückkehren in die App und mit anderem Server. Eine Antwort ohne `kinds`
  (Seite eines Proxys) zählt als Fehler. Profil: „Zuletzt abgeglichen … – außer <Arten>: Das kennt dieser Server noch
  nicht …“ (fünf Sprachen); README „Neuere App, älterer Server“. 1 Server-Test (329), 3 App-Tests (246), `npm run
  web:account` stellt den älteren Server mit `page.route` nach (Favorit kommt an, Foto wartet, keine Anfragen in
  Schleife, nach dem Update kommt das Foto) – damit ist 9.3 fertig.

**9.4 Import von Instagram-Reels, TikTok und YouTube Shorts**

- [x] App: Link einfügen (in Expo Go zusätzlich einen kopierten Link aus der Zwischenablage anbieten; ein echtes
  Teilen-Ziel braucht einen eigenen Build → „Ideen und Erkenntnisse“) und alternativ das Video selbst hochladen
  (gespeichertes Reel oder Bildschirmaufnahme aus der Mediathek). – erledigt 03.12.2026: `expo-clipboard` (in Expo Go
  enthalten): neben dem Feld „📋 Einfügen“, auf dem iPhone ab iOS 16 der Einfügen-Knopf von iOS (ohne die Frage „…
  möchte einfügen“); liegt ein Link in der Zwischenablage, sagt die App es (`hasUrlAsync`, löst die Frage nicht aus –
  auch beim Zurückkehren aus Instagram). `lib/socialLink.ts`: Link in geteiltem Text finden (auch ohne „https://“ und
  mit Satzzeichen), Plattform nach Host (Instagram, TikTok, YouTube; keine Täuschung durch ähnliche Namen), Tracking weg
  (`igsh`, `_t`, `sender_device` …, bei YouTube alles außer `v`), Prüfung vor dem Absenden mit Hinweis (erkannt, kein
  Link, Website, „liest dein Server noch nicht“). Die App schickt nur Links, die der Server in `GET /api/health` unter
  `import.platforms` nennt – ältere Server ohne Angabe: Instagram und TikTok; damit ist YouTube in der App fertig, sobald
  Teil 2 es im Server nennt. **Teilen an die Web-App:** `share_target` im Manifest (GET auf `/recipe/import` mit `url`,
  `text`, `title`, mit Unterpfad bei Pages) – installiert auf Android erscheint FoodTracker im „Teilen“-Menü, der Link
  landet im Feld. **Video:** gespeichertes Reel oder Bildschirmaufnahme jetzt auch im Browser (`lib/videoFrames.ts`:
  `<video>` und `<canvas>`, höchstens 1280 Pixel, JPEG 0,7); im Browser liefert expo-image-picker die Dauer in Sekunden
  (`lib/videoImport.ts`). Gewähltes Video mit Name und Dauer, „Entfernen“; auf dem iPhone fragt die App vorher nach der
  Mediathek (laut Expo-Doku nötig fürs Originalvideo); unlesbare Videos mit Hinweis (im Browser auf HEVC). Das ganze Video mit Ton hochladen kommt mit Teil 3 (braucht den Server). Hinweistexte in dunklerem Orange
  (`colors.warningText`, Kontrast 4,9 : 1). Fünf Sprachen. 13 App-Tests (259); der Web-Rauchtest spielt den Import mit
  nachgestelltem Server durch (Teilen, Zwischenablage, YouTube je Server, 6 Einzelbilder aus einem WebM, Einwilligung,
  Anfrage mit bereinigtem Link, Speichern).
- [x] Server bei einem Link: nur öffentlich zugängliche Angaben ohne Anmeldung (oEmbed, Open-Graph-Titel und
  -Beschreibung, bei YouTube die öffentliche Seite). Keine Anmeldung bei Instagram oder TikTok, keine Umgehung von
  Sperren, kein Herunterladen der Videos mit Werkzeugen wie yt-dlp. Reicht die Beschreibung nicht, bittet die App, das
  Video hochzuladen oder die Caption einzufügen. Dazu `import: { platforms: ["instagram", "tiktok", "youtube"] }` in
  `GET /api/health` (die App nimmt YouTube-Links erst dann, Teil 1) und die Texte `errors.social_unsupported_url` und
  `recipes.importRecipe` („📲 Aus Instagram/TikTok“) um YouTube ergänzen. – erledigt 03.12.2026:
  `server/src/social/fetchPost.ts` liest YouTube (Videos, Shorts, `youtu.be`; nur Links zu einem einzelnen Video):
  Titel, Kanal und Vorschaubild über oEmbed (ohne Schlüssel), die Beschreibung mit `YOUTUBE_API_KEY` über die offizielle
  YouTube Data API (`videos.list`, 1 von 10.000 Einheiten am Tag, ohne Kosten), sonst aus `videoDetails` der
  öffentlichen Seite – nur für genau dieses Video, ohne Cookies; Cookie-Abfrage (EU) und das Gerüst, das YouTube Servern
  seit Ende 2025 teils schickt, umgeht der Server nicht. Link im Rezept ohne Tracking (`watch?v=…` bzw. `shorts/…`),
  `source.platform: "youtube"`. Instagram: Die Anmeldeseite (Weiterleitung, `og:url` eines anderen Beitrags) zählt
  nicht mehr als Beitrag; Open Graph liest jetzt auch `og:title` und `name=`, Apostrophe in `content="…"` schnitten
  Captions vorher ab. Seiten höchstens 4 MB (gestreamt, der Anfang reicht). Ohne lesbare Beschreibung (auch nur
  Hashtags und Links), eigenen Text und Einzelbilder fragt der Server die KI nicht, sondern antwortet `422
  social_caption_missing` mit Plattform und Titel; die App nennt den Titel und bittet um Caption oder Video. Findet die
  KI kein Rezept und ging nur der Link mit, fragt die App, ob es nur im Video steht (`lib/socialLink.ts`,
  `importProblem`); die KI soll kein Rezept mehr aus einem Titel allein erfinden. Die Einwilligung nennt jetzt auch den
  Titel (ohne neue Fassung: dieselben öffentlichen Angaben, derselbe Empfänger). Fünf Sprachen; README,
  `.env.example`, `docs/SERVER-HOSTING.md` („Rezept-Import aus YouTube“: Schlüssel anlegen), Datenschutz B3. 19
  Server-Tests (348), 2 App-Tests (261); der Web-Rauchtest spielt beide Hinweise durch.
- [x] Server bei einem hochgeladenen Video (Teil 3, Server): mit ffmpeg Ton und einige Standbilder; Transkription über
  eine austauschbare Stelle (Whisper lokal, z. B. über transformers.js auf der CPU, oder ein Whisper-Server unter
  `WHISPER_URL`; Wahl im PR begründen); eingeblendeten Text über das Bildmodell der KI-Stelle; daraus mit demselben
  Zod-Schema ein Rezept. Ohne KI `ai_not_configured`. Als Hintergrundauftrag mit Statusabfrage. – erledigt 04.12.2026:
  `POST /api/recipes/import/video` (Sprache, Beschreibung, Link, Größe und Dauer – zu Großes und zu Langes gleich
  abgelehnt) legt einen Auftrag an, `PUT …/<id>` schreibt das Video Stück für Stück in eine Datei (`VIDEO_MAX_MB`,
  Standard 90 MB unter den 100 MB von Cloudflare; die allgemeine Grenze von 512 KB, die Anfragen ohne Content-Length im
  Speicher puffert, gilt hier nicht), `GET …/<id>` meldet Schritt (probe, frames, audio, transcribe, recipe),
  Fortschritt, Platz in der Warteschlange und am Ende Rezept, Autor:in, `transcript` und Zahl der Standbilder bzw. den
  Fehlercode, `DELETE` bricht ab (`video/jobs.ts`). Nacheinander ausgewertet (`video/pipeline.ts`): Dauer prüfen
  (`VIDEO_MAX_MINUTES`, Standard 10), 6/8/10 Standbilder je nach Länge (höchstens 1280 Pixel), Ton als WAV 16 kHz
  mono an Whisper, dann Standbilder, Gesprochenes (höchstens 8000 Zeichen), Beschreibung und – mit Link – die
  öffentlichen Angaben zum Beitrag an `importRecipe` (gleiches Schema). **Whisper:** whisper.cpp (`whisper-server`,
  Sprache „auto“) oder OpenAI-kompatibel (`ai/whisper.ts`) – kein transformers.js im Server (native Pakete, Modell von
  Hugging Face, zu viel Arbeitsspeicher für Render gratis; whisper.cpp läuft auf der Grafikkarte des Laptops); fällt
  Whisper aus, kommt das Rezept aus Bildern und Beschreibung. **Sicherheit:** nur MP4/MOV/3GP und WebM/Matroska,
  erkannt an den ersten Bytes, ffmpeg mit festem Format (`-f`), `-protocol_whitelist file`, `-max_pixels` und
  Zeitlimits, ohne Shell – eine als Video getarnte HLS-Playlist liest keine Dateien des Servers (Test). Je Gerät bzw.
  Konto zwei offene Aufträge, insgesamt fünf, ein Auftrag zählt als KI-Anfrage; „fertig“ erst, wenn Video, Ton und
  Standbilder gelöscht sind, Ergebnisse 30 Minuten, nicht hochgeladene Aufträge 15 Minuten, Reste eines Absturzes
  räumt der Server beim Start weg. Einwilligung: `VIDEO_IMPORT_CONSENT_VERSION = 3` nur für diesen Weg (`X-AI-Consent:
  3`), die übrigen KI-Funktionen bleiben bei 2, bis die App fragt. `/api/health` nennt `import.video` (`maxBytes`,
  `maxSeconds`, `transcription`), die Startmeldung eine Zeile „Video-Import“ (mit `winget install Gyan.FFmpeg`, falls
  ffmpeg fehlt). Dockerfile mit ffmpeg (Debian, rund 460 MB mehr); `npm run docker:smoke` prüft ffmpeg, ffprobe und
  `/api/health` im Container – grün. `.env.example`, README („Video-Import mit Ton“, whisper.cpp unter Windows),
  `SERVER-HOSTING.md`. 53 Server-Tests (401; ffmpeg-Tests laufen nur, wo ffmpeg installiert ist), von Hand mit echtem
  Server, nachgebautem Ollama und Whisper geprüft (MP4 mit Content-Length, WebM ohne, 413 angekündigt und gestreamt).
- [x] App: hochgeladenes Video (Teil 3, App). Meldet der Server `import.video` in `/api/health`, lädt die App das
  gewählte Video selbst hoch (mit Ton) statt der Einzelbilder; älteren Servern schickt sie weiter Einzelbilder
  (`lib/videoFrames.ts`). Ablauf: `POST /api/recipes/import/video` (mit `size` aus `asset.fileSize` und `durationMs`,
  zu Großes gleich mit Hinweis), dann `PUT` mit Fortschritt beim Hochladen (im Browser `XMLHttpRequest` mit
  `upload.onprogress`, die Datei als `asset.file`; auf dem Handy `asset.uri` – Upload mit Fortschritt laut Doku zur
  Expo-Version von `expo-file-system` prüfen), danach alle paar Sekunden `GET` mit Text je Schritt (Bilder, Ton,
  Spracherkennung, KI) und „Abbrechen“ (`DELETE`); `404` heißt: Server neu gestartet, noch einmal versuchen. Hinweis zu
  `transcript` („ohne Ton ausgewertet“). Einwilligung Fassung 3: `AI_CONSENT_VERSION` in `app/src/lib/aiConsent.ts`
  auf 3 (dann auch im Server angleichen), Dialogtext und B3 nennen Ton und Standbilder, Spracherkennung (Whisper auf dem
  Server bzw. Laptop des Betreibers) und das Löschen gleich nach der Auswertung (fünf Sprachen). Fehlercodes
  `video_*` in den Texten. Web-Rauchtest mit nachgestelltem Server. – erledigt 04.12.2026: `lib/videoJob.ts` (ohne
  native Module): `videoImportSupport` liest `import.video`, `videoPlan` entscheidet „hochladen“ oder – älterer Server,
  zu groß, zu lang (mit Hinweis) – Einzelbilder wie bisher; `runVideoJob` legt an, lädt hoch, fragt alle 2 Sekunden
  nach (bis zu 3 WLAN-Aussetzer hintereinander), meldet jeden Schritt; Abbrechen, Verlassen des Bildschirms und Fehler
  beim Hochladen löschen den Auftrag (`DELETE`), `404` heißt `video_job_lost` („neu gestartet, bitte noch einmal“), 413
  heißt `video_too_large`. `lib/videoUpload.ts`: auf dem Handy `File.createUploadTask` aus `expo-file-system` (in Expo
  Go, `PUT` mit dem Video als Inhalt, Fortschritt, im Vordergrund), im Browser `XMLHttpRequest` mit
  `upload.onprogress` und `asset.file`. Import-Bildschirm: Zeile „✓ Name · 0:42 · 48 MB · Bilder und Ton werden auf dem
  Server ausgewertet“, Text je Schritt mit Balken, „Abbrechen“, danach der Hinweis zum Ton (`transcript`). Einwilligung
  **Fassung 3** in der App (Dialog nennt Video mit Ton, Standbilder, Whisper und das Löschen); der Server verlangt sie
  weiter nur für den Video-Import – ältere Apps mit Fassung 2 behalten die übrigen KI-Funktionen (Test). Datenschutz B3
  und `docs/recht/datenschutz.md` mit eigenem Absatz zum Video. Fehlertexte `video_*` und `errors.cancelled`, Grenzen in
  MB und Minuten (`errorParams`), fünf Sprachen. 17 App-Tests (278); der Web-Rauchtest lädt ein WebM an einen echten
  kleinen Server hoch (Playwright sieht beim Abfangen keine Dateien) und prüft Einwilligung 3, Größe, Dauer, Typ,
  Schritte, Hinweis zum Ton, Abbrechen und zu große Videos.
- [x] Quelle und Link im importierten Rezept speichern; das hochgeladene Video nach der Auswertung löschen. Tests mit
  kurzen, selbst erzeugten Testvideos (ffmpeg `testsrc`, Stille oder Sprachsynthese) und nachgebauten KI-Antworten.
  – erledigt 04.12.2026: Mit Link im Auftrag kommen Quelle (`source.url`, `source.platform`) und Link zum Beitrag ins
  Rezept, auch wenn sich der Beitrag selbst nicht lesen lässt (Link ohne Tracking); die App speichert sie wie beim
  Import aus einem Link. Video, Ton und Standbilder sind gelöscht, bevor der Auftrag „fertig“ meldet (Test prüft den
  leeren Ordner, auch nach Fehlern und Abbruch). Tests mit selbst erzeugten Videos (Testbild mit Sinuston, ohne Ton,
  WebM, abgeschnitten, getarnte Playlist) und nachgebautem Ollama und Whisper.

**9.5 Prüfen und berichten**

- [x] Alle Checks, dazu ein End-to-End-Test im Browser mit laufendem Server: registrieren, Daten anlegen, abmelden,
  Browserdaten löschen, neu anmelden, Daten sind wieder da; Reel-Import mit einem Testvideo. Im PR „In 5 Minuten
  testen“ um Konto und Reel-Import ergänzen und Benjamin per Auswahlmenü fragen, welchen Hosting-Weg aus
  `SERVER-HOSTING.md` er nehmen will (a oder b). – erledigt 04.12.2026: `npm run web:e2e` (`app/scripts/web-e2e.cjs`,
  Port 3919, rund 30 s plus Bauen): Konto anlegen; Fragebogen und Monatsplan, eine Mahlzeit „Gegessen“ (Tagebuch), zwei
  Zeilen abgehakt und gebucht, ein Favorit; warten, bis alles beim Server ist; abmelden, Browserdaten löschen (in
  Chromium `Storage.clearDataForOrigin`, alles der Seite), neu anmelden über den Hinweis im leeren Plan – derselbe Plan
  mit 90 Mahlzeiten, Tagebuch, Häkchen, gebuchte Zeilen, Vorrat und Favorit sind wieder da. Dann der Reel-Import mit
  einem selbst erzeugten Testvideo (8 s WebM mit Ton): Die App lädt es hoch, der Server arbeitet mit echtem ffmpeg,
  Whisper und Ollama sind nachgebaut (geprüft: WAV und „auto“ an Whisper, 6 JPEG-Standbilder, Gesprochenes ohne
  `[MUSIC]` und die Beschreibung an die KI, ohne Streaming und Denken, mit JSON-Schema), danach kein Ordner des Videos
  mehr auf dem Server, das Rezept im Konto; nach erneutem Löschen und Anmelden ist es wieder da. Ohne Link zu
  Instagram, damit der Test keine echte Plattform anfragt (Link und Quelle prüfen Server-Tests und Web-Rauchtest).
  Gegenprobe: Gibt der Server das Gesprochene nicht an die KI bzw. übernimmt die App den Vorrat beim Abgleich nicht,
  schlägt der Test fehl. `npm run lint` prüft jetzt auch `scripts/` und `app.config.js` (`expo lint` nahm ohne Pfade
  nur `src/`; ein fehlendes `require("node:buffer")` fiel so nicht auf). Alle Checks grün: Server 401, App 278,
  Web-Export und Rauchtest, Pages-Build und Rauchtest unter `/Bennitut/`, `web:account`, `web:e2e`, Bundles für iOS und
  Android, expo-doctor 20/20, `docker:smoke` (Basis-Image vom Spiegel, Docker Hub antwortete 429). Die Frage nach dem
  Hosting-Weg steht oben unter „Offene Fragen“ (ein Auswahlmenü gab es in diesem Lauf nicht), „In 5 Minuten testen“
  im PR beschreibt Konto und Reel-Import – damit ist Vorrang 1 fertig.

**Danach, sobald der Server steht (Server-Themen)**

- [x] Kontaktformular in App und Web-Version (Vorrang 2, Antwort 6): Nachricht an den Server, von dort per E-Mail weiter
  oder zum Abholen abgelegt. Ist es fertig, Benjamin per Auswahlmenü fragen, ob die Telefonnummer aus dem Impressum soll
  (Vorgabe: ja). – erledigt 04.12.2026: Server: `POST /api/contact` (Thema, Nachricht mit 10–5000 Zeichen, freiwillig Name
  und Antwortadresse, Sprache, Gerät; mit und ohne Konto, ohne Konto weder Geräte-ID noch IP-Adresse gespeichert),
  Migration 4 `contact_messages`. Mit `SMTP_*` und `CONTACT_EMAIL` im Hintergrund per E-Mail weiter (Reply-To =
  Antwortadresse, im Betreff nichts aus der Eingabe), danach gelöscht; sonst bzw. wenn die Mail scheitert, im
  Admin-Bereich (`GET /api/admin/contact`, „✓ Erledigt“ löscht). Höchstens 180 Tage (beim Start, täglich und bei jedem
  Zugriff aufgeräumt), höchstens 1000 Nachrichten (`503 contact_full`), 5 je Adresse und Stunde, 100 am Tag
  (`429 contact_rate_limited`); Konto löschen löscht mit (Fremdschlüssel), der Export enthält sie; `/api/health` meldet
  `contact: true`, die Startmeldung den Weg ohne die Adresse. App: 👤 Profil → ✉️ Kontakt (auch unter „Impressum &
  Datenschutz“), Prüfen wie der Server, angemeldet mit der Adresse des Kontos vorausgefüllt; ohne Server, mit älterem
  Server oder nach einem Fehler „✉️ Mit der E-Mail-App senden“ (mailto mit Betreff, Text und Name an die Adresse aus dem
  Impressum). Admin-Bereich: Reiter „Nachrichten“ mit „✉️ Antworten“ und „✓ Erledigt“. Fünf Sprachen. Rechtstexte:
  Absatz zu E-Mails in Abschnitt 1, B8 „Kontaktformular“; `zweiterKontakt: "Kontaktformular"` zeigt im Impressum einen
  Link zum Formular – nur mit Server, sonst fehlt der zweite Kontaktweg. Die Frage nach der Telefonnummer steht unter
  „Offene Fragen“ (Auswahlmenü gab es in diesem Lauf nicht; bis zur Antwort bleibt die Nummer). 22 Server-Tests (441),
  8 App-Tests (293), der Web-Rauchtest spielt das Formular ohne und mit nachgestelltem Server durch.

## Vorrang 2: Benjamins Antworten vom 24.11.2026, gegen 23:30 Uhr (10, im Chat per Auswahlmenü)

Nach Vorrang 1 in dieser Reihenfolge; Antwort 3 (kein Mindestalter) und 6 (Kontaktformular) gelten schon beim Bau von
Vorrang 1.

- [x] 1. Impressum **Variante B**: Die Texte sind umgestellt (24.11.2026), Benjamins Angaben stehen in
  `app/src/legal/angaben.ts` (Commit 69027d1, Rechtstexte-Tests grün). Nur noch prüfen: App und Web-Version zeigen kein
  „Entwurf“ mehr, `npm run web:pages` läuft durch; verbleibende `[[PRÜFEN]]`-Stellen im PR auflisten. Die Angaben
  nirgends sonst wiederholen. – erledigt 25.11.2026: `npm run web:pages` baut ohne `--entwurf`, der Rauchtest unter
  `/Bennitut/` findet Impressum und Datenschutzerklärung vollständig; „Entwurf“ steht nur noch bei Teil B (nur mit
  Server sichtbar, bis es den Server für andere gibt). Die elf `[[PRÜFEN]]`-Stellen stehen im PR.
- [x] 2. Rezeptfotos **Variante (a), selbst ausliefern** – eigener Abschnitt „Vorrang: Rezeptfotos selbst ausliefern“
  unten, fertig am 04.12.2026 (alle 177 Fotos aus dem eigenen Projekt).
- [x] 3. **Kein Mindestalter** (Benjamins Entscheidung, nachdem er die Folgen kannte): Die App bleibt für alle offen,
  auch Konto und KI-Funktionen. Keine Altersgrenze und keine Altersprüfung, aber der Hinweis, dass Kinder unter 14 und –
  für Gesundheitsdaten wie Allergien oder das Ernährungstagebuch – Minderjährige unter 18 nur mit Zustimmung eines
  Elternteils einwilligen (§ 4 Abs. 4 DSG, Art. 8 und 9 DSGVO). Die Platzhalter zum Mindestalter in `docs/recht/` und
  `app/src/legal/texte.ts` entsprechend ersetzen; Teil B der Datenschutzerklärung, Registrierung (9.1) und die
  Einwilligung vor den KI-Funktionen folgen dem. – erledigt 26.11.2026: Abschnitt „Mindestalter“ der
  Datenschutzerklärung (nur mit Server) sagt „kein Mindestalter“ samt Eltern-Hinweis, B3 beschreibt die Einwilligung vor
  der ersten KI-Funktion und den Widerruf im Profil; `docs/recht/README.md` Entscheidung 3 abgehakt. Der Hinweis steht
  bei der Registrierung und im Dialog vor der ersten KI-Funktion (9.1).
- [x] 4. „Löschen geht in der Web-Version nicht“: nicht dringend, nicht vorziehen – bleibt unter „Ideen und
  Erkenntnisse“.
- [x] 5. `start-test.cmd` holt den neuesten Stand selbst (Commits ac6a7b2 und 870bdc5 von Claude aus dem Chat) – erledigt
  24.11.2026, unter „Ideen und Erkenntnisse“.
- [x] 6. **Kontaktformular**, damit die Telefonnummer später wieder aus dem Impressum kann – steht bei den Server-Themen
  in Vorrang 1 („Danach“). – erledigt 04.12.2026: Formular in App und Web-Version, Nachrichten per E-Mail oder im
  Admin-Bereich (Einzelheiten bei Vorrang 1, „Danach“); die Frage nach der Telefonnummer unter „Offene Fragen“.

## Daueraufgabe: Tagesbericht als PDF (Benjamins Wunsch vom 23.11.2026) – beendet 01.01.2027

Entfällt für die Nachtschicht (Benjamins Wunsch vom 01.01.2027: nur ein Bericht am Tag, gegen 22 Uhr): kein
`make-report.cjs` mehr ausführen, keine PDF und keine Screenshots für den Tagesbericht committen, nichts verschicken. Den
Bericht erstellt allein die geplante Aufgabe „FoodTracker Tagesbericht“, samt eigenen Screenshots. Steht in einer Aufgabe noch
„Screenshots für den Tagesbericht“, ist das hinfällig; die übrigen Prüfungen bleiben. Die alten PDFs bleiben liegen.

## Daueraufgabe: Videos je Sprache (8.3, Teil 3, Benjamins Wunsch vom 24.11.2026)

Pro Lauf nach der obersten Aufgabe etwa 40 Rezepte: je Katalogrezept und Sprache ein passendes, öffentlich verfügbares
YouTube-Video, zuerst en, dann es, fr, it, dazu de, wo es fehlt. Kandidaten über die Websuche (`allowed_domains`
youtube.com); Verfügbarkeit, Originaltitel und Kanal per YouTube-oEmbed prüfen – die Websuche zeigt oft automatisch
übersetzte Titel, maßgeblich ist der Titel laut oEmbed. Titel in der Zielsprache und dasselbe Gericht; bei vegetarischen
und veganen Rezepten kein Fleisch und kein Fisch im Titel (Server-Test in fünf Sprachen, auch „con carne“). Kanäle, die
erkennbar in einer anderen Sprache sprechen, nicht nehmen. Eintragen in `server/src/data/videos/<sprache>.ts`, sortiert
wie der Katalog. Lieber kein Video als ein ungeprüftes.

Fortschritt (Rezepte mit Video, von 236): **de: 232** · **en: 231** · **es: 201** · **fr: 200** · **it: 161** – erster
Durchgang in allen fünf Sprachen fertig seit 18.12.2026.

- 24.11.2026: en +41 (Porridge mit Beeren bis Kürbis-Kokos-Suppe, Katalogreihenfolge). Ohne passendes Video: Quark mit
  Beeren und Walnüssen, Brötchen mit Hüttenkäse und Gurke (Treffer zeigen Paneer-Sandwiches). Weiter mit
  `kartoffel_lauch_suppe`.
- 24.11.2026 (abends): en +39 (Kartoffel-Lauch-Suppe bis Quesadillas), alle per oEmbed geprüft. Ohne passendes Video:
  Bergkäsebrot mit Apfel (Treffer zeigen gegrillte Cheddar-Sandwiches). Nahe Varianten genommen, wo das Gericht im
  Kern dasselbe ist: Kartoffeln mit Quark und Leinöl (statt Ofenkartoffeln mit Kräuterquark), Rösti mit Lauch und
  Gruyère, Frikadellen ohne Rotkohl, ungarische gefüllte Paprika, Burrito statt Wrap. Weiter mit `griechischer_salat`.
- 04.12.2026: en +41 (Griechischer Bauernsalat bis Quarkkeulchen), alle per oEmbed geprüft (englischer Originaltitel);
  bei vegetarischen und veganen Rezepten Treffer mit Wurst, Speck oder Sardellen übergangen. Ohne
  passendes Video: Topfenpalatschinken (Treffer nur auf Deutsch). Nahe Varianten: Kohlrouladen ohne Angabe der Füllung,
  gefüllte Auberginen mit Kichererbsen (ohne Bulgur), Kürbis-Tofu-Curry ohne „rot“ im Titel, Geschnetzeltes mit
  Pilzrahm ohne Rösti. Neue Untergrenze im Server-Test: 149 englische Videos. Weiter mit `vg_ricotta_toast`.
- 04.12.2026 (abends): en +19 (Ricotta-Toast bis Gefüllte Zucchini), alle per oEmbed geprüft (englischer
  Originaltitel). Ohne passendes Video: Spinatknödel (Treffer nur auf Deutsch und Italienisch). Übergangen: ein
  Schupfnudeln-Video, dessen Originaltitel Speck nennt – die Websuche zeigte einen übersetzten Titel ohne Speck. Nahe
  Varianten: Rahmspinat mit Spiegelei ohne Kartoffeln, Bulgur mit Halloumi und Kichererbsen, Zucchini-Schiffchen mit
  Spinat und Feta (ohne Reis), Zwiebelkuchen von einem veganen Kanal (ohne Speck). Kleinere Etappe als sonst, damit der
  Lauf im Nutzungslimit bleibt. Neue Untergrenze im Server-Test: 168. Weiter mit `vg_auberginen_joghurt`.
- 04.12.2026 (21 Uhr): en +20 (Gebratene Aubergine mit Joghurt bis Spaghetti Carbonara), alle per oEmbed geprüft
  (englischer Originaltitel). Zwei Treffer der Websuche hatten übersetzte Titel – das Original eines
  Frikassee-Videos ist deutsch, das einer Carbonara spanisch –, beide nicht genommen; ebenso Kanäle, die auf Hindi
  sprechen, und einer mit derbem Namen. Nahe Varianten: Aubergine mit Kichererbsen (Joghurt nicht im Titel), Eier-Curry
  ohne Reis, Enchiladas mit Pintobohnen, Spinat und Käse, Putenschnitzel mit Zitronen-Kapern-Soße und grünen Bohnen
  (ohne Bratkartoffeln), Hackbraten mit Soße statt glasierten Karotten, Lachs-Kartoffel-Gratin (Spinat nicht im
  Titel), Paprikahendl ohne Nockerln, Szegediner als Schweinefleisch-Sauerkraut-Gulasch. 20 statt 40, damit der Lauf
  im Nutzungslimit bleibt. Neue Untergrenze im Server-Test: 188. Weiter mit `m_lachs_sahne_nudeln`.
- 05.12.2026: en +18 (Nudeln mit Lachs-Sahne-Soße bis Bauernfrühstück), alle per oEmbed geprüft (englischer
  Originaltitel, Titel und Kanal unverändert aus der oEmbed-Antwort). Der erste Strammer-Max-Treffer war nicht mehr
  abrufbar (oEmbed 404); genommen ein englischer Beitrag, der das Gericht im Titel nennt. Übergangen: ein französischer
  Kanal (Hachis Parmentier „Recette“) und ein deutscher (Strammer Max). Nahe Varianten: Lachs-Spinat-Pasta ohne „Sahne“
  im Titel, Bourride als provenzalischer Fischtopf, mediterraner Lachs mit Couscous aus einem Topf statt aus dem Ofen,
  Köttbullar mit Kartoffelpüree, Thunfisch mit Frischkäse statt Quark, Ćevapčići ohne Paprikareis. Neue Untergrenze im
  Server-Test: 206. Weiter mit `w_japanisches_fruehstueck`.
- 05.12.2026 (3 Uhr): en +25 (Japanisches Frühstück bis Jerk Chicken) – **Englisch damit fertig** bis auf die fünf ohne
  passendes Video (Quark mit Beeren und Walnüssen, Brötchen mit Hüttenkäse und Gurke, Bergkäsebrot mit Apfel,
  Topfenpalatschinken, Spinatknödel). Alle per oEmbed geprüft, Titel und Kanal unverändert aus der oEmbed-Antwort.
  Übergangen: ein Kung-Pao-Video, dessen Originaltitel indonesisch ist (die Websuche zeigte ihn übersetzt), Biryani- und
  Shawarma-Videos von Kanälen, die erkennbar auf Urdu, Bengalisch oder Hindi sprechen. Nahe Varianten: japanisches
  Frühstück mit Tamagoyaki (Lachs nicht im Titel), Kofta bil Tahini (im Ofen in Tahinisauce, ohne Bulgur),
  Shawarma-Bowl mit Reis statt Teller, Fisch mit Chermoula (Kabeljau und Kartoffeln nicht im Titel), Enchiladas mit
  schwarzen Bohnen. Neue Untergrenze im Server-Test: 231. Weiter mit Spanisch ab `porridge_beeren`.
- 05.12.2026 (6 Uhr): es +34 (Porridge mit Beeren bis Pesto-Nudeln), alle per oEmbed geprüft, Titel und Kanal
  unverändert aus der oEmbed-Antwort (spanische Originaltitel). Ohne passendes Video: Süßkartoffel-Hash (Treffer zeigen
  Tortilla, Kuchen und Püree aus Süßkartoffeln), Burrito-Bowl und Halloumi-Gemüse-Pfanne (nur englische bzw. deutsche
  Treffer); nicht gesucht, weil es schon auf Englisch keins gab: Quark mit Beeren und Walnüssen, Brötchen mit
  Hüttenkäse und Gurke. Übergangen: ein Kichererbsen-Curry, das oEmbed mit 403 ablehnt, und bei vegetarischen Rezepten
  Treffer mit Chorizo, Jamón oder Hähnchen. Nahe Varianten: Joghurt mit Hafer und Apfel als „postres individuales“,
  Bircher-Müsli in veganer Fassung, Bratkartoffeln als „patatas a lo pobre“ mit Eiern, Lachs mit Rahmspinat (ohne
  Reis), Quinoa-Buddha-Bowl mit Kichererbsen (Süßkartoffel nicht im Titel), Pesto-Pasta mit Kirschtomaten (Mozzarella
  nicht im Titel). Neue Untergrenze im Server-Test: 35 spanische Videos. Weiter mit `gnocchi_spinat`.
- 08.12.2026: es +19 (Gnocchi in Spinat-Rahm bis Pfannkuchen mit Konfitüre), alle per oEmbed geprüft, Titel und Kanal
  unverändert aus der oEmbed-Antwort (spanische Originaltitel). Ohne passendes Video: Ofenkartoffeln mit Kräuterquark
  (Treffer zeigen Kartoffeln mit geschmolzener Käsesoße), Käsespätzle (nur englische und deutsche Treffer), Zürcher
  Geschnetzeltes (der einzige spanische Titel sagt „Audio en inglés“). Übergangen: zwei Videos, die oEmbed mit 401
  ablehnt (Pute mit Champignons, Kaiserschmarrn), und bei der veganen Linsensuppe ein Video ohne Angabe „vegan“ zugunsten
  einer ausdrücklich veganen „Sopa de lentejas“. Nahe Varianten: Spinat-Gnocchi „a la crema“ statt Gnocchi in
  Spinatsoße, Schweinefilet mit Ofenkartoffeln und Gemüse (Bohnen nicht im Titel), Rindergulasch ohne Kartoffeln im
  Titel, Wiener Schnitzel ohne Kartoffelsalat, Rösti ohne Spiegelei, Rote-Bete-Salat mit Feta ohne Walnüsse im Titel,
  Pfannkuchen als argentinische „panqueques“ mit drei Marmeladen. Neue Untergrenze im Server-Test: 54. Weiter mit
  `linsen_spaetzle`.
- 08.12.2026 (17 Uhr): es +15 (Frikadellen mit Rotkohl bis Spinat-Ricotta-Lasagne), alle per oEmbed geprüft, Titel und
  Kanal unverändert aus der oEmbed-Antwort (spanische Originaltitel). Ohne passendes Video: Linsen mit Spätzle (nur
  englische und deutsche Treffer), Semmelknödel mit Pilzrahm (einziger Treffer mit Untertiteln auf Englisch und
  Spanisch, Sprache unklar, ohne Pilze), Bergkäsebrot mit Apfel (Treffer zeigen Toasts mit Brie oder Apfelkuchen).
  Übergangen: zwei Videos, die oEmbed ablehnt (gefüllte Paprika von Bruno Oteiza in der Fassung von Cocina Abierta,
  Panzanella aus der Toskana mit 403), eine Panzanella eines Kanals mit unklarer Sprache (MaharajaXpress Menu) und bei
  vegetarischen Rezepten Gratins mit Thunfisch oder Hackfleisch. Nahe Varianten: Frikadellen ohne Rotkohl im Titel,
  Krautfleckerl als „pasta y repollo“, Arme Ritter als „torrijas con frutas“, Brotsalat als Panzanella, Bohneneintopf
  als „guiso de alubias“, Milchreis ohne Apfelmus. Im Server-Test zählt „repollo“ (Kohl) nicht mehr als „pollo“. Neue
  Untergrenze im Server-Test: 69. Weiter mit `pilzrisotto`.
- 08.12.2026 (23 Uhr): es +20 (Pilzrisotto bis Spaghetti mit Garnelen), alle per oEmbed geprüft, Titel und Kanal
  unverändert aus der oEmbed-Antwort. Übergangen: fünf Videos, die oEmbed ablehnt (Kürbisrisotto von Joseba Arguiñano
  und Cocinatis, Pizza Margherita von Cocina Abierta und Cocinatis, eine Tortilla mit Spinat), eine Ratatouille eines
  Kanals mit italienischem Namen („Cucinare“, Sprache unklar), eine Minestrone mit „poca carne“ im Titel und bei
  vegetarischen Rezepten Treffer mit Speck oder Thunfisch. Nahe Varianten: Pad Thai vegan (statt mit Tofu im Titel),
  Wraps mit Hackfleisch und Bohnen als „burritos de carne picada y frijoles“, Quesadillas mit Bohnen ohne Mais im
  Titel, Kichererbsen-Bratlinge ohne Joghurtsauce, Kartoffel-Spinat-Frittata als „tortilla de patatas y espinacas“,
  Thai-Kokossuppe als Tom kha kai. Neue Untergrenze im Server-Test: 89. Weiter mit `porridge_apfel`.
- 09.12.2026: es +16 (Apfel-Zimt-Porridge bis Polenta mit Auberginen-Tomaten-Ragout), alle per oEmbed geprüft, Titel und
  Kanal unverändert aus der oEmbed-Antwort. Ohne passendes Video: Frühstücks-Burrito mit Tofu (nur englische Treffer),
  veganes englisches Frühstück (spanische Treffer zeigen das Frühstück mit Fleisch), Reis-Congee mit Tofu (spanische
  Treffer mit Schweinefleisch oder Huhn, sonst ein Video, das Congee als Mittel gegen Durchfall anpreist),
  Kartoffelgulasch (nur italienische und englische Treffer), Krautwickel mit Linsen (Füllung der spanischen Treffer
  unklar). Übergangen: ein Erbsenrisotto, das oEmbed mit 403 ablehnt, eine Granola mit Honig-Emoji (vegan, aber
  missverständlich) und eine „Polenta Dulce“ eines Kanals mit unklarer Sprache. Nahe Varianten: veganes Bananenbrot
  ohne Walnüsse im Titel, Gemüse-Hafer-Pfanne statt Masala-Haferflocken, Polenta „dulce o salada“ ohne Beeren,
  Tofu mit Champignonsoße ohne Rösti, panierter Tofu mit Salat statt Rotkohl und Kartoffeln, Risi e bisi ohne
  Zitrone, Polenta mit Tomatensoße ohne Auberginen im Titel. Neue Untergrenze im Server-Test: 105. Weiter mit
  `v_gefuellte_auberginen`.
- 09.12.2026 (3 Uhr): es +17 (Gefüllte Auberginen bis Eiermuffins), alle per oEmbed geprüft, Titel und Kanal unverändert
  aus der oEmbed-Antwort. Ohne passendes Video: Palak Tofu, Bún chay und Menemen (nur englische Treffer; spanische
  „huevos turcos“ sind meist Çılbır), Nasi Goreng mit Tempeh (spanische Treffer ohne Angabe „vegetarisch“, einer mit
  Huhn und Garnelen); nicht gesucht, weil es schon auf Englisch keins gab: Topfenpalatschinken. Übergangen: bei der
  Harira die üblichen Fassungen mit Fleisch zugunsten einer vegetarischen. Kanäle mit gemischten Sprachen nur, wenn
  ihre anderen Titel überwiegend spanisch sind (Shiny Veggies: spanisch und deutsch, die Tajine mit spanischem Titel).
  Nahe Varianten: vegane gefüllte Auberginen ohne Bulgur und Kichererbsen im Titel, Rajma ohne Reis, Biryani eines
  veganen Kanals ohne „Gemüse“ im Titel, Tofu-Curry mit Kokosmilch ohne Kürbis, Enchiladas mit schwarzen Bohnen ohne
  Süßkartoffel, Bohnenburger ohne Ofenkartoffeln, Quarkkeulchen als „tortitas de requesón y papas“ ohne Apfelmus,
  Eiermuffins mit Tomate, Spinat und Käse (Feta nicht im Titel). Neue Untergrenze im Server-Test: 122. Weiter mit
  `vg_ricotta_toast`.
- 09.12.2026 (6 Uhr): es +37 (Ricotta-Toast bis Nudeln mit Lachs-Sahne-Soße), alle per oEmbed geprüft, Titel und Kanal
  unverändert aus der oEmbed-Antwort. Ohne passendes Video (nur deutsche, englische oder italienische Treffer):
  Masala-Omelett, Spinatknödel, Kaspressknödel, Schupfnudeln mit Sauerkraut, Eiernockerl, Senfeier, Calzone mit Spinat
  und Ricotta (spanische Treffer sind Cannelloni), Halloumi auf Bulgur. Übergangen: ein „pastel de cebolla“ von DW, weil
  der deutsche Zwiebelkuchen meist mit Speck gebacken wird, Zucchini-„Carbonaras“ ohne Angabe „vegetarisch“, Krautwickel
  von Lidl mit unklarer Füllung, gefüllte Zucchini mit Feta, die oEmbed mit 403 ablehnt, und Enchiladas, deren Video
  schon `v_enchiladas_suesskartoffel` hat. Nahe Varianten: Ricotta-Toast mit Honig und Nüssen ohne Birne, Waffeln mit
  Beeren ohne Joghurt, Spätzle mit Käse und Röstzwiebeln (DW) für Kasnocken, Krautwickel mit Sojagranulat (vegan) statt
  Reis und Pilzen, Rahmspinat mit Ei ohne Kartoffeln, argentinische Zwiebeltarte statt Blechkuchen, Aubergine mit
  Kichererbsen ohne Joghurt, Palak Paneer statt Halloumi, Bohnen-Enchiladas für die Fastenzeit (ohne Fleisch), Backhendl
  als panierte Hähnchenfilets, Labskaus und Szegediner Gulasch aus Reportagen von DW Español mit Zubereitung,
  Putenmedaillons mit Bohnen und Ofenkartoffeln, andalusischer Rindfleischeintopf für den Pichelsteiner, Hackbraten als
  „pastel de carne con papas y zanahorias“. Neue Untergrenze im Server-Test: 159. Weiter mit `m_spaghetti_thunfisch`.
- 09.12.2026 (8 Uhr): es +29 (Spaghetti mit Thunfisch-Tomatensoße bis Japanisches Rindfleisch-Curry), alle per oEmbed
  geprüft, Titel und Kanal unverändert aus der oEmbed-Antwort. Ohne passendes Video: Ćevapčići und Keema Matar (Treffer
  nur auf Englisch oder Deutsch), Strammer Max (der einzige spanische Treffer ist ein Schulvideo),
  Thunfisch-Quark-Brötchen (Treffer zeigen Dips ohne Brötchen), Rinder-Madras (spanische Treffer mit Hähnchen oder
  Lamm), Kerala-Fischcurry (der spanische Treffer nennt Kerala nicht, Kanal unklar). Übergangen: zwei Videos, die oEmbed
  mit „Unauthorized“ ablehnt (Tostadas mit Rührei und Lachs, ein Shawarma). Nahe Varianten: Garnelen-Risotto ohne
  Zitrone im Titel, Lachs-Rührei ohne Brot, „patatas revueltas con huevo y jamón“ für das Bauernfrühstück, Kofta in
  Tahinisauce ohne Bulgur, Hähnchen-Shawarma ohne Teller. Neue Untergrenze im Server-Test: 188. Weiter mit `w_tonkatsu`.
- 09.12.2026 (11 Uhr): es +13 (Tonkatsu bis Jerk Chicken), alle per oEmbed geprüft, Titel und Kanal unverändert aus
  der oEmbed-Antwort – damit ist der Katalog auf Spanisch einmal ganz durchgesehen (201 von 236; für die übrigen 35
  gab es kein passendes spanisches Video, Gründe in den Einträgen oben). Übergangen: ein Bulgogi, das oEmbed mit
  „Unauthorized“ ablehnt, ein Satay-Video, das es nicht mehr gibt (404), ein Picadillo von „Cooked by Julie“ (spricht
  Englisch) und ein Pad Kra Pao eines Kanals mit englischem Namen und Titeln in mehreren Sprachen. Nahe Varianten:
  Bibimbap und Pad Kra Pao ohne Spiegelei im Titel, Satay-Spieße ohne Gurkensalat, Fischtacos ohne Krautsalat und
  Limettencreme im Titel, kubanisches Picadillo ohne Kartoffeln im Titel, Jerk Chicken mit Kokosreis und Bohnen. Neue
  Untergrenze im Server-Test: 201.
- 09.12.2026 (11 Uhr): fr +22 (Porridge mit Beeren bis Thunfisch-Bohnen-Salat), erster Lauf auf Französisch, alle per
  oEmbed geprüft, Titel und Kanal unverändert aus der oEmbed-Antwort (beim Tofu-Scramble steht das „é“ wie bei YouTube
  als „e“ mit Akzentzeichen, daher `\u0301` in der Datei). Ohne passendes Video: Joghurt-Bowl mit Apfel (nur Haferflocken
  mit Apfel ohne Joghurt), Quark mit Beeren und Walnüssen (Treffer sind Mousse und Kuchen); nicht gesucht, weil es schon
  auf Englisch und Spanisch keins gab: Brötchen mit Hüttenkäse und Gurke, Süßkartoffel-Hash. Übergangen: zwei Videos,
  die oEmbed mit 403 ablehnt (Hähnchen mit Paprika, Lachs-Spinat-Reis-Auflauf), ein Dal eines Kanals mit Namen in drei
  Sprachen, Pasta „à la sauce“ ohne Tomate im Titel. Nahe Varianten: Erdnuss-Porridge ohne Banane im Titel, Overnight
  Oats mit Heidelbeeren und weißer Schokolade, Rührei mit Spinat ohne Brot, Bratkartoffeln mit Ei, Zwiebeln und Paprika
  statt Spiegelei, Kichererbsen-Curry mit Spinat, Nudeln mit Zucchini und Tomaten und Hähnchen mit Reis und Brokkoli
  aus dem Cookeo, Schmortopf statt Pfanne mit Hähnchen, Paprika und Kartoffeln, Lachs mit Kartoffeln ohne Karotten im
  Titel, Lachs-Spinat-Risotto, Kabeljau mit Ofenkartoffeln ohne Tomaten im Titel. Untergrenze im Server-Test neu: 22.
  Weiter mit `thai_curry_garnelen`.
- 09.12.2026 (13 Uhr): fr +36 (Rotes Thai-Curry mit Garnelen bis Erbsensuppe), alle per oEmbed geprüft, Titel und Kanal
  unverändert aus der oEmbed-Antwort (zwei Titel mit Akzentzeichen als `\u0301`). Ohne passendes Video: Burrito-Bowl
  (französische Treffer zeigen Burritos oder Bowls ohne Reis), Linsen mit Spätzle (nur „saucisses aux lentilles“ ohne
  Spätzle), Frikadellen mit Rotkohl und Krautfleckerl (keine französischen Treffer zum Gericht). Übergangen: elf Videos,
  die oEmbed mit 403 ablehnt (u. a. zweimal Putengeschnetzeltes, Kürbis-Kokos-Suppe, Couscous-Salat, Wiener Schnitzel),
  ein Kaiserschmarrn, den es nicht mehr gibt (404), die Käsespätzle des Kanals „Tirol“ (mehrsprachig, Sprache unklar),
  eine Polenta mit Lardons und bei der veganen Linsensuppe eine ohne Angabe „vegan“ zugunsten einer ausdrücklich
  veganen. Nahe Varianten: Taboulé mit Tomaten und Feta für den Couscous-Salat (in Frankreich aus Couscous-Grieß),
  Couscous mit Halloumi und Paprika aus dem Ofen statt aus der Pfanne, Pesto-Nudeln als Nudelsalat, Gnocchi mit Spinat
  ohne Rahm im Titel, Putengeschnetzeltes mit Waldpilzen, Schweinefilet mit Kartoffeln ohne Bohnen im Titel, Aloo Gobi,
  Ofenkartoffel mit Fromage-blanc-Soße für den Kräuterquark, Tempeh-Bällchen in Erdnusssoße statt Bowl, Schnitzel ohne
  Kartoffelsalat, Zürcher Geschnetzeltes und Rösti jeweils ohne Beilage im Titel, Bratwurst mit Sauerkraut aus dem
  Cookeo ohne Püree, Kartoffelpuffer ohne Apfelmus, Crêpes statt Pfannkuchen, Erbsensuppe als marokkanische Bissara aus
  Spalterbsen. Neue Untergrenze im Server-Test: 58. Weiter mit `aelplermagronen`.
- 09.12.2026 (17 Uhr): fr +37 (Älplermagronen bis Knusper-Granola), alle per oEmbed geprüft, Titel und Kanal
  unverändert aus der oEmbed-Antwort (drei Titel mit Zeichen, die YouTube zerlegt bzw. unsichtbar schreibt: `\u0308`,
  `\u0301`, `\u200b`). Ohne passendes Video: Semmelknödel mit Pilzrahm (der einzige französische Treffer nennt
  „viandes“ im Titel), Veganes englisches Frühstück und Reis-Congee mit Tofu (keine französischen Treffer); nicht
  gesucht, weil es schon auf Englisch und Spanisch keins gab: Bergkäsebrot mit Apfel. Übergangen: sieben Videos, die
  oEmbed mit 403 bzw. 404 ablehnt (u. a. Kichererbsen-Galetten, Riz au lait, Curry de poulet au yaourt, Frittata aux
  épinards, Porridge pomme-cannelle), zwei Kanäle mit unklarer Sprache zugunsten eindeutig französischer (Gratin,
  Spaghetti mit Garnelen), eine Pizza mit Sardellen und Gnocchi mit Hackfleisch. Nahe Varianten: Gratin aus Kabeljau
  und Spinat ohne Kartoffeln, weiße Bohnensuppe „façon paysanne“, Milchreis auf Äpfeln statt mit Apfelmus,
  Kichererbsen-Galetten ohne Joghurtsauce (ein Short), Wraps mit Hackfleisch ohne Bohnen im Titel, vegane
  Bohnen-Quesadillas ohne Mais, Houmous ohne Gemüsesticks und Brot, Kartoffel-Frittata ohne Spinat im Titel,
  Gnocchi-Gratin statt Pfanne, bunter Nudelsalat aus dem Cookeo (Schinken nicht im Titel), Teriyaki-Lachs ohne Reis
  im Titel, Tofu-Rührei für den Frühstücks-Burrito (ohne Bohnen im Titel), vegane Pancakes ohne Blaubeeren, Banana
  Bread ohne Walnüsse im Titel. Neue Untergrenze im Server-Test: 95. Weiter mit `v_masala_oats`.
- 09.12.2026 (19 Uhr): fr +27 (Herzhafte Masala-Haferflocken bis Schwarze-Bohnen-Burger, der Block der veganen
  Rezepte), alle per oEmbed geprüft, Titel und Kanal unverändert aus der oEmbed-Antwort (ein Titel mit Akzentzeichen als
  `́`). Ohne passendes Video: Brötchen mit Räuchertofu und Avocado (nur englische Treffer), Enchiladas mit
  Süßkartoffel und schwarzen Bohnen (französische Treffer zeigen Quesadillas oder Enchiladas mit Rindfleisch bzw. ohne
  Angabe der Füllung). Übergangen: sechs Videos, die oEmbed mit 403 bzw. 404 ablehnt (Linsen-Lasagne, Erbsenrisotto aus
  dem Thermomix, Rajma, Bò bún, Bohnenburger, veganer Hachis Parmentier), herzhafte Haferflocken eines Kanals mit
  türkischem Namen (Sprache unklar) und Harira ohne Angabe „végétarienne“ zugunsten einer ausdrücklich vegetarischen.
  Nahe Varianten: herzhafter Porridge ohne Masala im Titel, Polenta mit Erdbeer-Rhabarber-Kompott statt Beeren,
  Quinoa-Porridge ohne Apfel und Zimt im Titel, Blanquette de tofu für das Tofu-Geschnetzelte, veganes Kartoffel-Ragout
  für das Kartoffelgulasch, Tofu im Panko-Mantel ohne Rotkohl, Orecchiette mit Brokkoli, Knoblauch und Olivenöl (ohne
  Mandeln), Lasagne mit Linsen-Bolognese (vegan nicht im Titel), Erbsenrisotto ohne Zitrone (vom veganen Kanal L214),
  Polenta mit Gemüse-Ragout (Auberginen nicht im Titel), Tajine mit Zucchini und Kichererbsen (Couscous nicht im Titel),
  Palak Paneer mit Tofu, rotes Kürbis-Curry ohne Tofu im Titel, Bò bún végétarien für die Reisnudel-Bowl, Nasi goreng
  végétarien (Tempeh nicht im Titel), vegane Fajitas ohne Tofu im Titel. Kleinere Etappe als sonst, damit der Lauf im
  Nutzungslimit bleibt. Neue Untergrenze im Server-Test: 122. Weiter mit `vg_menemen` (Topfenpalatschinken nicht
  suchen, es gab schon auf Englisch und Spanisch keins).
- 10.12.2026 (21 Uhr): fr +10 (Menemen bis Pasta alla Norma, vegetarische Rezepte), alle per oEmbed geprüft, Titel und
  Kanal unverändert aus der oEmbed-Antwort (Abruf über die Shell; WebFetch fragt bei der oEmbed-Adresse nach einer
  Erlaubnis, die im unbeaufsichtigten Lauf niemand gibt). Ohne passendes Video: Quarkkeulchen (der einzige Treffer
  „Galettes au fromage blanc“ lehnt oEmbed ab), Eiermuffins (nur herzhafte Mehl-Muffins mit Spinat und Feta), Ricotta-
  Toast (nur Tartes), Masala-Omelett (nur Englisch und Hindi), Spinatknödel, Kaspressknödel und Eiernockerl (nur
  Deutsch, Englisch, Italienisch), Schupfnudeln mit Sauerkraut (nur Choucroute garnie mit Fleisch), Senfeier (keine
  Treffer), Zwiebelkuchen (die französischen Tartes à l'oignon nennen keinen Kanal ohne Speck – Lardons sind dort üblich,
  deshalb lieber keins). Übergangen: drei Videos, die oEmbed mit 403 ablehnt (zwei Huevos rancheros, Pasta alla Norma).
  Nahe Varianten: Gaufres au yaourt (Beeren nicht im Titel), Burrito mit Rührei (Kartoffeln nicht im Titel), Spätzle au
  fromage aus Tirol für die Pinzgauer Kasnocken (wie auf Spanisch), vegetarische Kohlrouladen (Füllung nicht im Titel),
  Rahmspinat mit Eiern ohne Kartoffeln. Kleinere Etappe als sonst, damit der Lauf im Nutzungslimit bleibt (vor diesem
  Lauf lief die Nachtschicht rund 25 Stunden nicht). Neue Untergrenze im Server-Test: 132. Weiter mit
  `vg_risotto_primavera`.
- 11.12.2026 (3 Uhr): fr +11 (Risotto Primavera bis Gemüse-Fajitas, vegetarische Rezepte), alle per oEmbed geprüft,
  Titel und Kanal unverändert aus der oEmbed-Antwort. Ohne passendes Video: Zucchini-Carbonara (Spaghetti mit Zucchini –
  die französischen Treffer sind Zucchini-„Spaghetti“ ohne Nudeln oder nennen nicht, dass sie ohne Lardons auskommen;
  die einzige „carbonara végétarienne“ lehnt oEmbed ab), Halloumi auf Tomaten-Bulgur (nur Englisch oder mit Reis).
  Nahe Varianten: Calzone aux légumes für die Calzone mit Spinat und Ricotta, Ottolenghis geröstete Aubergine mit
  Joghurt-Curry-Soße (ohne Kichererbsen im Titel), Palak Paneer statt Palak mit Halloumi, sri-lankisches Eier-Curry für
  das Anda Curry (Kanal spricht Französisch). Kleinere Etappe als sonst, damit der Lauf im Nutzungslimit bleibt. Neue
  Untergrenze im Server-Test: 143. Weiter mit `m_koenigsberger_klopse` (ab hier Fleisch und Fisch).
- 11.12.2026 (5 Uhr): fr +14 (Backhendl bis Paella, Fleisch und Fisch), alle per oEmbed geprüft, Titel und Kanal aus der
  oEmbed-Antwort (bei den Thunfisch-Nudeln ohne das unsichtbare Platzhalterzeichen am Ende). Ohne passendes Video:
  Königsberger Klopse, Tafelspitz, Labskaus und Szegediner Gulasch (Treffer nur in anderen Sprachen; „goulash“ auf
  Französisch immer ohne Sauerkraut), Pichelsteiner Eintopf (kein französisches; der einzige
  „ragoût de bœuf aux légumes“ kommt von einem Kanal mit zweisprachigen Titeln), Putenschnitzel natur (nur paniert,
  gefüllt, mariniert oder mit Soße). Paprikahendl nicht mit „recette de poulet hongrois“ (Klickköder-Titel eines
  Kanals, der dieselben Videos in vielen Sprachen zeigt), sondern mit „Poulet au Paprika“ in Sahnesoße. Nahe Varianten:
  „poulet pané“ für das Backhendl, Kohlrouladen mit Quinoa statt Reis in Tomatensoße, Hähnchen-Saltimbocca mit Gnocchi,
  Garnelen-Risotto ohne Zitrone im Titel, Paella mit Hähnchen und Meeresfrüchten. Neue Untergrenze im Server-Test: 157.
  Weiter mit `m_cevapcici`.
- 11.12.2026 (9 Uhr): fr +15 (Ćevapčići bis Japanisches Frühstück, Fleisch und Fisch), alle per oEmbed geprüft, Titel und
  Kanal unverändert aus der oEmbed-Antwort. Ohne passendes Video: Strammer Max (Treffer nur auf Deutsch und Englisch).
  Übergangen: zwei Videos, die oEmbed mit 403 ablehnt (Cevapcici mit Paprika, Hachis Parmentier der Carnets de Julie),
  ein Cevapcici-Video mit falsch geschriebenem Namen und ein Congee-Video mit zweisprachigem Titel. Nahe Varianten:
  Cevapcici als Short von Bon Ap’, Soupe de poisson mit Rouille für den Fischtopf (so heißt das Rezept auf Französisch),
  Ofenlachs mit Gemüse (Couscous nicht im Titel), Rührei mit Lachs (Brot nicht im Titel), Tartines mit Thunfisch und
  Frischkäse statt Brötchen, Tortilla mit Kartoffeln und Schinken für das Bauernfrühstück, ein japanisches Frühstück
  mit Natto und Misosuppe (Lachs und Tamagoyaki nicht im Titel). Neue Untergrenze im Server-Test: 172. Weiter mit
  `w_butter_chicken`.
- 11.12.2026 (11 Uhr): fr +28 (Butter Chicken bis Jerk Chicken, Fleisch und Fisch), alle per oEmbed geprüft, Titel und
  Kanal unverändert aus der oEmbed-Antwort – damit ist der Katalog auf Französisch einmal ganz durchgesehen (200 von
  236; für die übrigen 36 gab es kein passendes französisches Video, Gründe in den Einträgen oben). Ohne passendes
  Video: Camarones a la diabla (französische Treffer zeigen Garnelen in scharfer Soße nach asiatischer Art, das Gericht
  selbst nur auf Englisch und Spanisch), Picadillo (nur Englisch; die französischen Treffer sind Hackfleisch mit
  Kartoffeln ohne Bezug zum Gericht). Übergangen: sechs Videos, die oEmbed mit 403 ablehnt (u. a. Fischcurry, Tajine,
  Char Siu, Kung Pao), ein Fischtaco-Video, dessen Titel laut oEmbed anders lautet als in der Websuche, und ein
  Madras-Curry mit englischem Titel vor dem französischen. Nahe Varianten: indisches Rindfleisch-Curry ohne „Madras“ im
  Titel, Fischcurry mit Kokosmilch ohne „Kerala“ im Titel, Kefta aus dem Ofen ohne Bulgur und Tahinisauce, Fisch-Tajine
  mit Chermoula und Gemüse für den Kabeljau mit Chermoula und Ofenkartoffeln, Bibimbap mit Fleisch (Hack und Spiegelei
  nicht im Titel), Pad Kra Pao ohne Spiegelei im Titel, Hähnchen-Enchiladas ohne Bohnen im Titel, Fischtacos „style
  Ensenada“ (Krautsalat und Limettencreme nicht im Titel), Arroz con pollo aus der Rezeptreihe von Picard, Jerk Chicken
  ohne Reis und Bohnen im Titel. Neue Untergrenze im Server-Test: 200. Als Nächstes Italienisch (it: 1 von 236) ab
  `porridge_beeren`.
- 11.12.2026 (15 Uhr): it +38 (Porridge mit Beeren bis Rote-Bete-Salat), erster Lauf auf Italienisch, alle per oEmbed
  geprüft, Titel und Kanal unverändert aus der oEmbed-Antwort (zweimal geprüft). Ohne passendes Video: Joghurt-Bowl mit
  Apfel (Treffer nur Kuchen und Plumcake), Bircher-Müsli (nur Englisch und Französisch), Süßkartoffel-Hash und
  Ofenhähnchen mit Süßkartoffeln (italienische Treffer nur mit Kartoffeln), Lachs mit Spinat-Reis (Lachs mit Spinat ohne
  Reis), Burrito-Bowl, Quinoa-Süßkartoffel-Bowl und Halloumi-Pfanne (nur Englisch, Französisch bzw. Niederländisch),
  Ofengemüse mit Feta (Treffer zeigen Feta al forno mit Tomaten), Ofenkartoffeln mit Kräuterquark (nichts zum Gericht),
  Tempeh-Erdnuss-Bowl (Tempeh mit Erdnusssoße nur auf Französisch); nicht gesucht, weil es schon auf Englisch und
  Französisch keins gab: Quark mit Beeren und Walnüssen, Brötchen mit Hüttenkäse und Gurke. Übergangen: elf Videos, die
  oEmbed mit 401, 403 oder 404 ablehnt (u. a. zweimal Rührei mit Spinat, Gemüse-Omelett, Bratkartoffeln mit Spiegelei,
  Hähnchen-Paprika-Pfanne, Shakshuka), ein Shakshuka-Video eines Kanals mit italienisch-rumänischem Namen und die
  „Gnocchetti al formaggio“ des mehrsprachigen Kanals „Tirol“ (Sprache unklar, wie schon auf Französisch), eine
  Spaghetti Bolognese, deren Titel laut oEmbed anders lautet als in der Websuche, ein Avocado-Toast mit Lachs und ein
  Thunfisch-Bohnen-Salat eines Kanals ohne erkennbare Sprache. Nahe Varianten: Proteinporridge mit Beeren,
  Overnight-Porridge mit Heidelbeeren, Pancakes aus Eiweiß, Hafer und Banane, Spinat mit Ei (ohne „Rührei“ im Titel),
  Omelett mit Gemüse und Ricotta salata, Chia-Pudding ohne Kokos im Titel, Eier mit Kartoffeln aus der Pfanne,
  Hähnchen-Curry mit Basmati und Brokkoli, Garnelencurry mit Kokosmilch (ohne „rot“ und „Thai“ im Titel), Couscous-Salat
  ohne Feta im Titel, Gnocchetti mit Spinatcreme, Polenta mit Pilzen ohne Rahm im Titel, Putenragout mit Sahne und
  Pilzen, Schweinefilet mit Ofenkartoffeln (Bohnen nicht im Titel), Linsensuppe mit Pancetta und Kartoffeln, rote
  Linsensuppe (Karotten nicht im Titel), Rote-Bete-Carpaccio mit Feta und Walnüssen. Neue Untergrenze im Server-Test:
  39. Weiter mit `kaiserschmarrn`.
- 11.12.2026 (17 Uhr): it +40 (Kaiserschmarrn bis Smoothie-Bowl), alle per oEmbed geprüft, Titel und Kanal unverändert
  aus der oEmbed-Antwort (per Skript übernommen). Ohne passendes Video: Zürcher Geschnetzeltes (nur „sminuzzato alla
  zurighese 1“, der erste Teil einer Reihe), Linsen mit Spätzle, Frikadellen mit Rotkohl, Älplermagronen und Flammkuchen
  (Treffer nur auf Deutsch, Englisch, Französisch bzw. Spanisch), Kabeljau auf Rahmspinat (italienische Treffer ohne
  Spinat), Bergkäsebrot mit Apfel (nicht gesucht, wie auf Englisch und Französisch ein belegtes Brot), Thai-Kokossuppe
  mit Hähnchen (nur „Zuppa di pollo thailandese“ – ob mit Kokosmilch, sagt der Titel nicht). Übergangen: vier Videos,
  die oEmbed mit 401, 403 oder 404 ablehnt (Spiegeleier auf Kartoffeln, Gratin, zweimal Kichererbsen-Bratlinge), Rösti
  mit Speck (Rezept vegetarisch), eine Thai-Suppe eines spanischen Kanals, Lachs teriyaki von einem Kanal, der Folgen
  einer Kochsendung hochlädt, ein Thermomix-Video für die Pfannkuchen. Nahe Varianten: Rösti ohne Spiegelei (wie auf
  Französisch), Crêpes für die Pfannkuchen (ohne Konfitüre im Titel, wie auf Französisch), Pasta mit cremigem Weißkohl
  für die Krautfleckerl, Canederli mit Pilzen und Gorgonzola für die Semmelknödel mit Pilzrahm, French Toast mit
  Waldbeeren für die Armen Ritter, Bohnensuppe mit Kartoffeln und Pancetta (ohne grüne Bohnen im Titel),
  Kichererbsen-Burger (ohne Joghurtsoße im Titel), Gnocchi mit Kirschtomaten (ohne Mozzarella im Titel), kalter
  Nudelsalat mit Kochschinken, Erbsen und Käse; „Kartoffelpuffer – Frittelle di patate tedesche IT & EN“ eines
  italienischen Kanals mit englischen Untertiteln. Neue Untergrenze im Server-Test: 79. Weiter mit `v_bananenbrot`.
- 11.12.2026 (21 Uhr): it +25 (Veganes Bananenbrot bis Çılbır, vegane und vegetarische Rezepte), alle per oEmbed geprüft,
  Titel und Kanal aus der oEmbed-Antwort (per Skript gegengeprüft, ohne Fleisch und Fisch im Titel). Ohne passendes Video:
  Frühstücks-Burrito mit Tofu, veganes englisches Frühstück (italienischer Treffer mit Eiern), Masala-Haferflocken,
  Räuchertofu-Brötchen, Frühstückspolenta mit Beeren, Tofu-Geschnetzeltes (einziger cremiger Treffer mit „pollo“),
  Polenta mit Auberginen-Ragout (Treffer mit Fleischragù), Fasolada, Bún chay (italienische Treffer mit Rind), Nasi
  Goreng mit Tempeh, Süßkartoffel-Enchiladas (italienischer Treffer mit Hähnchen), Tofu-Fajitas, Topfenpalatschinken
  und Quarkkeulchen (Treffer nur auf Englisch, Deutsch, Spanisch bzw. Polnisch). Übergangen: „Riso biryani“ ohne Angabe,
  ob mit Fleisch – Biryani ist oft mit Huhn oder Lamm, ansehen lässt es sich aus der Cloud nicht. Nahe Varianten: vegane
  Vollkorn-Pancakes ohne Blaubeeren, Congee mit Ingwer ohne Tofu, Quinoa-Porridge, Kartoffelgulasch ohne Räuchertofu,
  Wirsingrouladen mit Reis und Kichererbsen (vegan, statt Linsen), Tofu-Cotoletta mit Süßkartoffeln, Spaghetti aglio,
  olio e peperoncino mit Brokkoli ohne Mandeln, Erbsenrisotto ohne Zitrone, gefüllte Auberginen mit Seitan, Tajine mit
  Basmatireis statt Couscous, Mapo Tofu mit pflanzlichem Hack, Burger aus Quinoa und schwarzen Bohnen. Neue Untergrenze
  im Server-Test: 104. Weiter mit `vg_eiermuffins`.
- 11.12.2026 (23 Uhr): it +13 (Eiermuffins bis Gemüse-Fajitas, vegetarische Rezepte), alle per oEmbed geprüft, Titel und
  Kanal per Skript aus der oEmbed-Antwort, ohne Fleisch und Fisch im Titel; kleinere Etappe nach V0.2 Teil 2b, damit der
  Lauf im Nutzungslimit bleibt. Ohne passendes Video: Eiermuffins mit Spinat und Feta (den einzigen italienischen
  Treffer lehnt oEmbed mit 404 ab), Ricotta-Toast mit Birne (nur Ricotta mit Honig und Nüssen bzw. Kuchen), Waffeln mit
  Beeren (nur „Ricetta Waffle Fit“ eines Kanals mit englischem Namen, ohne Beeren im Titel), Masala-Omelett, Eier-Curry
  und Enchiladas (nur Englisch), Frühstücks-Burrito (italienisch nur mit Hackfleisch), Gemüse-Fajitas (nur Englisch,
  Französisch und Spanisch), Rahmspinat mit Spiegeleiern (nichts zum Gericht), Kasnocken (nur die „Gnocchetti al
  formaggio“ des mehrsprachigen Kanals „Tirol“, wie bisher übergangen), Eiernockerl (Titel dreisprachig); nicht
  gesucht, weil es schon auf Spanisch und Französisch keins gab: Schupfnudeln mit Sauerkraut, Senfeier, Halloumi auf
  Tomaten-Bulgur. Übergangen: Zwiebelkuchen – die Treffer („Torta di Cipolle“, „Crostata rustica tedesca
  Zwiebelkuchen“) sagen nicht, ob Speck drin ist, und der klassische hat welchen. Nahe Varianten: Canederli al formaggio
  (rund statt gepresst) für die Kaspressknödel, Wirsingrouladen mit Reis ohne Pilze im Titel für die Krautwickel,
  Zucchine ripiene con riso ohne Feta im Titel, Aubergine mit gewürztem Joghurt ohne Kichererbsen, Palak/Saag Paneer
  für Palak mit Halloumi. Neue Untergrenze im Server-Test: 117. Weiter mit `m_koenigsberger_klopse`.
- 12.12.2026 (3 Uhr): it +34 (Tafelspitz bis Oyakodon, Rezepte mit Fleisch und Fisch), alle per oEmbed geprüft, Titel und
  Kanal per Skript aus der oEmbed-Antwort (Tippfehler der Originaltitel wie „Chiken  Biryani“ bleiben). Ohne passendes
  Video: Königsberger Klopse (nur „Polpette in bianco“ ohne Kapern), Labskaus, Szegediner Gulasch, Hachis Parmentier,
  Rinder-Madras-Curry, Keema Matar, Kerala-Fischcurry, Rinder-Kofta, Kabsa und Char Siu (nur in anderen Sprachen bzw.
  „Char Siu Bao“, ein anderes Gericht), Lachs-Kartoffel-Gratin (nur Lachs mit Spinat-Kartoffel-Püree), Hähnchen-Souvlaki
  (den einzigen italienischen Treffer lehnt oEmbed mit 403 ab), Coq au Vin (Kanal mit englischem Titel), Strammer Max
  (nur Toast mit Spiegelei ohne Schinken bzw. ein deutscher Kanal), Bauernfrühstück (Frittata mit Käse gefüllt bzw. ohne
  Eier), Japanisches Frühstück (nur Tamagoyaki), Kabeljau mit Chermoula (nur Kabeljau mit Kartoffeln ohne Chermoula).
  Übergangen: „Pollo alla paprika super croccante“ (paniert statt Paprikasoße), ein spanischer Kanal für Kung Pao. Nahe
  Varianten: Il lesso di manzo für den Tafelspitz, knusprig frittiertes Hähnchen für das Backhendl, Wirsingrouladen mit
  Fleisch ohne Tomatensoße im Titel, Putensteaks aus der Pfanne ohne Beilagen, Rindereintopf mit Kartoffeln für den
  Pichelsteiner, Lachs-Spinat-Nudeln ohne Sahne im Titel, Lachs mit Ofengemüse ohne Couscous, Rührei mit Räucherlachs
  ohne Brot, Thunfischcreme für Tartine, Congee ohne Hähnchen im Titel. Neue Untergrenze im Server-Test: 151. Weiter
  mit `w_japanisches_curry_rind`.
- 12.12.2026 (5 Uhr): it +10 (Japanisches Rindfleisch-Curry bis Fischtacos, Rezepte mit Fleisch und Fisch), alle per
  oEmbed geprüft, Titel und Kanal per Skript aus der oEmbed-Antwort; kleinere Etappe nach V0.2 Teil 3b, damit der Lauf
  im Nutzungslimit bleibt. Ohne passendes Video: Pad Kra Pao, Camarones a la diabla und Arroz con pollo (Treffer nur
  auf Englisch, Spanisch bzw. Französisch; „Gamberi piccanti“ ohne Bezug zu Mexiko), Picadillo (italienische Treffer
  nur allgemein „carne macinata e patate“), Jerk Chicken (nur „Cucina con Ramsay“, ein Kanal, der Folgen einer
  Kochsendung hochlädt). Übergangen: ein Curry-Video mit „チキンカレー“
  (Hähnchen) im Titel, ein nicht mehr verfügbares Satay-Video (oEmbed 404). Nahe Varianten: japanisches Curry ohne Rind
  im Titel, Pho mit „Brodo di Carne“ statt ausdrücklich Rind, Fischtacos als Short von GialloZafferano (wie die
  Overnight Oats). Neue Untergrenze im Server-Test: 161. **Damit ist Italienisch fertig: 161 von 236.** Als Nächstes
  Deutsch, wo es fehlt (193 von 236, 43 ohne Video), in Katalogreihenfolge ab `tofu_scramble`.
- 17.12.2026 (21 Uhr): de +15 (Tofu-Scramble bis Enchiladas mit Süßkartoffel, vegane und vegetarische Rezepte), alle
  per oEmbed geprüft, Titel und Kanal aus der oEmbed-Antwort; bei veganen Rezepten Kanäle bzw. Titel, die ausdrücklich
  vegan sind (Burrito-Bowl als Short von „VeganeWunder“ statt einer „Mexikanischen Burrito Bowl“ unbekannten Inhalts,
  Mapo Tofu als Short „Der beste Vegan Mapo Tofu“, Nasi Goreng als „Veganes Nasi Goreng“). Ohne passendes Video:
  Tofu-Fajitas (nur englische und spanische Treffer). Übergangen: „Ein einfaches und köstliches Abendessen! Pasta mit
  Zucchini und Tomaten.“ (KAZAN, Titel erkennbar übersetzt, Kanal nicht deutschsprachig), zwei nicht mehr verfügbare
  Videos (oEmbed 401 bzw. 403). Nahe Varianten: Pasta mit Gemüse in Tomaten-Sahnesauce (statt Tomaten-Zucchini-Sauce),
  Polenta mit Kokosmilch zum Frühstück, Kohlrouladen statt Krautwickel (dasselbe Gericht), Erbsen-Risotto ohne Zitrone
  im Titel (Short der Kleinen Zeitung), vegane Enchiladas mit Gemüsefüllung, Spinat-Tofu-Curry für Palak Tofu. Neue
  Untergrenze im Server-Test: 208. Weiter mit `vg_huevos_rancheros` (28 ohne Video, Tofu-Fajitas eingerechnet).
- 18.12.2026 (3 Uhr): de +15 (Huevos Rancheros bis Coq au Vin, Katalogreihenfolge), alle per oEmbed geprüft (über die
  Shell – `WebFetch` verlangt für die oEmbed-Adresse eine Freigabe, die im Lauf niemand gibt), Titel und Kanal aus der
  oEmbed-Antwort. Ohne passendes Video: Frühstücks-Burrito mit Kartoffeln und Ei (deutsche Treffer nur mit
  Süßkartoffel und Bohnen bzw. ohne Ei). Übergangen: zwei nicht mehr verfügbare Videos (oEmbed 404), ein Masala-Omelett
  ohne Einbettung (403), ein Cacciatore-Video „Auf deutsch übersetzt“ (italienischer Koch), ein erneut hochgeladener
  Tafelspitz (Original von krone.tv genommen). Nahe Varianten: Omelett-Muffins für Eiermuffins, indisches Omelett mit
  Gemüse für Masala-Omelett, gebratene Auberginen mit Joghurt ohne Kichererbsen, Zucchini-Carbonara aus dem
  Thermomix, Hähnchen Cacciatore aus dem Multikocher (ohne Polenta im Titel), Ćevapčići mit Djuvec-Reis (=
  Paprikareis), Bouillabaisse für den provenzalischen Fischtopf. Neue Untergrenze im Server-Test: 223. Weiter mit
  `w_congee_haehnchen` (13 ohne Video, Tofu-Fajitas und Frühstücks-Burrito eingerechnet).
- 18.12.2026 (5 Uhr): de +9 (Congee bis Picadillo, die letzten elf Rezepte in Katalogreihenfolge, Fleisch und Fisch),
  alle per oEmbed geprüft (über die Shell), Titel und Kanal per Skript aus der oEmbed-Antwort; Kanäle mit weiteren
  deutschen Titeln (yamyamfoods: „REZEPT: …“). Ohne passendes Video: Camarones a la diabla (nur englische und spanische
  Treffer) und Arroz con pollo (übergangen: „Wie kann diese REISPFANNE so BEKANNT sein in Südamerika?“ von einem
  deutschen Kanal – der Titel nennt das Gericht nicht, die Beschreibung ließ sich aus der Cloud nicht lesen). Nahe
  Varianten: Fisch Molee aus Kerala für das Kerala-Fischcurry (Kanal „Malabar Küche“), Kafta bil Tahini ohne Bulgur im
  Titel, Hähnchen-Tajine mit Salzzitronen ohne Couscous, Fisch-Tajine mit Chermoula statt Kabeljau mit Ofenkartoffeln,
  Fisch-Tacos mit Limettensauce (Krautsalat nicht im Titel, FOOBY aus der Schweiz), Picadillo karibisch/lateinamerikanisch
  in einer Paleo-Fassung (Urgeschmack). Neue Untergrenze im Server-Test: 232. **Damit ist Deutsch fertig: 232 von 236**
  (ohne Video: Tofu-Fajitas, Frühstücks-Burrito, Camarones a la diabla, Arroz con pollo) – und der erste Durchgang in
  allen fünf Sprachen. Die Daueraufgabe ruht, bis neue Katalogrezepte dazukommen.

## ✅ Vorrang: Rezeptfotos selbst ausliefern (10.2, Benjamins Entscheidung vom 24.11.2026, Variante a) – erledigt 04.12.2026

04.12.2026: Alle 177 Katalogfotos liegen verkleinert in `app/assets/recipes/<rezept-id>.jpg` (höchstens 800 px breit,
JPEG, zusammen 12,0 MB; Flickr in der Größe „c“, Wikimedia als Vorschaubild in der Standardbreite 960 px – andere Breiten
lehnt Wikimedia inzwischen mit HTTP 400 ab, neue Vorschaubilder drosselt es mit HTTP 429). `cd server && npm run
photos:recipes` (`server/scripts/recipe-photos.ts`) holt nur Fehlendes bzw. in `recipeImages.ts` Geändertes, löscht Fotos
von Rezepten ohne Foto, wartet bei HTTP 429 und nimmt keine Weiterleitungen (Platzhalter, Fehlerseiten); dazu
`quellen.json` (Original-Adresse und Größe je Rezept) und `app/src/lib/recipePhotoFiles.ts`. Flickr war aus der Cloud
erreichbar – kein Workflow und kein Skript für den Laptop nötig, also auch keine Frage an Benjamin. Beim Anzeigen tritt
die eigene Datei an die Stelle der Adresse (`app/src/lib/recipePhotos.ts`, auch in Kopien und in der Vorschau im
Editor); gespeichert, abgeglichen und geteilt wird weiter die Adresse des Originals, Bildnachweis und Link bleiben. Der
Web-Rauchtest zählt: 43 Fotos aus der Web-Version, keine Anfrage an Wikimedia oder Flickr (Gegenprobe ohne eigene
Dateien: 43 Anfragen, Test rot), ebenso unter `/Bennitut/`; die Bundles für iOS und Android enthalten alle 177.
Datenschutzerklärung (Abschnitt 4 „Rezeptfotos“, „Kurz gesagt“), Bildnachweis („verkleinert“) und `docs/recht/`
angepasst. 18 Server- und 6 App-Tests (419 bzw. 285).

Die frei lizenzierten Fotos aus `server/src/data/recipeImages.ts` einmalig herunterladen, verkleinern (etwa 800 px
breit, JPEG oder WebP; Gesamtgröße messen, Ziel höchstens etwa 15 MB) und aus dem eigenen Projekt ausliefern, so dass
App und Web-Version keine Anfragen mehr an Wikimedia oder Flickr schicken. Benjamin lädt dafür nichts selbst hoch.
Bildnachweise (Urheber:in, Lizenz, Quelle) bleiben sichtbar. Löst nebenbei „Fotos verschwinden an der Quelle“ (unten).
Stand 24.11.2026: 177 Fotos, davon 44 von Wikimedia Commons (`upload.wikimedia.org`, aus der Cloud ladbar, drosselt
schnelle Abfragen mit HTTP 429) und 133 von Flickr (`live.staticflickr.com`, aus der Cloud gesperrt). Die Vorlagen sind
heute höchstens 500 px (Wikimedia-Vorschaubilder) bzw. 640 px (Flickr-Größe „z“) groß – für etwa 800 px größere
Fassungen der Quelle nehmen (Flickr „c“ = 800 px, Wikimedia-Vorschaubild in einer Standardbreite).

- [x] Skript zum Herunterladen und Verkleinern (nur fehlende Fotos, Pausen gegen HTTP 429), Ablage im Projekt, z. B.
  `app/assets/recipes/<rezept-id>.jpg`; Gesamtgröße messen. (04.12.2026: `npm run photos:recipes`, 12,0 MB.)
- [x] Flickr-Fotos: zuerst ein GitHub-Actions-Workflow, der sie herunterlädt, verkleinert und in `claude/nightly`
  committet (nur dieser Branch); geht das nicht, ein Skript für Benjamins Laptop zum Doppelklicken – dann Benjamin wie
  in Abschnitt 5a der Anweisungen fragen. Fotos, die sich noch nicht herunterladen ließen, bleiben bis dahin wie bisher.
  (04.12.2026: nicht nötig – Flickr war aus der Cloud erreichbar, alle 133 in Größe „c“ geholt.)
- [x] App und Web-Version zeigen die eigenen Dateien (in Expo Go und im Web-Export prüfen, dass keine Anfrage mehr an
  Wikimedia oder Flickr geht – der Web-Rauchtest kann das zählen); Bildnachweis unter dem Foto und Link zur Quelle
  bleiben. (04.12.2026: Web-Rauchtest zählt die Anfragen; in Expo Go ohne Gerät nicht prüfbar, die Bundles für iOS und
  Android enthalten die Fotos.)
- [x] Danach Abschnitt 4 der Datenschutzerklärung (Rezeptfotos) und „Kurz gesagt“ in `app/src/legal/texte.ts` und
  `docs/recht/datenschutz.md` anpassen bzw. streichen, Bildnachweis im Impressum und `docs/recht/README.md` nachziehen.
  (04.12.2026: Abschnitt 4 gekürzt statt gestrichen, damit die Nummern der übrigen Abschnitte bleiben.)

## ✅ Vorrang: Impressum Variante B (10.1, Benjamins Entscheidung vom 24.11.2026) – erledigt 24.11.2026

24.11.2026: Impressum mit den Angaben nach § 5 E-Commerce-Gesetz und der Offenlegung nach § 25 Mediengesetz
(„Medieninhaber und Diensteanbieter“, volle Anschrift mit „Österreich“, E-Mail, zweiter Kontaktweg, Gegenstand,
Bildnachweis); `angaben.ts` mit den Feldern Straße, Hausnummer mit Stiege und Tür, PLZ, Ort und zweiter Kontaktweg
(eine reine Telefonnummer erscheint als „Telefon: …“, `contactLine` in `lib/legal.ts`). Die Datenschutzerklärung nennt
unter „1. Verantwortlich“ dieselbe volle Anschrift – damit ist die Frage, ob dort der Wohnort genügt, erledigt.
Mindestalter-Platzhalter „noch offen“. `docs/recht/` auf Variante B (Variante A nur noch zum Vergleich). 3 neue Tests
(159). Benjamins Name ist eingetragen; Anschrift, E-Mail, zweiter Kontaktweg und „Stand“ fehlen noch (Claude fragt im
Chat), bis dahin „Entwurf“ und kein Pages-Build. Nachtrag: Claude hat die übrigen Angaben am 24.11. im Chat eingetragen
(Commit 69027d1); was noch zu prüfen ist, steht in Vorrang 2.

## ✅ Vorrang: Expo SDK 58 für Expo Go auf iPhone und Android (Benjamins Wunsch vom 24.11.2026) – erledigt 24.11.2026

24.11.2026: Expo SDK 58 mit React Native 0.88.1 und React 19.3 (`npx expo install expo@^58.0.0`, dann `--fix`); am Code
war nichts anzupassen, nur `package-lock.json` neu erzeugt und `tsconfig.json` so, wie SDK 58 sie schreibt. Geprüft:
expo-doctor 20/20, `npx expo install --check`, `npm run check` (112 App-, 56 Server-Tests), Web-Export und Rauchtest,
`expo export` für iOS und Android, das Manifest von `npx expo start` (`exposdk:58.0.0`) und die Entwicklungs-Bundles,
die Expo Go für iOS und Android lädt. Android ohne Gerät nicht abschließend prüfbar (unter „Ideen und Erkenntnisse“).
03.12.2026: expo-doctor meldete sechs Pakete mit neueren Fassungen innerhalb von SDK 58 (u. a. `expo` 58.1.1,
`expo-router` 58.0.34) – mit `npx expo install --fix` angehoben, danach expo-doctor 20/20, `npm ci` sauber, alle Checks,
Web-Export und Rauchtest, Konto-Test im Browser und `expo export` für iOS und Android grün.

Expo Go aus dem App Store bzw. Play Store unterstützt nur SDK 58 („Project is incompatible with this version of Expo
Go“), auf iOS lässt sich keine ältere Version installieren. Nach dem Upgrade-Leitfaden heben, Breaking Changes prüfen,
alle Checks plus Bundles für beide Plattformen; im PR „In 5 Minuten testen“ mit Expo Go für SDK 58 und den
Windows-Voraussetzungen (Git und Node.js LTS per winget, `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`).

## ✅ Vorrang: Server zum Testen auf dem Laptop, ohne XAMPP (8.1, Benjamins Wunsch vom 24.11.2026) – erledigt 24.11.2026

24.11.2026: CORS für den eigenen Rechner und private Netze (auch auf Fehlerantworten), `server/.env` mit Vorlage
`.env.example`, Ollama als kostenlose KI neben Claude (alle KI-Funktionen über `server/src/ai/provider.ts`, Prompts in
`ai/tasks.ts`), 503 `ai_not_configured` plus drei weitere `ai_*`-Codes mit Texten in fünf Sprachen, `/api/health` mit
KI-Zustand, Server-Zeile im Profil, `start-test.cmd`, Startmeldung mit WLAN-Adresse, KI und Firewall-Regel, README.
30 neue Server-Tests (86), 2 App-Tests (114); im Browser mit `npx expo start --web` und laufendem Server geprüft: Der
Import meldet ohne KI „Auf dem Server ist keine KI eingerichtet …“ statt „Keine Verbindung zum Server.“ Mit echtem
Ollama nicht prüfbar (unter „Ideen und Erkenntnisse“).

Im Browser (`npx expo start`, Taste `w`) zeigt der Rezept-Import „Keine Verbindung zum Server.“ Kein XAMPP: Es bringt
Apache, PHP und MySQL mit und kann den Node-Server nicht ausführen; der Server läuft direkt mit Node.js auf dem Laptop
(gleicher Rechner, Port 3000). Ziel: Ein Doppelklick startet alles; Import, Foto- und Bon-Erkennung, Übersetzen und
KI-Wünsche funktionieren, ohne dass Benjamin Geld ausgibt. Den Server im Internet für echte Tester gibt es seit dem
24.11.2026 (23:22 Uhr) als eigenen Vorrang 1 (oben).

- [x] CORS mit `hono/cors`: `http://localhost`, `127.0.0.1` und private Netze (10.x, 172.16–31.x, 192.168.x) mit
  beliebigem Port, weitere Ursprünge über `CORS_ORIGINS` (kommagetrennt); nicht pauschal jede Website. Mit Tests.
- [x] `server/.env` lesen, falls vorhanden; eingechecktes `server/.env.example` ohne Geheimnisse erklärt alle Variablen
  (`ALLOW_DEV_LOGIN=1` nur zum Testen); `.env` und `server/data/` stehen in `.gitignore`.
- [x] Kostenlose KI: Anbieter Ollama neben Claude. `AI_PROVIDER` (`claude` oder `ollama`); ohne Angabe Claude, wenn
  `ANTHROPIC_API_KEY` gesetzt ist, sonst Ollama, wenn es unter `OLLAMA_URL` (Standard `http://127.0.0.1:11434`)
  antwortet. Modell `gemma4:e4b` (versteht Bilder, `OLLAMA_MODEL`; im README `qwen3-vl:8b` als Alternative).
  `/api/chat` ohne Streaming, Temperatur 0, Bilder als Base64, `format` = JSON-Schema aus dem Zod-Schema, Denken aus;
  Antwort mit demselben Zod-Schema prüfen, Fehler auf die `AnalysisError`-Codes abbilden, großzügiges Zeitlimit (auch in
  der App). Alle KI-Funktionen über diese eine Stelle; Tests mit nachgebautem `fetch`, ohne echtes Ollama.
- [x] Ohne KI: KI-Endpunkte antworten mit 503 `ai_not_configured`, die App zeigt einen verständlichen Text in allen
  fünf Sprachen; `/api/health` meldet, welche KI aktiv ist.
- [x] `FoodTracker/start-test.cmd` zum Doppelklicken: bei Bedarf `npm install` in `server` und `app`, Server im eigenen
  Fenster, danach `npx expo start`. Beim Serverstart: Adresse im WLAN, aktive KI bzw. ob Ollama erreichbar ist,
  Hinweis auf die Firewall-Regel für Port 3000 (fürs iPhone).
- [x] Profil: eine Zeile zum Server – verbunden mit Claude, mit lokaler KI, ohne KI oder nicht erreichbar.
- [x] README und PR („In 5 Minuten testen“): `winget install Ollama.Ollama`, `ollama pull gemma4:e4b`, `git pull`,
  `FoodTracker\start-test.cmd` doppelklicken, im Browser Taste `w`, am iPhone den QR-Code, Firewall-Regel als
  Administrator; Instagram gibt die Beschreibung ohne Anmeldung oft nicht heraus → Caption ins Feld „Beschreibung“.
- [x] Prüfen: Server-Tests; im Browser mit `npx expo start --web` und laufendem Server scheitert der Import nicht mehr
  an der Verbindung (ohne KI kommt die neue Meldung); dazu der bisherige Web-Rauchtest.

## ✅ Vorrang: Ernährungshistorie automatisch und dauerhaft speichern (8.2, Benjamins Wunsch vom 24.11.2026) – erledigt 24.11.2026

24.11.2026: Tagebuch unter eigenen Schlüsseln (`foodtracker/diary/v1` plus ein Teil pro Jahr in Kurzform) mit
Migration, Löschmarken und Hinweis bei Speicherfehlern; Sicherung über `POST /api/diary/sync` (`server/data/diary/`,
pro Konto bzw. Geräte-ID, neuere Fassung gewinnt), Profil mit „1 Jahr“/„Alles“, Wochen- bzw. Monatsbalken, allen Tagen
zum Blättern und Karte „Sicherung“ (CSV, JSON, Import ohne Duplikate; neu `expo-sharing` und `expo-document-picker`).
20 App-Tests (134), 7 Server-Tests (93), Web-Rauchtest erweitert; im Browser mit laufendem Server geprüft: Gerät 1
sichert ins Konto, ein zweites Gerät mit demselben Konto bekommt die Historie zurück, ohne Konto pro Gerät. Teilen und
Dateiauswahl in Expo Go ohne Gerät nicht prüfbar (unter „Ideen und Erkenntnisse“).

Heute liegt das Tagebuch mit allem anderen unter einem Schlüssel in AsyncStorage bzw. localStorage, Speicherfehler
werden verschluckt, und das Profil zeigt nur 7 oder 30 Tage.

- [x] Nichts löscht Tagebucheinträge automatisch (keine Migration, kein neuer Plan, kein neuer Fragebogen); ein Test
  sichert das ab.
- [x] Tagebuch unter einem eigenen Schlüssel (mit Migration), damit es auch gespeichert wird, wenn der übrige Zustand mit
  Fotos und importierten Rezepten zu groß wird (localStorage meist etwa 5 MB, AsyncStorage unter Android 6 MB).
  Scheitert das Speichern, einen Hinweis zeigen.
- [x] Automatische Sicherung auf dem Server, sobald einer erreichbar ist: neue, geänderte und gelöschte Einträge im
  Hintergrund hochladen und beim Start abgleichen (über die Eintrags-ID; Gelöschtes als Löschmarke). Ablage unter
  `server/data/`, pro Konto, sonst pro Geräte-ID. Mit Konto (zum Testen Dev-Login) kommt die Historie auf einem neuen
  Gerät oder nach dem Löschen der Browserdaten zurück; im Profil in einem Satz erklären. Ohne Server alles lokal.
- [x] Im Profil „Historie exportieren“ (CSV und JSON) und „Importieren“ (JSON, ohne Duplikate).
- [x] Ansicht: neben 7 und 30 Tagen „1 Jahr“ und „Alles“; bei langen Zeiträumen Balken pro Woche bzw. Monat, Durchschnitt
  über die erfassten Tage und eine Liste zum Blättern durch alle vergangenen Tage.
- [x] Logik ohne native Module in `app/src/lib` mit Tests, Server-Endpunkte mit Tests, Texte in allen fünf Sprachen; die
  Sicherung in Teil B des Datenschutz-Entwurfs ergänzen.

## ✅ Vorrang: Verlinkte Videos in der gewählten Sprache (8.3, Benjamins Wunsch vom 24.11.2026) – erledigt 24.11.2026

24.11.2026: Eine Datei je Sprache (`server/src/data/videos/`), Feld `RecipeVideo.language`, alle 224 Videos per oEmbed
nachgeprüft – 16 Titel standen in automatischer deutscher Übersetzung, jetzt überall der Originaltitel; aufgeteilt in
193 de, 28 en, 1 it, 1 es, Keema Matar entfernt (Kanal auf Urdu). App: nur Videos der gewählten Sprache, sonst „🔎 Video
suchen · YouTube“ mit Rezeptname und Suchwort in dieser Sprache (`lib/videos.ts`, 9 Tests); Kopien und Editor behalten
die Katalogvideos. Server-Test für Videotitel in fünf Sprachen; Web-Rauchtest prüft Deutsch und Englisch. Teil 3 läuft
als Daueraufgabe weiter (oben), erste Etappe: 41 englische Videos.

Heute hat jedes Katalogrezept ein YouTube-Video (`server/src/data/recipeVideos.ts`), fast alle auf Deutsch.

1. Videos je Sprache (de, en, fr, it, es); `RecipeVideo` bekommt das Feld `language`, die vorhandenen Videos ihrer
   Sprache zuordnen.
2. Im Rezept nur Videos in der gewählten Sprache (de-AT und de-CH zählen als de). Gibt es dort keins, öffnet derselbe
   Knopf eine YouTube-Suche in dieser Sprache (Rezeptname in der Sprache plus `searchSuffix`). Die Suchlinks unter „Mehr
   Videos“, Originalbeiträge importierter Rezepte und selbst eingetragene Links bleiben. Logik in `app/src/lib` mit Tests.
3. Danach Daueraufgabe in Etappen – steht jetzt als eigener Abschnitt „Daueraufgabe: Videos je Sprache“ oben.

## ✅ Vorrang: Impressum & Datenschutz in App und Web-Version (Nachtschicht, 24.11.2026) – erledigt 24.11.2026

24.11.2026: Bildschirm „Impressum & Datenschutz“ (`/legal`) mit Impressum Variante A und Datenschutzerklärung Teil A
(Teil B und Mindestalter nur mit Server); in der App unter 👤 Profil, in der Web-Version zusätzlich „Impressum“ oben
rechts auf jeder Seite. Angaben nur in `app/src/legal/angaben.ts`, Texte in `app/src/legal/texte.ts`; solange etwas
fehlt, „📝 Entwurf“ mit Liste, und `npm run web:pages` bricht ab (zum Ausprobieren `-- --entwurf`). Platzhalter-Logik in
`lib/legal.ts` mit 13 Tests (156), Web-Rauchtest öffnet die Seite (auch auf Englisch), fünf Sprachen.

Nach den Vorrang-Abschnitten 8.1–8.3 und vor Punkt 8 erledigen. Grund: Nach dem Mergen geht die Web-Version auf GitHub Pages online, und laut USP braucht
„jegliche Website“ die Offenlegung nach § 25 Mediengesetz (Strafe bis 20.000 Euro). Die Entwürfe liegen in
`docs/recht/` (Erklärungen und Quellen in `docs/recht/README.md`).

- Neuer Bildschirm „Impressum & Datenschutz“: in der App unter Profil, in der Web-Version zusätzlich von jeder Seite
  aus erreichbar (WKO: „ständig leicht und unmittelbar auffindbar“), z. B. ein kleiner Link unten auf „Heute“.
- Benjamins Angaben (Name, Wohnort bzw. Anschrift, E-Mail …) an genau einer Stelle im Code, damit er sie in einer
  Datei einträgt; Texte aus `docs/recht/` übernehmen (Impressum Variante A, bis Benjamin entscheidet). Teil B der
  Datenschutzerklärung erst mit Server zeigen. Texte auf Deutsch, in den anderen Sprachen ein Satz dazu.
- Solange Angaben fehlen: in der App ein deutlicher Hinweis „Entwurf“, und `npm run web:pages` (damit auch der
  Pages-Workflow) bricht mit einer verständlichen Meldung ab – so geht keine Web-Version ohne Offenlegung online.
- Erkennung der Platzhalter in `app/src/lib` mit Tests; der Web-Rauchtest öffnet den neuen Bildschirm.

## ✅ Vorrang: Abgehaktes in den Vorrat (Benjamins Entscheidung vom 24.11.2026, Variante b) – erledigt 24.11.2026

24.11.2026: Knopf „🧺 Abgehaktes in den Vorrat (n)“ unter der Einkaufsliste; gebuchte Zeilen tragen „🧺 im Vorrat“.
Logik in `app/src/lib/shopping.ts` (8 Tests), Store-Aktionen `bookCheckedShopping` und `receiveOrder`, Bestellungen
merken sich Plan und Woche (`forWeek`). Web-Rauchtest bucht zwei Zeilen; mit lokalem Server und Demo-Lieferdienst
geprüft: jede Zeile genau einmal im Vorrat.

Direkt nach den Rezeptfotos umsetzen. Unter der Einkaufsliste ein Knopf „Abgehaktes in den Vorrat“: bucht alle
abgehakten Zeilen der Woche als Packungen × Packungsgröße in den Vorrat (mit Einkaufsdatum, damit die Haltbarkeit
stimmt). Nichts doppelt buchen: Was schon gebucht ist, merken; ein zweiter Tipp bucht nur neu Abgehaktes, und wird
später doch eine Bestellung für diese Woche geliefert, kommen die schon gebuchten Zeilen nicht noch einmal in den Vorrat.
Logik ohne native Module in `app/src/lib` mit Tests in `app/test/`, Texte in allen fünf Sprachen, im Browser prüfen.

## ✅ Vorrang: GitHub Pages vorbereiten (Benjamin richtet Pages ein, 23.11.2026) – erledigt 24.11.2026

24.11.2026: `.github/workflows/foodtracker-pages.yml` (Unterpfad aus `actions/configure-pages`), `app.config.js` setzt
`experiments.baseUrl` nur mit `WEB_BASE_PATH`, `npm run web:pages` baut nach `app/dist-pages/` samt angepasstem
Manifest und `404.html`; Rauchtest unter `/Bennitut/` wie auf GitHub Pages grün; Link in `clips.md` eingetragen.
Einschalten und mergen macht Benjamin (Anleitung im Kopf der Workflow-Datei und im PR).

Vor Punkt 5 erledigen – die Web-Version soll unter `https://bennitut.github.io/Bennitut/` laufen. Selbst nichts
veröffentlichen, nur vorbereiten; einschalten und mergen macht Benjamin.

- `.github/workflows/foodtracker-pages.yml` im Wurzelordner des Repos: bei Push auf `feature/food-tracker-app`
  (Pfade `FoodTracker/app/**` und `FoodTracker/server/src/**`) und per Hand (`workflow_dispatch`). Node 22,
  `npm ci` und Web-Export in `FoodTracker/app` mit Basis-Pfad `/Bennitut`, in `index.html` und `manifest.json` die
  absoluten Pfade (`/manifest.json`, `/icons/…`, `start_url`, `scope`) auf `/Bennitut/…` umschreiben, `404.html`
  als Kopie von `index.html` (Direktlinks), dann `actions/upload-pages-artifact` und `actions/deploy-pages`
  (Rechte `pages: write`, `id-token: write`, Umgebung `github-pages`).
- Den Basis-Pfad nur für diesen Build setzen (z. B. `app.config.js`, das `experiments.baseUrl` aus einer
  Umgebungsvariable liest), damit `npx expo start` lokal unverändert bleibt. Lokal mit Export und Rauchtest unter
  `/Bennitut/` prüfen.
- In `marketing/clips/clips.md` den Platzhalter durch `https://bennitut.github.io/Bennitut/` ersetzen und im PR
  erklären: nach dem Mergen unter Settings → Pages bei „Source“ „GitHub Actions“ wählen; lehnt GitHub die
  Bereitstellung wegen der Umgebung `github-pages` ab, dort unter Settings → Environments `feature/food-tracker-app`
  als erlaubten Branch eintragen.

## Aufgaben

- [x] **1. Gesundheitscheck und `npm run check`** in `app/` und `server/` (Typecheck, Server-Tests, Lint der App).
  - 23.11.2026: alles grün (Server-Typecheck, 55 Tests, App-Typecheck); ESLint eingerichtet, 2 Fehler und 5 Warnungen behoben, Expo-Pakete auf SDK-57-Stand, Sicherheitsupdates für hono im Server.
- [x] **2. Web-Version:** `npx expo export --platform web` muss durchlaufen (Stand 23.11.2026: scheitert,
  weil `react-native-web` fehlt). Funktionen, die im Browser nicht gehen (Kamera, Dateisystem,
  Video-Thumbnails, Apple-Login), sauber abfangen oder ausblenden. Ziel: Die App läuft ohne Server als
  statische Web-App.
  - 23.11.2026: Export läuft (`npm run web:export`, Single-Page-App in `app/dist/`); Fragebogen → Monatsplan → Einkauf → Vorrat klappt im Browser ohne Server, der Plan bleibt nach dem Neuladen erhalten; ohne Server keine Anfragen an `localhost`; Video-Einzelbilder nur in der App; Tab-Beschriftung nicht mehr abgeschnitten; neuer Browser-Rauchtest `npm run web:smoke`.
- [x] **3. Promo-Clips, um erste Tester zu gewinnen:** Sobald die Web-Version läuft, mit Playwright
  (headless Chromium) Bildschirmaufnahmen der wichtigsten Abläufe im Handy-Format aufnehmen, etwa
  Fragebogen → Monatsplan → Einkaufsliste → Vorrat. Daraus mit ffmpeg 2 bis 3 Hochkant-Clips schneiden
  (1080×1920, 15 bis 30 Sekunden, H.264, deutsche Texteinblendungen, ohne Musik), jeder unter 5 MB, unter
  `marketing/clips/`. Dazu `marketing/clips/clips.md` mit Vorschlägen für Beitragstexte (TikTok,
  Instagram, YouTube Shorts) und einer Anleitung, wo Interessierte die Web-Version testen können. Keine
  fremden Inhalte, Musik oder Logos ohne Lizenz.
  - 23.11.2026: drei Clips (20/16/18 s, je unter 1 MB) mit `make-clips.cjs` (Playwright-Screencast + ffmpeg, reproduzierbar), `clips.md` mit Beitragstexten und Tester-Anleitung (Link noch Platzhalter, bis das Hosting entschieden ist), `bildnachweise.md` für die Rezeptfotos.
- [x] **4. PWA:** Web-Manifest, Name, Icons, Theme-Farbe und ein Hinweis „Zum Home-Bildschirm hinzufügen“.
  - 23.11.2026: `public/manifest.json`, eigenes Symbol (Schüssel mit Blättern, `assets/icon-web.svg`) in allen Größen, Theme-Farbe, `lang="de"`; Chromium meldet die Web-App als installierbar. Hinweis „Als App nutzen“ unter „Heute“, sobald es einen Plan gibt (iPhone: Teilen → Zum Home-Bildschirm, Chrome/Android mit „Installieren“-Knopf), „Später“ blendet ihn dauerhaft aus.
- [x] **5. Offline-Modus als Standard:** Ohne Server-URL die Server-Funktionen (Foto- und Bon-Erkennung,
  Import, Übersetzen, Community, Bestellungen) freundlich als „bald verfügbar“ kennzeichnen statt Fehler
  zu zeigen.
  - 23.11.2026, Teil 1: `HAS_SERVER` in `lib/api.ts` und Karte `components/ComingSoon.tsx` („🚧 Bald verfügbar“, fünf Sprachen); Erfassen (Foto/Kassenbon) und Rezept-Import nutzen sie. Offen: Übersetzen, Community (Entdecken, Teilen), Bestellungen, KI-Wünsche im Plan, Anmeldung, Fotos/Bewertungen und „Text mit KI verbessern“.
  - 24.11.2026, Teil 2: Bestellungen und Community – „Liefern lassen“ (vorher rot „Keine Verbindung zum Server.“), „Aus der Community“ unter „Entdecken“ (vorher „… konnten nicht geladen werden.“) und „In der Community teilen“ bei eigenen Rezepten zeigen ohne Server den Hinweis `ComingSoonNote` (Abzeichen „🚧 Bald verfügbar“ und ein Satz, was bis dahin geht) und fragen den Server nicht mehr an; Web-Rauchtest prüft beides. Offen: Anmeldung (Profil, Anmelden, Nutzerverzeichnis), Übersetzen, KI-Wünsche im Plan, Fotos/Bewertungen, „Text mit KI verbessern“ und „Problem melden“.
  - 24.11.2026, Teil 3: Rest erledigt, damit ist Punkt 5 fertig. Rezept: Sterne ohne Server ausgeblendet, statt „Text mit KI verbessern“ und „Problem melden“ ein gesammelter Hinweis mit dem Tipp „Favorit“; „🌐 Übersetzen“ (Französisch, Italienisch, Spanisch) als Hinweis; eigene Fotos bleiben privat (Hinweis statt „Öffentlich/Nur ich“, kein „Öffentlich machen“). Plan: Feld für KI-Wünsche ausgeblendet, keine Anfrage. Profil, `/login` und Nutzerverzeichnis: „Bald verfügbar“. Web-Rauchtest prüft alles (Übersetzen auf Französisch), neuer Test für den Favorit-Hinweis (112 Tests); Clips 1 und 3 neu aufgenommen (ohne Wunschfeld und Sterne).
- [x] **6. Tests für die App-Logik** in `app/src/lib` (Planer, Vorrat, Nährwerte, Datumslogik) mit einem
  leichtgewichtigen Test-Runner ohne native Module.
  - 24.11.2026: `npm test` in `app/` (Node-Test-Runner + `tsx`, Teil von `npm run check`, rund 4 s): 79 Tests für Datum (fünf Zeitzonen, Zeitumstellung), Vorrat, Nährwerte/Kalorienbedarf, Planer wie in der App ohne Server (mit den Einkaufslisten ist jedes Gericht kochbar) und Übersetzungen. Zwei Fehler im Vorrat gefunden und behoben: leere Posten nach dem Runden und eine um einen Tag zu lange Haltbarkeit nach der Umstellung auf Sommerzeit.
- [x] **7. Rechtstexte als Entwürfe:** Datenschutzerklärung und Impressum (Österreich) mit klar markierten
  Platzhaltern für Benjamins Angaben. Nichts erfinden.
  - 24.11.2026: `docs/recht/` mit `impressum.md` (Variante A: Offenlegung nach § 25 Abs. 5 MedienG, Variante B: dazu § 5 ECG), `datenschutz.md` (Teil A für heute ohne Server: Gerät, GitHub Pages, Rezeptfotos, Links; Teil B für die Server-Funktionen) und `README.md` mit Checkliste der Angaben, drei Entscheidungen und Quellen mit Stand; Platzhalter `[[ANGABE|ENTSCHEIDUNG|PRÜFEN: …]]`. Was der Server speichert und an Anthropic schickt, aus dem Code nachgeprüft. RIS und Wikimedia waren nicht abrufbar.
- [x] **8. `docs/MONETARISIERUNG.md`:** Vorschlag kostenlos gegenüber Premium (KI-Funktionen verursachen
  API-Kosten und gehören ins Premium), Preisideen, Wege ohne Vorabkosten. Nur ein Konzept, keine
  Zahlungsanbindung.
  - 04.12.2026: `docs/MONETARISIERUNG.md` – Premium sind die KI-Funktionen (ohne Premium 5 Anfragen im Monat mit Konto, mit Premium 300, dazu ein Kostendeckel pro Konto); Kosten je Funktion für Opus 5.5, Sonnet 5.5 und Haiku 5.5 aus den Prompts geschätzt (ein eifriges Konto kostet mit Opus rund 19,50 $ im Jahr, mit Haiku rund 0,50 $); Preisideen 2,99 € im Monat bzw. 24,99 € im Jahr; erster Verkaufsweg ohne Vorabkosten ist ein Jahresabo in der Web-Version über Paddle, dazu Ko-fi, Stripe, RevenueCat und die Stores; Steuern und SVS in Österreich laut WKO. Keine Zahlungsanbindung. Preise der Claude-API am Abend noch einmal mit der Preisseite abgeglichen, die Rechnungen im Dokument stimmen.
- [x] **9. KI-Kosten im Server begrenzen:** Rate-Limit pro Nutzer oder Gerät, Cache für identische
  Anfragen, günstigstes geeignetes Modell je Funktion, Kostenschätzung pro Anfrage loggen.
  - 04.12.2026, Teil 1: Modell je Funktion und Kosten im Protokoll (`server/src/ai/models.ts`). Claude nimmt Haiku 5.5 für Übersetzen und „Text verbessern“, Sonnet 5.5 für Foto, Kassenbon, Import und KI-Wünsche (vorher Opus 5.5 für alles; ein eifriges Konto kostet so rund 9,35 $ statt 19,50 $ im Jahr), änderbar mit `CLAUDE_MODEL` bzw. `CLAUDE_MODEL_<FUNKTION>`. Das Serverfenster zeigt bei jeder Anfrage die geschätzten Kosten („rund 0,0078 $“, Preise der Claude-API vom 04.12., bei Haiku über 100.000 Tokens Eingabe der höhere Preis; nach einem serverseitigen Fallback jeder Versuch zum Preis seines Modells und welches Modell geantwortet hat), bei Ollama „kostenlos“; Startmeldung und `/api/health` nennen das Modell je Funktion. Ein vertipptes Modell meldet „KI nicht eingerichtet“ statt „internal“. Das Rate-Limit je Konto und Adresse gibt es seit 9.3 (`AI_REQUESTS_PER_HOUR`). 14 Server-Tests (455). Offen: Teil 2 Cache für gleiche Anfragen, Teil 3 Monatsdeckel für die Kosten (gesamt und je Konto bzw. Adresse) mit eigenem Fehlercode und Text in der App.
  - 04.12.2026, Teil 2: Zwischenspeicher für gleiche Anfragen (`server/src/ai/cache.ts`). Kommt genau dieselbe Anfrage noch einmal (dasselbe Foto, derselbe Beitrag, dasselbe Rezept in dieselbe Sprache), antwortet der Server 24 Stunden lang ohne neue KI-Anfrage; läuft dieselbe Anfrage gerade, wartet die zweite darauf (Doppeltipp, Wiederholung nach einem Verbindungsabbruch – bei Ollama spart das 20–90 s Grafikkarte). Prüfsumme (SHA-256) über Anbieter, Modell, Funktion, Anweisungen, Text und alle Bilder; nur im Arbeitsspeicher, höchstens 500 Antworten, Abgelaufenes fällt auch ohne neue Anfrage weg, Fehler werden nicht gespeichert, jede Anfrage bekommt ihre eigene Kopie. Nicht für KI-Wünsche im Plan (ein neuer Plan soll neue Vorschläge bringen). `AI_CACHE_HOURS` (0 = aus) und `AI_CACHE_ENTRIES`; Startmeldung „KI-Zwischenspeicher“, im Serverfenster „aus dem Zwischenspeicher … kostenlos“. Treffer zählen weiter zu `AI_REQUESTS_PER_HOUR` (die Grenze schützt auch den Server). Datenschutzerklärung B3 um einen Absatz ergänzt (App und `docs/recht/datenschutz.md`; was an wen geht, ändert sich nicht, deshalb keine neue Einwilligung). 16 Server-Tests (471). Offen: Teil 3 Monatsdeckel für die Kosten (gesamt und je Konto bzw. Adresse) mit eigenem Fehlercode und Text in der App.
  - 05.12.2026, Teil 3: Monatsdeckel für die Kosten bei Claude (`server/src/ai/budget.ts`, Migration 5 mit Tabelle `ai_spend`) – damit ist Punkt 9 fertig. Der Server zählt je Kalendermonat (UTC) die geschätzten Kosten jeder Anfrage an Claude in der Datenbank (übersteht also auch das Einschlafen bei Render): für alle zusammen (`AI_BUDGET_USD_PER_MONTH`, Standard 5 $) und je Konto (`AI_BUDGET_USD_PER_ACCOUNT`, Standard 1 $; ein eifriges Konto braucht mit Sonnet rund 0,78 $), `0` = kein Deckel. Vorläufige Entscheidung statt „je Adresse“: Alle Anfragen ohne Konto teilen sich einen Deckel wie ein Konto – so speichert der Server keine IP-Adressen für einen Monat (die Datenschutzerklärung verspricht höchstens eine Stunde), Adressen wechseln ohnehin, und Konten bleiben nutzbar, wenn ohne Konto viel gefragt wird; das stündliche Limit je Adresse bleibt. Ist ein Deckel erreicht, antwortet der Server bis zum Monatsersten mit `429 ai_budget_exceeded` samt `scope` (total, account, anonymous), `resetAt` und `Retry-After`; Import und Video-Import brechen vorher ab, bevor ein Beitrag geladen oder ein Video hochgeladen wird. Die App zeigt dazu in fünf Sprachen, ab welchem Tag es wieder geht (ohne Konto mit dem Hinweis auf „Anmelden oder registrieren“). Antworten aus dem Zwischenspeicher und Ollama zählen nicht; abgelehnte oder abgebrochene Antworten von Claude zählen mit (die Tokens kosten), ein Modell ohne bekannten Preis zum teuersten bekannten. Serverfenster „– diesen Monat 0,5 $ von 5 $“, Startmeldung „KI-Monatsdeckel“ (nur mit Claude). Die Zählung je Konto und ohne Konto löscht der Server nach dem Ende des Folgemonats (beim Start und täglich), mit dem Konto sofort; sie steht im Export des Kontos. Datenschutzerklärung B3 um einen Absatz nur für Claude ergänzt (App und `docs/recht/datenschutz.md`; berechtigtes Interesse, keine neue Einwilligung). 40 Server-Tests (511), 4 App-Tests (297), Web-Rauchtest mit dem Hinweis, Ende-zu-Ende-Test grün. Kontingente (Zahl der Anfragen je Monat für Premium) kommen erst mit Premium.
- [x] **10. Store-Vorbereitung ohne Konten:** `eas.json` mit den Profilen development, preview und
  production sowie Store-Texte DE/EN unter `docs/store/`. Nichts einreichen.
  - 05.12.2026: `app/eas.json` nach der Vorlage von `eas build:configure` (EAS CLI 27.11.0): development (Development Build, intern), preview (intern – auf Android eine APK zum direkten Installieren), production (Stores; Build-Nummer zählt EAS mit `appVersionSource: remote` und `autoIncrement`), je Profil die gleichnamige EAS-Umgebung, `submit.production` leer (Apple-ID beim Einreichen eingeben, nicht ins öffentliche Repository). Mit `npx eas-cli@27.11.0 config --eas-json-only` ohne Anmeldung geprüft: alle drei Profile für Android und iOS gültig, Gegenprobe mit Tippfehler rot. Bewusst kein `@expo/eas-json` als Testpaket: Es zieht über `bunyan` `dtrace-provider` nach, das bei `npm install` unter Windows ohne Build-Tools mit node-gyp-Fehlern lärmt. `app.json`: `ios.config.usesNonExemptEncryption: false` (die App verschlüsselt nichts selbst; App Store Connect fragt dann nicht bei jedem Build). Store-Texte in `docs/store/de.md` und `en.md` (Name, Untertitel, Werbetext, Schlüsselwörter, Kurzbeschreibung, Beschreibung, dazu ein Zusatz für die Server-Funktionen) beschreiben nur, was ohne Server geht – sonst droht die Ablehnung nach Apple 2.1(a). Store-Name „FoodTracker: Essen ohne Reste“ bzw. „FoodTracker: Zero-Waste Meals“, weil es viele ähnliche Namen gibt (Home-Bildschirm weiter „FoodTracker“). `docs/store/README.md`: Profile, Kosten (Apple 99 USD im Jahr, Google einmalig 25 USD, EAS gratis mit 15+15 Builds im Monat), Hürden (Google: 12 Tester:innen 14 Tage am Stück; Händlerstatus mit öffentlicher Anschrift und Telefonnummer, bei Google ab 1. März 2027 weltweit; „Bald verfügbar“; Nutzerinhalte nach Apple 1.2; Datenschutz-Angaben; Screenshots) und der Ablauf mit `eas init`, `build`, `submit`, mit Quellen. 15 App-Tests (312): Grenzen je Feld (Schlüsselwörter in Bytes), Überschriften nennen dieselben Grenzen, Beschreibung mit Zusatz unter 4000, keine Werbewörter, Emojis oder fremden Marken in Name, Untertitel, Kurzbeschreibung und Schlüsselwörtern, Kurzbeschreibung nicht in der Beschreibung; `eas.json` mit den drei Profilen, preview intern und production für die Stores, ohne Geheimnisse und E-Mail-Adressen.

Am 05.12.2026 aus „Ideen und Erkenntnisse“ priorisiert (Stabilität und Bedienbarkeit vor neuen Funktionen): zuerst
Fehler, die Benjamin und erste Tester:innen in der Web-Version und mit dem Server auf dem Laptop (Weg a) spüren, dann
Datenschutz und Grenzen, bevor andere den Server nutzen, zuletzt die Store-Vorbereitung. Jede Aufgabe nennt die Ideen,
die sie erledigt; die werden dann dort mit ✅ abgehakt. Was nur am Gerät, mit echten Diensten oder erst mit Weg (b)
geht, und neue Funktionen bleiben unter „Ideen und Erkenntnisse“.

- [x] **11. Rückfragen im Browser:** „Löschen“ bei eigenen Rezepten und eigenen Fotos, „Ausblenden“ eines
  Katalogrezepts und die Rückfragen im Admin-Bereich tun in der Web-Version nichts, weil `Alert.alert` in
  react-native-web leer ist. Eine Funktion in `lib/`, die im Browser `window.confirm` nimmt und in der App
  `Alert.alert`, an allen vier Stellen; im Web-Rauchtest ein eigenes Rezept anlegen und löschen. Idee „Löschen geht in
  der Web-Version nicht“ (Benjamin am 24.11.: nicht vor Punkt 8 – der ist fertig).
  - 05.12.2026: `lib/confirm.ts` (`askToConfirm`, ohne react-native) und `lib/confirmDialog.ts` (`confirmAction`): im Browser `window.confirm` mit Titel, Leerzeile und Name, in der App `Alert.alert` wie bisher („Abbrechen“ zuerst, roter Knopf, Wegtippen unter Android heißt Nein; blockiert ein Browser Rückfragen, wird nichts gelöscht). Umgestellt an allen vier Stellen: Foto löschen, eigenes Rezept löschen, „Ausblenden“ eines Katalogrezepts und die Rückfragen im Admin-Bereich (Sperren, Foto löschen, Zurücksetzen). 5 App-Tests (317), einer davon schlägt an, sobald jemand wieder `Alert.alert` direkt nimmt. Der Web-Rauchtest speichert ein Katalogrezept als eigenes und löscht es: „Abbrechen“ behält es, „OK“ löscht es auch nach dem Neuladen – gegen den alten Stand rot („zeigt im Browser keine Rückfrage“), jetzt grün. Bundles für iOS und Android bauen.
- [x] **12. Kleine Fehler in der Oberfläche:** Tab-Leiste auf Französisch, Italienisch und Spanisch nicht abschneiden;
  `colors.warning` für Text abdunkeln (Kontrast ab 4,5 : 1); Chips melden ihren Zustand im Browser (`aria-selected`,
  `aria-disabled`); Anzeigename im Profil ohne Server ausblenden; KI-Fehlertexte ohne „Server-Rechner“ und „README“
  (Tester:innen sehen sie über den Tunnel); englische Texte einheitlich amerikanisch; die Mail mit dem Code siezt auf
  Französisch wie die App. Fünf Sprachen, Web-Rauchtest bei 360 px. Ideen „Tab-Leiste auf Französisch abgeschnitten“,
  „Kontrast von Orange auf Hellorange“, „Chips melden ihren Zustand im Browser nicht“, „Anzeigename im Profil ohne
  Server ohne Wirkung“, „KI-Fehlertexte nennen den Laptop“, „Englische App-Texte mischen Schreibweisen“, „Mail mit dem
  Code duzt auf Französisch“.
  - 08.12.2026: Tab-Leiste bei 360 px in allen fünf Sprachen ohne Abschneiden (vorher „Aujourd'hui“, „Provisions“, „Despensa“ und knapp „Shopping“): Die Beschriftung nutzt 58 statt 50 px (negativer Rand gegen den festen Innenabstand von React Navigation, im Browser zusätzlich ohne die 100-%-Grenze von react-native-web), und eine Sprache mit einer Beschriftung über zehn Zeichen (Französisch) bekommt 10 statt 11 px – die Standardgröße von React Navigation. `colors.warning` ist jetzt #A0561A (5,5 : 1 auf Weiß, 4,9 : 1 auf Hellorange und Hintergrund, vorher 2,9 bzw. 2,6 : 1), `warningText` entfällt; die Farben liegen in `components/colors.ts` ohne react-native, damit ein Test den Kontrast nach WCAG rechnen kann. Chips melden ihren Zustand im Browser mit `aria-pressed` (für Schaltflächen gibt es `aria-selected` dort nicht), in der App mit `aria-selected`/`aria-disabled`. Anzeigename im Profil nur mit Server. KI-Fehlermeldungen in fünf Sprachen allgemein, ohne Ollama, Modell, ffmpeg, „Server-Rechner“ und README; was fehlt, schreibt der Server bei jeder abgelehnten KI-Anfrage ins Serverfenster („KI-Anfrage abgelehnt: gemma4:e4b fehlt – „ollama pull gemma4:e4b““). Englische App-Texte amerikanisch (favorite, catalog, analyze, recognize, canceled), ein Test findet britische Schreibweisen. Die Mail mit dem Code siezt auf Französisch. 4 App-Tests (321), 2 Server-Tests (513); Web-Rauchtest mit Tab-Leiste bei 360 px in fünf Sprachen, Chips im Fragebogen und „Gegessen“ sowie ohne Anzeigename – gegen den alten Stand rot, jetzt grün; Ende-zu-Ende- und Konto-Test grün (der Konto-Test erwartet den neuen Text).
- [x] **13. Textfelder nach einem Abgleich:** Wünsche im Plan und Anzeigename zeigen nach einem Abgleich von einem
  anderen Gerät den alten Text, Weitertippen schreibt ihn zurück. Kontrolliert machen bzw. mit `key` neu aufbauen, mit
  Test. Idee „Textfelder zeigen nach einem Abgleich den alten Text“.
  - 09.12.2026: `SyncedInput` in `components/ui.tsx`, Logik in `lib/syncedText.ts`: ein kontrolliertes Feld, das zeigt, was getippt wurde (beim Anzeigenamen auch ein Leerzeichen am Ende, das nicht gespeichert wird), und einen neuen Wert aus dem Zustand übernimmt, sobald er nicht von dieser Eingabe stammt – dann kam er vom Abgleich. Kontrolliert statt `key`, weil ein neu aufgebautes Feld den Fokus verlöre; ohne `useEffect` und ohne `setState` beim Rendern (der angezeigte Text wird aus Eingabe und Zustand abgeleitet). Wünsche im Plan und Anzeigename nutzen es; ein Test schlägt an, sobald ein Bildschirm wieder `defaultValue={settings.…}` nimmt. 5 App-Tests (370). `web:account` öffnet im ersten Browser Profil bzw. Plan, ändert im zweiten Anzeigename und Wünsche und gleicht im ersten wie beim Zurückkehren in den Tab ab – gegen den alten Stand rot („Offenes Feld „Anzeigename“ zeigt nach dem Abgleich „Nachtschicht““, Weitertippen schrieb „Nachtschicht 2“ bzw. „Mehr Gemüse und Tofu“ ins Konto), jetzt grün. Dabei gesehen: Im Browser folgte ein Feld, in das noch nie getippt wurde, auch vorher dem neuen Wert; betroffen war, wer schon getippt hatte. Web-Rauchtest und Bundles für iOS und Android grün.
- [x] **14. Plan: Tauschen und Neu planen behalten, was war:** Tauschen in der laufenden Woche plant die schon
  vergangenen Tage mit (dort steht danach ein anderes Gericht, auch bei Gegessenem), „Neu planen“ an einem späteren Tag
  setzt das Gegessene von heute zurück. Vergangenes und Gegessenes wie fixiert behandeln, ohne dass danach 🔒 erscheint;
  Tests in `lib/replan.ts`. Idee „Tauschen in der laufenden Woche plant die schon vergangenen Tage dieser Woche mit“.
  - 09.12.2026: `prepareReplan` in `lib/replan.ts` gibt dem Planer Vergangenes (vor heute) und Gegessenes aus den neu geplanten Wochen wie fixierte Gerichte mit und merkt sie sich als `kept`; `finishReplan` nimmt ihnen danach das 🔒 (fixierte bleiben fixiert, das getauschte Gericht auch). Ausnahme ist das getauschte Gericht selbst; gibt es ein Rezept nicht mehr (z. B. von einem Admin ausgeblendet), plant der Planer den Platz neu statt „Ein fixiertes Gericht gibt es nicht mehr“ zu melden. „Neu planen“ beginnt weiter heute und nimmt das Gegessene von heute an seinem Kalendertag mit. Der Haken „Gegessen“ wandert mit dem Gericht (`carryEaten` im Store: gleicher Kalendertag, gleiche Mahlzeit, gleiches Rezept) – vorher hing er am Platz und fiel bei neuem Startdatum ganz weg. „⇄ Tauschen“ ist bei Gegessenem gesperrt (es steht schon im Tagebuch und ist vom Vorrat abgebucht). `mealKey` liegt jetzt in `lib/replan.ts`. Hinweise unter „Neu planen“ und im Tausch-Dialog in fünf Sprachen. 16 App-Tests (386), davon 2 mit dem echten Planer – gegen den alten Stand rot (Tag 0 bzw. das gegessene Mittagessen hatten danach ein anderes Rezept). Web-Rauchtest: Gegessenes bleibt beim Tauschen eines anderen Gerichts mit Rezept und „✓“, ohne 🔒, und mit Playwrights Uhr drei Tage später bleiben beim Tauschen an Tag 5 alle 9 Gerichte der Tage 1 bis 3 – gegen den alten Stand rot (alle 9 geändert, „Tauschen“ beim Gegessenen antippbar), jetzt grün. Bundles für iOS und Android grün.
- [ ] **15. „Daten auf diesem Gerät löschen“ im Profil:** mit Rückfrage (Aufgabe 11); löscht Plan, Vorrat, Tagebuch,
  eigene Rezepte und Einstellungen auf dem Gerät und meldet ab (sonst kämen sie mit dem Abgleich zurück; das Konto
  bleibt, dafür gibt es „Konto löschen“). Hilft beim Testen des ersten Fragebogens in Expo Go und passt zur
  Datenschutzerklärung. Idee „„App-Daten zurücksetzen“ im Profil fehlt“.
- [ ] **16. Eigene Fotos aus dem gespeicherten Zustand nehmen:** Sie stehen als data-URI im übrigen Zustand; nach einigen
  Dutzend ist localStorage (rund 5 MB) bzw. AsyncStorage unter Android (6 MB) voll, dann werden Plan und Vorrat nicht
  mehr gespeichert. Fotos in einen eigenen Speicher (Browser IndexedDB, App Dateien mit `expo-file-system`), mit Umzug,
  Abgleich wie bisher; Vorschaubilder importierter Rezepte dabei wie eigene Fotos auf 800 px verkleinern. In
  Teilschritten. Ideen „Eigene Fotos füllen den Speicher“, „Vorschaubilder importierter Rezepte werden nicht
  verkleinert“.
- [ ] **17. Checks bei jedem Push:** GitHub-Actions-Workflow für Pushes auf `claude/nightly` und PRs mit `npm run check`
  in `app/` und `server/` (für öffentliche Repositories kostenlos) – Benjamin sieht im PR ein grünes Häkchen; später
  auch `web:smoke`. Idee „Checks bei jedem Push (GitHub Actions)“.
- [x] **18. Datenschutz, bevor andere den Server nutzen** (= V0.2, Teilschritte unter „Vorrang 0“; mit dem Schluss seit
  18.12.2026 fertig): (a) Sicherung des Tagebuchs und Abgleich erst nach Nachfrage,
  im Profil abschaltbar, nach „Konto löschen“ aus; (b) Einwilligung in die KI-Funktionen auf dem Server nachweisen
  (Fassung, Zeitpunkt, Widerruf je Konto bzw. Gerät, ohne Inhalte) und mit dem Konto verbinden; (c) im
  Nutzerverzeichnis nur Konten, die zustimmen. Teil B der Datenschutzerklärung nachziehen. In Teilschritten. Ideen
  „Sicherung der Historie startet ohne Nachfrage“, „Nach „Konto löschen“ geht die Historie wieder in die Sicherung pro
  Gerät“, „Einwilligung nachweisen“, „Einwilligung gilt pro Gerät“, „Nutzerverzeichnis nur mit Zustimmung“.
  - 18.12.2026: fertig in den Teilschritten V0.2 Teile 1 bis 5 (11. bis 18.12.2026) und dem Schluss unter „Vorrang 0“ –
    Einwilligungen vor Sicherung, Abgleich, KI-Funktionen und Nutzerverzeichnis, auf dem Server nachgewiesen und
    widerrufbar; Teil B ohne Platzhalter, im Impressum das Kontaktformular statt der Telefonnummer.
- [x] **19. Grenzen für einen Server für andere** (= V0.3, Teilschritte unter „Vorrang 0“; mit Teil 5 seit 19.12.2026 fertig): Speicherplatz je Konto (50 MB Fotos – Benjamins Antwort vom 11.12.2026),
  öffentliche Fotos und geteilte Rezepte nur mit Konto, Fotos für die Erkennung vorher auf etwa 1600 px verkleinern,
  fremde Bildadressen in Admin-Änderungen ablehnen, „Abbrechen“ beendet auch die laufende KI-Anfrage. Ideen
  „Speicherplatz je Konto begrenzen“, „Fotos ohne Konto“, „Fotos für die Erkennung verkleinern“, „Katalogfotos nur über
  `recipeImages.ts` ändern“, „Abbrechen während der KI-Antwort“.
  - 19.12.2026: fertig in den Teilschritten V0.3 Teile 1 bis 5 (18. und 19.12.2026) unter „Vorrang 0“ – höchstens 50 MB
    Fotos je Konto, öffentliche Fotos und geteilte Rezepte nur mit Konto, Fotos für die Erkennung verkleinert, keine
    fremden Bildadressen in Admin-Änderungen, „Abbrechen“ beendet auch die KI-Anfrage.
- [ ] **20. Store-Vorbereitung, Teil 2:** Store-Builds ohne „Bald verfügbar“ (Schalter im Profil production),
  Datenschutz-Angaben für App Store und Google Play als Entwurf in `docs/store/`, Store-Screenshots mit Playwright
  (Deutsch und Englisch, Beispieldaten). Für das App-Symbol einen Vorschlag machen und Benjamin per Auswahlmenü fragen.
  Ideen „Store-Builds ohne „Bald verfügbar““, „Datenschutz-Angaben für die Stores vorbereiten“, „Store-Screenshots mit
  Playwright“, „App-Symbol ist noch das Expo-Standardsymbol“.
- [x] **21. npm audit in `app/` (frühestens 13.12.2026, dann vor der obersten offenen Aufgabe):** `cross-spawn` 7.1.x
  und `minimatch` mit `npm audit fix` bzw. dem nächsten Expo-Patchstand anheben (nicht `--force`), alle Checks. Idee
  „npm audit in `app/`“.
  - 17.12.2026: `npm update cross-spawn minimatch` statt `npm audit fix` – Letzteres hätte auch Unbeteiligtes neu
    aufgelöst (etwa `noxcturnal` von `@expo/metro-config`); so ändern sich in `package-lock.json` genau zwei Einträge:
    `cross-spawn` 7.0.6 → 7.1.2 (kritisch, nur Windows; veröffentlicht 29.11.2026) und `minimatch` für ESLint
    (`@typescript-eslint/typescript-estree`) 11.0.9 → 11.0.13. Es bleibt `minimatch` 10.2.6 in `@expo/fingerprint`
    (mittel): Eine behobene 10er-Fassung gibt es nicht, auch das neueste `@expo/fingerprint` (0.22.0) verlangt `^10.2.6`,
    und `npm audit fix --force` setzte Expo auf SDK 52 zurück – das wartet auf Expo (Aufgabe 22). Den nächsten
    Expo-Patchstand (expo 58.1.4, expo-router 58.1.1) gibt es erst seit 16.12.2026; damit nicht einen Tag alte Pakete
    unbeaufsichtigt hineinkommen, ebenfalls Aufgabe 22. Checks: App-Typecheck, Lint und 476 Tests, Web-Export,
    Web-Rauchtest, Bundles für iOS und Android grün; `npx expo-doctor` meldet nur die sieben Pakete hinter dem
    neuesten Patchstand von SDK 58 (gab es schon vorher).
- [x] **22. Abhängigkeiten nachziehen (frühestens 30.12.2026, dann vor der obersten offenen Aufgabe):** In `app/`
  `npx expo install --fix` auf den dann neuesten Patchstand von SDK 58 (am 17.12.2026: expo 58.1.4, expo-router
  58.1.1, react-native 0.88.2, react-native-screens 4.31.0, expo-file-system 58.0.18, expo-secure-store 58.0.4,
  expo-status-bar 58.0.6) und `npx expo-doctor` ohne Fehler; danach `npm audit` – verlangt ein neues
  `@expo/fingerprint` ein behobenes `minimatch`, ist das mit erledigt. Im Server `npm audit fix` für `vite` (kritisch,
  aber nur der Entwicklungsserver von Vite, den hier niemand startet; `vite` kommt als Peer von `vitest`, die Lösung
  brächte am 17.12.2026 vite 8.4.4 vom 15.12. und rolldown 1.5.1 vom 16.12.). Alle Checks samt `web:account`,
  `web:e2e` und Bundles. Idee „Abhängigkeiten erst nach zwei Wochen“.
  - 31.12.2026: In `app/` der Patchstand vom 16.12.2026 – expo 58.1.4, expo-router 58.1.1, react-native 0.88.2,
    react-native-screens 4.31.0, expo-file-system 58.0.18, expo-secure-store 58.0.4, expo-status-bar 58.0.6 – mit
    `npx expo install expo@~58.1.4` und danach `EXPO_OFFLINE=1 npx expo install --fix` (Paketliste von expo 58.1.4
    statt der neuesten aus dem Netz), alles mit `npm_config_before=2026-12-17T00:00:00Z` aufgelöst: Jede neue Fassung im
    Lockfile ist mindestens zwei Wochen alt (je Paket geprüft, die jüngste ist expo 58.1.4 vom 16.12., 19:39 UTC).
    `npx expo-doctor` gegen expo 58.1.4 (offline) 20/20; online meldet es vier Pakete vom 22.12. (expo 58.1.5,
    expo-linking 58.0.18, expo-router 58.1.2, expo-sharing 58.0.25) – die kommen mit Aufgabe 23. `npm audit` kennt seit
    dem 17.12. neue Lücken: `js-yaml` 4.3.3 (hoch; ESLint und `@expo/xcpretty`) und `ua-parser-js` 1.0.42 (mittel; über
    fbjs in react-native-web) mit `npm update js-yaml ua-parser-js` behoben (genau zwei Einträge im Lockfile). Offen
    bleiben `ws` (hoch; Metro und Expo CLI, Lösung vom 18.12.), `minimatch` und `@isaacs/nonrecursive-glob-match`
    (mittel; ESLint, Lösung vom 25.12.), `node-forge` (hoch; Expo CLI für `expo start --https`, 1.5.0 vom 27.12.) und
    `minimatch` in `@expo/fingerprint` (wartet weiter auf Expo) – alles Werkzeuge auf dem Laptop, nicht die App; Aufgabe
    23. Im Server vite 8.4.4 mit rolldown 1.5.1 und hono 4.13.27 (Lücke im Lambda-Adapter, hier nicht genutzt) – `npm
    audit` ohne Befund. npm 10.9 stürzt beim Aktualisieren von vite in den Peer-Abhängigkeiten von vitest ab („Cannot
    read properties of null (reading 'edgesOut')“, auch ohne `--before`), deshalb hat `npx npm@12.2.3 update vite` das
    Lockfile geschrieben; `npm ci` mit npm 10 läuft damit. Checks: App 930 und Server 780 Tests, Typecheck und Lint,
    Web-Export und Web-Rauchtest, `web:account`, `web:e2e`, `web:google`, `web:pages` unter `/Bennitut/` (ohne
    Server-Adresse mit Rauchtest grün; mit der Render-Adresse baut es, der Rauchtest scheitert aber an den fünf Prüfungen,
    die ohne Server rechnen – Idee „Rauchtest für `dist-pages` mit Server-Adresse“), Bundles für iOS und Android grün.
    Vorläufige Entscheidung (im PR): Auch der Patchstand vom 22.12. wartet zwei Wochen, obwohl die Aufgabe „den dann
    neuesten“ nennt – derselbe Grund wie in der Idee; für Expo Go macht ein Patchstand keinen Unterschied.
- [ ] **23. Abhängigkeiten, zweite Runde (frühestens 10.01.2027, dann vor der obersten offenen Aufgabe):** Wie Aufgabe
  22 mit `npm_config_before=<heute minus zwei Wochen>`: in `app/` der dann neueste Patchstand von SDK 58, der zwei Wochen
  alt ist (am 31.12.2026 waren es expo 58.1.5, expo-linking 58.0.18, expo-router 58.1.2 und expo-sharing 58.0.25 vom
  22.12.), danach `npm update ws minimatch @isaacs/nonrecursive-glob-match node-forge` (Lösungen vom 18., 25. und
  27.12.2026; bei node-forge folgten 1.6.0 und 1.7.0 binnen drei Tagen) und `npm audit`; `minimatch` in
  `@expo/fingerprint` nur, wenn Expo es anhebt. Stürzt npm 10 ab, `npx npm@12.2.3` nehmen (wie in Aufgabe 22). Ist SDK
  59 bis dahin stabil, gilt zuerst Aufgabe 24. Alle Checks wie bei Aufgabe 22.
- [ ] **24. Expo SDK 59, sobald es stabil ist (zu Beginn jedes Laufs prüfen; dann vor allem anderen):** SDK 59 ist seit
  09.12.2026 Beta (`expo@next`, am 31.12. 59.0.7; React Native 0.89). Wird es stabil – `npm view expo dist-tags.latest`
  beginnt mit 59, bzw. `beta` fehlt bei 59.0.0 in https://api.expo.dev/v2/versions/latest –, gibt es im App Store bald
  nur noch Expo Go für SDK 59; das iPhone aktualisiert es von selbst, und die App öffnet dort nicht mehr („Project is
  incompatible with this version of Expo Go“, wie am 24.11.2026 bei SDK 58). Dann wie im Vorrang „Expo SDK 58“
  unten: Upgrade-Leitfaden, Changelog und Breaking Changes von SDK 59 lesen, `npx expo install expo@^59.0.0`, `npx expo
  install --fix`, `npx expo-doctor`, alle Checks samt Bundles für iOS und Android, „In 5 Minuten testen“ im PR anpassen.
  Ausnahme von der Zwei-Wochen-Regel: Ohne Update kann Benjamin auf dem iPhone nicht testen. Während der Beta nichts
  tun.

## Vorrang 7: Sicherheit von Web-Version, App und Server – zum Schluss (Benjamins Wunsch vom 01.01.2027, 22:31 Uhr, im Chat)

Benjamins Wortlaut: „Cyber Security Aufgaben zur Liste hinzufügen damit die Webseite und die App sicherer ist soll aber als
letztes erledigt werden“. **Reihenfolge:** trotz der Nummer erst, wenn Vorrang 5 und 6 und alle nummerierten Aufgaben
darüber (15, 16, 17, 20, 23, 24) fertig sind; wartet eine davon nur auf einen Termin oder auf Expo, hält sie Vorrang 7
nicht auf. Neue Punkte aus „Ideen und Erkenntnisse“ kommen danach, sonst käme die Sicherheit nie dran. Pro Lauf ein
abgeschlossener, grüner Teilschritt in dieser Reihenfolge.

Regeln für alle Punkte: Erst nachsehen, was es schon gibt (9.1, 9.3 Teil 4, V0.2, V0.3), und nichts doppelt bauen. Nur
gegen einen lokalen Server mit erfundenen Daten testen, nie gegen Render, Neon, GitHub Pages oder fremde Dienste. **Das
Repo ist öffentlich:** Eine noch offene Lücke nicht mit Einzelheiten in BACKLOG.md, PR, Commit oder Bericht beschreiben,
sondern gleich beheben und bis zum Merge nur allgemein nennen („Zugriffsschutz verbessert, bitte bald mergen“). Jede
behobene Lücke bekommt einen Test, der vorher rot war. Review mit dem ECC-Agenten `security-reviewer`, dazu der Skill
`security-review`. Keine kostenpflichtigen Dienste.

- [ ] **V7.1 Bestandsaufnahme.** Neu `docs/SICHERHEIT.md`: welche Daten wo liegen (Gerät, Browser, Render, Neon, Brevo),
  wer sie angreifen könnte und was schon schützt. Web und Server gegen OWASP ASVS (Stufe 1) prüfen, die App gegen OWASP
  MASVS; je Punkt „erfüllt“, „nicht zutreffend“ oder „in Arbeit“. Ergebnis nach Risiko ordnen und V7.2 bis V7.8 danach
  ergänzen oder umstellen.
- [ ] **V7.2 Zugriffsrechte für jede Schnittstelle.** Ein Test geht alle Endpunkte des Servers durch: ohne Anmeldung, mit
  fremdem Konto, mit gesperrtem Konto und ohne Admin-Rechte. Niemand liest, ändert oder löscht fremde Tagebücher, Gewichte,
  Pläne, Fotos oder Rezepte, auch nicht mit erratener ID. Ein neuer Endpunkt ohne Eintrag macht den Test rot. Das Teilen
  im Haushalt (V5.8) besonders prüfen: Austritt und Entfernen wirken sofort.
- [ ] **V7.3 Anmeldung und Sitzungen.** Häufige Passwörter ablehnen (Liste im Projekt, keine Anfrage nach draußen), im Profil
  angemeldete Geräte zeigen und „Überall abmelden“, E-Mail bei geändertem Passwort, Anmeldung mit Google und Codes zum
  Zurücksetzen nachprüfen (Ablauf, nur einmal gültig, begrenzte Versuche). Zwei-Faktor-Anmeldung nur als Vorschlag mit
  Aufwand unter „Offene Fragen“.
- [ ] **V7.4 Web-Version härten.** Content-Security-Policy als `<meta>` im Export, weil GitHub Pages keine eigenen Header
  erlaubt (Google-Anmeldung, Videos und Server-Adresse müssen weiter gehen; Schutz gegen Einbetten geht so nicht, das
  ehrlich dokumentieren). Importierte und geteilte Rezepte, Namen und Links dürfen kein Skript ausführen: nur `https:`-Links,
  Test mit bösartigen Eingaben. Das Sitzungstoken liegt im Browser in localStorage: Alternativen abwägen und begründen.
- [ ] **V7.5 App auf iPhone und Android härten.** Keine Geheimnisse im fertigen Bundle (Test), Token nur in
  `expo-secure-store`, im Store-Build nur https, nichts Persönliches in Protokollen, Links in die App und Benachrichtigungen
  (V5.7) lösen keine Aktion ohne Bestätigung aus. Nach „Abmelden“ und „Konto löschen“ bleiben keine fremden Daten sichtbar.
- [ ] **V7.6 Uploads, Link-Import und KI.** Dateityp am Inhalt statt am Namen prüfen, Standort und andere EXIF-Daten aus Fotos
  entfernen, feste Grenzen für Zeit und Speicher bei ffmpeg, Link-Import nur zu erlaubten Adressen (auch nach Umleitungen,
  nie ins interne Netz). Texte aus Reels und Fotos sind für die KI nur Daten, keine Anweisungen; ihre Antwort geht immer
  durch das Zod-Schema.
- [ ] **V7.7 Abhängigkeiten und GitHub.** Aufbauend auf Aufgabe 17: `npm audit` und CodeQL in GitHub Actions, Dependabot mit
  zwei Wochen Wartezeit (Ausnahme: kritische Lücken), fremde Actions auf feste Commit-Nummern statt Versionen, kleinste
  Rechte je Workflow, Basis-Image des Servers aktuell. Was nur Benjamin in den GitHub-Einstellungen einschalten kann
  (Secret Scanning, Push Protection, Branch-Schutz, Zwei-Faktor), als kurze Anleitung und Frage.
- [ ] **V7.8 Datenbank, Sicherung und Notfallplan.** Eigener Datenbank-Nutzer nur mit den nötigen Rechten, verschlüsselte
  Sicherung (Neon gratis reicht nur 6 Stunden zurück) und ein Test, der sie wirklich wiederherstellt. Auffälliges
  protokollieren, ohne persönliche Daten: viele Fehlversuche, Admin-Aktionen. In `docs/SICHERHEIT.md`: Schlüssel
  austauschen, alle Sitzungen beenden, Vorgehen bei einer Datenpanne samt Meldefrist (Art. 33 DSGVO, 72 Stunden), dazu eine
  `SECURITY.md`, wie man Lücken vertraulich meldet. Zugangsdaten bei Render, Neon und Brevo ändert nur Benjamin.
- [ ] **V7.9 Abschlussprüfung.** Automatischer Scan mit OWASP ZAP gegen den lokalen Server und die lokal gebaute Web-Version,
  die Tests aus V7.2 bis V7.6 noch einmal, V7.1 mit dem Ergebnis abgleichen, Datenschutzerklärung nachziehen. Für Benjamin
  eine Seite in einfacher Sprache: was geprüft ist, was besser wurde, was offen bleibt. Kein Versprechen, die App sei
  „sicher“, und kein Ersatz für eine Prüfung durch Fachleute.

## Ideen und Erkenntnisse

- **Haushalt: gespeicherte Community-Rezepte im gemeinsamen Plan:** Plant jemand ein favorisiertes Community-Rezept ein,
  sehen die anderen im Haushalt es nicht (es liegt nur in `savedRecipes` dieses Kontos); seit V5.8 Teil 4b fahren nur
  eigene und importierte Rezepte im Plan mit. Einfach mitschicken wie die eigenen – aber dann muss „Favorit entfernen“ eine
  Kopie bei den Rezepten des Plans lassen, solange der Plan das Rezept nutzt, sonst verschwände es beim Entfernen für alle.
  Gesehen bei V5.8 Teil 4b. (03.01.2027)
- **Haushalt: ältere Kopie eines eigenen Rezepts nach gleichzeitigem Ändern:** Ändert Anna ihr Rezept, während Bens Gerät
  den Plan mit der alten Kopie hochlädt, bleibt im Haushalt die alte Fassung, bis Anna das Rezept oder den Plan wieder
  ändert. Nachgereicht wird bewusst nur ein fehlendes Rezept (sonst lüden zwei Konten mit derselben Rezept-ID immer wieder
  hoch). Abhilfe: je Gerät merken, welche Fassung es schon einmal ersetzt hat, und jede nur einmal ersetzen. Selten,
  solange Benjamin allein testet. Gesehen beim Review von V5.8 Teil 4b. (03.01.2027)
- **Haushalt: Fotos eigener Rezepte im gemeinsamen Plan:** Die anderen sehen eigene Rezepte ohne Foto – den Pfad im
  Bildspeicher bekommt bisher nur das eigene Konto. Den Pfad mitzuschicken wäre wenig Arbeit, braucht aber einen Satz in B8
  und vielleicht eine Wahl „Foto mit dem Haushalt teilen“. Gesehen bei V5.8 Teil 4b. (03.01.2027)
- **Haushalt: Rezeptnamen in „Zusätzlich“ bei Rezepten anderer:** Ergänzt Ben über „Was kann ich kochen?“ Fehlendes für
  ein eigenes Rezept, das nicht im Plan steht, zeigt die Zeile bei Anna keinen Rezeptnamen (das Rezept kennt ihr Gerät
  nicht). Abhilfe: den Namen in der Zeile mitschicken oder solche Rezepte wie im Plan mitnehmen; passt zu V5.8 Teil 4c.
  Gesehen bei V5.8 Teil 4b. (03.01.2027)
- **`web:account` läuft gegen Ende in die Grenze für Anfragen des Test-Servers:** Der Test ist so lang geworden, dass er
  beim Schritt „Profil → Server“ (gegen Ende) die Grenze für alle Anfragen je Adresse aufbraucht (`requests` in
  `server/src/http/rateLimit.ts`: 600 auf einmal, danach 2 pro Sekunde; Browser und Test kommen alle von 127.0.0.1). Dann
  antwortet der Server mit `429 rate_limited`, und der Test meldet je nach Zeitpunkt „Tagebuch nicht beim
  Standard-Server“ oder „Beim bisherigen Server nicht abgemeldet (HTTP 429)“. Geprüft am 02.01.2027: genauso mit dem Stand
  b8f5406 (vor V5.8 Teil 4a); allein nachgespielt klappt der Schritt, mit protokollierten Antworten kamen vier 429. Alle
  Schritte davor sind grün – die App selbst ist nicht betroffen. Abhilfe: die Test-Server mit höherer Grenze starten (etwa
  eine Variable nur für Tests, die `defaultRequestLimits` übernimmt) oder im Test bei 429 nach `retryAfter` noch einmal
  fragen. Gesehen bei V5.8 Teil 4a. (02.01.2027)
- **Haushalt: „Gegessen“ im gemeinsamen Plan gilt für alle:** Das Häkchen „Gegessen“ gehört zum Plan und damit zum
  Haushalt (`e:…` in der Art `plan`). Hakt Anna das Abendessen ab, zählt es nur in Annas Tagebuch, bucht den Vorrat einmal
  ab – und Ben sieht es ebenfalls als gegessen und kann es nicht mehr für sein Tagebuch abhaken. Besser: „Gegessen“ je
  Person (das Tagebuch ist ohnehin persönlich) und den Vorrat nur beim ersten Häkchen abbuchen; passt zu V5.8 Teil 5.
  Frage an Benjamin unter „Offene Fragen“. Gesehen bei V5.8 Teil 4a. (02.01.2027)
- **Haushalt: ein neues Gerät eines Mitglieds bringt seine Daten mit:** Gleicht ein Gerät zum ersten Mal mit dem Konto ab
  (neues Handy, Browserdaten gelöscht, ein anderes Konto meldet sich auf dem Gerät an), schickt es wie bisher alles mit,
  ohne Besitzer – der Server legt es beim jetzigen Besitzer ab, bei Mitgliedern also im Haushalt: Vorratsposten nur
  dieses Geräts kommen dazu, beim Plan gilt der neuere. Beim Konto war das gewollt (wie „Mitnehmen“); im Haushalt sehen
  es nun alle. Abhilfe, falls es stört: bei Plan, Vorrat und „Zusätzlich“ erst den Besitzer erfragen (ohne Änderungen)
  und nur beim Konto selbst alles hochschicken, sonst fragen. Gesehen beim Review von V5.8 Teil 4a. (02.01.2027)
- **Link zum Beitreten aus der App: https statt `foodtracker://`:** Die App teilt `foodtracker://household?code=…` (in Expo
  Go `exp://…`). Viele Messenger machen daraus keinen antippbaren Link, und ohne installierte App führt er nirgends hin –
  dann hilft der Code in derselben Einladung. Besser für Store-Builds: Universal Links (iOS) bzw. App Links (Android) auf
  eine eigene https-Adresse, oder die Adresse der Web-Version, wenn App und Web-Version denselben Server nutzen (etwa über
  eine Variable `EXPO_PUBLIC_WEB_URL`). Gesehen beim Review von V5.8 Teil 3b. (02.01.2027)
- **Einladungscode bleibt nach dem Beitreten in der Adresse:** Nach dem Beitreten steht `?code=…` weiter in der Adresse und im
  Verlauf des Browsers. Der Code gilt nur einmal und höchstens 7 Tage und nützt nur mit Konto und Einwilligung in den
  Abgleich; trotzdem könnte die Seite ihn danach aus der Adresse nehmen (ohne die Karte neu aufzubauen), oder der Link
  trägt ihn als Fragment (`#code=…`), das der Browser nicht an den Anbieter der Web-Version schickt. Gesehen beim Review
  von V5.8 Teil 3b. (02.01.2027)
- **Haushalt zeigt den Namen des Kontos, nicht den Anzeigenamen:** Die Karte „🏠 Haushalt“ nennt die Mitglieder mit dem
  Namen des Kontos („Angemeldet als …“); der Anzeigename unter 👤 Profil → 🙋 Du gilt laut seinem Hinweis nur fürs Teilen
  und für öffentliche Fotos. Wer beide verschieden gesetzt hat, sieht im Haushalt einen anderen Namen als erwartet.
  Abhilfe: im Server den Anzeigenamen mitschicken, wenn es einen gibt, oder den Hinweis beim Anzeigenamen ergänzen.
  Gesehen bei V5.8 Teil 3a. (02.01.2027)
- **Haushalt: Italienisch „Famiglia“:** Die Übersetzung nennt den Haushalt „Famiglia“ (auch für WG-Mitbewohner:innen);
  „Casa“ wäre neutraler, klingt in „Entra nella mia casa“ aber seltsam. Beim ersten Feedback aus Italien prüfen.
  Entschieden bei V5.8 Teil 3a. (02.01.2027)

- **Haushalt: geänderte Kopie zählt beim erneuten Mitnehmen doppelt:** Wer geht, bekommt eine Kopie des Vorrats. Tritt
  er später mit „mitnehmen“ wieder bei, zählt ein seitdem geänderter Posten (gleiche Zutat, gleicher Tag) zu dem des
  Haushalts dazu – nur die unveränderte Kopie erkennt der Server. Abhilfe: Herkunft je Posten merken (z. B. die ID des
  Haushalts beim Kopieren) oder in Teil 3 beim Wiederbeitreten „ersetzen“ vorschlagen. Selten; gesehen beim Review von
  V5.8 Teil 2. (02.01.2027)
- **Rückfrage vor dem Verwerfen ungespeicherter Eingaben:** Rezept-Editor, Import und Fragebogen verlieren Eingaben ohne
  Rückfrage, wenn man sie wegwischt oder mit „Zurück“ schließt (nirgends `usePreventRemove`); beim Import bricht damit
  auch ein laufendes Hochladen ab. Ein Tipp auf eine Erinnerung lässt diese Bildschirme deshalb offen (`keepOpenOnTap`).
  Besser: bei ungespeicherten Änderungen `usePreventRemove` mit „Verwerfen?“ – dann dürfte auch der Tipp sie schließen.
  Gesehen beim Review von V5.7 Teil 3. (02.01.2027)
- **Erinnerungen: schon gezeigte nach dem Ausschalten wegräumen:** Schaltet man alle Erinnerungen aus, sagt die App die
  geplanten ab; schon gezeigte bleiben in der Mitteilungszentrale, und ein Tipp darauf öffnet nur die App. Beim Ausschalten
  könnte die App auch die gezeigten ihrer Kennungen entfernen (`getPresentedNotificationsAsync`,
  `dismissNotificationAsync`) – vorher in der Doku zu SDK 58 prüfen, ob das in Expo Go geht. Gesehen bei V5.7 Teil 3.
  (02.01.2027)
- **Ansage neuer Werte für VoiceOver auch bei den anderen Schrittknöpfen:** Das iPhone liest `aria-live` nicht vor. Die
  Uhrzeiten der Erinnerungen sagt die App seit V5.7 Teil 2 deshalb selbst an (`AccessibilityInfo.announceForAccessibility`);
  beim Tagesziel fürs Wasser, bei Personen und Gästen, beim Gewicht und bei den Portionen hört man nach „－“/„＋“ den neuen
  Wert noch nicht. Gesehen beim Review von V5.7 Teil 2. (01.01.2027)
- **Erinnerungen in Expo Go auf Android: Warnung in der Konsole:** Beim ersten Einschalten einer Erinnerung meldet
  expo-notifications in Expo Go, dass Push dort nicht geht (lokale Benachrichtigungen gehen). Harmlos; die App lädt das
  Modul deshalb erst beim ersten Einschalten. Falls Benjamin auf Android trotzdem einen roten Fehler sieht: genaue
  Meldung in den PR. Gesehen bei V5.7 Teil 2. (01.01.2027)
- **Vorrat: „noch ca. 1 Tage“:** Hält eine Zutat nur noch einen Tag, zeigt der Vorrat „noch ca. 1 Tage“ (ebenso „about 1
  days left“, „encore env. 1 jours“ …): `pantry.daysLeft` hat keine Einzahl. Ein eigener Text für einen Tag in fünf
  Sprachen wie bei `leftovers.soonDay`. Gesehen bei V5.7 Teil 1. (01.01.2027)
- **Erinnerungen: „＋ 1 Glas“ direkt in der Benachrichtigung:** Die Erinnerung ans Wasser könnte einen Knopf haben, der ein
  Glas einträgt, ohne die App zu öffnen (`setNotificationCategoryAsync`). Ob das in Expo Go ohne geöffnete App einträgt
  (Hintergrund-Aufgabe), vorher in der Doku prüfen; sonst öffnet der Knopf die App und trägt dort ein. Gesehen bei V5.7
  Teil 1. (01.01.2027)
- **Sicherung ohne Gewicht:** Seit V5.6 Teil 3a gibt es eine Einwilligung für das ganze Tagebuch (Fassung 2 mit Wasser
  und Gewicht). Wer das Gewicht nicht auf dem Server haben will, kann nur „Nein“ sagen – dann ist die ganze Sicherung aus.
  Falls Tester:innen das wollen: ein Schalter „Gewicht mitsichern“ (eigene Art oder Fassung der Einwilligung), an den sich
  auch der Server hält (`diarySourcesFor`). (01.01.2027)
- **Promo-Clips auf den neuen Stand:** Die Clips sind vom 19.12.2026; seitdem kamen Kochmodus mit Timern (V5.1),
  „Was kann ich damit kochen?“ (V5.2), Reste (V5.3), Läden (V5.4), Wasser (V5.5) und Gewicht samt Vorschlag fürs
  Kalorienziel (V5.6) dazu. Vorschlag: Clip 3 mit dem Kochmodus neu schneiden und ein vierter Clip zu „Heute“ mit Wasser
  und der Karte „⚖️ Gewicht“ (unter 30 s, unter 5 MB wie die übrigen). (01.01.2027)
- **Gewicht im Fragebogen ohne Datum:** Der Vorschlag fürs Kalorienziel (V5.6 Teil 3b) weiß nicht, wann das Gewicht im
  Fragebogen eingetragen wurde. Wer den Fragebogen nach dem letzten Wiegen mit einem neueren Gewicht ausfüllt, kann bis zu
  zwei Wochen lang einen Vorschlag aus dem älteren Wiegen sehen (mit „Nein, danke“ weg). Abhilfe: beim Speichern des
  Fragebogens den Tag zum Gewicht merken (etwa `body.weighedOn`) und nur Wiegen ab dann zählen. (01.01.2027)
- **Gewicht im Fragebogen in lb:** Seit V5.6 Teil 1 gibt es die Einheit `weightUnit` (kg oder lb), der Fragebogen
  fragt das Körpergewicht (`settings.body.weightKg`) aber weiter nur in kg ab und das Profil zeigt es in kg. Mit lb sollte
  beides in lb erscheinen (gespeichert bleibt kg) – am besten zusammen mit V5.6 Teil 2, wo die Einheit wählbar wird.
  (01.01.2027) Nicht in Teil 2 gemacht (dort ist die Einheit in der Karte „Gewicht“ wählbar, Fragebogen und „Über dich“
  zeigen weiter kg); passt zu Teil 3, dessen Vorschlag mit diesem Gewicht vergleicht. (01.01.2027) Auch in Teil 3b nicht
  gemacht: Der Vorschlag nennt die Gewichte in kg oder lb wie die Karte, Fragebogen und „Über dich“ zeigen weiter kg.
- **„1 Einträge“ in der Ernährungshistorie:** Die Liste der Tage zeigt „700 kcal · 1 Einträge“ – `profile.entries` hat
  in allen fünf Sprachen keine Einzahl. Besser „1 Eintrag“, etwa mit `Intl.PluralRules` oder zwei Schlüsseln. Gesehen auf
  dem Screenshot der Historie mit Gewicht. (01.01.2027)
- **Live-Bereiche an Text wirken auf Android nicht:** `aria-live` an einem `Text` setzt React Native nur im Browser um;
  auf Android übersetzt nur `View` es in `accessibilityLiveRegion` (`View.js`, nicht `Text.js`). Die Karte „Gewicht“ nutzt
  deshalb Views; die Karte „Wasser“ (Menge auf „Heute“, Tagesziel im Profil) noch `Text` – TalkBack sagt dort die neue
  Menge nicht an. (01.01.2027)
- **Gewicht in älteren App-Fassungen:** Wie beim Wasser (Idee „Wasser in älteren App-Fassungen“) zeigt eine ältere
  Fassung der App auf einem zweiten, noch nicht aktualisierten Gerät ein Wiegen aus dem Konto als Mahlzeit „⚖️ 72.5 kg“
  mit 0 kcal; löscht man es dort, ist auch das Gewicht weg. Erst wichtig, wenn Tester:innen mehrere Geräte nutzen – dann
  in `docs/TESTER.md` „alle Geräte aktualisieren“ ergänzen. (01.01.2027)
- **Rauchtest für `dist-pages` mit Server-Adresse:** Seit 18.12.2026 baut `npm run web:pages` nur mit Server-Adresse
  (Kontaktformular im Impressum). `npm run web:smoke -- dist-pages` rechnet aber fest ohne Server und scheitert dann an
  fünf Prüfungen (Impressum ohne „Entwurf“, „Bald verfügbar“, Profil → Server, Kontaktformular, Community unter
  „Entdecken“); den Render-Server erreicht die Cloud ohnehin nicht. Kopf von `scripts/web-pages.cjs` und README nennen
  den Befehl trotzdem als „Rauchtest wie auf GitHub Pages“. Besser: Der Rauchtest erkennt die Adresse im Build und
  beantwortet Anfragen dorthin mit einem Nachbau (wie `web:account` beim älteren Server), sonst die fünf Prüfungen mit
  Hinweis überspringen. Bis dahin prüft die Nachtschicht `npm run web:pages -- --entwurf` ohne Adresse samt Rauchtest
  (so am 31.12.2026 bei Aufgabe 22). (31.12.2026)
- **Diagramme der Historie für Screenreader:** Die Balken für Kalorien und Wasser (`GoalBars` im Profil) sind für
  Screenreader leer; die Werte stehen nur in den Zeilen darüber und in der Liste der Tage. Ein Label mit einer kurzen
  Zusammenfassung (z. B. höchster Balken und wie viele über dem Ziel liegen) wäre besser, als die Legende zu wiederholen.
  Gefunden beim Review von V5.5 Teil 3. (27.12.2026)
- **B6 nennt nicht alle Einstellungen:** Teil B6 der Datenschutzerklärung nennt Sprache, Region und Anzeigename, aber
  nicht Darstellung, Läden der Einkaufsliste sowie Glasgröße und Tagesziel fürs Wasser, die sich mit den Einstellungen
  abgleichen. Nichts Sensibles, aber vollständig wäre besser – beim nächsten Durchgang durch B6 ergänzen. Gesehen bei
  V5.5 Teil 3. (27.12.2026)
- **Eigene Glasgröße:** Die Karte „💧 Wasser“ bietet sieben feste Größen von 200 ml bis 1 l (`GLASS_CHOICES`); wer eine
  Flasche mit 400 ml oder 1,5 l hat, braucht zwei Tipps. Ein Feld „Eigene Größe“ (50 bis 2000 ml, `readWaterAmount` prüft
  das schon) beim Aufklappen der Glasgröße wäre klein. Gesehen bei V5.5 Teil 2. (27.12.2026)
- **Wasser-Karte ausblenden:** Wer nicht mitzählen will, sieht die Karte trotzdem jeden Tag auf „Heute“. Ein Schalter in
  der Karte „💧 Wasser“ im Profil („Auf „Heute“ zeigen“, Standard an, mit den Einstellungen abgeglichen) hielte „Heute“
  kurz; Gläser im Tagebuch blieben. Gesehen bei V5.5 Teil 2. (27.12.2026)
- **„Heute“ über Mitternacht:** Bleibt „Heute“ offen, zeigen Kalorien, Mahlzeiten und die Karte „💧 Wasser“ den alten Tag,
  bis sich etwas ändert; „↩️ Rückgängig“ sucht dann schon im neuen Tag und tut nichts, „＋“ bucht richtig auf den neuen
  Tag. Abhilfe: das Datum beim Zurückkehren in die App (AppState „active“) und um Mitternacht neu lesen, etwa mit einem
  kleinen Hook für alle Bildschirme mit „heute“. Gefunden beim Review von V5.5 Teil 2. (27.12.2026)
- **Fokus nach der Wahl der Glasgröße im Browser:** Nach dem Tipp auf eine Größe klappt die Auswahl zu; der Chip mit dem
  Fokus verschwindet, und Tastatur bzw. Screenreader landen am Seitenanfang statt wieder auf „🥛 Glasgröße“. Abhilfe: den
  Fokus auf den Chip zurücklegen (Ref durch `Chip` reichen). Gefunden beim Review von V5.5 Teil 2. (27.12.2026)
- **Wasser in älteren App-Fassungen:** Eine App von vor V5.5 liest ein Glas als Mahlzeit „💧 250 ml“ mit 0 kcal (unbekannte
  Quelle gilt dort als „von Hand“) und speichert es beim nächsten Mal so; zurück in der neuen Fassung bleibt es eine
  Mahlzeit, weil sich sein Zeitpunkt nicht ändert. Das betrifft nur, wer auf demselben Gerät bzw. im selben Browser zu
  einem älteren Stand zurückwechselt; ein zweites Gerät mit älterer App zeigt die Gläser eines neuen Servers nur als
  Mahlzeiten. Abhilfe, falls es vorkommt: beim Laden Einträge „von Hand“ mit genau diesem Titel und 0 kcal wieder als Glas
  lesen. Gesehen bei V5.5 Teil 1. (27.12.2026)
- **Neuer Laden mit der Reihenfolge eines anderen:** „＋ Laden“ beginnt mit der Standardreihenfolge (V5.4 Teil 2,
  vorläufige Entscheidung 1). Sind sich zwei Läden ähnlich (etwa zwei Filialen derselben Kette), ginge „Reihenfolge von
  … übernehmen“ beim Anlegen schneller. Erst, wenn es Benjamin beim Testen fehlt. Gesehen bei V5.4 Teil 2. (26.12.2026)
- **Laden wechseln und andere Einstellungen gleichzeitig auf zwei Geräten:** Die Einstellungen gleichen sich als ein
  Eintrag ab, die neuere Fassung gewinnt (seit 9.2). Den Laden wechselt man öfter als andere Einstellungen: Wählt man
  ihn im Laden am Handy ohne Verbindung, während am Laptop etwa die Darstellung geändert wird, gilt danach nur eine der
  beiden Änderungen. Vorschlag, falls es auffällt: Läden und Wahl als eigene Art im Abgleich oder die Einstellungen Feld
  für Feld zusammenführen. Gesehen bei V5.4 Teil 2. (26.12.2026)
- **Reihenfolge im Laden per Ziehen:** Die Bereiche lassen sich bisher nur mit Pfeilen verschieben (V5.4 Teil 1,
  vorläufige Entscheidung 1) – für den Vorratsschrank ganz nach oben sind das neun Tipps. Ziehen ginge mit
  `react-native-gesture-handler` und `react-native-reanimated` (beide in Expo Go; vorher die Expo-Doku zu SDK 58 und
  die Web-Version prüfen); die Pfeile blieben für Screenreader. Erst, wenn es Benjamin beim Testen stört. Gesehen bei
  V5.4 Teil 1. (26.12.2026)
- **Abgehakte Zeilen springen sofort:** Hakt man ab, rutscht die Zeile ohne Übergang nach unten (V5.4 Teil 1) – wer
  schnell zweimal tippt, trifft beim zweiten Mal die Zeile, die nachgerückt ist. Vorschlag, falls es beim Einkaufen
  stört: eine kurze Animation (`LayoutAnimation`, auf dem Handy prüfen) oder die Zeile erst nach einer Sekunde
  verschieben. Gesehen bei V5.4 Teil 1. (26.12.2026)
- **Einzelne Zutaten in einem anderen Bereich des Ladens:** Die Reihenfolge gilt je Bereich (Kategorie der Zutat); in
  manchen Läden steht etwa Tofu bei den Milchprodukten oder Brot an der Kasse. Vorschlag: je Laden einzelne Zutaten
  einem anderen Bereich zuordnen (lange tippen → „Steht in diesem Laden bei …“). Gesehen bei V5.4 Teil 1. (26.12.2026)
- ✅ **Web-Rauchtest: „Doppelt kochen“ im Kochmodus hing vom Tempo ab:** Der Teil aus V5.3 Teil 3a suchte nach „👩‍🍳 Kochen“
  den Hinweis „🍳 Doppelt gekocht: davon …“ ohne auf den Kochmodus zu warten. Das Rezept bleibt darunter geladen
  (unsichtbar): Je nach Tempo fand der Test nur das Rezept – und prüfte den Kochmodus gar nicht – oder beide („strict mode
  violation“, beim zweiten Lauf am 26.12.2026). erledigt 26.12.2026: Der Test wartet jetzt auf `/recipe/cook` und zählt nur
  Sichtbares, wie der Test des Kochmodus aus V5.1; danach bestanden.
- **Doppelt kochen: Vorrat des Gerichts, das für die Reste wegfällt:** Kochen die Reste an einem Platz, an dem ein
  Gericht mit Zutaten aus dem Vorrat stand, rechnet „🍳 Doppelt kochen“ den freien Vorrat noch mit dem Plan davor
  (`cookDoubleEdit` → `unknownStock`): Was das wegfallende Gericht verplant hatte, zählt nicht als frei, und die Liste
  kauft dafür im Zweifel einmal zu viel. Vorschlag: den Vorrat mit dem Plan ohne das Gericht am Platz der Reste rechnen.
  Gesehen bei V5.3 Teil 3b. (26.12.2026)
- **Einplanen und gleich doppelt kochen in einem Schritt:** Wer ein Rezept zum Resteverwerten einplant, will es oft gleich
  für zwei Mahlzeiten. Bisher geht das in zwei Tipps (erst die Mahlzeit, dann in der Bestätigung „🍳 Doppelt kochen“).
  Vorschlag, falls es Benjamin beim Testen stört: in der Auswahl „📅 Einplanen“ ein Schalter „🍳 Doppelt kochen“, der die
  Reste gleich mitplant (vorgewählt das Mittagessen am nächsten Tag). Gesehen bei V5.3 Teil 3b. (26.12.2026)
- **„Doppelt kochen“ zurücknehmen:** Ein doppelt gekochtes Gericht kocht bisher nur dann wieder für eine Mahlzeit, wenn man
  im Tagesdialog der Reste „Entfernen“ bzw. „Ersetzen“ tippt – nach „Entfernen“ „entfällt“ ihr Platz. Vorschlag: in der
  Auswahl „🍳 Doppelt kochen“ eines doppelt gekochten Gerichts „Nicht mehr doppelt kochen“, das die Reste entfernt und für
  ihren Platz gleich „＋ Hinzufügen“ anbietet. Gesehen bei V5.3 Teil 3a. (26.12.2026)
- **Hinweis im Plan, wenn sich die Essgewohnheiten geändert haben:** Ändert man im Fragebogen etwas, bleibt der Plan, bis
  man „Neu planen“ tippt. Nur bei „🥡 Reste einplanen“ sagt der Fragebogen das (V5.3 Teil 4b, vorläufige Entscheidung 3),
  im Tagesdialog steht es für die Personenzahl („Neu planen“ übernimmt die neue Zahl). Wer etwa „Vegetarisch“ wählt und
  speichert, sieht im Plan weiter Fleisch, ohne Hinweis. Vorschlag: Der Plan merkt sich die Essgewohnheiten, mit denen er
  geplant ist (wie schon `mealTypes` und die Personen je Woche), und der Plan-Tab zeigt nach einer Änderung „Deine
  Essgewohnheiten haben sich geändert – „Neu planen“ übernimmt sie.“ Gesehen bei V5.3 Teil 4b. (26.12.2026)
- **Reste einplanen über die Wochengrenze:** Mit „Reste einplanen“ kocht das letzte Abendessen jeder Woche nur für sich
  (V5.3 Teil 4a, vorläufige Entscheidung 1): Der Planer plant Woche für Woche, und die nächste Woche hat ihren eigenen
  Einkauf. Fixierte Paare über die Wochengrenze kann er schon (V5.3 Teil 2). Vorschlag: Beim Planen einer Woche darf das
  letzte Abendessen für das Mittagessen am ersten Tag der nächsten mitkochen, wenn dieser Platz frei ist; `planMonth`
  gibt die Reste der nächsten Woche dann wie bei fixierten Paaren mit (`leftoverPortions`), auch beim schrittweisen
  Planen und beim Neuplanen ab einer späteren Woche. Gesehen bei V5.3 Teil 4a. (26.12.2026)
- **Reste einplanen: fixierte und getauschte Abendessen:** Der Planer kocht nur freie Abendessen von selbst doppelt (V5.3
  Teil 4a, vorläufige Entscheidung 2) – ein getauschtes oder mit 🔒 fixiertes Abendessen kocht nur für sich, und am Mittag
  danach plant er ein eigenes Gericht. Der Planer weiß nicht, welche fixierten Gerichte schon vorbei oder gegessen sind
  (die App gibt sie fixiert mit); die doppelt zu kochen, wäre falsch. Vorschlag: `prepareReplan` gibt vorbei bzw. gegessen
  mit (z. B. `PlanRequest.done` mit den Plätzen „Tag:Mahlzeit“ wie `skipped`, damit die übrigen Angaben gleich bleiben),
  und der Planer kocht fixierte Abendessen außerhalb davon ebenfalls doppelt. Gesehen bei V5.3 Teil 4a. (26.12.2026)
- **„🔒 Lösen“ bei Gericht und Resten:** Löst man im Plan das 🔒 eines doppelt gekochten Gerichts oder seiner Reste, gehen
  beide beim nächsten „Neu planen“ nicht mehr als Paar an den Planer (`prepareReplan` nimmt nur Fixiertes, Vergangenes und
  Gegessenes mit): Beim gelösten Gericht entfallen beide, bei gelösten Resten kocht das Gericht nur noch für sich – ohne
  Hinweis. Vorschlag: „Lösen“ bei einem Paar löst beide und sagt es, oder der Plan nennt es beim Lösen. Gesehen bei V5.3
  Teil 3a. (26.12.2026) Nachtrag 26.12.2026 (V5.3 Teil 4a): Ein Paar bleibt jetzt, solange eines von beiden fixiert,
  vorbei oder gegessen ist – löst man eines, bleibt das Paar; erst wenn beide gelöst sind und noch kommen, plant „Neu
  planen“ beide neu (mit „Reste einplanen“ oft wieder als Paar). Der Hinweis beim Lösen fehlt weiter.
- **Reste nach „Neu planen“: „Nicht gekocht“ mit einem Tipp:** Seit V5.3 Teil 5 bleiben Reste nach „Neu planen“ stehen,
  wenn ihr Gericht vor dem Plan liegt – auch ohne Haken „Gegessen“ (vorläufige Entscheidung 1). Wer gestern doch nicht
  gekocht hat, ersetzt sie heute im Tagesdialog. Vorschlag, falls es beim Testen stört: Bei solchen Resten, deren Gericht
  nicht abgehakt war, ein Chip „Nicht gekocht“, der den Platz wie „Entfernen“ freigibt und gleich „＋ Hinzufügen“ bzw. ein
  passendes Rezept anbietet. Gesehen bei V5.3 Teil 5. (26.12.2026)
- **Reste eines vergangenen Gerichts im Plan:** Liegt das Gericht vor heute, aber noch im Plan (der Plan begann früher),
  sagen Entfernen und Ersetzen der Reste weiter „… dort kochst du dann nur für eine Mahlzeit“, und die Einkaufsliste
  seiner Woche rechnet nach, obwohl schon gekocht ist (V5.3 Teil 1, vorläufige Entscheidung 5). Nach „Neu planen“ heißt
  es dort seit V5.3 Teil 5 „… ist schon gekocht“, und die Liste bleibt. Vorschlag: Reste eines vergangenen Gerichts im
  Plan genauso behandeln – Text „schon gekocht“, die Liste der vergangenen Woche bleibt, Gäste teilen sich die Reste.
  Gesehen bei V5.3 Teil 5. (26.12.2026)
- ✅ **Reste nach „Neu planen“:** Wurde gestern doppelt gekocht und stehen die Reste heute, beginnt „Neu planen“ heute – das
  Gericht liegt dann vor dem Plan, und der Platz der Reste ist frei (V5.3 Teil 2, vorläufige Entscheidung 1): Der Planer
  setzt dort ein neues Gericht und kauft dafür ein, obwohl die Reste im Kühlschrank stehen. Vorschlag: Ist das Gericht als
  gegessen abgehakt (also gekocht), bleiben die Reste als „Reste von …“ ohne Einkauf – mit `leftoverOf` auf einen Tag vor
  dem Plan und der Portion, die das Gericht für sie gekocht hat; nicht abgehakt bleibt es wie jetzt. Selten (nur „Neu
  planen“ zwischen Gericht und Resten), deshalb nach V5.3 Teil 3. Gesehen bei V5.3 Teil 2. (26.12.2026) Nachtrag
  26.12.2026 (V5.3 Teil 4a): Mit „Reste einplanen“ ist das nicht mehr selten – fast jeden Tag stehen mittags die Reste vom
  Vorabend. Tauschen und „Rest der Woche neu berechnen“ behalten sie jetzt (das Startdatum bleibt), nur „Neu planen“ ab
  heute nicht; deshalb als V5.3 Teil 5 gleich nach Teil 4b eingeplant. erledigt 26.12.2026 als V5.3 Teil 5: Die Reste
  bleiben, sobald ihr Gericht vor dem neuen Plan liegt – auch ohne Haken (Begründung dort).
- **Reste einfrieren:** Doppelt gekochte Gerichte lassen sich höchstens drei Tage später einplanen (V5.3 Teil 1, im
  Kühlschrank allgemein 2–3 Tage). Viele Gerichte (Suppen, Eintöpfe, Soßen) lassen sich einfrieren und halten dann
  Wochen. Vorschlag nach V5.3: beim „Doppelt kochen“ zusätzlich „❄️ Einfrieren“ – die Reste kommen in eine Liste
  „Im Tiefkühler“ statt an einen Platz im Plan und lassen sich später an einem beliebigen Tag einplanen, ohne
  einzukaufen; welche Rezepte sich eignen, bräuchte ein Merkmal im Katalog (z. B. Schlagwort „einfrierbar“). Gesehen bei
  V5.3 Teil 1. (26.12.2026)
- **„Zusätzlich“: auf zwei Geräten gleichzeitig ergänzt:** Je Zeile gewinnt im Abgleich die neuere Fassung (V5.2 Teil
  4b). Setzt das Handy ohne Verbindung Spinat für ein Rezept auf die Liste und der Laptop später Spinat für ein anderes,
  bleibt nach dem Abgleich nur der Spinat des Laptops; ebenso, wenn beide schon vor dem ersten Abgleich dieselbe Zutat
  auf der Liste hatten (dann die des ersten Geräts). Vorschlag: Kommt eine neuere Fassung, während die eigene noch
  wartet, je Rezept die größere Menge beider nehmen und die Zeile zusammen wieder hochschicken – wie beim Verlauf; eine
  Löschmarke (gebucht, „✕“) gewinnt weiter. Selten, solange Benjamin allein testet; vor V5.8 (Haushalt teilen) wichtig.
  Gesehen bei V5.2 Teil 4b. (26.12.2026)
- **Einplanen nach „🛒 Fehlendes auf die Liste“: Fehlendes zweimal auf der Liste:** Setzt man einem Vorschlag erst das
  Fehlende auf die Liste und plant ihn danach mit „📅 Einplanen“ ein, steht es zweimal da – im Wocheneinkauf (der Plan
  kauft für das Gericht ein) und unter „Zusätzlich“. Vorschlag: Der Einplan-Dialog nennt die Zeilen „Zusätzlich“ dieses
  Rezepts und nimmt die nicht abgehakten beim Einplanen von der Liste („🛒 Nicht mehr unter „Zusätzlich“: Feta“). Im
  Tagesdialog nicht von selbst – dort plant man dasselbe Rezept oft ein zweites Mal. Gesehen bei V5.2 Teil 4a. (26.12.2026)
- **„Zusätzlich“: zwei Vorschläge aus demselben Vorrat:** Fehlt zwei Vorschlägen dieselbe Zutat, von der etwas im Vorrat
  liegt (z. B. 50 g Feta), rechnet jeder mit dem ganzen Vorrat; zusammen steht dann etwas zu wenig auf der Liste (meist
  gleicht die ganze Packung das aus). Genauer wäre, je Zeile den Bedarf aller Rezepte gegen den freien Vorrat zu rechnen.
  Gesehen bei V5.2 Teil 4a. (26.12.2026)
- **„Liefern lassen“ mit „Zusätzlich“:** Die Bestellung nimmt nur den Wocheneinkauf des Plans. Mit einem echten
  Lieferdienst sollten die Zeilen „Zusätzlich“ mit hinein – und bei der Lieferung nicht doppelt in den Vorrat
  (`deliveryToBook`). Gesehen bei V5.2 Teil 4a. (26.12.2026)
- ✅ **`web:account` scheitert bei „Konto löschen“ (wackelig, schon vor V5.2 Teil 3b):** Nach dem Schritt „Platz für Fotos“
  (Foto im Rezept speichern, „Zurück“ in den Plan, Tipp auf „Heute“, dann `goto /profile`) landet die Seite auf „/“
  statt im Profil, und der Knopf „🗑️ Konto löschen“ fehlt (30 s). Mit Messpunkten nachgeprüft: Nach „Zurück“ steht `/plan`
  in der Adresse, der Tipp auf den Tab „Heute“ ändert sie nicht, und 15 ms nach dem Laden von `/profile` steht „/“ da –
  auf a9bb434 (vor Teil 3b) genauso: einmal bestanden, einmal derselbe Fehler; mit Teil 3b dreimal. Alle Schritte davor
  (auch Plan, Gäste und „Rest der Woche“ im frischen Browser) bestehen. Klären, ob die App nach „Zurück“ aus dem Rezept
  Adresse und Bildschirm verwechselt oder ob nur der Test zu schnell weiterklickt – vor V5.2 Teil 4 (neue Art im Abgleich,
  die `web:account` Ende zu Ende prüfen soll). Gesehen bei V5.2 Teil 3b. (25.12.2026)
  Erledigt 26.12.2026: Der Test war zu schnell, die App verwechselt nichts. Im Schritt kam der Plan per Tab dazu (eigener
  Eintrag im Browser-Verlauf); für „Heute“ geht Expo Router 58 deshalb im Verlauf zurück (`history.go(-1)`, in
  `expo-router/build/global-state/browserHistory.js`), und die Adresse wechselt erst gut 30 ms nach dem Tipp. Der Test
  rief `page.goto` vorher auf, und das Zurückgehen überholte die neue Seite: Entweder bricht `goto` ab (`ERR_ABORTED`),
  oder nach `/profile` lädt der Browser wieder „/“. Nachgewiesen mit Messpunkten an `pushState`, `replaceState` und
  `popstate` in der App und mit einer kleinen Seite ohne App, auf der Chromium beides zeigt. Der Test wartet nach dem
  Tipp jetzt, bis „/“ in der Adresse steht: dreimal hintereinander bestanden, vorher in diesem Lauf 2 von 3 gescheitert.
  Wer die App bedient, merkt davon nichts: Niemand tippt in 30 ms eine Adresse ein, und Wege innerhalb der App reiht der
  Router hinter das Zurückgehen ein. In `web-smoke.cjs` und `web-e2e.cjs` warten die Hilfen `tap` bzw. `tab` nach jedem
  Tipp 300 ms; dort ist der Fehler bisher nicht aufgefallen.
- **Tauschen: Vorrat, den der Plan nicht kennt, auch für das neue Rezept:** Einplanen und Tagesdialog nehmen Vorrat, der
  erst nach dem Planen dazukam (V5.2 Teil 3b); Tauschen im Plan geht über den Planer und kauft für das neue Rezept ab der
  zweiten Woche alles ein (in Woche 1 rechnet der Planer mit dem Vorrat von heute und kennt ihn). Das getauschte
  Gericht könnte `unknownStock` wie beim Einplanen mitbringen (`LockedMeal.fromStock`). Gesehen bei V5.2 Teil 3b.
  (25.12.2026)
- **Einplanen auch aus dem Rezept:** „📅 Einplanen“ gibt es bisher nur unter den Vorschlägen von „Was kann ich damit
  kochen?“. Derselbe Dialog könnte oben in jedem Rezept stehen (z. B. für einen Favoriten aus „Entdecken“) – dort ohne
  Warnung zu bald Ablaufendem. Gesehen bei V5.2 Teil 3a. (25.12.2026)
- **Vorrat: „noch ca. 1 Tage“:** Hält etwas noch einen Tag, steht im Vorrat „noch ca. 1 Tage“ (auch in den anderen
  Sprachen die Mehrzahl, z. B. „about 1 days left“) – `pantry.daysLeft` kennt keine Einzahl. „Was kann ich damit
  kochen?“ hat dafür eigene Texte („hält noch 1 Tag“). Gesehen bei V5.2 Teil 2. (25.12.2026)
- **„Verbraucht, was bald abläuft“ wird lang:** Mit drei bald ablaufenden Zutaten (Babyspinat, Feta, Paradeiser) stehen
  dort 50 Rezepte, die hinteren mit 2 von 8 Zutaten. Die Reihenfolge nach Anteil bringt das Kochbare nach oben, und
  „Mehr anzeigen“ hält die Seite kurz; trotzdem könnten ein Mindestanteil (z. B. ein Drittel) oder Chips „nur mit
  Babyspinat“ helfen. Erst beim Testen beobachten, ob es stört. Gesehen bei V5.2 Teil 2. (25.12.2026)
- **Vorrat: angebrochene Packungen halten kürzer:** Der Vorrat rechnet „hält noch ca. X Tage“ ab dem Einkauf mit der
  Haltbarkeit der geschlossenen Packung. Eine angebrochene Dose Tomaten oder Kokosmilch (`openedShelfLifeDays`: 3 Tage)
  steht deshalb mit „noch ca. 360 Tage“ im Vorrat und gilt für „Was kann ich damit kochen?“ nicht als bald ablaufend –
  dabei sind gerade das die typischen Reste. Idee: Bucht „Gegessen“ nur einen Teil einer solchen Packung ab, merkt sich
  der Posten den Tag des Öffnens, und `daysLeft` nimmt ab dann die kürzere Haltbarkeit. Gesehen bei V5.2 Teil 1.
  (25.12.2026)
- **Reste verwerten: Grundvorrat:** Öl, Brühe, Zucker oder Mehl stehen als Zutaten in vielen Rezepten; wer sie nicht in
  den Vorrat einträgt, sieht sie bei jedem Vorschlag unter „fehlt“, und der Anteil sinkt. Idee: im Vorrat „hab ich
  immer da“ für solche Zutaten (ohne Menge), die dann als da zählen und nicht auf die Einkaufsliste kommen. Gesehen bei
  V5.2 Teil 1. (25.12.2026)
- **Kopfzeile: lange Titel laufen in „Impressum“:** Ein langer Titel läuft bei 390 px unter den Link „Impressum“, z. B.
  „Lachs-Kartoffel-Gratin mit Spinat“ im Kochmodus (direkt geöffnet, ohne „←“ links). Der Titel sollte vor dem Link
  enden und mit „…“ gekürzt werden. Gesehen im Screenshot zu V5.1 Teil 4. (25.12.2026)
- **Kochmodus: Portionen beim Abhaken wählen:** Ohne Plan trägt „✓ Als gegessen abhaken“ genau eine Portion ein. Wer
  eine halbe oder zwei gegessen hat, kann den Eintrag unter „Heute“ bisher nur löschen, nicht ändern. Idee: eine kleine
  Auswahl „½ · 1 · 1½ · 2“ neben dem Knopf (Nährwerte × Portionen). Gesehen bei V5.1 Teil 4. (25.12.2026)
- **Tagebuch: eigene Quelle „Kochmodus“:** Einträge aus dem Kochmodus ohne Plan heißen auf „Heute“ „✍️ Manuell“, weil der
  Server beim Sichern nur „foto“, „plan“ und „manuell“ annimmt (`DiaryEntryBody` in `server/src/app.ts`). Eine eigene
  Quelle („👩‍🍳 Gekocht“) bräuchte zuerst einen Server, der sie kennt, und eine App, die sie älteren Servern als
  „manuell“ schickt. Gesehen bei V5.1 Teil 4. (25.12.2026)
- **Kochmodus: Timer auch außerhalb sehen:** Seit V5.1 Teil 3 klingeln Timer auch im Rezept oder Plan, zu sehen sind sie
  aber nur im Kochmodus. Wer das Klingeln dort hört, muss das Rezept suchen und „👩‍🍳 Kochen“ tippen, um ihn zu beenden
  (nach einer Minute hört es von selbst auf). Idee: eine kleine Zeile „⏱ 2 Timer · 4:12“ über den Tabs, ein Tipp öffnet
  den Kochmodus des Rezepts. Gesehen bei V5.1 Teil 3. (25.12.2026)
- **Kochmodus: Schritt merken:** Lädt man die Web-Version neu oder beendet das Handy die App im Hintergrund, beginnt der
  Kochmodus wieder bei der Übersicht. Er könnte sich je Rezept (und Platz) den Schritt für ein paar Stunden merken und
  dort weitermachen – in Teil 3 auch die laufenden Timer, die ohnehin über ihre Endzeit laufen. Gesehen bei V5.1 Teil 2.
  Seit Teil 3 bleiben die Timer, solange die App läuft, auch wenn man den Kochmodus verlässt; nach dem Neuladen bzw.
  Beenden der App sind sie weg.
  (25.12.2026)
- **Kochmodus: Timer bei gesperrtem Handy:** In Expo Go und im Browser klingelt ein Timer nur, solange die App offen
  ist; die Restzeit stimmt zwar nach dem Entsperren (die Timer laufen über ihre Endzeit), aber der Ton kommt dann zu
  spät. Mit V5.7 (lokale Benachrichtigungen über `expo-notifications`) könnte der Kochmodus zum Timer-Ende eine
  Benachrichtigung planen und sie beim Beenden des Timers wieder löschen. Geprüft bei V5.7 Teil 3 (02.01.2027, Expo-Doku zu
  SDK 58): Es geht, auch in Expo Go – je laufendem Timer eine Benachrichtigung mit dem Auslöser `DATE` zur Endzeit, beim
  Anhalten, „+1 Min.“ und Beenden absagen bzw. neu planen wie bei den Erinnerungen (`reminderChanges`); unter iOS sind
  neben höchstens 60 Erinnerungen 4 der 64 Plätze frei. Dazu gehört: die Erlaubnis (bisher nur beim Einschalten einer
  Erinnerung gefragt – im Kochmodus beim ersten Timer fragen oder ein Hinweis), bei offener App nicht doppelt klingeln
  (`setNotificationHandler`: Timer im Vordergrund ohne Banner und Ton, das Klingeln der App reicht), ein eigener
  Android-Kanal „Timer“ und ein Tipp, der den Kochmodus öffnet (`reminderTapTarget` dafür um geprüfte Rezept-Kennungen
  erweitern). Etwa ein Lauf. Gesehen bei V5.1 Teil 1. (25.12.2026)
- **Englische Rezepttexte: „pepper“ für Paprika und Pfeffer:** In den englischen Schritten heißt die Gemüsepaprika
  meist „pepper“ wie das Gewürz („sweat the diced pepper“ neben „salt and pepper“). Der Kochmodus unterscheidet das an
  Wendungen wie „salt and pepper“, „black pepper“ und „season with pepper“; eindeutiger wäre „bell pepper“ in den
  Katalogtexten (rund 20 Rezepte; auch Übersetzungen von Claude hätten es dann leichter). Gesehen bei V5.1 Teil 1.
  (25.12.2026)
- ✅ **Plan merkt sich nicht, für wie viele Personen er geplant wurde:** Ändert man im Fragebogen die Personenzahl und
  speichert ohne neuen Plan, bleiben die Portionen im Plan für die alte Zahl; der Tagesdialog rechnet aber mit der neuen
  (`settings.people`): Ein ersetztes Gericht bekäme Portionen für die neue Zahl, Gäste (V4.3) teilten die Portionen durch
  die falsche Zahl. Besser: `MonthPlan.people` beim Planen speichern und in `lib/dayEdit.ts` vor dem Fragebogen nehmen
  (ältere Pläne ohne die Angabe wie bisher). Nach V4.3 Teil 2 weiter offen (der Plan gibt jetzt die Gäste zurück, aber
  nicht `people`); spürbar erst, wenn der Tagesdialog Gäste zeigt (Teil 3). Gesehen bei V4.3 Teil 1. (25.12.2026)
  Erledigt 25.12.2026: je Woche statt je Plan (`WeekPlan.people`), weil Tauschen und „Rest der Woche neu berechnen“ nur
  einen Teil des Monats mit der neuen Zahl planen; Einzelheiten bei V4.3 Teil 3a.
- **Große Mengen lesbarer:** Im Rezept aus dem Plan stehen für viele Personen Mengen wie „1.575 ml Milch“ oder „6,3 Stk.
  Äpfel“. Besser ab 1000 g bzw. ml in kg bzw. l („1,6 l“) und Stück auf halbe gerundet („6½ Äpfel“) – dann auch in
  Einkaufsliste und Vorrat, damit überall dieselbe Schreibweise steht. Gesehen bei V4.3 Teil 3b. (25.12.2026)
- **Vom Rezept zurück in den Tagesdialog:** Ein Tipp aufs Gericht im Tagesdialog schließt ihn und öffnet das Rezept;
  „Zurück“ führt in den Plan, nicht in den Dialog. Wer für Gäste mehrere Gerichte eines Tages ansieht, öffnet den Tag
  jedes Mal neu. Idee: den offenen Tag merken und beim Zurückkommen wieder öffnen. Gesehen bei V4.3 Teil 3b. (25.12.2026)
- **Tauschen in der ersten Woche rechnet mit dem heutigen Vorrat:** Tauscht man ein Gericht, nachdem die erste Woche
  begonnen hat, plant der Planer die ganze Woche mit dem Vorrat von heute – so, als würde erst jetzt eingekauft. Die
  vergangenen Tage der Woche zählt er dabei mit, obwohl ihre Zutaten schon gekauft und verbraucht sind; die Liste kann
  sie ein zweites Mal enthalten (z. B. nach „Abgehaktes in den Vorrat“). „Rest der Woche neu berechnen“ startet die Woche
  deshalb mit ihrem Vorrat aus dem Plan (`weekStartPantry` in `lib/dayEdit.ts`); Tauschen könnte dasselbe tun. Gesehen
  bei V4.2 Teil 3b. (24.12.2026)
- **Gegessenes von heute bekommt beim Neuberechnen die Portion des Tages:** Der Planer gibt allen Gerichten eines Tages
  dieselbe Portion. Plant er die übrigen Mahlzeiten von heute neu (Tauschen, „Rest der Woche neu berechnen“), ändert sich
  auch die Portion eines schon gegessenen Gerichts leicht (im Test 2,2 → 2,3 bei zwei Personen), obwohl Tagebuch und
  Vorrat die alte Menge gebucht haben. Besser: Der Planer übernimmt bei Gegessenem die Portion als feste Vorgabe. Gesehen
  bei V4.2 Teil 3b. (24.12.2026)
- **Hinzugefügtes wieder entfernen zeigt „… entfällt“:** Entfernt man im Tagesdialog ein Gericht einer Mahlzeit, die
  der Fragebogen nicht plant (z. B. ein Frühstück für Gäste), merkt sich der Plan den Platz unter `skipped`, und dort
  steht „Frühstück entfällt“, obwohl nie eines geplant war. `lib/dayEdit.ts` könnte mit `MonthPlan.mealTypes` erkennen,
  dass die Mahlzeit nicht geplant wird, und den Platz dann wieder als „nicht geplant“ zeigen; „Neu planen“ räumt solche
  Plätze schon auf. Gesehen bei V4.2 Teil 3a. (24.12.2026)
- **Zwei Wege zum Austauschen:** Im Plan gibt es jetzt „⇄ Tauschen“ am Gericht (plant ab dieser Woche neu) und im
  Tagesdialog „⇄ Ersetzen“ (nur dieses Gericht, die anderen Tage bleiben). Beim Testen beobachten, ob das verwirrt; dann
  „Tauschen“ in den Tagesdialog verlegen bzw. beides als ein Knopf mit der Wahl „nur dieses Gericht“ oder „Woche neu
  planen“ (dazu passt „Rest der Woche neu berechnen“ aus V4.2 Teil 3). Gesehen bei V4.2 Teil 2. (19.12.2026)
- **Abgehakte Zeile braucht nach einer Änderung mehr:** Tauschen, „Neu planen“ in derselben Woche und ab V4.2 das
  Ändern eines Tages können die Packungen einer Zeile erhöhen, die schon abgehakt bzw. „🧺 im Vorrat“ ist (Häkchen hängen
  an „Woche:Zutat“). Die Liste zeigt dann die neue Zahl als erledigt, die fehlende Packung fällt nicht auf. Beim Abhaken
  bzw. Buchen die Packungen merken und bei mehr einen Hinweis „1 Packung mehr“ zeigen (und nur die Differenz buchen).
  Gesehen bei V4.2 Teil 1. (19.12.2026)
- **Hinweis „Als App nutzen“ unter iOS 26:** Seit iOS 26 steckt „Teilen“ in Safari hinter den drei Punkten neben der
  Adresse (MacRumors-Anleitung „save Safari bookmark web app iPhone home screen“); die Karte sagt in fünf Sprachen noch
  „Tippe unten auf „Teilen““. Text anpassen wie in `docs/TESTER.md` (drei Punkte, bei älteren iOS-Versionen unten das
  Teilen-Symbol), mit Web-Rauchtest. Gesehen bei V0.4. (19.12.2026)
- **`node --test <Ordner>` geht unter Node 22 nicht:** Node 22 nimmt Ordner nicht mehr als Ordner, sondern als
  Muster und versucht sie als Datei zu laden (`MODULE_NOT_FOUND`). Die Kopfkommentare von `reports/make-report.cjs` und
  `reports/make-report.test.cjs` nennen noch `node --test FoodTracker/reports/`; auf den Dateipfad umstellen wie hier oben
  und im README. Gesehen bei V0.4. (19.12.2026)
- **Tagesbericht kürzt mehrzeilige Notizen zu Aufgaben:** `reports/make-report.cjs` liest bei „  - TT.MM.JJJJ: …“ unter
  einer nummerierten Aufgabe nur die erste Zeile – im Bericht vom 18.12.2026 endet die Notiz zu Aufgabe 18 deshalb mit
  „… unter „Vorrang 0“ –“. Folgezeilen (vier Leerzeichen eingerückt) anhängen, mit Test in `make-report.test.cjs`.
  (19.12.2026)
- **Abbrechen auch ohne Video:** Beim Import aus einem Link, bei Foto, Kassenbon, Übersetzen und „Text verbessern“ gibt
  es kein „Abbrechen“, und wer den Bildschirm verlässt, lässt die Anfrage weiterlaufen – die App hört nur nach 330 s auf
  zu warten, der Server merkt nichts. Dafür in der App beim Verlassen bzw. mit einem Knopf die Anfrage abbrechen und im
  Server das Signal der Anfrage (`c.req.raw.signal`; vorher prüfen, ob `@hono/node-server` es beim Trennen der Verbindung
  auslöst und nicht schon nach dem Lesen des Inhalts) an die KI-Funktion geben – `AiRequest.signal` gibt es seit V0.3
  Teil 5. (19.12.2026)
- **Kosten abgebrochener Claude-Anfragen genauer:** Eine abgebrochene Anfrage an Claude zählt zum Monatsdeckel geschätzt
  wie eine vollständige Antwort (ein Token je 3 Zeichen, 2600 je Bild, 2000 Tokens Antwort), weil die API ohne Antwort
  keinen Verbrauch nennt. Mit Streaming nennt sie die Tokens der Eingabe gleich am Anfang und die der Antwort laufend –
  damit ließe sich genau zählen, was bis zum Abbruch anfiel. Erst wichtig, wenn Claude eingeschaltet ist. (19.12.2026)

- **Links in Rezepten nur mit https:** `z.string().url()` (zod 4) lässt jedes Schema durch, auch `javascript:` und
  `data:` – bei `media.image.source` und `media.videos[].url` geteilter Rezepte, im Abgleich und in Admin-Änderungen;
  `source.url` importierter Rezepte prüft der Server gar nicht. Die App öffnet diese Links mit `Linking.openURL`, in der
  Web-Version über react-native-web als `window.open(url, "_blank", "noopener")`. Am 18.12.2026 in headless Chromium
  nachgestellt: Ein `javascript:`-Link läuft so nicht (ohne „noopener“ hätte er die Sitzung aus dem localStorage
  gelesen); Safari und Firefox nicht geprüft, auf iPhone und Android öffnet sich nichts. Vorschlag: Der Server nimmt in
  Links nur `https://` bzw. `http://` an (`z.url({ protocol: /^https?$/ })`), die App öffnet nur solche – vor dem
  Testteam sinnvoll, passt zu V0.3. (18.12.2026)
- **Admin-Fotos in den Bildspeicher:** Ein eigenes Foto, das ein Admin einem Katalogrezept gibt, speichert der Server
  als data-URI in `recipe_overrides`, und jede App lädt es beim Start mit `GET /api/recipes/overrides` (bis rund 700 KB
  je Foto). Geteilte Rezepte und der Abgleich legen Fotos dagegen in den Bildspeicher (9.2). Besser ebenso: Datei im
  Bildspeicher, in der Änderung nur der Pfad (dann wären auch eigene Pfade in V0.3 Teil 4 erlaubt), Datei weg beim
  Zurücksetzen oder Ersetzen. Niedrige Priorität, solange nur Benjamin Admin ist. (18.12.2026)
- **Admin-Änderungen frieren Foto und Videos ein:** Der Editor schickt bei jeder Admin-Änderung `media` mit (Foto und
  alle Katalogvideos), auch wenn nur der Text geändert wurde; die Änderung ersetzt dann `media` des Katalogs. Neue
  Videos aus `recipeVideos.ts` (Daueraufgabe „Videos je Sprache“) oder ein neues Katalogfoto erreichen so ein Rezept
  nicht mehr. Besser: `media` nur schicken, wenn Foto oder eigener Videolink geändert wurden (mit Test). Niedrige
  Priorität, solange nur Benjamin Admin ist. (18.12.2026)
- **Einzelbilder aus Videos auf dem Handy in voller Größe:** Beim Rezept-Import aus einem gespeicherten Video begrenzt
  die App die Einzelbilder nur im Browser auf 1280 Pixel (`FRAME_MAX_SIDE` in `lib/videoImport.ts`); auf iPhone und
  Android liefert expo-video-thumbnails sie in voller Größe (eine Bildschirmaufnahme vom iPhone etwa 1290 × 2796). Wie
  bei `scanPhoto` (V0.3 Teil 3) mit `ImageManipulator.manipulate(thumb.uri, { maxWidth: 1280, maxHeight: 1280 })`
  verkleinert, wären es weniger Daten und mit Claude rund halb so viele Bild-Tokens. Niedrige Priorität: Einzelbilder
  gehen nur noch an Server, die keine Videos annehmen, und bei Videos, die zum Hochladen zu groß oder zu lang sind
  (`videoPlan`, 9.4 Teil 3). (18.12.2026)
- **`web:account` einmal rot bei „Konto löschen“:** Am 18.12.2026 (V0.3 Teil 2b) lief der Test bis zum Schritt „Platz für
  Fotos“ durch und wartete danach 30 Sekunden vergeblich auf „🗑️ Konto löschen“. Davor ruft er `page.goto(…/profile)`
  auf, das Bildschirmfoto zeigte aber „Heute“ (0 kcal, „Als App nutzen“) – als wäre die Seite nach dem Laden wieder auf
  „/“ gewechselt. Die App leitet nirgends von `/profile` dorthin um. Der zweite Lauf mit demselben Code war grün.
  Seitdem nennt der Test bei einem Fehler die Seite und die letzten Navigationen; kommt es wieder, damit die Ursache
  suchen. Niedrige Priorität, solange es selten bleibt. (18.12.2026)
- **Anzeigename wirkt mit Konto nicht:** Mit Konto nimmt der Server beim Teilen und bei öffentlichen Fotos den Namen des
  Kontos (`user.name`), nicht den Anzeigenamen aus dem Profil – und seit V0.3 Teil 2a geht beides nur noch mit Konto. Das
  Feld „Anzeigename“ im Profil wirkt damit nirgends mehr, sein Hinweis „Wird angezeigt, wenn du Rezepte in der Community
  teilst.“ stimmt nicht, und den Namen des Kontos kann man in der App nicht ändern. Vorschlag: Mit Konto ändert das Feld
  den Namen des Kontos (`PATCH /api/auth/me` und `api.renameMe` gibt es schon; danach „Angemeldet als …“ und die
  gespeicherte Sitzung nachziehen), ohne Konto das Feld ausblenden. Die Prüfung zu Aufgabe 13 in `web:account` tippt in
  dieses Feld – mit umstellen. Mittlere Priorität, vor der Testversion für andere sinnvoll. (18.12.2026)
- **Fotos ohne Platz nachreichen:** Hatte ein Foto im Abgleich keinen Platz (V0.3 Teil 1a/1b), steht sein Rezept bzw.
  Foto ohne Bild im Konto, und das Gerät behält es. Schafft man danach Platz, geht es erst wieder mit, wenn sich das
  Rezept bzw. Foto ändert; der Hinweis „Platz voll“ gilt nur für die Sitzung. Besser: Die App merkt sich solche Einträge
  (lokales Bild ohne Pfad im Bildspeicher, nicht wartend) und schickt sie noch einmal, sobald `GET /api/storage` Platz
  zeigt – eine Millisekunde neuer, wie beim Verlauf; der Hinweis bliebe dann auch nach einem Neustart, solange welche
  warten. Mittlere Priorität: Bei 50 MB je Konto (rund 300 Fotos) trifft es Tester:innen selten. (18.12.2026)
- **Platz für Fotos im Admin-Bereich:** Die Liste der Konten zeigt je Konto die Zahl der Fotos und geteilten Rezepte,
  aber nicht, wie viel Platz es belegt. Mit `PhotoQuota.usage` (V0.3 Teil 1a) ginge „12,3 von 50 MB“ je Konto – hilft
  Benjamin zu sehen, ob 50 MB passen, sobald Tester:innen dabei sind. Niedrige Priorität. (18.12.2026)
- **Videos: zweiter Durchgang für die Lücken:** Seit 18.12.2026 ist jede Sprache einmal ganz durchgesehen; ohne Video
  sind noch it 75, fr 36, es 35, en 5 und de 4 Rezepte. Ein zweiter Durchgang mit anderen Suchbegriffen (Landesname,
  Hauptzutat, „ricetta“/„recette“/„receta“) fände vor allem auf Italienisch noch manches – niedrige Priorität, die App
  bietet dort schon die YouTube-Suche in der Sprache an. (18.12.2026)
- **KI-Einwilligung nur erfragen, wenn der Server eine KI hat:** Ohne KI (Render, `BETRIEB.ki` „keine“) fragt FoodTracker
  vor der ersten KI-Funktion trotzdem, ob Daten an Claude oder ein Modell gehen dürfen, speichert das Ja seit V0.2 Teil 4
  zum Nachweis, und erst die Anfrage meldet „keine KI eingerichtet“ – für Tester:innen verwirrend. Besser: Meldet
  `/api/health` `ai.state: "not_configured"`, gleich den Hinweis zeigen, ohne zu fragen; dann kann der Satz dazu in B3
  (ohne KI) entfallen. Gesehen bei V0.2 Teil 4. (17.12.2026)
- **Zeitlimit beim Aufwachen von Render:** Gewöhnliche Anfragen brechen nach 10 Sekunden ab (`lib/api.ts`), Render
  braucht nach 15 Minuten Ruhe bis zu einer Minute zum Aufwachen. Tippt man gleich nach dem Öffnen „Einverstanden“, „Ja,
  sichern“ oder „Anmelden“, kann die erste Antwort „Der Server ist gerade nicht erreichbar“ sein; der zweite Versuch
  klappt. Für Einwilligungen und Anmeldung 60 Sekunden wie beim Abgleich, oder die App weckt den Server beim Start
  (`/api/health/live`) und zeigt „Server wird geweckt …“. Gesehen bei V0.2 Teil 4. (17.12.2026)
- **Verlauf: Rezeptnamen über 300 Zeichen:** Beim Laden kürzt der Verlauf Namen auf 300 Zeichen, beim Aufnehmen aus dem
  Plan (`daysBefore` in `lib/planHistory.ts`) noch nicht; eigene Rezepte dürfen bis 500 Zeichen heißen. Bis zum nächsten
  Start nähme der Server so einen Tag nicht an – die App lässt ihn dann auf dem Gerät, statt den ganzen Abgleich scheitern
  zu lassen. Beim Aufnehmen gleich kürzen (mit Test). Gesehen beim Abgleich des Verlaufs (V4.1 Teil 3). (10.12.2026)
- **„Daten auf diesem Gerät löschen“ (Aufgabe 15) und der Verlauf:** Seit V4.1 Teil 3 gehen keine Löschmarken für den
  Verlauf hoch; leert die Aufgabe den Verlauf auf dem Gerät, bleibt er im Konto und kommt nach dem nächsten Anmelden
  zurück – wie geplant („das Konto bleibt“). Beim Bau darauf achten, dass das Leeren nicht über `update` vor dem Abmelden
  läuft (sonst gingen bei den anderen Arten Löschmarken ins Konto). (10.12.2026)
- **Vergangene Plan-Tage lassen sich noch ändern:** „⇄ Tauschen“ ist nur bei Gegessenem gesperrt – ein vergangenes, nicht
  abgehaktes Gericht lässt sich also noch tauschen, und gibt es ein Rezept nicht mehr, plant Tauschen in derselben Woche
  dessen Platz neu, auch an einem vergangenen Tag (`prepareReplan`). Der Verlauf (V4.1 Teil 2) übernimmt dann das neue Gericht für diesen
  Tag. Gesehen beim Bau des Verlaufs. Mit V4.2 (Tage einzeln ändern) entscheiden, ob vergangene Tage änderbar bleiben
  (z. B. „das habe ich stattdessen gegessen“) oder nur noch zum Ansehen sind. (09.12.2026)
- **Safari löscht die Web-Version nach sieben Tagen ohne Besuch:** Laut WebKit (Blog vom 24.03.2020, „7-Day Cap on All
  Script-Writeable Storage“) löscht Safari localStorage, IndexedDB und Service Worker einer Website nach sieben Tagen
  Safari-Nutzung ohne Besuch dieser Website. Web-Apps auf dem Home-Bildschirm zählen eigene Tage, dort erwartet WebKit
  kein Löschen. Wer die Web-Version im iPhone-Safari ohne Konto nutzt und eine Woche pausiert, verliert also Tagebuch,
  Plan und Vorrat – trotz „Wird für immer gespeichert“ (V4.1). Ideen: in Safari (nicht als Home-Bildschirm-App) bei der
  Ernährungshistorie ein Satz mit „Zum Home-Bildschirm hinzufügen“ bzw. Konto; `navigator.storage.persist()` als
  installierte Web-App (WebKit gewährt es laut Blog vom 10.08.2023 z. B. Home-Bildschirm-Apps; Firefox fragt dafür nach,
  deshalb nicht ungefragt beim Start). (09.12.2026)
- **„1 Einträge“ in der Ernährungshistorie:** Die Liste der Tage zeigt bei einem Eintrag „650 kcal · 1 Einträge“
  (Englisch „1 entries“), weil `profile.entries` keine Einzahl kennt. Gesehen auf den Screenshots für V4.1. Eine Form für
  1 in allen fünf Sprachen (oder `Intl.PluralRules`), mit Test. (09.12.2026) Dasselbe bei den Sternen: „4 ★ · 1
  Bewertungen“ (`feedback.avg`), gesehen beim Bau von „Bewertung zurücknehmen“ (11.12.2026).
- **Gegessenes von heute kann nach dem Neuplanen andere Portionen zeigen:** Seit Aufgabe 14 bleibt Gegessenes beim
  Tauschen und Neuplanen mit Rezept und Haken. Die Portionsgröße gilt im Planer aber je Tag (er passt sie an den
  Kalorienbedarf aller Gerichte des Tages an): Werden Mittag- und Abendessen neu geplant, kann das gegessene Frühstück
  danach eine andere Portionszahl und andere kcal zeigen. Das Tagebuch behält, was beim Abhaken galt, und der Vorrat
  ist schon abgebucht – nur die Anzeige im Plan weicht ab. Idee: Portionen von Gegessenem übernehmen und die übrigen
  Gerichte des Tages danach ausrichten. (09.12.2026)
- **Knöpfe ragen bei 390 px über den Rand:** Unter 🍳 Rezepte bricht „📲 Aus Instagram/TikTok/YouTube“ neben „+ Eigenes
  Rezept“ in zwei Zeilen um und ragt rechts hinaus, im Rezept-Import ist „📋 Einfügen“ neben dem Link-Feld abgeschnitten –
  hell und dunkel gleich, aufgefallen bei den Screenshots für V3.4. Kürzer beschriften oder auf schmalen Bildschirmen
  untereinander. (09.12.2026)
- **Promo-Clips und Tagesbericht im alten Grün:** `marketing/clips/make-clips.cjs` und `reports/make-report.cjs` nehmen
  noch #1E9E5A (der Bericht auch das alte Orange). Beim nächsten Clip auf die Farben aus `app/src/components/colors.ts`
  umstellen. (09.12.2026)
- **Dialoge im Kontrast-Test:** Der Web-Rauchtest misst den Kontrast auf allen Seiten, aber nicht in geöffneten
  Dialogen (Tauschen, Einwilligung für die KI, Vorrat bearbeiten). Deren Farben kommen aus denselben Stilen; bei
  Gelegenheit mitmessen. (09.12.2026)
- **Google-Anmeldung im eigenen Build:** In Expo Go geht sie nicht (V3.3). Für einen eigenen Build die native
  Anmeldung mit `react-native-nitro-google-signin` (bringt den Credential Manager von Android mit) oder
  `@react-native-google-signin/google-signin` und Client-IDs für iOS und Android in `GOOGLE_CLIENT_IDS`; der Server
  prüft die Tokens schon. Erst mit dem ersten eigenen Build angehen. (08.12.2026)
- **Apple und ein Konto mit Passwort zur selben Adresse:** Seit V3.3 Teil 1 verknüpft Google nach dem Passwort statt
  ein zweites Konto anzulegen; „Mit Apple anmelden“ legt in diesem Fall weiter ein eigenes Konto an (Apple gibt oft
  eine Weiterleitungsadresse heraus, dann passt die Adresse ohnehin nicht). Bei Bedarf dieselbe Regel für Apple. (08.12.2026)
- **Google im Profil verbinden und trennen:** Verknüpfen geht seit V3.3 nur beim Anmelden mit Google. Im Profil
  anzeigen, ob Google verbunden ist, und „Google trennen“ anbieten (bzw. „Mit Google verbinden“ für angemeldete Konten
  mit Passwort). (08.12.2026)
- **Konto nur mit Google auf dem Handy:** Wer sein Konto im Browser mit Google anlegt, hat kein Passwort und kommt in
  Expo Go nicht hinein: Dort geht Google nicht (V3.3 Teil 2), die Anmeldung mit Passwort findet zu der Adresse kein
  Konto mit Passwort, und „Registrieren“ legt ein zweites Konto an, das Google danach nicht anmeldet (die
  Google-Kennung gehört schon zum ersten). Im Profil „Passwort festlegen“ für Konten ohne Passwort anbieten. Bis dahin
  sagt der Satz in Expo Go, erst mit E-Mail und Passwort zu registrieren und Google danach im Browser zu verknüpfen –
  das klappt nur in dieser Reihenfolge. (09.12.2026)
- **Lange KI-Anfragen über den Tunnel (Weg a):** Foto, Kassenbon, Link-Import, Übersetzen, „Text verbessern“ und
  KI-Wünsche warten in einer einzigen Anfrage auf die Antwort; über Cloudflare Tunnel bricht die nach rund zwei Minuten
  ohne Antwort ab (524). Mit Grafikkarte reicht das, rechnet Ollama aber auf dem Prozessor (V3.1), kommen Antworten
  über den Tunnel nie an. Robuster wie beim Video-Import: Hintergrundauftrag mit Statusabfrage, zuerst für den
  Link-Import. Erst angehen, wenn Benjamin Weg (a) einrichtet und die Grafikkarte nicht hilft. (08.12.2026)
- **Originallink importierter Videos verschwindet:** Beim Test am 08.12. aufgefallen – importiert man ein Video, das als
  Katalogvideo in einer anderen Sprache bekannt ist, zeigt das importierte Rezept den Originallink nicht
  (`videosForLanguage` filtert ihn über `known` heraus). Originalbeiträge eines Imports sollten immer sichtbar bleiben.
  (08.12.2026)
- **Plan unter dem Kalorienziel, wenn Mahlzeiten fehlen:** Beim Test am 08.12. zeigte der Plan bei Ziel 3100 kcal im
  Schnitt nur 1881 kcal pro Tag (vegetarisch, nur Frühstück und Abendessen, 1,5 Portionen). Prüfen, ob der Planer die
  Portionen an das Ziel anpasst, wenn Mahlzeiten fehlen. (08.12.2026)
- **Integrierter Browser der Claude-App:** Dort erreicht die Web-App auf Port 8081 den Server auf Port 3000 nicht
  (Anfragen an einen zweiten lokalen Port werden blockiert); in Chrome und Edge geht es. Nur ein Hinweis für Tests, kein
  Fehler der App. (08.12.2026)
- **Grün als Textfarbe hat zu wenig Kontrast:** `colors.primary` (#1E9E5A) hat auf Weiß 3,4 : 1 und auf
  `colors.selected` 2,9 : 1 (empfohlen ab 4,5 : 1) – aktive Tab-Beschriftung, Abzeichen, Zusätze im Plan, Links; weiße
  Schrift auf grünen Knöpfen ebenso (fette 15 px zählen noch als kleiner Text). `colors.primaryDark` (#14774A) hätte
  5,6 : 1. Für Text auf `primaryDark` umstellen und den Kontrasttest in `app/test/colors.test.ts` auf alle Textfarben
  erweitern; dabei auch `colors.muted` auf dem Hintergrund (4,4 : 1, auf Weiß 4,8 : 1). (08.12.2026)
- **Katalog auf Englisch britisch:** Die App-Texte sind seit 08.12. amerikanisch wie der Store-Eintrag „English (U.S.)“,
  Rezepte und Zutaten auf Englisch aber britisch in Schreibweise und Wortschatz (yoghurt, chilli, aubergine, courgette,
  coriander, spring onions, minced beef, prawns, rocket, beetroot, tomato purée …). Bei Gelegenheit amerikanisch
  (yogurt, chili, eggplant, zucchini, cilantro, scallions, ground beef, shrimp, arugula, beets, tomato paste …) – betrifft
  Namen, Zutaten und Schritte in `server/src/data/`, die Suche nach englischen Videos und deren Tests. Niedrige
  Priorität: Verständlich ist beides. (08.12.2026)
- **Store-Builds ohne „Bald verfügbar“:** Apple lehnt Platzhalter und unfertige Funktionen ab (Richtlinie 2.1(a)). Ohne
  Server zeigt die App aber bei Foto-Erkennung, Import, Community, Anmeldung usw. „🚧 Bald verfügbar“. Vor dem ersten
  Einreichen bei Apple entweder mit fester Server-Adresse bauen (`EXPO_PUBLIC_API_URL` in der EAS-Umgebung production)
  oder diese Hinweise in Store-Builds ganz ausblenden (z. B. über eine Umgebungsvariable im Profil production; in Expo
  Go und der Web-Version bleiben sie). (05.12.2026)
- **Datenschutz-Angaben für die Stores vorbereiten:** App Store Connect „App-Datenschutz“, Play Console
  „Datensicherheit“ und die Erklärung zu Gesundheits-Apps (Kategorie „Ernährung und Gewichtsmanagement“) – je eine
  Fassung ohne Server (keine Daten erhoben, alles auf dem Gerät) und eine mit Server nach Teil B der
  Datenschutzerklärung (Konto, E-Mail, Fotos, Tagebuch als Gesundheitsdaten, KI-Anbieter). Als Entwurf in
  `docs/store/`, aus dem Code nachgeprüft wie bei den Rechtstexten. (05.12.2026)
- **Store-Screenshots mit Playwright:** Wie die Promo-Clips aus der Web-Version im Handy-Format aufnehmen: iPhone mit
  großem Display 1320 × 2868, iPad 13 Zoll 2064 × 2752 (solange `supportsTablet` an ist), für Google Play mindestens
  zwei Handy-Screenshots plus Vorstellungsgrafik 1024 × 500; deutsche und englische Fassung, mit Beispieldaten ohne
  persönliche Angaben. (05.12.2026)
- **Nutzerinhalte nach Apple 1.2:** Laufen Community und öffentliche Fotos im Store-Build, verlangt Apple einen Filter
  gegen anstößige Inhalte, Melden mit zeitnaher Reaktion, Sperren missbräuchlicher Nutzer:innen und Kontakt. Es gibt
  „Problem melden“, Sperren im Admin-Bereich und das Kontaktformular, aber keinen Filter für Texte und Fotos und kein
  Ausblenden anderer Nutzer:innen durch Nutzer:innen selbst. Erst nötig, wenn die Community im Store-Build läuft.
  (05.12.2026)
- **Development Build und `start-test.cmd`:** Sobald jemand `eas build --profile development` nutzt, installiert EAS
  `expo-dev-client`. Danach startet `npx expo start` im Modus für Development Builds, und der QR-Code öffnet nicht mehr
  Expo Go. Dann in `start-test.cmd` `npx expo start --go` nehmen (Batch-Regel beachten: alles nach `git pull` im
  Klammerblock) oder `expo-dev-client` erst gar nicht ins Repository nehmen. (05.12.2026)
- ✅ **npm audit in `app/`:** `cross-spawn` 7.0.6 (kritisch, nur Windows: Befehle bzw. Argumente beim Starten von
  Batch-Dateien) über ESLint und `@expo/cli`, dazu `minimatch` in `@expo/fingerprint` (mittel). Betrifft Werkzeuge auf dem
  Laptop, nicht die App selbst; behoben in `cross-spawn` 7.1.x, veröffentlicht am 29.11.2026 vom bisherigen Maintainer.
  Ab etwa 13.12. (zwei Wochen alt) mit `npm audit fix` bzw. dem nächsten Expo-Update anheben und alle Checks laufen
  lassen; der Server meldet nichts. (05.12.2026) Erledigt 17.12.2026: `cross-spawn` 7.1.2 und `minimatch` 11.0.13 für
  ESLint (Aufgabe 21); `minimatch` in `@expo/fingerprint` wartet auf Expo (Aufgabe 22).
- ✅ **Abhängigkeiten erst nach zwei Wochen:** Am 17.12.2026 meldet `npm audit` im Server `vite` 8.3.4 als kritisch (der
  Entwicklungsserver von Vite ist übers Netz angreifbar; hier läuft er nicht, `vite` kommt nur als Peer von `vitest`
  mit), und `npx expo-doctor` in `app/` findet sieben Pakete hinter dem neuesten Patchstand von SDK 58. Die Lösungen
  sind ein bis zwei Tage alt (vite 8.4.4, rolldown 1.5.1, expo 58.1.4, expo-router 58.1.1); wie bei `cross-spawn`
  erst nach etwa zwei Wochen übernehmen, damit eine fehlerhafte oder kompromittierte Fassung nicht unbeaufsichtigt
  hineinkommt – Aufgabe 22, frühestens 30.12.2026. (17.12.2026) Erledigt 31.12.2026: alle sieben Pakete und vite 8.4.4
  mit rolldown 1.5.1 übernommen, aufgelöst mit `npm_config_before=2026-12-17T00:00:00Z` – so kommt keine Fassung
  hinein, die jünger als zwei Wochen ist, auch keine indirekte (Aufgabe 22). Was seitdem erschienen ist, folgt mit
  Aufgabe 23 ab 10.01.2027.
- ✅ **Englische App-Texte mischen Schreibweisen:** `src/i18n/en.ts` hat „favourite“ und „favorite“, „catalogue“ und
  „catalog“ nebeneinander. Die Store-Texte nehmen amerikanisches Englisch (Eintrag „English (U.S.)“); die App bei
  Gelegenheit auf eine Schreibweise bringen. (05.12.2026) Erledigt 08.12.2026: alle App-Texte amerikanisch (favorite, catalog, analyze, recognize, canceled), ein Test findet britische Schreibweisen (Aufgabe 12). Rezepte und Zutaten auf Englisch sind noch britisch – eigener Punkt „Katalog auf Englisch britisch“.

- **KI-Budget im Profil und im Admin-Bereich zeigen:** Seit Punkt 9, Teil 3 kennt der Server den Stand je Konto und
  Monat (`server/src/ai/budget.ts`). Das Profil könnte „KI diesen Monat: 0,42 $ von 1 $“ zeigen (wie im
  Monetarisierungskonzept vorgesehen, dort mit Zahl der Anfragen), der Admin-Bereich die Summen je Monat (`months()`).
  Braucht je einen kleinen Endpunkt und Texte in fünf Sprachen; erst sinnvoll, wenn der Server mit Claude läuft
  (Weg b). (05.12.2026)

- **KI-Zwischenspeicher übersteht keinen Neustart:** Er liegt nur im Arbeitsspeicher (Punkt 9, Teil 2). Bei Weg (b)
  schläft Render gratis nach 15 Minuten ohne Anfrage ein, danach ist er leer. Ein Zwischenspeicher in der Datenbank
  überstünde das, sollte dann aber nur Übersetzungen von Katalog- und Community-Rezepten halten (nichts Persönliches)
  und bräuchte einen eigenen Satz in B3 der Datenschutzerklärung – erst, wenn Weg (b) kommt und Claude Geld kostet.
  (04.12.2026)
- **KI-Wünsche im Plan mit Ollama:** Ollama antwortet mit Temperatur 0 und bringt bei gleichen Wünschen deshalb meist
  dieselben Rezepte – ein neuer Plan mit denselben Wünschen zeigt dann dieselben KI-Rezepte (mit Claude kommen neue).
  Den Zwischenspeicher hat der Plan deshalb bewusst nicht. Idee: die bisherigen KI-Rezepte mitschicken („andere als
  diese“) oder eine Zufallszahl als `seed` an Ollama geben. (04.12.2026)
- **Haiku 5.5 gegen Sonnet 5.5 mit echten Fotos vergleichen:** Seit Punkt 9, Teil 1 nimmt Claude für Foto, Kassenbon,
  Import und KI-Wünsche Sonnet 5.5, weil ungeprüft ist, ob Haiku 5.5 Fotos, Kassenbons und Texteinblendungen gut genug
  liest – Haiku kostet ein Zwanzigstel. Vergleichen lässt es sich nur mit API-Guthaben
  (`CLAUDE_MODEL_PHOTO=claude-haiku-5-5` usw.), also erst, wenn Benjamin die Claude-API nutzen will; bis dahin bleibt
  Sonnet. (04.12.2026)
- **Kontaktformular in der Web-Version auf GitHub Pages:** Es erreicht den Server nur mit fester Adresse
  (`FOODTRACKER_API_URL`). Bei Weg (a) mit Quick Tunnel öffnet es dort nur die E-Mail-App; erst mit Weg (b) oder einem
  festen Tunnel mit eigener Domain gehen Nachrichten aus der Web-Version an den Server. Bei Weg (b) kommt hinzu: Render
  gratis sperrt die SMTP-Ports von Gmail, ohne Mail-Dienst mit Port 2525 (z. B. Brevo) landen die Nachrichten im
  Admin-Bereich statt im Postfach. (04.12.2026)
- **Antworten aus dem Admin-Bereich:** „✉️ Antworten“ öffnet heute die eigene E-Mail-App mit Betreff. Mit Mail-Dienst
  auf dem Server ginge auch eine Antwort direkt aus der App (mit Absender `SMTP_FROM`) – erst, wenn es Tester:innen
  gibt und Benjamin das möchte. (04.12.2026)

- ✅ **Katalogfotos nur über `recipeImages.ts` ändern:** Admins können über `PUT /api/admin/recipes/:id` auch `media` eines
  Katalogrezepts ändern (die Admin-Ansicht der App bietet das nicht an). Ein so gesetztes Foto mit fremder Adresse lädt
  die App wieder von dort – der Anbieter erführe die IP-Adresse, und Abschnitt 4 der Datenschutzerklärung stimmte nicht
  mehr. Neue Katalogfotos deshalb in `server/src/data/recipeImages.ts` eintragen und `cd server && npm run
  photos:recipes` laufen lassen; bei Gelegenheit fremde Bildadressen in Admin-Änderungen ablehnen. (04.12.2026)
  Erledigt 18.12.2026: V0.3 Teil 4 – der Server nimmt nur Katalogfotos (mit deren Bildnachweis) und eigene Fotos als
  data-URI an, alles andere mit `400 foreign_image`.
- **Checks bei jedem Push (GitHub Actions):** Ein Workflow, der bei Pushes auf `claude/nightly` und bei PRs `npm run
  check` in `app/` und `server/` laufen lässt (für öffentliche Repositories kostenlos) – Benjamin sähe im PR ein grünes
  Häkchen statt nur der Tabelle, und ein Fehler fiele auch auf, wenn ein Lauf die Checks übersieht. Später ebenso
  `web:smoke` und `web:e2e` (brauchen Playwright und ffmpeg auf dem Runner). (04.12.2026)
- **Ende-zu-Ende mit echtem Ollama und Whisper:** `npm run web:e2e` baut KI und Spracherkennung nach. Auf dem Laptop
  einmal von Hand mit echtem Ollama (`gemma4:e4b`) und whisper.cpp ein echtes Kochvideo importieren – erst das zeigt, ob
  Modell und Schema zusammen gute Rezepte liefern. Benjamin im PR darum bitten. (04.12.2026)

- **YouTube-Beschreibung ohne Schlüssel unzuverlässig:** Ohne `YOUTUBE_API_KEY` liest der Server die Beschreibung aus
  der öffentlichen Seite. Laut einem Bericht aus dem Discourse-Forum (November 2025) bekommen Server von YouTube teils
  nur ein Gerüst der Seite mit allgemeinem Text, aus EU-Rechenzentren kommt oft erst die Cookie-Abfrage. Der Server
  nimmt dann keine Beschreibung (kein Raten aus allgemeinem Text) – die App bittet um die Caption. Den Aufbau echter
  Seiten (YouTube, Instagram) konnte die Nachtschicht nicht prüfen: Die Cloud-Sitzung erreicht diese Seiten nicht, die
  Tests bauen sie nach. Benjamin bitte einmal mit dem Server auf dem Laptop einen YouTube-Link mit Rezept in der
  Beschreibung importieren; für Weg (b) einen kostenlosen Schlüssel anlegen (`docs/SERVER-HOSTING.md`). (03.12.2026)
- **Nutzungsbedingungen von YouTube:** Sie erlauben automatisierten Zugriff auf die Website nur eingeschränkt; der
  offizielle Weg ist die YouTube Data API (`YOUTUBE_API_KEY`). Mit Schlüssel lädt der Server die Seite gar nicht erst.
  Vor dem Start für andere den Schlüssel einrichten und die API-Bedingungen (Developer Policies) lesen – z. B. zur
  Anzeige von Inhalten und zum Speichern von Daten aus der API. (03.12.2026)

- **Teilen-Ziel in der App:** Damit FoodTracker im „Teilen“-Menü von Instagram und TikTok erscheint, braucht die App
  eine Share Extension (iOS) bzw. einen Intent-Filter (Android) – in Expo Go nicht möglich, erst mit einem eigenen
  Build (z. B. Config-Plugin wie `expo-share-intent`; Doku zur Expo-Version lesen). Der Import-Bildschirm nimmt den Link
  schon als Parameter (`/recipe/import?url=…&text=…`), wie beim Teilen an die installierte Web-App auf Android (Web Share
  Target, seit 03.12.). Safari auf dem iPhone kennt kein Web Share Target – dort bleibt „Link kopieren“ und „📋
  Einfügen“. (03.12.2026)
- **Videos vom iPhone im Browser:** iPhone-Videos sind oft HEVC (H.265); Chrome unter Windows spielt das nur mit
  Hardware-Unterstützung, sonst meldet der Import „Dieses Video kann der Browser nicht abspielen“. Mit dem Hochladen
  des Videos (9.4 Teil 3) wertet der Server mit ffmpeg aus – dann spielt das keine Rolle mehr. (03.12.2026)
- **expo-image-picker im Browser:** gibt die Videodauer in Sekunden statt Millisekunden zurück (reicht
  `HTMLVideoElement.duration` durch); die App rechnet um (`lib/videoImport.ts`, `pickedDurationMs`). Bei einem
  Expo-Update prüfen, ob das behoben ist, sonst würde die App die Dauer tausendfach nehmen – der Test in
  `videoImport.test.ts` hält nur die Umrechnung fest. (03.12.2026)
- **Video-Auswahl auf dem iPhone prüfen:** Laut Expo-Doku braucht iOS für Videos mit den Standard-Einstellungen
  (`allowsEditing: false`, Passthrough) die Berechtigung für die Mediathek, sonst fragt es erst nach der Auswahl. Die
  App fragt seit 03.12. vorher (`requestMediaLibraryPermissionsAsync`, nur iOS). Ungeprüft am Gerät: Benjamin bitte
  einmal in Expo Go ein Reel aus der Mediathek wählen – erscheint „✓ … 6 Bilder aus dem Video“? (03.12.2026)
- **Video-Import unter Windows ungeprüft:** ffmpeg über `winget install Gyan.FFmpeg` und whisper.cpp unter Windows hat
  die Nachtschicht nicht ausprobiert (nur Linux, Tests und Docker). Prüfen, sobald die App das Video hochlädt: Zeigt die
  Startmeldung „Video-Import: an (ffmpeg …)“? Findet der Server ffmpeg auch, wenn `start-test.cmd` per Doppelklick
  startet (PATH nach winget)? Sonst `FFMPEG_PATH` in `server\.env`. Welche Windows-Dateien whisper.cpp unter „Releases“
  gerade anbietet, ließ sich aus der Cloud nicht sicher lesen. (04.12.2026)
- **Spracherkennung für den Server im Internet:** Bei Weg (b) gibt es keine Grafikkarte für Whisper. Die Weiterleitung
  (`npm run ollama:relay`) leitet bisher nur Ollama weiter; ein zweites Ziel für whisper.cpp auf dem Laptop (z. B.
  `POST /inference` an Port 8080, mit demselben Schlüssel) brächte das Gesprochene auch dorthin. (04.12.2026)
- **Ollama mit Ton:** Gemma 4 versteht laut Google auch Ton; Ollama konnte das im Frühjahr 2026 noch nicht zuverlässig
  (Hinweise auf eigene Patches). Kann Ollama Ton annehmen, ginge die Spracherkennung ohne eigenen Whisper-Server – dann
  als dritte Art in `ai/whisper.ts`. (04.12.2026)
- **Standbilder an Szenenwechseln:** Der Server nimmt Standbilder in gleichen Abständen. Texteinblendungen mit Zutaten
  stehen oft nur kurz im Bild; ffmpeg kann Szenenwechsel finden (`select='gt(scene,0.3)'`) – Bilder dort plus einige
  gleichmäßig verteilte träfen sie öfter. Erst mit echten Reels vergleichen. (04.12.2026)
- **Video-Upload am Handy ungeprüft:** `File.createUploadTask` (expo-file-system 58.0.16) lädt in Expo Go hoch – am
  iPhone und unter Android nicht ausprobiert, nur Typen, Bundles und der Browser. Benjamin bitte einmal ein Reel wählen
  und „Rezept erstellen“: Laufen die Prozent hoch, kommt danach „Standbilder aus dem Video …“? Falls das Hochladen am
  iPhone scheitert, die Meldung schicken. Die App nutzt die Sitzung im Vordergrund (berechenbarer im WLAN); wechselt man
  während des Hochladens die App, kann es abbrechen – mit `sessionType: "background"` liefe es weiter, das erst am
  Gerät vergleichen. (04.12.2026)
- **Video-Import im Hintergrund weiterlaufen lassen:** Verlässt man den Import-Bildschirm, bricht die App den Auftrag ab
  (sonst fragte niemand mehr nach, das Ergebnis verfiele nach 30 Minuten). Schöner wäre: weiter auswerten, das Rezept
  später als Hinweis anbieten (Auftrags-ID im Speicher, beim nächsten Start nachfragen). (04.12.2026)
- ✅ **Abbrechen während der KI-Antwort:** „Abbrechen“ beendet ffmpeg und Whisper sofort, eine laufende Anfrage an die KI
  aber nicht (`Ai.generate` kennt kein AbortSignal) – das Ergebnis wird nur verworfen. Bei Claude kostet die Anfrage
  trotzdem. (04.12.2026) Erledigt 19.12.2026: V0.3 Teil 5 – „Abbrechen“ trennt die Verbindung zu Claude, Ollama und auch
  Whisper (die Spracherkennung lief bis dahin ebenfalls weiter); abgebrochene Anfragen an Claude zählen geschätzt zum
  Monatsdeckel.

- ✅ **Speicherplatz je Konto begrenzen:** Ein Konto darf heute bis zu 3000 eigene Rezepte mit Foto (je bis rund 1,5 MB)
  und 2000 „Nur ich“-Fotos speichern – mehrere GB; Konten sind kostenlos (10 pro Stunde und Adresse). Bei Neon gratis
  (5 GB Fotos, 1 GB Datenbank) könnte so jemand den Speicher füllen. Vor dem Start für andere eine Grenze in Bytes je
  Konto (z. B. 200 MB Fotos) im Bildspeicher mitzählen und mit `413 sync_full` melden. (27.11.2026) Erledigt
  18.12.2026: 50 MB je Konto im Server (V0.3 Teil 1a, `PHOTO_QUOTA_MB`) – im Abgleich ohne das neue Foto statt `413
  sync_full`, bei Galerie und Teilen `413 storage_full`; die Anzeige in der App kam am selben Tag mit Teil 1b.
- ✅ **Fotos ohne Konto:** Fotos für die Galerie gehen auch ohne Konto (5 je Gerät und Rezept, Geräte-IDs frei erfindbar);
  seit 9.3 bremst nur noch die Grenze von 60 Uploads pro Stunde und Adresse. Für einen Server für andere überlegen,
  öffentliche Fotos und geteilte Rezepte nur mit Konto anzunehmen (Moderation und Löschen hängen dann an einem Konto).
  (27.11.2026) Erledigt 18.12.2026: öffentliche Fotos und geteilte Rezepte nur mit Konto, in der App (V0.3 Teil 2a)
  und im Server (Teil 2b, sonst `401 account_required`); Älteres ohne Konto lässt sich weiter löschen.
- **KI-Kosten für alle zusammen:** `AI_REQUESTS_PER_HOUR` bremst je Adresse und Konto. Eine Obergrenze für alle zusammen
  (z. B. pro Tag, `AI_REQUESTS_PER_DAY`) gegen eine überraschende Rechnung mit der Claude-API, dazu Kosten je Anfrage im
  Protokoll – gehört zu Punkt 9 („KI-Kosten im Server begrenzen“). (27.11.2026)
- **Rate-Limits nur im Speicher:** Zählt jede Instanz für sich und beginnt nach einem Neustart von vorn – bei Render
  gratis (eine Instanz, Neustart nach dem Schlafen) reicht das. Mit mehreren Instanzen die Zähler in die Datenbank
  legen. (27.11.2026)
- ✅ **Fotos für die Erkennung verkleinern:** „Mahlzeit fotografieren“ und „Kassenbon“ schicken das Foto mit Qualität 0,5,
  aber in voller Größe (bis rund 5 MB als Base64; Claude nimmt höchstens 5 MB je Bild und rechnet ohnehin auf etwa
  1600 px herunter). Vorher auf etwa 1600 px verkleinern (`expo-image-manipulator`, wie bei eigenen Fotos) – schneller,
  billiger, weniger Daten. (27.11.2026) Erledigt 18.12.2026: V0.3 Teil 3 – schon beim Laden verkleinert und als JPEG,
  Mahlzeit bis 1600, Kassenbon bis 2576 Pixel (so viel liest Claude seit Claude 4.7); Unlesbares geht nicht hinaus.

- **Datenbank vom Laptop zu Postgres umziehen:** Die Fotos zieht `npm run photos:copy` um, die Datenbank nichts. Wer vom
  Laptop (SQLite) zu einem Server mit Neon wechselt, beginnt mit einer leeren Datenbank: Konten müssen neu registriert
  werden (danach laden die Geräte Tagebuch, Plan, Rezepte und Fotos von selbst hoch, „Kennung der Datenbank“), Community,
  Galerie und Sterne bleiben auf dem Laptop. Steht seit 27.11. so in `SERVER-HOSTING.md` („Wechsel und Umzug“); falls
  Benjamin umziehen will, ohne neu zu registrieren: ein `npm run db:copy` (SQLite → Postgres mit denselben Tabellen und
  der Kennung). (27.11.2026)
- **KI-Aufträge ohne Tunnel:** Bei „KI vom Laptop“ (`SERVER-HOSTING.md`) ändert der Quick Tunnel bei jedem Start seine
  Adresse (dann `OLLAMA_URL` bei Render neu eintragen), und Cloudflare bricht nach 125 Sekunden ohne Antwort ab. Robuster:
  Der Laptop holt sich KI-Aufträge selbst beim Server ab (ausgehende Verbindung mit Schlüssel, wie ein Arbeiter) und
  schickt das Ergebnis zurück – keine Adresse, kein Tunnel, keine Zeitgrenze. Passt zu den Hintergrundaufträgen mit
  Statusabfrage, die der Video-Import (9.4) ohnehin braucht. (27.11.2026)
- **„Passwort vergessen?“ auf Render gratis:** Render sperrt dort die Mail-Ports 25, 465 und 587, Gmail geht nicht.
  `SERVER-HOSTING.md` nennt Port 2525 (z. B. Brevo) – ungeprüft, und der Server verlangt dort STARTTLS (`requireTLS`).
  Sicherer Ausweg: Versand über die HTTP-Schnittstelle eines Mail-Dienstes als zweite Art von `Mailer`. (27.11.2026)
- ✅ **KI-Fehlertexte nennen den Laptop:** „Läuft Ollama auf dem Server-Rechner?“ (`errors.ai_unavailable`) und „Anleitung
  im README“ (`errors.ai_not_configured`) passen für Tester:innen eines Servers im Internet nicht. Vor 9.5 allgemeiner
  formulieren (fünf Sprachen), z. B. „Die KI ist gerade nicht erreichbar. Bitte später noch einmal versuchen.“
  (27.11.2026) Erledigt 08.12.2026: allgemein in fünf Sprachen, auch ohne „lokale KI“, Modell und ffmpeg; den Grund schreibt der Server ins Serverfenster (Aufgabe 12).
- **Wege aus `SERVER-HOSTING.md` mit echten Diensten ungeprüft:** Weiterleitung, Schlüssel und Dev-Login-Sperre sind mit
  Tests und einem nachgebauten Ollama geprüft; Cloudflare Tunnel, Tailscale Funnel, Render und Neon selbst erst, wenn
  Benjamin dort einrichtet (9.5). Dabei prüfen: Sieht das Rate-Limit hinter Render und Tailscale Funnel die echten
  Adressen (`TRUST_PROXY=cloudflare` bzw. `1` – steht kein „Hinweis: … TRUST_PROXY“ im Log, passt es)? Leiten Render
  und der Quick Tunnel http selbst auf https um (sonst macht es der Server)? Kommt der Host-Header beim Quick Tunnel
  als `….trycloudflare.com` an (sonst lehnt der Server http mit 403 ab, statt umzuleiten)? Kommt `X-Forwarded-Proto`
  über den Tunnel als `https` an (laut Cloudflare-Doku die Art der Besucher:innen, laut einem Bericht in cloudflared-Issue
  1245 auch über einen Tunnel; käme `http`, lehnte der Server alles außer Abfragen mit `https_required` ab)? Kommen KI-Antworten über den
  Tunnel unter 125 Sekunden? Stimmen die Namen der Felder bei Render und Neon noch? (27.11.2026)
- **Objektspeicher mit echtem Anbieter ungeprüft:** Geprüft gegen den Nachbau in den Tests, gegen moto (prüft Signaturen
  wie AWS) und im Container – mit Neon, R2, Backblaze oder Supabase selbst erst, wenn Benjamin dort einen Bucket anlegt
  (9.5). Weicht ein Anbieter ab, zeigt es die Probe beim Start mit seinem Fehlercode. (27.11.2026)
- **Fotos laufen über den Server:** Jedes Foto, das die App anzeigt, holt der Server einmal aus dem Bucket (danach
  speichern App und Browser es lange zwischen). Bei Neon zählt das zum gemeinsamen Datentransfer von 5 GB im Monat. Wird
  es eng: R2 (Abruf kostenlos) oder vorab signierte Adressen direkt zum Bucket – dann aber mit Ablaufzeit statt festem
  Pfad, auch für „Nur ich“-Fotos. (27.11.2026)

- ✅ **`CF-Connecting-IP` mit `TRUST_PROXY=1`:** `clientIp` (`http/rateLimit.ts`) traut zuerst diesem Header. Steht kein
  Cloudflare vor dem Server (Cloudflare Tunnel setzt ihn selbst), kann jede:r ihn mitschicken und so das Rate-Limit pro
  IP-Adresse umgehen; das pro E-Mail-Adresse bleibt. Für 9.3 „Sicherheit“: z. B. `TRUST_PROXY=cloudflare` (nur dieser
  Header) getrennt von `TRUST_PROXY=1` (nur der letzte Eintrag in `X-Forwarded-For`). (27.11.2026) Erledigt 27.11.2026
  mit 9.3 Teil 4: genau so (`http/proxy.ts`), dazu eine Zahl n für mehrere Proxys; `SERVER-HOSTING.md` nennt jetzt
  `TRUST_PROXY=cloudflare` für Weg (a) und Render.
- ✅ **`OLLAMA_URL` in Warnungen:** Scheitert eine Anfrage an Ollama, schreibt der Server „Ollama unter <OLLAMA_URL> nicht
  erreichbar“ ins Protokoll (`ai/ollama.ts`, `ai/provider.ts`). Steht in der Adresse ein Schlüssel (Weiterleitung an
  Ollama auf dem Laptop, 9.3), landete er im Protokoll des Hosters. Die Startmeldung kürzt die Adresse schon
  (`displayUrl` in `startInfo.ts`); in 9.3 „Sicherheit“ auch dort. (27.11.2026) Erledigt 27.11.2026 mit 9.3 Teil 3: Der
  Schlüssel steht in `OLLAMA_API_KEY` und geht im Header mit; eine `OLLAMA_URL` mit Zugangsdaten lässt den Server nicht
  starten (fetch schickte sie ohnehin nicht), alle Meldungen zeigen die Adresse ohne Pfad und Parameter (`src/urls.ts`).
- **ffmpeg im Docker-Image (für 9.4):** Der Import hochgeladener Videos braucht ffmpeg – dann im Dockerfile
  `apt-get install --no-install-recommends ffmpeg` (das Image wird deutlich größer) und `npm run docker:smoke` um einen
  Import mit Testvideo ergänzen. (27.11.2026)
- **Docker in der Cloud-Sitzung:** Der Docker-Dienst läuft nicht von selbst (`nohup dockerd &` startet ihn). npm braucht
  im Build den Proxy samt dessen Zertifikat: einmal ein lokales `node:26-slim` bauen, das das Zertifikat mitbringt
  (`FROM node:26-slim`, Zertifikat kopieren, `NODE_EXTRA_CA_CERTS`), dann
  `DOCKER_BUILD_FLAGS="--network host --build-arg HTTPS_PROXY=$HTTPS_PROXY" npm run docker:smoke`. Das Dockerfile
  bleibt dafür unverändert. (27.11.2026) Nachtrag 04.12.2026: Docker Hub antwortet
  aus der Cloud-Sitzung oft mit 429 (zu viele Abrufe) – dann das Basis-Image vom Spiegel holen (`docker pull
  mirror.gcr.io/library/node:26-slim`, daraus das lokale `node:26-slim` mit Zertifikat bauen). `apt-get` im Build
  erreicht `deb.debian.org` direkt.
- **Anmeldung gilt je Server-Adresse:** Wer zwischen zwei Adressen desselben Servers wechselt (Laptop im WLAN und über
  Cloudflare Tunnel), wird abgemeldet und meldet sich neu an; ohne Konto gilt unter der eingetragenen Adresse eine
  eigene Geräte-ID (die Sicherung des Tagebuchs liegt dann zweimal auf dem Server). Bewusst so: Ein Server kann nicht
  beweisen, dass er derselbe ist (die Kennung der Datenbank kann jeder abfragen), und Token bzw. Geräte-ID sollen nie an
  einen fremden gehen. Falls es stört: Sitzungen je Adresse merken, statt abzumelden. Mit einem Quick Tunnel (neue
  Adresse bei jedem Start, `SERVER-HOSTING.md`) heißt das: nach jedem Neustart des Tunnels neu anmelden. (27.11.2026)
- ✅ **Was nur der alte Server kennt:** Nach einem Wechsel des Servers zeigen geteilte Rezepte (Community-ID), öffentliche
  Fotos der Galerie und Sterne noch auf den alten; mit Konto kommen eigene Rezepte und Fotos beim Abgleich mit,
  Community, Galerie und Sterne nicht (die liegen in den Tabellen des alten Servers). Beim Umzug deshalb Datenbank und
  `data/photos/` mitnehmen – für `SERVER-HOSTING.md` (9.3). (27.11.2026) Erledigt 27.11.2026: steht so in
  `SERVER-HOSTING.md` unter „Wechsel und Umzug“.
- ✅ **Ältere Sicherung einspielen:** Behält die Kennung der Datenbank, die Revisionen gehen aber zurück – Geräten, die
  schon weiter waren, fehlte dann ein Teil. Deshalb nach dem Einspielen die Kennung löschen (`DELETE FROM storage_meta
  WHERE key = 'database_id'`, steht im README unter „Datenbank“); in `SERVER-HOSTING.md` aufnehmen (9.3). (27.11.2026)
  Erledigt 27.11.2026: in `SERVER-HOSTING.md` unter „Sichern“.
- **„Bald verfügbar“ kennt die Server-Adresse nicht:** In der Web-Version ohne Server sagen die Hinweise „kommt bald“,
  obwohl man jetzt unter 👤 Profil → Server einen eintragen kann. Für Tester passt das (sie bekommen eine Web-Version mit
  fester Adresse); falls nötig, im Hinweis auf Profil → Server verweisen. (27.11.2026)
- **Server-Seite in Expo Go ungeprüft:** Tastatur für Adressen, „Prüfen und verwenden“ und der Wechsel sind im Browser
  geprüft (`npm run web:account` mit zweitem Test-Server), die Bundles für iOS und Android bauen – auf iPhone und Android
  selbst nicht. Benjamin im PR gebeten. (27.11.2026)
- ✅ **Pages-Version mit Server:** Setzt Benjamin die Repository-Variable `FOODTRACKER_API_URL`, baut der Pages-Workflow
  mit Server – dann verlangt `npm run web:pages` auch Teil B der Datenschutzerklärung ohne Platzhalter und bricht sonst
  ab (gewollt). Vorher Teil B ausfüllen und `CORS_ORIGINS=https://bennitut.github.io` am Server setzen (9.3).
  (27.11.2026) – erledigt 18.12.2026: Teil B ist ohne Platzhalter (Schluss von V0.2), `CORS_ORIGINS` steht im
  Docker-Image; seit dem Kontaktformular im Impressum ist die Variable Pflicht – anlegen muss sie Benjamin bzw. Claude
  im Chat (steht im PR).
- ✅ **Neuere App, älterer Server:** Kennt der Server eine Art des Abgleichs nicht (z. B. `photos` mit einem noch laufenden
  älteren Server-Fenster), lehnt er die ganze Anfrage mit 400 ab (`UserDataSyncBody` ist `strict`) – dann gleicht gar
  nichts ab, die App versucht es jede Minute. Nur den Server nachsichtig zu machen, reicht nicht: Die App zählt eine Art
  ohne Antwort als „nicht abgeglichen“ und finge sofort wieder an (`syncedWith` bliebe falsch). Vor dem Server im
  Internet (9.3) beides zusammen: Server übergeht unbekannte Arten, die App merkt sich je Sitzung, welche Arten der
  Server kennt, und wartet bei den anderen. Bis dahin: Server-Fenster schließen, bevor `start-test.cmd` neu startet.
  (27.11.2026) Erledigt 03.12.2026 mit 9.3 Teil 6: genau so, dazu kommt die App auch mit den Servern bis 03.12.2026 zurecht,
  die mit 400 ablehnen (sie liest die unbekannten Arten aus der Ablehnung); Hinweis im Profil, was auf dem Gerät bleibt.
- **Abgelehnter Inhalt einer Art bremst alle:** Lehnt der Server Einträge einer Art ab, die er kennt (400, z. B. wenn eine
  neuere App ein Feld anders füllt, als ein älterer Server prüft), scheitert weiter die ganze Anfrage, und die App
  versucht es jede Minute. Für dieselbe Fassung verhindert das `acceptable()` in `lib/dataSync.ts` (schickt nur, was der
  Server annimmt). Falls es bei gemischten Fassungen vorkommt: wie bei unbekannten Arten die betroffene Art aus dem Pfad
  der Ablehnung (`kinds.<Art>.…`) lesen, nur sie warten lassen und im Profil nennen. (03.12.2026)
- **Privates Foto der Galerie nur am aufnehmenden Gerät öffentlich machen:** Auf anderen Geräten des Kontos liegt nur der
  Pfad, `POST /api/recipes/:id/photos` will eine data-URI – deshalb fehlt dort „Öffentlich machen“. Lösung: Der Server
  nimmt auch den Pfad eines eigenen Fotos (Eintrag `photos` des Kontos mit diesem Schlüssel) und legt eine Kopie in die
  Galerie. (27.11.2026)
- **Admin löscht ein öffentliches Foto:** Der Eintrag `photos` des Kontos zeigt dann noch auf die gelöschte Datei – auf
  den anderen Geräten bleibt ein leeres Bild (auf dem aufnehmenden das Foto), bis man es dort löscht. Beim Löschen durch
  einen Admin auch die Einträge der Konten anpassen oder in der App fehlende Galerie-Fotos ausblenden. (27.11.2026)
- ✅ **Test der Meldungen manchmal rot:** „übernimmt beim Anmelden Fotos, Sterne und Meldungen des Geräts“ schlug
  zufällig fehl – zwei Meldungen in derselben Millisekunde hatten denselben Zeitpunkt, dann entschied die zufällige ID.
  (27.11.2026) Erledigt 27.11.2026: `server/src/storage/clock.ts` vergibt streng steigende Zeitpunkte für neue Zeilen.
- ✅ **Häkchen der Einkaufsliste im Browser ohne Zustand:** react-native-web 0.21 übergeht `accessibilityState`; die
  Zeilen hatten kein `aria-checked`, Screenreader sagten nie „angehakt“. (27.11.2026) Erledigt 27.11.2026 mit
  `aria-checked` bzw. `aria-expanded` in `shopping.tsx`.
- **Vorschaubilder importierter Rezepte werden nicht verkleinert:** Eigene Fotos verkleinert die App beim Aufnehmen
  auf 800 px (rund 100 KB), das Vorschaubild eines Imports kommt vom Server, wie es ist (bis rund 450 KB, `ai/tasks.ts`),
  und geht so auch in den Abgleich. Beim Speichern des Imports wie ein Foto verkleinern (`expo-image-manipulator`, schon
  in der App) – spart Speicher auf dem Gerät und im Bildspeicher. GIF-Vorschaubilder nimmt der Bildspeicher nicht an
  (sie bleiben nur auf dem Gerät). (27.11.2026)
- ✅ **Server-Umzug auf eine leere Datenbank und Fotos eigener Rezepte:** Gleicht nach einem Umzug ohne Datenbank (oder
  mit „Neuer Server, alte Abgleich-Marken“ gelöst) zuerst ein Gerät ab, das ein Rezept nur mit Pfad kennt, speichert
  der neue Server es ohne Foto (der Pfad zeigt ins Leere); das Gerät mit dem Foto hat dieselbe Fassung und schickt es
  nicht noch einmal. Beim Umzug Datenbank und `data/photos/` mitnehmen (steht für `SERVER-HOSTING.md` an); sonst
  könnte der Server bei gleichem Zeitpunkt eine Fassung mit Foto der ohne vorziehen. (27.11.2026) Erledigt 27.11.2026 mit
  9.2 Teil 7: Bei gleichem Zeitpunkt nimmt der Server die Fassung mit dem Foto selbst, wenn die gespeicherte keins hat
  (`incomingWinsTie` in `storage/sync.ts`, für eigene Rezepte und private Fotos der Galerie, nie gegen eine
  Löschmarke); ein App-Test spielt den Umzug mit dem Gerät nur mit Pfad zuerst durch.
- **Bilddateien werden in der Transaktion geschrieben:** Beim Abgleich eigener Rezepte legt `prepare` das Foto
  innerhalb der Transaktion in den Bildspeicher (bei SQLite warten andere Schreibende so lange). Mit dem Ordner
  `data/photos/` sind das Millisekunden; mit einem Objektspeicher (9.3, Anfrage übers Netz) die Fotos vorher außerhalb
  der Transaktion hochladen und nur noch den Schlüssel eintragen. (27.11.2026)
- **Fotos eigener Rezepte sind über ihren Pfad ohne Anmeldung abrufbar:** wie die Galerie – der Schlüssel ist eine
  zufällige UUID, den Pfad bekommt nur das Konto (Datenschutz B7 sagt es so). Strenger wäre, private Fotos nur mit
  Sitzungstoken auszuliefern (in der App `Image` mit `headers`, im Browser über `fetch` und eine Blob-Adresse). (27.11.2026)
- ✅ **Chips melden ihren Zustand im Browser nicht:** `Chip` in `components/ui.tsx` nutzt `accessibilityState={{ selected,
  disabled }}` – im Browser wirkungslos (siehe oben). Auf `aria-selected`/`aria-disabled` umstellen und danach alle
  Rauchtests laufen lassen (Playwright behandelt `aria-disabled` als „nicht anklickbar“). (27.11.2026) Erledigt 08.12.2026: `aria-pressed` im Browser, `aria-selected`/`aria-disabled` in der App; `aria-disabled` setzt Pressable im Browser schon selbst. Rauch-, Ende-zu-Ende- und Konto-Test grün (Aufgabe 12).
- **Vorrat auf zwei Geräten ohne Verbindung:** Je Vorratsposten gilt die zuletzt geänderte Menge. Kocht man auf zwei
  Geräten offline aus demselben Posten, fehlt danach ein Abzug (bzw. ein Nachzählen geht verloren). Für eine Person mit
  einem Handy selten; falls nötig, Abzüge als Buchungen (je Buchung ein Eintrag) statt des Stands abgleichen. (27.11.2026)
- **Sprache und Region gelten mit Konto auf allen Geräten:** Sie stehen in den Einstellungen und werden mit abgeglichen
  (stellt man am iPhone zum Testen Englisch ein, ist auch der Laptop danach englisch). Falls Benjamin das pro Gerät will:
  `language` und `region` in `recordsOf` weglassen und beim Übernehmen behalten. (27.11.2026)
- ✅ **Textfelder zeigen nach einem Abgleich den alten Text:** Wünsche im Plan und Anzeigename im Profil sind
  unkontrollierte Felder (`defaultValue`); kommt ein neuer Wert von einem anderen Gerät, steht im offenen Feld bis zum
  nächsten Öffnen der alte – tippt man dann weiter, gilt wieder der alte Text plus Eingabe. Kontrolliert machen oder mit
  `key` neu aufbauen, wenn der Wert von außen kommt. (27.11.2026) Erledigt 09.12.2026: kontrolliertes Feld
  `SyncedInput`, Ende-zu-Ende-Test mit zwei Browsern (Aufgabe 13).
- **Bestellungen werden nicht abgeglichen:** `orders` (Demo-Lieferdienst) bleiben auf dem Gerät; was eine Bestellung in
  den Vorrat bucht, gleicht der Vorrat ab, und „in den Vorrat gebucht“ verhindert doppeltes Buchen auch auf anderen
  Geräten. Mit einem echten Lieferdienst neu ansehen. (27.11.2026)
- **Löschmarken des Vorrats wachsen:** Jeder aufgebrauchte Vorratsposten bleibt als Löschmarke (auf dem Server und im
  Abgleich-Stand der App, je etwa 40 Byte) – im Jahr einige Hundert. Bei Bedarf Löschmarken nach einigen Monaten
  aufräumen (Server: nur, wenn kein Gerät mehr so weit zurückliegt). Häkchen alter Pläne räumen Server und App schon
  auf. (27.11.2026)

- ✅ **Web-Version hosten:** entschieden 23.11.2026, erledigt 24.11.2026: GitHub Pages unter
  `https://bennitut.github.io/Bennitut/` mit Unterpfad, Manifest-Pfaden, `404.html` und dem Tester-Link in `clips.md`
  vorbereitet. (23.11.2026)
- ✅ **Abgehakte Einkäufe landen nicht im Vorrat:** Nur gelieferte Bestellungen und Kassenbons (beides braucht den
  Server) buchten in den Vorrat. Erledigt 24.11.2026 mit dem Knopf „Abgehaktes in den Vorrat“ (Vorrang oben). In der Web-Version bleibt der Vorrat deshalb leer, solange man nicht alles von Hand
  einträgt, und „Gegessen“ zieht nichts ab – der Kreislauf Einkauf → Vorrat → Kochen bricht ab. Der Test „Einkaufen
  und Kochen“ zeigt, dass die Mengen aufgehen, wenn man Packungen × Packungsgröße bucht. Benjamin hat am 24.11.2026
  Variante (b) gewählt (Knopf unter der Einkaufsliste) – steht jetzt als Vorrang oben. (24.11.2026)
- ✅ **Neuplanen und Fixieren testbar machen:** erledigt 24.11.2026 – `prepareReplan()` in `lib/replan.ts`
  (Startdatum, behaltene Wochen, fixierte Gerichte), 7 Tests plus einer mit dem echten Planer. Dabei zwei Fehler
  behoben: Tauschen in der ersten Woche an einem späteren Tag ließ den Plan heute beginnen (Rezept landete Tage zu
  spät, Fixierungen, Gegessenes und Abgehaktes gingen verloren); „Neu planen“ an einem späteren Tag ließ fixierte
  Gerichte fallen. (24.11.2026)
- ✅ **Rezepttexte je Sprache testbar machen:** erledigt 24.11.2026 – `localizeRecipe`, `needsTranslation` und die
  bisher im Store eingebaute Logik für gespeicherte Übersetzungen und verbesserte Texte (`withStoredTexts`) stehen in
  `lib/recipeText.ts` (ohne Store und native Module); 8 Tests, u. a. Fallback auf Englisch, wann „Übersetzen“
  erscheint, verbesserter Text vor der Übersetzung und alle Katalogrezepte in fünf Sprachen. Kein Fehler gefunden.
  (24.11.2026)
- ✅ **Fotos mit Fleisch oder Fisch bei vegetarischen und veganen Rezepten:** erledigt 24.11.2026 – beim Prüfen des
  Rezept-Details zeigten die Ofenkartoffeln mit Kräuterquark ein Ribeye-Steak. Die Titel aller 107 Fotos vegetarischer
  und veganer Rezepte an der Quelle geprüft; neun nennen Fleisch oder Fisch und sind entfernt (Burrito-Bowl, Gebratener
  Reis mit Ei, Ofenkartoffeln, Kürbisrisotto, Quesadillas, Reis-Congee, Rotes Kürbis-Curry, Calzone, Palak mit
  Halloumi). Jetzt haben 184 von 236 Rezepten ein Foto; der Server-Test verlangt mindestens 180. (24.11.2026)
- ✅ **Fotos, die vielleicht nicht passen:** Bei der Linsen-Bolognese, den vegetarischen Enchiladas, Mapo Tofu und Nasi
  Goreng mit Tempeh nannte der Titel kein Fleisch, die Gerichte enthalten es aber oft. Erledigt 24.11.2026: Benjamin hat
  sie angesehen und entfernen lassen. Ersetzt nur, wo die Quelle ausdrücklich die vegetarische Variante nennt und weder
  Fleisch noch Fisch (alle Wikimedia Commons): Mapo Tofu („Vegan mapo tofu“), Enchiladas („Corn and bean enchiladas“),
  Linsen-Bolognese („Nudeln mit Tomatensauce, roten Linsen“, Kategorie „Vegan food“). Nasi Goreng bleibt beim
  Platzhalter (einziger Fund „Vegetarian Nasi Goreng“ mit Spiegelei, das Rezept ist vegan). Zusätzlich Schlagwörter und
  Beschreibungen aller 98 Fotos vegetarischer und veganer Rezepte geprüft: entfernt Kartoffel-Lauch-Suppe („bacon“),
  Kartoffel-Spinat-Frittata („ham“), Erbsensuppe (mit Schinkenknochen gekocht) und Kürbis-Kokos-Suppe (mit Fischsauce);
  Pancakes und Tofu-Gemüse-Pfanne gibt es bei Flickr nicht mehr. Acht Videos ersetzt (Titel nannten u. a. Huhn,
  Garnelen, Hackfleisch; dazu Erbsensuppe „nach Bundeswehr Art“ und „authentisches“ Mapo Tofu), ein Server-Test prüft
  die Titel. Jetzt 177 Fotos (Test: mindestens 175). Pescetarische Rezepte auf Fleisch gegengeprüft: unauffällig.
  (24.11.2026)
- ✅ **Promo-Clips und das entfernte Kürbisrisotto-Foto:** erledigt 24.11.2026 – Bild für Bild geprüft: Das Foto ist in
  keinem Clip zu sehen, neu aufnehmen war nicht nötig. Vom Plan zeigen die Clips nur Montag und das Frühstück am Dienstag
  (Rösti, Krautfleckerl, Mujaddara, Çılbır), dazu das Rösti-Rezept, „Heute“ und die Einkaufsliste (ohne Rezeptfotos).
  Geladen wurde es nur, weil die Plan-Ansicht die Fotos der ganzen Woche lädt; deshalb steht es bis zum nächsten
  Aufnehmen noch in `bildnachweise.md` (dort lieber zu viele als zu wenige). Auch das Foto von Nasi Goreng mit Tempeh
  (siehe oben) ist in keinem Clip zu sehen. (24.11.2026)
- ✅ **„Entdecken“ lädt alle Katalogfotos auf einmal:** erledigt 24.11.2026 – „Entdecken“ und der Tausch-Dialog im Plan
  (ohne Einschränkungen fast 190 passende Rezepte) zeigen zuerst 30 Rezepte und „Mehr anzeigen (30 von 236)“ für je 30
  weitere; die Suche läuft weiter über den ganzen Katalog. Logik in `lib/recipeLists.ts` mit 6 Tests, der Web-Rauchtest
  prüft beide Listen (vorher lud „Entdecken“ 176 Fotos auf einmal, jetzt 20). Eine virtualisierte Liste (FlatList) hätte
  geheißen, den ganzen Bildschirm umzubauen. Langfristig helfen selbst ausgelieferte Fotos (siehe Datenschutz).
  (24.11.2026)
- ✅ **Kein Platzhalter für Rezepte ohne Foto im Plan, unter „Heute“ und im Tausch-Dialog:** Dort stand gar kein Bild,
  der Name rückte nach links und die Zeilen standen versetzt (z. B. Mujaddara). Erledigt 24.11.2026: neue Komponente
  `components/RecipeThumb.tsx` (🍽️ auf grauem Grund, 64 × 36) an allen vier Stellen, auch in „Entdecken“; im Browser mit
  einem vegetarischen Plan geprüft. Die Promo-Clips neu aufzunehmen steht als eigener Punkt unten. (24.11.2026)
- ✅ **Promo-Clips 1 und 3 neu aufnehmen:** Dort stand Mujaddara noch ohne Platzhalter (Zeile versetzt). (24.11.2026)
  Erledigt 24.11.2026: alle drei Clips neu aufgenommen und Bild für Bild geprüft (Mujaddara mit Platzhalter, keines der
  entfernten Fotos). Clip 2 zeigt jetzt auch „Gekauft? Ein Tipp – ab in den Vorrat“ (Knopf, Vorrat mit Haltbarkeit,
  „🧺 im Vorrat“ in der Liste) und ist 23 s lang; „Liefern lassen“ zeigt dabei „Bald verfügbar“. `bildnachweise.md`
  ohne Frittata, Kürbisrisotto und Nasi Goreng, `clips.md` mit neuen Texten zu Clip 2.
- ✅ **`start-test.cmd` holt den neuesten Stand selbst:** erledigt 24.11.2026 (Commit ac6a7b2 von Claude aus dem
  Chat, Benjamins Wunsch): `git pull --ff-only` in einem Klammerblock, danach startet die Datei frisch mit
  `--ohne-pull`; scheitert der Pull an lokalen Änderungen (npm und Expo ändern auf Benjamins Laptop `package.json`,
  `package-lock.json` und `tsconfig.json`), legt sie diese mit `git stash` beiseite und versucht es noch einmal (Commit
  870bdc5). Nicht zurückbauen und den Schalter `--ohne-pull` genau so schreiben – Benjamins
  Desktop-Verknüpfung erkennt daran, dass die Datei schon selbst aktualisiert. Wer Batch-Dateien ändert: `git pull` kann
  die laufende Datei ersetzen, deshalb gehört alles, was danach noch laufen muss, in den Klammerblock. Zum Testen reicht
  jetzt ein Doppelklick auf `start-test.cmd` (oder eine Verknüpfung darauf), kein `git pull` von Hand. (24.11.2026)
- **Ollama mit echtem Modell nicht geprüft:** In der Cloud-Sitzung läuft kein Ollama mit `gemma4:e4b` (9,4 GB, braucht
  eine Grafikkarte). Anfrage und Antwort folgen der Ollama-Doku (`/api/chat`, `format` als JSON-Schema, `think: false`)
  und sind mit nachgebautem `fetch` und einem nachgebauten Ollama-Server getestet. Offen: wie gut `gemma4:e4b` die
  Schemas trifft (vor allem den Kassenbon mit dem ganzen Zutatenkatalog) und wie lange es auf 8 GB Grafikspeicher
  braucht. Bei „Die KI-Antwort konnte nicht gelesen werden“ steht die Ursache im Server-Fenster; Benjamin um die Zeile
  bitten. Ideen, falls es hakt: `OLLAMA_NUM_CTX` senken, `qwen3-vl:8b` probieren, Katalog im Prompt kürzen. (24.11.2026)
- **Server im Internet für echte Tester:** Seit Benjamins Wunsch vom 24.11.2026 (23:22 Uhr) Vorrang 1 (oben), mit
  Konten, dauerhafter Speicherung und Reel-Import. Was damals notiert wurde und dort mitzudenken ist: HTTPS, dauerhafter
  Speicher (auf kostenlosen Cloud-Diensten gehen Dateien unter `server/data/` beim Neustart verloren), `CORS_ORIGINS` mit
  der Pages-Adresse, `EXPO_PUBLIC_API_URL` beim Bauen der Web-Version, `ALLOW_DEV_LOGIN` aus. KI über Claude (kostet)
  oder eine Weiterleitung an Ollama auf dem Laptop – dazu Punkt 9 (Kosten begrenzen), die Einwilligung und Teil B der
  Datenschutzerklärung. (24.11.2026)
- **Android in Expo Go ohne Gerät nicht prüfbar:** Manifest und Entwicklungs-Bundle für Android entstehen mit SDK 58
  fehlerfrei; Android-spezifisch im Code sind nur der Schatten (`elevation`) und die Google-Client-ID, die
  Android-Einstellungen in `app.json` (Symbole, `predictiveBackGestureEnabled`, Paketname) wirken in Expo Go nicht.
  Läuft die App auf Benjamins Android-Gerät trotzdem nicht, braucht es die genaue Fehlermeldung (im PR gefragt).
  Häufige Ursachen ohne Fehler im Code: Expo Go nicht aktuell, Handy in einem anderen WLAN, die Windows-Firewall
  blockiert Port 8081 (Ausweg `npx expo start --tunnel`, dann aber ohne Server-Funktionen). (24.11.2026)
- ✅ **Löschen geht in der Web-Version nicht:** `Alert.alert` ist in react-native-web eine leere Funktion. „Löschen“ bei
  eigenen Rezepten und eigenen Fotos zeigt im Browser deshalb keine Abfrage und löscht nichts (ebenso die Abfragen im
  Admin-Bereich, der ohne Server aber nicht erreichbar ist). Vorschlag: eine kleine Funktion `confirm()` in `lib/`, die
  im Browser `window.confirm` nimmt und in der App `Alert.alert`; im Web-Rauchtest ein eigenes Rezept anlegen und
  löschen. Klein und für Tester spürbar. Benjamin am 24.11.2026: nicht dringend, nicht vor Punkt 8 vorziehen. (24.11.2026)
  Erledigt 05.12.2026 mit Aufgabe 11: `confirmAction` (`lib/confirmDialog.ts`) fragt im Browser mit `window.confirm`, an
  allen vier Stellen; der Web-Rauchtest löscht ein eigenes Rezept.
- **Rechtstexte an zwei Stellen:** Die Entwürfe mit Erklärungen stehen in `docs/recht/`, die angezeigte Fassung in
  `app/src/legal/texte.ts`. Wer eines ändert, muss das andere nachziehen. Idee, falls das oft vorkommt: die App-Fassung
  beim Bauen aus den Markdown-Dateien erzeugen (Hinweise für Benjamin dort als Kommentare). (24.11.2026)
- ✅ **Datenschutzerklärung, „1. Verantwortlich“:** Dort stand wie im Impressum (Variante A) nur der Wohnort; Art. 13
  DSGVO verlangt Name und „Kontaktdaten“ – ob der Ort neben der E-Mail-Adresse genügt, war offen. (24.11.2026) Erledigt
  24.11.2026 mit Impressum Variante B: Dort steht jetzt dieselbe volle Anschrift wie im Impressum.
- **Pages-Workflow nach dem Mergen rot, bis das Impressum ausgefüllt ist:** gewollt – `npm run web:pages` bricht ab und
  listet die fehlenden Angaben im Protokoll; GitHub schickt dann eine Mail „workflow failed“. Nach dem Eintragen läuft
  er beim nächsten Push von selbst (oder „Re-run jobs“). (24.11.2026)
- ✅ **Anzeigename im Profil ohne Server ohne Wirkung:** Unter „Über dich“ steht „Wird angezeigt, wenn du Rezepte in der
  Community teilst.“ – der Name wird nur fürs Teilen und für öffentliche Fotos genutzt, beides gibt es ohne Server
  nicht. Ohne Server ausblenden oder den Hinweis anpassen. (24.11.2026) Erledigt 08.12.2026: ohne Server ausgeblendet, Rauchtest (Aufgabe 12).
- **„Bald verfügbar“ gibt es nur ohne Server-Adresse:** In Expo Go und mit `npx expo start` + Taste `w` kennt die App
  immer eine (der Rechner, Port 3000) und meldet ohne laufenden Server weiter „Keine Verbindung zum Server.“ – gewollt,
  beim Entwickeln soll ein fehlender Server auffallen. Den Offline-Modus der Web-Version sieht man lokal mit
  `npm run web:export` und `npx expo serve` (liefert `dist/` aus; Direktlinks wie `/plan` geben dort 404, also bei `/`
  anfangen). Ein Schalter wie `EXPO_PUBLIC_API_URL=off` für Expo Go wäre machbar, falls Benjamin das braucht. (24.11.2026)
- ✅ **Tab-Leiste auf Französisch abgeschnitten:** Bei 360 px Breite stehen dort „Aujour…“ und „Provisi…“ (Heute, Vorrat);
  auf Deutsch passt alles. Kürzere Beschriftungen oder etwas kleinere Schrift prüfen, auch auf Italienisch und Spanisch.
  (24.11.2026) Erledigt 08.12.2026: 58 statt 50 px für die Beschriftung, auf Französisch 10 px; Rauchtest bei 360 px in fünf Sprachen (Aufgabe 12). In Expo Go auf einem kleinen Android-Handy noch nicht gesehen.
- ✅ **Kontrast von Orange auf Hellorange:** `colors.warning` (#D9822B) hat auf `colors.accentTint` nur 2,6 : 1 und auf
  Weiß 2,9 : 1 (empfohlen ab 4,5 : 1), z. B. „⚠️ bald verbrauchen“ unter „Könnte schlecht werden“ und die
  Resthaltbarkeit im Vorrat. Der neue Hinweis „Bald verfügbar“ nimmt deshalb #A0561A (4,9 : 1). Bei Gelegenheit
  `colors.warning` für Text abdunkeln. (24.11.2026) Erledigt 08.12.2026: `colors.warning` = #A0561A, `warningText` entfällt, Test nach WCAG (Aufgabe 12).
- ✅ **Fotos verschwinden an der Quelle:** Zwei Flickr-Fotos gab es am 24.11.2026 nicht mehr (Pancakes, Tofu-Gemüse-Pfanne,
  jetzt Platzhalter). Dann zeigt die App ein leeres Bild, und der Link unter dem Foto führt ins Leere. Ab und zu prüfen
  (z. B. monatlich) oder die Fotos langfristig selbst ausliefern (siehe Datenschutz). Die Fotos der übrigen Rezepte
  gibt es noch (vier Wikimedia-Abfragen wurden gedrosselt). (24.11.2026) Erledigt 04.12.2026: Die App zeigt eigene
  Fassungen aus `app/assets/recipes/`; verschwindet ein Foto an der Quelle, bleibt es sichtbar, nur der Link unter dem
  Foto führt dann ins Leere.
- **Fotos und Videos aus der Cloud prüfen:** Openverse lieferte am 24.11.2026 keine Treffer (selbst für „tofu“),
  Wikimedia drosselt schnelle Abfragen (HTTP 429, ein paar Sekunden Pause hilft), Flickr-Bilder selbst sind gesperrt,
  Flickr-Seiten mit Titel, Beschreibung und Schlagwörtern aber lesbar. YouTube-Titel kommen über oEmbed; fünf Videos
  antworten dort mit 401 (Einbetten abgeschaltet, Vorschaubild vorhanden – der Link funktioniert). (24.11.2026)
  Nachtrag 04.12.: Flickr-Bilder waren aus der Cloud erreichbar (alle 133 in Größe „c“); Wikimedia liefert
  Vorschaubilder nur noch in festen Breiten (https://w.wiki/GHai, z. B. 500 und 960 px, sonst HTTP 400) und drosselt
  neu erzeugte mit HTTP 429 – nach ein paar Sekunden kommt dasselbe Bild aus dem Zwischenspeicher.
- ✅ **Server ohne CORS:** Der Server schickte keine CORS-Header; im Browser mit `npx expo start` (Taste `w`, Port 8081)
  scheiterten Anfragen an Port 3000 deshalb mit „Keine Verbindung zum Server.“ (Expo Go war nicht betroffen). (24.11.2026)
  Erledigt 24.11.2026 mit Vorrang 8.1: `hono/cors` für localhost, 127.0.0.1 und private Netze, weitere über
  `CORS_ORIGINS`.
- **Web-Export mit `EXPO_PUBLIC_API_URL`:** Metro übernimmt die Variable nur mit `npx expo export --clear`; ohne
  `--clear` kam am 24.11.2026 der zwischengespeicherte Stand ohne Server heraus (und umgekehrt). Der Pages-Workflow
  baut in einer frischen Umgebung und ist nicht betroffen. (24.11.2026)
- **Video bei der Calzone zeigt Cannelloni:** `vg_calzone_spinat` verlinkt „Schnelles Cannelloni mit
  Spinat-Ricotta-Füllung“ – vegetarisch, aber ein anderes Gericht. Bei Gelegenheit ein Calzone-Video suchen. (24.11.2026)
- **Weitere deutsche Videos zeigen ein anderes Gericht:** beim Aufteilen nach Sprachen aufgefallen –
  `m_putenschnitzel_natur` (Kartoffelpfanne mit Bohnen, ohne Pute), `v_raeuchertofu_broetchen` (Keto-Avocado-Brötchen),
  `w_rind_madras` (veganes Madras-Curry statt Rind), `m_lachs_ruehrei_brot` (Krabbenrührei statt Lachs). Bei der
  Daueraufgabe „Videos je Sprache“ (Teil „de, wo es fehlt“) zusammen mit der Calzone ersetzen. (24.11.2026)
- **Postgres nur mit pg-mem getestet:** Die Tests laufen auf SQLite und auf pg-mem (Postgres nachgebaut im Speicher).
  pg-mem rollt Transaktionen nicht zurück (das prüfen die SQLite-Tests) und versteht `CREATE TABLE IF NOT EXISTS` für
  schon vorhandene Tabellen nicht (umgangen). Vor dem Start mit Neon einmal gegen ein echtes Postgres prüfen (9.3 bzw.
  9.5): Tabellen anlegen, registrieren, anmelden, Server neu starten, noch angemeldet. Seit 9.2 Teil 2 dazu das
  Tagebuch: zwei Geräte gleichzeitig abgleichen lassen – gleichzeitige Abgleiche desselben Kontos sollen nacheinander
  laufen (Zeilensperre in `sync_revisions`; pg-mem kennt keine Sperren). Seit 9.2 Teil 3 dazu: ein Rezept teilen,
  favorisieren, ein Foto hochladen und bewerten, Konto löschen (Fremdschlüssel von Favoriten und Sternen; `COUNT` und
  `SUM` kommen bei Postgres als Text und werden mit `Number()` gelesen). Seit V5.8 Teil 1 dazu: zwei Konten gleichzeitig
  mit dem letzten Platz bzw. demselben Code beitreten lassen – nur eines darf hinein (Sperre der Zeile in `households`).
  Seit V5.8 Teil 2 dazu: mit „mitnehmen“ beitreten, während ein anderes Mitglied den Vorrat abgleicht – beide Änderungen
  bleiben (erst sperren, dann lesen: Konto, dann Haushalt). (27.11.2026)
- **Fotogrenze bei Postgres nicht ganz streng:** Höchstens 40 Fotos pro Rezept und 5 pro Gerät bzw. Konto und Rezept –
  bei SQLite genau, bei Postgres können zwei gleichzeitige Uploads die Grenze um eins überschreiten (Zählen und Eintragen
  in einer Transaktion, aber ohne Sperre). Harmlos; bei Bedarf mit einer Sperre je Rezept lösen. (27.11.2026)
- **Admin-Änderungen merken sich nur den Namen:** „Zuletzt geändert von“ an Katalogrezepten ist der Anzeigename des
  Admins. Löscht ein Admin sein Konto, wird jeder Eintrag mit diesem Namen zu „Gelöschtes Konto“ – auch der eines
  anderen Admins mit gleichem Namen. Besser zusätzlich die Konto-ID speichern (neue Migration). (27.11.2026)
- ✅ **Kopie eines geteilten Rezepts behält den Pfad zum Foto:** Wer ein Community-Rezept als eigene Kopie speichert,
  bekommt das Foto als Pfad im Bildspeicher des Servers (nicht als Datei auf dem Gerät). Ohne Server zeigt die Kopie
  den Platzhalter; nach einem Umzug ohne den Ordner `data/photos/` oder wenn die Autorin das Rezept zurückzieht, bleibt
  das Bild leer (teilt man die Kopie selbst, bekommt sie eine eigene Bilddatei). Mit dem Abgleich eigener Rezepte (9.2)
  lösen: Fotos eigener Rezepte ebenfalls in den Bildspeicher, dem Konto zugeordnet. (27.11.2026) Erledigt 27.11.2026 mit
  9.2 Teil 5: Mit Konto bekommt die Kopie beim Abgleich eine eigene Datei im Bildspeicher des Kontos, die bleibt, wenn
  das Original verschwindet. Ohne Konto bleibt es beim Pfad des Originals (ohne Server Platzhalter).
- ✅ **Neuer Server, alte Abgleich-Marken:** Die App merkt sich beim Tagebuch (seit 9.2 Teil 4 auch bei Plan, Vorrat und
  Einstellungen, `lib/dataSync.ts`) nur Besitzer und Revision, nicht, welcher Server bzw. welche Datenbank. Zieht der Server auf eine neue, leere Datenbank um (z. B. vom Laptop zu Render mit Neon)
  oder bekommt die App eine andere Server-Adresse, schicken Geräte, die schon abgeglichen hatten, nur noch ihre neuen
  Änderungen – die neue Datenbank hätte nur einen Teil der Historie, und ein neues Gerät bekäme nicht alles (auf den
  Geräten selbst bleibt alles). Lösung mit 9.2 „Server-Adresse“: Der Server nennt beim Abgleich eine zufällige Kennung
  seiner Datenbank (einmal in `storage_meta` angelegt), die App merkt sie sich mit der Marke und gleicht bei einer anderen
  Kennung von vorn ab (alles hoch, alles zurück). Der Umzug aus `data/diary/` behält die Revisionen und ist davon nicht
  betroffen. (27.11.2026) Erledigt 27.11.2026 mit 9.2 Teil 7: Kennung in `storage_meta`, die App schickt sie mit, bei
  einer anderen sagt der Server `reset` (ohne etwas zu übernehmen) und die App gleicht von vorn ab.
- **`node:sqlite` gilt in Node 22 als experimentell:** `npm start` blendet die Warnung „SQLite is an experimental
  feature“ aus (`--disable-warning=ExperimentalWarning`), die Tests zeigen sie. Die genutzte Schnittstelle
  (`DatabaseSync`, `prepare`, `exec`) gibt es unverändert seit Node 22.13; ändert eine künftige Node-Version etwas,
  schlagen die Tests an. Benjamin hat Node 26. (27.11.2026)
- **Letzter Admin bei Postgres:** Entmachten sich zwei Admins gleichzeitig gegenseitig, kann das bei Postgres beides
  klappen (Standard-Isolation READ COMMITTED); bei SQLite laufen Transaktionen nacheinander. Unwahrscheinlich, bei Bedarf
  mit `SELECT … FOR UPDATE` lösen. (27.11.2026)
- ✅ **Nach „Konto löschen“ geht die Historie wieder in die Sicherung pro Gerät:** Ohne Konto sichert die App das Tagebuch
  automatisch unter der Geräte-ID (so gewünscht, 8.2). Wer sein Konto löscht, damit seine Daten vom Server verschwinden,
  hat die Historie danach also wieder dort, nur unter der Geräte-ID. Zusammen mit „Sicherung der Historie startet ohne
  Nachfrage“ lösen: Sicherung abschaltbar machen und beim Löschen mit ausschalten. (26.11.2026) Erledigt 11.12.2026: Die
  Sicherung läuft nur nach „Ja, sichern“, nach „Konto löschen“ bleibt sie aus, bis man sie im Profil wieder einschaltet
  (V0.2 Teil 2a; `web:account` prüft, dass danach nichts unter der Geräte-Kennung auf dem Server landet).
- ✅ **Geräte-ID ließ sich als fremdes Konto ausgeben:** Der Server nahm als `X-Device-Id` jede Zeichenkette mit 8 bis
  100 Zeichen. Ohne Anmeldung handelt er unter der Geräte-ID, mit Anmeldung unter „user:<Konto-ID>“ – und die Konto-IDs
  stehen im Nutzerverzeichnis. Mit `X-Device-Id: user:<ID>` konnte man so ohne Passwort die Fotos und geteilten Rezepte
  eines fremden Kontos löschen und in seinem Namen bewerten (mit der neuen Übernahme hätte man sie sogar ins eigene Konto
  holen können). Beim Bau der Übernahme aufgefallen. (26.11.2026) Erledigt 26.11.2026: Geräte-IDs nur noch aus
  Buchstaben, Ziffern, „-“ und „_“ (wie die App sie erzeugt), ein Server-Test prüft die Lücke.
- **Geteilte Geräte:** Wer sich auf einem Gerät anmeldet, bekommt, was das Gerät ohne Konto auf dem Server hatte – auch
  wenn das jemand anderes war (Familien-Tablet). Das Tagebuch auf dem Gerät ging schon bisher beim ersten Abgleich ins
  angemeldete Konto. Bei einer Ernährungs-App auf dem eigenen Handy selten; falls nötig, vor der Übernahme fragen („Was
  dieses Gerät ohne Konto gespeichert hat, in dein Konto übernehmen?“). (26.11.2026)
- ✅ **Geräte-ID nicht kryptografisch zufällig:** `newId()` (Zeitstempel plus sechs Zeichen aus `Math.random`, zweimal) ist
  schwer zu erraten, aber nicht kryptografisch zufällig. Wer eine fremde Geräte-ID kennt, kann deren Daten verwalten und
  seit der Übernahme auch ins eigene Konto holen; der Server schickt Geräte-IDs nie an andere. Für neue Installationen
  `randomUUID()` aus `expo-crypto` nehmen (schon eine Abhängigkeit; vorher die Doku für SDK 58 lesen). (26.11.2026)
  Erledigt 27.11.2026 mit 9.2 Teil 7: neue Installationen und die Geräte-IDs je Server-Adresse kommen aus
  `getRandomBytes` von expo-crypto (`lib/deviceId.ts`; im Browser `crypto.getRandomValues`, das es anders als
  `randomUUID` auch ohne https gibt). Bestehende Installationen behalten ihre ID.
- **Anmeldung in Expo Go auf dem Gerät ungeprüft:** `expo-secure-store` ist in Expo Go enthalten, die Bundles für iOS
  und Android bauen, und im Browser ist alles getestet – auf iPhone und Android aber nicht. Benjamin im PR gebeten:
  anmelden, Expo Go ganz schließen, wieder öffnen → noch angemeldet. (26.11.2026)
- **„Passwort vergessen?“ mit echter Mail ungeprüft:** Der Konto-Test im Browser geht bis zum falschen Code (die Mail
  geht dort ins Leere), den richtigen Code prüfen die Server-Tests. Mit einem Gmail-App-Passwort in `server/.env` einmal
  von Hand ausprobieren. (26.11.2026)
- ✅ **Mail mit dem Code duzt auf Französisch:** Die App siezt auf Französisch („vous“), die Mail zum Zurücksetzen duzt
  („ton mot de passe“, `server/src/mail/mailer.ts`). Bei Gelegenheit angleichen. (26.11.2026) Erledigt 08.12.2026: „votre code“, „Saisissez-le“, Server-Test (Aufgabe 12).
- **Admin-Änderungen frieren die Videos eines Rezepts ein:** `applyOverrides` ersetzt `media` als Ganzes. Speichert ein
  Admin ein Katalogrezept, erscheinen später ergänzte Videos in anderen Sprachen bei diesem Rezept nicht. Erst mit Server
  und Admin-Konten relevant; Lösung: im Patch nur geänderte Medien speichern oder Katalogvideos beim Anwenden ergänzen.
  (24.11.2026)
- **Suche im Tausch-Dialog:** Ohne Einschränkungen passen fast 190 Rezepte; trotz „Mehr anzeigen“ ist das viel Blättern.
  Ein Suchfeld wie in „Entdecken“ wäre eine neue Funktion – erst nach dem Mergen. (24.11.2026)
- ✅ **Tauschen in der laufenden Woche plant die schon vergangenen Tage dieser Woche mit:** Dort kann danach ein
  anderes Gericht stehen, auch bei schon als gegessen markierten (der Haken hängt am Platz, nicht am Rezept). „Neu
  planen“ an einem späteren Tag beginnt einen neuen Monat und setzt Gegessenes zurück, auch das von heute. Idee:
  Vergangenes und Gegessenes beim Neuplanen wie fixiert behandeln. Achtung: Der Planer setzt bei fixierten Gerichten
  `locked: true` (zeigt 🔒), das müsste danach wieder weg. (24.11.2026) Erledigt 09.12.2026: Vergangenes und Gegessenes
  bleiben ohne 🔒, der Haken wandert mit dem Gericht, Tauschen ist bei Gegessenem gesperrt (Aufgabe 14).
- **Tests der App (`app/test/`):** TypeScript 6 bindet `@types/*` nicht mehr automatisch ein; die Tests haben deshalb
  eine eigene `test/tsconfig.json` mit Node-Typen, der App-Code bleibt ohne (damit nichts aus Node hineinrutscht).
  Zeitzonen stellen die Tests über `process.env.TZ` um (unter Windows noch nicht ausprobiert). Klappt das nicht,
  laufen sie in der Zeitzone des Rechners, und nur der Test für `today()`/`nowTime()` wird übersprungen. Statt der
  noch experimentellen Mock-Uhr von Node nehmen `today()` und `nowTime()` optional einen Zeitpunkt. (24.11.2026)
- **GitHub Pages antwortet auf Direktlinks mit Status 404** (`404.html` enthält die App, im Browser funktioniert
  alles). Suchmaschinen indexieren Unterseiten deshalb nicht – für eine Testversion egal; für den echten Start
  einen Webspace mit SPA-Weiterleitung nehmen (Netlify, Cloudflare Pages o. Ä.). (24.11.2026)
- **Pages-Workflow ohne Rauchtest:** Der Workflow baut und veröffentlicht, ohne vorher `web:smoke` laufen zu lassen
  (Playwright und Chromium kosten pro Lauf etwa 1–2 Minuten). Die Nachtschicht prüft vor jedem Commit; falls trotzdem
  einmal eine kaputte Version online geht, den Rauchtest als Schritt vor dem Hochladen ergänzen. (24.11.2026)
- **„Run workflow“ für den Pages-Workflow** zeigt GitHub nur an, wenn die Workflow-Datei auch auf dem
  Standard-Branch `master` liegt. Nicht nötig: Jeder Push auf `feature/food-tracker-app`, der die App ändert,
  startet den Workflow. (24.11.2026)
- ✅ **Tagesbericht: auch Vorrang und erledigte Ideen zeigen:** erledigt 24.11.2026 – „Was heute passiert ist“
  zeigt jetzt auch erledigte Vorrang-Abschnitte und ✅-Punkte aus „Ideen und Erkenntnisse“ (beide zählen bei
  „Aufgaben erledigt“ mit) und listet die an dem Tag neu notierten Punkte. `node --test reports/make-report.test.cjs`
  prüft das Lesen und das Format dieser Datei. Keine fast leere letzte Seite mehr (PR-Link steht jetzt oben).
  (24.11.2026)
- ✅ **Datenschutz (für Punkt 7):** Die Web-Version und die App laden Rezeptfotos direkt von `upload.wikimedia.org` und
  `live.staticflickr.com` – dabei sehen diese Dienste die IP-Adresse. In der Datenschutzerklärung erwähnen oder die
  Fotos später selbst ausliefern. (23.11.2026) Erledigt 24.11.2026: in `docs/recht/datenschutz.md`, Abschnitt 4,
  beschrieben; „Rezeptfotos selbst ausliefern“ steht als eigener Punkt unten, Benjamin entscheidet (im PR gefragt).
- ✅ **Rezeptfotos selbst ausliefern:** Löst zwei Probleme auf einmal: Wikimedia und Flickr erfahren keine IP-Adressen
  mehr (Abschnitt 4 der Datenschutzerklärung entfällt), und Fotos verschwinden nicht mehr an der Quelle (siehe unten).
  Laut `recipeImages.ts` erlauben alle 177 Fotos kommerzielle Nutzung (79 × CC BY 2.0, 2 × CC BY 3.0, 94 × CC BY-SA
  2.0–4.0, 2 × CC0/gemeinfrei); Urheber:in und Lizenz müssen sichtbar bleiben. Vorher die Größe messen – für die
  Web-Version unkritisch, in der App wird das Paket größer. Benjamin hat am 24.11.2026 Variante (a) gewählt – steht
  jetzt als Vorrang oben. (24.11.2026) Erledigt 04.12.2026: alle 177 Fotos aus `app/assets/recipes/` (12 MB; App-Paket
  und Web-Export entsprechend größer, im Browser lädt jede Seite nur die gezeigten Fotos).
- ✅ **Konto löschen fehlt:** App und Server können ein Konto anlegen und abmelden, aber nicht löschen. Vor dem Start der
  Anmeldung nötig – Recht auf Löschung (Art. 17 DSGVO); auch Apple verlangt für Apps mit Konten eine Löschfunktion in
  der App (vor dem Einreichen in den App-Review-Richtlinien nachlesen). (24.11.2026) Erledigt 26.11.2026: im Server seit
  25.11., in der App unter 👤 Profil → „Konto verwalten“ → „Konto löschen“ (Konten mit Passwort bestätigen es mit dem
  Passwort).
- ✅ **Einwilligung vor KI-Funktionen:** Mit Server gehen Fotos, Rezepttexte und Wünsche an Anthropic; Wünsche und Fotos
  können Gesundheitsangaben enthalten (Art. 9 DSGVO: ausdrückliche Einwilligung). Vor der ersten Nutzung einmal fragen,
  im Profil widerrufbar machen (in Österreich willigen Kinder ab 14 selbst ein, bei Gesundheitsdaten laut herrschender
  Meinung auch dann nur mit den Eltern). Mindestalter: **keins** (Benjamins Entscheidung vom 24.11.2026, 23:30 Uhr).
  (24.11.2026) Erledigt 26.11.2026: Dialog vor der ersten KI-Funktion mit Eltern-Hinweis, Widerruf im Profil, ohne
  Einwilligung keine KI-Anfrage (App und Server, Header `X-AI-Consent`), Datenschutz B3 und „Mindestalter“ ergänzt
  (Vorrang 1, 9.1).
- **Claude-API für andere und Minderjährige:** Laufen die KI-Funktionen später mit der Claude-API für andere, gelten
  Anthropics Vorgaben für Produkte, die Minderjährige nutzen können
  (https://support.claude.com/en/articles/9307344) – die App hat kein Mindestalter (Vorrang 2, Antwort 3). Vor dem Start
  des Servers für andere prüfen. (25.11.2026)
- ✅ **Einwilligung nachweisen:** Art. 7 Abs. 1 DSGVO verlangt, dass der Verantwortliche eine Einwilligung nachweisen kann.
  Heute liegt sie nur auf dem Gerät (Fassung und Zeitpunkt); der Server sieht sie bei jeder KI-Anfrage im Header
  `X-AI-Consent`, speichert sie aber nicht. Mit der Speicherschicht aus 9.2 je Konto bzw. Geräte-ID Fassung, Zeitpunkt
  und Widerruf speichern (ohne Inhalte der Anfragen). (26.11.2026) Erledigt 17.12.2026: Seit V0.2 Teil 1 speichert der
  Server Zustimmung und Widerruf je Konto bzw. Gerät mit Fassung und Zeitpunkt, ohne Inhalte; seit Teil 4 schickt die App
  auch die zu den KI-Funktionen hin und trägt eine ältere Zustimmung einmal nach.
- ✅ **Einwilligung gilt pro Gerät:** Wer sich auf einem fremden Gerät anmeldet, auf dem schon jemand den KI-Funktionen
  zugestimmt hat, wird nicht noch einmal gefragt (wie bei „Geteilte Geräte“). Mit 9.2 könnte die Einwilligung zum Konto
  wandern: beim Anmelden die des Kontos übernehmen bzw. fragen. (26.11.2026) Erledigt 17.12.2026 (V0.2 Teil 4): Die
  Antwort gilt je Besitzer; nach der Anmeldung gilt die des Kontos, wer sich mit einem anderen Konto anmeldet, wird
  gefragt. Die Antwort eines Geräts ohne Konto kommt beim Anmelden ins Konto (wie Tagebuch und Sterne).
- **Fassung der Einwilligung erhöhen:** Ändert sich, was an wen geht (z. B. ein neuer KI-Anbieter, der Reel-Import aus
  9.4 mit Ton und Standbildern), `AI_CONSENT_VERSION` in `app/src/lib/aiConsent.ts` und `server/src/ai/consent.ts`
  gemeinsam erhöhen und die Texte im Dialog (`aiConsent.*`, fünf Sprachen) und in B3 anpassen – dann fragt die App neu.
  Eine ältere App bekommt vom Server dann 403 mit „Bitte FoodTracker neu laden bzw. aktualisieren“. Am 27.11.2026 auf 2
  erhöht („KI vom Laptop“ als dritte Möglichkeit im Dialog); der Reel-Import (9.4) erhöht auf 3. (26.11.2026)
- **Datenschutzerklärung passt zum Server?** `BETRIEB.ki` in `app/src/legal/angaben.ts` bestimmt, welche KI die
  Datenschutzerklärung nennt; welche der Server wirklich nutzt, meldet `/api/health`. Weichen beide ab (z. B. „claude“
  eingetragen, der Server läuft mit Ollama), könnte die App im Bildschirm „Impressum & Datenschutz“ einen Hinweis für den
  Betreiber zeigen. (27.11.2026)
- **„Passwort vergessen?“ braucht einen Mail-Dienst:** Ohne `SMTP_HOST` und `SMTP_FROM` in `server/.env` gibt es keinen
  Code per E-Mail, die App blendet den Knopf dann aus (seit dem App-Teil von 9.1). Wer dann sein Passwort vergisst,
  kommt nicht mehr ins Konto – ein Admin kann kein Passwort setzen. Kostenlos geht es z. B. mit Gmail und einem
  App-Passwort (Anleitung in `.env.example`); für viele Nutzer:innen später ein Mail-Dienst mit Gratis-Kontingent.
  (25.11.2026)
- **E-Mail-Adresse bei der Registrierung bestätigen:** Ohne Bestätigungs-Mail lässt sich bei der Registrierung nicht
  ganz verbergen, ob eine Adresse schon ein Konto hat (eine vergebene mit fremdem Passwort ergibt einen Fehler statt
  eines Kontos) – das Rate-Limit pro IP-Adresse bremst systematisches Ausprobieren. Mit Mail-Dienst: immer „Bitte
  bestätige deine Adresse“ antworten und erst nach dem Code anlegen; damit wäre auch `ADMIN_EMAILS` ohne den Umweg
  über „Passwort vergessen?“ sicher. (25.11.2026)
- **scrypt auf sehr kleinen Servern:** Eine Passwort-Prüfung kostet hier rund 0,2 s und 32 MiB; auf einem Gratis-Server
  mit 0,1 CPU eher 1–2 s. Falls das stört, die Kosten in `auth/password.ts` senken (alte Hashes werden beim nächsten
  Anmelden automatisch neu berechnet, `needsRehash`). (25.11.2026)
- ✅ **Sicherung der Historie startet ohne Nachfrage:** Sobald ein Server erreichbar ist, geht das Tagebuch dorthin (so
  gewünscht). Für Benjamins Laptop unkritisch; vor einem Server für andere zusammen mit der Einwilligung für die
  KI-Funktionen fragen und im Profil abschaltbar machen – Ernährungsdaten können Gesundheitsdaten sein (Art. 9 DSGVO,
  im Datenschutz-Entwurf B5, bis 11.12.2026 B6, als `[[PRÜFEN]]`). (24.11.2026) Seit 27.11.2026 gilt dasselbe für den
  Abgleich von Essgewohnheiten (Unverträglichkeiten, Körperdaten), Plan und Vorrat mit dem Konto (B6, bis 11.12.2026
  B7) – beides zusammen lösen. Stand 11.12.2026: Teil Tagebuch erledigt – die App fragt seit V0.2 Teil 2a vorher, der
  Server verlangt die Einwilligung seit Teil 2b (23 Uhr); offen bleibt der Abgleich mit dem Konto (V0.2 Teil 3). Stand
  12.12.2026: Die App fragt seit V0.2 Teil 3b auch vor dem Abgleich mit dem Konto; offen bleibt die Pflicht im Server
  (Teil 3c). Erledigt 17.12.2026: Seit V0.2 Teil 3c verlangt der Server die Einwilligung auch für den Abgleich mit dem
  Konto (403 `consent_required`); nach einem Widerruf auf einem anderen Gerät bleibt die App aus, sonst fragt sie neu.
- **Eigene Fotos füllen den Speicher:** Eigene Rezeptfotos stehen als data-URI (je etwa 60–120 KB) im übrigen Zustand;
  im Browser (localStorage, meist etwa 5 MB pro Adresse) ist nach einigen Dutzend Fotos Schluss. Seit 8.2 erscheint
  dann ein Hinweis, und das Tagebuch ist nicht betroffen, aber Plan und Vorrat werden nicht mehr gespeichert. Lösung:
  Fotos als Dateien (`expo-file-system`) bzw. im Browser in IndexedDB statt im Zustand. (24.11.2026)
- **Teilen und Dateiauswahl in Expo Go ungeprüft:** „Als Tabelle (CSV)“, „Als Sicherung (JSON)“ und „Sicherung
  importieren“ nutzen in der App `expo-sharing` und `expo-document-picker` (beide in Expo Go); im Browser im Rauchtest
  geprüft, auf iPhone und Android ohne Gerät nicht. Benjamin im PR gebeten, es auszuprobieren. (24.11.2026)
- **Tagebuch nur heute bearbeitbar:** Einträge lassen sich nur unter „Heute“ löschen, vergangene Tage im Profil weder
  löschen noch ändern; nachtragen geht nur am selben Tag. Der Abgleich kann Änderungen schon (`updatedAt`) – eine
  Bearbeitung im Profil wäre eine neue Funktion. (24.11.2026)
- ✅ **Nutzerverzeichnis nur mit Zustimmung:** Heute steht jedes nicht gesperrte Konto mit Namen im Verzeichnis, das alle
  Angemeldeten sehen. Datensparsamer: nur wer zustimmt oder etwas teilt. Vor dem Start der Anmeldung entscheiden.
  (24.11.2026) Erledigt 18.12.2026: Im Verzeichnis steht nur, wer zustimmt – beim Registrieren oder im Profil,
  voreingestellt aus; die Suche dort geht nur noch nach Namen (V0.2 Teil 5).
- **RIS und Wikimedia aus der Cloud nicht lesbar:** WebFetch meldet beim RIS (Gesetzestexte) „ROBOTS_UNREACHABLE“ und
  bei Wikimedia-Seiten „url_not_found“ – nicht auf anderem Weg holen. Für Rechtsfragen reichen meist die Erläuterungen
  von WKO und USP (beide lesbar). (24.11.2026)
- **Promo-Clips aktuell halten:** Ändert sich die Oberfläche deutlich, die Clips mit `node make-clips.cjs` neu
  aufnehmen (etwa drei Minuten). Die Texteinblendungen versprechen bewusst nur, was ohne Server geht. (23.11.2026)
- **App-Symbol ist noch das Expo-Standardsymbol** (`assets/icon.png`, Android-Symbole, Splash): Für die Stores
  braucht es ein eigenes. Vorschlag: das neue Web-Symbol (`assets/icon-web.svg`, Schüssel mit Blättern) auch dafür
  verwenden – Benjamin entscheidet über das Aussehen. (23.11.2026)
- **Web: Video-Import** ist im Browser ausgeblendet (keine Video-Thumbnails, kein Dateisystem). Machbar wäre
  es mit `<video>` + Canvas; lohnt erst, wenn es einen Server gibt. Achtung: `expo-image-picker` liefert die
  Videolänge im Browser in Sekunden, in der App in Millisekunden. (23.11.2026)
- ✅ **Doppeltes Emoji im Nutzerverzeichnis:** Die Karte zeigte „👥 👥 Nutzerverzeichnis“, weil der Text
  `account.directory` schon das Emoji enthält und die Karte zusätzlich `icon="👥"` bekommt (`app/src/app/users.tsx`).
  (23.11.2026) Erledigt 24.11.2026: Karte und Kopfzeile nutzen `account.directoryTitle` ohne Emoji (wie `admin.title`
  neben `account.adminArea`); dieselbe Ursache hatte „🏆 ⭐ Am besten bewertet“ unter Rezepte. Ein Test in
  `test/i18n.test.ts` prüft jetzt alle `<Card title={t(…)} icon=…>`: Der Titel darf in keiner Sprache mit einem
  Emoji beginnen. Texte mit Emoji für Knöpfe bekommen einen eigenen Schlüssel.
- **`expo lint` prüft keine `.cjs`-Dateien** (z. B. `app/scripts/web-smoke.cjs`); die einmal von Hand mit
  `npx eslint scripts/web-smoke.cjs` prüfen, wenn sie geändert werden. (23.11.2026)
- **Lint ist streng:** `npm run lint` bricht schon bei Warnungen ab (`--max-warnings 0`), damit sich keine
  Warnungen ansammeln. Bewusst gewollte Ausnahmen mit `// eslint-disable-next-line <regel>` und einer
  Begründung markieren. (23.11.2026)
- **expo-doctor:** läuft inzwischen auch in der Cloud-Sitzung (`npx --yes expo-doctor`): 21 von 21 Checks
  bestanden, `npx expo install --check` ist grün. (23.11.2026) Expo veröffentlicht oft Patchstände; am 24.11.
  fehlten schon vier (u. a. expo-router 57.0.32) → `npx expo install --fix`, danach wieder 21 von 21. (24.11.2026)
- **npm audit (App):** 12 Meldungen (8 mittel, 4 hoch), alle in Abhängigkeiten von Expo und ESLint
  (u. a. `query-string`/`decode-uri-component` in expo-router, `minimatch`, `zod`). Nicht mit
  `npm audit fix --force` beheben, sondern über neue Expo-Patchstände (`npx expo install --check`).
  Der Server meldet nach dem Update 0 Schwachstellen. (23.11.2026)
- **„App-Daten zurücksetzen“ im Profil fehlt:** Den ersten Fragebogen (mit automatischem Plan) kann man
  in Expo Go nur testen, wenn man Expo Go neu installiert. Ein Knopf mit Sicherheitsabfrage hilft beim
  Testen und passt zur Datenschutzerklärung (Daten selbst löschen). (23.11.2026)
- **ESLint 9** gilt laut npm als nicht mehr unterstützt; erst auf ESLint 10 wechseln, wenn
  `eslint-config-expo` es offiziell unterstützt. (23.11.2026)
