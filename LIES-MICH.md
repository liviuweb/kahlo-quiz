# Kahlo-Quiz

Quiz des Tages und Wordle für KahloGames. Läuft im Browser und als App auf dem Handy, **auch ohne Internet**. Ergebnisse landen in KahloGames, sobald das Handy wieder online ist.

## Was es kann

- **Quiz des Tages:** 10 Fragen zu den Nachrichten der letzten Tage, je 4 Antworten. Nach jeder Antwort gibt es eine kurze Erklärung mit Quelle. Gewertet: richtige Antworten, bei Gleichstand die Zeit (die Uhr läuft nur, solange eine Frage offen ist). Jeder spielt das Quiz eines Tages einmal. Am Ende alle Antworten zum Nachlesen.
- **Wordle des Tages:** Ein deutsches Wort mit fünf Buchstaben, sechs Versuche, Ä/Ö/Ü als eigene Buchstaben. Jeder Versuch muss ein echtes Wort sein (knapp 7.000 Wörter). Ergebnis zum Teilen als Kästchen-Raster.
- **Bestenliste des Tages** aus KahloGames auf der Startseite. Sie bleibt verdeckt, bis man selbst gespielt hat.
- **Meine Statistik:** gespielte Quizze, Ø richtig, Tage am Stück; Wordle-Quote, Serie und Verteilung der Versuche.
- **Ersatzquiz:** Liegt für einen Tag keine Fragendatei vor, kommen 10 Fragen aus einem Vorrat mit Allgemeinwissen (für alle dieselben).

## Was in KahloGames ankommt

- Quiz: `game: "quiz"`, `mode: "solo"`, `daily`, `score`, `of`, `seconds`, `answers` (1/0 je Frage), `set` (`news` oder `vorrat`), `titel`, `offline`.
- Wordle: `game: "wordle"`, `mode: "solo"`, `daily`, `solved`, `guesses`, `seconds`, `rows` (Farbmuster), `word`, `offline`.
- Jedes Ergebnis hat eine feste Kennung (`qz-Datum-Spieler`, `wd-Datum-Spieler`), doppelt eingetragen wird nichts.

## Dateien (alles in einem Ordner)

```
index.html, app.js, woerter.js, sw.js, manifest.webmanifest, icon*.png, icon.svg   die App
quiz-JJJJ-MM-TT.json   ein Quiz pro Tag (leicht verschleiert, damit niemand die Antworten aus Versehen sieht)
quiz-liste.json        alle Tage mit Titel
vorrat.json            Ersatzfragen (Allgemeinwissen)
kodieren.py            macht aus einem lesbaren Quiz die Datei quiz-JJJJ-MM-TT.json
```

## Auf GitHub Pages veröffentlichen

1. Neues Repository **quiz** anlegen (öffentlich).
2. Den **Inhalt** dieses Ordners hochladen (alle Dateien, es gibt keine Unterordner).
3. **Settings → Pages** → Branch `main`, Ordner `/ (root)` → Save.
4. Nach etwa einer Minute läuft die App unter https://liviuweb.github.io/quiz/.
5. Auf dem Handy öffnen, mit dem KahloGames-Passwort entsperren, „Ich bin“ wählen, zum Home-Bildschirm hinzufügen.

Ausprobieren ohne KahloGames: https://liviuweb.github.io/quiz/?demo (Ergebnisse bleiben auf dem Gerät).

## Neue Fragen jeden Tag

Eine geplante Claude-Aufgabe schreibt jeden Morgen das Quiz und legt `quiz-<Datum>.json` ins Repository. Von Hand geht es so:

1. Lesbares Quiz als `quiz.json` schreiben (Format steht oben in `kodieren.py`, erste Antwort = richtige).
2. `python3 kodieren.py quiz.json` ausführen.
3. Die neue Datei `quiz-<Datum>.json` und `quiz-liste.json` hochladen.

## Bei Updates

`app.js`, `index.html` usw. ersetzen und in `sw.js` die Zeile `const V = 'kq-2'` hochzählen. Fragendateien brauchen das nicht.
