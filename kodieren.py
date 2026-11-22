#!/usr/bin/env python3
"""Kahlo-Quiz: macht aus einem lesbaren Tagesquiz die Datei quiz-JJJJ-MM-TT.json.

Aufruf:  python3 kodieren.py quiz.json
Liest das lesbare Quiz, prüft es und schreibt quiz-<datum>.json (leicht verschleiert,
damit niemand die Antworten aus Versehen sieht). Außerdem wird quiz-liste.json aktualisiert.
Alles liegt im selben Ordner wie dieses Skript.

Lesbares Format:
{
  "datum": "2026-11-23",
  "titel": "Kurzer Titel mit den Themen",
  "fragen": [
    {"f": "Frage?", "a": ["richtige Antwort", "falsch", "falsch", "falsch"], "info": "Ein, zwei Sätze Erklärung.", "quelle": "https://…"}
  ]
}
Die erste Antwort ist immer die richtige, die App mischt sie.
"""
import base64, json, os, re, sys

KEY = b'kahlo-quiz'
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = HERE


def encode(obj):
    raw = json.dumps(obj, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    return base64.b64encode(bytes(b ^ KEY[i % len(KEY)] for i, b in enumerate(raw))).decode()


def decode(s):
    raw = base64.b64decode(s)
    return json.loads(bytes(b ^ KEY[i % len(KEY)] for i, b in enumerate(raw)).decode('utf-8'))


def check(q):
    errs = []
    if not re.fullmatch(r'\d{4}-\d{2}-\d{2}', str(q.get('datum', ''))):
        errs.append('datum fehlt oder ist nicht JJJJ-MM-TT')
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
    return errs


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    q = json.load(open(sys.argv[1], encoding='utf-8'))
    errs = check(q)
    if errs:
        print('Nicht gespeichert:\n- ' + '\n- '.join(errs))
        sys.exit(2)
    path = os.path.join(OUT, 'quiz-' + q['datum'] + '.json')
    json.dump({'v': 1, 'datum': q['datum'], 'd': encode(q)}, open(path, 'w', encoding='utf-8'))
    assert decode(json.load(open(path))['d']) == q
    lp = os.path.join(OUT, 'quiz-liste.json')
    try:
        lst = json.load(open(lp, encoding='utf-8'))
    except Exception:
        lst = []
    lst = [x for x in lst if x.get('datum') != q['datum']]
    lst.append({'datum': q['datum'], 'titel': q['titel']})
    lst.sort(key=lambda x: x['datum'], reverse=True)
    json.dump(lst, open(lp, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    print('gespeichert:', os.path.normpath(path))


if __name__ == '__main__':
    main()
