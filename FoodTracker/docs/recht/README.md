# Rechtstexte – Entwürfe

Stand: 24.11.2026 (Backlog-Punkt 7), Teil B zuletzt am 18.12.2026 fertiggestellt (Schluss von V0.2: kein Platzhalter
mehr, im Impressum das Kontaktformular statt der Telefonnummer); davor am 11.12.2026 Weg b ohne KI nach deinen Antworten
vom 10.12.2026 (Verträge von Neon, Protokoll bei Render, Brevo als Mail-Dienst, Grundlage für „Mit Google anmelden“), am
09.12.2026 „Mit Google anmelden“ in B2 und am 27.11.2026 der Betrieb des Servers (Cloudflare, Render, Neon, Anthropic).
Entwürfe für Österreich, geschrieben von der Nachtschicht – **keine Rechtsberatung**. Vor dem Veröffentlichen ausfüllen
und am besten von jemandem mit Rechtskenntnis gegenlesen lassen.

| Datei | Inhalt |
|---|---|
| [`impressum.md`](impressum.md) | Impressum: Variante B (Angaben nach § 5 ECG und Offenlegung nach § 25 MedienG, gewählt am 24.11.2026), Variante A zum Vergleich |
| [`datenschutz.md`](datenschutz.md) | Datenschutzerklärung. Teil A gilt heute (Web-Version und App ohne Server), Teil B erst, wenn ein Server läuft |

**In der App** (seit 24.11.2026): 👤 Profil → „§ Impressum & Datenschutz“, in der Web-Version zusätzlich „Impressum“
oben rechts auf jeder Seite. Gezeigt werden Impressum Variante B und Teil A der Datenschutzerklärung (Teil B und das
Mindestalter nur, wenn die App einen Server kennt), ohne die Hinweise für dich. Die Texte stehen in
`app/src/legal/texte.ts` – Änderungen hier bitte dort nachziehen (und umgekehrt).

**Deine Angaben trägst du nur an einer Stelle ein: `app/src/legal/angaben.ts`.** Solange dort ein Platzhalter steht,
zeigt die App über den Texten „Entwurf“ mit der Liste, und `npm run web:pages` – damit auch der GitHub-Pages-Workflow
nach dem Mergen – bricht mit dieser Liste ab. So geht keine Web-Version ohne Offenlegung online.

## Platzhalter

Alles in doppelten eckigen Klammern muss vor dem Veröffentlichen ausgefüllt oder gelöscht werden. Suchen mit
`git grep -n "\[\[" -- FoodTracker/docs/recht`.

- `[[ANGABE: …]]` – deine Daten (Name, Anschrift, E-Mail …). Die Nachtschicht trägt sie bewusst nicht ein: Das Repo
  ist öffentlich, und was im Impressum steht, entscheidest du.
- `[[ENTSCHEIDUNG: …]]` – eine Variante wählen, die andere löschen.
- `[[PRÜFEN: …]]` – konnte ich nicht sicher klären oder ändert sich mit der Zeit (z. B. Angaben fremder Dienste).

## Was du ausfüllen musst

Alles in `app/src/legal/angaben.ts` (Variante B):

1. **Name** (Vor- und Nachname) – eingetragen am 24.11.2026.
2. **Volle Anschrift:** Straße, Hausnummer mit Stiege und Tür (z. B. „12/3/4“), Postleitzahl und Ort; „Österreich“
   steht schon im Text. Die WKO verlangt die „volle geografische Anschrift der tatsächlichen Niederlassung“ – bei dir
   also die Wohnadresse, solange es kein Büro gibt. Dieselbe Anschrift steht in der Datenschutzerklärung unter
   „1. Verantwortlich“ (Art. 13 DSGVO: Name und Kontaktdaten); damit ist auch die frühere Frage erledigt, ob dort der
   Wohnort genügt.
3. **E-Mail-Adresse**, die du liest (auch für Anfragen nach der DSGVO). Tipp: eine eigene Adresse nur für FoodTracker.
4. **Zweiter Kontaktweg** – laut WKO „mindestens zwei, z. B. E-Mail plus Telefon oder Web-Formular“. Eine reine
   Nummer erscheint als „Telefon: …“. Seit 04.12.2026 gibt es das Kontaktformular (👤 Profil → ✉️ Kontakt): Mit
   `zweiterKontakt: "Kontaktformular"` steht im Impressum statt der Nummer ein Link dorthin. Das Formular braucht einen
   Server – ohne Server-Adresse fehlt dann der zweite Kontaktweg (die App zeigt „Entwurf“, `npm run web:pages` bricht
   ab). Für die Web-Version auf GitHub Pages also erst mit fester Server-Adresse (`FOODTRACKER_API_URL`, Weg b aus
   `docs/SERVER-HOSTING.md`); bei Weg a ändert sich die Adresse des Quick Tunnels bei jedem Start. **Seit 18.12.2026
   eingestellt** (deine Antwort vom 08.12.2026: Nummer raus, sobald der Server eine feste Adresse hat – Render seit
   10.12.2026), zusammen mit dem letzten Platzhalter in Teil B (Schluss von V0.2). Seitdem braucht der
   Pages-Workflow die Variable `FOODTRACKER_API_URL`; ohne sie bricht er ab und sagt das.
5. Nur falls vorhanden (heute nicht): Gewerbe, Gewerbebehörde, Mitgliedschaft bei der Wirtschaftskammer,
   UID-Nummer, Firmenbuch – dann in `texte.ts` und `angaben.ts` ergänzen (Vorlage in `impressum.md`).
6. Das **Datum** („Stand“) in beiden Texten.

## Deine Entscheidungen

1. ✅ **Impressum: Variante B** (entschieden am 24.11.2026). Für jede Website gilt die Offenlegung nach § 25
   Mediengesetz (laut USP ist „jegliche Website“ ein periodisches elektronisches Medium); für eine kleine Website, die
   nur die App vorstellt, hätten Name, Wohnort und Gegenstand gereicht (§ 25 Abs. 5 MedienG, Variante A). Variante B
   ergänzt die vollen Angaben nach § 5 E-Commerce-Gesetz – nötig spätestens mit Premium, Werbung oder Spenden und
   damit schon jetzt auf der sicheren Seite. Sie macht deine Wohnadresse öffentlich.
2. ✅ **Rezeptfotos: (a) selbst ausliefern** (entschieden am 24.11.2026, umgesetzt am 04.12.2026). Die Fotos kamen
   direkt von den Servern von Wikimedia Commons und Flickr (beide USA), die dabei die IP-Adresse erfuhren. Seit
   04.12.2026 liefert FoodTracker alle 177 selbst aus (`app/assets/recipes`, auf höchstens 800 px verkleinert, mit
   Urheber:in, Lizenz und Quelle unter jedem Foto; die freien Lizenzen erlauben das mit Namensnennung, und der
   Bildnachweis im Impressum sagt, dass sie verkleinert gezeigt werden). Abschnitt 4 der Datenschutzerklärung sagt
   jetzt nur noch, dass beim Anzeigen keine Anfrage an Wikimedia oder Flickr geht; die Angaben zu beiden Diensten sind
   gestrichen. Seit 18.12.2026 lehnt der Server in Admin-Änderungen an Katalogrezepten Fotos von fremden Adressen ab
   (erlaubt sind Katalogfotos und ein eigenes Foto), damit Abschnitt 4 auch nach einer solchen Änderung stimmt (Backlog
   V0.3 Teil 4). Nicht gewählt: (b) erst nach einem Tipp laden, (c) so lassen.
3. ✅ **Mindestalter: keins** (entschieden am 24.11.2026, nachdem du die Folgen kanntest). Die App bleibt für alle
   offen, auch Konto und KI-Funktionen; keine Altersgrenze und keine Altersprüfung. In Österreich können Kinder ab 14
   selbst in Online-Dienste einwilligen (§ 4 Abs. 4 DSG laut Bird & Bird); für sensible Daten (Gesundheit, Religion)
   verlangt die herrschende Meinung auch über 14 die Zustimmung der Eltern. Deshalb weist FoodTracker bei der
   Registrierung und vor der ersten Nutzung der KI-Funktionen darauf hin, dass Kinder unter 14 – und bei
   Gesundheitsangaben Minderjährige unter 18 – nur mit Zustimmung eines Elternteils einwilligen; Abschnitt 7 der
   Datenschutzerklärung sagt dasselbe. Ohne Server zeigt die App den Abschnitt nicht (dann bekommst du keine Daten).
4. ✅ **Teil B: deine Antworten vom 10.12.2026** (im Chat per Auswahlmenü, Backlog V0.1). Die ausdrückliche
   Einwilligung vor den KI-Funktionen (Art. 9 DSGVO) fragt die App seit 26.11.2026 vor der ersten Nutzung ab (im Profil
   widerrufbar); Konto löschen gibt es seit 26.11.2026 in App und Server (Recht auf Löschung, Art. 17 DSGVO). Umgesetzt
   am 11.12.2026: Brevo als Mail-Dienst in B2 und B7 (Antwort 4), fürs Laden des Anmeldefensters von Google die
   Einwilligung durch das Tippen mit Hinweis auf die gemeinsame Verantwortung (Antwort 6, dazu der Satz unter dem Knopf),
   Neon und das Protokoll bei Render in B1 (Antwort 7), dazu die Speicherdauer der Tagebuch-Sicherung in B5 (Antwort 2:
   mit Konto bis zum Löschen des Kontos, ohne Konto bis „Sicherung auf dem Server löschen“ im Profil oder 12 Monate ohne
   Anfrage dieses Geräts; der Server löscht dann selbst) und in B4 (Antwort 3: Fotos, geteilte Rezepte, Favoriten und
   Sterne, bis man sie oder das Konto löscht – Sterne mit „Bewertung zurücknehmen“ –, Meldungen höchstens 12 Monate).
   Seit 11.12.2026 auch der Demo-Lieferdienst ausgeblendet (Antwort 5): „Liefern lassen“ gibt es nur mit einem echten
   Anbieter, der Abschnitt zum Lieferdienst ist entfallen – seitdem heißen die Abschnitte danach B5 (Sicherung der
   Ernährungshistorie), B6 (Abgleich mit Konto) und B7 (Kontaktformular), vorher B6 bis B8. Seit 11.12.2026 fragt die
   App vor der Sicherung des Tagebuchs (Antwort 1, Backlog V0.2 Teil 2): B5 nennt die ausdrückliche Einwilligung als
   Rechtsgrundlage, was der Server zum Nachweis speichert (Art, Fassung, Zeitpunkt) und wie man mit „Sicherung
   ausschalten“ widerruft; die Speicherdauer heißt jetzt „bis du die Sicherung ausschaltest“ (der Knopf „Sicherung auf
   dem Server löschen“ ist darin aufgegangen). Seit 12.12.2026 fragt die App auch vor dem Abgleich mit dem Konto
   (Antwort 1, Backlog V0.2 Teil 3b): B6 nennt die ausdrückliche Einwilligung als Rechtsgrundlage für den ganzen Abgleich
   (der Fragebogen enthält Unverträglichkeiten und Körperdaten, ein Schalter gilt für alles), den Nachweis wie in B5 und
   wie man mit „Abgleich ausschalten“ widerruft; die Speicherdauer heißt „bis du den Abgleich ausschaltest, spätestens
   bis du dein Konto löschst“. Seit 17.12.2026 weist der Server auch die Einwilligung in die KI-Funktionen nach (Backlog
   V0.2 Teil 4): B3 sagt, dass die Antwort mit Konto für das Konto gilt (wer sich mit einem anderen Konto anmeldet, wird
   selbst gefragt), ohne Konto für das Gerät, und dass der Server Zustimmung und Widerruf wie in B5 nachweist; ohne KI
   auf dem Server sagt B3, dass FoodTracker trotzdem fragt und der Server dann nur die Antwort speichert. Seit
   18.12.2026 steht im Nutzerverzeichnis nur, wer zustimmt (Backlog V0.2 Teil 5): B2 nennt dafür die Einwilligung als
   Rechtsgrundlage (Art. 6 Abs. 1 lit. a DSGVO, voreingestellt aus, jederzeit wieder heraus, Nachweis wie in B5) und
   dass die Suche dort nur nach Namen geht; Admins sehen zum Verwalten weiter alle Konten. Seit 18.12.2026 ist auch der
   Hinweis oben in Teil B entfallen (Schluss von V0.2) – Teil B hat für diesen Betrieb keinen Platzhalter mehr. Seit
   02.01.2027 beschreibt B8 das Teilen im Haushalt (Backlog V5.8 Teil 3b): was geteilt wird und was beim Konto bleibt,
   wer was sieht (Name, Rolle, seit wann – keine E-Mail-Adressen), Einladung mit Code und Link (auf dem Server nur die
   Prüfsumme), „Mitnehmen“ und „Ersetzen“, was beim Gehen, Entfernen, Widerruf und Löschen des Kontos bleibt, der
   Export; Rechtsgrundlage wie beim Konto, die Einwilligung in den Abgleich (B6) bleibt Voraussetzung.
5. ✅ **Betrieb des Servers: Weg (b) ohne KI** (entschieden am 10.12.2026, vorher seit 04.12.2026 Weg a): Für das
   Testteam läuft der Server bei Render, Datenbank und Fotos bei Neon, beides in Frankfurt
   ([`../SERVER-HOSTING.md`](../SERVER-HOSTING.md)), vorerst ohne KI; E-Mails gehen über Brevo. Eingetragen in
   `app/src/legal/angaben.ts` unter `BETRIEB` (`weg: "b"`, `ki: "keine"`, `mail: "brevo"`), `stand` auf den
   11. Dezember 2026; die App zeigt in „Kurz gesagt“, B1, B2, B3 und B7 nur die passenden Sätze. Kommt die KI dazu,
   dort `ki` umstellen („ollama-laptop“ = KI vom Laptop oder „claude“) und `stand` neu setzen – die Texte zu Anthropic
   und zur KI vom Laptop sind fertig; die App fragt vor der nächsten KI-Funktion neu, sobald die Nachtschicht die
   Fassung der Einwilligung erhöht (zuletzt am 04.12.2026 auf 3, für den Video-Import).

## Wo die Texte stehen

- **Web-Version:** „Impressum“ oben rechts auf jeder Seite führt zur Seite „Impressum & Datenschutz“ (`/legal`). Die
  WKO verlangt, dass die Angaben „ständig leicht und unmittelbar auffindbar“ sind, und rät, das Impressum direkt auf
  der eigenen Seite zu veröffentlichen statt nur zu verlinken – die Texte stehen deshalb in der Web-Version selbst.
- **App:** Profil → „§ Impressum & Datenschutz“. Die WKO-Regeln gelten laut WKO „auch für Apps“.
- **App Stores:** verlangen später einen Link zur Datenschutzerklärung (Backlog-Punkt 10).

**Wichtig vor dem Mergen:** Nach dem Mergen geht die Web-Version auf GitHub Pages online. Dann muss das Impressum
(Variante B) ausgefüllt und verlinkt sein – laut USP drohen bei fehlender Offenlegung bis zu 20.000 Euro
(Verwaltungsübertretung). Seit dem Kontaktformular im Impressum (18.12.2026) braucht der Pages-Workflow dafür die
Repository-Variable `FOODTRACKER_API_URL` mit der Adresse des Servers (Settings → Secrets and variables → Actions →
Variables); ohne sie baut er keine neue Web-Version, und die bisherige bleibt online.

## Was ich bewusst weggelassen habe

- **Haftungsausschlüsse und „Urheberrecht“-Absätze** aus Mustervorlagen: weder ECG noch Mediengesetz verlangen sie.
  Stattdessen ein kurzer Bildnachweis (alle Rezeptfotos stehen unter CC BY, CC BY-SA, CC0 oder sind gemeinfrei –
  kommerzielle Nutzung ist bei allen erlaubt, Urheber:in und Lizenz stehen in der App unter jedem Foto).
- **Link zur EU-Plattform für Online-Streitbeilegung:** Die OS-Plattform ist seit 20.07.2025 eingestellt (IHK,
  WKO OÖ „Änderungen im Impressum notwendig“); alte Vorlagen enthalten den Link noch.
- **Cookie-Banner:** FoodTracker setzt keine Cookies und speichert nur, was die App selbst braucht (Plan, Vorrat …).
  Das ist ohne Einwilligung erlaubt, wenn es „unbedingt erforderlich“ für den ausdrücklich gewünschten Dienst ist
  (§ 165 Abs. 3 TKG 2021, laut DSB-FAQ für jede Speicherung auf dem Endgerät). GitHub Pages hat bei einer Stichprobe
  am 24.11.2026 ebenfalls keine Cookies gesetzt. Das Anmeldefenster von Google (Teil B, B2) lädt FoodTracker erst,
  wenn jemand auf „Mit Google anmelden“ tippt; was Google dort speichert, regelt Google selbst.

## Quellen (abgerufen am 24.11.2026)

- WKO: [Informationspflichten nach dem E-Commerce-Gesetz …](https://www.wko.at/internetrecht/informationspflichten-nach-dem-e-commerce-gesetz--dem-unte) (Stand 07.11.2024)
- WKO: [Informationspflichten nach dem Mediengesetz für Websites](https://www.wko.at/internetrecht/informationspflichten-nach-dem-mediengesetz-fuer-websites) (Stand 15.10.2024)
- WKO: [Das korrekte Website-Impressum (PDF)](https://www.wko.at/sbg/wirtschaftsrecht-gewerberecht/das-korrekte-website-impressum.pdf) (Stand August 2025)
- USP: [Offenlegungspflicht gemäß § 25 Mediengesetz](https://www.usp.gv.at/themen/brancheninformationen/information-und-kommunikation/offenlegungspflicht-gemaess-para-25-mediengesetz.html) (Stand 01.01.2026)
- DSB: [FAQ zum Thema Cookies und Datenschutz (PDF)](https://dsb.gv.at/dam/jcr:a6ebcf0b-0874-4aa5-b88d-f79bcce5330c/DSB%20FAQ%20zum%20Thema%20Cookies%20und%20Datenschutz.pdf) (Stand 25.05.2022)
- oesterreich.gv.at: [Österreichische Datenschutzbehörde](https://www.oesterreich.gv.at/de/orgsearch/org/5319) (Anschrift, Telefon, E-Mail)
- Bird & Bird: [Children in the digital world – Austria](https://childreninthedigitalworld.twobirds.com/home/austria) (Alter 14, § 4 Abs. 4 DSG)
- IHK Osnabrück: [OS-Plattform zur Streitbeilegung seit 20.07.2025 eingestellt](https://www.ihk.de/osnabrueck/recht-und-fair-play/recht/internetrecht/einstellung-os-plattform-6474562); WKO OÖ: [Änderungen im Impressum notwendig](https://www.wko.at/ooe/aenderungen-im-impressum-notwendig)
- GitHub: [General Privacy Statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement) (gültig ab 27.04.2026), [About GitHub Pages – Data collection](https://docs.github.com/en/articles/about-github-pages)
- Flickr: [Privacy Policy](https://www.flickr.com/help/privacy-policy) (Stand 20.10.2026; bis 04.12.2026 für Abschnitt 4 der Datenschutzerklärung)
- Anthropic: [How long do you store my organization's data?](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data) (Stand 01.07.2026), [Is my data used for model training?](https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training) (Stand 18.08.2026)

Abgerufen am 27.11.2026 (Betrieb des Servers, Teil B):

- Anthropic: [Commercial Terms of Service](https://www.anthropic.com/legal/commercial-terms) (gültig ab 17.06.2025: Vertragspartner im EWR die Anthropic Ireland, Limited; der Auftragsverarbeitungsvertrag ist Teil der Bedingungen; kein Training mit Kundeninhalten), [Data Processing Addendum](https://www.anthropic.com/legal/data-processing-addendum) (gültig ab 24.02.2025: Anthropic als Auftragsverarbeiter, Standardvertragsklauseln Modul 2 und 3), [Privacy Policy](https://www.anthropic.com/privacy) (gültig ab 10.09.2026: Anschrift der Anthropic Ireland, Limited; für Übermittlungen Angemessenheitsbeschlüsse und Standardvertragsklauseln, kein Data Privacy Framework)
- Cloudflare: [Data Processing Addendum](https://www.cloudflare.com/cloudflare-customer-dpa/) (Fassung 6.4 vom 03.04.2026: Teil des Hauptvertrags, z. B. des Self-Serve Subscription Agreement; Data Privacy Framework und Standardvertragsklauseln), [Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) (Stand 30.09.2026: „Quick Tunnels are for testing and development“, kein Konto nötig, keine Verfügbarkeitsgarantie)
- Render: [Data Processing Addendum](https://render.com/dpa) (Stand 19.12.2024: ergänzt die Nutzungsbedingungen; „primary processing operations take place in the United States“; Data Privacy Framework, sonst Standardvertragsklauseln), [Privacy Policy](https://render.com/privacy) (Stand 10.07.2026), [Zertifizierung nach dem Data Privacy Framework](https://render.com/changelog/render-achieves-certification-under-the-eu-us-data-privacy-framework) (seit 06.01.2025, mit UK-Erweiterung und Swiss-U.S. DPF)
- Neon: [neon.com/dpa](https://neon.com/dpa) und [neon.com/terms-of-service](https://neon.com/terms-of-service) zeigten beide den „Product Specific Schedule (Neon)“ (Stand 14.10.2026: „Databricks, Inc., the parent company of Neon, LLC“; es gilt das Master Cloud Services Agreement von Databricks) – einen eigenen Auftragsverarbeitungsvertrag von Neon gab es dort nicht

Abgerufen am 09.12.2026 („Mit Google anmelden“, Teil B, B2):

- Google: [Datenschutzerklärung](https://policies.google.com/privacy) (gültig ab 30.11.2026: für Nutzer:innen im EWR und in der Schweiz verantwortlich die Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Irland), [Data transfer frameworks](https://policies.google.com/privacy/frameworks) (gültig ab 23.08.2025: die Google LLC und ihre US-Tochtergesellschaften sind nach dem EU-U.S. Data Privacy Framework zertifiziert; sonst Standardvertragsklauseln), [How Sign in with Google helps you share data safely](https://support.google.com/accounts/answer/12921417) (Google teilt nur Name, E-Mail-Adresse und Profilbild, nicht das Passwort; Verknüpfung unter „verknüpfte Apps“ trennbar)
- Google for Developers: [Sign in with Google – Setup](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid) (Stand 18.11.2026) und die Hilfeseiten der Google Cloud Console zu [Clients](https://support.google.com/cloud/answer/15549257), [Zielgruppe](https://support.google.com/cloud/answer/15549945) und [Branding](https://support.google.com/cloud/answer/15549049) – Grundlage für [`../GOOGLE-ANMELDUNG.md`](../GOOGLE-ANMELDUNG.md)

Abgerufen am 11.12.2026 (Weg b ohne KI, Teil B nach deinen Antworten vom 10.12.2026):

- Neon: FAQ [Who is my contract with …?](https://neon.com/faqs/neon-contract-with-databricks), [Does Neon offer a DPA …?](https://neon.com/faqs/neon-dpa-gdpr-compliance) und [Where can I find Neon's list of subprocessors?](https://neon.com/faqs/neon-subprocessors-list) (alle Stand 07.12.2026: Vertrag mit der Databricks, Inc.; Produktbedingungen unter dem Master Cloud Services Agreement, das den Auftragsverarbeitungsvertrag von Databricks einschließt, mit Standardvertragsklauseln in Abschnitt 8.1; Unterauftragsverarbeiter von Databricks plus Grafana Labs, USA), [Product Specific Schedule (Neon)](https://neon.com/platform-terms) (Stand 14.10.2026, Abschnitt 3.2: Grafana Labs), Databricks: [Data Processing Addendum](https://www.databricks.com/legal/databricks-data-processing-addendum) (Seite zum Unterschreiben mit Link auf die Fassung unter databricks.com/legal/dpa)
- Render: [Logs in the Render Dashboard](https://render.com/docs/logging) (Aufbewahrung Hobby 7 Tage, Pro 14, Scale und Enterprise 30; HTTP-Request-Logs ab Pro)
- Brevo: [Terms of Service](https://www.brevo.com/legal/termsofuse/) (Fassung vom 01.10.2025: Vertragspartner „Brevo“, SAS mit Sitz in Paris; Anhang 3 Auftragsverarbeitungsvertrag mit Brevo als Auftragsverarbeiter, Standardvertragsklauseln und für die USA das Data Privacy Framework; Anhang 2 Serverstandorte, z. B. OVH in Frankreich und Google Cloud in Belgien), Hilfe: [Where can I find the DPA?](https://help.brevo.com/hc/en-us/articles/15403782599570-Where-can-I-find-the-Data-Processing-Agreement-DPA)

Nicht erreichbar war aus der Cloud das RIS (Gesetzestexte; die Paragrafen stammen deshalb aus den Erläuterungen von WKO
und USP) – vor dem Veröffentlichen einmal selbst ansehen. Am 11.12.2026 weiterhin nicht direkt lesbar: der Wortlaut des
Auftragsverarbeitungsvertrags von Databricks (databricks.com/legal/dpa) und deren Liste der Unterauftragsverarbeiter –
die Angaben dazu in B1 stützen sich auf die FAQ-Seiten von Neon. (Die Datenschutzerklärung der Wikimedia Foundation
braucht es seit dem 04.12.2026 nicht mehr: Die Rezeptfotos kommen aus dem eigenen Projekt.) Am 27.11.2026 außerdem nicht
lesbar: das Self-Serve Subscription Agreement von Cloudflare (ob der Auftragsverarbeitungsvertrag mit einem kostenlosen
Konto gilt), der Auftragsverarbeitungsvertrag und die Liste der Unterauftragsverarbeiter von Neon bzw. Databricks; eine
Zertifizierung von Anthropic nach dem Data Privacy Framework ist auf deren Seiten nicht erwähnt (die DPF-Liste selbst
hat die Nachtschicht nicht geprüft).
