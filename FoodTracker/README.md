# FoodTracker

App für iOS und Android zum Tracken von Essen, mit automatischen Ernährungsplänen,
die so geplant werden, dass **keine Reste übrig bleiben**. Gemacht für Deutschland,
Österreich und die Schweiz, dank Übersetzungsfunktion weltweit nutzbar.

## Funktionen

| Bereich | Was passiert |
|---|---|
| **Foto einer Mahlzeit** | Claude erkennt die Lebensmittel, schätzt Mengen und Nährwerte → Eintrag im Tagebuch. Das Foto geht verkleinert hinaus (höchstens 1600 Pixel, JPEG – `lib/photos.ts`, `scanPhoto`); eins, das sich nicht öffnen lässt, gar nicht. |
| **Foto eines Kassenbons** | Claude liest jede Position (REWE, BILLA, Migros …), ordnet sie Zutaten zu und rechnet Mengen um → Vorrat. Der Bon geht mit höchstens 2576 Pixeln hinaus – mehr liest Claude nicht, die Schrift bleibt lesbar. |
| **Fragebogen** | Beim ersten Planen fragt die App nach Ernährungsweise (alles, pescetarisch, vegetarisch, vegan), religiösen Speiseregeln (halal, koscher), Unverträglichkeiten, Abneigungen, Ziel und Körperdaten (daraus der Kalorienbedarf), Personen, Mahlzeiten, Kochzeit, Lieblingsküchen, Budget und Abwechslung. |
| **Monatsplan** | Plant immer 30 Tage in vier Wochenblöcken mit je eigener Einkaufsliste; Reste und Vorräte einer Woche gehen in die nächste. Der Plan richtet sich nach den Antworten aus dem Fragebogen. Optional schlägt Claude neue Rezepte nach Wunsch vor. |
| **Profil (👤)** | Ernährungshistorie (alles oder 7 Tage, 30 Tage, 1 Jahr – öffnet mit „Alles“, die Wahl merkt sich das Gerät; Kalorien pro Tag, Woche oder Monat, Durchschnitt pro erfasstem Tag, Makros, häufigste Gerichte, Gewicht mit Kurve, Wasser mit Ø an Tagen mit Wasser und eigenen Balken, alle Tage mit Mahlzeiten, Wasser oder Gewicht zum Blättern), Gewicht eintragen, Essgewohnheiten jederzeit neu anpassen, Anzeigename, Sprache und Region. |
| **Historie sichern** | Das Tagebuch wird für immer gespeichert – nichts löscht Einträge automatisch – und liegt in einem eigenen Speicher (auch wenn Fotos den übrigen Speicher füllen; scheitert das Speichern, erscheint ein Hinweis). Mit Server sichert die App es automatisch, sobald man zustimmt („Ja, sichern“ – gefragt wird auf „Heute“ nach dem ersten Eintrag und im Profil unter 💾 Sicherung) – mit Konto kommt es auf einem neuen Gerät oder nach dem Löschen der Browserdaten zurück; „Sicherung ausschalten“ im Profil widerruft die Einwilligung, der Server löscht die Sicherung (mit Konto für alle Geräte), danach bleibt sie aus, bis man sie wieder einschaltet. Ohne Server und Konto: Export als Tabelle (CSV) oder Sicherung (JSON) und Import ohne Duplikate. |
| **Bilder & Videos** | Katalogrezepte haben frei lizenzierte Fotos (mit Urheber und Lizenz) und Links zu passenden YouTube-Kochvideos – je Sprache eines; die App zeigt nur Videos in der gewählten Sprache und sucht sonst auf YouTube in dieser Sprache. Dazu Suchlinks zu YouTube, TikTok und Instagram. Eigene Rezepte bekommen ein Foto (Kamera/Galerie) und einen Video-Link; importierte Rezepte behalten Vorschaubild und Originalbeitrag. |
| **Fotos & Bewertungen** | Zu jedem Rezept eigene Fotos hinzufügen – privat oder (nur mit Konto) öffentlich, mit Konto auf allen eigenen Geräten. Ohne Konto bleibt ein neues Foto „Nur ich“, der Dialog sagt warum (`lib/sharing.ts`). Öffentliche Fotos landen in der Galerie des Rezepts und können bewertet werden; das bestbewertete wird allen als Rezeptbild gezeigt. Rezepte lassen sich mit 1–5 Sternen bewerten: gut bewertete stehen in „Entdecken“ oben und werden im Plan öfter eingeplant. Eigene Sterne für Rezepte und Fotos nimmt „Bewertung zurücknehmen“ wieder zurück (`DELETE /api/recipes/<id>/rating` bzw. `/api/photos/<id>/rating`; die App zeigt den Knopf nur, wenn der Server es in `/api/health` unter `ratings` nennt). |
| **Konten & Rollen** | Konto mit E-Mail und Passwort oder Anmeldung mit Apple bzw. Google (optional – die App funktioniert auch anonym); Passwort ändern, Konto mit allen Daten löschen, Daten exportieren (im Profil unter „Konto verwalten“). Was das Gerät vorher ohne Konto auf dem Server hatte (Fotos, Sterne, geteilte Rezepte, Favoriten, Meldungen, Sicherung des Tagebuchs), gehört nach dem Anmelden dem Konto – ohne Doppeltes. Mit Konto sind **Plan, Einkaufsliste (mit Häkchen), Vorrat und Essgewohnheiten auf allen Geräten gleich** – auch nach dem Löschen der Browserdaten –, sobald man zustimmt („Ja, abgleichen“ – gefragt wird nach der Anmeldung auf „Heute“, im Plan und oben im Profil; das Ja gilt für das Konto auf allen Geräten); „Abgleich ausschalten“ im Profil widerruft, der Server löscht alles Abgeglichene. Ohne Konto bzw. ohne Ja bleiben sie auf dem Gerät. Nutzerverzeichnis nur mit den Konten, die zustimmen (beim Registrieren oder im Profil „👥 Im Nutzerverzeichnis zeigen“, voreingestellt aus; gesucht wird nur nach Namen). **Admins** verwalten im Admin-Bereich Nutzer (Rollen vergeben, sperren), erledigen Meldungen, löschen Fotos und Community-Rezepte und können jedes Katalogrezept bearbeiten oder ausblenden – die Änderungen gelten für alle; als Foto nimmt der Server dabei nur ein Katalogfoto oder ein eigenes (siehe „Sicherheit im Internet“). |
| **Rezepte verbessern** | „Problem melden“ markiert ein Rezept (Text, Mengen, Foto) zum späteren Verbessern (`GET /api/recipes/flags` listet die Meldungen). „Text mit KI verbessern“ lässt Claude Name, Schritte und Gewürze an Zutaten und Mengen anpassen; der neue Text kann übernommen oder verworfen werden. |
| **Plan anpassen** | Einzelne Gerichte 🔒 fixieren oder ⇄ gegen ein passendes anderes Rezept tauschen; der Rest wird neu verteilt, damit trotzdem nichts übrig bleibt. Vergangene Tage und Gegessenes bleiben dabei, wie sie waren. Lieblingsrezepte werden bevorzugt eingeplant. Im Tagesdialog (✏️ Ändern) einzelne Gerichte ersetzen, entfernen oder hinzufügen, Gäste je Mahlzeit und „🍳 Doppelt kochen“: Das Gericht kocht für eine spätere Mahlzeit mit (bis drei Tage danach, vorgewählt das Mittagessen am nächsten Tag), dort stehen „🥡 Reste von …“, die nichts einkaufen. |
| **Rezepte** | Eigene Rezepte anlegen und bearbeiten, Katalog- und Community-Rezepte als eigene Kopie anpassen, Favoriten markieren. |
| **Instagram, TikTok & YouTube** | Link zu einem Koch-Video einfügen (Knopf „📋 Einfügen“ für einen kopierten Link, auf dem iPhone ohne Rückfrage; Tracking-Angaben wie `igsh` oder `si` fallen weg) oder über „Teilen“ an die installierte Web-App schicken (Android) → der Server holt die öffentlichen Angaben (Titel, Beschreibung, Vorschaubild), die KI liest daraus und (optional) aus dem gespeicherten Video – auch im Browser – ein Rezept mit Mengen. Das Video lädt die App mit Fortschritt hoch, der Server wertet Standbilder und Ton aus (mit Spracherkennung) und löscht es gleich danach; ältere Server bekommen 6 Einzelbilder daraus. Ohne lesbare Beschreibung rät die KI nicht aus dem Titel, sondern die App bittet um die Caption oder das Video. |
| **Community** | Eigene Rezepte teilen (nur mit Konto – ohne zeigt das Rezept, wofür es eins braucht, und „Anmelden oder registrieren“), Rezepte anderer entdecken (beliebt/neu) und als Favorit speichern. Favoriten zählen als „Likes“. Was ein Gerät früher ohne Konto geteilt hat, lässt sich weiter entfernen und kommt beim Anmelden ins Konto. |
| **Zero Waste** | Rezepte werden so kombiniert, dass gekaufte Packungen aufgebraucht werden; vorhandene Vorräte kommen zuerst dran; Verderbliches wird nur innerhalb der Haltbarkeit eingeplant; Reste geöffneter Dosen zählen als Verschwendung. Was trotzdem übrig wäre, wird als „♻️ Reste mitverwenden“ auf passende Gerichte verteilt. |
| **Vorrat** | Eigener Tab mit dem aktuellen Lagerbestand der Küche, nach Kategorien sortiert, mit geschätzter Resthaltbarkeit („bald verbrauchen“), Mengen zum Nachzählen und Rezeptvorschlägen aus dem, was der Plan nicht mehr braucht – passend zu den Essgewohnheiten, bald Ablaufendes zuerst („Damit kannst du kochen“); alle zeigt der Bildschirm „Was kann ich damit kochen?“ (auch über „🧺 Mit dem Vorrat kochen“ unter Rezepte) mit dem, was bald abläuft, was fehlt und was für den Plan verplant ist; „📅 Einplanen“ setzt einen Vorschlag an einen Tag und eine Mahlzeit des Plans, die Einkaufsliste rechnet nach – was erst nach dem Planen in den Vorrat kam, kauft sie dabei nicht noch einmal –, und danach lässt „🍳 Doppelt kochen“ ihn gleich für eine spätere Mahlzeit mitkochen; „🛒 Fehlendes auf die Liste“ setzt, was einem Vorschlag fehlt, unter „Zusätzlich“ auf die Einkaufsliste – auch ohne Plan, vorerst nur auf dem Gerät. Was man in der Einkaufsliste abhakt, bucht ein Tipp auf „Abgehaktes in den Vorrat“ als ganze Packungen in den Vorrat – auch ohne Server; was später doch geliefert wird, kommt nicht doppelt dazu. |
| **Einkaufsliste** | Je Woche des Plans, nach Bereichen (Gemüse, Obst, Milchprodukte & Eier …) in der Reihenfolge des eigenen Ladens: „🏪 Reihenfolge im Laden“ verschiebt die Bereiche mit Pfeilen nach oben und unten, die Liste folgt gleich – gespeichert und mit Konto auf allen Geräten gleich; „Standardreihenfolge“ (frisch zuerst, Vorratsschrank zuletzt) fragt vorher nach. Mehrere Läden mit eigener Reihenfolge: je Laden ein Chip über der Liste, „＋ Laden“ mit Namen, Umbenennen und Löschen mit Rückfrage (der letzte bleibt); der gewählte Laden gilt mit Konto auf allen Geräten. Abgehaktes rutscht in seinem Bereich nach unten, ein ganz abgehakter Bereich ans Ende – oben steht immer, was noch fehlt. |
| **Lieferdienst** | Vorbereitet, aber noch ohne echten Anbieter (dafür braucht es einen Partnervertrag): „Liefern lassen“ unter der Einkaufsliste erscheint nur, wenn der Server einen Anbieter nennt. Zum Testen gibt es den Demo-Lieferdienst mit `DELIVERY_DEMO=1` in `server/.env` – er bestellt die Einkaufsliste mit einem Tipp nur zum Schein, die „gelieferte“ Ware landet im Vorrat. |
| **Automatisches Tracking** | Hakt man eine geplante Mahlzeit als „Gegessen“ ab, wird sie ins Tagebuch übernommen und die Zutaten werden vom Vorrat abgezogen. |
| **Gewicht** | Karte „⚖️ Gewicht“ unter 👤 Profil: für heute oder mit „‹“ einen Tag davor eintragen, ändern und mit Rückfrage löschen – ein Wert je Tag, kg oder lb (gilt mit Konto auf allen Geräten). In der Ernährungshistorie zuletzt, die Änderung im Zeitraum und eine Kurve (ein Punkt je Tag, Woche oder Monat), in der Liste das Gewicht je Tag. Auf den Server geht es nur mit Konto und dem Ja zur Sicherung (Einwilligung in Fassung 2); die Karte sagt, wo es liegt. In den Dateien der Sicherung ist es immer dabei. Weicht das Gewicht deutlich vom Fragebogen ab, schlägt die Karte vor, das Kalorienziel neu zu berechnen – nur mit Knopf, nie automatisch. |
| **Wasser** | Karte „💧 Wasser“ auf „Heute“: Ein Tipp gibt ein Glas dazu, „↩️ Rückgängig“ nimmt das zuletzt eingetragene von heute zurück, der Balken zeigt den Weg zum Tagesziel („1,25 von 2 l“). Die Glasgröße (200 ml bis 1 l, Standard 250 ml) klappt in der Karte auf, das Tagesziel (0,5 bis 6 l in Schritten zu 250 ml, Standard 2 l) steht unter 👤 Profil → 💧 Wasser mit dem Richtwert der DGE; beides gilt mit Konto auf allen Geräten. Jedes Glas ist ein Eintrag im Tagebuch – für immer gespeichert und mit der Sicherung des Tagebuchs gesichert. In der Ernährungshistorie stehen das Wasser je Tag, der Durchschnitt an Tagen mit Wasser und eigene Balken mit dem Tagesziel; kennt ein älterer Server Wasser noch nicht, bleiben die Gläser auf dem Gerät, und das Profil sagt es. |
| **Erinnerungen** | Karte „🔔 Erinnerungen“ unter 👤 Profil, nur in der App auf dem Handy (auch in Expo Go): ans Abhaken jeder Mahlzeit mit dem Gericht aus dem Plan, ans Einkaufen am Einkaufstag, an Vorrat, der nur noch bis morgen hält, und ans Wassertrinken bis zum Tagesziel – jede einzeln mit Uhrzeit, alles standardmäßig aus. Die Erlaubnis fragt das Betriebssystem erst beim ersten Einschalten. Ein Tipp auf die Erinnerung öffnet „Heute“, die Einkaufsliste bzw. den Vorrat. Gilt nur für dieses Gerät; nichts geht an einen Server oder Push-Dienst. |
| **Haushalt** | Karte „🏠 Haushalt“ unter 👤 Profil (nur mit Konto und einem Server, der Haushalte kennt; vorher die Einwilligung in den Abgleich): Haushalt anlegen, mit Code beitreten – dabei „Mitnehmen“ (die eigenen Planungsdaten kommen dazu) oder „Ersetzen“ (die des Haushalts gelten) –, Mitglieder mit Rolle und „Dabei seit“ sehen. Die Verwaltung lädt ein (Code nur einmal zu sehen, 7 Tage gültig, für eine Person; „📤 Einladung teilen“ über das Teilen-Menü, im Browser ohne Menü in die Zwischenablage, „📋 Code kopieren“), zieht offene Einladungen zurück, entfernt Mitglieder und übergibt die Verwaltung – beides mit Rückfrage; alle können den Haushalt verlassen (die Rückfrage sagt, was bleibt). Den Code nimmt das Feld auch klein, mit Leerzeichen oder in der ganzen eingefügten Einladung. Die geteilte Einladung nennt auch einen **Link zum Beitreten** (V5.8 Teil 3b; Web-Version: eigene Adresse samt Unterpfad, z. B. `https://bennitut.github.io/Bennitut/household?code=…`; App: `foodtracker://household?code=…`, in Expo Go `exp://<Laptop>:8081/--/household?code=…`, das nur im selben WLAN und bei laufendem Expo öffnet). Der Link öffnet die Seite `/household` (`app/src/app/household.tsx`): ohne Server „Bald verfügbar“, ohne Konto „Anmelden oder registrieren“ (danach zurück auf die Seite), sonst die Karte mit eingetragenem Code – beitreten muss man selbst; ein Link ohne gültigen Code wird gemeldet, wer schon in einem Haushalt ist, bekommt einen Hinweis statt des Felds. Den Server prüft die Seite mit bis zu einer Minute Geduld (Gratis-Server schlafen) und bietet sonst „Noch einmal versuchen“; „Weiter zu FoodTracker“ führt ohne Verlauf zur Startseite. Seit V5.8 Teil 4a gleicht die App als Mitglied Plan mit Einkaufsliste, Vorrat und „Zusätzlich“ über den Haushalt ab: Vor dem Anlegen, Beitreten und Gehen gleicht sie einmal ab (ohne Verbindung, Einwilligung oder Sitzung unterbleibt die Aktion), danach holt sie den Stand des Haushalts bzw. die Kopie im Konto. Seit Teil 4b fahren **eigene und importierte Rezepte**, die der gemeinsame Plan nutzt, ohne Foto im Plan mit: Die anderen sehen sie im Plan, im Rezept, beim Kochen und für die Einkaufsliste (Quelle „Aus dem gemeinsamen Plan“, „Kopie zum Anpassen“ geht); ändert oder löscht man das Rezept, gilt das auch bei ihnen. Die Karte sagt dazu: „Deine eigenen Rezepte sehen die anderen nur, wenn sie im gemeinsamen Plan stehen – ohne Foto.“ |
| **Einwilligung vor der KI** | Bevor eine KI-Funktion zum ersten Mal Daten schickt (Foto einer Mahlzeit, Kassenbon, Import, Übersetzen, „Text mit KI verbessern“, Wünsche im Plan), fragt die App einmal: was an wen geht (Claude von Anthropic oder ein Modell auf dem Server selbst), ausdrückliche Einwilligung für Gesundheitsangaben und der Hinweis zur Zustimmung eines Elternteils (kein Mindestalter). „Nicht jetzt“ schickt nichts – Wünsche im Plan entfallen dann mit Hinweis. Widerrufen im Profil unter „KI-Funktionen“. Die App nennt dem Server bei jeder KI-Anfrage die Fassung der Einwilligung (`X-AI-Consent`), ohne lehnt er mit `403 ai_consent_required` ab. |
| **Darstellung** | Hell, dunkel oder wie das Gerät (Standard), unter 👤 Profil → 🌓 Darstellung. „Automatisch“ folgt dem iPhone, Android-Handy oder Browser und wechselt mit, sobald es sich umstellt; „Hell“ und „Dunkel“ gelten unabhängig davon – am Handy auch für Tastatur und Systemdialoge, im Browser auch für die Farbe der Browserleiste. Mit Konto gilt die Wahl auf allen eigenen Geräten. Schrift erreicht in beiden Farbschemata mindestens 4,5 : 1 Kontrast (WCAG AA). |
| **Kontakt** | Unter 👤 Profil → ✉️ Kontakt (auch unter „Impressum & Datenschutz“): Thema, Nachricht, freiwillig Name und Antwortadresse. Mit Server per E-Mail an den Betreiber bzw. in den Admin-Bereich („Nachrichten“), ohne Server über die eigene E-Mail-App. Einzelheiten unter „Kontaktformular“. |
| **Impressum & Datenschutz** | Unter 👤 Profil, in der Web-Version zusätzlich oben auf jeder Seite („Impressum“): Impressum (Angaben nach § 5 E-Commerce-Gesetz und Offenlegung nach § 25 Mediengesetz) und Datenschutzerklärung (Österreich, auf Deutsch). Die eigenen Angaben stehen an einer Stelle (`app/src/legal/angaben.ts`); solange eine fehlt, zeigt die App „Entwurf“, und die Web-Version für GitHub Pages wird nicht gebaut. |

Kreislauf: **Plan → Einkaufsliste → Abhaken → Vorrat → Kochen/Essen → Tagebuch.**

## Sprachen und Regionen

- **Oberfläche:** Deutsch, Englisch, Französisch, Italienisch, Spanisch – automatisch nach Gerätesprache, umstellbar unter 👤 Profil → Sprache & Region. Fehlende Übersetzungen fallen beim Kompilieren auf.
- **Regionale Begriffe:** In Österreich heißen Zutaten z. B. Erdäpfel, Paradeiser, Topfen, Schlagobers, Karfiol; in der Schweiz Rüebli, Poulet, Peperoni, Vollrahm, Randen – und es wird „ss“ statt „ß“ geschrieben.
- **Währung:** Euro für Deutschland/Österreich, Franken für die Schweiz (Richtpreise).
- **Rezepte übersetzen:** Jedes Rezept (auch eigene, importierte und Community-Rezepte) lässt sich per 🌐 von Claude in die eigene Sprache übersetzen; die Übersetzung wird gespeichert.
- **Neue Sprache hinzufügen:** `cd server && npm run translate-ui -- pt "Português"` lässt Claude die komplette Oberfläche übersetzen, prüft Schlüssel und Platzhalter und legt `app/src/i18n/pt.ts` an. Danach die Sprache in `app/src/i18n/index.ts` eintragen. Bitte von Muttersprachler:innen gegenlesen lassen.

## Aufbau

```
FoodTracker/
├── app/      Expo / React Native App (iOS, Android und Web, TypeScript, Expo Router)
│   ├── src/app/(tabs)/   Heute, Erfassen, Plan, Rezepte, Vorrat, Einkauf
│   ├── src/app/          Profil, Fragebogen (onboarding), Sprache & Region, Server (Adresse eintragen)
│   ├── src/app/recipe/   Rezept-Detail, Editor, Import
│   ├── src/i18n/         Übersetzungen (de, en, fr, it, es)
│   ├── src/legal/        Impressum und Datenschutzerklärung: angaben.ts (eigene Angaben, nur hier eintragen), texte.ts
│   └── test/             Tests der App-Logik (Datum, Vorrat, Einkaufsliste → Vorrat, Nährwerte, Planer, Neuplanen, Übersetzungen, Rezepttexte, Rezeptlisten, Tagebuch und Historie, Abgleich mit dem Konto, Einwilligung vor der KI)
├── docs/         SERVER-HOSTING.md (Server im Internet), GOOGLE-ANMELDUNG.md (Client-ID für „Mit Google anmelden“),
│                 MONETARISIERUNG.md (Konzept: kostenlos und Premium, Preise, KI-Kosten), TESTER.md (Anleitung für
│                 Tester:innen auf Deutsch und Englisch; app/test/testerGuide.test.ts prüft die Knopfnamen darin)
│   ├── store/    Store-Vorbereitung: Anleitung mit Kosten und Hürden (README.md), Texte für App Store und Google Play
│   │             auf Deutsch und Englisch (de.md, en.md); die Bau-Profile stehen in app/eas.json
│   └── recht/    Entwürfe für Impressum und Datenschutzerklärung (Österreich) mit Platzhaltern für die eigenen Angaben
├── marketing/clips/  Promo-Clips (Hochkant), Beitragstexte und das Aufnahme-Skript make-clips.cjs (Test der
│                     Bildnachweise: node --test marketing/clips/make-clips.test.cjs)
├── reports/      Tagesberichte der Nachtschicht als PDF (make-report.cjs, Test: node --test reports/make-report.test.cjs)
└── server/   Backend (Node, Hono, TypeScript); Dockerfile für einen Server im Internet (siehe „Server im Internet (Docker)“)
    ├── src/planner/      Zero-Waste-Planer (Simulated Annealing + Resteverwertung) und Monatsplaner
    ├── src/ai/           KI für Fotos, Kassenbons, Rezept-Import, Übersetzung, Rezeptvorschläge: Prompts in tasks.ts,
    │                     Claude oder Ollama über provider.ts (eine Stelle für alle KI-Anfragen), Einwilligung in consent.ts
    ├── src/social/       Öffentliche Angaben zu Beiträgen bei Instagram, TikTok und YouTube (nur erlaubte Hosts)
    ├── src/community/    Geteilte Rezepte und Favoriten, Fotos, Sterne und „Problem melden“ (in der Datenbank)
    ├── src/delivery/     Lieferdienst-Schnittstelle + Demo-Anbieter
    ├── src/diary/        Sicherung der Ernährungshistorie (in der Datenbank, pro Konto bzw. Gerät)
    ├── src/sync/         Abgleich von Einstellungen, Plan mit Häkchen, Vorrat, eigenen Rezepten (Fotos in den
    │                     Bildspeicher), Favoriten, Rezepttexten und eigenen Fotos der Galerie eines Kontos (userData.ts)
    ├── src/storage/      Speicherschicht: SQLite-Datei (data/foodtracker.db) oder Postgres (DATABASE_URL),
    │                     versionierte Migrationen, Tabelle für den Abgleich mit der App (sync.ts), Bildspeicher für
    │                     Fotos (images.ts, data/photos/), einmaliger Umzug aus den JSON-Dateien älterer Fassungen
    ├── src/data/         125 Zutaten (5 Sprachen, Allergene, Packungen, Haltbarkeit) und 236 Rezepte mit Küche, Foto und
    │                     Kochvideos je Sprache (videos/de.ts … es.ts, geprüft per YouTube-oEmbed)
    └── scripts/          translate-ui: neue App-Sprache mit Claude erzeugen
```

Der API-Schlüssel für Claude liegt nur auf dem Server; die App spricht ausschließlich mit dem Backend. Statt Claude
kann der Server auch Ollama nutzen – kostenlos, auf dem eigenen Rechner (siehe unten).

## Starten

### Zum Testen auf dem Laptop (Windows, kostenlos)

Der Server läuft direkt mit Node.js – XAMPP o. Ä. braucht es nicht (das bringt Apache, PHP und MySQL mit und kann den
Node-Server nicht ausführen). Als KI dient [Ollama](https://ollama.com): Open Source, kostenlos, läuft auf dem eigenen
Rechner (mit einer Grafikkarte wie der RTX 4070 Laptop mit 8 GB schnell genug, ohne dauert es länger).

Einmalig in PowerShell:

```powershell
winget install Git.Git
winget install OpenJS.NodeJS.LTS
winget install Ollama.Ollama
# ffmpeg für den Video-Import installiert start-test.cmd beim ersten Start selbst (winget install --id Gyan.FFmpeg -e)
# PowerShell schließen und neu öffnen, dann:
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned   # sonst blockiert PowerShell npm
ollama pull gemma4:e4b                                # KI-Modell, das auch Bilder versteht (rund 9,4 GB)
```

Jedes Mal: **`FoodTracker\start-test.cmd` doppelklicken** – oder eine Verknüpfung darauf (Rechtsklick auf die Datei →
„Weitere Optionen anzeigen“ → „Senden an“ → „Desktop (Verknüpfung erstellen)“). Das Skript holt zuerst selbst den
neuesten Stand (`git pull`; ohne Aktualisieren: `start-test.cmd --ohne-pull`), installiert bei Bedarf die Pakete
(`npm install` in `server` und `app`), legt beim ersten Mal `server\.env` aus `server\.env.example` an, installiert
einmalig ffmpeg für den Video-Import, falls es fehlt (mit winget, siehe „Video-Import mit Ton“), startet den
Server in einem eigenen Fenster und danach Expo. Im Expo-Fenster die Taste **`w`** öffnet die App im Browser; am iPhone
den QR-Code mit der Kamera scannen, unter Android in Expo Go (Handy und Laptop im selben WLAN).

Blockieren lokale Änderungen das Aktualisieren (meist ändern `npm install` und Expo selbst `package.json`,
`package-lock.json` und `tsconfig.json`), legt das Skript sie mit `git stash` beiseite und versucht es noch einmal;
zurückholen mit `git stash pop`, endgültig wegwerfen mit `git stash drop`. Meldet es „Aktualisieren hat nicht
geklappt“, startet es mit dem vorhandenen Stand; die Meldung von Git steht darüber.

Das Server-Fenster zeigt die Adresse im WLAN, welche KI aktiv ist (bzw. was noch fehlt) und – unter Windows – die
Firewall-Regel. Fürs iPhone muss die Windows-Firewall die Ports 3000 (Server) und 8081 (Expo) erlauben; einmalig in
PowerShell **als Administrator**:

```powershell
New-NetFirewallRule -DisplayName "FoodTracker Test" -Direction Inbound -Protocol TCP -LocalPort 3000,8081 -Profile Private -Action Allow
```

Das WLAN muss in Windows als „Privates Netzwerk“ eingestellt sein. Test am iPhone: in Safari
`http://<WLAN-Adresse>:3000/api/health` öffnen – erscheint `{"ok":true,…}`, passt alles. Im Profil der App zeigt eine
Zeile, ob der Server erreichbar ist und mit welcher KI (Claude, lokal, ohne KI).

**KI wählen** (in `server\.env`, danach den Server neu starten): Ohne Angabe nimmt der Server Claude, wenn
`ANTHROPIC_API_KEY` gesetzt ist (kostet API-Guthaben bei Anthropic), sonst Ollama, sobald es läuft – auch wenn Ollama
erst nach dem Server gestartet wird. Fest wählen mit `AI_PROVIDER=claude` oder `AI_PROVIDER=ollama`; anderes Modell
mit `OLLAMA_MODEL` (Alternative mit Bildverständnis: `qwen3-vl:8b`). Claude nimmt je Funktion das günstigste Modell, das
taugt – Haiku 5.5 für Übersetzen und „Text verbessern“, Sonnet 5.5 für Foto, Kassenbon, Import und KI-Wünsche; ändern
mit `CLAUDE_MODEL` bzw. `CLAUDE_MODEL_<FUNKTION>`. Bei jeder KI-Anfrage zeigt das Server-Fenster Modell, Dauer, Tokens
und die geschätzten Kosten („rund 0,0078 $“, bei Ollama „kostenlos“). Lokal dauert eine Antwort oft 20–90 Sekunden;
das Modell lädt der Server vorher eigens (siehe „KI ist langsam“ unten). Kommt genau dieselbe Anfrage noch einmal – dasselbe Foto, derselbe Beitrag,
dasselbe Rezept in dieselbe Sprache, etwa nach einem Verbindungsabbruch –, antwortet der Server 24 Stunden lang aus dem
Zwischenspeicher, ohne die KI erneut zu fragen (im Fenster „aus dem Zwischenspeicher … kostenlos“; nicht bei
KI-Wünschen im Plan, die sollen bei jedem neuen Plan Neues bringen; `AI_CACHE_HOURS`, `0` = aus). Mit Claude gilt ein
**Monatsdeckel** für die Kosten: Standard 5 $ im Monat für alle zusammen (`AI_BUDGET_USD_PER_MONTH`) und 1 $ je Konto
(`AI_BUDGET_USD_PER_ACCOUNT`), alle Anfragen ohne Konto zählen zusammen wie ein Konto; `0` = kein Deckel. Ist er
erreicht, melden die KI-Funktionen bis zum Monatsersten, dass das KI-Budget aufgebraucht ist (`429 ai_budget_exceeded`),
ohne Konto mit dem Hinweis aufs Anmelden; das Server-Fenster zeigt nach jeder Anfrage „diesen Monat … von …“ und beim
Start unter „KI-Monatsdeckel“ den Stand. Eine abgebrochene Anfrage an Claude zählt geschätzt wie eine vollständige
Antwort – was Anthropic davon berechnet, verrät die API nicht. Ollama kostet nichts und zählt nicht. Ohne KI melden Foto, Kassenbon, Import, Übersetzen und KI-Wünsche „Auf dem
Server ist keine KI eingerichtet“ – alles andere geht auch so. Alle Variablen erklärt `server/.env.example`. Vor der
ersten KI-Funktion fragt die App einmal um Erlaubnis (widerrufbar im Profil unter „KI-Funktionen“); KI-Anfragen ohne
Einwilligung lehnt der Server ab (`403 ai_consent_required`, Header `X-AI-Consent`).

**KI ist langsam (Ollama):** Beim Start lädt der Server das Modell vor; das Server-Fenster meldet, sobald es bereit ist,
und ob es auf der Grafikkarte rechnet („rechnet auf der Grafikkarte (5,3 von 6,6 GB im Grafikspeicher)“) oder
größtenteils auf dem Prozessor – dann dauern Antworten oft Minuten statt Sekunden, und Importe können am Zeitlimit
scheitern. Ein Teil im Arbeitsspeicher ist normal (im Beispiel der Ollama-Doku liegt rund ein Fünftel von gemma4
dort). Dasselbe zeigt `ollama ps` in der Spalte PROCESSOR (z. B. „19%/81% CPU/GPU“), `/api/health` unter `ai.memory`
und die Server-Zeile im Profil der App. Was helfen kann:

1. Ollama und den NVIDIA-Treiber aktualisieren: `winget upgrade Ollama.Ollama`; Ollama braucht unter Windows einen
   NVIDIA-Treiber ab 551.61 (`nvidia-smi` zeigt oben „Driver Version“). Danach Ollama neu starten (Symbol unten rechts →
   Quit, dann aus dem Startmenü) und den Server ebenso.
2. Laptop ans Netzteil und die Grafikkarte nicht abschalten (Energiesparmodus bzw. ein Modus „nur integrierte Grafik“
   im Programm des Herstellers). Programme schließen, die viel Grafikspeicher belegen – `nvidia-smi` listet sie.
3. Welche Grafikkarte Ollama gefunden hat, steht beim Start von Ollama in `%LOCALAPPDATA%\Ollama\server.log` (Win+R,
   `explorer %LOCALAPPDATA%\Ollama`). Nimmt es die eingebaute Grafik statt der NVIDIA-Karte, laut Ollama-Doku die
   Windows-Umgebungsvariable `GGML_VK_VISIBLE_DEVICES` auf die Nummer der NVIDIA-Karte setzen (oder Vulkan mit
   `OLLAMA_VULKAN=0` ausschalten), dann Ollama neu starten.

Fürs Laden hat der Server 5 Minuten, für die Antwort danach `OLLAMA_TIMEOUT_SECONDS` (Standard 240, höchstens 300). Das
Modell bleibt nach der letzten Anfrage 30 Minuten im Speicher (`OLLAMA_KEEP_ALIVE`, z. B. `2h`, `-1` = bis Ollama beendet
wird); danach lädt die nächste KI-Funktion es neu, und die App zeigt solange „Die KI wird gestartet …“.

**Instagram:** Instagram gibt die Beschreibung ohne Anmeldung oft nicht heraus. Dann die Caption des Beitrags
kopieren und beim Import ins Feld „Beschreibung“ einfügen – oder das Reel speichern bzw. beim Abspielen eine
Bildschirmaufnahme machen und unter „Gespeichertes Video“ auswählen.

**Video-Import mit Ton (optional):** Mit ffmpeg wertet der Server hochgeladene Videos selbst aus – Standbilder für
Texteinblendungen, dazu den Ton. ffmpeg (mit ffprobe) installiert `start-test.cmd` beim Start einmalig mit
`winget install --id Gyan.FFmpeg -e`, falls `npm run ffmpeg:check` (im Ordner `server`) es nicht findet. Der Server sucht
es im PATH und danach selbst in den Ordnern von winget (`%LOCALAPPDATA%\Microsoft\WinGet` bzw.
`C:\Program Files\WinGet`) – der PATH dorthin gilt erst in neuen Fenstern und zeigt bei diesem Paket manchmal auf den
falschen Ordner. Liegt ffmpeg woanders, in `server\.env` `FFMPEG_PATH` eintragen; dann sucht der Server nur dort. Aktuell
halten mit `winget upgrade Gyan.FFmpeg` – der Server liest damit Videos von anderen, sobald er über den Tunnel erreichbar
ist. Damit die KI auch das **Gesprochene** bekommt, braucht es zusätzlich einen
Whisper-Server, z. B. [whisper.cpp](https://github.com/ggml-org/whisper.cpp) (Open Source, kostenlos, läuft auf dem
Prozessor oder der Grafikkarte): unter „Releases“ die Windows-Fassung herunterladen (mit NVIDIA-Grafikkarte die mit
„cublas“ im Namen; welche Dateien eine Version anbietet, ändert sich), entpacken, ein mehrsprachiges Modell laden (z. B.
`ggml-small.bin` von [huggingface.co/ggerganov/whisper.cpp](https://huggingface.co/ggerganov/whisper.cpp), rund
470 MB; ohne „.en“ im Namen, sonst nur Englisch) und im entpackten Ordner starten:

```powershell
.\whisper-server.exe -m ggml-small.bin --host 127.0.0.1 --port 8080
```

Dann in `server\.env` die Zeile `WHISPER_URL=http://127.0.0.1:8080` einschalten und den Server neu starten. Die
Startmeldung zeigt unter „Video-Import“, ob ffmpeg gefunden wurde und ob das Gesprochene erkannt wird. Ohne Whisper
liest die KI nur Bilder und Beschreibung – bei Reels mit eingeblendeten Zutaten reicht das oft. Ungeprüft unter
Windows (die Nachtschicht hat nur Linux); bitte melden, wenn etwas hakt.

### Von Hand (alle Systeme)

Voraussetzungen: Node.js 22+, für die App die **Expo Go**-App für SDK 58 auf dem Handy oder ein iOS-/Android-Simulator.

```bash
# Backend – Einstellungen in server/.env (Vorlage: server/.env.example), z. B. ANTHROPIC_API_KEY oder Ollama
cd server
npm install
npm start                              # http://localhost:3000, alle Daten in data/foodtracker.db, Fotos als Dateien in data/photos/

# App (zweites Terminal)
cd app
npm install
npx expo start
```

Optional für Instagram: `META_OEMBED_TOKEN` (APP_ID|CLIENT_TOKEN einer Meta-App) in `server/.env`.

QR-Code mit der Kamera (iOS) bzw. Expo Go (Android) scannen. Handy und Rechner müssen im selben WLAN sein.
Die App findet den Server automatisch (gleicher Rechner, Port 3000); einen anderen nennt man ihr wie unter
„Server-Adresse“ beschrieben.

### Server im Internet (Docker)

Für einen Server, den auch andere erreichen, liegt in `server/` ein **Dockerfile**: Node.js 26 mit dem fertig
übersetzten JavaScript (`npm run build` → `dist/`), ohne Quelltext und Werkzeuge zum Bauen, läuft nicht als root.
Zum Testen auf dem Laptop braucht es Docker nicht (`start-test.cmd`). **Schritt für Schritt** für zwei kostenlose Wege –
Laptop mit Cloudflare Tunnel oder Render mit Neon, samt KI vom Laptop: [`docs/SERVER-HOSTING.md`](docs/SERVER-HOSTING.md).

```bash
cd server
docker build -t foodtracker-server .
docker run -d --name foodtracker -p 3000:3000 -v foodtracker-data:/app/data foodtracker-server
```

- **Einstellungen** als Umgebungsvariablen (`docker run -e NAME=Wert` bzw. in den Einstellungen des Hosters), dieselben
  wie in `server/.env.example`. Eine `.env` kommt nie ins Image: `.dockerignore` lässt nur `package*.json`,
  `tsconfig*.json` und `src/` hinein.
- **Daten:** Ohne `DATABASE_URL` liegen SQLite-Datei und Fotos in `/app/data` – dafür das Volume (`-v`), sonst sind sie
  weg, sobald der Container ersetzt wird. Hoster ohne dauerhafte Dateien brauchen `DATABASE_URL` (Postgres) und für die
  Fotos einen Objektspeicher (`S3_*`, nächster Abschnitt).
- **Web-Version (CORS):** Im Image ist `CORS_ORIGINS=https://bennitut.github.io` voreingestellt – die Web-Version auf
  GitHub Pages darf den Server aus dem Browser nutzen. Für eigene Domains die Variable setzen und die Pages-Adresse mit
  aufzählen, jede Domain einzeln (mit und ohne `www`), z. B.
  `CORS_ORIGINS=https://bennitut.github.io,https://example.org,https://www.example.org`. Die Startmeldung zeigt unter
  „Browser (CORS)“, was gilt; `localhost` und Adressen im eigenen Netz sind immer erlaubt.
- **Betrieb:** Das Image setzt `NODE_ENV=production` – `ALLOW_DEV_LOGIN` wirkt dann nicht (sonst könnte sich jede:r
  unter jedem Namen anmelden; die Startmeldung sagt es). Hinter dem HTTPS-Proxy des Hosters `TRUST_PROXY` setzen,
  damit die Rate-Limits die echten Adressen sehen – bei Render `TRUST_PROXY=cloudflare` (siehe „Sicherheit“ unten). KI: `ANTHROPIC_API_KEY` (kostet API-Guthaben) oder `OLLAMA_URL` und
  `OLLAMA_API_KEY` auf die Weiterleitung zu Ollama auf einem Rechner mit Grafikkarte (`npm run ollama:relay`,
  „KI vom Laptop“ unten); den Schlüssel schickt der Server nur über https (im eigenen Netz auch http), sonst startet er
  nicht.
- **Health-Check:** `GET /api/health/live` antwortet mit `{"ok":true}`, sobald der Server bereit ist – ohne Datenbank
  und KI zu fragen (eine kostenlose Datenbank wie Neon darf schlafen, solange niemand die App nutzt, und Ollama hinter
  einem Tunnel bekommt keine Anfragen). Docker prüft ihn alle 30 Sekunden (`docker ps` zeigt „healthy“), beim Hoster
  denselben Pfad als Health-Check eintragen. `/api/health` sagt zusätzlich, welche KI nutzbar ist (Profilzeile der App).
- **Video-Import:** Das Image bringt ffmpeg mit (Debian-Paket; macht es rund 460 MB größer, insgesamt rund 1 GB).
  Das Gesprochene erkennt der Server nur mit einem Whisper-Server (`WHISPER_URL`, „Instagram, TikTok und YouTube“) –
  auf einem kostenlosen Cloud-Dienst ohne Grafikkarte gibt es den meist nicht; dann liest die KI Standbilder und
  Beschreibung.
- **Ohne Docker** (Hoster mit Node.js): `npm ci --include=dev && npm run build`, gestartet mit `npm run start:prod`
  (Node mit `dist/index.js`, ohne `tsx`); `NODE_ENV=production` dann selbst setzen, für den Video-Import ffmpeg
  installieren.

### Sicherheit im Internet

Was der Server selbst tut, damit er gefahrlos im Internet stehen kann (Vorrang 1, 9.3; `src/http/security.ts`,
`src/http/rateLimit.ts`, `src/http/proxy.ts`, `src/log.ts`):

- **Nur über https:** Kommt eine Anfrage laut Proxy unverschlüsselt aus dem Internet (`X-Forwarded-Proto` bzw.
  `CF-Visitor` „http“), leitet der Server GET auf https um und lehnt alles andere mit `403 https_required` ab; über https
  schickt er HSTS mit (der Browser fragt die Adresse danach ein Jahr lang nur über https). Im eigenen Netz ohne Proxy
  bleibt http, wie es ist. Die App nimmt unter 👤 Profil → Server keine Adresse mit `http://` ins Internet an (Passwort
  und Daten gingen sonst unverschlüsselt) – nur Rechner im eigenen Netz.
- **Header jeder Antwort:** `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`
  und `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'` – der Server liefert nur JSON und Fotos.
- **Rate-Limits** (im Speicher, je IP-Adresse; IPv6 je /64-Netz): alle Anfragen bis 600 auf einmal, auf Dauer 2 pro
  Sekunde (außer `/api/health/live`); KI-Anfragen (Foto, Kassenbon, Import, Übersetzen, „Text verbessern“, Plan)
  höchstens `AI_REQUESTS_PER_HOUR` pro Stunde je Adresse **und** je Konto (Standard 40, `0` = ohne Grenze; Antworten
  aus dem KI-Zwischenspeicher zählen mit), dazu mit Claude der Monatsdeckel für die Kosten (oben, „KI wählen“); Fotos,
  geteilte Rezepte und Meldungen 60 pro Stunde; die Sicherung des Tagebuchs ohne Konto 20 000 Einträge pro Stunde (eine
  Geräte-ID kann sich jede:r ausdenken). Dazu wie bisher Anmelden, Registrieren und „Passwort vergessen?“. Darüber
  antwortet der Server mit `429` und `Retry-After`; die App nennt die Wartezeit.
- **Größengrenzen je Schnittstelle** statt 30 MB für alles: Abgleich mit dem Konto 32 MB, Rezept-Import 24 MB, Foto
  bzw. Kassenbon 12 MB (die App schickt verkleinerte Fotos, meist unter 1 MB – die Grenze bleibt für ältere Fassungen),
  Plan 8 MB, Sicherung des Tagebuchs 4 MB, geteiltes Rezept 2 MB, Foto der Galerie 1 MB, alles
  andere 512 KB; darüber `413 payload_too_large`. Ausnahme: Das Video beim Rezept-Import schreibt der Server Stück für
  Stück in eine Datei und begrenzt es dabei selbst (`VIDEO_MAX_MB`) – die allgemeine Grenze puffert Anfragen ohne
  Content-Length ganz im Arbeitsspeicher.
- **Platz für Fotos je Konto** (`PHOTO_QUOTA_MB`, Standard 50, `0` = ohne Grenze): Fotos eigener Rezepte, „Nur
  ich“-Fotos, Fotos in der Galerie und geteilte Rezepte zählen zusammen (`storage/photoQuota.ts`; die Größe je Datei
  steht in der Tabelle `image_sizes`). Darüber speichert der Abgleich das Rezept bzw. Foto ohne das neue Bild – es bleibt
  auf dem Gerät, die Antwort nennt es unter `photoQuota` –, Galerie und Teilen antworten mit `413 storage_full`.
  `GET /api/storage` nennt einem Konto den belegten Platz. Die App zeigt ihn unter 👤 Profil → 🔐 Konto („📷 Fotos im
  Konto: 12,3 von 50 MB“, ältere Server ohne die Schnittstelle: keine Zeile); hatte im Abgleich ein Foto keinen Platz,
  steht auf „Heute“ und im Profil, dass neue Fotos vorerst nur auf dem Gerät bleiben, bis ein neues Foto wieder Platz
  hat. Ein öffentliches Foto für die Galerie, das der Server ablehnt, speichert sie privat und zeigt seine Meldung
  (`lib/photoSpace.ts`). Fotos, die keinen Platz hatten, gehen erst wieder mit, wenn sich ihr Rezept bzw. Foto ändert.
- **Öffentliche Fotos und geteilte Rezepte nur mit Konto** (Backlog V0.3 Teil 2): `POST /api/recipes/<id>/photos` und
  `POST /api/community/recipes` antworten ohne Anmeldung mit `401 account_required` (die App sagt dann, dass es ein Konto
  braucht und wo man sich anmeldet), mit abgelaufener Sitzung mit `401 auth_invalid_token` – nichts landet mehr unter
  einer frei erfindbaren Geräte-Kennung. So hängen Löschen von jedem Gerät, Moderation (ein Admin sperrt das Konto) und
  der Platz für Fotos an einem Konto. Was ein Gerät früher ohne Konto geteilt hat, löscht es weiter mit seiner
  Geräte-Kennung; beim Anmelden kommt es ins Konto. Sterne, Favoriten und „Problem melden“ gehen weiter ohne Konto.
- **Fotos in Admin-Änderungen nur aus dem eigenen Projekt** (Backlog V0.3 Teil 4, `src/admin/recipeImage.ts`): Ändert
  ein Admin ein Katalogrezept (`PUT /api/admin/recipes/<id>`), nimmt der Server als Foto nur ein Katalogfoto aus
  `src/data/recipeImages.ts` – für jedes hat die App eine eigene Datei; Bildnachweis und Quelle setzt der Server dazu –
  oder ein eigenes Foto als data-URI mit einem echten JPEG, PNG oder WebP darin, so wie es der Editor schickt. Jede
  andere Adresse lehnt er mit `400 foreign_image` ab (die App rät dem Admin, das Foto zu entfernen oder ein eigenes zu
  wählen), eine data-URI ohne Bild mit `400 invalid_image`; von der Änderung wird dann nichts gespeichert. Die App lüde
  ein solches Foto sonst von dort, der Anbieter erführe die IP-Adresse aller, die das Rezept öffnen, und Abschnitt 4
  der Datenschutzerklärung stimmte nicht mehr. Neue Katalogfotos kommen deshalb in `recipeImages.ts`, danach `npm run
  photos:recipes`.
- **Protokoll ohne Geheimnisse:** Unerwartete Fehler stehen ohne E-Mail-Adressen, Tokens, Passwörter, Schlüssel und
  Zugangsdaten in Adressen im Protokoll, nur mit dem Muster der Route (ohne Suchbegriffe). Kaputtes JSON ist ein
  `400 invalid_request` und landet gar nicht im Protokoll (die Meldung von `JSON.parse` enthält den Anfang des Textes).
- **`TRUST_PROXY`** – welchem Header der Server die Adresse für die Rate-Limits entnimmt:

  | Wert | Header | Wofür |
  |---|---|---|
  | (leer) | keiner, die Adresse der Verbindung | Laptop im WLAN, ohne Proxy |
  | `cloudflare` | nur `CF-Connecting-IP` (Cloudflare setzt ihn selbst und ersetzt, was mitkam) | Cloudflare Tunnel (Weg a), Render (läuft laut Berichten hinter Cloudflare) |
  | `1` … `10` | der n-te Eintrag von hinten in `X-Forwarded-For` | ein anderer Proxy davor (nginx, Caddy …; Tailscale Funnel vermutlich `1` – nicht dokumentiert, ungeprüft) |

  Anderes lässt den Server nicht starten. Passt der Wert nicht zum Weg der Anfragen (Anfragen über Cloudflare ohne
  `TRUST_PROXY`, `cloudflare` ohne Cloudflare davor, Cloudflare meldet eine andere Adresse als `X-Forwarded-For`), sagt
  der Server es einmal im Fenster bzw. Protokoll – ohne Adressen zu nennen. Die Startmeldung zeigt unter „Rate-Limit“,
  was gilt.
- **Keine Geheimnisse im Repository:** `.env`, `.env.*` (außer `.env.example`), Datenbanken und `server/data/` stehen
  in `.gitignore`; der Test `test/repoSecrets.test.ts` prüft alle eingecheckten Dateien auf Schlüssel, Passwörter in
  Adressen, private Schlüssel und solche Dateien.

### Fotos im Objektspeicher

Kostenlose Cloud-Dienste wie Render verlieren Dateien bei jedem Neustart – bei Render gratis auch, wenn der Server nach
15 Minuten ohne Anfrage schläft. Dort liegen die Daten in Postgres (`DATABASE_URL`) und die Fotos in einem
**Objektspeicher mit S3-Schnittstelle** (`src/storage/objectStorage.ts`), eingestellt mit vier Variablen (Vorlage mit
Erklärungen in `server/.env.example`):

```env
S3_ENDPOINT=https://<Konto-ID>.r2.cloudflarestorage.com
S3_BUCKET=foodtracker-fotos
S3_ACCESS_KEY_ID=…
S3_SECRET_ACCESS_KEY=…
```

- **Region:** steht bei Cloudflare R2 (`auto`), Backblaze B2 und Neon in der Adresse, sonst `S3_REGION` (z. B.
  `eu-central-1`). Mit `S3_PREFIX=fotos/` liegen die Fotos in einem Ordner im Bucket. Adressen immer im Pfad-Stil
  (`https://<Endpoint>/<Bucket>/<Schlüssel>`) – das können alle hier genannten Anbieter, Neon und Supabase nur so.
- **Privat:** Die App holt jedes Foto weiter beim Server (`GET /api/images/<Schlüssel>`), der Bucket muss nicht
  öffentlich sein. Der Schlüssel braucht in diesem Bucket Lesen, Schreiben, Löschen und Auflisten, mehr nicht.
- **Beim Start** speichert, liest und löscht der Server eine kleine Probe und liest ein Foto, das es nicht gibt (muss
  als „gibt es nicht“ kommen, nicht als „Zugriff verweigert“). Stimmt etwas nicht, startet er nicht und sagt, welche
  Variable vermutlich falsch ist. Die Startmeldung zeigt „Fotos: Objektspeicher (S3) <Bucket> bei <Adresse>“, nie die
  Schlüssel. Netzfehler und HTTP 429/5xx wiederholt er bis zu zweimal.
- **Umzug:** Server beenden, dann in `server/` mit den S3-Variablen in `server/.env`:
  `npm run photos:copy -- in-objektspeicher` kopiert die Fotos aus `data/photos/` (bzw. `PHOTOS_DIR`) in den Bucket,
  `npm run photos:copy -- in-ordner` zurück. Kopiert nur, was im Ziel fehlt, löscht nichts, darf beliebig oft laufen.
  Fotos und Datenbank gehören zusammen: Die Datenbank kennt nur die Schlüssel der Fotos.
- **Ohne AWS-SDK:** Die Signatur (AWS Signature Version 4, `src/storage/sigv4.ts`) rechnet der Server selbst – geprüft
  mit den Beispielen der AWS-Doku und gegen einen nachgebauten Objektspeicher, der jede Signatur nachrechnet.

Kostenlose Anbieter (Stand 27.11.2026 laut ihren Seiten – Angebote ändern sich, vor dem Anlegen nachsehen):

| Anbieter | Gratis | Kreditkarte | Gut zu wissen |
|---|---|---|---|
| [Neon](https://neon.com/docs/storage/overview) Object Storage | 5 GB pro Projekt | laut Doku nur fürs AI Gateway, nicht für Object Storage | Ein Konto für Datenbank und Fotos (Weg b mit Neon). Datentransfer 5 GB im Monat zusammen mit der Datenbank – auch jedes Foto, das der Server abholt. Bucket gehört zu einem Branch (den Haupt-Branch nehmen), Region z. B. Frankfurt. Adresse in der Konsole, Schlüssel mit `neon credentials create --scope storage:read --scope storage:write`. |
| [Cloudflare R2](https://developers.cloudflare.com/r2/pricing/) | 10 GB, 1 Mio. Schreib- und 10 Mio. Lese-Anfragen im Monat, Abruf kostenlos | laut Anleitungen zum Einschalten eine Zahlungsmethode (Kreditkarte oder PayPal), auch im Gratis-Rahmen | Schlüssel: R2-API-Token „Object Read & Write“ nur für diesen Bucket. Daten in der EU: Bucket mit EU-Jurisdiktion, Adresse dann `https://<Konto-ID>.eu.r2.cloudflarestorage.com`. |
| [Backblaze B2](https://www.backblaze.com/cloud-storage/pricing) | 10 GB, Abruf bis zum Dreifachen der gespeicherten Menge kostenlos | auf der Preisseite nicht erwähnt – beim Anmelden prüfen | Region wird beim Anmelden gewählt (EU: `eu-central-003`), Adresse `https://s3.<Region>.backblazeb2.com`. „Application Key“ nur für diesen Bucket. |
| [Supabase](https://supabase.com/pricing) Storage | 1 GB, 5 GB Datentransfer | auf der Preisseite nicht erwähnt | Passt zur Datenbank bei Supabase. Gratis-Projekte pausieren nach einer Woche ohne Nutzung. Adresse, Region und Schlüssel in den Storage-Einstellungen unter „S3 Connection“. |

### KI vom Laptop für den Server im Internet

Ein Cloud-Server ohne Grafikkarte kann die KI auf dem Laptop nutzen – kostenlos, solange der Laptop läuft. Ollama selbst
kennt keine Schlüssel und darf nie direkt ins Internet; davor sitzt deshalb eine kleine Weiterleitung
(`src/ai/relay.ts`):

```bash
cd server
npm run ollama:relay                                # nur auf 127.0.0.1:11435, legt beim ersten Start OLLAMA_RELAY_KEY in server/.env an
cloudflared tunnel --url http://127.0.0.1:11435     # zweites Fenster: https-Adresse für den Server im Internet
```

Beim Server im Internet `OLLAMA_URL` (Adresse des Tunnels), `OLLAMA_API_KEY` (= `OLLAMA_RELAY_KEY`) und
`AI_PROVIDER=ollama` setzen. Die Weiterleitung lässt nur `GET /api/tags`, `GET /api/version`, `GET /api/ps` und
`POST /api/chat` durch, dazu `POST /api/generate` nur zum Laden des Modells (kein Prompt; kein Herunterladen oder Löschen
von Modellen), nur mit `Authorization: Bearer <Schlüssel>`, bis 32 MB pro Anfrage, und
gibt weder den Schlüssel noch andere Header an Ollama weiter. Lehnt sie den Schlüssel ab, sagen es die Startmeldung und
`/api/health` (`reason: "unauthorized"`). Einzelheiten und Grenzen (wechselnde Adresse beim Quick Tunnel, Cloudflare
bricht nach 125 Sekunden ohne Antwort ab): [`docs/SERVER-HOSTING.md`](docs/SERVER-HOSTING.md), „KI vom Laptop“.

### Server-Adresse

Mit welchem Server die App spricht, steht unter 👤 Profil → **🖥️ Server**. Reihenfolge:

1. **Im Profil eingetragen:** Adresse eingeben (z. B. `https://foodtracker.onrender.com` oder `192.168.1.20:3000` –
   ohne `http://` nimmt die App für Adressen im eigenen Netz http, sonst https; eine kopierte Test-Adresse
   `…/api/health` wird gekürzt), **„Prüfen und verwenden“**. Geprüft wird mit `GET /api/health` ohne Geräte-ID und
   ohne Anmeldung; antwortet dort kein FoodTracker-Server (Gratis-Server schlafen manchmal bis zu einer Minute), bietet
   die App „Trotzdem verwenden“ an. „Zurück zur Standard-Adresse“ nimmt den Eintrag wieder heraus. Gespeichert wird
   die Adresse auf dem Gerät unter einem eigenen Schlüssel – nie im Abgleich mit dem Konto.
2. **`EXPO_PUBLIC_API_URL` beim Start bzw. Bauen:** am einfachsten eine Datei `app/.env.local` mit der Zeile
   `EXPO_PUBLIC_API_URL=https://foodtracker.onrender.com` (Expo liest sie bei `npx expo start` und `npx expo export`;
   `.env*.local` wird nicht eingecheckt) oder in PowerShell `$env:EXPO_PUBLIC_API_URL="https://…"; npx expo start
   --clear` bzw. in bash `EXPO_PUBLIC_API_URL=https://… npx expo start --clear`. Nach einer Änderung mit `--clear`
   starten, sonst nimmt Metro den alten Wert aus dem Zwischenspeicher. `EXPO_PUBLIC_API_URL=off` heißt „ohne Server“
   (so sieht man den Offline-Modus auch in Expo Go).
3. **Sonst** beim Entwickeln der Rechner, auf dem Expo läuft (Port 3000; der Laptop im WLAN), in der exportierten
   Web-Version keiner.

Für die Web-Version auf GitHub Pages: im Repository unter Settings → Secrets and variables → Actions → **Variables**
die Variable `FOODTRACKER_API_URL` mit der Adresse des Servers anlegen – der Pages-Workflow baut dann mit
`EXPO_PUBLIC_API_URL`. Seit 18.12.2026 ist sie Pflicht: Im Impressum steht das Kontaktformular, und das braucht einen
Server – ohne Variable bricht der Workflow ab und nennt sie. Der Server braucht dafür https und `CORS_ORIGINS=https://bennitut.github.io` (im Docker-Image
voreingestellt; eine Seite über https darf keinen Server ohne https fragen, die App sagt das auch, wenn man so eine
Adresse einträgt).

Beim Wechsel meldet die App beim bisherigen Server ab (das Token gehört ihm und geht nie an einen anderen Server) und
nutzt beim neuen eine eigene Geräte-ID – ein anderer Server erfährt so nie die Geräte-ID, mit der das Gerät beim
Standard-Server ohne Konto seine Daten verwaltet; beim Zurückwechseln gilt die alte wieder. Tagebuch, Plan, Vorrat und
Rezepte bleiben auf dem Gerät und gleichen sich mit dem neuen Server ab (mit Konto nach dem Anmelden dort). Hat der
Server eine andere Datenbank als beim letzten Abgleich, gleicht die App von vorn ab (siehe „Datenbank“, Kennung).

**Ohne Server** funktionieren Rezepte, Ernährungsplan, Tauschen/Fixieren, Vorrat und Tagebuch trotzdem:
Katalog und Zero-Waste-Planer sind in die App eingebaut. Den Server braucht man nur für Foto-/Bon-Erkennung,
KI-Rezepte, Import, Übersetzen und Community.

**Im Browser:** In `npx expo start` die Taste `w` drücken (Entwicklung, nutzt den Server auf demselben Rechner).
`npm run web:export` baut die statische Web-Version nach `app/dist/` – eine Single-Page-App, die ohne Server
läuft und auf jedem Webspace liegen kann (Direktlinks wie `/plan` brauchen eine Weiterleitung auf `index.html`).
Daten bleiben im Browser (localStorage). „Foto aufnehmen“ öffnet im Handy-Browser die Kamera, am PC einen
Dateidialog; Einzelbilder aus Videos schneidet der Browser selbst (`<video>` und `<canvas>`; MP4 mit H.264 und WebM
gehen überall, HEVC-Videos vom iPhone nur, wo der Browser sie abspielen kann), die Apple-Anmeldung gibt es nur in der
App. Installiert auf Android, erscheint FoodTracker im „Teilen“-Menü (Web Share Target): Ein geteilter Link öffnet den
Rezept-Import. Ohne fest eingetragenen
Server (`EXPO_PUBLIC_API_URL` beim Export) fragt die Web-Version keinen Server an; Foto-/Bon-Erkennung, Import,
Übersetzen, Community, Bewertungen, „Problem melden“, „Text mit KI verbessern“ und die Anmeldung zeigen
dann „🚧 Bald verfügbar“ statt einer Fehlermeldung, eigene Fotos bleiben privat, das Feld für KI-Wünsche im Plan und
„Liefern lassen“ sind ausgeblendet. Lokal ansehen: `npm run web:export`, dann `npx expo serve` (liefert `dist/` aus; bei `/` anfangen,
Direktlinks geben dort 404).

**Online (GitHub Pages):** https://bennitut.github.io/Bennitut/ – der Workflow `.github/workflows/foodtracker-pages.yml`
baut und veröffentlicht die Web-Version bei jedem Push auf `feature/food-tracker-app`, der die App ändert.
Einmalig einrichten: siehe Kopf der Workflow-Datei. Lokal nachbauen: `npm run web:pages` (Unterpfad `/Bennitut`,
Ergebnis in `app/dist-pages/` samt `404.html` für Direktlinks), prüfen mit `npm run web:smoke -- dist-pages`.
`npm run web:pages` (und damit der Workflow) bricht ab, solange in `app/src/legal/angaben.ts` Angaben für das Impressum
fehlen – es listet sie auf. Nur zum Ausprobieren auf dem eigenen Rechner: `npm run web:pages -- --entwurf`.

**Windows: „Keine Verbindung zum Server“** – am Handy blockiert meist die Windows-Firewall Port 3000 (Regel siehe
oben); im Browser am selben Rechner läuft der Server vermutlich nicht (Server-Fenster offen?). Der Server erlaubt
Anfragen aus dem Browser (CORS) von `localhost`, `127.0.0.1` und Adressen im eigenen Netz, weitere über `CORS_ORIGINS`.

Für App-Store-/Play-Store-Builds: `app/eas.json` hat die Profile development, preview (zum direkten Installieren, auf
Android als APK) und production (für die Stores). Was es kostet, welche Konten nötig sind, die Hürden (u. a. 12
Tester:innen für 14 Tage bei Google Play) und die Store-Texte: [`docs/store/README.md`](docs/store/README.md). Gebaut
und eingereicht ist noch nichts.

## Tests

```bash
cd server && npm run check   # Typecheck + Tests
cd app && npm run check      # Typecheck + Lint (ESLint, ohne Warnungen) + Tests der App-Logik
cd app && npm run web:export && npm run web:smoke   # Web-Version bauen und im Browser durchklicken
cd app && npm run web:pages && npm run web:smoke -- dist-pages   # dasselbe wie auf GitHub Pages (/Bennitut/)
                                                                 # (solange Impressum-Angaben fehlen: web:pages -- --entwurf)
cd app && npm run web:account   # Konten und Einwilligung vor der KI im Browser mit echtem Server (eigener Port 3917,
                                # leere Daten im Temp-Ordner)
cd app && npm run web:e2e       # Ende zu Ende wie beim Ausprobieren: Konto, Daten, abmelden, Browserdaten löschen,
                                # anmelden – alles wieder da; Rezept aus einem Testvideo mit Ton (Port 3919, braucht ffmpeg)
cd app && npm run web:google    # „Mit Google anmelden“ im Browser mit nachgebautem Google und Testschlüssel (Port 3921)
cd app && npm run web:household # Karte „🏠 Haushalt“ mit echtem Server und zwei Konten, hell und dunkel (Port 3923)
cd server && npm run docker:smoke   # Docker-Image bauen und als Container prüfen (braucht Docker und curl)
node --test marketing/clips/make-clips.test.cjs   # Bildnachweise der Promo-Clips (ohne Browser und ffmpeg)
```

Einzeln: `npm run typecheck` und `npm test` (in beiden Ordnern) bzw. `npm run lint` (App).
Die Tests der App (`app/test/`) laufen mit dem Test-Runner von Node (`node:test`, TypeScript über `tsx`) in wenigen
Sekunden – ohne Simulator und ohne native Module. Sie prüfen die Datumslogik in mehreren Zeitzonen (auch an den Tagen
der Zeitumstellung), Vorrat und Haltbarkeit, „Was kann ich damit kochen?“ (was der Plan noch braucht, zählt nicht;
Essgewohnheiten; bald Ablaufendes zuerst; was fehlt, in ganzen Packungen; die Abschnitte des Bildschirms und der Hinweis
auf Verplantes; beim Einplanen die Tage ab heute, was ein Tipp je Mahlzeit tut, was bis zum gewählten Tag abläuft,
was sich auf der Einkaufsliste ändert und welcher Vorrat dem Plan unbekannt ist; Fehlendes auf der Einkaufsliste: je Zutat eine Zeile „Zusätzlich“, dasselbe Rezept nicht doppelt, ganze Packungen, abhaken und buchen, mit dem Konto abgeglichen – Buchen und „✕“ als Löschmarke, nichts zweimal im Vorrat; die Einkaufsliste nach Laden sortiert: Reihenfolge lesen und ergänzen, verschieben, je Laden speichern, Läden vom anderen Gerät, Abgehaktes unten; mehrere Läden: wählen, Chips, Namen prüfen, hinzufügen, umbenennen, löschen – der letzte bleibt), Nährwerte und Kalorienbedarf, den
Planer so, wie die App ihn ohne Server
aufruft (mit den Einkaufslisten ist jedes Gericht kochbar), Neuplanen und Tauschen (Startdatum, fixierte Gerichte,
Vergangenes und Gegessenes bleibt ohne 🔒, der Haken „Gegessen“ wandert mit dem Gericht), Änderungen einzelner Tage
samt Gästen und doppelt gekochten Gerichten (jede Woche wird unabhängig nachgerechnet und ist kochbar, auch nach Serien
zufälliger Änderungen und nach Neuplanen, Tauschen und „Rest der Woche neu berechnen“; Reste kaufen nichts ein und
hängen an ihrem Gericht, auch über eine Wochengrenze; im Tagesdialog bietet „🍳 Doppelt kochen“ genau die Plätze ohne
Grund an, die `cookDouble` annimmt, vorgewählt das Mittagessen am nächsten Tag; Vorrat, den der Plan nicht kennt,
nimmt ein doppelt gekochtes Gericht auch für die Reste, höchstens seinen Bedarf; nach dem Einplanen sagt die Bestätigung,
ob es sich doppelt kochen lässt, wo die Reste stehen und was für sie wegfällt; mit „Reste einplanen“ kochen die
Abendessen doppelt für das Mittagessen am nächsten Tag, der Monat bleibt kochbar, und nach dem Tauschen bleiben die
Reste eines schon gekochten Abendessens stehen; Fragebogen und Profil sagen „aus“, „an“ bzw. „wirkt nur mit Mittag- und
Abendessen“; „Neu planen“ am Tag nach dem Doppelt-Kochen behält die Reste als Reste von vor dem Plan – ohne Einkauf, jede
Woche unabhängig nachgerechnet, auch nach „Rest der Woche neu berechnen“; Gäste teilen sich, was gekocht ist; Reste, die
nicht passen, sind ein eigenes Gericht),
die Übersetzungen (gleiche Platzhalter in allen Sprachen, kein doppeltes Emoji in Kartentiteln), die Rezepttexte
je Sprache (Fallback auf Englisch, wann „Übersetzen“ erscheint, mit KI verbesserte Texte), die langen Rezeptlisten
(„Entdecken“ und Tauschen zeigen zuerst 30 Rezepte, Sortierung nach Bewertung), die Links beim Rezept-Import (Link in
geteiltem Text finden, Plattform nach Host ohne Täuschung, Tracking entfernen, Plattformen des Servers) und die
Einzelbilder aus Videos (Zeitpunkte, Größe, Dauer im Browser in Sekunden) und „Abgehaktes in den Vorrat“ (ganze
Packungen, nichts doppelt – auch nicht, wenn danach eine Bestellung geliefert wird) sowie Tagebuch und Historie (Umzug
aus dem alten Speicherort, nichts wird automatisch gelöscht, Löschmarken, Abgleich mit dem echten Server-Speicher,
Auswertung bis „Alles“, „Alles“ als Standard und die gemerkte Wahl, CSV und Import ohne Duplikate; Gläser Wasser als
Einträge mit ihrer Menge – `lib/water.ts`, Glasgröße und Tagesziel, keine Mahlzeit in der Historie, eigene Spalte in der
CSV; ein älterer Server, der Wasser nicht kennt, bekommt keins, es wartet auf dem Gerät; ein Glas dazu und
„Rückgängig“ für das zuletzt eingetragene mit Löschmarke, Tagesziel in Schritten zu 250 ml, Liter im Format der Sprache;
Wasser in der Historie je Tag, im Ø an Tagen mit Wasser und je Balken, Tage nur mit Wasser in der Liste, „Alles“ ab dem
ersten Glas; der Hinweis auf einen älteren Server erst nach dessen Antwort für diesen Besitzer; das Gewicht als Eintrag
in kg – `lib/weight.ts`, 20 bis 400 kg, kg oder lb ohne Rundungsfehler hin und zurück, je Tag ein Wert, keine Mahlzeit,
eigene Spalte in der CSV, auf dem Server nur mit Konto und Einwilligung in Fassung 2; Gewicht in der Historie je Tag, je
Balken als Ø der Tage mit Gewicht, erster und letzter Wert im Zeitraum, Tage nur mit Gewicht in der Liste; Achse der Kurve
in ganzen kg bzw. lb mit mindestens 2 kg bzw. 4 lb, Änderung mit Vorzeichen, Tag zum Eintragen nie nach heute; Punkte und
Striche der Kurve – `lib/lineChart.ts`; der Vorschlag fürs Kalorienziel mit dem Ø der Woche, 2 kg bzw. 3 %, höchstens zwei
Wochen altem Wiegen, gleichem Ziel und Mindestkalorien, Annehmen in ganzen kg und „Nein, danke“ – `lib/profile.ts`; Erinnerungen – `lib/reminders.ts`: alles standardmäßig aus,
Unlesbares je Angabe auf den Standard, nur Kommendes in den nächsten sieben Tagen, das Gericht aus dem Plan und Reste,
nichts für Gegessenes und Entferntes, Eintragen ohne Gericht außer nach einer Mahlzeit im Tagebuch, Wasser bis zum
Tagesziel und nicht gleich nach einem Glas, Vorrat am Vortag mit bis zu drei Namen, Einkaufstag, Reihenfolge, Obergrenze
und fünf Sprachen; das Planen beim Betriebssystem – `lib/reminderSchedule.ts`: nur Geändertes über Kennung und
Fingerabdruck, neu nach einem Wechsel der Zeitzone, gerade Fälliges bleibt bis zu einer Stunde stehen, andere
Benachrichtigungen unberührt, Schalter und Uhrzeiten in Viertelstunden, Wasser von–bis in Stunden, Wochentage und
Uhrzeiten in der Sprache; der Tipp auf eine Erinnerung öffnet nur „Heute“, Einkaufsliste oder Vorrat, nur für den Tipp
selbst und unsere Kennungen, denselben Tipp nur einmal; Haushalt – `lib/household.ts`: Karte nur mit Server, Konto und
Haushalten im Server, vorher die Einwilligung in den Abgleich, unlesbare Antworten nie als „kein Haushalt“, Einladungscode
klein, mit Leerzeichen, im Link oder in der ganzen Einladung, nur die Verwaltung entfernt und übergibt, wer beim Gehen
die Verwaltung übernimmt, eigene Meldungen bei zu viel zum Mitnehmen und fehlender Einwilligung, ein gescheiterter
Abgleich davor hält Anlegen, Beitreten und Gehen nur ohne Verbindung, Einwilligung oder Sitzung auf; der Link zum
Beitreten mit Unterpfad, aus dem geöffneten Link nur ein echter Code, was die Seite zum Link wann zeigt), Impressum/Datenschutz (Platzhalter erkennen, vollständige
Texte ohne Server, Teil B nur mit Server, lückenlose Nummerierung) und die Anmeldung (Sitzung im eigenen Speicher, Umzug
vom alten Speicherort, gesperrter Schlüsselbund; Passwortlänge genau wie im Server, E-Mail-Adresse, Wartezeit nach zu
vielen Versuchen) sowie die Einwilligung vor der KI (gilt nur für die aktuelle Fassung, Unlesbares heißt „nicht erlaubt“,
gleicher Header und gleiche Fassung wie im Server, Texte für jede KI-Funktion in allen Sprachen, Abschnitt
„Mindestalter“ ohne Platzhalter) und die Fotos aus dem Bildspeicher des Servers (Adresse des Servers erst beim
Anzeigen, ohne Server ein Platzhalter, derselbe Pfad wie im Server) sowie der Abgleich von Plan, Einkaufsliste, Vorrat
und Essgewohnheiten mit dem Konto (Einträge aus dem Zustand, Änderungen mit Zeitpunkt, ein neues Gerät bekommt alles,
Häkchen und Vorrat in beide Richtungen, beim ersten Abgleich der Stand des ersten Geräts, ein neuer Plan von einem
anderen Gerät setzt die alten Häkchen zurück, ohne die neuen zu löschen, nichts, was der Server ablehnen würde – gegen
den echten Abgleich des Servers mit derselben Prüfung der Anfrage) und von eigenen Rezepten, Favoriten und Rezepttexten
(Foto auf dem Gerät bleibt offline sichtbar, das neue Gerät bekommt den Pfad, nur der Name geändert → Foto bleibt, neues
Foto auf einem anderen Gerät → das neue gilt, Kopie eines geteilten Rezepts bekommt ein eigenes Foto, erneuter erster
Abgleich ohne doppelte Dateien, große Fotos auf mehrere Anfragen verteilt) und von eigenen Fotos der Galerie („Nur ich“
mit Foto bzw. Pfad, öffentliche nur mit der ID in der Galerie, öffentlich machen und löschen auf einem Gerät kommt auf dem
anderen an, Fotos ohne Bild vom Server werden nicht gezeigt) sowie die Kennung der Datenbank (Umzug des Servers auf eine
leere Datenbank: von vorn, danach fehlt dort nichts – auch die Fotos eigener Rezepte nicht; Marken einer älteren Fassung
einmal von vorn; ein älterer Server ohne Kennung bekommt weiter nur Neues), ein älterer Server, der eine Art nicht kennt
(nachsichtig bzw. mit 400 wie bis 03.12.2026: die übrigen gleichen sich ab, die eine wartet und kommt nach dem Update
des Servers nach, keine Anfragen in Schleife), der Abgleich über den Haushalt (V5.8 Teil 4a, gegen den echten Server
samt Haushalten: `households` und je Art der Besitzer in der Anfrage, nach dem Anlegen und dem Beitreten mit
„Mitnehmen“ kommen Plan, Vorrat und „Zusätzlich“ vom Haushalt auf alle Geräte beider Konten, Einstellungen bleiben
persönlich, Abhaken kommt beim anderen Konto an; mit „Ersetzen“ weicht der Stand des Geräts samt offener Änderungen, die
vergangenen Tage des eigenen Plans bleiben im Verlauf; nach dem Gehen bzw. Entfernen die Kopie aus dem Konto und danach
wieder getrennt; nennt der Server für eine andere Art einen anderen Besitzer, von vorn ohne Verlust), eigene Rezepte im
gemeinsamen Plan (V5.8 Teil 4b: fahren ohne Foto und in der Reihenfolge im Plan mit, ungenutzte nicht, unter den Grenzen
des Servers – 1 MB und 300 Rezepte –, was der Server nicht als Rezept annähme, gar nicht; nur eine Änderung am Rezept
selbst, nicht ein neues Foto, schickt den Plan neu; beim Übernehmen bleiben eigene, auch gelöschte, aus der Kopie heraus,
ein eigenes Rezept ersetzt seine Kopie; ein Plan ohne ein eigenes Rezept geht einmal neu hoch, eine andere Fassung
desselben Rezepts in einem zweiten Konto nicht – kein Hin und Her; gegen den echten Server: Ben sieht Annas Rezept samt
Änderungen und ohne Foto, Annas zweites Gerät hat es nur als eigenes, gelöscht ist es bei allen weg) und die Server-Adresse (Standard aus
`EXPO_PUBLIC_API_URL` bzw. dem Rechner mit Expo, „off“, Eingaben prüfen und vereinheitlichen, kein http aus einer
https-Seite und kein `http://` zu einem Rechner im Internet, eigene Geräte-ID je Server, Anmeldung nur beim Server, bei
dem sie entstand) sowie die Store-Vorbereitung (Texte in `docs/store/` innerhalb der Grenzen von App Store und Google
Play, ohne Werbewörter, Emojis und fremde Marken in Name und Kurzbeschreibung; `eas.json` mit den drei Profilen, ohne
Geheimnisse und E-Mail-Adressen).
Die Server-Tests (`server/test/`, Vitest) prüfen unter anderem die Speicherschicht mit SQLite und mit Postgres (pg-mem,
eine nachgebaute Postgres-Datenbank im Speicher – kein Datenbank-Server nötig: Migrationen, Konten und Sitzungen,
gleichzeitige Versuche mit dem Code, Umzug aus `users.json`), Community-Rezepte, Favoriten, Fotos, Sterne, Meldungen und
Admin-Änderungen auf beiden Datenbanken (Fotos als Dateien, nur echte Bilder, Bilddateien verschwinden mit dem Foto,
dem Rezept bzw. dem Konto, Übernahme ins Konto ohne Doppeltes, Umzug aus `community.json`, `feedback.json` und
`recipe-overrides.json`), die Auslieferung der Bilder, Planer (auch doppelt gekochte Gerichte mit Resten über eine
Wochengrenze und die Prüfung der Paare in `POST /api/plan`; „Reste einplanen“: passende Abendessen kochen für das
Mittagessen am nächsten Tag mit, fixierte und entfernte Plätze bleiben, Gäste, Einkauf, Kalorien und Abwechslung
stimmen, ohne die Einstellung genau wie bisher; Reste eines Gerichts von vor dem Monat mit dessen Portionen und ohne
Einkauf, auch mit Gästen, sonst ein eigenes Gericht, und ihre Prüfung in `POST /api/plan`), KI-Anbieter mit nachgebautem Ollama (auch mit Schlüssel
über die Weiterleitung `ollama:relay`: nur die nötigen Pfade, Laden ohne Prompt, nur mit Schlüssel, nichts davon an Ollama, Größengrenze, Ollama
aus oder zu langsam, kein Schlüssel über http ins Internet; Modell vor der ersten Antwort mit eigenem Zeitlimit laden,
nur einmal bei gleichzeitigen Anfragen, Grafikkarte oder Prozessor im Server-Fenster und in `/api/health`), CORS, den Dev-Login (nie über einen Proxy oder Tunnel),
den Betrieb im Container (Lebenszeichen ohne KI, Health-Check samt Zeitlimit gegen den echten Server, Dev-Login nur zum Testen,
Startmeldung ohne WLAN und ohne Zugangsdaten aus `OLLAMA_URL`, Dockerfile und `.dockerignore`), den Objektspeicher für
Fotos (Signatur mit den Beispielen der AWS-Doku; Speichern, Lesen, Löschen und seitenweises Auflisten gegen einen
nachgebauten Objektspeicher über HTTP, der jede Signatur nachrechnet – auch mit Ordner im Bucket und Adresse mit Pfad
wie bei Supabase; Wiederholen bei 503, verständliche Fehler mit Hinweis, Probe beim Start, Einstellungen aus der
Umgebung, Auslieferung über `/api/images/`, Umzug mit `photos:copy` in beide Richtungen),
die Sicherung des Tagebuchs (ebenfalls auf beiden Datenbanken: Seiten, neuere Fassung gewinnt, Grenze ohne halbe
Änderungen, viele Einträge in Paketen, gleichzeitige Abgleiche, Übernahme ins Konto, Umzug aus `data/diary/` mit
denselben Revisionen; Gläser Wasser nur mit ganzer Menge von 50 bis 2000 ml, das Gewicht nur mit Konto und der
Einwilligung in Fassung 2 und mit 20 bis 400 kg, jede Antwort nennt die Quellen, die der Server für den Besitzer
annimmt – `sources`, ältere nennen keine), der Abgleich von Einstellungen, Plan und Vorrat (`POST /api/sync`: nur mit Konto, zwei Geräte,
Häkchen eines abgelösten Plans verschwinden, bei gleichem Zeitpunkt gilt der Server, Prüfung von IDs und Größe,
unbekannte Arten einer neueren App werden übergangen, Export und Löschen, Grenze pro Konto) sowie von eigenen Rezepten, Favoriten und Texten (Foto als Datei statt data-URI, die App
bekommt den Pfad zurück, unverändertes Foto ohne neue Datei, ersetzte und gelöschte Fotos verschwinden, Kopien
bekommen eine eigene Datei, Fotos im Netz bleiben verlinkt, Unlesbares fällt weg, Export mit Fotos, Konto löschen samt
Fotos, keine Datei bleibt übrig, wenn das Speichern scheitert), von eigenen Fotos der Galerie (private als Datei,
öffentliche mit dem Pfad der Galerie und ohne eigene Datei, „Öffentlich machen“ löscht die private Datei, die der Galerie
bleibt beim Löschen stehen, fremdes Rezept bzw. unbekannte ID ohne Pfad, Export und Konto löschen) und die Konten (Registrieren, Anmelden, Rate-Limit, gleiche Antwort für unbekannte
Adressen, Passwort ändern und per Code zurücksetzen, Konto mit allen Daten löschen, Export ohne Passwort-Hash,
Übernahme der Gerätedaten beim Anmelden ohne Doppeltes, keine Geräte-ID, die sich als Konto ausgibt), die Haushalte
auf beiden Datenbanken (`household.test.ts`: anlegen und beitreten nur mit Einwilligung in den Abgleich, auch wenn ein
Widerruf mitten hineinfällt; Code nur als Prüfsumme, 7 Tage gültig und einmal verwendbar, bleibt gültig, wenn das
Beitreten scheitert; höchstens 10 Mitglieder und 5 offene Einladungen; nur die Verwaltung lädt ein, entfernt und
übergibt, Entfernen zieht alle offenen Codes zurück; beim Gehen übernimmt, wer am längsten dabei ist, das letzte
Mitglied löscht den Haushalt; Konto löschen, Widerruf, Export und die Bremse für falsche Codes), was ein Haushalt teilt
(`householdSync.test.ts`, beide Datenbanken: Anlegen, Mitnehmen mit Plan, Vorrat und „Zusätzlich“ samt Löschmarken und
doppelter Kopie, Ersetzen, Kopie beim Gehen und Entfernen, keine Kopie bei Widerruf und Konto löschen – auch wenn das
Entfernen dazwischenfällt –, das letzte Mitglied, Grenzen je Haushalt, Besitzer nur vom Server, ältere Apps, Wechsel
des Besitzers, veraltete Revisionen je Besitzer, Export) und dass ohne
Einwilligung keine Anfrage an die KI geht (`403 ai_consent_required` für jede KI-Funktion, Eingaben werden vorher
geprüft, Planen ohne Wünsche braucht keine), den Monatsdeckel für die KI-Kosten (`aiBudget.test.ts`: Zählung je Konto,
ohne Konto gemeinsam und für alle in SQLite und Postgres, `429 ai_budget_exceeded` mit Bereich und Tag, Abbruch vor dem
Laden eines Beitrags, Zwischenspeicher und Ollama kostenlos, unbrauchbare Antworten zählen mit, Export, Konto löschen
und Löschen nach dem Folgemonat), „Abbrechen“ (`aiAbort.test.ts` und `videoImport.test.ts`: Verbindung zu Claude,
Ollama und Whisper wird getrennt, kein Warten mehr auf das Laden des Modells, eine gemeinsame gleiche Anfrage erst,
wenn niemand mehr darauf wartet, abgebrochene Anfragen an Claude zählen geschätzt zum Monatsdeckel), die Speicherfristen (`retention.test.ts`: Sicherung ohne Konto nach 12 Monaten ohne
Anfrage samt Löschmarken und Revision, auf den Tag genau, jede Anfrage des Geräts verlängert, Geräte ohne Sicherung
bleiben unbekannt, Meldungen nach 12 Monaten, je Gerät und Tag ein Schreiben, in SQLite und Postgres) sowie die
Sicherheit im Internet (`security.test.ts`: nur über https mit
Umleitung bzw. `403 https_required` und HSTS, Header jeder Antwort, Größengrenzen mit und ohne Content-Length,
`TRUST_PROXY` in allen Varianten – gefälschte Header helfen nicht am Rate-Limit vorbei –, Hinweise ohne Adressen,
Rate-Limits für alle Anfragen, KI je Adresse und Konto, Uploads und die Sicherung ohne Konto, Protokolle ohne
E-Mail-Adressen, Tokens und Passwörter, kaputtes JSON als 400 ohne Protokoll; `adminRecipes.test.ts`: Fotos in Admin-Änderungen nur aus dem Katalog mit dessen
Bildnachweis oder als echtes Bild in einer data-URI, sonst 400 ohne gespeicherte Änderung) und dass das Repository keine Geheimnisse
enthält (`repoSecrets.test.ts`: Schlüssel, Passwörter in Adressen, private Schlüssel, `.env`-Dateien und Datenbanken in
allen eingecheckten Dateien).
Der Web-Rauchtest öffnet jede Seite in headless Chromium und spielt Fragebogen → Monatsplan → Einkauf (zwei Zeilen
abhaken und in den Vorrat buchen) → Vorrat durch, danach „Entdecken“ und Tauschen (nicht alle Fotos auf einmal;
Gegessenes bleibt, und mit Playwrights Uhr drei Tage später auch die vergangenen Tage; zwei Tage später „Neu planen“
stehen die alten Tage unter „🕘 Verlauf“; einen Tag später der Tagesdialog: Ersetzen mit Suche und Hinweis bei Fleisch,
Entfernen mit Rückfrage, „… entfällt“, Hinzufügen – die Gerichte anderer Tage bleiben, wie sie waren –, „Rest der
Woche neu berechnen“ – beide geänderten Gerichte 🔒, der vergangene Tag, die anderen Wochen und das Startdatum bleiben –,
danach „Neu planen“: „… entfällt“ und das ersetzte Gericht 🔒 bleiben an ihrem Kalendertag; dazwischen Gäste, das Rezept
aus dem Plan mit den Mengen für alle und daraus der Kochmodus: Übersicht, Schritte per Knopf, Pfeiltaste und Wischen,
Bildschirm bleibt an; mit Playwrights Uhr die Timer: Starten, Anhalten, „+1 Min.“, Ton und Vibration beim Ablauf;
„Als gegessen abhaken“ am Ende, aus dem Plan wie „Gegessen“ im Plan, sonst eine Portion ins Tagebuch; „🍳 Doppelt kochen“
im Tagesdialog: Auswahl der Tage und Mahlzeiten mit morgen mittags vorgewählt, danach Gericht und Reste im Tagesdialog,
im Plan und unter „Heute“ (morgen mit Playwrights Uhr), sonst kein Gericht geändert, Rückfragen mit den Resten, Rezept und
Kochmodus mit den Mengen für beide Mahlzeiten, und nach dem „📅 Einplanen“ in der Bestätigung (Reste, was wegfällt,
Einkaufsliste, Feta aus dem Vorrat für beide Mahlzeiten); „🥡 Reste einplanen“ im Fragebogen (Satz dazu, Hinweis ohne
Mittag- bzw. Abendessen und zu „Neu planen“, Zeile im Profil; Speichern lässt den Plan, „Neu planen“ kocht die Abendessen
für das Mittagessen am nächsten Tag mit, Reste im Plan und am Tag danach unter „Heute“, Tauschen des Abendessens dort
lässt die Reste von gestern stehen, „Neu planen“ dort behält sie als Reste von gestern, ohne 🔒 und mit ihren Portionen,
Rückfrage beim Entfernen und Hinweis beim Ersetzen „schon gekocht“); „Was kann ich
damit kochen?“ mit Abschnitten, „Mehr anzeigen“, leerem Vorrat und Verplantem, dazu „🛒 Fehlendes auf die Liste“ bis „Zusätzlich“ in der Einkaufsliste, abhaken, buchen und entfernen, ohne und mit Plan; „🏪 Reihenfolge im Laden“ mit Pfeilen, die Liste folgt auch nach dem Neuladen, Abgehaktes rutscht nach unten, „Standardreihenfolge“ mit Rückfrage; mehrere Läden: umbenennen, „＋ Laden“, wechseln, löschen mit Rückfrage),
prüft, dass Rezept, Plan, Profil, Anmeldung und Übersetzen ohne Server keine Fehlermeldung zeigen, und zuletzt die
Ernährungshistorie (öffnet mit „Alles“ und „Wird für immer gespeichert“, merkt sich die Wahl nach dem Neuladen, Umzug in den eigenen Speicher, Export, Import nach gelöschten Browserdaten, Hinweis bei
vollem Speicher) und „Impressum & Datenschutz“ (Link oben auf jeder Seite, „Entwurf“, solange Angaben fehlen), dazu den
Rezept-Import mit einem nachgestellten Server (`page.route`): Link über „Teilen“ (`share_target` im Manifest) und aus
der Zwischenablage ohne Tracking, YouTube je nach `import.platforms`, 6 Einzelbilder aus einer Video-Datei (WebM, mit
ffmpeg erzeugt – ohne ffmpeg übersprungen), Anfrage mit Einwilligung, Rezept speichern, dazu das Hochladen des Videos
(Einwilligung Fassung 3, Größe, Dauer und Typ; der Inhalt geht an einen echten kleinen Server, weil Playwright beim
Abfangen keine Dateien sieht), die Schritte der Auswertung, „Abbrechen“ und zu große Videos; er braucht Playwright (einmalig
im App-Ordner: `npm install --no-save playwright && npx playwright install chromium`).
`npm run web:account` baut die Web-Version für einen Server auf Port 3917, startet ihn mit leeren Daten und spielt im
Browser durch: Umzug einer Tagebuch-Sicherung aus `data/diary/` beim Start, die Sicherung des Tagebuchs ohne Konto erst
nach „Ja, sichern“ (Frage auf „Heute“, „Nein“ löscht eine ältere Sicherung, „Sicherung ausschalten“ widerruft und löscht,
nach dem Neuladen kein Abgleich, älterer Server ohne Einwilligungen; ein Gewicht ohne Konto bleibt auf dem Gerät), eine
Einwilligung in Fassung 1 (die App fragt einmal neu, bis dahin pausiert die Sicherung; danach geht das wartende Gewicht ins
Konto), Umzug von Community-Rezepten, Fotos mit
Sternen und Admin-Änderungen aus den JSON-Dateien (die App zeigt die Fotos danach vom Server: Galerie, Foto eines
geteilten Rezepts, geändertes Katalogrezept), Umzug der Anmeldung aus einer älteren Version, Fehler vor dem Absenden, Hinweis zur Zustimmung eines Elternteils, Registrieren (Sterne, die das
Gerät vorher ohne Konto vergeben hat, und sein Tagebuch gehören danach dem Konto), der Abgleich mit dem Konto erst nach
„Ja, abgleichen“ (Frage oben im Profil, vorher kein `/api/sync`; in frischen Browsern gilt das Ja des Kontos ohne neue
Frage), Anmeldung nach dem Neuladen, Passwort ändern, Abmelden, altes und neues Passwort, „Passwort vergessen?“ bis zum (falschen) Code, „Meine
Daten exportieren“ (mit Tagebuch), „Abgleich ausschalten“ (Rückfrage, der Server löscht alles Abgeglichene samt Fotos,
danach geht nichts mehr hoch; wieder eingeschaltet gleicht die App von vorn ab), ein Widerruf auf einem anderen Gerät
(der nächste Abgleich bekommt 403, die App schaltet ihn auch hier aus und sendet nichts mehr; kennt der Server keine
Einwilligung, fragt sie neu) und Konto löschen (danach ist auch das Tagebuch des Kontos weg); dazwischen Fragebogen,
Monatsplan und zwei
gebuchte Zeilen, die in einem frischen Browser (Hinweis „Anmelden“ im Plan) mit dem Konto zurückkommen, und eine dort
abgehakte Zeile, die im ersten Browser ankommt; „Rest der Woche neu berechnen“ einen Tag später (ein Gericht entfernt,
die Woche neu berechnet: im Konto und in einem frischen Browser derselbe Plan samt „… entfällt“); Zeilen „Zusätzlich“
der Einkaufsliste (Fehlendes aus „Was kann ich kochen?“ im Konto, im frischen Browser eine abgehakt und eine mit „✕“
entfernt, im ersten gebucht – im frischen danach weg und genau einmal im Vorrat, der Rest im Export); ein älterer Server ohne `photos` (nachgestellt: lehnt ab wie bis
03.12.2026) – ein Favorit kommt an, ein neues Foto wartet, keine Anfragen in Schleife, Hinweis im Profil, nach dem
Update des Servers kommt das Foto beim nächsten Öffnen des Profils an; ein Glas Wasser geht samt Menge ins Konto und kommt
im frischen Browser in der Historie und auf „Heute“ an, ein älterer Server ohne Wasser (nachgestellt: lehnt Gläser ab)
bekommt das nächste nicht – es wartet ohne Anfragen in Schleife, das Profil sagt es, nach dem Update geht es hoch; danach die Einwilligung vor der KI („Nicht jetzt“ schickt nichts, „Einverstanden“
schickt mit Einwilligung, danach keine Frage mehr, der Server lehnt Anfragen ohne ab, Widerruf im Profil, Abschnitt
„Mindestalter“ in der Datenschutzerklärung) und zuletzt Profil → Server mit einem zweiten Test-Server (leere
Datenbank): falsche Adresse, Adresse ohne Server („Trotzdem verwenden“), Wechsel – abgemeldet auch beim bisherigen
Server, eigene Geräte-ID, das Tagebuch kommt beim neuen an; dann zieht dieser Server auf eine leere Datenbank um und die
App gleicht von vorn ab; zurück zur Standard-Adresse gilt die alte Geräte-ID.
`npm run web:e2e` spielt in einem Browser durch, was du nach dem Server im Internet ausprobieren sollst (rund eine
halbe Minute plus Bauen): Konto anlegen; Fragebogen und Monatsplan, eine Mahlzeit „Gegessen“, zwei Zeilen der
Einkaufsliste abhaken und in den Vorrat buchen, ein Favorit; warten, bis alles beim Server ist; abmelden, Browserdaten
löschen (alles, was die Seite gespeichert hat), neu anmelden – Plan, Tagebuch, Häkchen, Vorrat und Favorit sind
wieder da. Dann ein Rezept aus einem selbst erzeugten Testvideo mit Ton (8 Sekunden WebM): Das nachgebaute Ollama hat
das Modell inzwischen entladen, der Server lädt es neu (die App zeigt solange „Die KI wird gestartet …“, das
Server-Fenster danach „rechnet auf der Grafikkarte“), die App lädt das Video hoch, der Server zieht mit echtem ffmpeg
6 Standbilder und den Ton heraus (außer unter Windows liegt ffmpeg dabei nur in einem nachgebauten Ordner von winget,
nicht im PATH – wie direkt nach der Installation durch `start-test.cmd`) und schickt den Ton an Whisper, Bilder, Gesprochenes
und Beschreibung an die KI – beide sind nachgebaut, damit der Test ohne Grafikkarte und ohne Kosten läuft; danach
liegt nichts mehr vom Video auf dem Server. Zum Schluss noch einmal Browserdaten löschen und anmelden: Das importierte
Rezept ist mit dem Konto wieder da. Der Test-Server bekommt eine leere Datenbank im Temp-Ordner; Werte aus
`server/.env`, die den Test verfälschen würden (Datenbank, Objektspeicher, KI, Proxy), überschreibt das Skript.
`npm run web:google` prüft „Mit Google anmelden“ im Browser, ohne dass etwas zu Google geht: Das Skript von Google
beantwortet Playwright mit einem Nachbau, die ID-Tokens signiert der Test mit einem eigenen Schlüssel, und dem Server
gibt ein Vorlademodul diesen Schlüssel statt der Schlüssel von Google (sonst prüft er wie im Betrieb). Geprüft wird:
vor dem Tippen keine Anfrage nach draußen, ein gesperrtes Skript ergibt eine Meldung und beim nächsten Tippen einen
neuen Versuch, das Skript lädt je Seite einmal; eine neue Google-Adresse bekommt ein neues Konto; zu einer Adresse mit
Konto mit Passwort fragt die App nach dem Passwort (falsch abgelehnt, richtig verknüpft, danach ohne Frage im selben
Konto); „Eigenes Konto nur für Google anlegen“ ergibt ein zweites Konto.
`npm run web:household` prüft die Karte „🏠 Haushalt“ (V5.8 Teil 3) mit echtem Server (Port 3923, leere Datenbank) und
zwei Konten in eigenen Browsern – Anna hell, Ben dunkel: ohne Einwilligung in den Abgleich nur der Hinweis (steht die
Frage oben im Profil, kein zweiter Knopf), anlegen, einladen („📋 Code kopieren“ und „📤 Einladung teilen“ landen ohne
Teilen-Menü in der Zwischenablage; die Einladung nennt den Link zum Beitreten), Ben öffnet einen Link ohne gültigen Code
(gemeldet) und dann Annas Link ohne Konto, registriert sich dort und landet wieder auf der Seite, schaltet den Abgleich
über die Karte ein – der Code aus dem Link steht im Feld –, ein falscher Code wird gemeldet, der richtige klein und mit
Leerzeichen genommen, „Ersetzen“ und „Mitnehmen“ erklären sich; den Link noch einmal geöffnet, sagt die Seite, dass er
schon in einem Haushalt ist, auch Anna beim eigenen Link, „Weiter zu FoodTracker“ führt zur Startseite, und im Profil
ist Ben als Mitglied ganz abgeglichen – Plan, Vorrat und „Zusätzlich“ warten nicht (V5.8 Teil 4a); danach
Rückfrage beim Entfernen abbrechen, Verwaltung übergeben, die andere entfernen, der verbrauchte Code gilt nicht mehr, das
letzte Mitglied geht (die Rückfrage sagt, dass der Haushalt gelöscht wird), und die Datenschutzerklärung nennt mit Server
B8. Dazu Kontrast nach WCAG AA in beiden Schemata; mit `--screens <Ordner> --first <Nummer>` Bilder der Karte, der
Seite zum Link und von B8 für den Tagesbericht.
`npm run docker:smoke` baut das Image, startet es mit einem Volume, wartet, bis der Health-Check „healthy“ meldet, und
prüft: im Image nur `dist/`, `node_modules/` (ohne Werkzeuge zum Bauen und Testen) und `package.json`, der Server läuft
nicht als root, Lebenszeichen und `/api/health`, CORS für die Web-Version (und nicht für fremde Websites), Dev-Login aus
trotz `ALLOW_DEV_LOGIN=1`, die Startmeldung im Container, ein neues Konto, das nach dem Ersetzen des Containers noch
angemeldet ist, und das rasche Beenden auf SIGTERM. Weitere Argumente für `docker build` über `DOCKER_BUILD_FLAGS`.
Offene Aufgaben und Ideen stehen in [BACKLOG.md](BACKLOG.md).

## Wie der Zero-Waste-Planer arbeitet

1. Für jede Mahlzeit kommen nur Rezepte in Frage, die zu Mahlzeit, Ernährungsform, Allergien,
   Abneigungen und Kochzeit passen. Fixierte Gerichte bleiben, wo sie sind.
2. Eine Kostenfunktion bewertet einen Plan: übrig bleibende Anteile verderblicher Packungen
   (stark gewichtet), ungenutzte Vorräte, Einplanung nach Ablauf der Haltbarkeit,
   Abweichung vom Kalorienziel, Wiederholungen und Preis. Lieblingsrezepte bringen einen Bonus.
3. Simulated Annealing (Rezept austauschen / zwei Mahlzeiten tauschen) mit mehreren Neustarts
   und festem Seed minimiert diese Kosten – reproduzierbar und unter 0,5 s.
4. Portionsgrößen werden pro Tag so skaliert (0,7–1,5×), dass der Kalorienbedarf passt.
5. Was danach noch übrig wäre, wird auf Gerichte verteilt, die die Zutat schon enthalten
   (max. +50 % pro Gericht und höchstens bis 115 % des Kalorienziels pro Tag).
6. Reste, die über das Planende hinaus noch mindestens eine Woche halten (Karotten, Kartoffeln,
   Reis …), gehen in den Vorrat und werden im nächsten Plan zuerst verbraucht.

Der Monatsplan besteht aus vier Blöcken (7, 7, 8 und 8 Tage). Jeder Block wird so geplant und
bekommt die haltbaren Reste und den Vorrat des vorherigen Blocks; Gerichte der Vorwoche werden
etwas seltener gewählt, damit der Monat abwechslungsreich bleibt. Beim Tauschen wird nur ab der
betroffenen Woche neu geplant; schon vergangene Tage und Gegessenes behandelt der Planer dabei wie fixierte Gerichte
(ohne 🔒, `app/src/lib/replan.ts`). „Neu planen“ beginnt einen neuen Monat ab heute und nimmt das Gegessene von heute
mit. Auf dem Handy rechnet die App Woche für Woche mit Fortschrittsanzeige.
Ersetzt ein neuer Plan den alten (auf dem Gerät oder über den Abgleich), bleiben dessen vergangene Tage im **Verlauf**:
im Plan neben den Wochen unter „🕘 Verlauf“, neueste zuerst, je Tag die Gerichte mit Portionen, kcal und „✓ Gegessen“,
in Seiten zu 30 Tagen. Nichts daraus wird automatisch gelöscht; gespeichert wird er wie das Tagebuch unter eigenen
Schlüsseln, ein Teil pro Jahr (`app/src/lib/planHistory.ts`); mit Konto gleicht er sich ab (Art `history`, unten).
**Einzelne Tage ändern** (Backlog V4.2): Im Plan die Kopfzeile eines Tages antippen (heute und später, „✏️ Ändern“).
Der Tagesdialog zeigt Frühstück, Mittag- und Abendessen mit den Kalorien des Tages neben dem Ziel; je Gericht
„⇄ Ersetzen“ (alle Rezepte mit Suche – Favoriten zuerst, dann die für diese Mahlzeit, eigene und importierte dabei – und
„⚠️ Passt nicht zu deinen Angaben: …“, wenn ein Rezept nicht zu Ernährungsweise, Allergien, Abneigungen oder
Halal/koscher passt; `app/src/lib/dayDialog.ts`) und „🗑️ Entfernen“ (mit Rückfrage; im Plan steht dann „… entfällt“),
für entfernte und nicht geplante Mahlzeiten „＋ Hinzufügen“. Gegessenes und vergangene Tage nur ansehen. Anders als beim
Tauschen plant der Planer nicht neu – die anderen Tage bleiben, wie sie sind (`app/src/lib/dayEdit.ts`). Das neue
Gericht bekommt so viele Portionen, dass es etwa die Kalorien des alten liefert (0,7–1,5×), und ist fixiert. Die
Einkaufsliste rechnet nur die Zutaten des alten und des neuen Gerichts nach – wie der Planer, zuerst aus dem Vorrat zu
Beginn der Woche – und, wo sich dadurch der Rest nach der Woche ändert, dieselben Zutaten in den folgenden Wochen; alle
anderen Zeilen bleiben unverändert. Entfernte Mahlzeiten merkt sich der Plan unter `skipped`; mit Konto gleicht sich die
Änderung wie jede andere am Plan ab. **„Neu planen“ und Tauschen behalten die Änderungen** (V4.2 Teil 3a): Der Planer
plant je Tag die Mahlzeiten des Fragebogens ohne die entfernten (`PlanRequest.skipped`, auch `POST /api/plan`) und
fixierte Gerichte anderer Mahlzeiten mit – ohne Änderungen genau wie bisher. Fehlt an einem Tag eine Mahlzeit, zielt er
für die übrigen auf den entsprechenden Anteil des Kalorienziels (zwei von drei Mahlzeiten: zwei Drittel), sie bekommen
also keine größeren Portionen; ein hinzugefügtes Gericht kommt mit derselben Portion je Person obendrauf, und Reste
verwertet der Planer darin nicht. Der Plan merkt sich, mit welchen Mahlzeiten er geplant wurde (`mealTypes`); daran
erkennt `app/src/lib/replan.ts` beim nächsten Neuplanen ein hinzugefügtes Gericht (fixiert, andere Mahlzeit) und behält
es, auch wenn der Fragebogen die Mahlzeit nicht plant. Entfernte Plätze wandern an ihrem Kalendertag mit, auch vergangene
(sonst füllte Tauschen sie wieder auf); fällt eine Mahlzeit aus dem Fragebogen, fallen ihre entfernten Plätze und ihre
fixierten Gerichte weg. Ältere Pläne ohne `mealTypes` nehmen die Mahlzeiten des Fragebogens. **„🔄 Rest der Woche neu
berechnen“** unten im Tagesdialog (V4.2 Teil 3b, heute und später) lässt den Planer nur die Woche des Tages neu planen,
um die Änderungen herum: Ersetztes und Hinzugefügtes bleibt fixiert, entfernte Mahlzeiten bleiben frei, Vergangenes und
Gegessenes bleibt, und das Startdatum bleibt auch in der ersten Woche (`replanWeek` in `app/src/lib/dayEdit.ts`). Die
Wochen davor bleiben ganz; die Wochen danach behalten ihre Gerichte und Portionen und rechnen wie nach einer Änderung im
Tagesdialog nur die Zutaten nach, deren Vorrat zu Wochenbeginn sich geändert hat. Die erste Woche startet mit dem
Vorrat, mit dem sie geplant wurde (aus ihrer Einkaufsliste, `weekStartPantry`), nicht mit dem heutigen – darin fehlt
schon, was an den vergangenen Tagen gekocht wurde. KI-Wünsche gelten dabei nicht (die gibt es nur für den ganzen Monat);
der Plan-Tab zeigt den Fortschritt, der Dialog danach „✓ Woche 2 ist neu berechnet.“. Anders als Tauschen (ab der Woche
bis zum Monatsende) bleiben so die übrigen Wochen, wie sie sind.
**Gäste** (Backlog V4.3): Im Tagesdialog hat jedes Gericht „👥 2“ und der Tag oben „👥 Personen am Tag: 2“ – ein Tipp
öffnet die Auswahl von 1 bis 20 mit dem Hinweis, dass die App Allergien und Vorlieben der Gäste nicht kennt (keine
Abfrage), und „↺ Zurück auf …“. Im Plan steht an solchen Gerichten „· 👥 6“, dazu „👥 Zurück auf 2“; Gegessenes,
vergangene Tage und Gerichte, deren Rezept gelöscht ist, zeigen die Zahl nur. Für eine Mahlzeit oder einen ganzen
Tag gilt dann eine andere Zahl von Personen als in der Woche (1 bis 20, `setMealPeople` bzw. `setDayPeople`
in `app/src/lib/dayEdit.ts`). Jede Person bekommt dieselbe Portion wie bisher: Die Portionen des Gerichts wachsen bzw.
schrumpfen mit, die Einkaufsliste rechnet seine Zutaten nach wie nach einer Änderung im Tagesdialog, die Kalorien je
Person – und damit, was „Gegessen“ ins Tagebuch bucht – bleiben. Die Resteverwertung des Gerichts entfällt dabei (sie
war für die alte Menge gerechnet und könnte sonst eine Packung nur für die Reste kaufen lassen). Der Plan merkt sich die
Zahl je Platz (`slotPeople`, „Tag:Mahlzeit“ → Personen), auch über Ersetzen, Entfernen und Hinzufügen hinweg: Ein neues
Gericht an dem Platz ist wieder für alle; ein ganzer Tag gilt auch für Mahlzeiten, die erst dazukommen. Gegessenes,
vergangene Tage und Gerichte, deren Rezept gelöscht ist, behalten ihre Zahl. Mit Konto gleicht sie sich mit dem Plan ab
(die App nimmt nur ganze Zahlen an Plätzen innerhalb des Plans). Auch der Planer kennt die Gäste (V4.3 Teil 2,
`PlanRequest.slotPeople`): An solchen Plätzen plant er für so viele Personen, jede mit derselben Portion wie bei den
übrigen Gerichten des Tages; die Einkaufsliste kauft für alle ein, Reste, die ein Gericht dort verwertet, teilen sich alle
am Tisch, und der Plan gibt die Zahlen zurück. „Neu planen“, Tauschen und „Rest der Woche neu berechnen“ behalten sie an
ihrem Kalendertag wie entfernte Mahlzeiten (`prepareReplan`), auch an vergangenen Tagen und an Plätzen ohne Gericht.
`POST /api/plan` nimmt `slotPeople` nur mit ganzen Zahlen von 1 bis 20 an Plätzen im Monat an, sonst 400. Ohne Gäste
plant er genau wie bisher. Jede Woche merkt sich, für wie viele Personen sie geplant ist (`WeekPlan.people`, V4.3
Teil 3a): Steht danach eine andere Zahl im Fragebogen, ohne dass neu geplant wurde, rechnen Gäste, Ersetzen und „Zurück
auf …“ weiter mit der Zahl der Woche, und der Tagesdialog sagt, dass „Neu planen“ die neue übernimmt. Tauschen und „Rest
der Woche neu berechnen“ planen ihre Wochen für die neue Zahl, die übrigen behalten ihre samt Gästen. Pläne von vor dem
25.12.2026 ohne die Angabe nehmen die Zahl aus dem Fragebogen.
**Vorkochen und Reste** (Backlog V5.3 Teile 1 bis 5): „Doppelt kochen“ (`cookDouble` in
`app/src/lib/dayEdit.ts`) kocht ein Gericht zugleich für einen späteren Platz – später am selben Tag oder bis drei Tage
danach (`LEFTOVER_MAX_DAYS` und `leftoverFits` in `server/src/planner/leftovers.ts`, für App und Planer gleich; im
Kühlschrank halten Reste allgemein 2–3 Tage). Dort steht es
als Reste (`PlannedMeal.leftoverOf`) mit derselben Portion je Person für alle am Platz; das Gericht merkt sich deren
Portionen (`PlannedMeal.leftovers`). Die Einkaufsliste kauft sie beim Gericht mit ein, auch wenn die Reste in der nächsten
Woche stehen; die Reste kaufen nichts, und ihr Tag zählt nicht für „verdirbt“. „Gegessen“ beim Gericht bucht beides aus
dem Vorrat, bei den Resten nichts; „Was kann ich damit kochen?“ verplant beides beim Gericht, und das Rezept aus dem Plan
zeigt dort die Mengen für beide Mahlzeiten (`cookedPortions`). Ein Gericht am Platz der Reste fällt weg, beide sind
fixiert, die Resteverwertung des Gerichts entfällt wie bei Gästen. Entfernen nimmt die Reste mit, Ersetzen kocht das neue
Gericht doppelt, ersetzte oder entfernte Reste lassen das Gericht nur noch für sich kochen, Gäste bei den Resten lassen
es mehr kochen; sind die Reste schon gegessen, bleibt das Gericht, wie es war. Der Planer (Teil 2) plant um fixierte Paare
herum (`LockedMeal.leftovers` bzw. `leftoverOf`; gültig nur, wenn beide aufeinander zeigen, dasselbe Rezept haben und die
Reste passen – `leftoverPairs`, sonst zwei eigene Gerichte): Das Gericht kauft für beide ein, die Reste nichts; sie haben
die Portion je Person ihres Gerichts, die übrigen Gerichte ihres Tages gleichen die Kalorien aus, und die Resteverwertung
lässt beide, wie sie sind. Über eine Wochengrenze kauft die Woche des Gerichts für beide ein; die Reste bekommen in ihrer
Woche, was das Gericht für sie kocht – auch wenn seine Woche schon geplant war und bleibt. `POST /api/plan` nimmt die
Angaben an und lehnt Paare ab, die keine sind (400). Pläne ohne Reste plant er genau wie bisher. „Neu planen“, Tauschen und
„Rest der Woche neu berechnen“ geben beide als Paar an den Planer (`prepareReplan`, auch wenn der Plan heute beginnt).
Fällt eines weg (vorbei, getauscht, Mahlzeit nicht mehr im Fragebogen), plant der Planer den anderen Platz wie üblich:
Das Gericht bleibt fixiert und kocht nur für sich, der Platz der Reste ist frei, außer er ist vorbei oder gegessen.
`linkLeftovers` hält danach auch Wochen stimmig, die dabei blieben – die Reste bekommen, was ihr Gericht jetzt für sie
kocht; zeigt eines ins Leere, ist es ein eigenes Gericht, und die Einkaufsliste rechnet nach. Mit dem Konto übernimmt
`readPlanRecord` beide Angaben nur als gültiges Paar. Der Verlauf merkt sich beim Gericht, wann es die Reste gab, und bei
den Resten, von welchem Gericht sie sind (Datum und Mahlzeit, auch im Speicher und im Abgleich).
**Reste einplanen** (Teil 4a, `PlanRequest.planLeftovers`, in der App `Settings.planLeftovers` über `planOptions`,
Standard aus): Der Planer bildet solche Paare selbst. Jedes freie Abendessen, auf das am nächsten Tag derselben Woche
ein freies Mittagessen folgt (`leftoverOptions` in `server/src/planner/zeroWastePlanner.ts`), kocht dafür mit, wenn sein
Rezept auch zum Mittagessen passt; sonst plant er das Mittagessen wie üblich. Welche Abendessen das sind, entscheidet die
Belegung bei jeder Bewertung neu (`withLeftovers`) – danach gelten dieselben Regeln wie für fixierte Paare: Das
Abendessen kauft für beide ein, die Reste kaufen nichts, haben seine Portion je Person (auch mit Gästen) und keine
Resteverwertung. Beide haben kein 🔒. Fixierte und entfernte Plätze bleiben, wie sie sind; das letzte Abendessen einer
Woche kocht nur für sich (die nächste Woche hat ihren eigenen Einkauf). Wiederholungen zählen, wie oft ein Gericht
gekocht wird: Reste zählen dafür nicht – auch bei hoher Abwechslung kocht er doppelt –, für „dasselbe am Vortag“ und „am
selben Tag“ schon. In Proben mit verschiedenen Essgewohnheiten kochten 25 bis 26 von 30 Abendessen eines Monats doppelt
(die letzten der vier Wochen nie), der Einkauf wurde günstiger, die Reste der Packungen blieben unter 2 %.
`POST /api/plan` nimmt `planLeftovers` an (nur Ja oder Nein).
Beim Neuplanen bleibt ein Paar, sobald eines von beiden bleibt (fixiert, vorbei oder gegessen; `prepareReplan`): Ist das
Abendessen von gestern schon gekocht, bleiben seine Reste heute Mittag stehen, beide ohne 🔒; kommen beide noch, plant
der Planer sie neu. Ohne die Einstellung plant er genau wie bisher.
**Reste nach „Neu planen“** (Teil 5): Beginnt „Neu planen“ heute und liegt das Gericht davor (gestern bzw. bis drei Tage
davor), ist es gekocht – mit oder ohne Haken „Gegessen“, wie alles Vergangene im Plan. Seine Reste bleiben Reste statt
eines neuen Gerichts mit Einkauf: `prepareReplan` gibt sie mit `LockedMeal.leftoverOf` auf den Tag des Gerichts vor dem
Plan (< 0) und dessen Portionen für sie (`leftoverOf.portions`) an den Planer; `planMonth` (`cookedBefore`) gibt sie wie
Reste aus einer früheren Woche weiter – sie kaufen nichts, haben genau diese Portionen, die übrigen Gerichte ihres Tages
gleichen die Kalorien aus. Im Plan stehen sie mit `leftoverOf.day` < 0 (`leftoversBeforePlan` in
`app/src/lib/leftovers.ts`: nur, wenn sie passen und Portionen haben, sonst ein eigenes Gericht); `linkLeftovers` lässt
sie, wie sie sind, `leftoverLink` zeigt „🥡 Reste von …“ mit dem Tag vor dem Plan (Plan, „Heute“, Tagesdialog, Rezept),
noch einmal „Neu planen“ am selben Tag und „Rest der Woche neu berechnen“ behalten sie, bis ihr Tag vorbei ist. Ihr 🔒
behalten sie, wie sie es hatten. Im Tagesdialog sagen die Rückfrage beim Entfernen und der Hinweis beim Ersetzen, dass das
Gericht schon gekocht ist; Gäste teilen sich, was gekocht ist (die Portion je Person ändert sich, wie im Planer).
`POST /api/plan` nimmt Reste von vor dem Monat nur mit Portionen über 0 an, die dorthin passen (sonst 400), und Portionen
bei Resten eines Gerichts im Monat nicht; mit dem Konto übernimmt `readPlanRecord` sie nur, wenn sie passen.
Einstellen lässt sie sich im Fragebogen (Teil 4b, Schritt „Dein Alltag“): der Chip „🥡 Reste einplanen“ (Standard aus)
mit dem Satz, was er tut. Fehlt Mittag- oder Abendessen bei den Mahlzeiten, sagt ein Hinweis, dass er so nicht wirkt
(`leftoverPlanning` in `app/src/lib/profile.ts`); gibt es schon einen Plan, sagt ein zweiter, dass die Änderung erst mit
„Neu planen“ gilt – Speichern ändert den Plan nicht, wie bei den übrigen Essgewohnheiten. Im Profil steht bei den
Essgewohnheiten „🥡 Reste einplanen: an“, „aus“ bzw. „an, wirkt aber nur mit Mittag- und Abendessen“. Mit Konto gleicht
sich die Einstellung mit den übrigen Essgewohnheiten ab.
In der App (Teil 3a) hat im Tagesdialog jedes Gericht, das sich doppelt kochen lässt, den Chip „🍳 Doppelt kochen“ (nicht
bei Resten, Vergangenem, Gegessenem, gelöschten Rezepten, wenn die Reste schon gegessen sind und am Ende des Plans). Er
öffnet die Auswahl: die Tage später am selben Tag bis drei Tage danach als Chips, darunter die Mahlzeiten des Tages,
vorgewählt, wo die Reste schon stehen, sonst das Mittagessen am nächsten Tag (`leftoverChoices`, `defaultLeftoverChoice`,
beim Wechsel des Tages `leftoverDayChoice` in `app/src/lib/dayDialog.ts`); darunter, was dort wegfällt („Dafür fällt … weg.“)
bzw. warum es nicht geht (schon gegessen, dort stehen schon Reste bzw. ein doppelt gekochtes Gericht – genau die Fälle,
die `cookDouble` ablehnt), und der Hinweis zur Haltbarkeit („🧊 Gekochte Reste halten im
Kühlschrank allgemein 2–3 Tage …“). Erst der Knopf „🍳 Doppelt kochen“ ändert den Plan; bei einem doppelt gekochten
Gericht ist der Chip hervorgehoben, und die Reste ziehen um. Danach steht beim Gericht „🍳 Doppelt gekocht · 🥡 Reste:
Mo., 28.12., Mittagessen“, bei den Resten „🥡 Reste von So., 27.12., Abendessen“ – im Tagesdialog, im Plan und unter
„Heute“, bei den Resten mit dem Hinweis zur Haltbarkeit (`leftoverLink` in `app/src/lib/dayEdit.ts`, nur bei einem
gültigen Paar mit demselben Rezept). Die Rückfrage beim Entfernen nennt die Reste („… seine Reste (Mo., 28.12.,
Mittagessen) entfallen mit.“ bzw. „… dort kochst du dann nur für eine Mahlzeit.“), beim Ersetzen sagt es die
Auswahl der Rezepte oben. Rezept und Kochmodus aus dem Plan zeigen beim Gericht „Zutaten für 2 Person(en) und die Reste“
mit den Mengen für beide Mahlzeiten und „🍳 Doppelt gekocht: davon 2 Portion(en) für die Reste (…)“, bei den Resten „🥡
Reste von … – dort gekocht, hier nur aufwärmen.“ (`PlannedAmounts.link`). Die Auswahl ist eine eigene Komponente
(`app/src/components/LeftoverPicker.tsx`), dieselbe im Tagesdialog und beim „📅 Einplanen“ (Teil 3b, unten bei „Reste
verwerten“). Vorrat, den der Plan nicht kennt und der noch frei ist, nimmt das Gericht beim Doppelt-Kochen auch für die
Reste (`cookDouble` mit `stock`, `cookDoubleEdit` in `app/src/lib/planRecipe.ts`; zu dem, was es schon daraus nimmt, je
Zutat höchstens sein Bedarf) – im Tagesdialog wie beim Einplanen.
**Das Rezept aus dem Plan** (V4.3 Teil 3b): Ein Tipp aufs Gericht im Plan, unter „Heute“ oder im Tagesdialog öffnet das
Rezept mit seinem Platz (`/recipe/<id>?slot=2026-12-27:dinner`, Kalendertag und Mahlzeit; `plannedRecipeHref` in
`app/src/lib/recipeAmounts.ts`). Die Zutaten stehen dann für alle, die dort essen: „Zutaten für 6 Person(en)“, darüber
„📅 Sa., 27.12., Abendessen · 6,6 Portion(en) laut Plan“ – Rezeptmengen × Portionen des Plans plus die Resteverwertung
des Gerichts („♻️ davon 50 g Reste“), genau das, was „Gegessen“ aus dem Vorrat bucht (`plannedAmounts`). Der Umschalter
„1 Portion“ zeigt die Mengen des Rezepts wie bisher. Steht an dem Platz inzwischen ein anderes Gericht (getauscht, neu
geplant, auf einem anderen Gerät geändert) oder liegt der Tag nicht mehr im Plan, zeigt das Rezept wie bisher die Mengen
je Portion. Der Link nennt den Kalendertag statt des Tags ab Planbeginn, weil „Neu planen“ den Plan an einem anderen Tag
beginnen lässt – im Browser bleibt der Link in der Adresse und im Verlauf. Aus dem Verlauf vergangener Plan-Tage öffnet
sich das Rezept wie bisher je Portion.
**Kochmodus** (V5.1): „👩‍🍳 Kochen“ im Rezept öffnet
`/recipe/cook?id=<Rezept>` – aus dem Plan mit dem Platz (`&slot=…`) und, wenn das Rezept gerade auf „1 Portion“ steht, mit
`&portion=1` (`cookHref`, `parseCookParams` in `app/src/lib/cooking.ts`). Vorab eine Übersicht aller Zutaten in den
Mengen des Rezepts (für alle am Platz samt Resteverwertung, umschaltbar auf eine Portion) und der sonstigen Zutaten, dann
ein Schritt je Seite in großer Schrift mit „Für diesen Schritt“: den Zutaten und Gewürzen, die er nennt, in denselben
Mengen. Geblättert wird per Wischen (eine waagrechte Bildlaufleiste mit `pagingEnabled`, im Browser CSS-Scroll-Snap), mit
„Weiter“ und „Zurück“ und im Browser mit den Pfeiltasten; Kopfzeile und Knöpfe folgen immer der Bildlaufposition
(`pageAt`). Der Bildschirm bleibt an (`useKeepScreenOn` in `app/src/lib/useKeepScreenOn.ts` mit `expo-keep-awake`, in Expo
Go enthalten; im Browser über die Wake-Lock-Schnittstelle, nach dem Verdecken des Tabs neu angefordert) – „🔆 Bildschirm
bleibt an“ steht nur da, wenn das auch klappt. „✓ Fertig“ führt zurück ins Rezept.
**Als gegessen abhaken** (V5.1 Teil 4): Unter dem letzten Schritt (bei einem Rezept ohne Schritte unter der Übersicht)
steht „Guten Appetit!“ mit „✓ Als gegessen abhaken“. Aus dem Plan geöffnet – am Platz steht noch dieses Rezept
(`plannedMealAt` in `app/src/lib/recipeAmounts.ts`) – bucht der Knopf genau wie „Gegessen“ im Plan: eine Portion mit den
Nährwerten des Plans ins Tagebuch, die Zutaten für alle am Platz samt Resteverwertung aus dem Vorrat und „✓“ beim
Gericht; das gilt auch, wenn der Kochmodus gerade „1 Portion“ zeigt. Sonst (Rezept aus der Liste, am Platz inzwischen ein
anderes Gericht) kommt eine Portion mit den Nährwerten des Rezepts ins Tagebuch – gerundet wie im Plan, Quelle
„manuell“ –, Vorrat und Plan bleiben (`cookEaten` in `app/src/lib/cooking.ts`). Danach steht dort, was gebucht ist; ein
zweiter Tipp bucht nichts doppelt, und ein im Plan schon abgehaktes Gericht zeigt gleich „✓ Im Plan abgehakt“.
**Timer** (V5.1 Teil 3): Jede Zeitangabe im Schritt steht fett im Text und hat eine Taste „⏱ 5:00“. Ein Tipp startet
den Timer, läuft er, zeigt die Taste die Restzeit („⏳ 4:59“) und hält ihn mit einem Tipp an, angehalten („⏸️“) setzt
ein Tipp ihn fort, abgelaufen („⏰ 0:00“) beendet ihn ein Tipp (`tapTimer`). Alle Timer stehen in einer Leiste über den
Schritten: Restzeit, „Schritt 1 · 5:00“ (ein Tipp blättert dorthin), Anhalten bzw. Fortsetzen, „+1 Min.“ und „✕“ zum
Beenden, darunter der Hinweis, dass Timer nur klingeln, solange die App offen ist. Läuft einer ab, klingelt es sofort
und dann alle 10 Sekunden wieder, bis man ihn beendet oder verlängert – höchstens eine Minute lang; war die App im
Hintergrund, klingelt ein dabei abgelaufener Timer beim Zurückkommen einmal (`app/src/lib/cookTimers.ts`). Die Timer
gehören der App, nicht dem Bildschirm: Sie laufen weiter, wenn man den Kochmodus verlässt, klingeln auch im Rezept und
stehen beim Zurückkommen wieder in der Leiste (je Rezept, bis die App beendet wird); die Uhr dafür tickt jede halbe
Sekunde, solange es Timer gibt (`useCookTimers`). Ton und Vibration (`app/src/lib/timerAlarm.ts`): am Handy ein selbst
erzeugter Signalton (`app/assets/sounds/timer.wav`, neu mit `node scripts/timer-sound.cjs`) über `expo-audio` – in Expo
Go enthalten; er klingt auch im Lautlos-Modus und macht Musik nur kurz leiser – und die Vibration von React Native;
im Browser dieselbe Tonfolge über Web Audio und `navigator.vibrate`, wo es das gibt (`timerAlarm.web.ts`; Browser
erlauben Ton erst nach einem Tipp, deshalb schaltet der Tipp auf die Timer-Taste ihn frei). Das Plugin von `expo-audio`
steht in `app.json` ohne Mikrofon, ohne `RECORD_AUDIO` und ohne Wiedergabe im Hintergrund.
Die Logik dahinter: `timeMentions`
findet die Zeitangaben eines Schritts in allen fünf Sprachen – „5 Minuten“, „10–12 minutes“ (der Timer nimmt die kürzere
Zeit), „1 Std. 30 Min.“, „1 h 30“, „eine halbe Stunde“, „mezz'ora“, „media hora“ –, aber keine Temperaturen, Mengen, Tage
oder „über Nacht“ und nichts über 12 Stunden. Mehrere Timer laufen gleichzeitig über ihre Endzeit (`startTimer`,
`pauseTimer`, `addTime`; `dueTimers` meldet jeden abgelaufenen genau einmal), so stimmt die Restzeit auch nach dem
Sperren des Handys. `cookSteps` ordnet jedem Schritt die Zutaten zu, die er nennt, mit den Mengen, die das Rezept gerade
zeigt (für alle am Platz im Plan oder eine Portion): über die Namen in der Sprache der Schritte (`stepsLanguage`),
Einzahl und Mehrzahl, zusammengesetzte Wörter („Brot“ für Vollkornbrot, „Kartoffelwürfel“), Sammelwörter („Gemüse“) und
Gewürze aus den sonstigen Zutaten. Im Katalog stehen so 99 % der Zutaten in mindestens einem Schritt. Der Web-Rauchtest
spielt den Kochmodus aus dem Plan mit Gästen durch (Mengen wie im Rezept, alle Arten zu blättern, Bildschirm an),
dazu die Timer mit Playwrights Uhr: Starten, Anhalten, Fortsetzen, „+1 Min.“, Ton und Vibration beim Ablauf (nachgestellt
und gezählt), noch einmal nach 10 Sekunden, Ruhe nach dem Beenden und ein Timer, der im Rezept klingelt und beim
Zurückkommen wieder in der Leiste steht. „Als gegessen abhaken“ prüft er gegen „Gegessen“ im Plan: Zwei Browser mit
demselben Vorrat haken dasselbe Gericht ab, einer im Kochmodus, einer im Plan – Vorrat, „✓“ und Tagebucheintrag müssen
gleich sein, auch nach dem Neuladen; ohne Plan kommt eine Portion ins Tagebuch, Vorrat und Plan bleiben.
**Was kann ich damit kochen?** (V5.2 „Reste verwerten“, bisher Teile 1 bis 4a: die Logik, die Karte im Vorrat, der
eigene Bildschirm, „📅 Einplanen“ und „🛒 Fehlendes auf die Liste“): `splitStock`
in `app/src/lib/pantryRecipes.ts` teilt den Vorrat in Verplantes und Freies. Verplant ist, was die Gerichte ab heute,
die noch nicht gegessen sind, aus dem Vorrat nehmen – Rezeptmengen × Portionen plus Resteverwertung, wie „Gegessen“ es
abbucht, die ältesten Posten zuerst; ein Posten, der bis zum Tag des Gerichts verdorben ist, zählt dafür nicht (dann
kauft der Plan frisch ein), für heute zählt alles. `pantryRecipes` nimmt die Rezepte, die zu den Essgewohnheiten passen
(dieselbe Prüfung wie im Planer, auch die Kochzeit) und von denen etwas im freien Vorrat ist, mit den Mengen für die
Personen aus dem Fragebogen: Anteil im Vorrat (Durchschnitt über die Zutaten; ab 90 % der Menge zählt eine Zutat als
da), „3 von 5 Zutaten da“, bald Ablaufendes (höchstens 2 Tage wie „Bald verbrauchen“, auch Überfälliges) und was fehlt,
in ganzen Packungen mit Richtpreis. Zuerst kommen Rezepte, die bald Ablaufendes verbrauchen, dann die übrigen, jeweils
nach Anteil. Die Karte „Damit kannst du kochen“ im Vorrat zeigt davon bis zu sechs, die mindestens zur Hälfte da sind –
nach dem Wocheneinkauf zählt sie also nur, was nach den geplanten Gerichten übrig bleibt. Alle Vorschläge zeigt der
Bildschirm „Was kann ich damit kochen?“ (`/leftovers`, `app/src/app/leftovers.tsx`; „Alle Vorschläge ›“ in der Karte,
„🧺 Mit dem Vorrat kochen“ oben unter Rezepte). `pantrySections` teilt ihn in zwei Abschnitte: oben „⏳ Verbraucht, was
bald abläuft“ – jedes Rezept mit bald Ablaufendem, egal wie viel sonst da ist –, darunter „🧺 Das meiste ist schon da“,
die übrigen ab der Hälfte; so verschwindet ein Rezept, für das alles da ist, nicht hinter vielen mit einer einzigen bald
ablaufenden Zwiebel. Je Rezept „4 von 5 Zutaten da“, was bald abläuft („Babyspinat hält noch 1 Tag“, orange bzw. rot wie
im Vorrat), „Fehlt: …“ mit Mengen und – liegt Fehlendes verplant im Vorrat – „📅 Im Vorrat, aber für den Plan verplant:
…“ (`reservedMissing`); 30 je Abschnitt, „Mehr anzeigen“ wie in „Entdecken“. Bei leerem Vorrat führt „＋ Lebensmittel
hinzufügen“ zurück in den Vorrat und öffnet dort gleich die Auswahl (`/pantry?add=…`). Karte und Bildschirm rechnen
über denselben Hook (`usePantryRecipes`). Der Web-Rauchtest legt alles Nicht-Vegane in den Vorrat: Mit „alles“ zeigt die
Karte Vorschläge und „Alle Vorschläge ›“, vegan weder Karte noch Knopf. Den Bildschirm spielt er mit einem Vorrat durch,
in dem Babyspinat, Feta und Paradeiser bald ablaufen: beide Abschnitte nach ihren Regeln, „Fehlt“ nur bei Fehlendem,
„Mehr anzeigen“, ein Tipp öffnet das Rezept, beide Wege dorthin, der leere Vorrat und – mit Porridge im Plan – die dafür
verplanten Haferflocken bei der Joghurt-Bowl.
**Einplanen** (Teil 3, `app/src/components/PlanRecipeDialog.tsx`, Logik in `app/src/lib/planRecipe.ts`): Unter jedem
Vorschlag steht „📅 Einplanen“. Der Dialog zeigt die Tage ab heute bis zum Ende des Plans (`planDays`; zuerst sieben,
„Weitere Tage“ zeigt den Rest), „Heute“ ist vorausgewählt; hält bald Ablaufendes des Rezepts nicht bis zum gewählten Tag,
warnt er („⚠️ Hält nicht bis dahin: Feta“, `spoilsBefore`). Darunter Frühstück, Mittag- und Abendessen des Tages
(`recipeSlots`): an einer freien oder entfernten Mahlzeit „＋ Hinzufügen“, an einer geplanten „⇄ Ersetzen“ – beides wie im
Tagesdialog (`lib/dayEdit.ts`, im Store `editPlanDay`): Die anderen Gerichte bleiben, die Einkaufsliste rechnet nach, das
neue Gericht ist fixiert 🔒. Wo das Rezept schon steht, steht „✓ Steht schon im Plan“, Gegessenes und Vergangenes bleiben.
Danach nennt der Dialog, was sich auf den Einkaufslisten geändert hat – je Woche „dazu“ bzw. „nicht mehr nötig“ in ganzen
Packungen (`shoppingChanges`) oder „Die Einkaufsliste bleibt gleich“ –, und „📅 Im Plan ansehen“ öffnet im Plan-Tab den
Tagesdialog des Tages (`/plan?date=<Kalendertag>&open=…`, `parseDayParam`; nach dem Schließen ohne `date` in der Adresse).
Ohne Plan bzw. nach seinem Ende ein Hinweis mit „📅 Zum Plan“. Der Web-Rauchtest spielt das mit einem Plan nur für Mittag-
und Abendessen durch: der Hinweis ohne Plan, die Tage (erst 7, dann alle), die Warnung für Feta am nächsten Tag, ein
Frühstück hinzufügen und ein Mittagessen ersetzen – alle anderen Gerichte bleiben, und die Bestätigung nennt genau die
Packungen, um die sich die Einkaufslisten geändert haben (unabhängig aus dem gespeicherten Plan nachgerechnet) –, „Im
Plan ansehen“ und „Steht schon im Plan“.
**Vorrat, den der Plan nicht kennt** (Teil 3b): Die Einkaufsliste rechnet mit dem Vorrat, den der Plan beim Planen
kannte. Was danach dazukam – von Hand, über den Kassenbon, Reste eines früheren Plans –, kaufte sie beim Einplanen noch
einmal. Jetzt sucht `unknownStock` (`lib/planRecipe.ts`) beim Einplanen und im Tagesdialog (Ersetzen, Hinzufügen) je
Zutat des Rezepts, was im freien Vorrat liegt (`splitStock`) und bis zum gewählten Tag hält (für heute alles), ohne das,
was der Plan in der Woche ohnehin übrig hat (ungenutzter Vorrat, Rest der Packungen – auch, wenn noch nicht eingekauft
ist: lieber einmal zu viel einkaufen als ohne Zutat dastehen). Davon nimmt das Gericht je Zutat höchstens, was es
braucht, und merkt es sich (`PlannedMeal.fromStock`, `lib/dayEdit.ts`); dafür kauft die Einkaufsliste nichts ein. Das
gilt weiter nach Änderungen anderer Tage, mit Gästen (bei weniger Personen höchstens der neue Bedarf, bei mehr kauft die
Liste den Rest), beim Tauschen ab einer späteren Woche und bei „Rest der Woche neu berechnen“: Fixierte Gerichte bringen
den Vorrat zum Planer mit (`LockedMeal.fromStock`, `prepareReplan` mit `fromStock`), der dafür nichts einkauft. Plant er
ab der ersten Woche mit dem Vorrat von heute („Neu planen“, Tauschen in Woche 1), kennt er ihn ohnehin; mitgegeben
zählte er doppelt. Mit dem Konto gleicht sich die Angabe mit dem Plan ab (`readPlanRecord` übernimmt nur Zutaten mit
einer Menge über 0). Der Web-Rauchtest legt nach dem Planen 5 kg Feta in den Vorrat, plant einen Vorschlag mit Feta
morgen zum Frühstück ein und prüft: Das Gericht nimmt den Feta, die Einkaufsliste kauft keinen dazu, die Bestätigung
nennt genau die übrigen Änderungen, nach „Rest der Woche neu berechnen“ bleibt es dabei, und ein Gericht mit Feta, das
im Tagesdialog das Abendessen ersetzt, nimmt ihn ebenso – auch doppelt gekocht.
**Doppelt kochen nach dem Einplanen** (Backlog V5.3 Teil 3b): Unter der Bestätigung steht „Gleich für eine spätere
Mahlzeit mitkochen? Dort isst du dann die Reste.“ und der Chip „🍳 Doppelt kochen“ (`plannedDish`: wie im Tagesdialog,
solange das Rezept dort steht und es einen Platz für Reste gibt). Er öffnet dieselbe Auswahl wie im Tagesdialog
(`LeftoverPicker`: später am selben Tag bis drei Tage danach, vorgewählt das Mittagessen am nächsten Tag); erst der Knopf
ändert den Plan, mit dem Vorrat, der noch frei ist (`cookDoubleEdit`). Danach nennt die Bestätigung die Reste („🍳 Doppelt
gekocht · 🥡 Reste: Mo., 28.12., Mittagessen“), was für sie wegfällt („Dafür entfällt … (Mo., 28.12., Mittagessen).“ –
`droppedMeals`: auch der frühere Platz, wenn die Reste umziehen, nicht die Reste eines ersetzten Gerichts, die jetzt zum
neuen gehören), den Hinweis zur Haltbarkeit und die Änderungen der Einkaufsliste seit dem Einplanen; der Chip ist dann
hervorgehoben, und ein weiterer Tipp lässt die Reste umziehen. Der Web-Rauchtest spielt das mit dem Feta-Vorschlag durch:
die Auswahl (morgen nur Mittag- und Abendessen, dazu drei Tage, vorgewählt übermorgen mittags), danach Gericht und Reste
im gespeicherten Plan, sonst kein Gericht geändert, die Zeilen der Bestätigung mit den Packungen (unabhängig
nachgerechnet), Feta für beide Mahlzeiten aus dem Vorrat, hell und dunkel.
**Fehlendes auf die Einkaufsliste** (Teil 4a, `app/src/lib/shoppingExtras.ts`): Fehlt einem Vorschlag etwas, steht
darunter neben „📅 Einplanen“ „🛒 Fehlendes auf die Liste“. Ein Tipp setzt es in eigene Zeilen „Zusätzlich“ der
Einkaufsliste (`addMissing`, im Store `shoppingExtras`) – neben dem Wocheneinkauf des Plans und auch ohne Plan; darunter
steht, was jetzt dort steht, in ganzen Packungen, und der Knopf heißt „✓ Auf der Einkaufsliste“ und führt hin
(`missingOnList`). Je Zutat eine Zeile, die sich merkt, wie viel welches Rezept braucht: Dasselbe Rezept noch einmal
ändert nichts, zwei Rezepte mit derselben Zutat zählen zusammen, wird es dadurch eine Packung mehr, ist ein Haken wieder
weg. In der Einkaufsliste (`extraLines`) ganze Packungen mit Richtpreis und „für <Rezept>“, nach Kategorie wie im Laden;
abhaken wie die übrigen Zeilen, „✕“ nimmt eine Zeile von der Liste. „Abgehaktes in den Vorrat“ bucht Abgehaktes aus der
gewählten Woche und aus „Zusätzlich“ zusammen als Packungen × Packungsgröße (`bookExtras`); gebuchte Zeilen „Zusätzlich“
sind danach weg, ein zweiter Tipp findet sie nicht mehr. Ein neuer Plan lässt die Zeilen stehen; „Liefern lassen“
bestellt weiter nur die Woche des Plans. Mit dem Konto gleichen sie sich ab (Teil 4b, Art `extras`, unten): Abhaken,
„✕“ und Buchen auf einem Gerät kommen auf den anderen an, und eine gebuchte Zeile bucht dort keiner ein zweites Mal. Der Web-Rauchtest
prüft den Knopf bei jedem Vorschlag mit „Fehlt:“, setzt einem Rezept zwei fehlende Zutaten auf die Liste, bucht eine,
entfernt die andere (danach fehlt im Bildschirm nur noch sie) und bucht mit Plan eine Zeile der Woche und eine
„Zusätzlich“ mit einem Tipp.
**Einkaufsliste nach Laden sortieren** (Backlog V5.4 Teil 1, `app/src/lib/shopOrder.ts`): Die Bereiche der
Einkaufsliste (Kategorien der Zutaten) stehen in der Reihenfolge des gewählten Ladens (`Settings.shops` und `shopId`;
ohne Laden die Standardreihenfolge `CATEGORY_ORDER`: frisch zuerst, Vorratsschrank zuletzt). „🏪 Reihenfolge im Laden“
über der Liste klappt alle zehn Bereiche mit Pfeilen nach oben und unten auf (`moveCategory`, am Rand gesperrt; im Store
`changeShopOrder`, aus der aktuellen Reihenfolge berechnet); die erste Änderung legt den ersten Laden an (`withShopOrder`),
„Standardreihenfolge“ fragt vorher nach. Eine Reihenfolge aus dem Speicher oder von einem anderen Gerät wird ergänzt,
statt Bereiche zu verlieren (`readOrder`: Unbekanntes und Doppeltes fällt weg, ein fehlender Bereich kommt hinter den, der
ihm in der Standardreihenfolge vorausgeht); Läden prüft `readShops` (Kennung, Name bis 40 Zeichen, höchstens zehn). In
jedem Bereich steht zuerst, was noch fehlt, dann Abgehaktes; ganz abgehakte Bereiche rutschen ans Ende (`shopGroups`), in
„Zusätzlich“ rutscht Abgehaktes ans Ende der Karte (`shopSorted`). Mit dem Konto gleicht sich die Reihenfolge mit den
übrigen Einstellungen ab (Eintrag `settings`, `readSettings` prüft die Läden). Der Web-Rauchtest schiebt den
Vorratsschrank ganz nach oben, prüft die Reihenfolge von Woche und „Zusätzlich“ (auch nach dem Neuladen), hakt ab, bis
„Gemüse“ ans Ende rutscht, und setzt mit Rückfrage zurück.
**Mehrere Läden** (V5.4 Teil 2, ebenfalls `lib/shopOrder.ts`): Über der Liste steht je Laden ein Chip, sobald es zwei
Läden gibt oder der einzige einen Namen hat (`showShopChips` – den Laden ohne Namen, den die erste Änderung der
Reihenfolge anlegt, zeigt die Liste nicht als Chip, in der Karte heißt er „Laden 1“); ein Tipp wählt ihn (`chooseShop`),
die Liste folgt seiner Reihenfolge. „＋ Laden“ (bei den Chips, sonst neben „🏪 Reihenfolge im Laden“; höchstens zehn)
fragt nach dem Namen und legt den Laden mit der Standardreihenfolge an, wählt ihn und klappt seine Reihenfolge auf
(`addShop`, Kennung die kleinste freie Zahl). In der Karte „Reihenfolge im Laden“ steht der Name des gewählten Ladens mit
„✏️ Umbenennen“ (`renameShop`), ab zwei Läden unten „🗑️ Laden löschen“ mit Rückfrage (`removeShop`: nie den letzten; war
er gewählt, gilt der erste). Namen ohne Leerraum am Rand und bis 40 Zeichen (`cleanShopName`); einen leeren oder schon
vergebenen Namen (Groß- und Kleinschreibung zählt nicht) meldet das Feld gleich und sperrt den Knopf (`shopNameProblem`).
Im Store ändert `changeShops` die Läden aus den aktuellen Einstellungen; bleibt alles gleich, wird nichts gespeichert oder
abgeglichen. Läden und Wahl (`shopId`) gehören zu den Einstellungen und gelten mit Konto auf allen Geräten. Der
Web-Rauchtest benennt den Laden ohne Namen in „Hofer“ um, legt „Billa“ an (ohne Namen und mit doppeltem Namen gesperrt),
wechselt zwischen beiden (auch nach dem Neuladen) und löscht mit Rückfrage, bis nur einer bleibt; `web:account` prüft
zwei Läden samt Wahl im Konto und im frischen Browser.
**Wasser trinken** (V5.5 Teil 2, `app/src/components/WaterCard.tsx`, Logik in `lib/water.ts` und `lib/diary.ts`): Die
Karte „💧 Wasser“ steht auf „Heute“ unter den Gerichten des Tages. „＋ 250 ml“ trägt ein Glas in der eingestellten Größe
für heute ein (`addGlass`, im Store `drinkWater`; eine Menge außerhalb von 50 bis 2000 ml zählt nicht), „↩️ Rückgängig“
löscht das zuletzt eingetragene Glas des Tages mit Löschmarke (`undoGlass`, im Store `undoWater` – auch eines von einem
anderen Gerät; ohne Glas gesperrt). Darüber „1,25 von 2 l“ (`formatLiters`: Liter im Format der Sprache) mit blauem
Balken und „Noch 0,75 l bis zum Tagesziel.“ bzw. „✓ Tagesziel erreicht“ (`waterGoalStatus`). „🥛 Glasgröße“ klappt die
Größen aus `GLASS_CHOICES` auf, gemerkt in `waterGlassMl`. Das Tagesziel (`waterGoalMl`) ändert im Profil die Karte
„💧 Wasser“ mit „－“ und „＋“ in Schritten zu 250 ml von 0,5 bis 6 l (`stepWaterGoal`: ein Ziel zwischen den Schritten
rastet ein, am Rand gesperrt); darunter der Richtwert der Deutschen Gesellschaft für Ernährung (rund 1,5 l Getränke am
Tag, mehr an heißen Tagen und nach dem Sport – [DGE: Getränke](https://www.dge.de/gesunde-ernaehrung/gut-essen-und-trinken/dge-ernaehrungskreis/getraenke/))
und der Hinweis, bei einer Erkrankung der ärztlichen Vorgabe zu folgen. Glasgröße und Ziel gleichen sich mit den
Einstellungen ab. Der Web-Rauchtest trägt Gläser ein, nimmt eines zurück, wählt 500 ml, lädt neu, geht über das Ziel und
ändert das Ziel im Profil (bei 0,5 l gesperrt), hell und dunkel.
**Wasser in der Ernährungshistorie** (V5.5 Teil 3, `historySummary` in `app/src/lib/history.ts`, Anzeige in
`app/src/app/profile.tsx`): Gläser zählen weiter nicht als Mahlzeit (kein erfasster Tag, keine Kalorien), haben aber
eigene Werte – je Tag (`water` in `HistoryDay`), im Durchschnitt an Tagen mit Wasser (`water: { days, avg }`) und je
Balken (`waterDays`, `water` in `HistoryBar`: Ø ml pro Tag mit Wasser in der Woche bzw. im Monat). Im Profil zeigt
„💧 Wasser“ in der Historie „Ø 1,42 l an Tagen mit Wasser (Ziel 2 l)“, an wie vielen Tagen Wasser eingetragen ist, und
blaue Balken mit dem Tagesziel als Linie (über dem Ziel bleiben sie blau); die Liste zum Blättern (`list`) nennt je Tag
„💧 0,75 l Wasser“ und zeigt auch Tage nur mit Wasser, ohne Kalorien. „Alles“ beginnt mit dem ersten Eintrag, auch einem
Glas. Kennt der Server Wasser nicht (älter als die App), steht unter 💾 Sicherung „Getrunkenes Wasser bleibt vorerst auf
diesem Gerät …“ – erst nach seiner Antwort für diesen Besitzer (`heldBackByServer` in `lib/diary.ts`). Wasser gehört zum
Tagebuch: Datenschutzerklärung Abschnitt 2 und B5. Der Web-Rauchtest prüft die Historie mit Gläsern an drei Tagen und
Mahlzeiten an zweien, `web:account` das Glas im zweiten Browser und den älteren Server ohne Wasser.

**Gewicht im Tagebuch** (V5.6 Teil 1, `app/src/lib/weight.ts` und `lib/diary.ts`; in der App noch nicht sichtbar): Jedes
Wiegen ist ein Eintrag im Tagebuch (`source: "gewicht"`, Gewicht in kg in `weight`, ohne Nährwerte, Titel „⚖️ 72.5 kg“
für Sicherungsdateien und ältere Fassungen). Je Tag zählt ein Wert: `setWeight` ersetzt den Wert eines Tages (dieselbe
Kennung, neuer Zeitpunkt) und räumt weitere Werte des Tages – zwei Geräte ohne Verbindung – mit Löschmarke weg,
`removeWeight` löscht ihn; `weightOfDay` und `weightSeries` liefern den Wert eines Tages bzw. den Verlauf für die Kurve.
Gespeichert wird in kg mit höchstens zwei Nachkommastellen (20 bis 400 kg), angezeigt in kg oder lb (`weightUnit` in den
Einstellungen, mit Konto abgeglichen; Pfund als Vorgabe nur auf Geräten aus den USA, Liberia und Myanmar –
`defaultWeightUnit`); `parseWeight` liest „72,5“ wie „72.5“, und ein Wert in lb mit einer Nachkommastelle kommt ohne
Rundungsfehler zurück. Das Gewicht ist ein Gesundheitsdatum: Der Server nimmt es nur mit Konto und der Einwilligung in
die Sicherung in Fassung 2 an (`diarySourcesFor` in `server/src/diary/store.ts`) und nennt es nur dann in `sources` –
sonst bleibt es auf dem Gerät, ohne dass der Abgleich ständig neu anfängt. „Meine Daten exportieren“, die CSV (Spalte
„Gewicht (kg)“ bzw. „(lb)“) und die JSON-Sicherung nehmen es mit; die Historie zählt es nicht als Mahlzeit.

**Gewicht eintragen und Kurve** (V5.6 Teil 2, `app/src/components/WeightCard.tsx`, Logik in `lib/weight.ts`,
`lib/history.ts` und `lib/lineChart.ts`): Die Karte „⚖️ Gewicht“ steht im Profil über der Ernährungshistorie. Oben der Tag
– heute oder mit „‹“ ein Tag davor (`stepWeightDay`: nie nach heute, nicht vor 2000), „↩️ Zurück zu heute“ –, darunter
sein Wert („Eingetragen: 72,4 kg“) und das Feld zum Eintragen bzw. Ändern mit dem Wert des Tages; „Speichern“ oder die
Eingabetaste ersetzt den Wert des Tages (`saveWeight` im Store, `setWeight`), ein Tippfehler wie 7,25 meldet den Bereich
(20 bis 400 kg bzw. 44,1 bis 881,8 lb). „🗑️ Löschen“ fragt nach und setzt eine Löschmarke (`deleteWeight`). Die Einheit kg
oder lb wählt man in der Karte. In der Ernährungshistorie steht unter den Kalorien „⚖️ Gewicht“: „Zuletzt 72,1 kg am
1.1.2027“, die Änderung im Zeitraum („−1,3 kg seit 29.12.2026“, `formatWeightChange`), an wie vielen Tagen gewogen, und
die Kurve – je Balken der Historie ein Punkt mit dem Ø der Tage mit Gewicht (`weightDays`, `weight` in `HistoryBar`),
links die Achse in ganzen kg bzw. lb mit mindestens 2 kg bzw. 4 lb (`weightAxis`), damit kleine Schwankungen nicht wie
große aussehen; ohne Ziellinie und ohne Wertung. Gezeichnet wird ohne SVG aus Punkten und gedrehten Strichen
(`lineChart`), Screenreader hören den Verlauf als Satz. In der Liste der Tage steht je Tag „⚖️ 72,1 kg“, auch an Tagen nur
mit Gewicht (`weight` in `HistoryDay`). Der Web-Rauchtest spielt Eintragen, Ändern, gestern, lb, Löschen und die
Historie samt Kurve durch.

**Gewicht sichern** (V5.6 Teil 3a, `app/src/lib/diaryBackup.ts`, `lib/weight.ts`, `components/DiaryConsent.tsx` und
`WeightCard.tsx`): Die Einwilligung in die Sicherung des Tagebuchs hat Fassung 2 (`DIARY_CONSENT_VERSION`): Ihr Text nennt
getrunkenes Wasser und – nur mit Konto – das Gewicht; „Was du isst und wiegst …“. Wer Fassung 1 zugestimmt hatte, wird
einmal neu gefragt (`diaryBackupRenewal`): Die Frage auf „Heute“ und im Profil sagt zuerst, was sich geändert hat und
dass „Nein, nur auf diesem Gerät“ die Sicherung ausschaltet und auf dem Server löscht; bis zur Antwort pausiert sie
(„⏸️ Die Sicherung pausiert …“ unter 💾 Sicherung); im Profil bietet die Frage dann neben „Abbrechen“ auch „Nein“ an,
denn „Sicherung ausschalten“ gibt es bis zur Antwort nicht. Eine Zustimmung zu Fassung 2 auf einem anderen Gerät des
Kontos gilt auch hier; eine zu Fassung 1 im Konto (neues Gerät, nach dem Anmelden) macht die Frage ebenfalls zur
Erneuerung (`fromServerConsent`), weil es dort schon eine Sicherung gibt. Nach dem Ja gleicht die App gleich ab, und der Server nennt „gewicht“ in `sources` –
so geht das Gewicht, das auf dem Gerät gewartet hat, im selben Abgleich hoch. Die Karte „⚖️ Gewicht“ sagt, wo es liegt
(`weightBackup`): ohne Server auf dem Gerät, ohne Konto auf dem Gerät („nur mit Konto“), mit Konto bis zum Ja auf dem
Gerät, mit Konto und Ja gesichert – oder wartend, wenn ein älterer Server es nicht annimmt (`heldBackByServer(…,
"gewicht")`, im Store `diarySync.weightWaiting`); bei eingeschalteter Sicherung steht unter 💾 Sicherung dazu eine Zeile.
Datenschutzerklärung B5: das Gewicht als Gesundheitsdatum, auf dem Server nur mit Konto und der Fassung, die es nennt,
und dass FoodTracker bei einem geänderten Text neu fragt. `web:account` prüft das Gewicht ohne Konto (bleibt auf dem
Gerät, keine Anfragen in Schleife), mit Konto (im Konto und im frischen Browser) und ein Konto mit Fassung 1 (neue Frage,
bis dahin kein Abgleich, danach Mahlzeit und Gewicht im Konto).

**Vorschlag fürs Kalorienziel** (V5.6 Teil 3b, `app/src/lib/profile.ts`, in `components/WeightCard.tsx`): Sind im
Fragebogen Körperdaten eingetragen (`settings.body`) und weicht das Gewicht zurzeit deutlich davon ab, steht in der Karte
„⚖️ Gewicht“ „💡 Kalorienziel neu berechnen?“ mit dem Ziel, das dieselbe Rechnung wie im Fragebogen ergibt (`dailyKcal`,
nie unter 1200 kcal). Gewicht zurzeit ist der Ø der Tage mit Gewicht in der Woche bis zum letzten Wiegen (`recentWeight`),
damit eine einzelne Schwankung nichts auslöst; war das letzte Wiegen vor mehr als zwei Wochen, gibt es keinen Vorschlag.
„Deutlich“ heißt mindestens 2 kg und mindestens 3 % des Gewichts im Fragebogen, und das neue Ziel ist ein anderes als das,
das gerade gilt (`kcalSuggestion`). Nur der Knopf „Auf … kcal anpassen“ ändert etwas: Er schreibt das Gewicht in ganzen kg
in den Fragebogen und das neue Ziel in die Einstellungen (`acceptKcalSuggestion`; mit Konto auf allen Geräten), danach
eine Zeile mit „↩️ Rückgängig“. „Heute“ rechnet gleich mit dem neuen Ziel; ein bestehender Plan erst ab dem nächsten
„Neu planen“ – das sagt die Karte, sobald es einen Plan gibt. „Nein, danke“ merkt sich beide Gewichte
(`dismissKcalSuggestion`, im Store `kcalDismissal`) nur auf diesem Gerät, weil es das Gewicht aus dem Tagebuch enthält,
das nur mit Konto und der Einwilligung in die Sicherung auf den Server geht; ein neuer Vorschlag kommt erst, wenn sich
das Gewicht im Fragebogen geändert hat oder das Gewicht zurzeit noch einmal deutlich vom Wert beim Ablehnen abweicht.
Die Gewichte stehen in kg oder lb wie in der Karte. Datenschutzerklärung Abschnitt 2 nennt das „Nein, danke“ als Angabe
auf dem Gerät. Der Web-Rauchtest spielt Vorschlag, „Nein, danke“, Neuladen, Plan, lb, Annehmen und „Rückgängig“ durch.

**Erinnerungen** (V5.7 Teil 1 und 2, `app/src/lib/reminders.ts`, `reminderSchedule.ts`, `notifications.ts`,
`useReminders.ts`, Karte `components/ReminderCard.tsx`): Lokale Benachrichtigungen ans
Abhaken der Mahlzeiten, ans Einkaufen, an Vorrat, der nur noch bis morgen hält, und ans Wassertrinken – alles
standardmäßig aus (`DEFAULT_REMINDERS`), die Einstellungen nur auf diesem Gerät (`reminders` im Store, `readReminders`,
kein Abgleich). `plannedReminders` rechnet aus, was das Gerät für heute und die sechs Tage danach planen soll: nur
Zeitpunkte nach der laufenden Minute, nach Zeit geordnet, höchstens 60 (iOS behält je App nur die nächsten 64).
Mahlzeiten nennen das Gericht aus dem Plan (Reste als „Reste von …“) und fallen für Gegessenes und Entferntes weg; ohne
Gericht an dem Platz bitten sie ums Eintragen, außer in den zwei Stunden davor steht schon eine Mahlzeit im Tagebuch.
Wasser kommt zu den Uhrzeiten von–bis (alle 2, 3 oder 4 Stunden), nicht mehr nach dem Tagesziel und nicht, wenn in der
Stunde davor ein Glas dazukam. Der Vorrat meldet sich am Vortag des Tages, an dem er „heute verbrauchen“ zeigt, mit bis
zu drei Namen; Einkaufen am gewählten Wochentag. Jede Erinnerung hat eine feste Kennung (`ft-reminder-…`), damit die App
nur Geändertes neu planen muss, und den Bildschirm, den ein Tipp öffnet. Eingeschaltet wird unter 👤 Profil → 🔔
Erinnerungen: je Mahlzeit, Einkaufen (mit Wochentag), Vorrat und Wasser (von–bis, alle 2, 3 oder 4 Stunden) ein Schalter
mit Uhrzeit in Viertelstunden; erst beim ersten Einschalten fragt das Betriebssystem nach der Erlaubnis (Android legt
vorher den Kanal „Erinnerungen“ an). Abgelehnt bleibt der Schalter aus, und an der Stelle steht „Einstellungen öffnen“;
im Browser sagt die Karte „nur in der App auf dem Handy“. `useReminderSync` (im Wurzel-Layout) plant über
`expo-notifications` (~58.1.12, nur lokal, in `app.json` ohne Push-Berechtigung für iOS) beim Start, wenn die App wieder
nach vorn kommt und 1,5 Sekunden nach jeder Änderung an Plan, Gegessenem, Vorrat, Tagebuch, Sprache oder Einstellungen –
auf dem Weg in den Hintergrund sofort: `reminderChanges` vergleicht mit dem, was beim Betriebssystem liegt (Kennung und
Fingerabdruck aus Zeitpunkt, Bildschirm, Titel und Text in den Daten der Benachrichtigung), und nur Geändertes wird
abgesagt bzw. mit dem Auslöser `DATE` neu geplant. Wer nie etwas einschaltet, lädt das Modul nie (Expo Go warnt sonst bei
jedem Start, dass Push dort nicht geht); ob noch etwas geplant sein könnte, merkt sich das Gerät unter
`foodtracker/reminders/v1`, damit Ausschalten auch nach einem Neustart absagt. Die Karte zeigt, was als Nächstes kommt,
und sagt: Die App plant jeweils für sieben Tage; eine Woche nicht geöffnet, pausieren die Erinnerungen. Ein Tipp auf die
Benachrichtigung (Teil 3, `useReminderTaps`) öffnet „Heute“ (Mahlzeiten und Wasser), die Einkaufsliste bzw. den Vorrat –
auch, wenn die App dafür erst startet (`getLastNotificationResponse`, danach vergessen). `router.dismissTo` schließt, was
darüber offen ist (Rezept, Kochmodus, Profil, auch ein Fenster wie der Fragebogen), und wechselt den Tab; geändert wird
nichts. `reminderTapTarget` nimmt nur den Tipp selbst (keine anderen Aktionen), nur Kennungen `ft-reminder-…` und nur
eines der drei Ziele aus den Daten der Benachrichtigung; denselben Tipp öffnet `reminderTapHandler` nur einmal. Die
Tipps beobachtet die App nur, solange Erinnerungen an sind oder beim Start noch welche geplant sein konnten. Die
Datenschutzerklärung nennt die Erinnerungen in Abschnitt 2 (Einstellungen nur auf dem Gerät, geplant beim
Betriebssystem, kein Server und kein Push-Dienst, je nach Handy auf dem Sperrbildschirm sichtbar).

Über 60 Testpläne (1–4 Personen, verschiedene Ernährungsformen) bleiben im Schnitt 0,3 %
der verderblichen Einkäufe übrig, im schlechtesten Fall 4 %.

## Anmeldung und Admins einrichten

**Konten mit E-Mail und Passwort** gehen ohne weitere Einrichtung: in der App unter 👤 Profil → „Anmelden oder
registrieren“, dort auch „Passwort vergessen?“ (nur mit Mail-Dienst, siehe unten). Angemeldet bleibt man, bis man sich
abmeldet oder die Sitzung abläuft – auf dem Handy liegt sie verschlüsselt im Schlüsselbund bzw. Keystore
(`expo-secure-store`), im Browser in localStorage. Unter „Konto verwalten“ im Profil: Passwort ändern, „Meine Daten
exportieren“ und Konto löschen. Passwörter speichert der Server nur als scrypt-Hash
(`node:crypto`, mindestens 10 Zeichen), Sitzungen gelten 30 Tage und enden beim Abmelden. Gegen das Durchprobieren
gibt es Grenzen pro IP-Adresse und pro E-Mail-Adresse (`429 auth_rate_limited` mit `Retry-After`); unbekannte Adressen
und falsche Passwörter ergeben dieselbe Antwort. Endpunkte: `POST /api/auth/register`, `POST /api/auth/login`,
`POST /api/auth/password` (ändern, andere Geräte werden abgemeldet), `DELETE /api/auth/me` (Konto mit allen Daten auf
dem Server löschen, mit Passwort bestätigt), `GET /api/auth/export` („Meine Daten exportieren“ als JSON).
„Passwort vergessen?“ (`/api/auth/password/forgot` und `/reset`, ein 8-stelliger Code per E-Mail, 30 Minuten gültig)
gibt es nur mit einem Mail-Dienst (`SMTP_*` in `server/.env`, Beispiel Gmail in `.env.example`); `GET /api/auth/config`
meldet, ob er eingerichtet ist. Hinter einem Proxy (Cloudflare Tunnel, Render) `TRUST_PROXY=cloudflare` setzen, damit
die Grenzen pro IP-Adresse greifen (siehe „Sicherheit“ unter „Server im Internet (Docker)“).

**Was das Gerät ohne Konto hatte, kommt mit:** Nach jeder Anmeldung ruft die App einmal `POST /api/auth/claim-device`
auf. Fotos, Sterne, geteilte Rezepte, Favoriten und Meldungen der Geräte-ID gehören danach dem Konto, die Sicherung des
Tagebuchs unter der Geräte-ID wandert ins Konto und ist dort danach weg. Nichts doppelt: Hat das Konto dasselbe Rezept
oder Foto schon bewertet, favorisiert oder gemeldet, gilt seine Fassung; im Tagebuch gewinnt wie beim Abgleich die
neuere Fassung. Plan, Einkaufsliste, Vorrat, eigene Rezepte und Fotos, Favoriten und Essgewohnheiten gehen beim ersten
Abgleich mit dem Konto ganz hoch (Abschnitt „Datenbank“, „Abgleich mit der App“). Die Geräte-ID besteht nur aus Buchstaben,
Ziffern, „-“ und „_“ – der Server lehnt andere ab, damit sich kein Gerät als Konto (`user:<id>`) ausgeben kann.

Der Server liest außerdem diese Umgebungsvariablen:

| Variable | Bedeutung |
|---|---|
| `ADMIN_EMAILS` | Kommagetrennte E-Mail-Adressen, die bei der Anmeldung automatisch Admin werden (z. B. deine eigene). Konten mit Passwort erst mit bestätigter Adresse (bisher durch einmal „Passwort vergessen?“), sonst könnte sich jede:r mit dieser Adresse registrieren. Weitere Admins vergibst du danach im Admin-Bereich. |
| `APPLE_BUNDLE_IDS` | Bundle-IDs für „Mit Apple anmelden“. Standard `host.exp.Exponent` (Expo Go); für die eigene App `com.bennitut.foodtracker` ergänzen. |
| `GOOGLE_WEB_CLIENT_ID` | Client-ID vom Typ „Webanwendung“ aus der Google Cloud Console für „Mit Google anmelden“ im Browser (anlegen: [`docs/GOOGLE-ANMELDUNG.md`](docs/GOOGLE-ANMELDUNG.md)); die App bekommt sie über `/api/auth/config`. Den Clientschlüssel (`GOCSPX-…`) nimmt der Server hier nicht an – die App bekäme ihn –, die Startmeldung sagt es. Hat die von Google bestätigte Adresse schon ein Konto mit Passwort, legt der Server nicht still ein zweites Konto an: Die App fragt einmal nach dem Passwort und verbindet Google mit diesem Konto (oder legt auf ausdrücklichen Wunsch ein eigenes an). |
| `GOOGLE_CLIENT_IDS` | Weitere OAuth-Client-IDs aus der Google Cloud Console (iOS, Android für einen eigenen Build), kommagetrennt. |
| `ALLOW_DEV_LOGIN` | `1` erlaubt eine Test-Anmeldung nur mit Name/E-Mail – **nur zum Ausprobieren, nie auf einem öffentlichen Server**. Anfragen über einen Tunnel oder Proxy (Header wie `CF-Connecting-IP` oder `X-Forwarded-For`) lehnt der Server dafür ab, im Betrieb (`NODE_ENV=production`) wirkt die Variable gar nicht. |

Die App holt die Client-ID für Websites vom Server (`/api/auth/config`); nur wenn der Server keine nennt, nimmt sie
`EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (z. B. in `app/.env`).

- **Apple** funktioniert auf dem iPhone auch in Expo Go. Für die eigene App braucht es die Funktion „Sign in with Apple“
  im Apple-Developer-Konto (in `app.json` schon aktiviert).
- **Google** geht im Browser („Google Identity Services“, der Knopf von Google): über https (z. B. die Web-Version auf
  GitHub Pages) oder auf dem Laptop selbst unter `http://localhost:8081`. Die Client-ID dafür legst du einmal kostenlos
  in der Google Cloud Console an – Schritt für Schritt in [`docs/GOOGLE-ANMELDUNG.md`](docs/GOOGLE-ANMELDUNG.md); das
  Serverfenster zeigt unter „Google-Anmeldung“, ob sie wirkt. Das Skript von Google lädt die App erst, wenn
  jemand auf „Mit Google anmelden“ tippt; danach zeigt sie den Knopf von Google. Über `http://192.168.…` (z. B. vom
  Handy im WLAN) lässt Google es nicht zu, dort steht ein Hinweis. **In Expo Go geht die Google-Anmeldung nicht**
  (Expo: „Expo Go cannot be used for local development and testing of OAuth“); die App sagt dort, warum, und bietet E-Mail
  und Passwort an. Im Browser lässt sich Google danach mit demselben Konto verknüpfen. Eine Anmeldung in der eigenen App
  bräuchte eine native Bibliothek und damit einen eigenen Build (unter „Ideen und Erkenntnisse“ im Backlog).
- Zum Ausprobieren: `ALLOW_DEV_LOGIN=1 ADMIN_EMAILS=du@example.com npm start` und in der App unter 👤 → „Anmelden
  oder registrieren“ die Test-Anmeldung mit dieser E-Mail nutzen – du bist dann Admin.

Konten, Sitzungen, Codes zum Zurücksetzen, die Sicherung der Ernährungshistorie und die Admin-Änderungen an
Katalogrezepten liegen in der Datenbank (nächster Abschnitt).

## Kontaktformular

Unter 👤 Profil → ✉️ Kontakt (und unter „Impressum & Datenschutz“) schreibt man dem Betreiber: Thema (Frage,
Rückmeldung, Fehler, Datenschutz, Sonstiges), Nachricht (10–5000 Zeichen), freiwillig Name und E-Mail-Adresse für die
Antwort (angemeldet mit der Adresse des Kontos vorausgefüllt). Die App prüft die Eingaben wie der Server.

- **Mit Server** (`/api/health` meldet `contact: true`) geht die Nachricht an `POST /api/contact`. Mit Mail-Dienst
  (`SMTP_*`) und `CONTACT_EMAIL` in `server/.env` leitet der Server sie per E-Mail weiter – „Antworten“ im Mailprogramm
  geht an die Adresse der Absender:in (Reply-To), im Betreff steht nichts aus der Eingabe – und löscht sie danach.
  Sonst, oder wenn die Mail scheitert, liegt sie im Admin-Bereich unter „Nachrichten“ (`GET /api/admin/contact`) mit
  „✉️ Antworten“ und „✓ Erledigt“ (löscht sie). Die Startmeldung des Servers sagt, welcher Weg gilt.
- **Grenzen:** 5 Nachrichten je Adresse und Stunde, 100 am Tag insgesamt (`429 contact_rate_limited`), höchstens 1000
  auf dem Server (`503 contact_full`), nach 180 Tagen gelöscht. Ohne Konto speichert der Server dazu weder Geräte-ID
  noch IP-Adresse; mit Konto gehört die Nachricht dem Konto („Meine Daten exportieren“ enthält sie, „Konto löschen“
  löscht sie mit). Ins Protokoll kommt bei einer gescheiterten Mail nur der Fehlercode.
- **Ohne Server**, bei einem älteren Server oder wenn das Senden scheitert, öffnet „✉️ Mit der E-Mail-App senden“ eine
  fertige E-Mail (Betreff, Text, Name) an die Adresse aus dem Impressum.
- **Impressum:** Mit `zweiterKontakt: "Kontaktformular"` in `app/src/legal/angaben.ts` (so eingestellt seit
  18.12.2026) steht dort statt der Telefonnummer „Kontaktformular: in FoodTracker unter ✉️ Kontakt“ (Link). Das
  Formular braucht einen Server: Ohne Server-Adresse fehlt dann der zweite Kontaktweg – die App zeigt „Entwurf“,
  `npm run web:pages` bricht ab und nennt `FOODTRACKER_API_URL`. Die Web-Version auf GitHub Pages braucht deshalb die
  feste Server-Adresse (`FOODTRACKER_API_URL`, Weg b aus `docs/SERVER-HOSTING.md`).

## Datenbank

Alles, was der Server speichert, liegt in einer Datenbank (`src/storage/`): Konten und Sitzungen, die Sicherung der
Ernährungshistorie, geteilte Rezepte mit Favoriten, Fotos mit Sternen, Sterne für Rezepte, „Problem melden“ und die
Admin-Änderungen an Katalogrezepten, mit Konto auch Einstellungen, Plan mit Häkchen, Vorrat, eigene Rezepte,
Favoriten, Rezepttexte, eigene Fotos der Galerie und Haushalte mit Mitgliedern und Einladungen – nur die Fotos selbst
nicht (siehe „Fotos“).

- **Ohne Einstellung** eine Datei auf dem eigenen Rechner: `server/data/foodtracker.db` (SQLite, in Node.js ab 22.13
  eingebaut – nichts zu installieren, keine nativen Pakete; anderer Ort mit `DATABASE_FILE`). Übersteht auch ein hart
  geschlossenes Server-Fenster. Sichern: Server beenden, Datei kopieren.
- **Mit `DATABASE_URL`** Postgres, z. B. kostenlos bei [Neon](https://neon.tech) oder Supabase – nötig auf kostenlosen
  Cloud-Diensten, wo Dateien beim Neustart verloren gehen. Die Verbindungsadresse enthält das Passwort der Datenbank:
  nur in `server/.env` bzw. beim Hoster eintragen. Ohne `sslmode=…` in der Adresse ist die Verbindung verschlüsselt
  (außer zu `localhost`).
- **Migrationen:** Beim Start legt der Server fehlende Tabellen an (`src/storage/migrations.ts`, gemerkt in
  `schema_migrations`). Hat eine neuere Fassung die Datenbank schon umgebaut, startet eine ältere nicht, statt Daten zu
  verderben. Dasselbe SQL läuft auf SQLite und Postgres.
- **Abgleich mit der App:** Was App und Server abgleichen, steht in einer gemeinsamen Tabelle `sync_records` – pro Besitzer
  (`user:<Konto-ID>` bzw. `device:<Geräte-ID>`), Art und Eintrags-ID mit Revision, Zeitpunkt der letzten Änderung und
  Inhalt als JSON oder einer Löschmarke. Die Revision zählt pro Besitzer und Art hoch (`sync_revisions`); die App fragt
  nur nach dem, was nach ihrer letzten Revision kam. Gleichzeitige Abgleiche desselben Besitzers laufen nacheinander
  (bei Postgres sperrt die Zeile in `sync_revisions`). Arten:
  - `diary` – das Tagebuch (`POST /api/diary/sync`, pro Konto, ohne Konto pro Gerät).
  - `settings`, `plan` und `pantry` – nur mit Konto (`POST /api/sync`, `src/sync/userData.ts`, in der App
    `lib/dataSync.ts`): ein Eintrag `settings` mit Profil, Fragebogen, Darstellung und den Läden samt Namen, Reihenfolge und Wahl (erst nach dem Fragebogen, damit die
    Voreinstellungen eines neuen Geräts nie die des Kontos ersetzen); `plan` mit dem Monatsplan und seinen
    KI-Rezepten (ohne Fotos vom Gerät), dazu je Häkchen ein kleiner Eintrag mit dem Startdatum des Plans in der ID
    (`e:<Start>:<Tag>:<Mahlzeit>` gegessen, `c:…:<Woche>:<Zutat>` abgehakt, `b:…` in den Vorrat gebucht) – so geht kein
    Häkchen verloren, wenn zwei Geräte abhaken; Häkchen eines abgelösten Plans löscht der Server; `pantry` je
    Vorratsposten (`<Zutat>@<Einkaufstag>`) mit der Menge. Je Eintrag gewinnt die neuere Fassung, bei gleichem Zeitpunkt
    die des Servers; was ein Gerät schon vor dem Abgleich hatte, trägt den Zeitpunkt 0 – beim ersten Abgleich gelten
    Plan und Einstellungen des ersten Geräts, Vorratsposten von beiden kommen zusammen. Die App gleicht beim Start, nach
    der Anmeldung, kurz nach jeder Änderung, beim Öffnen des Profils und beim Zurückkehren in die App ab. Der Server
    prüft IDs, Größe (Plan bis 1 MB) und Pflichtfelder, nicht den ganzen Inhalt; höchstens 5000 Einträge pro Art.
  - `recipes`, `favorites` und `texts` – ebenfalls nur mit Konto, über dieselbe Anfrage: je eigenem bzw. importiertem
    Rezept ein Eintrag mit dem Rezept und, falls geteilt, der Community-ID (bis 100 KB ohne Foto, höchstens 3000); je
    Favorit ein Eintrag (bei Community-Rezepten mit der gespeicherten Kopie, ohne Fotos vom Gerät); je Rezept und
    Sprache ein Text (`t:<Sprache>:<Rezept>` von der KI übersetzt, `o:<Sprache>:<Rezept>` verbessert). **Fotos eigener
    Rezepte** schickt die App einmal als data-URI (bis rund 1,5 MB); der Server legt sie beim Speichern in den
    Bildspeicher und speichert den Pfad – die gespeicherte Fassung steht in der Antwort. Die App behält ihr Foto (offline
    sichtbar) und merkt sich daneben den Pfad (`server` am Foto), den sie künftig statt des Fotos schickt; andere Geräte
    zeigen das Foto über den Pfad vom Server. Jeder Eintrag hat seine eigene Datei: Ein Pfad, der nicht zu diesem
    Eintrag gehört (Kopie eines geteilten Rezepts, Kopie eines eigenen), bekommt eine Kopie – so bleibt das Foto, auch
    wenn das Original verschwindet. Fotos im Netz (`https://…`, Katalog) bleiben verlinkt; was der Server nicht lesen
    kann (z. B. GIF, eine Datei auf dem Gerät), fällt auf dem Server weg und bleibt auf dem Gerät. Ein ersetztes Foto,
    ein gelöschtes Rezept und „Konto löschen“ löschen die Dateien. Große Fotos verteilt die App auf mehrere Anfragen
    (bis rund 4 MB je Art und Anfrage).
  - `photos` – eigene Fotos aus der Galerie eines Rezepts, ebenfalls nur mit Konto: je Foto (ID aus der App) ein Eintrag
    `{ recipeId, createdAt, public, remoteId?, uri? }`, höchstens 2000. **Private** („Nur ich“) wie Fotos eigener
    Rezepte: einmal als data-URI, danach als Pfad, eigene Datei je Eintrag, auf dem aufnehmenden Gerät offline sichtbar.
    **Öffentliche** liegen schon in der Galerie (`recipe_photos`): Die App schickt nur die ID dort (`remoteId`), der
    Server trägt den Pfad der Galerie ein (wenn es das Foto dort zum selben Rezept gibt), legt keine eigene Datei an und
    löscht die der Galerie nie – die verschwindet mit dem Foto in der Galerie. So zeigen auch die anderen Geräte des
    Kontos das Foto (im Rezept und als Rezeptbild) und können es löschen; „Öffentlich machen“ geht nur auf dem Gerät,
    auf dem das Foto liegt.
  - `history` – der Verlauf vergangener Plan-Tage („🕘 Verlauf“ im Plan, `app/src/lib/planHistory.ts`), ebenfalls nur
    mit Konto: je Tag ein Eintrag mit dem Datum als ID (`2026-12-08`) und `{ meals }` – je Mahlzeit Rezept (ID und
    Name), Portionen, kcal pro Portion und ob gegessen; höchstens 40.000 Tage (rund 109 Jahre). Über den Abgleich
    verschwindet nichts daraus: Die App schickt keine Löschmarken und übernimmt keine. Kommt eine neuere Fassung eines
    Tages, behält die App die Mahlzeiten, die nur sie an dem Tag kennt, und schickt den Tag zusammen wieder hoch. Ersetzt
    ein Abgleich den Plan, kommen dessen vergangene Tage in den Verlauf und gehen ebenfalls ins Konto. Nur „Konto
    löschen“ löscht den Verlauf auf dem Server; „Meine Daten exportieren“ enthält ihn (`planHistory`, nach Datum).
  - `extras` – die Zeilen „Zusätzlich“ der Einkaufsliste (Fehlendes aus „Was kann ich kochen?“,
    `app/src/lib/shoppingExtras.ts`), ebenfalls nur mit Konto: je Zutat ein Eintrag mit der ID der Zutat (`spinat`) und
    `{ needs, checked, addedAt }` – je Rezept die fehlende Menge (bis 200 Rezepte), ob abgehakt und wann die Zeile
    dazukam; höchstens 2000 Einträge (je Zutat einer, auch als Löschmarke). In den Vorrat gebucht bzw. mit „✕“ entfernt,
    wird die Zeile eine Löschmarke – so bucht ein anderes Gerät sie nicht noch einmal; die gebuchte Menge kommt über
    `pantry`. Je Zeile gewinnt die neuere Fassung (`readShoppingExtra` prüft sie wie der Server). „Meine Daten
    exportieren“ enthält sie (`shoppingExtras`, in der Reihenfolge, in der sie dazukamen); ältere Server lassen die Art
    warten (siehe „Neuere App, älterer Server“).
- **Fotos** (Galerie der Rezepte, Foto eines geteilten bzw. eigenen Rezepts) speichert der Server als Bilddateien in
  `server/data/photos/` (anderer Ort mit `PHOTOS_DIR`), in der Datenbank steht nur ihr Schlüssel. Die App bekommt
  einen Pfad (`/api/images/<Schlüssel>`) statt der früheren data-URI und setzt erst beim Anzeigen die Adresse des
  Servers davor (`app/src/lib/serverImages.ts`) – so passt er auch nach einem Umzug des Servers. `GET
  /api/images/<Schlüssel>` liefert das Bild mit langem Zwischenspeicher (ein Schlüssel zeigt immer dasselbe Bild), nur
  im Browser bzw. in der App, nicht unterwegs (`Cache-Control: private`). Der Schlüssel ist eine zufällige UUID; Pfade
  zu Fotos eigener Rezepte bekommt nur das Konto selbst.
  Angenommen werden nur JPEG, PNG und WebP – erkannt an den ersten Bytes, nicht an der Angabe des Absenders (sonst `400
  invalid_image`). Löschen eines Fotos, eines geteilten Rezepts oder des Kontos löscht auch die Bilddateien; „Meine
  Daten exportieren“ enthält die eigenen Fotos wieder als data-URI. Sichern: den Ordner zusammen mit der Datenbank
  kopieren. Auf Cloud-Diensten, die Dateien beim Neustart verlieren, liegen sie in einem Objektspeicher (`S3_*`, siehe
  „Fotos im Objektspeicher“).
- **Umzug:** Liegt noch die Konten-Datei älterer Fassungen (`data/users.json`) da, übernimmt der Server sie beim Start
  einmal – mit denselben Konto-IDs (daran hängen Tagebuch-Sicherung und Fotos) und den noch gültigen Anmeldungen – und
  löscht sie danach. Ebenso die Sicherung der Ernährungshistorie aus `data/diary/` (eine Datei pro Konto bzw. Gerät,
  anderer Ort mit `DIARY_DIR`): mit denselben Revisionen, damit Geräte, die schon abgeglichen haben, nichts verpassen;
  unlesbare Dateien bleiben liegen, die Startmeldung nennt sie. Genauso `data/community.json` (geteilte Rezepte mit
  Favoriten), `data/feedback.json` (Fotos mit Sternen, Sterne für Rezepte, Meldungen) und `data/recipe-overrides.json`
  (Admin-Änderungen): mit denselben IDs, die Fotos daraus als Dateien in den Bildspeicher; was die Datenbank schon
  hat, bleibt; eine unlesbare Datei bleibt liegen (anderer Ort mit `COMMUNITY_FILE`, `FEEDBACK_FILE`,
  `OVERRIDES_FILE`).
- **Kennung der Datenbank:** Beim ersten Abgleich legt der Server in `storage_meta` eine zufällige Kennung an
  (`database_id`, `src/storage/identity.ts`) und nennt sie in jeder Antwort von `/api/diary/sync` und `/api/sync`. Die
  App merkt sie sich mit ihren Abgleich-Marken und schickt sie mit. Passt sie nicht – der Server ist auf eine neue,
  leere Datenbank umgezogen (z. B. vom Laptop zu Render mit Neon) oder die App hat eine andere Adresse –, übernimmt der
  Server nichts und antwortet mit `reset`; die App gleicht dann von vorn ab: alles hoch (eigene Fotos als Bild, nicht
  als Pfad), alles zurück. Ohne Kennung schickten Geräte, die schon abgeglichen hatten, nur noch ihre neuen Änderungen,
  und die neue Datenbank hätte nur einen Teil der Daten. Eine kopierte Datenbank behält die Kennung (die Revisionen
  stimmen dann auch). Wer eine **ältere Sicherung** einspielt, löscht die Kennung, damit alle Geräte einmal von vorn
  abgleichen: bei Postgres `DELETE FROM storage_meta WHERE key = 'database_id';`, bei der SQLite-Datei dasselbe mit
  einem SQLite-Werkzeug (der Server legt beim nächsten Abgleich eine neue an).
- **Speicherfristen** (`src/storage/retention.ts`, Datenschutzerklärung B4 und B5): Die Sicherung des Tagebuchs eines
  Geräts ohne Konto löscht der Server samt Löschmarken und Revision, wenn 12 Monate keine Anfrage dieses Geräts kam.
  Dafür merkt er sich je Gerät mit Sicherung bzw. Einwilligung den Tag der letzten Anfrage (Tabelle `device_activity`,
  Migration 7; je Gerät höchstens ein Schreiben am Tag, für andere Geräte nichts). Meldungen („Problem melden“) löscht er beim
  Erledigen, spätestens nach 12 Monaten. Beides beim Start und einmal am Tag; die Startmeldung nennt, was gelöscht
  wurde. `DELETE /api/diary/device` löscht die Sicherung unter der Geräte-Kennung sofort (nie die eines Kontos). Gleicht
  ein Gerät danach mit einer Revision ab, die der Server nicht mehr hat, antwortet er mit `reset`, und die App lädt
  alles wieder hoch. Die App nutzt das nur noch bei älteren Servern ohne Einwilligungen; sonst löscht „Sicherung
  ausschalten“ über den Widerruf (unten).
- **Einwilligungen nachweisen** (`src/consent/store.ts`, Tabelle `consent_events`, Migration 8; Art. 7 Abs. 1 DSGVO):
  Je Konto, ohne Konto je Gerät, und je Art – `diary` (Sicherung des Tagebuchs, Datenschutzerklärung B5), `sync`
  (Abgleich mit dem Konto, B6, nur mit Konto), `ai` (KI-Funktionen, B3) – speichert der Server jedes Zustimmen und jeden
  Widerruf mit der Fassung des Texts und dem Zeitpunkt, ohne Inhalte und ohne IP-Adresse; es gilt das neueste Ereignis
  je Art, höchstens 50 bleiben je Art. Schnittstelle: `GET /api/consents`, `PUT /api/consents/:kind` mit
  `{ "version": 1 }` (dieselbe oder eine ältere Fassung noch einmal ändert nichts), `DELETE /api/consents/:kind`. Ein
  Widerruf löscht gleich, was darauf beruht: beim Tagebuch die Sicherung (`DELETE /api/diary/device` zählt jetzt auch
  als Widerruf), beim Abgleich alles Abgeglichene samt Fotos – Tagebuch und Konto bleiben, auf den Geräten alles. Beim
  Anmelden kommen die Einwilligungen des Geräts ins Konto (je Art gilt danach das neueste Ereignis aus beiden); mit dem
  Konto werden sie gelöscht, die eines Geräts wie dessen Sicherung nach 12 Monaten ohne Anfrage. „Meine Daten
  exportieren“ enthält sie, `/api/health` nennt die Arten unter `consents`. Seit V0.2 Teil 2a fragt die App vor der
  Sicherung des Tagebuchs (`app/src/lib/diaryBackup.ts`, `app/src/components/DiaryConsent.tsx`): „Ja, sichern“ →
  `PUT /api/consents/diary`, erst dann beginnt der Abgleich; „Sicherung ausschalten“ → `DELETE /api/consents/diary`
  (erst aus, dann auf einen laufenden Abgleich warten, dann widerrufen); mit Konto gilt die Einwilligung des Kontos
  (`GET /api/consents` nach der Anmeldung und beim Öffnen des Profils). Die Antwort gilt je Konto bzw. Geräte-Kennung
  des Servers. Ein älterer Server ohne `/api/consents` (404): Einwilligung nur auf dem Gerät. Seit V0.2 Teil 2b nimmt
  `POST /api/diary/sync` das Tagebuch nur mit geltender Einwilligung an (`whileConsented`), sonst `403
  consent_required` mit `kind` und dem letzten Ereignis; fällt ein Widerruf mitten in einen Abgleich, löscht der Server,
  was der Abgleich danach noch schrieb. Die App fragt darauf neu (keine Einwilligung, z. B. leere Datenbank) bzw. bleibt
  nach einem Widerruf aus. Beim Anmelden kommt die Sicherung des Geräts nur ins Konto, wenn dort danach eine
  Einwilligung gilt (`merged`), sonst löscht der Server sie. Seit V0.2 Teil 3b fragt die App auch vor dem Abgleich mit
  dem Konto (`app/src/lib/syncConsent.ts`, `app/src/components/SyncConsent.tsx`; gemeinsame Teile in
  `app/src/lib/consent.ts`): Nach der Anmeldung steht die Frage auf „Heute“, im Plan (neues Gerät) und oben im Profil –
  erst, wenn die App die Einwilligung des Kontos kennt (`GET /api/consents` beim Start, nach der Anmeldung, beim Öffnen
  des Profils und beim Zurückkehren in die App). „Ja, abgleichen“ → `PUT /api/consents/sync`, erst dann `POST
  /api/sync`; „Nein“ bzw. „Abgleich ausschalten“ → `DELETE /api/consents/sync` (erst aus, dann auf einen laufenden
  Abgleich warten, dann widerrufen; der Server löscht alles Abgeglichene, die App vergisst ihre Marken und gleicht nach
  dem nächsten Ja von vorn ab). Wer vor Teil 3b ohne Frage abglich, wird gefragt; bis zur Antwort gleicht die App nichts
  mehr ab. Seit V0.2 Teil 3c nimmt der Server auch `POST /api/sync` nur mit geltender Einwilligung des Kontos an
  (`whileConsented`, Rückgängig mit `removeSyncedData`), sonst `403 consent_required` mit `kind: "sync"` und dem letzten
  Ereignis. Nach einem Widerruf auf einem anderen Gerät schaltet die App den Abgleich darauf auch hier aus und vergisst
  ihre Marken; kennt der Server keine Einwilligung (etwa weil ein älterer Server das Ja nicht speichern konnte), fragt
  sie neu. Scheitert ein Abgleich, nachdem währenddessen widerrufen wurde (z. B. ist das Konto bei einer späteren Art
  voll), löscht der Server auch, was er davor schon geschrieben hatte. Die Einwilligung in die KI-Funktionen liegt bis
  V0.2 Teil 4 nur auf dem Gerät.
- **Neuere App, älterer Server:** Bringt eine App eine Art mit, die der Server noch nicht kennt (z. B. `photos` an ein
  noch offenes älteres Server-Fenster oder einen Server im Internet, der noch nicht neu gebaut ist), übergeht er sie und
  antwortet nur zu den übrigen; Server bis 03.12.2026 lehnten so eine Anfrage ganz ab (400 mit `unrecognized_keys`) –
  dann schickt die App dieselben Einträge ohne diese Arten noch einmal. Die übrigen Arten gleichen sich ab, Änderungen
  der unbekannten warten auf dem Gerät. Die App merkt sich die unbekannten Arten für die Sitzung (sonst finge der
  Abgleich sofort wieder an), zeigt im Profil, was auf dem Gerät bleibt, und fragt beim nächsten Start, beim Öffnen des
  Profils und beim Zurückkehren in die App wieder – nach einem Update des Servers geht es so von selbst weiter.
- **Haushalte (Backlog V5.8 Teil 1 und 2, bisher nur im Server):** `src/household/store.ts`, Tabellen `households`,
  `household_members` und `household_invites` (Migration 11). Ein Konto ist höchstens in einem Haushalt, als Verwaltung
  (`owner`) oder Mitglied (`member`). Alle Mitglieder sehen Anzeigename, Rolle und seit wann die anderen dabei sind (keine
  E-Mail-Adressen) und können gehen; nur die Verwaltung lädt ein, zieht Einladungen zurück, entfernt Mitglieder und
  übergibt die Verwaltung. Einladungscodes haben 10 Zeichen ohne I, O, 0 und 1 (gezeigt als `ABCDE-FGHJK`), der Server
  speichert nur die SHA-256-Prüfsumme; 7 Tage gültig, einmal verwendbar, höchstens 5 offen und höchstens 10 Mitglieder
  je Haushalt. Scheitert das Beitreten (schon in einem Haushalt, Haushalt voll), gilt der Code weiter; Entfernen zieht
  alle offenen Codes zurück, damit niemand mit einem bekannten Code gleich wieder hereinkommt. Geht die Verwaltung,
  übernimmt das Mitglied, das am längsten dabei ist; geht das letzte, ist der Haushalt weg. Schnittstelle (nur mit Konto):
  `GET /api/household` (`{ household: null }` ohne Haushalt; `invites` nur für die Verwaltung, nie mit Code), `POST
  /api/household` (anlegen), `POST /api/household/invites` (den Code gibt es nur in dieser Antwort), `DELETE
  /api/household/invites/:id`, `POST /api/household/join` mit `{ code, mode }` (`mode`: eigene Planungsdaten mitnehmen
  `bring` oder ersetzen `replace`, siehe unten), `DELETE /api/household/members/:id` (entfernen), `PATCH
  /api/household/members/:id` mit `{ "role": "owner" }` (Verwaltung übergeben) und `POST /api/household/leave`.
  Fehler als `household_<code>` (z. B. `household_invalid_code`, `household_full`, `household_forbidden`). Anlegen und
  Beitreten nur mit Einwilligung in den Abgleich (`whileConsented`, sonst `403 consent_required` wie bei `/api/sync`); ein
  Widerruf, auch mitten im Beitreten, und „Konto löschen“ nehmen das Konto aus dem Haushalt. Falsche Codes zählen je
  Konto wie falsche Passwörter (10 in 15 Minuten), dazu die Versuche je Adresse. Der Datenexport nennt die eigene
  Mitgliedschaft (ohne die anderen Konten), `/api/health` die Grenzen (`household`). In der App: Karte „🏠 Haushalt“
  im Profil seit Teil 3 (`app/src/components/HouseholdCard.tsx`, Logik in `app/src/lib/household.ts`), seit Teil 3b der
  Link zum Beitreten (`/household?code=…`, `app/src/app/household.tsx`) und Abschnitt B8 der Datenschutzerklärung; seit
  Teil 4a gleicht die App Plan, Vorrat und „Zusätzlich“ über den Haushalt ab (nächster Punkt).
- **Was ein Haushalt teilt (V5.8 Teil 2):** Für Mitglieder liegen beim Abgleich (`POST /api/sync`) `plan` (mit den
  Häkchen der Einkaufsliste), `pantry` und `extras` beim Haushalt (Besitzer `household:<ID>` in `sync_records`,
  `SHARED_KINDS` in `src/sync/userData.ts`), alle übrigen Arten beim Konto – auch der Verlauf vergangener Plan-Tage. Den
  Haushalt liest der Server bei jeder Anfrage aus der Mitgliedschaft (`HouseholdStore.idOf`), nie aus der Anfrage: Gehen
  und Entfernen wirken ab der nächsten Anfrage. Die Antwort nennt bei Mitgliedern die Arten des Haushalts in `owners`
  (`{ "pantry": "household:…" }`); die App schickt je Art `owner` mit, den Besitzer ihrer Revision. Weicht er ab (eine
  Revision ohne `owner` gehört zum Konto), übernimmt der Server nichts davon und schickt den Stand des jetzigen
  Besitzers von vorn. Ohne `households: true` in der Anfrage (Apps vor V5.8 Teil 4) gleicht er bei Mitgliedern diese
  drei Arten nicht ab – sie fehlen in der Antwort und warten auf dem Gerät. Veraltete Revisionen (`reset`) prüft er je
  Besitzer. Die App (`app/src/lib/dataSync.ts`, seit Teil 4a) schickt `households: true` und je Art den Besitzer aus
  ihrer Marke (`holder`, wenn nicht das Konto; von vorn ohne). Nennt die Antwort einen anderen, ersetzt sie bei Plan,
  Vorrat und „Zusätzlich“ ihren Stand samt offener Änderungen durch den, den der Server von vorn schickt; die vergangenen
  Tage eines ersetzten Plans bleiben im Verlauf. Eine andere Art zieht nie um – nennt der Server dafür doch einen anderen
  Besitzer, gleicht die App sie von vorn ab, ohne etwas zu verlieren. Seit Teil 4b nennt `plan` in `recipes` auch die
  eigenen und importierten Rezepte, die der Plan nutzt (ohne Foto, `MAX_PLAN_RECIPES` = 300); der Server prüft davon wie
  bisher nur die IDs. Vor dem Anlegen, Beitreten und Gehen gleicht die
  Karte „🏠 Haushalt“ einmal ab (`syncNow` im Store; ohne Verbindung, Einwilligung oder Sitzung unterbleibt die Aktion,
  lehnt der Server den Abgleich selbst ab, geht sie trotzdem), danach holt sie den neuen Stand (`refreshSync`). Was mit den Daten geschieht, steht in `src/sync/household.ts` und läuft in der Transaktion des Haushalts:
  Anlegen bringt Plan, Vorrat und „Zusätzlich“ des Kontos in den Haushalt; Beitreten mit `bring` führt zusammen (der
  neuere Plan gilt samt Häkchen, die des abgelösten bekommen Löschmarken; derselbe Vorratsposten – Zutat und Tag – zählt
  zusammen; dieselbe Zeile „Zusätzlich“ bekommt je Rezept die größere Menge und ist nur abgehakt, wenn beide es waren;
  Löschmarken des Kontos bleiben zurück; genau derselbe Eintrag zählt nur einmal; was auf einen Eintrag des Haushalts
  trifft, bekommt den Zeitpunkt des Beitretens), mit `replace` bleibt der Haushalt, wie er ist. Beim Konto bleibt davon
  nichts liegen (gelöscht mit Revisionsgrenze, ältere Stände der Geräte gleichen von vorn ab). Gehen und Entfernen geben
  dem Konto eine Kopie des Stands ohne Löschmarken (`copyRecords`, ebenfalls mit Grenze); Widerruf der Einwilligung und
  „Konto löschen“ nicht – sie nehmen das Konto zuerst aus dem Haushalt und löschen danach seine Daten. Das letzte
  Mitglied löscht die Daten des Haushalts. Die Grenzen je Art gelten je Haushalt; passt beim Mitnehmen nicht alles
  hinein, scheitert das Beitreten mit `413 sync_full`. Der Datenexport eines Mitglieds nennt unter `household.shared`
  den gemeinsamen Plan, Vorrat und „Zusätzlich“.
- **Grenze:** Eine SQLite-Datei gehört genau einem laufenden Server.

## Instagram, TikTok und YouTube

Die Plattformen erlauben kein offizielles Herunterladen von Videos. Der Server liest deshalb nur, was ohne Anmeldung
öffentlich ist (`server/src/social/fetchPost.ts`) – keine Anmeldung bei Instagram oder TikTok, keine Umgehung von
Sperren, kein Herunterladen der Videos (Werkzeuge wie yt-dlp verstoßen gegen die Nutzungsbedingungen):

- **TikTok:** die öffentliche oEmbed-Schnittstelle (Caption, Autor:in, Vorschaubild, ohne Schlüssel); reicht die Caption
  nicht, die Vorschau-Angaben der Seite (Open Graph).
- **Instagram:** oEmbed mit Meta-App-Token (`META_OEMBED_TOKEN`), sonst Open Graph der Seite. Ohne Anmeldung gibt
  Instagram meist nur die Anmeldeseite heraus – die erkennt der Server (Weiterleitung zur Anmeldung, `og:url` eines
  anderen Beitrags) und nimmt dann nichts. Dann die Caption ins Feld „Beschreibung“ kopieren.
- **YouTube** (Videos und Shorts, auch `youtu.be`): Titel, Kanal und Vorschaubild über oEmbed (ohne Schlüssel); die
  ganze Beschreibung mit `YOUTUBE_API_KEY` über die offizielle YouTube Data API (`videos.list`, 1 von 10.000 Einheiten
  am Tag, kostenlos; siehe `docs/SERVER-HOSTING.md`), sonst aus der öffentlichen Seite des Videos (`videoDetails` in
  `ytInitialPlayerResponse`, nur für genau dieses Video). Seit Ende 2025 schickt YouTube Servern teils nur ein Gerüst
  der Seite, in der EU oft erst eine Cookie-Abfrage – dann gibt es ohne Schlüssel keine Beschreibung. Der Link im Rezept
  ist immer `https://www.youtube.com/watch?v=…` bzw. `…/shorts/…`.
- **Zu wenig für ein Rezept:** Hat der Beitrag keine lesbare Beschreibung (gar keine oder nur Hashtags, Erwähnungen und
  Links) und schickt die App weder eigenen Text noch Einzelbilder, fragt der Server die KI gar nicht erst, sondern
  antwortet mit `422 social_caption_missing` samt Plattform und Titel; die App nennt den gefundenen Titel und bittet
  um die Caption oder das Video. Gibt es den Beitrag gar nicht: `social_fetch_failed`.
  Findet die KI in der Beschreibung kein Rezept (sie soll keins aus einem Titel erfinden) und ging nur der Link mit,
  fragt die App, ob es nur im Video steht.
- **Gespeichertes Video bei älteren Servern:** Meldet der Server keinen Video-Import, schneidet die App 6 Einzelbilder
  aus dem Video (auf dem Handy mit `expo-video-thumbnails`, im Browser über `<video>` und `<canvas>`, höchstens
  1280 Pixel), die KI liest daraus Texteinblendungen und Zutaten – ohne Ton. Ebenso bei Videos, die größer bzw. länger
  sind, als der Server annimmt (mit Hinweis).
- **Video hochladen (App, seit 04.12.2026, 3 Uhr):** Meldet der Server `import.video`, lädt die App das gewählte Video
  selbst hoch (`app/src/lib/videoJob.ts`, `videoUpload.ts`): Auftrag anlegen (mit Größe und Dauer aus der Auswahl), dann
  das Video per `PUT` – auf iPhone und Android mit dem Upload von `expo-file-system` (`File.createUploadTask`, in Expo Go
  enthalten, mit Fortschritt; im Vordergrund, weil meist im WLAN an den Laptop), im Browser mit `XMLHttpRequest`
  (`upload.onprogress`) – und danach alle 2 Sekunden der Stand. Die App zeigt den Schritt (hochladen mit Prozent,
  Warteschlange, Standbilder, Ton, Spracherkennung, Rezept) mit Balken und „Abbrechen“; Abbrechen, Verlassen des
  Bildschirms und Fehler beim Hochladen löschen den Auftrag auf dem Server (sonst belegte er einen der zwei Plätze),
  kurze WLAN-Aussetzer beim Nachfragen übersteht sie. `404` heißt: Der Server kennt den Auftrag nicht mehr (neu
  gestartet) – bitte noch einmal. Am Ende sagt sie, ob der Ton dabei war (`transcript`). Vorher fragt sie einmal neu um
  Einwilligung (**Fassung 3**: Ton und Standbilder, Spracherkennung, Löschen gleich nach der Auswertung).
- **Video hochladen (Server, seit 04.12.2026, 1 Uhr):** Der Server wertet ein hochgeladenes Video selbst aus
  (`server/src/video/`), als Hintergrundauftrag, weil das Minuten dauern kann: `POST /api/recipes/import/video`
  (Sprache, optional Beschreibung, Link, Größe und Dauer) legt einen Auftrag an, `PUT /api/recipes/import/video/<id>`
  nimmt das Video als rohen Inhalt (`video/*`) und schreibt es Stück für Stück in eine Datei (nie ganz in den
  Arbeitsspeicher; höchstens `VIDEO_MAX_MB`, Standard 90 MB – Cloudflare lässt 100 MB je Anfrage durch), `GET …/<id>`
  meldet Schritt und Fortschritt und am Ende das Rezept, `DELETE …/<id>` bricht ab – auch eine laufende Spracherkennung
  und die Anfrage an die KI: Der Server trennt die Verbindung zu Whisper, Claude bzw. Ollama, statt das Ergebnis nur zu
  verwerfen (seit 19.12.2026). Ausgewertet wird nacheinander:
  Dauer prüfen (höchstens `VIDEO_MAX_MINUTES`, Standard 10), 6 bis 10 Standbilder mit ffmpeg (höchstens 1280 Pixel,
  Hochkant bleibt hochkant), den Ton als WAV (16 kHz mono) an die Spracherkennung (`WHISPER_URL`, nächster Absatz), dann
  Standbilder, Gesprochenes, Beschreibung und – mit Link – die öffentlichen Angaben zum Beitrag an die KI, mit demselben
  Schema wie beim Link. Video, Ton und Standbilder löscht der Server gleich danach, Ergebnisse vergisst er nach
  30 Minuten, nicht hochgeladene Aufträge nach 15; je Gerät bzw. Konto zwei offene Aufträge, insgesamt fünf; ein
  Auftrag zählt wie eine KI-Anfrage zum Rate-Limit. Angenommen werden nur MP4/MOV/3GP und WebM/Matroska, erkannt an den
  ersten Bytes; ffmpeg bekommt das Format fest vorgegeben, nur lokale Dateien und keine riesigen Bilder – sonst könnte
  eine als Video getarnte Playlist ffmpeg Dateien des Servers lesen lassen. Weil Ton und Standbilder an Spracherkennung
  und KI gehen, verlangt der Server dafür die Einwilligung in **Fassung 3** (`X-AI-Consent: 3`); die übrigen
  KI-Funktionen nehmen weiter Fassung 2 an – die App fragt seit 04.12.2026 Fassung 3 ab, ältere Apps funktionieren dort
  weiter. `GET /api/health` nennt den Video-Import unter `import.video` (`maxBytes`, `maxSeconds`, `transcription`) –
  nur dann lädt die App das Video hoch, älteren Servern schickt sie weiter Einzelbilder. Ohne ffmpeg gibt es keinen
  Video-Import (`503 video_import_unavailable`). ffmpeg und ffprobe sucht der Server beim Start mit `FFMPEG_PATH` nur
  dort, sonst im PATH und danach in den Ordnern von winget (`Links`, dann Pakete mit „ffmpeg“ im Namen, neueste Fassung
  zuerst; `server/src/video/tools.ts`); `npm run ffmpeg:check` macht dieselbe Suche für `start-test.cmd`.
- **Spracherkennung (`WHISPER_URL`):** eine austauschbare Stelle (`server/src/ai/whisper.ts`): whisper.cpp
  (`whisper-server`, Adresse ohne Pfad = `/inference`, Sprache „auto“) oder ein OpenAI-kompatibler Server
  (`…/v1/audio/transcriptions`, Modell aus `WHISPER_MODEL`, z. B. Speaches mit faster-whisper; auch die kostenpflichtige
  Schnittstelle von OpenAI mit `WHISPER_API_KEY`). Bewusst kein Whisper im Node-Server selbst (z. B. transformers.js):
  das bräuchte native Pakete (onnxruntime-node, mehrere hundert MB), lüde das Modell beim ersten Mal von Hugging Face und
  bräuchte mehr Arbeitsspeicher, als ein kostenloser Cloud-Dienst hat (Render: 512 MB); whisper.cpp läuft dagegen
  schnell auf der Grafikkarte des Laptops. Fällt die Spracherkennung aus, kommt das Rezept aus Bildern und Beschreibung
  (`transcript: "failed"` im Ergebnis; sonst `ok`, `empty`, `no_audio` oder `not_configured`).
- **Link in die App:** Feld „Link zum Beitrag“, Knopf „📋 Einfügen“ (auf dem iPhone der Einfügen-Knopf von iOS ohne
  die Frage „… möchte einfügen“; liegt ein Link in der Zwischenablage, weist die App darauf hin) oder „Teilen“ an die
  installierte Web-App (Android, Web Share Target: `share_target` in `app/public/manifest.json` öffnet
  `/recipe/import?url=…&text=…`). Die App holt den Link aus dem geteilten Text, entfernt Tracking-Angaben (`igsh`,
  `_t`, `sender_device`, bei YouTube alles außer `v`) und schickt nur Links, die der Server lesen kann: Er nennt sie in
  `GET /api/health` unter `import.platforms` (seit 03.12.2026 mit YouTube), ältere Server ohne Angabe lesen Instagram
  und TikTok (`app/src/lib/socialLink.ts`).

Der Server ruft nur Instagram, TikTok, YouTube, Meta (`graph.facebook.com`), Google (`www.googleapis.com`) und deren
Bild-Server über HTTPS ab, auch bei Weiterleitungen (Schutz vor Server-Side Request Forgery); YouTube-Adressen baut er aus
der Video-ID selbst. Seiten liest er höchstens bis 4 MB, Vorschaubilder bis 5 MB, ohne Cookies.

## Lieferdienste anbinden

Lebensmittel-Lieferdienste (REWE, Knuspr, Picnic, Flink in Deutschland; BILLA, gurkerl.at in
Österreich; Migros, Coop in der Schweiz) bieten keine offenen Bestell-Schnittstellen; eine
echte Anbindung braucht einen Partnervertrag mit dem Anbieter. Dafür gibt es das Interface
`DeliveryProvider` in `server/src/delivery/providers.ts`: pro Anbieter eine Klasse mit
`createCart` (Warenkorb anlegen, Checkout-Link zurückgeben) und `getOrder` (Lieferstatus); `createApp` bekommt die
Anbieter als `delivery`. Ohne Anbieter antwortet `GET /api/delivery/providers` mit einer leeren Liste, und die App
blendet „Liefern lassen“ aus (Benjamins Entscheidung vom 10.12.2026) – auch ältere Bestellungen fragen dann ihren
Status nicht mehr ab. Zum Testen simuliert der **Demo-Lieferdienst** Bestellung und Lieferung; ihn bietet der Server
nur mit `DELIVERY_DEMO=1` an (das Serverfenster sagt es unter „Lieferdienst“). Kommt ein echter Anbieter dazu, braucht
die Datenschutzerklärung wieder einen Abschnitt dazu.

## Grenzen dieser Version

- Alles, was der Server speichert, liegt in der Datenbank (SQLite oder Postgres), Fotos als Dateien in
  `data/photos/` bzw. auf Cloud-Diensten ohne dauerhafte Dateien in einem Objektspeicher (`S3_*`). Plan,
  Einkaufsliste, Vorrat, eigene Rezepte (mit Foto), Favoriten, Rezepttexte, eigene Fotos der Galerie und
  Essgewohnheiten gleicht die App mit Konto ab, sobald man zustimmt. Ohne Anmeldung zählt weiter eine anonyme Geräte-ID.
- Ein privates Foto der Galerie lässt sich nur auf dem Gerät öffentlich machen, auf dem es aufgenommen wurde.
- Abgleich: Kocht man auf zwei Geräten ohne Verbindung aus demselben Vorratsposten, gilt danach die zuletzt geänderte
  Menge (der andere Abzug fehlt); plant man auf zwei Geräten gleichzeitig neu, gilt der neuere Plan.
- Nährwerte und Preise im Katalog sind gerundete Richtwerte; Preise in AT/CH sind grob umgerechnet.
- Alle Rezepttexte im Katalog sind eigens für FoodTracker geschrieben und dürfen kommerziell genutzt werden.
  Fotos stammen aus freien Lizenzen (CC0, Public Domain, CC BY, CC BY-SA, über Openverse von Wikimedia Commons
  und Flickr); Urheber und Lizenz stehen unter dem Foto und verlinken die Quelle. Noch nicht jedes Rezept hat ein Foto.
  App und Web-Version zeigen eigene, auf höchstens 800 px verkleinerte Fassungen aus `app/assets/recipes/` (zusammen
  rund 12 MB), ohne Anfrage an Wikimedia oder Flickr; gespeichert und geteilt wird weiter die Adresse des Originals.
  Nach Änderungen an `server/src/data/recipeImages.ts`: `cd server && npm run photos:recipes` – holt nur Fehlendes
  bzw. Geändertes, löscht Fotos von Rezepten ohne Foto und schreibt `app/src/lib/recipePhotoFiles.ts` (braucht ffmpeg;
  ein Server-Test erinnert daran).
  YouTube-Videos werden nur verlinkt; noch nicht jedes Rezept hat eines in jeder Sprache (Stand in `BACKLOG.md`,
  „Daueraufgabe: Videos je Sprache“), dann sucht die App auf YouTube. TikTok und Instagram bieten keine offene Suche;
  dafür gibt es Suchlinks.
- Halal/koscher prüft die Zutaten (kein Schweinefleisch, kein Fleisch mit Milch bzw. Meeresfrüchte bei koscher);
  ob Fleisch zertifiziert ist, muss man beim Einkauf selbst beachten.
- Rezepttexte im Katalog gibt es auf Deutsch und Englisch; andere Sprachen übersetzt Claude auf Knopfdruck.

## Nächste Schritte

- Echten Lieferdienst-Partner anbinden
- Zutatenkatalog an eine Produktdatenbank (z. B. Open Food Facts) anbinden, Barcode-Scan
- „Teilen“-Menü von Instagram/TikTok direkt in die App (Share Extension, braucht einen eigenen Build; die installierte
  Web-App auf Android kann es schon)
- Mehrere Lieferungen pro Plan für sehr verderbliche Zutaten (Fisch, Fleisch)
