/* Kahlo-Quiz: Tagesquiz (10 Fragen) und Tageswordle für KahloGames.
   Läuft offline, Ergebnisse gehen an KahloGames (Google Apps Script), sobald Internet da ist. */
(function () {
  'use strict';
  var KG_URL = 'https://script.google.com/macros/s/AKfycbxg-z_7PdvjCCRbXHn2b0T-bmd5GYHCjL2-jr5aM2wy3f5Nri9J7R66hWlfDBR04rICyw/exec';
  var DEMO = /[?&]demo\b/.test(location.search) || !KG_URL;
  var QKEY = 'kahlo-quiz', N_Q = 10, W_TRIES = 6;

  /* ---------- Kleinkram ---------- */
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var P = DEMO ? 'kqd.' : 'kq.';
  var ls = {
    get: function (k, d) { try { var v = localStorage.getItem(P + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(P + k, JSON.stringify(v)); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(P + k); } catch (e) {} }
  };
  var pad = function (n) { return String(n).padStart(2, '0'); };
  var isoOf = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  // Ein Spieltag beginnt um 6 Uhr deutscher Zeit. Vorher gilt noch der Vortag.
  var START = '2026-11-22', BACK = 30, SWITCH_H = 6;
  var berlinFmt = (function () { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }); } catch (e) { return null; } })();
  function berlinIso(ms) {
    if (berlinFmt && berlinFmt.formatToParts) { var o = {}; berlinFmt.formatToParts(new Date(ms)).forEach(function (p) { o[p.type] = p.value; }); return o.year + '-' + o.month + '-' + o.day; }
    return isoOf(new Date(ms));
  }
  var todayStr = function () { return berlinIso(Date.now() - SWITCH_H * 36e5); };
  var dayNum = function (iso) { var p = iso.split('-').map(Number); return Math.round(Date.UTC(p[0], p[1] - 1, p[2]) / 864e5); };
  var addDays = function (iso, n) { var x = new Date((dayNum(iso) + n) * 864e5); return x.getUTCFullYear() + '-' + pad(x.getUTCMonth() + 1) + '-' + pad(x.getUTCDate()); };
  // Tage, die man spielen darf: heute und bis zu 30 Tage zurück, nicht vor dem Start.
  function playDays() { var t = todayStr(), out = []; for (var i = 0; i < BACK; i++) { var d = addDays(t, -i); if (d < START) break; out.push(d); } return out; }
  var canPlay = function (day) { return playDays().indexOf(day) >= 0; };
  var WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  var fmtDate = function (iso) { var p = iso.split('-').map(Number), d = new Date(p[0], p[1] - 1, p[2]); return WD[d.getDay()] + ', ' + pad(p[2]) + '.' + pad(p[1]) + '.'; };
  var fmtTime = function (sec) { sec = Math.max(0, Math.round(+sec || 0)); var m = Math.floor(sec / 60); return m + ':' + pad(sec % 60); };
  var online = function () { return navigator.onLine !== false; };
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { var a = hash(String(seed)); return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function shuffle(arr, seed) { var r = rng(seed), a = arr.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function unxor(b64, key) { var bin = atob(b64), k = new TextEncoder().encode(key), out = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i) ^ k[i % k.length]; return new TextDecoder().decode(out); }
  var ICON = {
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    cloud: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18a5 5 0 1 1 .9-9.9A6 6 0 0 1 19 10a4 4 0 0 1-1 8z"/></svg>'
  };
  var toastT;
  function toast(msg, ms) { var el = $('#toast'); if (!el) return; el.textContent = msg; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove('show'); }, ms || 1800); }

  /* ---------- KahloGames ---------- */
  function demoCall(action, data) {
    var db = ls.get('demodb', { players: [{ id: 'p1', name: 'Livius' }, { id: 'p2', name: 'Julia' }, { id: 'p3', name: 'Roland' }], matches: [] });
    if (action === 'login') return { ok: true };
    if (action === 'load') return { ok: true, players: db.players, matches: db.matches };
    if (action === 'saveMatch') { var m = data.match, i = db.matches.findIndex(function (x) { return x.id === m.id; }); if (i >= 0) db.matches[i] = m; else db.matches.push(m); ls.set('demodb', db); return { ok: true, match: m }; }
    return { ok: false, error: 'Unbekannt' };
  }
  function call(action, data) {
    data = data || {};
    var body = Object.assign({ action: action, pw: data.pw || ls.get('pw') }, data);
    if (DEMO) return new Promise(function (res, rej) { setTimeout(function () { var r = demoCall(action, body); r.ok ? res(r) : rej(new Error(r.error)); }, 250); });
    return fetch(KG_URL, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'text/plain;charset=utf-8' } })
      .then(function (r) { return r.json(); }, function () { var e = new Error('Keine Verbindung zu KahloGames.'); e.code = 'net'; throw e; })
      .then(function (r) { if (!r.ok) { var e = new Error(r.error || 'Fehler'); e.code = r.code; throw e; } return r; });
  }

  /* ---------- Zustand ---------- */
  // Zwei Quizze pro Tag: Nachrichten (quiz-JJJJ-MM-TT.json) und Allgemeinwissen (wissen-JJJJ-MM-TT.json).
  var QK = {
    news: { name: 'Nachrichten', title: 'Nachrichtenquiz', file: 'quiz-', cache: 'qz.', state: 'qsn.', idp: 'qn-', icon: '?', cls: 'q', desc: '10 Fragen zu den Nachrichten der letzten Tage.' },
    wissen: { name: 'Allgemeinwissen', title: 'Allgemeinwissen', file: 'wissen-', cache: 'qw.', state: 'qsw.', idp: 'qw-', icon: '!', cls: 'k', desc: '10 Fragen zum Allgemeinwissen, jeden Tag neue.' }
  };
  var KINDS = ['news', 'wissen', 'wordle'];
  var App = { view: 'home', tab: 'news', day: null, me: ls.get('me', null), players: ls.get('players', []), board: ls.get('board', []), list: ls.get('list', null), syncing: false, syncErr: '', modal: null, q: null, timer: null };
  var results = function () { return ls.get('results', []); };
  var saveResults = function (r) { ls.set('results', r); };
  var pending = function () { return results().filter(function (r) { return !r.synced && r.pid; }); };
  function addResult(r) { var all = results().filter(function (x) { return x.id !== r.id; }); all.push(r); saveResults(all); }
  // Ältere Ersatzquizze (set "vorrat") zählen als Allgemeinwissen.
  var kindOf = function (r) { return r.game === 'wordle' ? 'wordle' : r.set === 'news' ? 'news' : 'wissen'; };
  var myResults = function (kind) { return results().filter(function (r) { return kindOf(r) === kind && (!App.me || r.pid === App.me.id); }); };
  var curDay = function () { if (!App.day || !canPlay(App.day)) App.day = todayStr(); return App.day; };

  function toMatch(r) {
    var m = { id: r.id, game: r.game, mode: 'solo', date: r.daily, daily: r.daily, players: [r.pid], names: {}, winners: r.game === 'wordle' && !r.solved ? [] : [r.pid], totals: {}, seconds: r.seconds, offline: !!r.offline, source: 'kahlo-quiz', tags: [] };
    m.names[r.pid] = r.name;
    if (r.game === 'quiz') {
      Object.assign(m, { score: r.score, of: r.of, answers: r.answers, set: r.set, titel: r.titel, solved: true });
      m.totals[r.pid] = r.score;
      m.tags = [r.score + ' / ' + r.of, r.set === 'news' ? 'Nachrichten' : 'Allgemeinwissen'];
      if (r.score === r.of) m.tags.push('Perfekt');
    } else {
      Object.assign(m, { solved: r.solved, guesses: r.solved ? r.guesses : 0, rows: r.rows, word: r.word });
      m.totals[r.pid] = r.solved ? r.guesses : 0;
      m.tags = [r.solved ? r.guesses + ' / 6' : 'nicht gelöst'];
    }
    if (r.late) { m.late = true; m.playedAt = r.playedAt || r.at; m.tags.push('Nachgespielt'); }
    if (r.offline) m.tags.push('Offline gespielt');
    return m;
  }
  var syncT;
  function sync() {
    if (App.syncing) { App.again = true; return Promise.resolve(); }
    var todo = pending();
    if (!online()) { refreshStatus(); return Promise.resolve(); }
    App.syncing = true; App.syncErr = ''; refreshStatus();
    var chain = Promise.resolve();
    todo.forEach(function (r) {
      chain = chain.then(function () {
        return call('saveMatch', { match: toMatch(r) }).then(function () {
          var all = results(); all.forEach(function (x) { if (x.id === r.id) x.synced = true; }); saveResults(all);
        });
      });
    });
    return chain.then(loadBoard).catch(function (e) {
      App.syncErr = e.code === 'net' ? '' : 'Übertragen hat nicht geklappt: ' + e.message;
      if (e.code === 'auth') { ls.del('pw'); location.reload(); }
    }).then(function () {
      App.syncing = false; refreshStatus();
      $$('[data-sync-id]').forEach(function (el) { var x = results().find(function (r) { return r.id === el.dataset.syncId; }); if (x && x.synced) el.textContent = 'In KahloGames eingetragen.'; });
      if (App.view === 'home') { if (document.activeElement && document.activeElement.id === 'me') renderBoard(); else home(); }
      clearTimeout(syncT);
      if (App.again && online()) { App.again = false; return sync(); }
      if (pending().length) syncT = setTimeout(sync, 60000);
    });
  }
  function loadBoard() {
    return call('load').then(function (r) {
      App.players = (r.players || []).map(function (p) { return { id: p.id, name: p.name, premium: !!(p.looks && p.looks.premium) }; }).sort(function (a, b) { return a.name.localeCompare(b.name, 'de'); });
      ls.set('players', App.players);
      var cut = dayNum(todayStr()) - 60;
      App.board = (r.matches || []).filter(function (m) { return (m.game === 'quiz' || m.game === 'wordle') && m.daily && dayNum(m.daily) >= cut; })
        .map(function (m) { var pid = (m.players || [])[0]; return { id: m.id, game: m.game, set: m.set, daily: m.daily, pid: pid, name: (m.names && m.names[pid]) || '', score: m.score, of: m.of, seconds: m.seconds, solved: m.solved, guesses: m.guesses, word: m.word, late: !!m.late }; });
      ls.set('board', App.board);
      if (App.me) { var p = App.players.find(function (x) { return x.id === App.me.id; }); if (p && p.name !== App.me.name) { App.me.name = p.name; ls.set('me', App.me); } }
    });
  }
  function boardFor(kind, day) {
    var map = {};
    App.board.forEach(function (b) { if (kindOf(b) === kind && b.daily === day && b.pid) map[b.pid] = b; });
    results().forEach(function (r) { if (kindOf(r) === kind && r.daily === day && r.pid) map[r.pid] = { pid: r.pid, name: r.name, score: r.score, seconds: r.seconds, solved: r.solved, guesses: r.guesses, late: !!r.late }; });
    var list = Object.keys(map).map(function (k) { var b = map[k]; var p = App.players.find(function (x) { return x.id === b.pid; }); if (p) b.name = p.name; return b; });
    if (kind !== 'wordle') list.sort(function (a, b) { return (b.score - a.score) || (a.seconds - b.seconds); });
    else list.sort(function (a, b) { return ((b.solved ? 1 : 0) - (a.solved ? 1 : 0)) || ((a.guesses || 9) - (b.guesses || 9)) || (a.seconds - b.seconds); });
    return list;
  }

  /* ---------- Fragen laden ---------- */
  function fetchJson(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) { if (r.status === 404) { var e = new Error('fehlt'); e.code = 404; throw e; } if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }
  // Welche Tage haben welches Quiz? (quiz-liste.json, Einträge ohne "art" sind Nachrichten)
  function loadList() {
    return fetchJson('quiz-liste.json').then(function (l) { App.list = Array.isArray(l) ? l : []; ls.set('list', App.list); return App.list; });
  }
  function listed(kind, day) {
    if (!App.list) return null;
    return App.list.some(function (x) { return x.datum === day && (x.art || 'news') === kind; });
  }
  function hasStarted(kind, day) { var st = ls.get(QK[kind].state + day); return !!(st && (st.answers.length || st.qStart)); }
  function vorrat(day) {
    // Reserve, falls das Allgemeinwissen von heute fehlt: läuft der Reihe nach durch, damit sich nichts sofort wiederholt.
    return fetchJson('vorrat.json').then(function (f) {
      var v = JSON.parse(unxor(f.d, QKEY)), all = shuffle(v.fragen, 'vorrat'), s = (dayNum(day) * N_Q) % all.length, pick = [];
      for (var i = 0; i < N_Q; i++) pick.push(all[(s + i) % all.length]);
      return { datum: day, titel: 'Allgemeinwissen (Reserve)', set: 'vorrat', fragen: pick };
    });
  }
  function loadQuiz(kind, day) {
    var K = QK[kind], cached = ls.get(K.cache + day);
    if (cached && kind === 'news' && cached.set !== 'news') cached = null;          // alter Zwischenspeicher vom Ersatzquiz
    if (cached && (cached.set !== 'vorrat' || hasStarted(kind, day) || !online())) return Promise.resolve(cached);
    return fetchJson(K.file + day + '.json').then(function (f) {
      var q = JSON.parse(unxor(f.d, QKEY)); q.set = kind; return q;
    }).catch(function (e) {
      if (cached) return cached;
      if (e.code === 404 && kind === 'wissen' && day === todayStr()) return vorrat(day);
      throw e;
    }).then(function (q) {
      if (q === cached) return q;
      q.fragen = q.fragen.map(function (x, i) {
        var order = shuffle([0, 1, 2, 3], (kind === 'news' ? '' : kind + '-') + day + '-' + i);
        return { f: x.f, a: order.map(function (k) { return x.a[k]; }), r: order.indexOf(0), info: x.info, quelle: x.quelle || '' };
      });
      ls.set(K.cache + day, q);
      return q;
    });
  }
  function prefetch() {
    if (!online()) return;
    loadList().then(function () {
      var days = playDays(), chain = Promise.resolve();
      days.forEach(function (d) {
        ['news', 'wissen'].forEach(function (k) {
          var c = ls.get(QK[k].cache + d);
          if ((listed(k, d) && (!c || c.set === 'vorrat')) || (k === 'wissen' && d === days[0] && !c)) chain = chain.then(function () { return loadQuiz(k, d).catch(function () {}); });
        });
      });
      return chain;
    }).catch(function () {}).then(function () { if (App.view === 'home') renderDays(); });
  }

  /* ---------- Wordle ---------- */
  var SOL = null, OK = null;
  function words() {
    if (!SOL) { SOL = unxor(window.KW.sol, 'kahlo-wort').split(' '); OK = new Set(window.KW.ok.split(' ')); SOL.forEach(function (w) { OK.add(w); }); }
    return { sol: SOL, ok: OK };
  }
  // Ab NO_UML gibt es keine Wörter mit Ä/Ö/Ü mehr (wie beim Spiegel-Wordle). Frühere Tage bleiben, wie sie waren.
  var NO_UML = '2026-12-02', UML = /[äöü]/;
  var noUml = function (day) { return day >= NO_UML; };
  function wordOf(day) {
    var s = words().sol, n = s.length, at = function (i) { return s[((i % n) + n) % n]; };
    var i = dayNum(day) - dayNum(window.KW.start);
    if (!noUml(day)) return at(i);
    // Ab dem Stichtag der Reihe nach weiter, Wörter mit Umlaut werden übersprungen.
    var j = dayNum(NO_UML) - dayNum(window.KW.start), left = dayNum(day) - dayNum(NO_UML);
    while (UML.test(at(j))) j++;
    while (left > 0) { j++; if (!UML.test(at(j))) left--; }
    return at(j);
  }
  function evaluate(guess, sol) {
    var g = Array.from(guess), s = Array.from(sol), res = ['x', 'x', 'x', 'x', 'x'], left = {};
    for (var i = 0; i < 5; i++) { if (g[i] === s[i]) res[i] = 'g'; else left[s[i]] = (left[s[i]] || 0) + 1; }
    for (var j = 0; j < 5; j++) if (res[j] !== 'g' && left[g[j]]) { res[j] = 'y'; left[g[j]]--; }
    return res.join('');
  }

  /* ---------- Status & Start ---------- */
  function statusLine() {
    var n = pending().length;
    if (DEMO) return '<p class="status wait">' + ICON.cloud + '<span>Demo-Modus: nichts geht an KahloGames</span></p>';
    if (!online()) return '<p class="status off">' + ICON.cloud + '<span>Offline' + (n ? ' · ' + (n === 1 ? '1 Ergebnis wartet' : n + ' Ergebnisse warten') + ' auf Internet' : ' · Spielen geht trotzdem') + '</span></p>';
    if (App.syncing) return '<p class="status wait">' + ICON.cloud + '<span>Gleiche mit KahloGames ab …</span></p>';
    if (App.syncErr) return '<p class="status err">' + ICON.cloud + '<span>' + esc(App.syncErr) + '</span><button class="link" data-a="sync">Nochmal</button></p>';
    if (n) return '<p class="status wait">' + ICON.cloud + '<span>' + (n === 1 ? '1 Ergebnis' : n + ' Ergebnisse') + ' noch nicht übertragen</span><button class="link" data-a="sync">Jetzt</button></p>';
    return '<p class="status ok">' + ICON.cloud + '<span>Mit KahloGames abgeglichen</span></p>';
  }
  function refreshStatus() { var el = $('#status'); if (el) el.innerHTML = statusLine(); }

  // Gespielt? Erst auf diesem Gerät, sonst in KahloGames (z. B. auf einem anderen Handy gespielt).
  function myDone(kind, day) {
    if (!App.me) return null;
    var r = results().find(function (x) { return kindOf(x) === kind && x.daily === day && x.pid === App.me.id; });
    if (r) return r;
    var b = App.board.find(function (x) { return kindOf(x) === kind && x.daily === day && x.pid === App.me.id; });
    if (!b) return null;
    return { id: b.id, game: b.game, set: b.set, daily: day, pid: b.pid, name: b.name, score: b.score, of: b.of || N_Q, seconds: b.seconds, solved: b.solved, guesses: b.guesses, word: b.word || (kind === 'wordle' ? wordOf(day) : ''), rows: [], answers: null, late: b.late, synced: true, remote: true };
  }
  function place(kind, day) { var l = boardFor(kind, day), i = App.me ? l.findIndex(function (b) { return b.pid === App.me.id; }) : -1; return i < 0 ? null : { p: i + 1, n: l.length }; }

  function streak(list, ok) {
    var days = new Set(list.filter(ok || function () { return true; }).map(function (r) { return dayNum(r.daily); })), t = dayNum(todayStr()), n = 0;
    if (!days.has(t)) t--;
    while (days.has(t)) { n++; t--; }
    return n;
  }

  function quizCard(kind, day) {
    var K = QK[kind], d = myDone(kind, day), st = ls.get(K.state + day), p = place(kind, day), av = listed(kind, day), today = day === todayStr();
    var started = st && st.answers && st.answers.length;
    var na = !d && !started && av === false && !(kind === 'wissen' && today);
    var body;
    if (d) body = '<h2>' + d.score + ' von ' + (d.of || N_Q) + ' richtig</h2><p>' + K.name + ' · ' + fmtTime(d.seconds) + (p && p.n > 1 ? ' · Platz ' + p.p + ' von ' + p.n : '') + '</p><span class="go">Ergebnis ansehen</span>';
    else if (na) body = '<h2>' + K.title + '</h2><p>' + (today ? 'Kommt jeden Morgen um 6 Uhr. Gleich nochmal reinschauen.' : 'Für diesen Tag gibt es kein ' + (kind === 'news' ? 'Nachrichtenquiz' : 'Allgemeinwissen-Quiz') + '.') + '</p>';
    else body = '<h2>' + K.title + '</h2><p>' + (started ? 'Angefangen: Frage ' + (st.answers.length + 1) + ' von ' + N_Q + '. Die Uhr läuft.' : K.desc + ' Richtig zählt, bei Gleichstand die Zeit.') + '</p><span class="go">' + (started ? 'Weiterspielen' : 'Los geht’s') + ' →</span>';
    return '<button class="card game ' + K.cls + (d ? ' done' : '') + (na ? ' na' : '') + '" data-a="quiz" data-v="' + kind + '"><span class="gi">' + K.icon + '</span><div>' + body + '</div></button>';
  }
  function wordleCard(day) {
    var wd = myDone('wordle', day), ws = ls.get('ws.' + day), wp = place('wordle', day);
    var body = wd ? '<h2>' + (wd.solved ? 'Gelöst in ' + wd.guesses + ' / 6' : 'Diesmal nicht') + '</h2><p>' + (wd.solved ? fmtTime(wd.seconds) : 'Das Wort war ' + esc(String(wd.word || '').toUpperCase())) + (wp && wp.n > 1 ? ' · Platz ' + wp.p + ' von ' + wp.n : '') + '</p><span class="go">Ergebnis ansehen</span>'
      : '<h2>Wordle</h2><p>' + (ws && ws.guesses.length ? 'Angefangen: ' + ws.guesses.length + ' von 6 Versuchen.' : 'Ein Wort mit fünf Buchstaben, sechs Versuche.') + '</p><span class="go">' + (ws && ws.guesses.length ? 'Weiterspielen' : 'Raten') + ' →</span>';
    return '<button class="card game w ' + (wd ? 'done' : '') + '" data-a="wordle"><span class="gi">W</span><div>' + body + '</div></button>';
  }
  function daysHtml() {
    var sel = curDay(), t = todayStr();
    return playDays().map(function (d) {
      var p = d.split('-'), dt = new Date(+p[0], +p[1] - 1, +p[2]);
      var dot = function (kind, cls) {
        if (myDone(kind, d)) return '<u class="' + cls + ' on"></u>';
        var av = kind === 'wordle' ? true : listed(kind, d);
        if (av === false && !(kind === 'wissen' && d === t)) return '<u class="' + cls + ' na"></u>';
        return '<u class="' + cls + '"></u>';
      };
      return '<button class="day" data-a="day" data-v="' + d + '" aria-pressed="' + (d === sel) + '"><b>' + (d === t ? 'Heute' : WD[dt.getDay()]) + '</b><span>' + pad(p[2]) + '.' + pad(p[1]) + '.</span><i class="dots">' + dot('news', 'n') + dot('wissen', 'k') + dot('wordle', 'w') + '</i></button>';
    }).join('');
  }
  function renderDays() { var el = $('#days'); if (el) el.innerHTML = daysHtml(); }

  // Link zurück zur Punkteverwaltung
  var kgBack = function (g) { return '<a class="kgback" href="https://liviuweb.github.io/kahlogames/#/g/' + g + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>Zur Punkteverwaltung</a>'; };

  function home() {
    App.view = 'home'; stopTimer();
    var t = todayStr(), day = curDay(), me = App.me, players = App.players, late = day !== t;
    $('#app').innerHTML = '<main class="page home">' + kgBack('quiz') +
      '<header class="hero"><div class="logo">?</div><div><h1>Kahlo<span>Quiz</span></h1><p>Zwei Quizze und ein Wort. Jeden Tag ab 6 Uhr.</p></div></header>' +
      '<div id="status">' + statusLine() + '</div>' +
      '<section class="card who"><label for="me">Ich bin</label>' +
      (players.length ? '<select id="me" data-ch="me"><option value="">bitte wählen</option>' + players.map(function (p) { return '<option value="' + esc(p.id) + '"' + (me && me.id === p.id ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '</select>'
        : '<p class="muted">Die Spielerliste kommt, sobald KahloGames erreichbar ist.</p>') +
      '<small>' + (me ? 'Deine Ergebnisse landen in KahloGames unter Quiz und Wordle.' : 'Wähle dich aus, dann geht es los.') + '</small></section>' +
      '<section class="card dayscard"><div class="dayhead"><h2>' + (late ? 'Nachspielen' : 'Heute') + ' · ' + esc(fmtDate(day)) + '</h2>' + (late ? '<button class="link" data-a="day" data-v="' + t + '">Zu heute</button>' : '') + '</div>' +
      '<div class="days" id="days">' + daysHtml() + '</div>' +
      '<p class="hint">' + (late ? 'Nachgespielt zählt für den ' + esc(fmtDate(day)) + ' und wird in KahloGames als „nachgespielt“ markiert.' : 'Verpasst? Tippe auf einen der letzten 30 Tage und spiel ihn nach.') + '</p></section>' +
      quizCard('news', day) + quizCard('wissen', day) + wordleCard(day) +
      '<section class="card" id="boardCard"></section>' +
      '<section class="card" id="mine"></section>' +
      '<p class="hint" style="text-align:center"><button class="link" data-a="rules">Regeln</button> · <button class="link" data-a="logout">Abmelden</button></p>' +
      '</main>' + modalHtml() + '<div id="toast" class="toast" role="status"></div>';
    var sel = $('.day[aria-pressed="true"]'); if (sel && sel.scrollIntoView && sel !== $('.day')) sel.scrollIntoView({ block: 'nearest', inline: 'center' });
    renderBoard(); renderMine();
  }
  function renderBoard() {
    var el = $('#boardCard'); if (!el) return;
    var day = curDay(), g = App.tab, list = boardFor(g, day);
    var rows = list.map(function (b, i) {
      var me = App.me && b.pid === App.me.id;
      var val = g !== 'wordle' ? '<b>' + b.score + '/10</b><small>' + fmtTime(b.seconds) + '</small>' : (b.solved ? '<b>' + b.guesses + '/6</b><small>' + fmtTime(b.seconds) + '</small>' : '<b class="muted">–</b>');
      return '<li class="' + (me ? 'me' : '') + '"><span class="pl">' + (i === 0 && (g !== 'wordle' || b.solved) ? '👑' : i + 1) + '</span><span>' + esc(b.name || '?') + (b.late ? ' <small class="late">nachgespielt</small>' : '') + '</span><span>' + val + '</span></li>';
    }).join('');
    var mineDone = myDone(g, day), isToday = day === todayStr();
    el.innerHTML = '<h2>' + (isToday ? 'Heute in KahloGames' : esc(fmtDate(day)) + ' in KahloGames') + '</h2><div class="tabs">' +
      [['news', 'Nachrichten'], ['wissen', 'Wissen'], ['wordle', 'Wordle']].map(function (x) { return '<button data-a="tab" data-v="' + x[0] + '" aria-pressed="' + (g === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      (list.length ? (mineDone || !App.me ? '<ol class="board">' + rows + '</ol>' : '<p class="muted">' + (list.length === 1 ? '1 hat' : list.length + ' haben') + ' schon gespielt. Die Ergebnisse siehst du, wenn du selbst fertig bist.</p>') : '<p class="muted">' + (isToday ? 'Heute hat noch niemand gespielt.' : 'An diesem Tag hat niemand gespielt.') + '</p>') +
      '<p class="hint">' + (g !== 'wordle' ? 'Meiste richtige Antworten gewinnt, bei Gleichstand die schnellere Zeit.' : 'Wenigste Versuche gewinnt, bei Gleichstand die schnellere Zeit.') + '</p>';
  }
  function renderMine() {
    var el = $('#mine'); if (!el) return;
    var n = myResults('news'), k = myResults('wissen'), w = myResults('wordle');
    if (!n.length && !k.length && !w.length) { el.hidden = true; return; }
    var qStats = function (title, q) {
      if (!q.length) return '';
      var avg = q.reduce(function (s, r) { return s + r.score; }, 0) / q.length;
      return '<h3>' + title + '</h3><div class="stats"><div><b>' + q.length + '</b><small>gespielt</small></div><div><b>' + avg.toLocaleString('de-DE', { maximumFractionDigits: 1 }) + '</b><small>Ø richtig</small></div><div><b>' + streak(q) + '</b><small>Tage am Stück</small></div></div>';
    };
    var won = w.filter(function (r) { return r.solved; });
    var dist = [1, 2, 3, 4, 5, 6].map(function (x) { return won.filter(function (r) { return r.guesses === x; }).length; });
    var mx = Math.max.apply(null, dist.concat([1])), last = myDone('wordle', curDay());
    el.innerHTML = '<h2>Meine Statistik</h2>' + qStats('Nachrichtenquiz', n) + qStats('Allgemeinwissen', k) +
      (w.length ? '<h3>Wordle</h3><div class="stats"><div><b>' + w.length + '</b><small>gespielt</small></div><div><b>' + Math.round(won.length / w.length * 100) + ' %</b><small>gelöst</small></div><div><b>' + streak(w, function (r) { return r.solved; }) + '</b><small>Serie</small></div></div>' +
        '<div class="dist">' + dist.map(function (x, i) { return '<div><span>' + (i + 1) + '</span><i class="' + (last && last.solved && last.guesses === i + 1 ? 'cur' : '') + '" style="width:' + Math.max(8, x / mx * 100) + '%">' + x + '</i></div>'; }).join('') + '</div>' : '');
  }

  /* ---------- Quiz ---------- */
  function stopTimer() { clearInterval(App.timer); App.timer = null; }
  function needMe() { if (App.me) return false; toast('Wähle zuerst oben, wer du bist.'); var s = $('#me'); if (s) s.focus(); return true; }
  var barHtml = function (title, extra) { return '<div class="bar"><button class="back" data-a="home" aria-label="Zurück">' + ICON.back + '</button><h1>' + title + '</h1>' + (extra || '') + '</div>'; };

  function openQuiz(kind, day) {
    var K = QK[kind], d = myDone(kind, day);
    if (d) return quizResult(d);
    if (needMe()) return;
    App.view = 'quiz';
    $('#app').innerHTML = '<main class="page">' + barHtml(K.title) + '<section class="card"><p class="muted">Lade die Fragen …</p></section></main><div id="toast" class="toast"></div>';
    loadQuiz(kind, day).then(function (q) {
      App.q = { kind: kind, day: day, quiz: q };
      var st = ls.get(K.state + day);
      if (!st) { st = { day: day, kind: kind, on: todayStr(), answers: [], ms: 0, qStart: 0, pid: App.me.id }; ls.set(K.state + day, st); }
      if (!st.answers.length && !st.qStart) return quizIntro(q, kind, day);
      quizQuestion();
    }).catch(function (e) {
      var today = day === todayStr(), msg;
      if (e && e.code === 404) msg = today ? 'Das ' + (kind === 'news' ? 'Nachrichtenquiz' : 'Quiz') + ' für heute ist noch nicht da. Es kommt jeden Morgen um 6 Uhr, schau gleich nochmal rein.' : 'Für den ' + fmtDate(day) + ' gibt es kein ' + (kind === 'news' ? 'Nachrichtenquiz' : 'Allgemeinwissen-Quiz') + '.';
      else msg = online() ? 'Das Quiz konnte nicht geladen werden. Versuch es gleich nochmal.' : 'Du bist offline, und dieses Quiz ist noch nicht auf dem Handy. Sobald du Internet hast, lädt es von selbst.';
      $('#app').innerHTML = '<main class="page">' + barHtml(K.title) + '<section class="card"><h2>Noch keine Fragen da</h2><p>' + esc(msg) + '</p><p>Das Wordle geht immer, auch offline.</p><div class="row"><button class="btn" data-a="home">Zurück</button><button class="btn pri" data-a="wordle">Zum Wordle</button></div></section></main><div id="toast" class="toast"></div>';
    });
  }
  function quizIntro(q, kind, day) {
    var late = day !== todayStr();
    $('#app').innerHTML = '<main class="page">' + barHtml(QK[kind].title) +
      '<section class="card"><span class="tag">' + esc(fmtDate(q.datum || day)) + (late ? ' · nachspielen' : '') + (q.set === 'vorrat' ? ' · Reserve' : '') + '</span><h2>' + esc(q.titel) + '</h2>' +
      '<p>' + (kind === 'news' ? '10 Fragen zu den Nachrichten der Tage davor.' : q.set === 'vorrat' ? 'Die neuen Fragen für heute fehlen noch. Stattdessen kommen 10 Fragen aus der Reserve, für alle dieselben.' : '10 Fragen zum Allgemeinwissen, für alle dieselben.') + '</p>' +
      (late ? '<p class="late-note">Du spielst den ' + esc(fmtDate(day)) + ' nach. Das Ergebnis zählt für diesen Tag und wird als „nachgespielt“ markiert.</p>' : '') +
      '<ul class="rules"><li>Jede Frage hat vier Antworten, eine ist richtig.</li><li>Die Uhr läuft, solange eine Frage offen ist. Beim Lesen der Erklärung steht sie.</li><li>Jeder spielt jedes Quiz einmal. Schließt du die App, läuft die Uhr bei der offenen Frage weiter.</li></ul>' +
      '<div class="row"><button class="btn pri" data-a="qstart">Start</button></div></section></main><div id="toast" class="toast"></div>';
  }
  function quizState() { return App.q ? ls.get(QK[App.q.kind].state + App.q.day) : null; }
  function saveState(st) { ls.set(QK[App.q.kind].state + App.q.day, st); }
  function quizQuestion() {
    var q = App.q.quiz, st = quizState(), i = st.answers.length;
    if (i >= N_Q) return quizFinish();
    if (!st.qStart) { st.qStart = Date.now(); saveState(st); }
    var x = q.fragen[i];
    $('#app').innerHTML = '<main class="page quiz">' + barHtml(QK[App.q.kind].title, '<span class="clock" id="clock">0:00</span>') +
      progHtml(st, i) +
      '<section class="card qcard"><div class="qnum">Frage ' + (i + 1) + ' von ' + N_Q + (App.q.day !== todayStr() ? ' · ' + esc(fmtDate(App.q.day)) : '') + '</div><p class="qtext">' + esc(x.f) + '</p><div class="answers">' +
      x.a.map(function (a, k) { return '<button class="ans" data-a="pick" data-k="' + k + '"><span class="k">' + 'ABCD'[k] + '</span><span>' + esc(a) + '</span><span class="mk"></span></button>'; }).join('') +
      '</div><div id="after"></div></section></main><div id="toast" class="toast"></div>';
    tick(); stopTimer(); App.timer = setInterval(tick, 250);
  }
  function progHtml(st, cur) { return '<div class="prog">' + Array.from({ length: N_Q }, function (_, k) { var a = st.answers[k]; return '<i class="' + (a ? (a.ok ? 'ok' : 'bad') : k === cur ? 'cur' : '') + '"></i>'; }).join('') + '</div>'; }
  function tick() { var st = quizState(), el = $('#clock'); if (!st || !el) return; el.textContent = fmtTime((st.ms + (st.qStart ? Date.now() - st.qStart : 0)) / 1000); }
  function pick(k) {
    var st = quizState(), i = st.answers.length, x = App.q.quiz.fragen[i];
    if (!st.qStart || $('.ans:disabled')) return;
    var ms = Date.now() - st.qStart;
    st.ms += ms; st.qStart = 0; st.answers.push({ k: k, ok: k === x.r, ms: ms }); saveState(st);
    stopTimer(); tick();
    $$('.ans').forEach(function (b) {
      var bk = +b.dataset.k; b.disabled = true;
      if (bk === x.r) { b.classList.add('right'); b.querySelector('.mk').textContent = '✓'; }
      else if (bk === k) { b.classList.add('wrong'); b.querySelector('.mk').textContent = '✕'; }
      else b.classList.add('dim');
    });
    var p = $('.prog'); if (p) p.outerHTML = progHtml(st, -1);
    var last = st.answers.length >= N_Q;
    $('#after').innerHTML = '<div class="info"><b>' + (k === x.r ? 'Richtig!' : 'Leider falsch.') + '</b>' + esc(x.info) + (x.quelle ? ' <a href="' + esc(x.quelle) + '" target="_blank" rel="noopener">Quelle</a>' : '') + '</div>' +
      '<div class="row"><button class="btn pri" data-a="qnext">' + (last ? 'Zum Ergebnis' : 'Nächste Frage') + '</button></div>';
    var nb = $('[data-a="qnext"]'); if (nb) nb.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  function quizFinish() {
    var st = quizState(), q = App.q.quiz, kind = App.q.kind, day = App.q.day, me = App.me, pid = st.pid || me.id;
    var r = { id: QK[kind].idp + day + '-' + pid, game: 'quiz', daily: day, pid: pid, name: (App.players.find(function (p) { return p.id === pid; }) || me).name,
      score: st.answers.filter(function (a) { return a.ok; }).length, of: N_Q, seconds: Math.round(st.ms / 100) / 10, answers: st.answers.map(function (a) { return a.ok ? 1 : 0; }),
      set: q.set, titel: q.titel, late: day !== (st.on || todayStr()), offline: !online(), synced: false, at: new Date().toISOString() };
    if (r.late) r.playedAt = r.at;
    var prev = myResults(kind).filter(function (x) { return x.score === N_Q; }).map(function (x) { return x.seconds; });
    addResult(r);
    sync();
    quizResult(r, { fresh: true, rec: r.score === N_Q && (!prev.length || r.seconds < Math.min.apply(null, prev)) });
  }
  function quizResult(r, o) {
    o = o || {}; stopTimer(); App.view = 'quiz';
    var kind = kindOf(r), K = QK[kind], q = ls.get(K.cache + r.daily), st = ls.get(K.state + r.daily), p = place(kind, r.daily);
    if (q && kind === 'news' && q.set !== 'news') q = null;
    if (!r.answers || !st || !st.answers || st.answers.length < N_Q) st = null;
    var of = r.of || N_Q, msg = r.score === of ? 'Alles richtig!' : r.score >= 8 ? 'Stark!' : r.score >= 5 ? 'Ordentlich.' : 'Nächstes Mal wird’s besser.';
    var other = kind === 'news' ? 'wissen' : 'news', next = !myDone(other, r.daily) && listed(other, r.daily) !== false ? '<button class="btn pri" data-a="quiz" data-v="' + other + '">' + (other === 'news' ? 'Zum Nachrichtenquiz' : 'Zum Allgemeinwissen') + '</button>' : '<button class="btn pri" data-a="wordle">Zum Wordle</button>';
    $('#app').innerHTML = '<main class="page">' + barHtml(K.title) +
      '<section class="card score"><span class="tag">' + esc(fmtDate(r.daily)) + (r.late ? ' · nachgespielt' : '') + '</span><h2>' + msg + '</h2><p class="big">' + r.score + '<small> / ' + of + '</small></p><p>' + fmtTime(r.seconds) + (p && p.n > 1 ? ' · Platz ' + p.p + ' von ' + p.n + ' in KahloGames' : '') + '</p>' +
      (o.rec ? '<p class="rec">Neue Bestzeit für 10 von 10!</p>' : '') +
      '<p class="hint" data-sync-id="' + esc(r.id) + '">' + (r.synced ? 'In KahloGames eingetragen.' : online() ? 'Wird in KahloGames eingetragen …' : 'Offline gespielt: Das Ergebnis wird übertragen, sobald du wieder Internet hast.') + '</p>' +
      '<div class="row"><button class="btn" data-a="home">Startseite</button>' + next + '</div>' + kgBack('quiz') + '</section>' +
      (q && r.answers ? '<section class="card"><h2>Die Antworten</h2><ol class="review">' + q.fragen.map(function (x, i) {
        var a = st && st.answers[i], ok = r.answers[i];
        return '<li><span class="m ' + (ok ? 'ok' : 'bad') + '">' + (ok ? '✓' : '✕') + '</span><div>' + esc(x.f) + '<small>' + (ok ? '' : (a ? 'Deine Antwort: ' + esc(x.a[a.k]) + ' · ' : '')) + 'Richtig: <b>' + esc(x.a[x.r]) + '</b></small><small>' + esc(x.info) + '</small></div></li>';
      }).join('') + '</ol></section>' : '') +
      '</main><div id="toast" class="toast"></div>';
    window.scrollTo(0, 0);
  }

  /* ---------- Wordle ---------- */
  var KB = ['qwertzuiopü', 'asdfghjklöä', '>yxcvbnm<'];
  var kbRows = function (day) { return noUml(day) ? KB.map(function (r) { return r.replace(/[äöü]/g, ''); }) : KB; };
  var W = null;
  function wState(day) {
    var st = ls.get('ws.' + day) || { day: day, guesses: [], cur: [], t0: 0, ms: 0, done: false };
    // Aktuelle Zeile: fünf Felder (leer = ''), dazu die Cursor-Position. Ältere Stände speicherten einen String.
    var c = typeof st.cur === 'string' ? Array.from(st.cur) : Array.isArray(st.cur) ? st.cur.slice(0, 5) : [];
    while (c.length < 5) c.push('');
    st.cur = c;
    if (typeof st.pos !== 'number' || st.pos < 0 || st.pos > 4) { var f = c.indexOf(''); st.pos = f < 0 ? 4 : f; }
    return st;
  }
  function openWordle(day) {
    var d = myDone('wordle', day);
    if (!d && needMe()) return;
    App.view = 'wordle';
    W = wState(day); W.word = wordOf(day);
    if (!d && !W.pid) { W.pid = App.me.id; }
    if (!W.on) W.on = todayStr();
    if (d && d.remote && !W.guesses.length) W.done = true;
    renderWordle(true);
    if (d) setTimeout(function () { wordleEnd(d, false); }, 300);
  }
  function wordleKeys() {
    var st = {};
    W.guesses.forEach(function (g) { var e = evaluate(g, W.word); Array.from(g).forEach(function (c, i) { var v = e[i], o = st[c]; if (v === 'g' || (v === 'y' && o !== 'g') || (v === 'x' && !o)) st[c] = v; }); });
    return st;
  }
  // Ab SPLIT zeigt die Tastatur doppelte Buchstaben: Sobald ein Buchstabe als vorhanden erkannt ist, wird seine Taste
  // in so viele Teile geteilt, wie er im Wort vorkommt – grün für jede schon gefundene Stelle, gelb für jede noch offene.
  var SPLIT = '2026-12-04';
  function keyStyle(c) {
    if (W.day < SPLIT) return '';
    var s = Array.from(W.word), n = 0, found = 0, seen = false;
    s.forEach(function (x, i) {
      if (x !== c) return; n++;
      if (W.guesses.some(function (g) { return Array.from(g)[i] === c; })) found++;
    });
    W.guesses.forEach(function (g) { if (g.indexOf(c) >= 0) seen = true; });
    if (n < 2 || !seen) return '';
    var parts = [], w = 100 / n;
    for (var k = 0; k < n; k++) {
      var col = k < found ? 'var(--w-green)' : 'var(--w-yellow)', a = (k * w).toFixed(2), b = ((k + 1) * w).toFixed(2);
      parts.push(col + ' ' + a + '%', col + ' ' + b + '%');
      if (k < n - 1) parts.push('rgba(255,255,255,.85) ' + b + '%', 'rgba(255,255,255,.85) calc(' + b + '% + 2px)');
    }
    return ' style="background:linear-gradient(90deg,' + parts.join(',') + ')" aria-label="' + c + ', ' + n + ' Mal im Wort"';
  }
  function renderWordle(still) {
    var rows = '', ks = wordleKeys(), late = W.day !== todayStr();
    for (var r = 0; r < W_TRIES; r++) {
      var g = W.guesses[r], cells = '';
      if (g) { var e = evaluate(g, W.word); Array.from(g).forEach(function (c, i) { cells += '<div class="wc ' + e[i] + (still || r < W.guesses.length - 1 ? ' st' : '') + '" style="--i:' + i + '">' + esc(c) + '</div>'; }); }
      else if (r === W.guesses.length && !W.done) { for (var i = 0; i < 5; i++) cells += '<div class="wc in' + (W.cur[i] ? ' filled' : '') + (i === W.pos ? ' cur' : '') + '" data-c="' + i + '" role="button" aria-label="Feld ' + (i + 1) + '">' + esc(W.cur[i] || '') + '</div>'; }
      else for (var j = 0; j < 5; j++) cells += '<div class="wc"></div>';
      rows += '<div class="wrow" data-r="' + r + '">' + cells + '</div>';
    }
    var kb = kbRows(W.day).map(function (row) { return '<div class="kr">' + Array.from(row).map(function (c) {
      if (c === '>') return '<button class="key wide" data-k="enter">Enter</button>';
      if (c === '<') return '<button class="key wide" data-k="back" aria-label="Löschen">⌫</button>';
      return '<button class="key ' + (ks[c] || '') + '" data-k="' + c + '"' + keyStyle(c) + '>' + c + '</button>';
    }).join('') + '</div>'; }).join('');
    $('#app').innerHTML = '<main class="page wordle">' + barHtml('Wordle' + (late ? ' <small class="bar-day">' + esc(fmtDate(W.day)) + '</small>' : ''), '<button class="icon" data-a="wrules" aria-label="Regeln">?</button>') +
      (late && !W.done ? '<p class="late-note">Du spielst das Wort vom ' + esc(fmtDate(W.day)) + ' nach. Es zählt für diesen Tag und wird als „nachgespielt“ markiert.</p>' : '') +
      '<div class="wgrid">' + rows + '</div>' + (W.done ? '<div class="row"><button class="btn pri" data-a="wresult">Ergebnis</button></div>' : '<div class="kb">' + kb + '</div>') +
      '</main>' + modalHtml() + '<div id="toast" class="toast" role="status"></div>';
  }
  function wordleType(k) {
    if (!W || W.done || App.view !== 'wordle' || App.modal) return;
    if (k === 'enter') return wordleSubmit();
    if (k === 'left') { W.pos = Math.max(0, W.pos - 1); return paintCur(); }
    if (k === 'right') { W.pos = Math.min(4, W.pos + 1); return paintCur(); }
    if (k === 'del') { W.cur[W.pos] = ''; return paintCur(); }
    if (k === 'back') {
      // Steht der Cursor auf einem Buchstaben, wird der gelöscht; sonst der davor.
      if (!W.cur[W.pos] && W.pos > 0) W.pos--;
      W.cur[W.pos] = ''; return paintCur();
    }
    if (!/^[a-zäöü]$/.test(k) || (noUml(W.day) && UML.test(k))) return;
    if (!W.t0) { W.t0 = Date.now(); ls.set('ws.' + W.day, W); }
    W.cur[W.pos] = k;
    // Weiter zum nächsten freien Feld rechts davon, sonst zum ersten freien von vorne, sonst einfach eins weiter.
    var next = -1;
    for (var i = 1; i < 5; i++) { var j = (W.pos + i) % 5; if (!W.cur[j]) { next = j; break; } }
    W.pos = next >= 0 ? next : Math.min(4, W.pos + 1);
    paintCur();
  }
  function wordleCursor(i) {
    if (!W || W.done || App.view !== 'wordle' || App.modal) return;
    W.pos = Math.max(0, Math.min(4, i)); paintCur();
  }
  function paintCur() {
    var row = $('.wrow[data-r="' + W.guesses.length + '"]'); if (!row) return;
    $$('.wc', row).forEach(function (c, i) { c.textContent = W.cur[i] || ''; c.classList.toggle('filled', !!W.cur[i]); c.classList.toggle('cur', i === W.pos); });
  }
  function shake(msg) { toast(msg); var row = $('.wrow[data-r="' + W.guesses.length + '"]'); if (row) { row.classList.remove('shake'); void row.offsetWidth; row.classList.add('shake'); } }
  function wordleSubmit() {
    var g = W.cur.join('');
    if (W.cur.indexOf('') >= 0) return shake('Zu kurz, fünf Buchstaben bitte.');
    if (!words().ok.has(g)) return shake('Kenne ich nicht.');
    W.guesses.push(g); W.cur = ['', '', '', '', '']; W.pos = 0;
    var won = g === W.word, end = won || W.guesses.length >= W_TRIES;
    if (end) { W.done = true; W.ms = Date.now() - (W.t0 || Date.now()); }
    ls.set('ws.' + W.day, W);
    renderWordle(false);
    if (end) {
      var me = App.me, pid = W.pid || me.id, at = new Date().toISOString();
      var r = { id: 'wd-' + W.day + '-' + pid, game: 'wordle', daily: W.day, pid: pid, name: (App.players.find(function (p) { return p.id === pid; }) || me).name, solved: won, guesses: won ? W.guesses.length : 0,
        seconds: Math.round(W.ms / 100) / 10, rows: W.guesses.map(function (x) { return evaluate(x, W.word); }), word: W.word, late: W.day !== (W.on || todayStr()), offline: !online(), synced: false, at: at };
      if (r.late) r.playedAt = at;
      addResult(r); sync();
      setTimeout(function () { toast(won ? ['Genial!', 'Großartig!', 'Super!', 'Gut gemacht!', 'Knapp!', 'Puh, geschafft!'][W.guesses.length - 1] : W.word.toUpperCase(), 1600); }, 650);
      setTimeout(function () { wordleEnd(r, true); }, 1900);
    }
  }
  function shareText(r) {
    var p = r.daily.split('-');
    return 'Kahlo-Wordle ' + p[2] + '.' + p[1] + '. ' + (r.solved ? r.guesses : 'X') + '/6\n' + (r.rows || []).map(function (row) { return Array.from(row).map(function (c) { return c === 'g' ? '🟩' : c === 'y' ? '🟨' : '⬜'; }).join(''); }).join('\n');
  }
  function wordleEnd(r) { App.modal = { k: 'wend', r: r }; redrawModal(); }

  /* ---------- Dialoge ---------- */
  function modalHtml() {
    var M = App.modal; if (!M) return '<div id="modal"></div>';
    var h = '';
    if (M.k === 'wend') {
      var r = M.r, p = place('wordle', r.daily);
      h = '<div class="score">' + (r.late ? '<span class="tag">' + esc(fmtDate(r.daily)) + ' · nachgespielt</span>' : '') + '<h2>' + (r.solved ? 'Gelöst in ' + r.guesses + ' / 6' : 'Diesmal nicht') + '</h2><p>Das Wort: <b>' + esc(String(r.word || '').toUpperCase()) + '</b>' + (r.solved ? ' · ' + fmtTime(r.seconds) : '') + '</p>' +
        (p && p.n > 1 ? '<p>Platz ' + p.p + ' von ' + p.n + ' in KahloGames</p>' : '') +
        ((r.rows || []).length ? '<div class="share">' + esc(shareText(r).split('\n').slice(1).join('\n')) + '</div>' : '') +
        '<p class="hint"><span data-sync-id="' + esc(r.id) + '">' + (r.synced ? 'In KahloGames eingetragen.' : online() ? 'Wird in KahloGames eingetragen …' : 'Offline gespielt: Das Ergebnis wird übertragen, sobald du wieder Internet hast.') + '</span> ' + (r.daily === todayStr() ? 'Morgen um 6 Uhr gibt es ein neues Wort.' : '') + '</p></div>' +
        '<div class="row">' + ((r.rows || []).length ? '<button class="btn" data-a="share">Teilen</button>' : '') + '<button class="btn pri" data-a="home">Startseite</button></div>' + kgBack('wordle');
    } else if (M.k === 'wrules' || M.k === 'rules') {
      h = (M.k === 'rules' ? '<h2>Zwei Quizze am Tag</h2><ul class="rules"><li>Jeden Morgen um 6 Uhr gibt es zwei neue Quizze: 10 Fragen zu den Nachrichten der letzten Tage und 10 Fragen zum Allgemeinwissen. Alle bekommen dieselben Fragen in derselben Reihenfolge.</li><li>Keine Frage kommt an einem anderen Tag noch einmal.</li><li>Pro Frage vier Antworten, eine stimmt. Nach jeder Antwort gibt es eine kurze Erklärung.</li><li>Gewertet werden die richtigen Antworten. Bei Gleichstand gewinnt, wer weniger Zeit gebraucht hat. Die Zeit läuft nur, solange eine Frage offen ist.</li><li>Jedes Quiz wird je Tag getrennt gewertet.</li></ul>' : '') +
        '<h2>Wordle des Tages</h2><ul class="rules"><li>Errate das Wort mit fünf Buchstaben in höchstens sechs Versuchen. Jeder Versuch muss ein echtes Wort sein.</li><li><span class="swatches"><i style="background:var(--w-green)"></i></span> Buchstabe stimmt und steht an der richtigen Stelle.</li><li><span class="swatches"><i style="background:var(--w-yellow)"></i></span> Buchstabe kommt vor, aber an anderer Stelle.</li><li><span class="swatches"><i style="background:var(--w-grey)"></i></span> Buchstabe kommt nicht (mehr) vor.</li><li>Kommt ein Buchstabe mehrmals im Wort vor, ist seine Taste geteilt, sobald du ihn einmal eingegeben hast: ein Teil pro Vorkommen, grün für jede schon gefundene Stelle, gelb für jede noch offene (gilt ab dem 4. Dezember 2026).</li><li>Tippe auf ein Feld der aktuellen Zeile, um dort einen Buchstaben einzutragen oder zu ändern. Die Eingabe springt danach zum nächsten freien Feld.</li><li>Seit dem 2. Dezember 2026 kommen keine Umlaute mehr vor, die Tastatur hat deshalb kein Ä, Ö und Ü (beim Nachspielen älterer Tage sind sie noch da). ß gibt es nicht, dafür steht ss.</li><li>Wenigste Versuche gewinnt den Tag, bei Gleichstand die schnellere Zeit (ab dem ersten Buchstaben).</li></ul>' +
        '<h2>Nachspielen</h2><ul class="rules"><li>Ein neuer Tag beginnt um 6 Uhr. Wer vorher spielt, spielt noch den Vortag.</li><li>Die letzten 30 Tage kann man nachspielen: oben einen Tag antippen. Das Ergebnis zählt für diesen Tag und wird als „nachgespielt“ markiert.</li><li>Jedes Quiz und jedes Wort spielt man nur einmal.</li></ul>' +
        '<h2>Offline</h2><ul class="rules"><li>Einmal mit Internet geöffnet, läuft die App auch ohne. Das Wordle geht immer, ein Quiz, sobald es einmal geladen wurde.</li><li>Ergebnisse warten auf dem Handy und gehen an KahloGames, sobald wieder Internet da ist.</li></ul>' +
        '<div class="row"><button class="btn pri" data-a="close">Alles klar</button></div>';
    }
    return '<div id="modal"><div class="back" data-a="bg"><div class="box" role="dialog">' + h + '</div></div></div>';
  }
  function redrawModal() { var el = $('#modal'); if (el) el.outerHTML = modalHtml(); else document.body.insertAdjacentHTML('beforeend', modalHtml()); }

  /* ---------- Ereignisse ---------- */
  function go(v, kind) {
    App.modal = null; var day = curDay();
    if (v === 'home') home(); else if (v === 'quiz') openQuiz(kind || 'news', day); else if (v === 'wordle') openWordle(day);
    window.scrollTo(0, 0);
  }
  document.addEventListener('click', function (e) {
    var wc = e.target.closest('.wc[data-c]'); if (wc) { wordleCursor(+wc.dataset.c); return; }
    var b = e.target.closest('[data-a],[data-k]'); if (!b) return;
    if (b.dataset.k && !b.dataset.a) { wordleType(b.dataset.k); return; }
    var a = b.dataset.a;
    if (a === 'bg' && e.target !== b) return;
    if (a === 'quiz') return go('quiz', b.dataset.v || (App.q && App.q.kind));
    if (a === 'home' || a === 'wordle') return go(a);
    if (a === 'day') { if (canPlay(b.dataset.v)) { App.day = b.dataset.v; App.tab = App.tab || 'news'; home(); } return; }
    if (a === 'tab') { App.tab = b.dataset.v; return renderBoard(); }
    if (a === 'sync') return sync();
    if (a === 'qstart') return quizQuestion();
    if (a === 'pick') return pick(+b.dataset.k);
    if (a === 'qnext') { var st = quizState(); return st && st.answers.length >= N_Q ? quizFinish() : quizQuestion(); }
    if (a === 'rules' || a === 'wrules') { App.modal = { k: a }; return redrawModal(); }
    if (a === 'close' || a === 'bg') { App.modal = null; return redrawModal(); }
    if (a === 'wresult') { var d = myDone('wordle', W.day); if (d) wordleEnd(d); return; }
    if (a === 'share') {
      var txt = shareText(App.modal.r);
      if (navigator.share) navigator.share({ text: txt }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { toast('Kopiert.'); }, function () { toast('Kopieren ging nicht.'); });
      return;
    }
    if (a === 'logout') { if (confirm('Abmelden? Nicht übertragene Ergebnisse bleiben auf dem Gerät.')) { ls.del('pw'); location.reload(); } }
  });
  document.addEventListener('change', function (e) {
    if (e.target.dataset.ch === 'me') {
      var p = App.players.find(function (x) { return x.id === e.target.value; });
      App.me = p ? { id: p.id, name: p.name } : null; ls.set('me', App.me); home();
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (App.view === 'wordle') {
      var k = e.key === 'Enter' ? 'enter' : e.key === 'Backspace' ? 'back' : e.key === 'Delete' ? 'del' : e.key === 'ArrowLeft' ? 'left' : e.key === 'ArrowRight' ? 'right' : e.key.length === 1 ? e.key.toLowerCase() : '';
      if (k === 'ß') k = '';
      if (k) { e.preventDefault(); wordleType(k); }
    } else if (App.view === 'quiz' && /^[1-4abcd]$/i.test(e.key) && $('.ans:not(:disabled)')) {
      pick('abcd'.indexOf(e.key.toLowerCase()) >= 0 ? 'abcd'.indexOf(e.key.toLowerCase()) : +e.key - 1);
    } else if (App.view === 'quiz' && e.key === 'Enter' && $('[data-a="qnext"]')) $('[data-a="qnext"]').click();
  });
  window.addEventListener('online', function () { refreshStatus(); sync(); prefetch(); });
  window.addEventListener('offline', refreshStatus);
  // Um 6 Uhr springt die Startseite auf den neuen Tag.
  var lastDay = todayStr();
  function dayCheck() {
    var t = todayStr(); if (t === lastDay) return;
    if (App.day === lastDay) App.day = t;
    lastDay = t;
    if (App.view === 'home') { home(); prefetch(); }
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible') return;
    dayCheck();
    if (App.view === 'home') { sync(); }
    if (App.view === 'quiz') tick();
  });

  /* ---------- Sperre & Start ---------- */
  function start() {
    $('#gate').hidden = true;
    home(); prefetch(); sync();
    setInterval(function () { if (App.view === 'home' && online() && !App.syncing) sync(); }, 120000);
    setInterval(dayCheck, 30000);
  }
  function gate() {
    var form = $('#gateForm'), err = $('#gateErr'), btn = $('#gateBtn');
    $('#app').innerHTML = ''; $('#gate').hidden = false; setTimeout(function () { $('#gatePw').focus(); }, 50);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var pw = $('#gatePw').value; if (!pw) return;
      btn.disabled = true; btn.textContent = 'Prüfe …'; err.hidden = true;
      call('login', { pw: pw }).then(function () {
        ls.set('pw', pw); start();
      }).catch(function (x) {
        err.textContent = x.code === 'net' ? 'Zum ersten Entsperren braucht es Internet.' : 'Das Passwort stimmt nicht.'; err.hidden = false;
      }).then(function () { btn.disabled = false; btn.textContent = 'Entsperren'; });
    });
  }
  window.KQ = { evaluate: evaluate, wordOf: wordOf, todayStr: todayStr, App: App };
  if (ls.get('pw')) start(); else gate();
})();
