# Store-Texte auf Deutsch

Für den Eintrag im App Store (App Store Connect, Sprache „Deutsch“) und bei Google Play (Play Console, „Deutsch –
de-DE“; Österreich und die Schweiz sehen dieselben Texte). Kopieren: jeweils den Inhalt eines grauen Blocks – auf GitHub
mit dem Kopier-Knopf oben rechts am Block. Die Grenzen in den Überschriften sind die der Stores; `npm test` in `app/`
prüft sie (`test/store.test.ts`), dazu Werbewörter, Emojis und fremde Marken in Name, Untertitel und Kurzbeschreibung.
Hintergrund und was noch fehlt: [README.md](README.md).

Die Texte beschreiben nur, was **ohne Server** geht – so läuft die App heute aus dem Store. Den Zusatz unten erst
anhängen, wenn die eingereichte Fassung mit einem Server läuft (sonst lehnt App Review Funktionen ab, die es nicht gibt).

## App Store

### Name (max. 30 Zeichen)

```text
FoodTracker: Essen ohne Reste
```

### Untertitel (max. 30 Zeichen)

```text
Monatsplan, Einkauf & Vorrat
```

### Werbetext (max. 170 Zeichen)

Steht über der Beschreibung und lässt sich jederzeit ohne neue Version ändern.

```text
Ein ganzer Monat geplant: Rezepte nach deinen Essgewohnheiten und Einkaufslisten, die gekaufte Packungen aufbrauchen. Ohne Konto nutzbar und werbefrei.
```

### Schlüsselwörter (max. 100 Bytes)

Mit Komma getrennt, ohne Leerzeichen danach. Umlaute zählen doppelt (2 Bytes). Wörter aus Name und Untertitel
durchsucht Apple ohnehin, deshalb fehlen sie hier.

```text
Essensplan,Wochenplan,Rezepte,Einkaufsliste,Resteverwertung,Kalorien,Ernährungstagebuch,vegan
```

## Google Play

### App-Name (max. 30 Zeichen)

```text
FoodTracker: Essen ohne Reste
```

### Kurzbeschreibung (max. 80 Zeichen)

```text
Monatsplan, Einkaufsliste und Vorrat – so geplant, dass nichts übrig bleibt.
```

## Beide Stores

### Beschreibung (max. 4000 Zeichen)

In App Store Connect „Beschreibung“, in der Play Console „Vollständige Beschreibung“.

```text
FoodTracker plant dein Essen für einen ganzen Monat – so, dass gekaufte Packungen aufgebraucht werden und nichts im Müll landet.

PLANEN
• Ein kurzer Fragebogen: Ernährungsweise (alles, pescetarisch, vegetarisch, vegan), halal oder koscher, Unverträglichkeiten und Abneigungen, Ziel und Körperdaten für deinen Kalorienbedarf, Personen, Mahlzeiten, Kochzeit, Lieblingsküchen, Budget und wie viel Abwechslung du willst.
• Daraus entsteht ein Monatsplan über 30 Tage in vier Wochen, jede mit eigener Einkaufsliste. Was von einer Woche übrig bleibt, wird in der nächsten verkocht.
• Einzelne Gerichte festhalten oder gegen ein passendes anderes tauschen – der Rest wird neu verteilt, damit trotzdem nichts übrig bleibt. Lieblingsrezepte kommen öfter dran.

EINKAUFEN UND VORRAT
• Die Einkaufsliste rechnet in Packungen, so wie es sie im Laden gibt. Abhaken, und mit einem Tipp landet alles Abgehakte im Vorrat.
• Der Vorrat zeigt, was in deiner Küche ist, nach Kategorien, mit geschätzter Haltbarkeit und dem Hinweis „bald verbrauchen“.
• Rezeptvorschläge, die du mit dem Vorhandenen kochen kannst.

KOCHEN UND TAGEBUCH
• Über 230 Rezepte, viele mit Foto und mit Kochvideo in deiner Sprache. Eigene Rezepte mit Foto anlegen, Katalogrezepte als eigene Kopie anpassen, Favoriten merken.
• Hast du ein geplantes Gericht gegessen, hakst du es ab: Es kommt ins Ernährungstagebuch, die Zutaten werden vom Vorrat abgezogen.
• Deine Historie mit Kalorien und Makros für 7 Tage, 30 Tage, ein Jahr oder alles, mit Durchschnitt und deinen häufigsten Gerichten. Export als Tabelle (CSV) oder Sicherung (JSON).

FÜR DEUTSCHLAND, ÖSTERREICH UND DIE SCHWEIZ
• Regionale Begriffe: In Österreich heißt es Erdäpfel, Paradeiser und Topfen, in der Schweiz Rüebli und Poulet.
• Richtpreise in Euro oder Franken.
• Oberfläche auf Deutsch, Englisch, Französisch, Italienisch und Spanisch.

DATENSCHUTZ
• Ohne Konto nutzbar: Plan, Vorrat und Tagebuch bleiben auf deinem Gerät.
• Keine Werbung, kein Tracking.

Hinweis: Kalorien und Nährwerte sind Schätzungen. FoodTracker ersetzt keine ärztliche Beratung oder Ernährungsberatung.
```

### Zusatz zur Beschreibung, nur mit Server

Erst anhängen (nach einer Leerzeile vor „Hinweis: …“ oder ans Ende), wenn die eingereichte Fassung mit einem Server
läuft. Beschreibung und Zusatz zusammen bleiben unter 4000 Zeichen (prüft der Test).

```text
ONLINE-FUNKTIONEN
• Freiwilliges Konto mit E-Mail und Passwort: Plan, Einkaufsliste, Vorrat, eigene Rezepte und Tagebuch sind auf allen deinen Geräten gleich und kommen nach einem Gerätewechsel zurück.
• KI-Funktionen, erst nach deiner Einwilligung: Mahlzeit fotografieren und Nährwerte schätzen lassen, Kassenbon in den Vorrat übernehmen, Rezepte aus Links und Kochvideos übernehmen, Rezepte übersetzen.
• Community: eigene Rezepte teilen, Rezepte anderer entdecken, Fotos und Sterne vergeben.
```
