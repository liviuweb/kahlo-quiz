# Kahlo-Quiz

Zwei Quizze am Tag (Nachrichten und Allgemeinwissen) und ein Wordle für KahloGames. Ein neuer Tag beginnt um 6 Uhr deutscher Zeit. Läuft im Browser und als App auf dem Handy, **auch ohne Internet**. Ergebnisse landen in KahloGames, sobald das Handy wieder online ist.

## Was es kann

- **Nachrichtenquiz:** 10 Fragen zu den Nachrichten der letzten Tage, je 4 Antworten. Nach jeder Antwort gibt es eine kurze Erklärung mit Quelle. Gewertet: richtige Antworten, bei Gleichstand die Zeit (die Uhr läuft nur, solange eine Frage offen ist). Am Ende alle Antworten zum Nachlesen.
- **Allgemeinwissen:** jeden Tag 10 neue Fragen, gleiche Regeln, eigene Tageswertung.
- **Keine Wiederholungen:** `kodieren.py` speichert ein Quiz nur, wenn keine Frage einer Frage von einem anderen Tag (oder aus `vorrat.json`) gleicht.
- **Nachspielen:** Oben auf der Startseite einen der letzten 30 Tage antippen. Nachgespielte Ergebnisse zählen für diesen Tag und kommen in KahloGames mit `late: true` und `playedAt` an. Jedes Quiz und jedes Wort spielt man einmal.
- **Wordle des Tages:** Ein deutsches Wort mit fünf Buchstaben, sechs Versuche. Seit dem 2.12.2026 ohne Umlaute (keine Lösungswörter mit Ä/Ö/Ü, Tastatur ohne Ä/Ö/Ü); ältere Tage zum Nachspielen bleiben unverändert. Ab dem 4.12.2026 zeigt die Tastatur doppelte Buchstaben: Sobald ein Buchstabe eingegeben wurde, der mehrmals im Wort steht, ist seine Taste geteilt, ein Teil pro Vorkommen, grün für gefundene, gelb für noch offene Stellen. Jeder Versuch muss ein echtes Wort sein (knapp 7.000 Wörter). Ergebnis zum Teilen als Kästchen-Raster.
- **Bestenliste des Tages** aus KahloGames auf der Startseite. Sie bleibt verdeckt, bis man selbst gespielt hat.
- **Meine Statistik:** gespielte Quizze, Ø richtig, Tage am Stück; Wordle-Quote, Serie und Verteilung der Versuche.
- **Reserve:** Fehlt das Allgemeinwissen von heute, kommen 10 Fragen aus `vorrat.json`, der Reihe nach, damit sich nichts sofort wiederholt. Fehlt das Nachrichtenquiz, steht dort „kommt um 6 Uhr“.

## Was in KahloGames ankommt

- Quiz: `game: "quiz"`, `mode: "solo"`, `daily`, `score`, `of`, `seconds`, `answers` (1/0 je Frage), `set` (`news`, `wissen`; früher `vorrat`), `titel`, `offline`, bei Nachgespieltem `late`, `playedAt`.
- Wordle: `game: "wordle"`, `mode: "solo"`, `daily`, `solved`, `guesses`, `seconds`, `rows` (Farbmuster), `word`, `offline`.
- Jedes Ergebnis hat eine feste Kennung (`qn-Datum-Spieler` Nachrichten, `qw-Datum-Spieler` Allgemeinwissen, `wd-Datum-Spieler` Wordle; ältere Quizze `qz-…`), doppelt eingetragen wird nichts.

## Dateien (alles in einem Ordner)

```
index.html, app.js, woerter.js, sw.js, manifest.webmanifest, icon*.png, icon.svg   die App
quiz-JJJJ-MM-TT.json   Nachrichtenquiz eines Tages (leicht verschleiert, damit niemand die Antworten aus Versehen sieht)
wissen-JJJJ-MM-TT.json Allgemeinwissen eines Tages
quiz-liste.json        alle Quizze mit Datum, Art (news/wissen) und Titel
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

Eine geplante Claude-Aufgabe schreibt jeden Morgen vor 6 Uhr beide Quizze und legt `quiz-<Datum>.json` und `wissen-<Datum>.json` ins Repository. Von Hand geht es so:

1. `python3 kodieren.py --bisher` zeigt alle bisherigen Fragen.
2. Lesbares Quiz als `quiz.json` schreiben (Format steht oben in `kodieren.py`, erste Antwort = richtige, `"art": "news"` oder `"wissen"`).
3. `python3 kodieren.py quiz.json` ausführen. Meldet es Wiederholungen, die genannten Fragen ersetzen.
4. Die neue Datei und `quiz-liste.json` hochladen.

## Bei Updates

`app.js`, `index.html` usw. ersetzen und in `sw.js` die Zeile `const V = 'kq-3'` hochzählen (und `app.js?v=…` in `index.html` und `sw.js`). Fragendateien brauchen das nicht.
