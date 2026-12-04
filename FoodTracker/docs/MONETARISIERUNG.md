# FoodTracker – Monetarisierung (Konzept)

Wie FoodTracker später Geld einbringen kann, ohne dass du vorher Geld ausgeben musst. Das ist nur ein Konzept: Es gibt
keine Zahlungsanbindung, und die Nachtschicht legt keine Konten an. Preise und Bedingungen der Dienste haben den Stand
04.12.2026 laut deren Seiten (Quellen am Ende); sie ändern sich, also vor einer Entscheidung kurz nachsehen. Zu Steuern
und Sozialversicherung ist das keine Beratung, dafür ist das Gründerservice der WKO da.

## Kurzfassung

- **Bis es den Server für andere gibt, bleibt alles kostenlos.** Bei Weg (a) aus [`SERVER-HOSTING.md`](SERVER-HOSTING.md)
  kostet die KI nichts (Ollama auf dem Laptop), es gibt also keine Kosten, die Einnahmen decken müssten.
- **Premium sind die KI-Funktionen.** Foto-Erkennung, Kassenbon, Rezept-Import per KI, KI-Wünsche im Plan, Übersetzen
  und „Text mit KI verbessern“ kosten mit der Claude-API bei jeder Anfrage Geld. Alles andere läuft auf dem Gerät oder
  im Gratis-Rahmen von Render und Neon.
- **Vorher das Modell je Funktion wählen und ein Monatskontingent einbauen (Backlog-Punkt 9).** Bis 04.12.2026 fragte
  der Server für alles Claude Opus 5.5; ein eifriges Konto kostete damit rund 19,50 $ im Jahr, mehr als ein Jahresabo für
  24,99 € nach Umsatzsteuer und Store-Gebühr einbringt (rund 17,70 €). Seit 04.12. nimmt er je Funktion das günstigste
  Modell, das taugt (Haiku 5.5 für Texte, Sonnet 5.5 für Bilder und Rezepte): rund 9,35 $ im Jahr. Nur mit Haiku 5.5
  wären es rund 0,50 $. Das Monatskontingent fehlt noch.
- **Erster Verkaufsweg ohne Vorabkosten: Jahresabo in der Web-Version über Paddle.** Keine Grundgebühr, 5 % + 50 ¢ pro
  Zahlung, Paddle regelt die Umsatzsteuer. In die Stores erst, wenn die Einnahmen Apples 99 $ im Jahr decken.
- **Vor dem ersten Euro klären:** ob der Dienstvertrag die Nebentätigkeit erlaubt, Gewerbe und Sozialversicherung beim
  WKO-Gründerservice, die Zahlungsanbieter in der Datenschutzerklärung.

## Kostenlos und Premium

| Bereich | Kostenlos | Premium | Grund |
|---|---|---|---|
| Fragebogen, Monatsplan aus den 236 Katalogrezepten, Einkaufsliste, Vorrat, Tagebuch, Nährwerte | ✓ | ✓ | läuft auf dem Gerät |
| Eigene Rezepte, Favoriten, Kochvideos, Web-Version, Export und Import der Historie | ✓ | ✓ | läuft auf dem Gerät |
| Konto, Sicherung, Abgleich zwischen Geräten, Community, Kontaktformular | ✓ | ✓ | Server im Gratis-Rahmen, Grenzen beobachten |
| Foto-Erkennung, Kassenbon, Rezept-Import per KI (Link, Video), KI-Wünsche im Plan, Übersetzen, „Text mit KI verbessern“ | Schnupperkontingent | Monatskontingent | jede Anfrage kostet bei der Claude-API Geld |

Vorschlag für die Kontingente:

- **Ohne Premium 5 KI-Anfragen im Monat**, nur mit Konto, weil sich ein Kontingent pro Gerät mit einer neuen Geräte-ID
  umgehen ließe. Mit 1.000 aktiven Gratis-Konten und je 5 Fotos kostet das rund 2 $ im Monat mit Haiku 5.5 und rund
  80 $ mit Opus 5.5.
- **Premium 300 KI-Anfragen im Monat**, davon höchstens 20 Video-Importe. Das eifrige Profil unten braucht 76.
- **Zusätzlich im Server ein Kostendeckel pro Konto und Monat**, berechnet aus Tokens und den geschätzten Kosten jeder
  Anfrage (Preise in `server/src/ai/models.ts`). Er greift, wenn sich die Anfragen teurer verteilen als angenommen, etwa
  nur Video-Importe. **Seit 05.12.2026 eingebaut** (`server/src/ai/budget.ts`, Backlog-Punkt 9, Teil 3): Standard 5 $
  im Monat für alle zusammen (`AI_BUDGET_USD_PER_MONTH`) und 1 $ je Konto (`AI_BUDGET_USD_PER_ACCOUNT`); alle Anfragen
  ohne Konto teilen sich einen Deckel wie ein Konto, ohne dass der Server Gerät oder Adresse speichert. Danach antwortet
  der Server bis zum Monatsersten mit `429 ai_budget_exceeded`, die App erklärt es in fünf Sprachen. Für Premium wird
  daraus später ein höherer Deckel je Konto.
- Bei Weg (a) und bei „KI vom Laptop“ kosten Anfragen kein Geld. Dort teilen die Kontingente nur die Rechenzeit der
  Grafikkarte auf, die lokal 20 bis 90 Sekunden pro Anfrage braucht.

## Kosten pro KI-Anfrage

Preise der Claude-API pro Million Tokens (Eingabe / Ausgabe): **Opus 5.5** 4 $ / 20 $ (bis 04.12.2026 für alles im
Server), **Sonnet 5.5** 2 $ / 10 $, **Haiku 5.5** 0,10 $ / 0,50 $ (bis 100.000 Tokens Eingabe). Seit 04.12. nimmt der
Server Haiku 5.5 für Übersetzen und „Text verbessern“ und Sonnet 5.5 für alles andere (`server/src/ai/models.ts`, änderbar
mit `CLAUDE_MODEL` bzw. `CLAUDE_MODEL_<FUNKTION>`).
Die Token-Mengen sind geschätzt, und zwar aus den Anweisungen in `server/src/ai/tasks.ts`: Allein der Zutatenkatalog
mit 125 Zutaten hat rund 4.400 Zeichen und geht bei Kassenbon, Import und KI-Wünschen mit. Bilder sind nach der
Faustregel der Claude-Doku (Breite × Höhe / 750) gerechnet, mit Fotos aus der App in 800 px Breite und Standbildern aus
Videos mit höchstens 1.280 px. Laut Anthropic zählen die Modelle ab Version 4.7 für denselben Text rund 30 % mehr Tokens;
das ist eingerechnet. Die echten Werte stehen bei jeder Anfrage im Serverfenster („… Tokens rein, … raus, rund … $“).

| Funktion | Eingabe (Tokens) | Ausgabe (Tokens) | Opus 5.5 | Sonnet 5.5 | Haiku 5.5 |
|---|---:|---:|---:|---:|---:|
| Foto-Erkennung (ein Foto) | ~1.400 | ~500 | 0,016 $ | 0,008 $ | 0,0004 $ |
| Kassenbon | ~4.300 | ~1.200 | 0,041 $ | 0,021 $ | 0,001 $ |
| Rezept-Import per Link (Beschreibung, Vorschaubild) | ~4.200 | ~500 | 0,027 $ | 0,013 $ | 0,0007 $ |
| Rezept-Import per Video (12 Bilder, Gesprochenes) | ~20.500 | ~500 | 0,092 $ | 0,046 $ | 0,0023 $ |
| KI-Wünsche im Plan (8 Rezepte) | ~2.800 | ~3.500 | 0,081 $ | 0,041 $ | 0,002 $ |
| Übersetzen, „Text mit KI verbessern“ | ~800 | ~700 | 0,017 $ | 0,009 $ | 0,0004 $ |

Pro Konto und Monat:

| Profil | Anfragen | Opus 5.5 | Sonnet 5.5 | Haiku 5.5 |
|---|---:|---:|---:|---:|
| Gelegentlich: 8 Fotos, 2 Link-Importe, 1 KI-Wunsch, 2 × Übersetzen | 13 | 0,29 $ | 0,15 $ | 0,01 $ |
| Eifrig: 60 Fotos, 4 Kassenbons, 4 Link- und 2 Video-Importe, 2 KI-Wünsche, 4 × Übersetzen | 76 | 1,62 $ | 0,81 $ | 0,04 $ |

Mit der Aufteilung seit 04.12. (Übersetzen mit Haiku 5.5, der Rest mit Sonnet 5.5) kostet das gelegentliche Profil rund
0,13 $ im Monat, das eifrige rund 0,78 $ (9,35 $ im Jahr).
| Ohne Kontingent im schlimmsten Fall: 40 Fotos pro Stunde rund um die Uhr (heutiges Rate-Limit) | 28.800 | rund 450 $ | rund 225 $ | rund 11 $ |

Was daraus folgt:

- Ohne Monatskontingent wäre die Rechnung bei Anthropic nach oben offen; das Rate-Limit (`AI_REQUESTS_PER_HOUR`,
  Standard 40) bremst nur pro Stunde und pro Konto bzw. Adresse. Seit 05.12.2026 begrenzt der Monatsdeckel die Kosten
  auf `AI_BUDGET_USD_PER_MONTH` (Standard 5 $) – gleichzeitige Anfragen können ihn um ein paar Cent überschreiten, die
  harte Grenze bleibt das Ausgabenlimit in der Claude Console.
- Gleiche Anfragen kosten seit 04.12.2026 nur einmal: Der Server hält Antworten 24 Stunden im Arbeitsspeicher
  (`server/src/ai/cache.ts`, `AI_CACHE_HOURS`). Das hilft bei Übersetzungen beliebter Rezepte, bei Wiederholungen nach
  einem Verbindungsabbruch und wenn mehrere denselben Beitrag importieren. Fotos sind fast nie gleich, an den
  Rechnungen oben ändert das deshalb wenig; KI-Wünsche im Plan sind ausgenommen.
- Wo Haiku 5.5 reicht, kostet eine Anfrage ein Vierzigstel von Opus 5.5. Ob Haiku Fotos, Kassenbons und
  Texteinblendungen gut genug liest, ist ungeprüft; ausprobieren lässt es sich mit `CLAUDE_MODEL_PHOTO=claude-haiku-5-5`
  usw. (braucht API-Guthaben).

## Preisideen

- **Premium für 2,99 € im Monat oder 24,99 € im Jahr** (rund 2,08 € im Monat). Zum Vergleich: Mealime Pro kostet im
  US-App-Store 2,99 $ im Monat, Plan to Eat 5,95 $ im Monat oder 49 $ im Jahr.
- **Gründungspreis für die ersten Tester:innen:** 14,99 € im ersten Jahr, als Dank und um früh zu sehen, ob überhaupt
  jemand zahlt.
- **In der Web-Version nur das Jahresabo.** Bei Paddle gingen von 2,99 € im Monat 5 % + 50 ¢ weg, also gut ein
  Fünftel, und für Produkte unter 10 $ verlangt Paddle eine eigene Preisvereinbarung.
- **Kein Kauf auf Lebenszeit für die KI-Funktionen**, weil die API-Kosten weiterlaufen, solange jemand die App nutzt.

Was von einem Jahresabo für 24,99 € bleibt (Beispiel Österreich mit 20 % Umsatzsteuer, Dollar und Euro 1:1 gerechnet;
den Kurs beim Umstieg prüfen):

| Verkauf über | Gebühr | Bleibt vor KI-Kosten | Nach den KI-Kosten eines eifrigen Kontos (Opus 5.5 / Sonnet 5.5 / Haiku 5.5) |
|---|---|---:|---:|
| App Store, Small Business Program | 15 % vom Preis ohne Umsatzsteuer | rund 17,70 € | −1,80 € / 8 € / 17,20 € |
| Google Play, Abo im EWR | 10 % + 5 % Abrechnungsgebühr | rund 17,70 € | wie App Store |
| Web-Version mit Paddle | 5 % + 0,50 $ vom Preis mit Umsatzsteuer | rund 19 € | −0,40 € / 9,30 € / 18,60 € |

Feste Kosten, sobald verkauft wird:

- Apple Developer Program 99 $ im Jahr; Google Play 25 $ einmalig. Mit einem persönlichen Google-Konto muss die App vor
  der Veröffentlichung mindestens 14 Tage lang mit mindestens 12 Tester:innen in einem geschlossenen Test laufen.
- Mit Gewerbeberechtigung die Unfallversicherung bei der SVS: 12,95 € im Monat, 155,40 € im Jahr (Wert für 2026).
- Hosting: 0 € im Gratis-Rahmen von Render und Neon ([`SERVER-HOSTING.md`](SERVER-HOSTING.md)).

Mit Apple und Unfallversicherung braucht es damit rund 16 Jahresabos, bis die festen Kosten gedeckt sind, nur mit der
Web-Version rund 9 (angenommen 1 $ KI-Kosten pro Abo und Jahr mit günstigen Modellen).

## Wege ohne Vorabkosten

1. **Kostenlos lassen und Tester:innen gewinnen:** Web-Version auf GitHub Pages, Promo-Clips aus `marketing/clips/`,
   Server nach Weg (a). Das kostet nichts und zeigt, wie viele die App wirklich nutzen und wie oft sie die KI brauchen.
2. **Trinkgeld über Ko-fi:** kostenloses Konto; Ko-fi nimmt je nach Tarif 0 % oder 5 % auf einmalige Trinkgelder und 5 %
   auf monatliche Beiträge, dazu kommt die Gebühr des Zahlungsanbieters (laut Ko-fi meist rund 3 % + 0,30 $). Ein Link
   im Profil und in der Web-Version reicht; freigeschaltet wird damit nichts. In der iOS-App sieht Apple für Trinkgeld
   an Entwickler:innen In-App-Käufe vor (Richtlinie 3.1.1), dort den Link also erst nach Prüfung zeigen.
3. **Premium in der Web-Version über Paddle:** keine Grund- oder Monatsgebühr, 5 % + 50 ¢ pro Zahlung. Paddle ist
   gegenüber den Käufer:innen der Verkäufer (Merchant of Record), berechnet und zahlt die Umsatzsteuer jedes Landes und
   überweist dir den Rest. Voraussetzung ist ein Server mit fester Adresse (Weg b), weil der Kauf an ein Konto gebunden
   wird. Stripe direkt wäre billiger (1,5 % + 0,25 € für Standardkarten aus dem EWR), dann wärst du aber selbst
   Verkäufer und müsstest Umsatzsteuer und Rechnungen selbst regeln; Stripe Tax kostet dafür 0,5 % extra.
4. **Später die Stores:** Apple 99 $ im Jahr, Google 25 $ einmalig. In-App-Käufe brauchen einen eigenen Build, weil Expo
   Go kein Modul dafür enthält; RevenueCat (verwaltet die Abos beider Stores) ist bis 2.500 $ Monatsumsatz kostenlos,
   darüber kostet es 1 %. Apple verlangt, dass Funktionen, die man im Web kauft, in der iOS-App auch als In-App-Kauf
   angeboten werden (Richtlinie 3.1.3(b)). In der EU darf die App auf den Web-Kauf verlinken; nach Apples Bedingungen ab
   01.10.2026 kostet das im Small Business Program 10 %.

Nicht empfohlen:

- **Werbung:** Werbenetzwerke brauchen in der App nativen Code, den Expo Go nicht enthält, personalisierte Werbung braucht
  eine eigene Einwilligung, und Tagebuch und Allergien sind Gesundheitsdaten, die von Werbeprofilen fernbleiben sollten.
- **Provisionen von Lieferdiensten** erst bei einer echten Anbindung prüfen: Die Bestell-Schnittstelle
  (`server/src/delivery/providers.ts`) braucht für echte Anbieter ohnehin einen Partnervertrag. Bezahlte Empfehlungen
  als Werbung kennzeichnen.

## Recht und Steuern in Österreich

Stand laut WKO („Im Nebenberuf Unternehmer“, 01.01.2026, und „EPU-Neuerungen 2026“); offene Fragen klärt das
Gründerservice der WKO.

- **Dienstvertrag:** vorher prüfen, ob er die Nebentätigkeit erlaubt oder ob du sie dem Arbeitgeber melden musst.
- **Gewerbe:** Wer regelmäßig und mit Gewinnabsicht verkauft, braucht in der Regel eine Gewerbeberechtigung. Welches
  Gewerbe zu einer App mit Abo passt, beim Gründerservice fragen. Die Betriebseröffnung muss innerhalb eines Monats
  beim Finanzamt gemeldet werden.
- **Einkommensteuer:** Neben dem Gehalt bleiben andere Einkünfte bis 730 € im Jahr steuerfrei
  (Veranlagungsfreibetrag). Mit rund 18 € Gewinn pro Web-Jahresabo und der Unfallversicherung reicht das für knapp 50
  Abos.
- **Umsatzsteuer:** Kleinunternehmerregelung bis 55.000 € Umsatz (brutto) im Jahr, also keine Umsatzsteuer auf eigene
  Rechnungen und kein Vorsteuerabzug. Beim Verkauf über die Stores oder Paddle stellen Apple, Google bzw. Paddle die
  Rechnungen an die Käufer:innen aus.
- **Sozialversicherung (SVS):** Mit Gewerbeberechtigung fällt die Unfallversicherung an (12,95 € im Monat). Von der
  Kranken- und Pensionsversicherung ist bei einem Gewinn bis 6.613 € eine Ausnahme möglich.
- **Datenschutz und Bedingungen:** Bevor jemand zahlen kann, die Zahlungsanbieter (Paddle, die Stores, ggf. RevenueCat)
  in Teil B der Datenschutzerklärung aufnehmen und Abo-Bedingungen samt Widerrufsrecht prüfen.
- **Kein Mindestalter:** In den Stores können Eltern Käufe ihrer Kinder bestätigen lassen; ob Minderjährige bei Paddle
  kaufen dürfen, vor dem Start in dessen Käuferbedingungen nachlesen.

## Technik für später

- **Server:** am Konto der Plan (kostenlos oder Premium, mit Ablaufdatum) und der Verbrauch im laufenden Monat. Vor jeder
  KI-Anfrage prüft der Server beides, so wie heute die Einwilligung (`server/src/ai/consent.ts`), und antwortet bei
  verbrauchtem Kontingent mit einem eigenen Fehlercode, z. B. `ai_quota_exceeded`.
- **Zahlung:** Paddle bzw. RevenueCat melden Käufe und Kündigungen per Webhook an den Server. Die App fragt nur den
  Server, nie den Zahlungsanbieter.
- **App:** im Profil „KI diesen Monat: 12 von 300“; ist das Kontingent verbraucht, ein Hinweis auf Premium statt einer
  Fehlermeldung (fünf Sprachen).
- **Expo Go:** Der Web-Kauf (Paddle-Checkout im Browser) braucht keinen nativen Code und geht auch aus Expo Go heraus.
  In-App-Käufe kommen erst mit einem eigenen Build (Backlog-Punkt 10).

## Reihenfolge

1. **Backlog-Punkt 9 (erledigt 05.12.2026):** Modell je Funktion und Kosten pro Anfrage im Protokoll, Cache für gleiche
   Anfragen (beides 04.12.) und der Kostendeckel je Monat (05.12.). Das braucht jeder der Wege oben. Offen bleiben die
   Kontingente (Zahl der Anfragen je Monat ohne bzw. mit Premium) – sie kommen mit Premium.
2. **Tester:innen gewinnen** und messen, wie viele KI-Anfragen ein aktives Konto im Monat stellt.
3. **Mit Weg (b) und der Claude-API: Premium in der Web-Version** (Paddle, Jahresabo). Vorher Gewerbe und SVS klären
   und die Datenschutzerklärung ergänzen.
4. **Die Stores**, sobald die Einnahmen Apples 99 $ im Jahr decken; `eas.json` und Store-Texte bereitet Backlog-Punkt 10
   vor.

## Offene Punkte

- Wie gut Haiku 5.5 und Sonnet 5.5 bei Fotos, Kassenbons und Importen sind – mit echten Fotos vergleichen, sobald es
  API-Guthaben gibt (`CLAUDE_MODEL_<FUNKTION>`).
- Das Repository ist öffentlich und hat keine Lizenzdatei. Damit gilt das Urheberrecht: Andere dürfen den Code lesen,
  aber nicht ohne Erlaubnis weiterverwenden. Premium verkauft den Betrieb (Server, KI, Abgleich), deshalb hängt das
  Konzept nicht an der Lizenzfrage.

## Quellen (abgerufen am 04.12.2026)

- Claude-API, Preise und Tokenizer: <https://platform.claude.com/docs/en/about-claude/pricing>
- Apple, neue Gebühren in der EU ab 01.10.2026 (Mitteilung vom 18.08.2026):
  <https://www.apple.com/uk/newsroom/2026/08/apple-announces-changes-for-apps-in-the-european-union/>
- Apple Developer Program, Mitgliedsbeitrag: <https://developer.apple.com/programs/whats-included/>
- Apple App Review Guidelines, 3.1.1 und 3.1.3(b):
  <https://developer.apple.com/support/downloads/terms/app-review-guidelines/App-Review-Guidelines-English-UK.pdf>
- Google Play, Servicegebühren: <https://support.google.com/googleplay/android-developer/answer/112622>
- Google Play, Registrierungsgebühr: <https://support.google.com/googleplay/android-developer/answer/6112435>
- Google Play, Testpflicht für persönliche Konten: <https://support.google.com/googleplay/android-developer/answer/14151465>
- Paddle, Preise: <https://www.paddle.com/pricing>
- Stripe Österreich, Preise: <https://stripe.com/de-at/pricing>
- RevenueCat, Preise: <https://www.revenuecat.com/pricing>
- Ko-fi, Gebühren: <https://help.ko-fi.com/hc/en-us/articles/360002506494-Does-Ko-fi-take-a-fee>
- Mealime im US-App-Store: <https://apps.apple.com/US/app/id1079999103>
- Plan to Eat, Preise: <https://learn.plantoeat.com/help/how-much-does-plan-to-eat-cost>
- WKO, Im Nebenberuf Unternehmer: <https://www.wko.at/service/steuern/Im_Nebenberuf_Unternehmer.html>
- WKO, EPU-Neuerungen 2026: <https://www.wko.at/oe/epu/epu-neuerungen-2026.pdf>
