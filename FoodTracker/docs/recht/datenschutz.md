# Datenschutzerklärung – Entwurf

> **Für Benjamin, vor dem Veröffentlichen löschen:** Alle `[[…]]` ausfüllen oder löschen. **Teil A** beschreibt
> FoodTracker ohne Server (Web-Version auf GitHub Pages ohne Server-Adresse, App ohne Server). **Teil B** beschreibt
> die Funktionen mit Server; die App zeigt ihn, sobald sie einen Server kennt. Für den Betrieb in
> `app/src/legal/angaben.ts` (Weg b ohne KI, E-Mails über Brevo) hat er dort seit 18.12.2026 keinen Platzhalter mehr –
> die `[[ENTSCHEIDUNG]]`-Stellen hier stehen für die anderen Wege und KIs. Erklärungen, Entscheidungen und Quellen:
> [`README.md`](README.md).

Stand: [[ANGABE: Datum]]

## Kurz gesagt

- FoodTracker funktioniert ohne Konto und ohne Anmeldung.
- Was du in FoodTracker eingibst – Antworten aus dem Fragebogen, Monatsplan, Einkaufsliste, Vorrat, Tagebuch,
  eigene Rezepte und Fotos – bleibt auf deinem Gerät. Ich bekomme diese Daten nicht.
- Keine Werbung, keine Analyse- oder Tracking-Werkzeuge, keine Cookies.
- Beim Aufruf der Web-Version erfährt GitHub technisch bedingt deine IP-Adresse (Abschnitt 3); die Rezeptfotos kommen
  ohne Anfrage an Wikimedia oder Flickr (Abschnitt 4).

**Mit Server** (sobald Teil B gilt) stattdessen:

- FoodTracker funktioniert ohne Konto und ohne Anmeldung.
- Was du eingibst, bleibt auf deinem Gerät – bis auf das, was die Funktionen mit Server brauchen (Teil B): Dein
  Ernährungstagebuch sichert FoodTracker nur mit deiner Einwilligung auf dem Server (B5), geteilte Rezepte und
  öffentliche Fotos (nur mit Konto), Bewertungen und Meldungen liegen dort (B4).
- Mit einem Konto gleicht FoodTracker deine Daten über den Server zwischen deinen Geräten ab, auch Gesundheitsangaben
  wie Unverträglichkeiten – nur mit deiner Einwilligung (B2, B6). Im Profil kannst du den Abgleich ausschalten, deine
  Daten exportieren und mit dem Konto löschen.
- In einem Haushalt teilst du Plan, Einkaufsliste und Vorrat mit anderen Konten; die anderen sehen deinen Namen, aber
  nicht deine E-Mail-Adresse (B8).
- Für „Mit Google anmelden“ in der Web-Version lädt FoodTracker das Anmeldefenster von Google erst, wenn du darauf
  tippst (B2).
- KI-Funktionen schicken Daten nur mit deiner Einwilligung an [[ENTSCHEIDUNG: je nach KI des Servers „Claude von
  Anthropic“, „ein KI-Modell auf dem Server selbst“ oder „ein KI-Modell auf meinem Rechner, das der Server über
  Cloudflare erreicht“]] (B3). Ohne KI: „Dieser Server hat keine KI-Funktionen (B3).“
- Den Server betreibe ich [[ENTSCHEIDUNG: Weg (a) „auf meinem eigenen Rechner; aus dem Internet erreichbar ist er über
  Cloudflare (USA), das dabei die Anfragen und deine IP-Adresse erhält“ oder Weg (b) „bei Render, Datenbank und Fotos
  liegen bei Neon – beides Unternehmen aus den USA; Server und Datenbank laufen in der Region Frankfurt am Main“]] (B1).
- Keine Werbung, keine Analyse- oder Tracking-Werkzeuge, keine Cookies.
- Beim Aufruf der Web-Version erfährt GitHub technisch bedingt deine IP-Adresse (Abschnitt 3); die Rezeptfotos kommen
  ohne Anfrage an Wikimedia oder Flickr (Abschnitt 4).

> **Für Benjamin:** In der App stellst du Weg und KI einmal in `app/src/legal/angaben.ts` unter `BETRIEB` ein; dann
> zeigt sie in „Kurz gesagt“, B1 und B3 nur die passenden Sätze (`app/src/legal/texte.ts`). Seit 04.12.2026 steht dort
> Weg (a) mit Ollama (deine Entscheidung: erst der Laptop, später Render mit Neon).

## 1. Verantwortlich

[[ANGABE: Vor- und Nachname]]  
[[ANGABE: volle Anschrift wie im Impressum (Variante B): Straße, Hausnummer mit Stiege und Tür, PLZ, Ort]]  
Österreich  
E-Mail: [[ANGABE: E-Mail-Adresse]]

Fragen zum Datenschutz und Anfragen zu deinen Rechten (Abschnitt 6) bitte an diese E-Mail-Adresse.

Schreibst du mir – per E-Mail oder über „✉️ Kontakt“ in FoodTracker –, nutze ich deine Angaben (deine E-Mail-Adresse,
deinen Namen, falls angegeben, und den Inhalt) nur, um deine Nachricht zu bearbeiten und zu beantworten, und lösche
sie, sobald ich sie dafür nicht mehr brauche. Rechtsgrundlage ist mein berechtigtes Interesse, Anfragen zu beantworten
(Art. 6 Abs. 1 lit. f DSGVO), bei Anfragen zu deinen Rechten meine rechtliche Pflicht dazu (Art. 6 Abs. 1 lit. c
DSGVO). Ohne Server öffnet „✉️ Kontakt“ nur deine E-Mail-App mit einer fertigen E-Mail an mich; FoodTracker selbst
schickt dabei nichts.

[[PRÜFEN: Ein Datenschutzbeauftragter ist nicht bestellt. Pflicht wird er nach Art. 37 DSGVO erst, wenn die
Kerntätigkeit in der umfangreichen Verarbeitung z. B. von Gesundheitsdaten besteht – mit Server (Teil B) neu
prüfen.]]

---

## Teil A – FoodTracker heute (ohne Server)

### 2. Daten auf deinem Gerät

FoodTracker speichert auf deinem Gerät – in der App in ihrem eigenen Speicher, in der Web-Version im lokalen Speicher
des Browsers („Local Storage“) für die Adresse der Web-Version:

- deine Antworten aus dem Fragebogen: Ernährungsweise, Speiseregeln (z. B. halal oder koscher), Unverträglichkeiten
  und Abneigungen, Ziel, Angaben zur Berechnung des Kalorienbedarfs (Geschlecht, Alter, Größe, Gewicht,
  Aktivität), Personen, Mahlzeiten, Kochzeit, Lieblingsküchen, Budget und Abwechslung,
- Monatsplan, Einkaufsliste mit Abgehaktem, Vorrat und Tagebuch (gegessene Mahlzeiten mit Nährwerten, getrunkenes
  Wasser und dein Gewicht),
- eigene Rezepte und Fotos, Favoriten, Sprache, Region und einen selbst gewählten Anzeigenamen,
- ob du den Vorschlag, dein Kalorienziel neu zu berechnen, mit „Nein, danke“ abgelehnt hast – mit dem Gewicht aus
  dem Fragebogen und deinem Gewicht zu diesem Zeitpunkt, damit FoodTracker erst bei einer weiteren deutlichen Änderung
  wieder fragt (das bleibt auf dem Gerät, auch mit Konto),
- in der App deine Einstellungen für Erinnerungen (welche an sind und zu welchen Uhrzeiten) – auch mit Konto nur auf
  diesem Gerät. Daraus plant FoodTracker die Benachrichtigungen der nächsten Tage beim Betriebssystem deines Handys. Sie
  nennen etwa das geplante Gericht oder Zutaten aus dem Vorrat und gehen an keinen Server und über keinen Push-Dienst;
  je nach Einstellung deines Handys sind sie aber auf dem Sperrbildschirm zu sehen,
- eine zufällig erzeugte Geräte-Kennung (ohne Server wird sie nirgendwohin geschickt), eine unter Profil → Server
  eingetragene Server-Adresse mit einer eigenen Geräte-Kennung je Adresse und
- in der Web-Version, ob du den Hinweis „Als App nutzen“ mit „Später“ ausgeblendet hast.

Im Profil kannst du deine Ernährungshistorie als Datei speichern („Als Tabelle (CSV)“ oder „Als Sicherung (JSON)“)
und eine solche Sicherung wieder importieren. Die Datei landet dort, wo du sie speicherst oder hin teilst – FoodTracker
schickt sie nirgendwohin.

Diese Daten verlassen dein Gerät nicht; ich habe keinen Zugriff darauf. Einige davon sind sensibel
(Unverträglichkeiten und Körperdaten sind Gesundheitsdaten, Speiseregeln können auf deine Religion schließen lassen)
– auch sie bleiben ausschließlich auf deinem Gerät.

Das Speichern auf deinem Gerät ist nötig, damit FoodTracker überhaupt funktioniert (dein Plan soll nach dem Schließen
noch da sein). Dafür braucht es keine Einwilligung (§ 165 Abs. 3 TKG 2021: Speichern, das für einen ausdrücklich
gewünschten Dienst unbedingt erforderlich ist).

**Löschen:** Die Daten bleiben, bis du sie löschst – in der App, indem du sie deinstallierst, in der Web-Version,
indem du im Browser die Websitedaten für [[ANGABE: Adresse der Web-Version, z. B. bennitut.github.io]] löschst.
[[ENTSCHEIDUNG: Sobald es in der App einen Knopf „App-Daten zurücksetzen“ gibt (steht im Backlog), hier nennen.]]

### 3. Web-Version: Bereitstellung über GitHub Pages

Die Web-Version liegt bei GitHub Pages, einem Dienst von GitHub (GitHub B.V., Prins Bernhardplein 200,
1097 JB Amsterdam, Niederlande, und GitHub, Inc., 88 Colin P. Kelly Jr. St., San Francisco, CA 94107, USA).
Beim Aufruf schickt dein Browser technisch bedingt deine IP-Adresse und übliche Angaben wie Browser und
Betriebssystem an GitHub. Laut GitHub wird beim Besuch einer GitHub-Pages-Seite die IP-Adresse protokolliert und zu
Sicherheitszwecken gespeichert. Auf diese Protokolle habe ich keinen Zugriff.

GitHub gibt an, für Übermittlungen in die USA nach dem EU-U.S. Data Privacy Framework zertifiziert zu sein und
außerdem Standardvertragsklauseln der EU-Kommission zu nutzen. Mehr in der
[Datenschutzerklärung von GitHub](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).

Rechtsgrundlage ist mein berechtigtes Interesse, die Web-Version sicher und kostenlos bereitzustellen
(Art. 6 Abs. 1 lit. f DSGVO). [[PRÜFEN: Ob GitHub hier in eigener Verantwortung handelt oder als
Auftragsverarbeiter – GitHub beschreibt die Protokolle als eigene Sicherheitsmaßnahme.]]

### 4. Rezeptfotos

Die Fotos der Katalogrezepte stammen von Wikimedia Commons und Flickr und stehen unter freien Lizenzen. FoodTracker
liefert sie verkleinert selbst aus: Sie gehören zur App bzw. zur Web-Version (die sie wie ihre übrigen Dateien von
GitHub Pages lädt, Abschnitt 3). Beim Anzeigen geht keine Anfrage an Wikimedia oder Flickr.

Urheber:in und Lizenz stehen unter jedem Foto; erst ein Tipp darauf öffnet die Originalseite bei Wikimedia Commons
bzw. Flickr (dann gilt dort die Datenschutzerklärung des jeweiligen Dienstes).

> **Für Benjamin:** Seit 04.12.2026 kommen alle 177 Katalogfotos aus dem eigenen Projekt (README, Entscheidung 2). Der
> Abschnitt bleibt kurz stehen, damit die Nummern der folgenden Abschnitte gleich bleiben und klar ist, dass beim
> Anzeigen niemand außer GitHub (Web-Version) etwas erfährt.

### 5. Links, Kamera und Fotos

- **Links zu anderen Diensten:** Kochvideos und Suchen bei YouTube, TikTok und Instagram sowie die Originalseiten
  der Fotos öffnet FoodTracker nur, wenn du darauf tippst – dann im Browser bzw. in der App des Dienstes, und es gilt
  dessen Datenschutzerklärung. FoodTracker bettet keine Videos ein.
- **Kamera und Fotos (App):** FoodTracker fragt nur nach Zugriff auf Kamera bzw. Fotos, wenn du ein Foto aufnehmen
  oder auswählen willst. Eigene Rezeptfotos werden verkleinert und auf deinem Gerät gespeichert (Abschnitt 2). Das
  Erkennen von Mahlzeiten und Kassenbons braucht den Server und ist heute noch nicht verfügbar.
- **Kein Tracking:** keine Werbung, keine Analyse- oder Tracking-Werkzeuge, keine Cookies, kein Verkauf von Daten.
  Der Monatsplan wird auf deinem Gerät berechnet; er ist ein Vorschlag, keine automatisierte Entscheidung im Sinne von
  Art. 22 DSGVO.
- [[ANGABE: Sobald die App im App Store oder bei Google Play erscheint: einen Satz zu den Stores ergänzen
  (Herunterladen und Updates laufen über Apple bzw. Google nach deren Bedingungen).]]

---

## Teil B – Funktionen mit Server

> **Für Benjamin, vor dem Veröffentlichen löschen:** Gilt, sobald FoodTracker einen Server nutzt; ohne Server zeigt
> FoodTracker bei diesen Funktionen „Bald verfügbar“ und sendet nichts. Der frühere Hinweis an dieser Stelle („bis
> dahin nur zum Testen“) ist seit 18.12.2026 entfallen (Schluss von V0.2): Mit den Einwilligungen vor Sicherung,
> Abgleich, KI-Funktionen und Nutzerverzeichnis ist Teil B für den Server bei Render vollständig.

### B1. Server

> **Für Benjamin, vor dem Veröffentlichen löschen:** Welcher Block gilt, hängt vom Weg aus
> [`../SERVER-HOSTING.md`](../SERVER-HOSTING.md) ab. In der App stellst du ihn in `app/src/legal/angaben.ts` unter
> `BETRIEB.weg` ein („a“ oder „b“), dann zeigt sie nur den passenden. Angaben zu Cloudflare, Render und Neon laut deren
> Seiten, abgerufen am 27.11.2026 (Quellen im [README](README.md)). Ein anderer Hoster oder Objektspeicher (z. B.
> Cloudflare R2, Backblaze B2, Supabase) braucht eigene Angaben.

[[ENTSCHEIDUNG: Weg (a) oder (b) – den anderen Block löschen.]]

**Weg (a) – mein Laptop mit Cloudflare Tunnel:**

Der Server läuft auf meinem eigenen Rechner (einem Laptop); dort liegen auch die Datenbank und die Fotos (Galerie der
Rezepte, geteilte und eigene Rezepte). Ein Hoster ist nicht beteiligt.

Aus dem Internet erreichbar ist er über Cloudflare Tunnel, einen Dienst der Cloudflare, Inc. (San Francisco, USA): Die
verschlüsselte Verbindung (https) endet bei Cloudflare, und Cloudflare leitet die Anfragen durch eine eigene
verschlüsselte Verbindung zu meinem Rechner weiter. Dabei verarbeitet Cloudflare die Anfragen samt Inhalt und deine
IP-Adresse als Auftragsverarbeiter nach seinem
[Auftragsverarbeitungsvertrag](https://www.cloudflare.com/cloudflare-customer-dpa/) (Fassung 6.4 vom 3. April 2026).
Cloudflare betreibt Rechenzentren auf der ganzen Welt; für Übermittlungen in die USA nennt dieser Vertrag das EU-U.S.
Data Privacy Framework und die Standardvertragsklauseln der EU-Kommission.

[[PRÜFEN: Der Vertrag mit Cloudflare gilt nur mit einem Cloudflare-Konto – ob er mit einem kostenlosen Konto schon über
die Nutzungsbedingungen zustande kommt, war aus der Cloud nicht lesbar. Ein Quick Tunnel ohne Konto ist laut Cloudflare
nur zum Testen gedacht: für Tester:innen mit echten Daten einen festen Tunnel mit Konto nehmen.]]

Ein Zugriffsprotokoll führt der Server nicht; er vermerkt nur unerwartete Fehler und bei KI-Anfragen deren Art, Dauer
und Umfang – ohne Inhalte. Diese Meldungen zeigt er nur in seinem Fenster auf meinem Rechner an und speichert sie
nicht.

**Weg (b) – Render mit Neon:**

Der Server läuft bei Render (Render Services, Inc., San Francisco, USA) in dessen Region Frankfurt am Main. Die
Datenbank (Konten, Sitzungen, Sicherungen und Abgleich, Community) und die Fotos (Galerie der Rezepte, geteilte und
eigene Rezepte) liegen bei Neon (Neon, LLC, ein Unternehmen der Databricks, Inc., USA), ebenfalls in der Region
Frankfurt am Main. Beide verarbeiten die Daten in meinem Auftrag (Art. 28 DSGVO).

Mit Render gilt dessen [Auftragsverarbeitungsvertrag](https://render.com/dpa) (Stand 19. Dezember 2024) als
Ergänzung der Nutzungsbedingungen. Laut diesem Vertrag verarbeitet Render Daten hauptsächlich in den USA; Übermittlungen dorthin
stützt Render auf das EU-U.S. Data Privacy Framework (Render ist seit 6. Jänner 2025 zertifiziert), andernfalls auf die
Standardvertragsklauseln der EU-Kommission.

Vertragspartner für Neon ist die Databricks, Inc.: Laut den
[Produktbedingungen von Neon](https://neon.com/platform-terms) (Stand 14. Oktober 2026) gilt deren Master Cloud
Services Agreement und damit der [Auftragsverarbeitungsvertrag von Databricks](https://www.databricks.com/legal/dpa).
Für Übermittlungen in Länder außerhalb des EWR sieht dieser Vertrag die Standardvertragsklauseln der EU-Kommission vor.
Neon setzt die [Unterauftragsverarbeiter von Databricks](https://www.databricks.com/legal/databricks-subprocessors)
ein und zusätzlich Grafana Labs (USA) für die Infrastruktur.

> **Für Benjamin:** Nachgeprüft am 11.12.2026 (deine Antwort 7 vom 10.12.2026): Die FAQ-Seiten von Neon (Stand
> 07.12.2026) sagen, dass der Vertrag mit der Databricks, Inc. besteht, die Produktbedingungen dem Master Cloud Services
> Agreement unterliegen, das den Auftragsverarbeitungsvertrag von Databricks einschließt (Standardvertragsklauseln in
> Abschnitt 8.1), und dass Neon die Unterauftragsverarbeiter von Databricks nutzt plus Grafana Labs (USA, Abschnitt 3.2
> der Produktbedingungen). Den Produktbedingungen stimmst du laut Neon mit der Nutzung zu, der Vertrag ist über das
> Master Cloud Services Agreement eingebunden; von einem eigenen Unterschreiben steht dort nichts. Databricks bietet ihn
> zusätzlich zum elektronischen Unterschreiben an – wer eine unterschriebene Fassung haben will, kann das dort tun.

Nur mit „KI vom Laptop“ (B3): Für die KI-Funktionen (B3) erreicht der Server meinen Rechner über Cloudflare Tunnel,
einen Dienst der Cloudflare, Inc. (San Francisco, USA) – weiter wie bei Weg (a), nur ohne deine IP-Adresse (die
Anfragen stellt der Server bei Render), samt dem Prüfpunkt zum Vertrag mit Cloudflare.

Ein Zugriffsprotokoll führt der Server nicht; er vermerkt nur unerwartete Fehler und bei KI-Anfragen deren Art, Dauer
und Umfang – ohne Inhalte. Diese Meldungen landen im Protokoll bei Render, das Render im Tarif Hobby 7 Tage aufbewahrt –
in diesem Tarif läuft der Server. Ein Zugriffsprotokoll mit jeder Anfrage aus dem Internet samt IP-Adresse
(HTTP-Request-Logs) erstellt Render erst ab dem Tarif Pro, für diesen Server also nicht.

> **Für Benjamin:** Laut [render.com/docs/logging](https://render.com/docs/logging) (abgerufen am 11.12.2026): Hobby 7
> Tage, Pro 14, Scale und Enterprise 30; HTTP-Request-Logs ab Pro. Wechselst du den Tarif, diesen Absatz anpassen.

> Die App holt Fotos bei beiden Wegen beim Server ab, nie direkt beim Objektspeicher (`GET /api/images/…`).

**Beide Wege:**

Gegen Missbrauch – etwa das Durchprobieren von Passwörtern oder massenhafte KI-Anfragen – zählt der Server Anfragen je
IP-Adresse (bei Anfragen über Cloudflare die Adresse, die Cloudflare meldet) und je Konto. Diese Zähler liegen nur im
Arbeitsspeicher, nicht in der Datenbank, und verschwinden nach höchstens etwa einer Stunde bzw. beim Neustart. In sein
eigenes Protokoll schreibt der Server keine IP-Adressen, E-Mail-Adressen, Passwörter oder Tokens. Rechtsgrundlage ist
mein berechtigtes Interesse an einem sicheren Betrieb (Art. 6 Abs. 1 lit. f DSGVO).

> Rate-Limits und Protokoll: `server/src/http/rateLimit.ts` (Zähler im Speicher, jede Minute aufgeräumt; längstes
> Zeitfenster eine Stunde) und `server/src/log.ts` (Fehlermeldungen geschwärzt), siehe README, „Sicherheit im
> Internet“. Kein Zugriffsprotokoll: Der Server schreibt nur Startmeldungen, unerwartete Fehler und je KI-Anfrage Art,
> Dauer und Tokens (`server/src/ai/provider.ts`). Was Render selbst protokolliert, steht bei Weg (b).

Mit jeder Anfrage schickt FoodTracker die zufällige Geräte-Kennung aus Abschnitt 2. Sie enthält keinen Namen und
dient dazu, Favoriten, Bewertungen, eigene Fotos und geteilte Rezepte deinem Gerät zuzuordnen – bis du dich anmeldest,
dann gehören sie deinem Konto (B2).

Für den Monatsplan mit Wünschen schickt FoodTracker deine Planungsangaben an den Server (Ernährungsweise,
Unverträglichkeiten, Speiseregeln, Abneigungen, Kalorien pro Person, Mahlzeiten, Vorrat, Favoriten); der Server
rechnet den Plan und speichert diese Angaben nicht.

Unter 👤 Profil → Server kannst du eine andere Server-Adresse eintragen. Dann gehen die Daten aus Teil B an den Server
unter dieser Adresse; verantwortlich dafür ist, wer ihn betreibt – diese Datenschutzerklärung gilt dafür nicht. Vor dem
Wechsel fragt FoodTracker dort nur, ob ein FoodTracker-Server antwortet (ohne Geräte-Kennung und ohne Anmeldung). Beim
Wechsel meldet dich FoodTracker ab und nutzt dort eine eigene Geräte-Kennung, damit der andere Server die für diesen
Server nicht erfährt. Die eingetragene Adresse bleibt auf deinem Gerät.

### B2. Konto (freiwillig)

FoodTracker funktioniert auch ohne Konto. Für ein Konto meldest du dich mit E-Mail-Adresse und Passwort oder mit Apple
bzw. Google an. Der Server speichert: die Anmeldeart, deine E-Mail-Adresse (bei Apple auf Wunsch eine
Weiterleitungsadresse), bei Apple und Google deine Kennung beim Anbieter, deinen Namen, deine Rolle, ob das Konto
gesperrt ist, sowie Zeitpunkt der Registrierung und der letzten Anmeldung. Dein Passwort speichert er nicht, nur einen
Prüfwert (scrypt), mit dem er es bei der Anmeldung prüft. Für „Passwort vergessen?“ schickt er einen Code an deine
E-Mail-Adresse – über den Mail-Dienst Brevo (B7) – und speichert davon höchstens 30 Minuten lang nur einen Prüfwert. Von
Sitzungen speichert er nur einen Prüfwert des Sitzungsschlüssels; eine Sitzung gilt 30 Tage. Auf deinem Gerät liegt die
Anmeldung im Schlüsselbund bzw. Keystore, im Browser in localStorage.

> **Für Benjamin:** Der Mail-Dienst kommt in der App aus `BETRIEB.mail` in `app/src/legal/angaben.ts` („brevo“, deine
> Antwort 4 vom 10.12.2026). Ohne Angabe steht hier und in B7 ein Platzhalter; ein anderer Dienst braucht eigene Sätze.

Meldest du dich an, gehört dem Konto danach auch, was dieses Gerät vorher ohne Konto auf dem Server gespeichert hat:
Fotos, Sterne, geteilte Rezepte, Favoriten und Meldungen (B4) sowie deine Einwilligungen (B3, B5), die Sicherung deines
Tagebuchs aber nur, wenn danach dort deine Einwilligung gilt (B5). Die Sicherung unter der Geräte-Kennung wird dabei
gelöscht.

Ins Nutzerverzeichnis kommst du nur, wenn du zustimmst: beim Registrieren mit E-Mail und Passwort über „Im
Nutzerverzeichnis zeigen“ oder später im Profil; voreingestellt ist es aus. Dann sehen andere angemeldete Nutzer:innen
dort deinen Namen, deine Rolle, seit wann du dabei bist und wie viele Fotos und Rezepte du geteilt hast – nicht deine
E-Mail-Adresse; gesucht wird nur nach Namen. Im Profil oder im Verzeichnis nimmst du dich jederzeit wieder heraus, das
gilt sofort. Deine Zustimmung weist der Server nach, wie in B5 beschrieben (Art: Nutzerverzeichnis). Admins sehen im
Admin-Bereich alle Konten mit E-Mail-Adresse und letzter Anmeldung, auch wer nicht im Verzeichnis steht – zum Verwalten
(Rollen vergeben, Konten sperren).

Im Profil unter „Konto verwalten“ kannst du dein Passwort ändern, alles, was der Server zu deinem Konto speichert, als
Datei herunterladen („Meine Daten exportieren“) und dein Konto löschen – mit allem, was der Server dazu speichert
(Sicherung des Tagebuchs, Plan, Einkaufsliste, Vorrat und Essgewohnheiten, geteilte Rezepte, Favoriten, Fotos, Sterne,
Meldungen und Nachrichten aus dem Kontaktformular, B7). Auf deinem Gerät bleibt dabei alles erhalten.

Rechtsgrundlage: Bereitstellung des gewünschten Kontos (Art. 6 Abs. 1 lit. b DSGVO), für den Eintrag im
Nutzerverzeichnis deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Speicherdauer: bis du dein Konto löschst.

**Mit Google anmelden** gibt es nur in der Web-Version und nur, wenn der Server dafür eingerichtet ist. Erst wenn du auf
„Mit Google anmelden“ tippst, lädt FoodTracker das Anmeldefenster von Google (Google Identity Services von
accounts.google.com) – vorher geht keine Anfrage an Google. Dabei erfährt Google technisch bedingt deine IP-Adresse,
übliche Angaben wie Browser und Betriebssystem und die Adresse der Seite. Die Anmeldung selbst läuft in einem Fenster
von Google; was Google dabei verarbeitet, regelt die
[Datenschutzerklärung von Google](https://policies.google.com/privacy) (gültig ab 30. November 2026). Verantwortlich
ist dafür bei Nutzer:innen im Europäischen Wirtschaftsraum die Google Ireland Limited, Gordon House, Barrow Street,
Dublin 4, Irland. Google verarbeitet Daten auch in den USA; die Google LLC ist nach dem EU-U.S. Data Privacy Framework
zertifiziert.

Meldest du dich dort an und stimmst zu, schickt Google FoodTracker ein signiertes Token mit deiner Kennung bei Google,
deinem Namen, deiner E-Mail-Adresse samt der Angabe, ob Google sie bestätigt hat, und deinem Profilbild – laut Google
nicht dein Passwort. FoodTracker gibt das Token an den Server weiter. Er prüft es mit den öffentlichen Schlüsseln von
Google, die er ohne Angaben zu dir bei Google abruft, und speichert deine Kennung bei Google, deinen Namen und deine
E-Mail-Adresse, wenn Google sie bestätigt hat – das Profilbild nicht. Gibt es zu dieser Adresse schon ein Konto mit
Passwort, legt der Server kein zweites an: Dann fragt FoodTracker einmal nach dem Passwort und verknüpft deine Kennung
bei Google mit diesem Konto – oder legt auf deinen ausdrücklichen Wunsch ein eigenes an. Die Verknüpfung steht in
„Meine Daten exportieren“ und endet mit dem Konto. Google führt FoodTracker danach in deinem Google-Konto unter den
verknüpften Apps; trennst du die Verknüpfung dort, bleibt dein Konto bei FoodTracker bestehen.

Rechtsgrundlage für das Laden des Anmeldefensters ist deine Einwilligung, die du mit dem Tippen auf „Mit Google
anmelden“ gibst – was dabei passiert, steht direkt unter dem Knopf (Art. 6 Abs. 1 lit. a DSGVO). Für dieses Laden sind
Google und ich gemeinsam verantwortlich (Art. 26 DSGVO, vgl. EuGH C-40/17 „Fashion ID“): Ich entscheide, dass
FoodTracker das Fenster lädt; was Google mit den Daten weiter macht, verantwortet Google allein. Deine Rechte kannst du
bei mir (Abschnitt 1) und bei Google geltend machen. Für die Anmeldung selbst und für das, was der Server danach
speichert, ist die Rechtsgrundlage die Bereitstellung der von dir gewählten Anmeldung (Art. 6 Abs. 1 lit. b DSGVO).

> **Für Benjamin:** Das Skript von Google lädt die App bewusst erst nach dem Tippen auf ihren eigenen Knopf – wie bei
> den selbst ausgelieferten Rezeptfotos erfährt Google vorher nichts. Unter dem Knopf steht seit 11.12.2026: „Erst wenn
> du tippst, lädt die App das Anmeldefenster von Google. Google erfährt dabei deine IP-Adresse.“ mit Link zur
> Datenschutzerklärung (in allen fünf Sprachen) – das ist die Information vor der Einwilligung durch das Tippen (deine
> Antwort 6 vom 10.12.2026). Art. 26 verlangt eigentlich eine Vereinbarung der gemeinsam Verantwortlichen; eine solche
> für „Mit Google anmelden“ hat die Nachtschicht bei Google nicht gefunden (nur Bedingungen für Werbung und Messung) –
> der Absatz oben macht die Verteilung der Verantwortung deshalb selbst transparent. Einrichten:
> [`../GOOGLE-ANMELDUNG.md`](../GOOGLE-ANMELDUNG.md). Die Angaben zu Google stammen von deren Seiten (abgerufen am
> 09.12.2026, Quellen in [`README.md`](README.md)).

### B3. KI-Funktionen

> **Für Benjamin, vor dem Veröffentlichen löschen:** Einleitung und Absatz nach der Tabelle hängen von der KI des
> Servers ab – in der App `BETRIEB.ki` in `app/src/legal/angaben.ts` („claude“, „ollama“, „ollama-laptop“ oder
> „keine“). Angaben zu Anthropic laut dessen Seiten, abgerufen am 27.11.2026 (Quellen im [README](README.md)).

[[ENTSCHEIDUNG: Eine Einleitung und den passenden Absatz nach der Tabelle wählen, die anderen löschen.]]

- **Claude:** „Diese Funktionen schicken Daten über den Server an Claude, ein KI-Modell von Anthropic:“
- **Ollama auf dem Server-Rechner** (bei Weg a der Laptop): „Diese Funktionen schicken Daten an ein KI-Modell
  (Ollama), das auf demselben Rechner läuft wie der Server (B1):“
- **KI vom Laptop** (nur Weg b): „Diese Funktionen schicken Daten über den Server und Cloudflare Tunnel (B1) an ein
  KI-Modell (Ollama) auf meinem eigenen Rechner:“
- **Ohne KI:** statt des ganzen Abschnitts „Dieser Server bietet keine KI-Funktionen an: Mahlzeit und Kassenbon
  erkennen, Rezepte importieren, übersetzen, „Text mit KI verbessern“ und Wünsche im Plan melden dann, dass keine KI
  eingerichtet ist, und FoodTracker schickt dafür nichts an eine KI. Vor der ersten Nutzung einer dieser Funktionen
  fragt FoodTracker trotzdem nach deiner Einwilligung in die KI-Funktionen; stimmst du zu, speichert der Server nur
  deine Antwort zum Nachweis, wie in B5 beschrieben (Art: KI-Funktionen).“

| Funktion | Was übermittelt wird |
|---|---|
| Mahlzeit fotografieren | das Foto und die Sprache |
| Kassenbon fotografieren | das Foto und die Sprache |
| Rezept aus TikTok, Instagram oder YouTube übernehmen | Titel und Beschreibung des Beitrags, Vorschaubild und – wenn du ein Video auswählst – Standbilder daraus und das Gesprochene als Text |
| Rezept übersetzen | Name, Schritte und Gewürze des Rezepts, Zielsprache |
| „Text mit KI verbessern“ | Name, Zutaten mit Mengen, Schritte, Kochzeit und was du am Rezept bemängelst |
| Monatsplan mit Wünschen | nur der Text, den du ins Wunschfeld schreibst, und die Sprache |

**Nur bei Claude:** Vertragspartner ist die Anthropic Ireland, Limited, 6th Floor, South Bank House, Barrow Street,
Dublin 4, D04 TR29, Irland (laut den Commercial Terms von Anthropic für Kund:innen im Europäischen Wirtschaftsraum,
Stand 17. Juni 2025). Sie verarbeitet die Daten als Auftragsverarbeiter nach dem
[Auftragsverarbeitungsvertrag von Anthropic](https://www.anthropic.com/legal/data-processing-addendum) (Stand
24. Februar 2025), der Teil dieser Bedingungen ist, und darf sie laut den Bedingungen nicht zum Training ihrer Modelle
verwenden. Dabei können Daten auch in den USA verarbeitet werden (bei Unterauftragsverarbeitern von Anthropic);
dafür sieht der Vertrag die Standardvertragsklauseln der EU-Kommission vor. Laut Anthropic (Stand 1. Juli 2026) werden
Eingaben und Ausgaben über die API nach spätestens 30 Tagen gelöscht – außer z. B. bei Verstößen gegen die
Nutzungsrichtlinien oder wenn das Gesetz eine längere Speicherung verlangt. Fotos für die Erkennung speichert der
Server nicht.

**Nur bei Ollama auf dem Server-Rechner:** Die Daten gehen dafür an keinen KI-Anbieter. Fotos für die Erkennung
speichert der Server nicht.

**Nur bei KI vom Laptop:** Cloudflare leitet diese Anfragen samt Inhalt weiter (B1); an einen KI-Anbieter gehen die
Daten nicht. Fotos für die Erkennung speichert der Server nicht.

Damit dieselbe Anfrage nicht zweimal an die KI geht, hält der Server die Antwort der KI auf ein Foto, einen Kassenbon,
einen Rezept-Import, eine Übersetzung oder „Text mit KI verbessern“ bis zu 24 Stunden im Arbeitsspeicher bereit, nicht
in der Datenbank. Er legt sie nur unter einer Prüfsumme der Anfrage ab; die Anfrage selbst (etwa das Foto), Konto,
Geräte-Kennung und IP-Adresse speichert er dazu nicht. Schickt in dieser Zeit jemand genau dieselbe Anfrage – etwa du
selbst nach einem Verbindungsabbruch oder jemand anderes, der dasselbe Rezept in dieselbe Sprache übersetzt –,
antwortet der Server damit, ohne die KI erneut zu fragen. Wünsche im Plan sind davon ausgenommen.

> **Für Benjamin, vor dem Veröffentlichen löschen:** Zwischenspeicher seit 04.12.2026 (`server/src/ai/cache.ts`,
> Backlog-Punkt 9, Teil 2). Wer `AI_CACHE_HOURS` ändert, passt die 24 Stunden hier und in `app/src/legal/texte.ts` an;
> mit `AI_CACHE_HOURS=0` fällt der Absatz weg.

**Nur bei Claude:** Damit die Kosten bei Anthropic begrenzt bleiben, gibt es einen Monatsdeckel: Der Server zählt je
Kalendermonat, wie viele Anfragen an Claude gingen und was sie ungefähr gekostet haben – für alle zusammen und je
Konto. Anfragen ohne Konto zählt er gemeinsam, ohne Geräte-Kennung oder IP-Adresse. Ist eine Obergrenze erreicht, gehen
die KI-Funktionen erst im nächsten Monat wieder. Die Zählung je Konto (und die gemeinsame ohne Konto) löscht der Server
nach dem Ende des Folgemonats, mit deinem Konto sofort; die Zählung deines Kontos steht auch in „Meine Daten
exportieren“. Rechtsgrundlage: mein berechtigtes Interesse, die Kosten dieses kostenlosen Angebots zu begrenzen
(Art. 6 Abs. 1 lit. f DSGVO).

> **Für Benjamin, vor dem Veröffentlichen löschen:** Monatsdeckel seit 05.12.2026 (`server/src/ai/budget.ts`,
> Backlog-Punkt 9, Teil 3; `AI_BUDGET_USD_PER_MONTH`, `AI_BUDGET_USD_PER_ACCOUNT`). In der Datenbank (Tabelle `ai_spend`)
> steht je Monat ein Betrag mit der Zahl der Anfragen: für alle zusammen (bleibt, betrifft niemanden persönlich), für
> alle ohne Konto zusammen und je Konto (gelöscht nach dem Ende des Folgemonats bzw. mit dem Konto). Was an wen geht,
> ändert sich nicht – deshalb keine neue Einwilligung. Mit Ollama zählt nichts, der Absatz fällt weg.

> Anthropic nennt in Datenschutzerklärung und Auftragsverarbeitungsvertrag für die USA nur Standardvertragsklauseln,
> kein EU-U.S. Data Privacy Framework (auf dessen Liste steht Anthropic laut einem Blogbeitrag vom 18.11.2026 nicht –
> von der Nachtschicht nicht selbst nachgesehen). Die Commercial Terms sagen außerdem: „Services under these Terms are
> not for consumer use“ – du nutzt die API als Anbieter von FoodTracker, nicht als Verbraucher.

Rechtsgrundlage: deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Schreibst du Gesundheitsangaben in ein Wunschfeld
oder zeigt ein Foto solche, gilt zusätzlich Art. 9 Abs. 2 lit. a DSGVO (ausdrückliche Einwilligung). FoodTracker fragt
vor der ersten Nutzung einer KI-Funktion danach und schickt ohne deine Zustimmung nichts an die KI; ändert sich, was an
wen geht, fragt FoodTracker erneut. Bist du angemeldet, gilt deine Antwort für dein Konto – auf deinen anderen Geräten
fragt FoodTracker dann nicht noch einmal, und wer sich mit einem anderen Konto anmeldet, wird selbst gefragt. Ohne Konto
gilt sie für dieses Gerät; meldest du dich an, kommt sie wie in B2 beschrieben in dein Konto. Im Profil unter
„KI-Funktionen“ kannst du die Einwilligung mit „Erlaubnis widerrufen“ jederzeit mit Wirkung für die Zukunft widerrufen,
mit Konto für alle deine Geräte; vor der nächsten KI-Funktion fragt FoodTracker dann wieder. Deine Zustimmung und jeden
Widerruf weist der Server nach, wie in B5 beschrieben (Art: KI-Funktionen). Zum Alter siehe Abschnitt „Mindestalter“.

> **Für Benjamin, vor dem Veröffentlichen löschen:** Die App merkt sich die Einwilligung (Fassung und Zeitpunkt) je
> Konto bzw. Gerät und nennt dem Server bei jeder KI-Anfrage die Fassung (Header `X-AI-Consent`); ohne lehnt der Server
> ab (`server/src/ai/consent.ts`). Ändert sich wesentlich, was an wen geht, die Fassung in `app/src/lib/aiConsent.ts` und
> im Server erhöhen – dann fragt die App neu. Fassung 2 seit 27.11.2026: Der Dialog nennt „KI vom Laptop“ (ein Modell
> auf einem Rechner des Betreibers, den der Server über Cloudflare erreicht) als dritte Möglichkeit neben Claude und
> einem Modell auf dem Server. Fassung 3 seit 04.12.2026: Der Dialog nennt beim Rezept-Import das Video mit Ton,
> Standbilder, die Spracherkennung (Whisper) und das Löschen gleich nach der Auswertung; der Server verlangt Fassung 3
> nur für das Hochladen eines Videos. Seit 17.12.2026 (Backlog V0.2 Teil 4) weist der Server Zustimmung und Widerruf
> nach (`PUT`/`DELETE /api/consents/ai`, Tabelle `consent_events`); eine ältere Zustimmung, die nur auf dem Gerät lag,
> trägt die App einmal nachträglich ein. Ob eine KI-Anfrage gesendet werden darf, entscheidet der Server weiter nur nach
> dem Header – ein Abgleich mit dem gespeicherten Nachweis wie bei Tagebuch und Abgleich ist nicht nötig, weil der Server
> zur KI nichts speichert, was ein Widerruf löschen müsste.

Für den Rezept-Import ruft der Server mit dem Link, den du eingibst, öffentliche Angaben zum Beitrag (Titel,
Beschreibung, Vorschaubild) bei der jeweiligen Plattform ab: bei TikTok (tiktok.com), bei Instagram (instagram.com bzw.
über die Schnittstelle von Meta, graph.facebook.com) oder bei YouTube von Google (youtube.com, ytimg.com bzw. über die
YouTube Data API, googleapis.com). Deine IP-Adresse erfahren diese Dienste dabei nicht, die Anfrage stellt der Server.

Wählst du beim Rezept-Import ein Video aus, lädt FoodTracker es auf den Server (ältere Server bekommen nur einige Bilder
daraus). Der Server legt es nur für die Auswertung in einer temporären Datei ab, zieht Standbilder und den Ton heraus und
lässt das Gesprochene – falls eingerichtet – von einer Spracherkennung (Whisper) in Text umwandeln, die auf dem
Server-Rechner bzw. einem Rechner des Betreibers läuft. An die KI gehen die Standbilder, dieser Text, die Beschreibung
und die Sprache, nicht das Video selbst. Video, Ton und Standbilder löscht der Server gleich nach der Auswertung, das
fertige Rezept hält er höchstens 30 Minuten zum Abholen bereit.

> **Für Benjamin, vor dem Veröffentlichen löschen:** Der Absatz gilt für whisper.cpp auf dem Laptop (Weg a) bzw. ohne
> Spracherkennung (Weg b, dort gibt es keine). Nutzt du eine Spracherkennung bei einem Anbieter (z. B. die
> kostenpflichtige Schnittstelle von OpenAI über `WHISPER_API_KEY`), braucht es einen eigenen Absatz mit diesem
> Empfänger.

### B4. Community, Fotos, Bewertungen und Meldungen

- **Rezepte teilen:** Geteilte Rezepte sind für alle sichtbar, mit dem Namen deines Kontos. Favoriten anderer zählen
  als „Likes“ (gespeichert wird die Geräte-Kennung bzw. das Konto).
- **Fotos:** Öffentliche Fotos (verkleinert) erscheinen mit dem Namen deines Kontos in der Galerie des Rezepts und
  können bewertet werden; das bestbewertete Foto sehen alle als Rezeptbild. Der Server speichert sie als Bilddateien,
  ebenso das Foto eines geteilten Rezepts. Fotos mit „Nur ich“ bleiben auf deinem Gerät.
- **Sterne für Rezepte** werden je Gerät bzw. Konto gespeichert und nur als Durchschnitt angezeigt.
- **„Problem melden“:** gespeichert werden Rezept, Grund, deine Notiz und die Geräte-Kennung bzw. das Konto.
- Admins können Fotos, geteilte Rezepte und Meldungen sehen und löschen sowie Konten sperren.

Rezepte teilen und öffentliche Fotos gehen nur mit Konto (B2): So kannst du sie von jedem deiner Geräte aus wieder
löschen, und bei Missbrauch kann ein Admin das Konto sperren. Was ein Gerät früher ohne Konto geteilt hat, bleibt, bis
du es löschst, und gehört deinem Konto, sobald du dich auf diesem Gerät anmeldest (B2).

Du kannst eigene Fotos und geteilte Rezepte selbst löschen; der Server löscht dabei auch die Bilddateien. Deine Sterne
für ein Rezept oder ein Foto nimmst du mit „Bewertung zurücknehmen“ zurück, einen Favoriten mit einem weiteren Tipp auf
„♥ Favorit“. Ohne Konto geht das nur auf dem Gerät bzw. im Browser, von dem sie stammen (Geräte-Kennung, B1).

Rechtsgrundlage: Bereitstellung der gewünschten Funktion (Art. 6 Abs. 1 lit. b DSGVO), bei Meldungen und Moderation
mein berechtigtes Interesse an richtigen Rezepten und an einer Community ohne Missbrauch (Art. 6 Abs. 1 lit. f
DSGVO). Speicherdauer: Fotos, geteilte Rezepte, Favoriten und Sterne, bis du sie oder dein Konto löschst (B2);
Meldungen höchstens 12 Monate – dann löscht der Server sie von selbst, ein Admin kann sie vorher als erledigt löschen.

### B5. Sicherung der Ernährungshistorie

Wenn du zustimmst, sichert FoodTracker dein Tagebuch automatisch auf dem Server: Tag und Uhrzeit, Name des Gerichts,
Kalorien, Eiweiß, Kohlenhydrate und Fett, bei Gläsern Wasser, die du auf „Heute“ einträgst, die Menge, beim Gewicht,
das du im Profil einträgst, den Wert in kg (nur mit Konto, siehe unten), woher der Eintrag stammt (Foto, Plan, von Hand,
Wasser, Gewicht) und wann er zuletzt geändert wurde. FoodTracker fragt dich danach nach deinem ersten Eintrag auf „Heute“; im Profil unter 💾 Sicherung kannst du sie
auch selbst einschalten. Erst nach „Ja, sichern“ geht dein Tagebuch auf den Server. Ohne deine Zustimmung bleibt dein
Tagebuch auf deinem Gerät. Bist du angemeldet, gehört die Sicherung zu deinem Konto – so kommt deine Historie auf einem
neuen Gerät oder nach dem Löschen der Browserdaten zurück –, sonst zur zufälligen Geräte-Kennung aus Abschnitt 2.
Meldest du dich an, wandert die Sicherung der Geräte-Kennung in dein Konto, wenn danach dort deine Einwilligung gilt (es
zählt deine letzte Antwort, auf dem Gerät oder im Konto); sonst löscht der Server sie; auf deinem Gerät bleibt dein
Tagebuch (B2). Löschst du einen Eintrag, löscht FoodTracker ihn auch auf dem Server; dort bleibt nur eine Löschmarke (Kennung des Eintrags und Zeitpunkt, ohne Inhalt),
damit er von deinen anderen Geräten nicht zurückkommt.

Dein Gewicht ist ein Gesundheitsdatum: Der Server nimmt es nur an, wenn du angemeldet bist und der Fassung dieses Texts
zugestimmt hast, die es nennt (seit 1. Jänner 2027). Ohne Konto bleibt es auf deinem Gerät, auch wenn dein übriges
Tagebuch gesichert wird. Ändert sich wesentlich, was gesichert wird, fragt FoodTracker dich neu; bis zu deiner Antwort
pausiert die Sicherung, und „Nein, nur auf diesem Gerät“ schaltet sie dann aus – der Server löscht sie wie beim
Ausschalten.

Im Profil unter 💾 Sicherung schaltest du die Sicherung mit „Sicherung ausschalten“ jederzeit aus und widerrufst damit
deine Einwilligung; der Server löscht sie dann – mit Konto für alle deine Geräte, auch was ein anderes Gerät gerade
noch hochlädt. Mit Konto behält er nur eine Zahl ohne Inhalt – den Zählerstand des Abgleichs –, damit deine anderen
Geräte nach erneutem Einschalten von vorn abgleichen; sie geht mit dem Konto (B2). Auf dem Gerät bleibt dein Tagebuch
dabei erhalten. Nach „Konto löschen“ bleibt die Sicherung aus, bis du sie wieder einschaltest.

> **Für Benjamin:** Was und wie viel jemand isst, kann Rückschlüsse auf die Gesundheit zulassen (etwa bei einer Diät
> oder Erkrankung) und dann als Gesundheitsdatum nach Art. 9 DSGVO gelten. Entschieden am 10.12.2026 (Antworten 1 und
> 2): die Sicherung erst nach deiner ausdrücklichen Einwilligung starten, im Profil abschaltbar, und automatisch
> löschen, wenn 12 Monate keine Anfrage dieses Geräts kam. Seit 11.12.2026 fragt die App vorher (Backlog V0.2 Teil 2);
> wer schon vorher mit einem Server sicherte, wird ebenfalls gefragt – diese ältere Sicherung bleibt auf dem Server,
> bis die Person antwortet, und „Nein“ löscht sie dort. Seit V0.2 Teil 2b (11.12.2026) nimmt auch der Server ohne
> Einwilligung keine Sicherung mehr an (403 `consent_required`, die App fragt dann neu), und beim Anmelden löscht er
> eine ältere Sicherung des Geräts, wenn im Konto danach keine Einwilligung gilt. Seit V0.2 Teil 3a (12.12.2026) behält
> er beim Ausschalten mit Konto den Zählerstand (eine Zahl je Art, ohne Inhalt) als Grenze: Ein anderes Gerät des
> Kontos, das vorher abgeglichen hat, gleicht nach erneutem Einschalten von vorn ab, statt nur einen Teil zu bekommen.
> Seit 01.01.2027 (Backlog V5.6) gehört auch das Gewicht zum Tagebuch: als Gesundheitsdatum auf dem Server nur mit Konto
> und der Einwilligung in Fassung 2 (sie nennt Wasser und Gewicht; der Server prüft beides selbst). Wer Fassung 1
> zugestimmt hatte, fragt die App einmal neu; bis zur Antwort pausiert die Sicherung.

Rechtsgrundlage: deine ausdrückliche Einwilligung (Art. 6 Abs. 1 lit. a und Art. 9 Abs. 2 lit. a DSGVO), denn was du
isst und wiegst, kann etwas über deine Gesundheit verraten. Der Widerruf gilt für die Zukunft; was bis dahin geschah, bleibt
rechtmäßig (Art. 7 Abs. 3 DSGVO). Damit ich deine Einwilligung nachweisen kann (Art. 7 Abs. 1 DSGVO), speichert der
Server zu jeder Zustimmung und jedem Widerruf die Art (hier: Sicherung des Tagebuchs), die Fassung des Texts, dem du
zugestimmt hast, und den Zeitpunkt – zu deinem Konto bzw. zur Geräte-Kennung, ohne Inhalte und ohne IP-Adresse, je Art
höchstens die letzten 50. Er löscht sie mit dem Konto (B2), ohne Konto wie die Sicherung nach 12 Monaten ohne Anfrage
von diesem Gerät; „Meine Daten exportieren“ enthält sie.

Speicherdauer: bis du die Sicherung ausschaltest – mit Konto spätestens, bis du dein Konto löschst (B2); ohne Konto
auch, wenn 12 Monate lang keine Anfrage von diesem Gerät kam: Dann löscht der Server sie samt Löschmarken von selbst.
Dafür speichert er zu jeder Geräte-Kennung mit Sicherung oder Einwilligung den Tag der letzten Anfrage (ohne Uhrzeit)
und löscht ihn zusammen mit ihr.

Unabhängig vom Server kannst du deine Historie im Profil jederzeit als Datei speichern und wieder importieren
(Abschnitt 2).

### B6. Plan, Einkaufsliste, Vorrat, eigene Rezepte, Fotos und Essgewohnheiten (mit Konto)

Bist du angemeldet und stimmst du zu, gleicht FoodTracker diese Daten zwischen deinen Geräten ab, damit du überall
denselben Stand hast:
deine Antworten aus dem Fragebogen (Abschnitt 2, auch Unverträglichkeiten und Körperdaten), Sprache, Region und
Anzeigename, den Monatsplan mit den Rezepten, die nur darin vorkommen, was du darin als gegessen, eingekauft und in den
Vorrat gebucht abgehakt hast, deinen Vorrat (Zutat, Einkaufstag, Menge), deine eigenen und importierten Rezepte samt
Foto (und ob du sie in der Community geteilt hast), deine Favoriten (bei Community-Rezepten mit der gespeicherten Kopie),
die Rezepttexte, die die KI für dich übersetzt oder verbessert hat, deine eigenen Fotos aus der Galerie eines Rezepts
(zu welchem Rezept, wann aufgenommen, ob öffentlich), den Verlauf vergangener Plan-Tage (je Tag und Mahlzeit Rezept,
Portionen, Kalorien und ob du es gegessen hast) und die Zeilen „Zusätzlich“ deiner Einkaufsliste (je Zutat, welche
Rezepte wie viel davon brauchen, ob abgehakt und wann hinzugefügt). Der Server speichert sie zu deinem Konto, je Eintrag
mit dem Zeitpunkt der letzten Änderung; Gelöschtes bleibt als Löschmarke ohne Inhalt, damit es von anderen Geräten nicht
zurückkommt – auch eine Zeile „Zusätzlich“, die du in den Vorrat gebucht oder entfernt hast.
Häkchen eines abgelösten Plans löscht er; was an dessen vergangenen Tagen geplant und gegessen war, bleibt im Verlauf.
Ohne Konto bleiben diese Daten auf deinem Gerät.

Fotos eigener Rezepte und Fotos aus der Galerie, die du mit „Nur ich“ gespeichert hast, legt der Server als Bilddatei zu
deinem Konto ab, nicht in der Datenbank. Abrufbar sind sie über eine zufällige, nicht erratbare Adresse, die nur deine
Geräte bekommen; löschst du das Rezept bzw. das Foto oder ersetzt es, löscht der Server die Datei. Auf dem Gerät, auf dem
du das Foto aufgenommen hast, bleibt es zusätzlich gespeichert. Von öffentlichen Fotos merkt sich der Server nur, welches
Foto der Galerie (B4) deines ist; das Foto selbst liegt dort einmal.

> **Für Benjamin:** „Nicht erratbar“ heißt eine zufällige UUID (122 Bit) im Pfad `/api/images/<UUID>.jpg`. Wer den
> Pfad kennt, bekommt das Bild ohne Anmeldung – wie bei den Fotos der Galerie. Der Server schickt die Pfade eigener Fotos
> nur an das Konto selbst und bittet, sie unterwegs nicht zwischenzuspeichern („Cache-Control: private“).

Den Abgleich beginnt FoodTracker erst, wenn du zustimmst: Nach der Anmeldung fragt FoodTracker dich danach, im Profil
unter 💾 Sicherung kannst du ihn auch selbst einschalten. Erst nach „Ja, abgleichen“ gehen diese Daten auf den Server;
ohne deine Zustimmung bleiben sie auf deinem Gerät. Deine Antwort gilt für dein Konto – auf deinen anderen Geräten
fragt FoodTracker dann nicht noch einmal.

Im Profil unter 💾 Sicherung schaltest du den Abgleich mit „Abgleich ausschalten“ jederzeit aus und widerrufst damit
deine Einwilligung; der Server löscht dann alles, was er davon zu deinem Konto gespeichert hat, samt der Bilddateien –
für alle deine Geräte, auch was ein anderes Gerät gerade noch hochlädt; danach nimmt er von keinem deiner Geräte mehr
etwas an, bis du wieder zustimmst. Er behält je Art nur eine Zahl ohne Inhalt – den Zählerstand des Abgleichs –, damit
deine anderen Geräte nach erneutem Einschalten von vorn abgleichen; sie geht mit dem Konto (B2). Auf deinen Geräten
bleibt alles erhalten.

Rechtsgrundlage: deine ausdrückliche Einwilligung (Art. 6 Abs. 1 lit. a und Art. 9 Abs. 2 lit. a DSGVO), denn
Unverträglichkeiten und Körperdaten sind Gesundheitsdaten. Der Widerruf gilt für die Zukunft; was bis dahin geschah,
bleibt rechtmäßig (Art. 7 Abs. 3 DSGVO). Deine Zustimmung und jeden Widerruf weist der Server nach, wie in B5
beschrieben (Art: Abgleich mit dem Konto); er löscht diese Angaben mit dem Konto. Speicherdauer: bis du den Abgleich
ausschaltest, spätestens bis du dein Konto löschst; „Meine Daten exportieren“ enthält diese Daten (B2).

### B7. Kontaktformular

Mit Server schickt „✉️ Kontakt“ deine Nachricht an den Server: das Thema, die Nachricht, freiwillig deinen Namen und
eine E-Mail-Adresse für die Antwort, dazu die Sprache der App und ob du FoodTracker auf iOS, Android oder im Browser
nutzt; bist du angemeldet, auch dein Konto. Deine Geräte-Kennung und deine IP-Adresse speichert der Server dazu nicht –
gegen massenhafte Nachrichten zählt er sie nur kurz im Arbeitsspeicher (B1).

Der Server leitet die Nachricht per E-Mail an mich weiter und löscht sie danach auf dem Server. Klappt die Weiterleitung
nicht, liegt sie dort, bis ich sie im Admin-Bereich gelesen und erledigt habe, höchstens 180 Tage. Mit Konto gehört die
Nachricht zu deinem Konto: „Meine Daten exportieren“ enthält sie, „Konto löschen“ löscht sie mit (B2).

Rechtsgrundlage: wie bei E-Mails (Abschnitt 1).

E-Mails – die weitergeleiteten Nachrichten und die Codes für „Passwort vergessen?“ (B2) – verschickt der Server über den
Mail-Dienst der Brevo SAS (früher Sendinblue), Paris, Frankreich. Brevo erhält dafür die Empfängeradresse und den Inhalt
der E-Mail (bei einer Nachricht alles aus dem ersten Absatz) und verarbeitet beides in meinem Auftrag nach seinem
[Auftragsverarbeitungsvertrag](https://www.brevo.com/legal/termsofuse/#appendix-3-data-processing-agreement-dpa)
(Anhang 3 seiner Nutzungsbedingungen, Fassung vom 1. Oktober 2025). Laut diesem Vertrag liegen die Daten auf Servern in
Frankreich und Belgien; verarbeiten Brevo oder seine Unterauftragsverarbeiter sie außerhalb des EWR, gelten die
Standardvertragsklauseln der EU-Kommission, für die USA kann sich Brevo auch auf das EU-U.S. Data Privacy Framework
stützen.

> **Für Benjamin:** Angaben laut den [Nutzungsbedingungen von Brevo](https://www.brevo.com/legal/termsofuse/)
> (Fassung vom 1. Oktober 2025, abgerufen am 11.12.2026): Vertragspartner ist „Brevo“, eine SAS mit Sitz in Paris – in
> deiner Antwort stand noch der frühere Name Sendinblue SAS. Der Auftragsverarbeitungsvertrag ist Anhang 3 und Teil der
> Bedingungen (Brevo als Auftragsverarbeiter), Anhang 2 nennt die Serverstandorte (z. B. OVH in Frankreich, Google Cloud
> in Belgien). Ohne Mail-Dienst (`BETRIEB.mail` leer) steht hier wieder der Platzhalter.

### B8. Haushalt (mit Konto)

Mit einem Konto kannst du unter 👤 Profil → 🏠 Haushalt einen Haushalt anlegen oder einem beitreten. Im Haushalt teilt
ihr den Monatsplan samt Einkaufsliste und allem, was darin abgehakt ist, den Vorrat und die Zeilen „Zusätzlich“: Der
Server speichert sie dann beim Haushalt statt bei deinem Konto, und alle Mitglieder können sie sehen und ändern. Nutzt
der gemeinsame Plan eigene oder importierte Rezepte, fahren sie ohne Foto im Plan mit, damit alle Mitglieder sie öffnen,
kochen und dafür einkaufen können. Tagebuch, Gewicht und Essgewohnheiten bleiben bei deinem Konto, ebenso deine übrigen
Daten aus B6. Die Mitglieder sehen voneinander den Namen des Kontos, die Rolle (Verwaltung oder Mitglied) und seit wann
jemand dabei ist – keine E-Mail-Adressen.

Einladen kann, wer den Haushalt verwaltet: Der Server erzeugt dafür einen zufälligen Code, der 7 Tage und für eine
Person gilt, und speichert davon nur eine Prüfsumme, dazu wann die Einladung erstellt wurde und bis wann sie gilt. Den
Code und einen Link zum Beitreten teilt die Verwaltung selbst, etwa über das Teilen-Menü des Handys – über welchen Dienst
die Einladung geht, entscheidet sie. Der Link enthält nur den Code. Eine Einladung endet, sobald jemand damit beitritt,
die Verwaltung sie zurückzieht oder ein Mitglied entfernt, spätestens nach 7 Tagen; abgelaufene Einladungen löscht der
Server, wenn im Haushalt neu eingeladen wird oder der Haushalt endet.

Beim Anlegen kommen dein Plan mit Einkaufsliste, dein Vorrat und deine Zeilen „Zusätzlich“ in den Haushalt. Beim
Beitreten wählst du: Mit „Mitnehmen“ kommen sie dazu – der neuere Plan gilt, Vorrat und „Zusätzlich“ werden
zusammengeführt. Mit „Ersetzen“ übernimmst du die des Haushalts, und dann löscht der Server deine bisherigen. Bei deinem
Konto bleibt davon in beiden Fällen nichts zurück, solange du im Haushalt bist.

Verlässt du den Haushalt oder entfernt dich die Verwaltung, bekommst du eine Kopie des gemeinsamen Stands in dein Konto;
was du beigetragen hast, bleibt für die anderen im Haushalt. Wer verwaltet, kann Mitglieder entfernen und die
Verwaltung übergeben; geht diese Person selbst, übernimmt, wer am längsten dabei ist. Schaltest du mit „Abgleich ausschalten“ den Abgleich
aus (B6) oder löschst du mit „Konto löschen“ dein Konto (B2), verlässt du den Haushalt ebenfalls – dann ohne Kopie; was
du beigetragen hast, bleibt auch dann beim Haushalt. Geht das letzte Mitglied, löscht der Server den Haushalt samt seinen
Daten und offenen Einladungen.

Rechtsgrundlage: Bereitstellung des Haushalts, den du anlegst oder dem du beitrittst (Art. 6 Abs. 1 lit. b DSGVO). Weil
Plan, Einkaufsliste und Vorrat über den Abgleich laufen, geht das nur mit deiner Einwilligung darin (B6): Ohne sie legt
der Server keinen Haushalt an und nimmt kein Beitreten an, und ein Widerruf nimmt dich aus dem Haushalt. Mit wem du
teilst, entscheidest du selbst; ein Plan, der auf Unverträglichkeiten oder deine Ernährungsweise Rücksicht nimmt, kann den
anderen Mitgliedern etwas darüber verraten.

Speicherdauer: deine Mitgliedschaft (Haushalt, Rolle, seit wann), bis du gehst, entfernt wirst oder dein Konto löschst;
der gemeinsame Stand, bis das letzte Mitglied geht. „Meine Daten exportieren“ enthält deine Mitgliedschaft, die Zahl der
Mitglieder und den gemeinsamen Stand – nicht die Konten der anderen.

> **Für Benjamin:** Seit 02.01.2027 (Backlog V5.8 Teil 3b). Rechtsgrundlage wie beim Konto (B2) die Bereitstellung des
> gewünschten Haushalts; die ausdrückliche Einwilligung in den Abgleich (B6) bleibt Voraussetzung, eine neue Fassung
> davon braucht es nicht (vorläufige Entscheidung aus Teil 3a: geteilt wird erst, wenn man selbst anlegt oder beitritt,
> und die Karte sagt vorher, was die anderen sehen). Gesundheitsangaben aus dem Fragebogen teilt der Haushalt nicht.
> „Der Name des Kontos“ ist der Name aus der Registrierung, nicht der Anzeigename unter 🙋 Du (Idee „Haushalt zeigt den
> Namen des Kontos“ in `BACKLOG.md`). Bis V5.8 Teil 4 gleicht die App Plan, Einkaufsliste und Vorrat von Mitgliedern
> noch nicht mit dem Haushalt ab; der Server legt sie beim Anlegen und Beitreten aber schon dort ab.

---

## 6. Deine Rechte

Du hast das Recht auf Auskunft (Art. 15 DSGVO), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung der
Verarbeitung (Art. 18), Datenübertragbarkeit (Art. 20) und Widerspruch gegen Verarbeitungen auf Grundlage
berechtigter Interessen (Art. 21). Eine Einwilligung kannst du jederzeit mit Wirkung für die Zukunft widerrufen
(Art. 7 Abs. 3). Schreib dafür an die E-Mail-Adresse in Abschnitt 1. Daten, die nur auf deinem Gerät liegen
(Abschnitt 2), kann ich nicht einsehen – die löschst du selbst.

Du kannst dich bei der Datenschutzbehörde beschweren:
Österreichische Datenschutzbehörde, Barichgasse 40–42, 1030 Wien, Telefon +43 1 521 52 25 69,
E-Mail dsb@dsb.gv.at, https://www.dsb.gv.at

## 7. Mindestalter

> **Für Benjamin, vor dem Veröffentlichen löschen:** Erscheint nur mit Server (wie Teil B). Entschieden am 24.11.2026:
> kein Mindestalter, aber der Hinweis zur Zustimmung eines Elternteils ([`README.md`](README.md), Entscheidung 3).

FoodTracker hat kein Mindestalter und fragt nicht nach deinem Alter – auch Konto und KI-Funktionen stehen allen offen.
Bist du unter 14, brauchst du für ein Konto und die KI-Funktionen die Zustimmung eines Elternteils; für
Gesundheitsangaben wie Allergien oder dein Ernährungstagebuch gilt das bis 18 (§ 4 Abs. 4 DSG, Art. 8 und 9 DSGVO).
Darauf weist FoodTracker bei der Registrierung und vor der ersten Nutzung der KI-Funktionen hin.

## 8. Änderungen

Ändert sich FoodTracker – etwa wenn die Funktionen aus Teil B starten –, passe ich diese Datenschutzerklärung an. Es
gilt die jeweils hier veröffentlichte Fassung.
