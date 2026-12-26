# „Mit Google anmelden“ einrichten – Schritt für Schritt

FoodTracker kann Konten auch über Google anlegen: Man tippt auf „Mit Google anmelden“, wählt im Fenster von Google sein
Konto und ist angemeldet – ohne neues Passwort. Server und App sind fertig (Backlog V3.3). Es fehlt nur eine
**Client-ID**, die Google für jede App vergibt. Die kann nur der Inhaber eines Google-Kontos anlegen; die Nachtschicht
legt keine Konten an. Dauer: etwa 10 Minuten. Kosten: keine.

> Stand der Google-Seiten: abgerufen am 09.12.2026 (Sign in with Google – Setup, Stand 18.11.2026, und die Hilfe der
> Google Cloud Console zu Clients, Zielgruppe und Branding; Quellen unten). Google ändert die Console gelegentlich –
> heißt ein Menüpunkt anders, nach dem englischen Namen in Klammern suchen.

## Wo es geht – und wo nicht

| Wo | Geht es? |
|---|---|
| Browser am Laptop unter `http://localhost:8081` (`start-test.cmd`, dann Taste `w`) | ✅ |
| Web-Version auf GitHub Pages (`https://bennitut.github.io/Bennitut/`), sobald sie deinen Server kennt (👤 Profil → Server) | ✅ |
| Browser am Handy über `http://192.168.…` (WLAN) | ❌ Google nimmt nur https oder `localhost` – die App zeigt dort einen Hinweis |
| Expo Go am iPhone oder unter Android | ❌ Expo: „Expo Go cannot be used for local development and testing of OAuth“ – dort mit E-Mail und Passwort anmelden; im Browser lässt sich Google danach mit demselben Konto verknüpfen |

Das Skript von Google lädt die App erst, wenn jemand auf ihren eigenen Knopf „Mit Google anmelden“ tippt – vorher
erfährt Google nichts (Datenschutzerklärung, Teil B, B2).

## 1. Projekt anlegen 👤

1. https://console.cloud.google.com/ öffnen und mit deinem Google-Konto anmelden (dein normales Konto genügt).
2. Oben links auf die Projektauswahl klicken → **Neues Projekt** (New project) → Name `FoodTracker` → **Erstellen**.
   Danach oben sicherstellen, dass das Projekt „FoodTracker“ ausgewählt ist.

Für die Anmeldung mit Google sollte kein Abrechnungskonto nötig sein. Fragt die Console nach einer Kreditkarte, nichts
eingeben und mir im PR schreiben, an welcher Stelle.

## 2. Branding und Zielgruppe 👤

1. Im Menü **Google Auth Platform** öffnen (oder in der Suche oben „Google Auth Platform“ eingeben). Beim ersten Mal
   kommt **Jetzt starten** (Get started).
2. **App-Informationen** (App information): App-Name `FoodTracker`, **E-Mail-Adresse für den Nutzersupport** (User
   support email) – deine Adresse; Google zeigt sie im Anmeldefenster.
3. **Zielgruppe** (Audience): **Extern** (External). Nicht „Privat“ (Personal) wählen: Damit könnte sich nur dein
   eigenes Konto anmelden, und das lässt sich später nicht mehr ändern.
4. **Kontaktdaten** (Contact information): deine Adresse – dorthin schickt Google Hinweise zum Projekt.
5. Der Richtlinie für Nutzerdaten (Google API Services User Data Policy) zustimmen → **Erstellen**.

Ein **Logo nicht hochladen**: Mit Logo prüft Google die App erst (Markenüberprüfung), bevor es erscheint. Ohne diese
Prüfung zeigt das Anmeldefenster statt „FoodTracker“ die Adresse der Seite, z. B. `bennitut.github.io` – zum Testen
reicht das.

**Veröffentlichen ist nicht nötig.** Unter „Zielgruppe“ steht der Status **Testen** (Testing). Normalerweise dürfen
sich dann nur bis zu 100 eingetragene Testnutzer:innen anmelden – laut Google gilt das aber nicht für Apps, die nur
Name, E-Mail-Adresse und Profil abfragen (wie FoodTracker): Dann muss niemand in der Liste stehen, es kommt keine
Warnung, und die Anmeldung läuft nicht nach 7 Tagen ab.

## 3. Client-ID für den Browser anlegen 👤

1. In der Google Auth Platform **Clients** öffnen → **Client erstellen** (Create client).
2. **Anwendungstyp** (Application type): **Webanwendung** (Web application). Name z. B. `FoodTracker Web`.
3. Unter **Autorisierte JavaScript-Quellen** (Authorized JavaScript origins) mit **URI hinzufügen** diese drei eintragen
   – genau so, ohne `/` am Ende:

   ```
   http://localhost
   http://localhost:8081
   https://bennitut.github.io
   ```

   Google verlangt für Tests auf dem eigenen Rechner beide `localhost`-Einträge. Die Web-Version auf GitHub Pages liegt
   unter `https://bennitut.github.io/Bennitut/` – als Quelle zählt nur der Teil ohne Pfad.
4. **Autorisierte Weiterleitungs-URIs** (Authorized redirect URIs) leer lassen – FoodTracker bekommt die Antwort von
   Google direkt im Fenster, nicht über eine Weiterleitung.
5. **Erstellen**. Google zeigt jetzt die **Client-ID** – sie endet auf `.apps.googleusercontent.com` – und daneben den
   **Clientschlüssel** (Client secret, beginnt mit `GOCSPX-`). Kopiere nur die **Client-ID**. Den Clientschlüssel
   braucht FoodTracker nicht; er ist geheim – nirgends eintragen, nicht ins Repo, nicht in den PR. (Der Server nimmt ihn
   auch nicht an und sagt es im Fenster.)

Unter **Datenzugriff** (Data Access) musst du nichts hinzufügen: FoodTracker braucht nur die Standardangaben (`openid`,
`email`, `profile`). Änderungen an den Quellen wirken laut Google nach 5 Minuten bis einigen Stunden.

## 4. Client-ID in `server\.env` eintragen 👤

**Stand 09.12.2026:** Die Client-ID von FoodTracker ist angelegt und steht schon in `.env.example` (und in der
Web-Version auf GitHub Pages). Eine neu angelegte `server\.env` (Schritt 1) hat sie damit; in einer älteren `.env` die
Zeile `GOOGLE_WEB_CLIENT_ID=…` aus `.env.example` übernehmen. Steht die Client-ID dort unter `GOOGLE_CLIENT_IDS`
(so stand es bis zum 09.12.2026 in der Vorlage), genügt es, den Namen in `GOOGLE_WEB_CLIENT_ID` zu ändern.

1. Den Ordner `FoodTracker\server` öffnen. Gibt es dort noch keine Datei `.env`, die Datei `.env.example` kopieren und
   die Kopie in `.env` umbenennen.
2. `.env` mit dem Editor öffnen, die Zeile `# GOOGLE_WEB_CLIENT_ID=` suchen, das `#` am Anfang löschen und die Client-ID
   dahinter einfügen:

   ```
   GOOGLE_WEB_CLIENT_ID=123456789012-abc…xyz.apps.googleusercontent.com
   ```

3. Speichern, das Serverfenster schließen und `start-test.cmd` neu starten. Im Serverfenster steht jetzt:

   ```
   Google-Anmeldung:    an – im Browser über https oder http://localhost:8081, nicht in Expo Go
   ```

Die Client-ID ist nicht geheim (Google zeigt sie jeder Seite, auf der der Knopf erscheint). `server\.env` bleibt
trotzdem auf dem Laptop – Git lässt die Datei aus. Für Weg (b) aus [`SERVER-HOSTING.md`](SERVER-HOSTING.md) trägst du
dieselbe Zeile bei Render als Umgebungsvariable ein.

## 5. Ausprobieren 👤

1. Im Expo-Fenster `w` drücken – der Browser öffnet `http://localhost:8081`.
2. 👤 Profil → **Anmelden oder registrieren** → **Mit Google anmelden**. Erst jetzt lädt die App das Skript von Google
   und zeigt dessen Knopf; darauf tippen, im Fenster von Google dein Konto wählen.
3. Fertig: Du bist angemeldet – mit einem Konto, das wie eines mit Passwort abgleicht, exportiert und gelöscht wird.
4. Hast du zur selben Adresse schon ein Konto mit Passwort, fragt die App einmal nach diesem Passwort und verknüpft
   Google damit – danach meldet Google ohne Passwort an. Alternativ „Eigenes Konto nur für Google anlegen“.

## Wenn etwas nicht klappt

| Was du siehst | Was hilft |
|---|---|
| Im Fenster von Google ein Fehler wie „origin_mismatch“, in der Browser-Konsole (F12) „The given origin is not allowed for the given client ID“ | Die Adresse der Seite fehlt unter den JavaScript-Quellen (Schritt 3): Schreibweise prüfen (`http` oder `https`, Port `8081`, kein `/` am Ende) und bis zu ein paar Stunden warten |
| „Google ist gerade nicht erreichbar“ oder der Knopf von Google erscheint nicht | Ein Werbe- oder Tracking-Blocker sperrt `accounts.google.com` – für `localhost` bzw. `bennitut.github.io` erlauben und noch einmal tippen |
| Das Fenster von Google öffnet sich nicht | Pop-ups für die Seite erlauben |
| Im Serverfenster „Google-Anmeldung: aus – in GOOGLE_WEB_CLIENT_ID steht der Clientschlüssel“ | In `server\.env` steht der Schlüssel (`GOCSPX-…`) statt der Client-ID: durch die Client-ID ersetzen, die auf `.apps.googleusercontent.com` endet |
| Im Serverfenster „Google-Anmeldung: aus – für den Knopf im Browser …“ | `GOOGLE_WEB_CLIENT_ID` fehlt in `server\.env` oder hat noch ein `#` davor |
| Im Serverfenster „Google-Anmeldung: nur für eigene Builds (GOOGLE_CLIENT_IDS)“ | Die Client-ID „Webanwendung“ steht unter `GOOGLE_CLIENT_IDS`: in `server\.env` den Namen der Zeile in `GOOGLE_WEB_CLIENT_ID` ändern |
| Statt des Knopfs der Satz, dass es hier nicht geht | Expo Go oder `http://192.168.…` – siehe Tabelle oben |

Klappt es trotzdem nicht, die Meldung von Google (oder einen Screenshot) in den PR schreiben. Die Client-ID darf dabei
sichtbar sein, sie ist nicht geheim – der Clientschlüssel schon.

**Gut zu wissen:** Google löscht Clients, die sechs Monate nicht benutzt wurden, und schickt 30 Tage vorher eine
E-Mail. Danach einfach einen neuen anlegen und die neue Client-ID eintragen.

## Quellen (abgerufen am 09.12.2026)

- Google for Developers: [Sign in with Google – Setup](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid) (Stand 18.11.2026: Webanwendung, JavaScript-Quellen, für Tests `http://localhost` und `http://localhost:<Port>`, Standardbereiche `openid`, `email`, `profile`)
- Hilfe der Google Cloud Console: [Manage OAuth Clients](https://support.google.com/cloud/answer/15549257) (Quellen nur https außer `localhost`, ohne Pfad und Platzhalter; Änderungen wirken nach 5 Minuten bis einigen Stunden; Clientschlüssel nur beim Anlegen sichtbar; Löschen nach sechs Monaten ohne Nutzung), [Manage App Audience](https://support.google.com/cloud/answer/15549945) (Status „Testen“: bis 100 Testnutzer:innen, Ausnahme für Apps nur mit Name, E-Mail und Profil; Nutzertyp „Privat“ nicht änderbar), [Manage OAuth App Branding](https://support.google.com/cloud/answer/15549049) (Logo erst nach Überprüfung; ohne Überprüfung zeigt das Anmeldefenster nur die Domain)
- Expo: [Authentication with OAuth or OpenID providers](https://docs.expo.dev/guides/authentication/) (Expo Go kann OAuth nicht testen; geprüft am 08.12.2026 für SDK 58)
