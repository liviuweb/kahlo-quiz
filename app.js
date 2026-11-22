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
  var todayStr = function () { return isoOf(new Date()); };
  var dayNum = function (iso) { var p = iso.split('-').map(Number); return Math.round(Date.UTC(p[0], p[1] - 1, p[2]) / 864e5); };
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
  var App = { view: 'home', tab: 'quiz', me: ls.get('me', null), players: ls.get('players', []), board: ls.get('board', []), syncing: false, syncErr: '', modal: null, quiz: null, timer: null };
  var results = function () { return ls.get('results', []); };
  var saveResults = function (r) { ls.set('results', r); };
  var pending = function () { return results().filter(function (r) { return !r.synced && r.pid; }); };
  function addResult(r) { var all = results().filter(function (x) { return x.id !== r.id; }); all.push(r); saveResults(all); }
  var myResults = function (game) { return results().filter(function (r) { return r.game === game && (!App.me || r.pid === App.me.id); }); };

  function toMatch(r) {
    var m = { id: r.id, game: r.game, mode: 'solo', date: r.daily, daily: r.daily, players: [r.pid], names: {}, winners: r.game === 'wordle' && !r.solved ? [] : [r.pid], totals: {}, seconds: r.seconds, offline: !!r.offline, source: 'kahlo-quiz', tags: [] };
    m.names[r.pid] = r.name;
    if (r.game === 'quiz') {
      Object.assign(m, { score: r.score, of: r.of, answers: r.answers, set: r.set, titel: r.titel, solved: true });
      m.totals[r.pid] = r.score;
      m.tags = [r.score + ' / ' + r.of, r.set === 'vorrat' ? 'Allgemeinwissen' : 'Nachrichten'];
      if (r.score === r.of) m.tags.push('Perfekt');
    } else {
      Object.assign(m, { solved: r.solved, guesses: r.solved ? r.guesses : 0, rows: r.rows, word: r.word });
      m.totals[r.pid] = r.solved ? r.guesses : 0;
      m.tags = [r.solved ? r.guesses + ' / 6' : 'nicht gelöst'];
    }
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
        .map(function (m) { var pid = (m.players || [])[0]; return { id: m.id, game: m.game, daily: m.daily, pid: pid, name: (m.names && m.names[pid]) || '', score: m.score, seconds: m.seconds, solved: m.solved, guesses: m.guesses }; });
      ls.set('board', App.board);
      if (App.me) { var p = App.players.find(function (x) { return x.id === App.me.id; }); if (p && p.name !== App.me.name) { App.me.name = p.name; ls.set('me', App.me); } }
    });
  }
  function boardFor(game, day) {
    var map = {};
    App.board.forEach(function (b) { if (b.game === game && b.daily === day && b.pid) map[b.pid] = b; });
    results().forEach(function (r) { if (r.game === game && r.daily === day && r.pid) map[r.pid] = { pid: r.pid, name: r.name, score: r.score, seconds: r.seconds, solved: r.solved, guesses: r.guesses }; });
    var list = Object.keys(map).map(function (k) { var b = map[k]; var p = App.players.find(function (x) { return x.id === b.pid; }); if (p) b.name = p.name; return b; });
    if (game === 'quiz') list.sort(function (a, b) { return (b.score - a.score) || (a.seconds - b.seconds); });
    else list.sort(function (a, b) { return ((b.solved ? 1 : 0) - (a.solved ? 1 : 0)) || ((a.guesses || 9) - (b.guesses || 9)) || (a.seconds - b.seconds); });
    return list;
  }

  /* ---------- Fragen laden ---------- */
  function fetchJson(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) { if (r.status === 404) { var e = new Error('fehlt'); e.code = 404; throw e; } if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }
  function loadQuiz(day) {
    var cached = ls.get('qz.' + day);
    if (cached) return Promise.resolve(cached);
    return fetchJson('quiz-' + day + '.json').then(function (f) {
      var q = JSON.parse(unxor(f.d, QKEY)); q.set = 'news'; return q;
    }).catch(function (e) {
      if (e.code !== 404) throw e;
      return fetchJson('vorrat.json').then(function (f) {
        var v = JSON.parse(unxor(f.d, QKEY));
        return { datum: day, titel: 'Allgemeinwissen', set: 'vorrat', fragen: shuffle(v.fragen, 'vorrat-' + day).slice(0, N_Q) };
      });
    }).then(function (q) {
      q.fragen = q.fragen.map(function (x, i) {
        var order = shuffle([0, 1, 2, 3], day + '-' + i);
        return { f: x.f, a: order.map(function (k) { return x.a[k]; }), r: order.indexOf(0), info: x.info, quelle: x.quelle || '' };
      });
      ls.set('qz.' + day, q);
      return q;
    });
  }
  function prefetch() { if (online()) loadQuiz(todayStr()).catch(function () {}); }

  /* ---------- Wordle ---------- */
  var SOL = null, OK = null;
  function words() {
    if (!SOL) { SOL = unxor(window.KW.sol, 'kahlo-wort').split(' '); OK = new Set(window.KW.ok.split(' ')); SOL.forEach(function (w) { OK.add(w); }); }
    return { sol: SOL, ok: OK };
  }
  function wordOf(day) { var s = words().sol, i = dayNum(day) - dayNum(window.KW.start); return s[((i % s.length) + s.length) % s.length]; }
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

  function myDone(game, day) { return results().find(function (r) { return r.game === game && r.daily === day && (!App.me || r.pid === App.me.id); }); }
  function place(game, day) { var l = boardFor(game, day), i = App.me ? l.findIndex(function (b) { return b.pid === App.me.id; }) : -1; return i < 0 ? null : { p: i + 1, n: l.length }; }

  function streak(list, ok) {
    var days = new Set(list.filter(ok || function () { return true; }).map(function (r) { return dayNum(r.daily); })), t = dayNum(todayStr()), n = 0;
    if (!days.has(t)) t--;
    while (days.has(t)) { n++; t--; }
    return n;
  }

  function home() {
    App.view = 'home'; stopTimer();
    var t = todayStr(), me = App.me, qd = myDone('quiz', t), wd = myDone('wordle', t);
    var qs = ls.get('qs.' + t), ws = ls.get('ws.' + t);
    var qp = place('quiz', t), wp = place('wordle', t);
    var players = App.players;
    var qInfo = qd ? '<h2>' + qd.score + ' von ' + qd.of + ' richtig</h2><p>' + fmtTime(qd.seconds) + (qp && qp.n > 1 ? ' · Platz ' + qp.p + ' von ' + qp.n : '') + '</p><span class="go">Ergebnis ansehen</span>'
      : '<h2>Quiz des Tages</h2><p>' + (qs && qs.answers.length ? 'Angefangen: Frage ' + (qs.answers.length + 1) + ' von ' + N_Q + '. Die Uhr läuft.' : '10 Fragen zu den Nachrichten. Richtig zählt, bei Gleichstand die Zeit.') + '</p><span class="go">' + (qs && qs.answers.length ? 'Weiterspielen' : 'Los geht’s') + ' →</span>';
    var wInfo = wd ? '<h2>' + (wd.solved ? 'Gelöst in ' + wd.guesses + ' / 6' : 'Diesmal nicht') + '</h2><p>' + (wd.solved ? fmtTime(wd.seconds) : 'Das Wort war ' + esc(wd.word.toUpperCase())) + (wp && wp.n > 1 ? ' · Platz ' + wp.p + ' von ' + wp.n : '') + '</p><span class="go">Ergebnis ansehen</span>'
      : '<h2>Wordle des Tages</h2><p>' + (ws && ws.guesses.length ? 'Angefangen: ' + ws.guesses.length + ' von 6 Versuchen.' : 'Ein Wort mit fünf Buchstaben, sechs Versuche.') + '</p><span class="go">' + (ws && ws.guesses.length ? 'Weiterspielen' : 'Raten') + ' →</span>';
    $('#app').innerHTML = '<main class="page home">' +
      '<header class="hero"><div class="logo">?</div><div><h1>Kahlo<span>Quiz</span></h1><p>Zehn Fragen und ein Wort. Jeden Tag.</p></div></header>' +
      '<div id="status">' + statusLine() + '</div>' +
      '<section class="card who"><label for="me">Ich bin</label>' +
      (players.length ? '<select id="me" data-ch="me"><option value="">bitte wählen</option>' + players.map(function (p) { return '<option value="' + esc(p.id) + '"' + (me && me.id === p.id ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '</select>'
        : '<p class="muted">Die Spielerliste kommt, sobald KahloGames erreichbar ist.</p>') +
      '<small>' + (me ? 'Deine Ergebnisse landen in KahloGames unter Quiz und Wordle.' : 'Wähle dich aus, dann geht es los.') + '</small></section>' +
      '<p class="tag" style="margin:4px 2px 0">' + esc(fmtDate(t)) + '</p>' +
      '<button class="card game q ' + (qd ? 'done' : '') + '" data-a="quiz"><span class="gi">?</span><div>' + qInfo + '</div></button>' +
      '<button class="card game w ' + (wd ? 'done' : '') + '" data-a="wordle"><span class="gi">W</span><div>' + wInfo + '</div></button>' +
      '<section class="card" id="boardCard"></section>' +
      '<section class="card" id="mine"></section>' +
      '<p class="hint" style="text-align:center"><button class="link" data-a="rules">Regeln</button> · <button class="link" data-a="logout">Abmelden</button></p>' +
      '</main>' + modalHtml() + '<div id="toast" class="toast" role="status"></div>';
    renderBoard(); renderMine();
  }
  function renderBoard() {
    var el = $('#boardCard'); if (!el) return;
    var t = todayStr(), g = App.tab, list = boardFor(g, t);
    var rows = list.map(function (b, i) {
      var me = App.me && b.pid === App.me.id;
      var val = g === 'quiz' ? '<b>' + b.score + '/10</b><small>' + fmtTime(b.seconds) + '</small>' : (b.solved ? '<b>' + b.guesses + '/6</b><small>' + fmtTime(b.seconds) + '</small>' : '<b class="muted">–</b>');
      return '<li class="' + (me ? 'me' : '') + '"><span class="pl">' + (i === 0 && (g === 'quiz' || b.solved) ? '👑' : i + 1) + '</span><span>' + esc(b.name || '?') + '</span><span>' + val + '</span></li>';
    }).join('');
    var mineDone = myDone(g, t);
    el.innerHTML = '<h2>Heute in KahloGames</h2><div class="tabs"><button data-a="tab" data-v="quiz" aria-pressed="' + (g === 'quiz') + '">Quiz</button><button data-a="tab" data-v="wordle" aria-pressed="' + (g === 'wordle') + '">Wordle</button></div>' +
      (list.length ? (mineDone || !App.me ? '<ol class="board">' + rows + '</ol>' : '<p class="muted">' + (list.length === 1 ? '1 hat' : list.length + ' haben') + ' schon gespielt. Die Ergebnisse siehst du, wenn du selbst fertig bist.</p>') : '<p class="muted">Heute hat noch niemand gespielt.</p>') +
      '<p class="hint">' + (g === 'quiz' ? 'Meiste richtige Antworten gewinnt, bei Gleichstand die schnellere Zeit.' : 'Wenigste Versuche gewinnt, bei Gleichstand die schnellere Zeit.') + '</p>';
  }
  function renderMine() {
    var el = $('#mine'); if (!el) return;
    var q = myResults('quiz'), w = myResults('wordle');
    if (!q.length && !w.length) { el.hidden = true; return; }
    var avg = q.length ? (q.reduce(function (s, r) { return s + r.score; }, 0) / q.length) : 0;
    var won = w.filter(function (r) { return r.solved; });
    var dist = [1, 2, 3, 4, 5, 6].map(function (n) { return won.filter(function (r) { return r.guesses === n; }).length; });
    var mx = Math.max.apply(null, dist.concat([1])), last = myDone('wordle', todayStr());
    el.innerHTML = '<h2>Meine Statistik</h2>' +
      (q.length ? '<h3>Quiz</h3><div class="stats"><div><b>' + q.length + '</b><small>gespielt</small></div><div><b>' + avg.toLocaleString('de-DE', { maximumFractionDigits: 1 }) + '</b><small>Ø richtig</small></div><div><b>' + streak(q) + '</b><small>Tage am Stück</small></div></div>' : '') +
      (w.length ? '<h3>Wordle</h3><div class="stats"><div><b>' + w.length + '</b><small>gespielt</small></div><div><b>' + Math.round(won.length / w.length * 100) + ' %</b><small>gelöst</small></div><div><b>' + streak(w, function (r) { return r.solved; }) + '</b><small>Serie</small></div></div>' +
        '<div class="dist">' + dist.map(function (n, i) { return '<div><span>' + (i + 1) + '</span><i class="' + (last && last.solved && last.guesses === i + 1 ? 'cur' : '') + '" style="width:' + Math.max(8, n / mx * 100) + '%">' + n + '</i></div>'; }).join('') + '</div>' : '');
  }

  /* ---------- Quiz ---------- */
  function stopTimer() { clearInterval(App.timer); App.timer = null; }
  function needMe() { if (App.me) return false; toast('Wähle zuerst oben, wer du bist.'); var s = $('#me'); if (s) s.focus(); return true; }

  function openQuiz() {
    var t = todayStr();
    if (myDone('quiz', t)) return quizResult(myDone('quiz', t));
    if (needMe()) return;
    $('#app').innerHTML = '<main class="page"><div class="bar"><button class="back" data-a="home" aria-label="Zurück">' + ICON.back + '</button><h1>Quiz</h1></div><section class="card"><p class="muted">Lade die Fragen …</p></section></main><div id="toast" class="toast"></div>';
    loadQuiz(t).then(function (q) {
      App.quiz = q;
      var st = ls.get('qs.' + t);
      if (!st) { st = { day: t, answers: [], ms: 0, qStart: 0, pid: App.me.id }; ls.set('qs.' + t, st); }
      if (!st.answers.length && !st.qStart) return quizIntro(q, st);
      quizQuestion();
    }).catch(function () {
      $('#app').innerHTML = '<main class="page"><div class="bar"><button class="back" data-a="home" aria-label="Zurück">' + ICON.back + '</button><h1>Quiz</h1></div><section class="card"><h2>Noch keine Fragen da</h2><p>' + (online() ? 'Das heutige Quiz konnte nicht geladen werden. Versuch es gleich nochmal.' : 'Du bist offline, und das heutige Quiz ist noch nicht auf dem Handy. Sobald du Internet hast, lädt es von selbst.') + '</p><p>Das Wordle geht auch offline.</p><div class="row"><button class="btn" data-a="home">Zurück</button><button class="btn pri" data-a="wordle">Zum Wordle</button></div></section></main><div id="toast" class="toast"></div>';
    });
  }
  function quizIntro(q) {
    $('#app').innerHTML = '<main class="page"><div class="bar"><button class="back" data-a="home" aria-label="Zurück">' + ICON.back + '</button><h1>Quiz</h1></div>' +
      '<section class="card"><span class="tag">' + esc(fmtDate(q.datum)) + (q.set === 'vorrat' ? ' · Ersatzquiz' : '') + '</span><h2>' + esc(q.titel) + '</h2>' +
      (q.set === 'vorrat' ? '<p>Für heute gibt es keine Nachrichtenfragen. Stattdessen kommen 10 Fragen zum Allgemeinwissen, für alle dieselben.</p>' : '<p>10 Fragen zu den Nachrichten der letzten Tage.</p>') +
      '<ul class="rules"><li>Jede Frage hat vier Antworten, eine ist richtig.</li><li>Die Uhr läuft, solange eine Frage offen ist. Beim Lesen der Erklärung steht sie.</li><li>Jeder spielt das Quiz einmal. Schließt du die App, läuft die Uhr bei der offenen Frage weiter.</li></ul>' +
      '<div class="row"><button class="btn pri" data-a="qstart">Start</button></div></section></main><div id="toast" class="toast"></div>';
  }
  function quizState() { return ls.get('qs.' + todayStr()); }
  function quizQuestion() {
    var q = App.quiz, st = quizState(), i = st.answers.length;
    if (i >= N_Q) return quizFinish();
    if (!st.qStart) { st.qStart = Date.now(); ls.set('qs.' + st.day, st); }
    var x = q.fragen[i];
    $('#app').innerHTML = '<main class="page quiz"><div class="bar"><button class="back" data-a="home" aria-label="Zurück">' + ICON.back + '</button><h1>Quiz</h1><span class="clock" id="clock">0:00</span></div>' +
      progHtml(st, i) +
      '<section class="card qcard"><div class="qnum">Frage ' + (i + 1) + ' von ' + N_Q + '</div><p class="qtext">' + esc(x.f) + '</p><div class="answers">' +
      x.a.map(function (a, k) { return '<button class="ans" data-a="pick" data-k="' + k + '"><span class="k">' + 'ABCD'[k] + '</span><span>' + esc(a) + '</span><span class="mk"></span></button>'; }).join('') +
      '</div><div id="after"></div></section></main><div id="toast" class="toast"></div>';
    tick(); stopTimer(); App.timer = setInterval(tick, 250);
  }
  function progHtml(st, cur) { return '<div class="prog">' + Array.from({ length: N_Q }, function (_, k) { var a = st.answers[k]; return '<i class="' + (a ? (a.ok ? 'ok' : 'bad') : k === cur ? 'cur' : '') + '"></i>'; }).join('') + '</div>'; }
  function tick() { var st = quizState(), el = $('#clock'); if (!st || !el) return; el.textContent = fmtTime((st.ms + (st.qStart ? Date.now() - st.qStart : 0)) / 1000); }
  function pick(k) {
    var st = quizState(), i = st.answers.length, x = App.quiz.fragen[i];
    if (!st.qStart || $('.ans:disabled')) return;
    var ms = Date.now() - st.qStart;
    st.ms += ms; st.qStart = 0; st.answers.push({ k: k, ok: k === x.r, ms: ms }); ls.set('qs.' + st.day, st);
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
    var st = quizState(), q = App.quiz, me = App.me;
    var r = { id: 'qz-' + st.day + '-' + (st.pid || me.id), game: 'quiz', daily: st.day, pid: st.pid || me.id, name: (App.players.find(function (p) { return p.id === (st.pid || me.id); }) || me).name,
      score: st.answers.filter(function (a) { return a.ok; }).length, of: N_Q, seconds: Math.round(st.ms / 100) / 10, answers: st.answers.map(function (a) { return a.ok ? 1 : 0; }),
      set: q.set, titel: q.titel, offline: !online(), synced: false, at: new Date().toISOString() };
    var prev = myResults('quiz').filter(function (x) { return x.score === N_Q; }).map(function (x) { return x.seconds; });
    addResult(r);
    sync();
    quizResult(r, { fresh: true, rec: r.score === N_Q && (!prev.length || r.seconds < Math.min.apply(null, prev)) });
  }
  function quizResult(r, o) {
    o = o || {}; stopTimer();
    var q = ls.get('qz.' + r.daily), st = ls.get('qs.' + r.daily), p = place('quiz', r.daily);
    var msg = r.score === 10 ? 'Alles richtig!' : r.score >= 8 ? 'Stark!' : r.score >= 5 ? 'Ordentlich.' : 'Morgen wird’s besser.';
    $('#app').innerHTML = '<main class="page"><div class="bar"><button class="back" data-a="home" aria-label="Zurück">' + ICON.back + '</button><h1>Quiz</h1></div>' +
      '<section class="card score"><span class="tag">' + esc(fmtDate(r.daily)) + '</span><h2>' + msg + '</h2><p class="big">' + r.score + '<small> / ' + r.of + '</small></p><p>' + fmtTime(r.seconds) + (p && p.n > 1 ? ' · Platz ' + p.p + ' von ' + p.n + ' in KahloGames' : '') + '</p>' +
      (o.rec ? '<p class="rec">Neue Bestzeit für 10 von 10!</p>' : '') +
      '<p class="hint" data-sync-id="' + esc(r.id) + '">' + (r.synced ? 'In KahloGames eingetragen.' : online() ? 'Wird in KahloGames eingetragen …' : 'Offline gespielt: Das Ergebnis wird übertragen, sobald du wieder Internet hast.') + '</p>' +
      '<div class="row"><button class="btn" data-a="home">Startseite</button><button class="btn pri" data-a="wordle">Zum Wordle</button></div></section>' +
      (q ? '<section class="card"><h2>Die Antworten</h2><ol class="review">' + q.fragen.map(function (x, i) {
        var a = st && st.answers[i], ok = r.answers[i];
        return '<li><span class="m ' + (ok ? 'ok' : 'bad') + '">' + (ok ? '✓' : '✕') + '</span><div>' + esc(x.f) + '<small>' + (ok ? '' : (a ? 'Deine Antwort: ' + esc(x.a[a.k]) + ' · ' : '')) + 'Richtig: <b>' + esc(x.a[x.r]) + '</b></small><small>' + esc(x.info) + '</small></div></li>';
      }).join('') + '</ol></section>' : '') +
      '</main><div id="toast" class="toast"></div>';
    window.scrollTo(0, 0);
  }

  /* ---------- Wordle ---------- */
  var KB = ['qwertzuiopü', 'asdfghjklöä', '>yxcvbnm<'];
  var W = null;
  function wState(day) { return ls.get('ws.' + day) || { day: day, guesses: [], cur: '', t0: 0, ms: 0, done: false }; }
  function openWordle() {
    var t = todayStr(), d = myDone('wordle', t);
    if (!d && needMe()) return;
    W = wState(t); W.word = wordOf(t);
    if (!d && !W.pid) { W.pid = App.me.id; }
    renderWordle(true);
    if (d) setTimeout(function () { wordleEnd(d, false); }, 300);
  }
  function wordleKeys() {
    var st = {};
    W.guesses.forEach(function (g) { var e = evaluate(g, W.word); Array.from(g).forEach(function (c, i) { var v = e[i], o = st[c]; if (v === 'g' || (v === 'y' && o !== 'g') || (v === 'x' && !o)) st[c] = v; }); });
    return st;
  }
  function renderWordle(still) {
    var rows = '', ks = wordleKeys();
    for (var r = 0; r < W_TRIES; r++) {
      var g = W.guesses[r], cells = '';
      if (g) { var e = evaluate(g, W.word); Array.from(g).forEach(function (c, i) { cells += '<div class="wc ' + e[i] + (still || r < W.guesses.length - 1 ? ' st' : '') + '" style="--i:' + i + '">' + esc(c) + '</div>'; }); }
      else if (r === W.guesses.length && !W.done) { var cur = Array.from(W.cur); for (var i = 0; i < 5; i++) cells += '<div class="wc ' + (cur[i] ? 'filled' : '') + '">' + esc(cur[i] || '') + '</div>'; }
      else for (var j = 0; j < 5; j++) cells += '<div class="wc"></div>';
      rows += '<div class="wrow" data-r="' + r + '">' + cells + '</div>';
    }
    var kb = KB.map(function (row) { return '<div class="kr">' + Array.from(row).map(function (c) {
      if (c === '>') return '<button class="key wide" data-k="enter">Enter</button>';
      if (c === '<') return '<button class="key wide" data-k="back" aria-label="Löschen">⌫</button>';
      return '<button class="key ' + (ks[c] || '') + '" data-k="' + c + '">' + c + '</button>';
    }).join('') + '</div>'; }).join('');
    $('#app').innerHTML = '<main class="page wordle"><div class="bar"><button class="back" data-a="home" aria-label="Zurück">' + ICON.back + '</button><h1>Wordle</h1><button class="icon" data-a="wrules" aria-label="Regeln">?</button></div>' +
      '<div class="wgrid">' + rows + '</div>' + (W.done ? '<div class="row"><button class="btn pri" data-a="wresult">Ergebnis</button></div>' : '<div class="kb">' + kb + '</div>') +
      '</main>' + modalHtml() + '<div id="toast" class="toast" role="status"></div>';
  }
  function wordleType(k) {
    if (!W || W.done || App.view !== 'wordle' || App.modal) return;
    if (k === 'back') { W.cur = Array.from(W.cur).slice(0, -1).join(''); return paintCur(); }
    if (k === 'enter') return wordleSubmit();
    if (!/^[a-zäöü]$/.test(k) || Array.from(W.cur).length >= 5) return;
    if (!W.t0) { W.t0 = Date.now(); ls.set('ws.' + W.day, W); }
    W.cur += k; paintCur();
  }
  function paintCur() {
    var row = $('.wrow[data-r="' + W.guesses.length + '"]'); if (!row) return;
    var cur = Array.from(W.cur);
    $$('.wc', row).forEach(function (c, i) { c.textContent = cur[i] || ''; c.classList.toggle('filled', !!cur[i]); });
  }
  function shake(msg) { toast(msg); var row = $('.wrow[data-r="' + W.guesses.length + '"]'); if (row) { row.classList.remove('shake'); void row.offsetWidth; row.classList.add('shake'); } }
  function wordleSubmit() {
    var g = W.cur;
    if (Array.from(g).length < 5) return shake('Zu kurz, fünf Buchstaben bitte.');
    if (!words().ok.has(g)) return shake('Kenne ich nicht.');
    W.guesses.push(g); W.cur = '';
    var won = g === W.word, end = won || W.guesses.length >= W_TRIES;
    if (end) { W.done = true; W.ms = Date.now() - (W.t0 || Date.now()); }
    ls.set('ws.' + W.day, W);
    renderWordle(false);
    if (end) {
      var me = App.me, pid = W.pid || me.id;
      var r = { id: 'wd-' + W.day + '-' + pid, game: 'wordle', daily: W.day, pid: pid, name: (App.players.find(function (p) { return p.id === pid; }) || me).name, solved: won, guesses: won ? W.guesses.length : 0,
        seconds: Math.round(W.ms / 100) / 10, rows: W.guesses.map(function (x) { return evaluate(x, W.word); }), word: W.word, offline: !online(), synced: false, at: new Date().toISOString() };
      addResult(r); sync();
      setTimeout(function () { toast(won ? ['Genial!', 'Großartig!', 'Super!', 'Gut gemacht!', 'Knapp!', 'Puh, geschafft!'][W.guesses.length - 1] : W.word.toUpperCase(), 1600); }, 650);
      setTimeout(function () { wordleEnd(r, true); }, 1900);
    }
  }
  function shareText(r) {
    var p = r.daily.split('-');
    return 'Kahlo-Wordle ' + p[2] + '.' + p[1] + '. ' + (r.solved ? r.guesses : 'X') + '/6\n' + r.rows.map(function (row) { return Array.from(row).map(function (c) { return c === 'g' ? '🟩' : c === 'y' ? '🟨' : '⬜'; }).join(''); }).join('\n');
  }
  function wordleEnd(r) { App.modal = { k: 'wend', r: r }; redrawModal(); }

  /* ---------- Dialoge ---------- */
  function modalHtml() {
    var M = App.modal; if (!M) return '<div id="modal"></div>';
    var h = '';
    if (M.k === 'wend') {
      var r = M.r, p = place('wordle', r.daily);
      h = '<div class="score"><h2>' + (r.solved ? 'Gelöst in ' + r.guesses + ' / 6' : 'Diesmal nicht') + '</h2><p>Das Wort: <b>' + esc(r.word.toUpperCase()) + '</b>' + (r.solved ? ' · ' + fmtTime(r.seconds) : '') + '</p>' +
        (p && p.n > 1 ? '<p>Platz ' + p.p + ' von ' + p.n + ' in KahloGames</p>' : '') +
        '<div class="share">' + esc(shareText(r).split('\n').slice(1).join('\n')) + '</div>' +
        '<p class="hint"><span data-sync-id="' + esc(r.id) + '">' + (r.synced ? 'In KahloGames eingetragen.' : online() ? 'Wird in KahloGames eingetragen …' : 'Offline gespielt: Das Ergebnis wird übertragen, sobald du wieder Internet hast.') + '</span> Morgen gibt es ein neues Wort.</p></div>' +
        '<div class="row"><button class="btn" data-a="share">Teilen</button><button class="btn pri" data-a="home">Startseite</button></div>';
    } else if (M.k === 'wrules' || M.k === 'rules') {
      h = (M.k === 'rules' ? '<h2>Quiz des Tages</h2><ul class="rules"><li>Jeden Morgen gibt es 10 neue Fragen zu den Nachrichten der letzten Tage. Alle bekommen dieselben Fragen in derselben Reihenfolge.</li><li>Pro Frage vier Antworten, eine stimmt. Nach jeder Antwort gibt es eine kurze Erklärung.</li><li>Gewertet werden die richtigen Antworten. Bei Gleichstand gewinnt, wer weniger Zeit gebraucht hat. Die Zeit läuft nur, solange eine Frage offen ist.</li><li>Gibt es an einem Tag keine Nachrichtenfragen, kommt ein Ersatzquiz mit Allgemeinwissen.</li></ul>' : '') +
        '<h2>Wordle des Tages</h2><ul class="rules"><li>Errate das Wort mit fünf Buchstaben in höchstens sechs Versuchen. Jeder Versuch muss ein echtes Wort sein.</li><li><span class="swatches"><i style="background:var(--w-green)"></i></span> Buchstabe stimmt und steht an der richtigen Stelle.</li><li><span class="swatches"><i style="background:var(--w-yellow)"></i></span> Buchstabe kommt vor, aber an anderer Stelle.</li><li><span class="swatches"><i style="background:var(--w-grey)"></i></span> Buchstabe kommt nicht (mehr) vor.</li><li>Ä, Ö und Ü sind eigene Buchstaben. ß gibt es nicht, dafür steht ss.</li><li>Wenigste Versuche gewinnt den Tag, bei Gleichstand die schnellere Zeit (ab dem ersten Buchstaben).</li></ul>' +
        '<h2>Offline</h2><ul class="rules"><li>Einmal mit Internet geöffnet, läuft die App auch ohne. Das Wordle geht immer, das Quiz, sobald es einmal geladen wurde.</li><li>Ergebnisse warten auf dem Handy und gehen an KahloGames, sobald wieder Internet da ist.</li></ul>' +
        '<div class="row"><button class="btn pri" data-a="close">Alles klar</button></div>';
    }
    return '<div id="modal"><div class="back" data-a="bg"><div class="box" role="dialog">' + h + '</div></div></div>';
  }
  function redrawModal() { var el = $('#modal'); if (el) el.outerHTML = modalHtml(); else document.body.insertAdjacentHTML('beforeend', modalHtml()); }

  /* ---------- Ereignisse ---------- */
  function go(v) { App.modal = null; App.view = v; if (v === 'home') home(); else if (v === 'quiz') openQuiz(); else if (v === 'wordle') openWordle(); window.scrollTo(0, 0); }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-a],[data-k]'); if (!b) return;
    if (b.dataset.k && !b.dataset.a) { wordleType(b.dataset.k); return; }
    var a = b.dataset.a;
    if (a === 'bg' && e.target !== b) return;
    if (a === 'home' || a === 'quiz' || a === 'wordle') return go(a);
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
      var k = e.key === 'Enter' ? 'enter' : e.key === 'Backspace' ? 'back' : e.key.length === 1 ? e.key.toLowerCase() : '';
      if (k === 'ß') k = '';
      if (k) { e.preventDefault(); wordleType(k); }
    } else if (App.view === 'quiz' && /^[1-4abcd]$/i.test(e.key) && $('.ans:not(:disabled)')) {
      pick('abcd'.indexOf(e.key.toLowerCase()) >= 0 ? 'abcd'.indexOf(e.key.toLowerCase()) : +e.key - 1);
    } else if (App.view === 'quiz' && e.key === 'Enter' && $('[data-a="qnext"]')) $('[data-a="qnext"]').click();
  });
  window.addEventListener('online', function () { refreshStatus(); sync(); prefetch(); });
  window.addEventListener('offline', refreshStatus);
  var lastDay = todayStr();
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible') return;
    if (todayStr() !== lastDay) { lastDay = todayStr(); if (App.view === 'home') home(); }
    if (App.view === 'home') { sync(); }
    if (App.view === 'quiz') tick();
  });

  /* ---------- Sperre & Start ---------- */
  function start() {
    $('#gate').hidden = true;
    home(); prefetch(); sync();
    setInterval(function () { if (App.view === 'home' && online() && !App.syncing) sync(); }, 120000);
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
  window.KQ = { evaluate: evaluate, wordOf: wordOf, App: App };
  if (ls.get('pw')) start(); else gate();
})();
