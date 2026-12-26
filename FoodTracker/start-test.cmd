@echo off
rem FoodTracker zum Testen starten: zuerst den neuesten Stand holen (git pull), dann den Server in einem eigenen
rem Fenster und danach Expo in diesem Fenster. Einfach doppelklicken - oder eine Verknuepfung darauf, z. B. auf dem
rem Desktop. Voraussetzungen und Anleitung: README.md, Abschnitt "Zum Testen auf dem Laptop".
rem Ohne Aktualisieren starten: start-test.cmd --ohne-pull
setlocal
cd /d "%~dp0"
title FoodTracker - Expo

rem Aktualisieren. git pull kann diese Datei selbst aendern, und cmd liest Batch-Dateien beim Ausfuehren Zeile fuer
rem Zeile von der Platte. Deshalb steht alles in einem Klammerblock, den cmd vorab komplett einliest; danach startet
rem die (vielleicht neue) Datei frisch mit --ohne-pull. Scheitert git pull an lokalen Aenderungen (meist von npm oder
rem Expo an package.json, package-lock.json, tsconfig.json), werden sie mit git stash beiseitegelegt (zurueckholen mit
rem git stash pop) und es wird noch einmal versucht.
rem Im Block keine Kommentare und in Texten runde Klammern nur mit ^ davor.
if /i not "%~1"=="--ohne-pull" (
  set "FT_GIT="
  set "FT_PULL_OK="
  git rev-parse --is-inside-work-tree >nul 2>nul && set "FT_GIT=1"
  if not defined FT_GIT (
    echo Git fehlt oder dies ist kein Git-Ordner - starte ohne Aktualisieren.
  ) else (
    echo Hole den neuesten Stand ^(git pull^) ...
    git pull --ff-only && set "FT_PULL_OK=1"
    if not defined FT_PULL_OK (
      set "FT_LOCAL="
      git diff --quiet || set "FT_LOCAL=1"
      git diff --cached --quiet || set "FT_LOCAL=1"
      if defined FT_LOCAL (
        echo Lokale Aenderungen ^(meist von npm oder Expo^) lege ich beiseite und versuche es noch einmal ...
        echo Zurueckholen mit: git stash pop
        git stash push -m "start-test.cmd: vor dem Aktualisieren beiseitegelegt"
        git pull --ff-only && set "FT_PULL_OK=1"
      )
    )
    if defined FT_PULL_OK (
      git log -1 --format="Stand: %%cd - %%s" --date=format-local:"%%d.%%m.%%Y %%H:%%M"
    ) else (
      echo.
      echo Aktualisieren hat nicht geklappt ^(Meldung oben^) - starte mit dem vorhandenen Stand.
      echo Hilfe: README.md, Abschnitt "Zum Testen auf dem Laptop".
      timeout /t 20
    )
  )
  echo.
  call "%~f0" --ohne-pull
  exit /b
)

where node >nul 2>nul
if errorlevel 1 goto :nonode

call :install server
if errorlevel 1 goto :failed
call :install app
if errorlevel 1 goto :failed

if not exist "server\.env" (
  copy /y "server\.env.example" "server\.env" >nul
  echo Einstellungen angelegt: server\.env - bei Bedarf mit dem Editor anpassen.
)

call :ffmpeg

echo.
echo Starte den Server in einem eigenen Fenster ...
start "FoodTracker - Server" /d "%~dp0server" cmd /k npm start

echo Starte Expo ...
echo   Browser: Taste w    iPhone: QR-Code mit der Kamera scannen    Android: QR-Code in Expo Go scannen
echo   Beenden: dieses Fenster und das Server-Fenster schliessen.
echo.
cd app
call npx expo start
goto :eof

:install
rem npm install nur, wenn node_modules fehlt oder sich package.json bzw. package-lock.json geaendert haben.
node "%~dp0scripts\needs-install.cjs" "%~1"
if not errorlevel 1 exit /b 0
echo.
echo Installiere die Pakete in %~1 (beim ersten Mal ein paar Minuten) ...
pushd "%~1"
call npm install --no-audit --no-fund
set rc=%errorlevel%
popd
if not "%rc%"=="0" exit /b %rc%
node "%~dp0scripts\needs-install.cjs" "%~1" --done
exit /b 0

:ffmpeg
rem Video-Import braucht ffmpeg und ffprobe. npm run ffmpeg:check sucht wie der Server beim Start: FFMPEG_PATH, PATH,
rem dann die Ordner von winget. Fehlt es, einmalig mit winget installieren - danach findet der Server es im Ordner von
rem winget, auch ohne neues Fenster. Klappt das nicht, startet trotzdem alles, nur ohne Video-Import.
rem Exit-Code der Pruefung: 0 gefunden oder nicht noetig, 1 fehlt, 2 FFMPEG_PATH in server\.env stimmt nicht.
pushd server
call npm run --silent ffmpeg:check
set rc=%errorlevel%
popd
if not "%rc%"=="1" exit /b 0
where winget >nul 2>nul
if errorlevel 1 goto :nowinget
echo Installiere ffmpeg fuer den Video-Import mit winget (einmalig, ein paar Minuten) ...
winget install --id Gyan.FFmpeg -e --source winget --accept-source-agreements --accept-package-agreements
pushd server
call npm run --silent ffmpeg:check
popd
exit /b 0

:nowinget
echo winget fehlt - ohne ffmpeg bleibt der Video-Import aus. Hilfe: README.md, Abschnitt "Video-Import mit Ton".
exit /b 0

:nonode
echo Node.js fehlt. In PowerShell installieren:
echo   winget install OpenJS.NodeJS.LTS
echo Danach dieses Fenster schliessen und start-test.cmd noch einmal doppelklicken.
pause
exit /b 1

:failed
echo.
echo npm install ist fehlgeschlagen - die Fehlermeldung steht oben.
pause
exit /b 1
