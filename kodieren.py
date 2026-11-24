#!/usr/bin/env python3
"""Kahlo-Quiz: macht aus einem lesbaren Tagesquiz die Datei quiz-JJJJ-MM-TT.json
(Nachrichten) oder wissen-JJJJ-MM-TT.json (Allgemeinwissen).

Aufruf:
  python3 kodieren.py quiz.json      prüfen, Wiederholungen suchen, speichern
  python3 kodieren.py --bisher       alle bisherigen Fragen auflisten (zum Abgleichen vor dem Schreiben)
  --ordner PFAD                      zusätzlich: im angegebenen Ordner arbeiten statt im Ordner des Skripts

Liest das lesbare Quiz, prüft es und schreibt die Datei (leicht verschleiert, damit niemand
die Antworten aus Versehen sieht). quiz-liste.json wird aus allen vorhandenen Quizdateien neu erstellt.
Gespeichert wird nur, wenn keine Frage einer Frage von einem anderen Tag (oder aus vorrat.json) gleicht.
Alles liegt im selben Ordner wie dieses Skript.

Lesbares Format:
{
  "datum": "2026-11-23",
  "art": "news",                      (news = Nachrichten, wissen = Allgemeinwissen; fehlt = news)
  "titel": "Kurzer Titel mit den Themen",
  "fragen": [
    {"f": "Frage?", "a": ["richtige Antwort", "falsch", "falsch", "falsch"], "info": "Ein, zwei Sätze Erklärung.", "quelle": "https://…"}
  ]
}
Die erste Antwort ist immer die richtige, die App mischt sie. "quelle" ist bei news Pflicht.
"""
import base64, difflib, glob, json, os, re, sys

KEY = b'kahlo-quiz'
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = HERE
PREFIX = {'news': 'quiz-', 'wissen': 'wissen-'}


def encode(obj):
    raw = json.dumps(obj, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    return base64.b64encode(bytes(b ^ KEY[i % len(KEY)] for i, b in enumerate(raw))).decode()


def decode(s):
    raw = base64.b64decode(s)
    return json.loads(bytes(b ^ KEY[i % len(KEY)] for i, b in enumerate(raw)).decode('utf-8'))


def norm(s):
    s = str(s).lower().replace('ß', 'ss')
    s = re.sub(r'[„“”"\'’‚‘«»()\[\]?!.,:;–—-]', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()


def bisher(skip=None):
    """Alle Fragen aus früheren Dateien: Liste von (herkunft, frage, richtige antwort)."""
    out = []
    for art, pre in PREFIX.items():
        for p in sorted(glob.glob(os.path.join(OUT, pre + '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9].json'))):
            datum = os.path.basename(p)[len(pre):-5]
            if skip == (datum, art):
                continue
            try:
                q = decode(json.load(open(p, encoding='utf-8'))['d'])
            except Exception:
                continue
            for x in q.get('fragen', []):
                out.append((datum + ' ' + art, x.get('f', ''), (x.get('a') or [''])[0]))
    vp = os.path.join(OUT, 'vorrat.json')
    if os.path.exists(vp):
        try:
            for x in decode(json.load(open(vp, encoding='utf-8'))['d']).get('fragen', []):
                out.append(('vorrat', x.get('f', ''), (x.get('a') or [''])[0]))
        except Exception:
            pass
    return out


def gleich(f1, a1, f2, a2):
    n1, n2 = norm(f1), norm(f2)
    if n1 == n2:
        return True
    r = difflib.SequenceMatcher(None, n1, n2).ratio()
    if r >= 0.8:
        return True
    return norm(a1) == norm(a2) and r >= 0.55


def check(q):
    errs = []
    if not re.fullmatch(r'\d{4}-\d{2}-\d{2}', str(q.get('datum', ''))):
        errs.append('datum fehlt oder ist nicht JJJJ-MM-TT')
    if q.get('art', 'news') not in PREFIX:
        errs.append('art muss news oder wissen sein')
    if not str(q.get('titel', '')).strip():
        errs.append('titel fehlt')
    fr = q.get('fragen') or []
    if len(fr) != 10:
        errs.append(f'es müssen genau 10 Fragen sein, sind {len(fr)}')
    for i, x in enumerate(fr, 1):
        a = x.get('a') or []
        if not str(x.get('f', '')).strip():
            errs.append(f'Frage {i}: Text fehlt')
        if len(a) != 4 or any(not str(y).strip() for y in a):
            errs.append(f'Frage {i}: es braucht genau 4 Antworten')
        elif len(set(s.strip().lower() for s in a)) != 4:
            errs.append(f'Frage {i}: Antworten doppelt')
        if not str(x.get('info', '')).strip():
            errs.append(f'Frage {i}: info fehlt')
        if q.get('art', 'news') == 'news' and not str(x.get('quelle', '')).startswith('http'):
            errs.append(f'Frage {i}: quelle fehlt')
    for i, x in enumerate(fr, 1):
        for j, y in enumerate(fr[i:], i + 1):
            if gleich(x.get('f', ''), (x.get('a') or [''])[0], y.get('f', ''), (y.get('a') or [''])[0]):
                errs.append(f'Frage {i} und {j} sind fast gleich')
    return errs


def wiederholungen(q):
    alt = bisher(skip=(q['datum'], q.get('art', 'news')))
    errs = []
    for i, x in enumerate(q['fragen'], 1):
        for wo, f, a in alt:
            if gleich(x['f'], x['a'][0], f, a):
                errs.append(f'Frage {i} gab es schon ({wo}): „{f}“ – {a}')
                break
    return errs


def main():
    global OUT
    if '--ordner' in sys.argv:
        i = sys.argv.index('--ordner')
        OUT = os.path.abspath(sys.argv[i + 1])
        del sys.argv[i:i + 2]
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    if sys.argv[1] == '--bisher':
        for wo, f, a in bisher():
            print(f'{wo} | {f} | {a}')
        return
    q = json.load(open(sys.argv[1], encoding='utf-8'))
    errs = check(q)
    if errs:
        print('Nicht gespeichert:\n- ' + '\n- '.join(errs))
        sys.exit(2)
    errs = wiederholungen(q)
    if errs:
        print('Nicht gespeichert, diese Fragen wiederholen sich (bitte ersetzen):\n- ' + '\n- '.join(errs))
        sys.exit(3)
    art = q.get('art', 'news')
    path = os.path.join(OUT, PREFIX[art] + q['datum'] + '.json')
    json.dump({'v': 1, 'datum': q['datum'], 'art': art, 'd': encode(q)}, open(path, 'w', encoding='utf-8'))
    assert decode(json.load(open(path))['d']) == q
    liste()
    print('gespeichert:', os.path.normpath(path))


def liste():
    """quiz-liste.json aus allen Quizdateien im Ordner neu bauen (so fehlt nie ein Tag)."""
    lst = []
    for art, pre in PREFIX.items():
        for p in glob.glob(os.path.join(OUT, pre + '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9].json')):
            try:
                q = decode(json.load(open(p, encoding='utf-8'))['d'])
            except Exception:
                continue
            lst.append({'datum': os.path.basename(p)[len(pre):-5], 'art': art, 'titel': q.get('titel', '')})
    lst.sort(key=lambda x: (x['datum'], x['art'] == 'news'), reverse=True)
    json.dump(lst, open(os.path.join(OUT, 'quiz-liste.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)


if __name__ == '__main__':
    main()
