# Store-Vorbereitung: App Store und Google Play

Stand 05.12.2026 (Backlog-Punkt 10). Vorbereitet ist alles, was ohne Konten geht. **Nichts ist gebaut oder
eingereicht** – die Konten bei Expo, Apple und Google legst du selbst an, wenn du so weit bist.

| Datei | Wozu |
|---|---|
| `app/eas.json` | Bau-Profile für EAS (Expo Application Services): development, preview, production |
| `app/app.json` | App-Kennung, Version und die Angabe zur Exportkontrolle |
| `docs/store/de.md`, `docs/store/en.md` | Texte für App Store und Google Play zum Kopieren; `npm test` in `app/` prüft die Grenzen |

## Die drei Profile in eas.json

- **development** – ein *Development Build*: eine eigene App wie Expo Go, aber nur für FoodTracker. Erst nötig, wenn
  etwas gebraucht wird, das Expo Go nicht kann (z. B. FoodTracker im „Teilen“-Menü oder die Anmeldung mit Google). Er
  braucht das Paket `expo-dev-client`; EAS bietet beim ersten Bauen an, es zu installieren. Danach startet
  `npx expo start` für den Development Build – Expo Go erreichst du dann mit der Taste `s` oder `npx expo start --go`.
- **preview** – zum Installieren ohne Store. Android: EAS baut eine APK und zeigt Link und QR-Code zum Herunterladen.
  iPhone: nur mit Apple-Developer-Konto und vorher eingetragenen Geräten; einfacher ist dort TestFlight mit production.
- **production** – für die Stores: Android-App-Bundle (.aab) für Google Play, iOS-Build für App Store und TestFlight.
  Die Build-Nummer zählt EAS selbst hoch (`appVersionSource: remote`, `autoIncrement`); die Version für Menschen
  („1.0.0“) steht in `app.json` und wird bei einer neuen Fassung von Hand erhöht.

Jedes Profil nutzt die gleichnamige Umgebung für Umgebungsvariablen auf EAS (development, preview, production). Soll
eine Store-Fassung fest mit einem Server sprechen, dort `EXPO_PUBLIC_API_URL` anlegen (Sichtbarkeit „Plain text“ – die
Adresse ist kein Geheimnis, sie steckt ohnehin in der App). Ohne sie trägt man die Adresse in der App unter 👤 Profil →
Server ein. Schlüssel und Passwörter gehören nie in `eas.json`: Das Repository ist öffentlich, der Test in
`app/test/store.test.ts` schlägt bei verdächtigen Namen und E-Mail-Adressen Alarm.

Geprüft mit EAS CLI 27.11.0 (`eas config --eas-json-only`, ohne Anmeldung): alle drei Profile für Android und iOS gültig;
die Vorlage entspricht der von `eas build:configure`, ergänzt um die Umgebungen.

## In app.json

- **App-Kennung** `com.bennitut.foodtracker` (Bundle-ID bei Apple, Paketname bei Google). Nach dem ersten Hochladen lässt
  sie sich nicht mehr ändern – vorher entscheiden, ob sie so bleiben soll.
- **Exportkontrolle:** `ios.config.usesNonExemptEncryption: false`. Die App verschlüsselt nichts selbst (https läuft über
  das Betriebssystem, `expo-crypto` liefert nur Zufallszahlen für die Geräte-ID). Damit fragt App Store Connect nicht bei
  jedem Build nach. Ändert sich das (eigene Verschlüsselung), muss der Wert auf `true`.
- **iPad:** `supportsTablet: true` – die App läuft auf dem iPad in voller Größe, dann verlangt Apple auch
  iPad-Screenshots. Wer das nicht will, stellt es auf `false` (auf dem iPad läuft dann die iPhone-Ansicht).

## Was es kostet (Stand 05.12.2026)

- **Apple Developer Program:** 99 USD im Jahr, in Landeswährung. Nötig für TestFlight und den App Store. Als
  Privatperson steht dein bürgerlicher Name als Anbieter im Store.
- **Google Play:** einmalig 25 USD. Google kann einen Ausweis und eine Kreditkarte auf deinen Namen verlangen; private
  Konten bestätigen außerdem ein Android-Gerät über die Play-Console-App.
- **Expo (EAS):** Der kostenlose Plan reicht – 15 Android- und 15 iOS-Builds im Monat (niedrige Priorität, höchstens
  45 Minuten je Build), Einreichen in die Stores inklusive.
- Kostenlos bleibt die Web-Version auf GitHub Pages; sie lässt sich wie eine App auf den Home-Bildschirm legen.

## Hürden – vor dem ersten Einreichen lesen

1. **Google Play verlangt 12 Tester:innen für 14 Tage.** Private Entwicklerkonten, die nach dem 13.11.2023 angelegt
   wurden, brauchen vor der Veröffentlichung einen geschlossenen Test mit mindestens 12 Tester:innen, die 14 Tage am
   Stück dabei sind; erst dann lässt sich „Zugriff auf Produktion“ beantragen. Also zuerst Tester:innen sammeln (Web-
   Version, Promo-Clips), dann das Google-Konto anlegen.
2. **Händlerstatus.** Beide Stores fragen, ob du als Händler (Trader) auftrittst – wer mit der App Geld verdient, etwa mit
   Premium, tut das. Händler:innen geben Anschrift, Telefonnummer und E-Mail an. Apple zeigt sie auf der Store-Seite in
   der EU, Google ab 1. März 2027 weltweit (bei privaten Konten ausdrücklich Telefonnummer und Anschrift); erklären
   müssen alle Google-Konten ihren Status bis 1. Februar 2027. Als Nicht-Händler gibst du nichts an; Apple sagt
   Kund:innen in der EU dann, dass Verbraucherrechte nicht gelten. Das hängt mit der Frage zur Telefonnummer im
   Impressum zusammen: Wer Premium über die Stores verkauft, hat sie dort ohnehin auf der Store-Seite.
3. **„🚧 Bald verfügbar“.** Ohne Server zeigt die App bei Foto-Erkennung, Import, Community usw. diesen Hinweis. Apple
   lehnt Platzhalter und unfertige Funktionen ab (Richtlinie 2.1). Vor dem Einreichen bei Apple also entweder mit
   laufendem Server einreichen oder die Hinweise in Store-Builds ausblenden (steht im Backlog unter „Ideen und
   Erkenntnisse“). Die Store-Texte beschreiben deshalb nur, was ohne Server geht; der Zusatz für die Server-Funktionen
   liegt getrennt bereit.
4. **Nutzerinhalte.** Laufen Community und öffentliche Fotos mit, verlangt Apple (Richtlinie 1.2) einen Filter gegen
   anstößige Inhalte, eine Meldefunktion mit zeitnaher Reaktion, das Sperren missbräuchlicher Nutzer:innen und eine
   Kontaktmöglichkeit. Vorhanden sind „Problem melden“, der Admin-Bereich (Fotos und Rezepte löschen, Konten sperren)
   und das Kontaktformular; einen Filter für Fotos und Texte gibt es nicht. Ob das reicht, zeigt erst die Prüfung.
5. **Konto löschen** muss in der App gehen, wenn man dort ein Konto anlegen kann (Apple, Richtlinie 5.1.1(v)) – gibt es
   unter 👤 Profil → Konto verwalten.
6. **Datenschutz-Angaben.** In App Store Connect „App-Datenschutz“, in der Play Console „Datensicherheit“ und die
   Erklärung zu Gesundheits-Apps (für FoodTracker „Ernährung und Gewichtsmanagement“; ausfüllen müssen sie alle Apps).
   Ohne Server bleibt alles auf dem Gerät; mit Server gilt Teil B der Datenschutzerklärung. Die Antworten bereitet die
   Nachtschicht als eigenen Schritt vor (Backlog).
7. **Link zur Datenschutzerklärung.** Beide Stores verlangen eine Adresse: die Web-Version,
   `https://bennitut.github.io/Bennitut/legal` (Impressum und Datenschutzerklärung, nur auf Deutsch). Online ist der
   neue Stand erst, wenn du den Nachtschicht-PR gemergt hast und der Pages-Workflow gelaufen ist.
8. **Altersfreigabe.** Fragebogen in App Store Connect bzw. der IARC-Fragebogen in der Play Console. Für FoodTracker
   zählen vor allem Nutzerinhalte (Community) und Links ins Internet (Kochvideos). Ein Mindestalter hat die App nicht
   (deine Entscheidung vom 24.11.2026).
9. **Screenshots und Grafiken.** App Store: je verlangter Größe mindestens einer, z. B. iPhone mit großem Display
   1320 × 2868 Pixel und, solange `supportsTablet` an ist, iPad 13 Zoll 2064 × 2752; App Store Connect zeigt beim
   Hochladen, welche Größen fehlen. Google Play: App-Symbol 512 × 512, Vorstellungsgrafik 1024 × 500 und mindestens zwei
   Handy-Screenshots. Aufnehmen ließen sie sich wie die Promo-Clips mit Playwright aus der Web-Version (Idee im Backlog).
10. **Name.** Ähnliche Namen gibt es viele („Food Tracker“, „FoodTrackerPro“ …); im App Store muss der Name eindeutig
    sein. Deshalb steht im Store „FoodTracker: Essen ohne Reste“ bzw. „FoodTracker: Zero-Waste Meals“, auf dem
    Home-Bildschirm weiter „FoodTracker“. Ob der Name frei ist, zeigt erst App Store Connect beim Anlegen der App.

## Ablauf, wenn du so weit bist

1. Kostenloses Expo-Konto anlegen, dann in PowerShell im Ordner `FoodTracker\app`:
   ```powershell
   npx eas-cli@latest login
   npx eas-cli@latest init   # verknüpft das Projekt mit Expo und schreibt die Projekt-ID in die App-Konfiguration
   ```
   Die Änderung danach committen (oder der Nachtschicht im PR Bescheid geben).
2. Android ausprobieren, ganz ohne Google-Konto:
   `npx eas-cli@latest build --profile preview --platform android` – EAS zeigt danach Link und QR-Code zur APK.
3. Für die Stores (Konten bei Apple bzw. Google nötig):
   `npx eas-cli@latest build --profile production --platform all`, danach
   `npx eas-cli@latest submit --platform ios` bzw. `--platform android`.
   Google: die App vorher in der Play Console anlegen und einen Dienstkonto-Schlüssel bei Expo hinterlegen; die erste
   Einreichung landet im internen Test. Apple: Die Apple-ID gibst du beim Einreichen ein (nicht in `eas.json` – das
   Repository ist öffentlich).
4. Store-Einträge ausfüllen: Texte aus `de.md` und `en.md`, Screenshots, Datenschutz-Angaben, Altersfreigabe,
   Händlerstatus, Link zur Datenschutzerklärung.

## Quellen (abgerufen am 05.12.2026)

- Expo: [eas.json](https://docs.expo.dev/build/eas-json/), [Referenz](https://docs.expo.dev/eas/json/),
  [Einreichen bei Google Play](https://docs.expo.dev/submit/android/), [Preise](https://expo.dev/pricing)
- Apple: [App-Informationen](https://developer.apple.com/help/app-store-connect/reference/app-information/) (Name,
  Untertitel), [Plattform-Informationen](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information)
  (Werbetext, Beschreibung, Schlüsselwörter in Bytes),
  [Screenshots](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications),
  [Händlerstatus (DSA)](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-compliance-information),
  [Mitgliedschaft](https://developer.apple.com/support/enrollment/),
  [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) (1.2, 2.1, 2.3.7, 5.1.1(v))
- Google: [Store-Eintrag](https://support.google.com/googleplay/android-developer/answer/13393723) (Grenzen,
  Werbewörter), [Testanforderungen für private Konten](https://support.google.com/googleplay/android-developer/answer/14151465),
  [Registrierung](https://support.google.com/googleplay/android-developer/answer/6112435),
  [Händlerstatus](https://support.google.com/googleplay/android-developer/answer/17594752),
  [Gesundheits-Apps](https://support.google.com/googleplay/android-developer/answer/14738291)
