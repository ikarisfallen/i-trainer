// Intonation Trainer: intervals over a drone and chord tones over an organ, on a fretless bass through a USB input.
// The listener is Practice Tracker's (listen.js, unchanged), as are the way the input is opened and the look; the drone
// is the song practice app's. tune.js reads how well in tune a note is, grade.js decides what comes next. Listening plays
// an interval on a piano, to be named (ear.js).
(function () {
  'use strict';
  const BUILD = '29 Dec a';
  const { SCALES, CHORDS, FLATS, DEGREES, mod, degreesOf, names, pureCents, groups } = RP.music, { grader, tally, THREE } = RP.grade, ear = RP.ear, { pitchNear } = RP.tune, sound = RP.sound, { getCtx } = sound;
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const FLAGS = new URLSearchParams(location.search), SIM = FLAGS.has('sim'), ANY_INPUT = FLAGS.has('any');
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v === null ? d : v; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* full or blocked: this visit only */ } };

  const prefs = { kind: 'int', root: 0, scale: 'ionian', chord: 'maj7', starts: [0, 1, 2, 3], dir: 'up', octs: '1', order: 'order', say: 'notes', fix: true, tol: '20', pure: '0', lead: '1', fifth: '1', vol: 60, ...load('itr-prefs', {}) };
  const keep = () => save('itr-prefs', prefs);
  let runs = load('itr-runs', []); // one a run: { t, id (what was played, see idOf), kind, root, type, dir, n, ok, m, sum, abs, per } (see tally in grade.js), whole (played to the end). A round of Listening: kind 'ear', n (asked), ok (right on the first guess), got (right at all), per: { interval: [asked, first, at all, 0, 0] }

  let toastT = 0;
  function toast(text) { $('toast').textContent = text; $('toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { $('toast').hidden = true; }, 7000); }

  /* ---------------- words ---------------- */

  const typeOf = () => (prefs.kind === 'arp' ? prefs.chord : prefs.scale);
  const chordName = (k) => 'C' + CHORDS[k][0];
  const spelled = (root, kind, type) => names(root, degreesOf(kind, type));
  const titleOf = (r) => { if (r.kind === 'ear') return 'Listening'; const n = spelled(r.root, r.kind, r.type)[0]; return r.kind === 'arp' ? n + CHORDS[r.type][0] : n + ' ' + SCALES[r.type][0]; };
  const DIRS = { up: 'up', down: 'down', both: 'up and down' };
  const idOf = (r) => [r.kind, r.type, r.dir].concat(r.octs === 2 ? 2 : []).join(':'); // any root: the same exercise
  const pct = (a, b) => Math.round((100 * a) / b);
  const cents = (c) => (c > 0 ? '+' : c < 0 ? '−' : '') + Math.abs(c);
  const offBy = (c) => (c === 0 ? 'dead on' : Math.abs(c) + ' cents ' + (c > 0 ? 'sharp' : 'flat'));

  /* ---------------- views ---------------- */

  const VIEWS = ['home', 'play', 'listen', 'report', 'tuner', 'progress', 'settings'];
  let view = 'home';
  function show(v, title) {
    if (view === 'home' && v !== 'home') history.pushState({ v }, '');
    view = v;
    VIEWS.forEach((x) => { $(x).hidden = x !== v; const f = $(x + '-foot'); if (f) f.hidden = x !== v; });
    $('back').hidden = v === 'home';
    ['tuner-btn', 'progress-btn', 'settings-btn'].forEach((b) => { $(b).hidden = v !== 'home'; });
    $('title').textContent = title || 'Intonation';
    if (v !== 'play') $(v).scrollTop = 0;
  }
  window.addEventListener('popstate', () => { if (run) end(false, true); if (quiz) leaveEar(); show('home'); renderHome(); });
  $('back').onclick = () => history.back();

  /* ---------------- home ---------------- */

  function chips(box, list, on, pick) {
    $(box).replaceChildren(...list.map(([v, text]) => { const b = el('button', on(v) ? 'on' : '', text); b.setAttribute('aria-pressed', on(v)); b.onclick = () => { pick(v); keep(); renderHome(); }; return b; }));
  }
  function renderPrefs() {
    document.querySelectorAll('.seg').forEach((s) => s.querySelectorAll('button').forEach((b) => { const on = String(prefs[s.dataset.pref]) === b.dataset.v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }));
    $('fix').setAttribute('aria-checked', prefs.fix);
    $('fix-text').textContent = 'More than ' + prefs.tol + ' cents out: play the note again. Miss it again: right ' + THREE + ' times in a row to go on.';
  }
  function renderHome() {
    $('home').classList.toggle('ear', prefs.kind === 'ear');
    if (prefs.kind === 'ear') {
      renderPrefs();
      $('about').textContent = 'You hear two notes on a piano, low then high. Name the interval, in ' + ear.TRIES + ' guesses at most. No bass needed.';
      const l = runs.filter((r) => r.id === idOf({ kind: 'ear', type: 'ear', dir: 'up', octs: +prefs.octs })).slice(-1)[0];
      $('last').textContent = l ? 'Last time ' + l.ok + ' of ' + l.n + ' right on the first guess.' : 'Not played yet.';
      return;
    }
    const arp = prefs.kind === 'arp', set = arp ? CHORDS : SCALES, key = arp ? 'chord' : 'scale';
    renderPrefs();
    $('about').textContent = arp ? 'The 1 3 5 7 of a chord, from each of its notes in turn, over the chord on an organ.' : 'The 1 and then each other note of the scale, over a drone.';
    chips('roots', FLATS.map((_, i) => [i, spelled(i, prefs.kind, typeOf())[0]]), (v) => v === prefs.root, (v) => { prefs.root = v; });
    $('type-head').textContent = arp ? 'Chord' : 'Scale';
    const rootName = spelled(prefs.root, prefs.kind, typeOf())[0];
    chips('types', Object.keys(set).map((k) => [k, arp ? rootName + set[k][0] : set[k][0]]), (v) => v === prefs[key], (v) => { prefs[key] = v; });
    $('starts-row').hidden = !arp;
    if (arp) chips('starts', degreesOf('arp', prefs.chord).map((d, i) => [i, d.deg]), (v) => prefs.starts.includes(v), (v) => { const s = prefs.starts.includes(v) ? prefs.starts.filter((x) => x !== v) : prefs.starts.concat(v).sort(); if (s.length) prefs.starts = s; else toast('At least one note to start from.'); });
    const mine = runs.filter((r) => r.whole && r.id === idOf({ kind: prefs.kind, type: typeOf(), dir: prefs.dir, octs: +prefs.octs })), last = mine[mine.length - 1];
    $('last').textContent = last ? 'Last time ' + pct(last.ok, last.n) + '% in tune, in ' + spelled(last.root, last.kind, last.type)[0] + '. Best ' + Math.max(...mine.map((r) => pct(r.ok, r.n))) + '%.' : 'Not played yet.';
  }
  document.querySelectorAll('.seg button').forEach((b) => { b.onclick = () => { prefs[b.parentElement.dataset.pref] = b.dataset.v; keep(); if (view === 'home') renderHome(); else renderPrefs(); }; });
  $('fix').onclick = () => { prefs.fix = !prefs.fix; keep(); renderPrefs(); };

  /* ---------------- the strip: flat to sharp ---------------- */

  const SPAN = 60; // cents from the middle to each end
  const place = (c) => 50 + 50 * Math.max(-1, Math.min(1, c / SPAN)) * 0.97 + '%';
  function strip(id) {
    const s = $(id), bar = el('div', 'bar'), z = el('div', 'zone'), hit = el('i', 'hit'), live = el('i', 'live'), cap = el('span', 'cap');
    bar.append(z, el('div', 'mid')); hit.hidden = live.hidden = true;
    s.replaceChildren(bar, live, hit, el('span', '', '♭ flat'), cap, el('span', '', 'sharp ♯'));
    return {
      reset(t = +prefs.tol) { z.style.left = place(-t); z.style.right = 100 - parseFloat(place(t)) + '%'; hit.hidden = live.hidden = true; cap.textContent = '±' + t + ' cents'; },
      hit(c) { hit.hidden = c === null; if (c !== null) hit.style.left = place(c); },
      live(c) { live.hidden = c === null; if (c !== null) live.style.left = place(c); },
    };
  }
  const pStrip = strip('strip'), tStrip = strip('t-strip');

  /* ---------------- an exercise ---------------- */

  let run = null; // { o (what was asked for), S (the grader), names, degs, tiles, hold, wake, shown }

  const nameOf = (note) => run.names[mod(note.semis)];
  const sayNote = (note) => (prefs.say === 'degrees' ? note.deg : nameOf(note));
  const the = (x) => (prefs.say === 'degrees' ? 'the ' : '') + x; // ("the ♭3", but "E♭")
  const sayPitch = (midi) => { const s = mod(Math.round(midi) - run.o.root), d = run.degs.find((x) => mod(x.semis) === s); return prefs.say === 'degrees' ? (d ? d.deg : DEGREES[s]) : run.names[s] || FLATS[mod(Math.round(midi))]; };

  function drone() {
    const o = run.o, c = (s) => (o.pure ? pureCents(s, run.degs) : 0);
    const five = prefs.fifth === '1' && run.degs.some((d) => d.deg === '5');
    sound.volume(prefs.vol / 100);
    sound.start(o.kind === 'arp' ? sound.organVoices(o.root, run.degs.map((d) => d.semis), c) : sound.droneVoices(o.root, five, c));
  }
  const stayOn = () => { if (navigator.wakeLock) navigator.wakeLock.request('screen').then((w) => { if (run) run.wake = w; else w.release(); }).catch(() => {}); };

  function start() {
    if (prefs.kind === 'ear') { startEar(); return; }
    getCtx().resume();
    if (!input && !SIM) { toast('Plug in the Mustang, then tap the plug.'); connect(); return; }
    const o = { kind: prefs.kind, type: typeOf(), root: prefs.root, dir: prefs.dir, octs: +prefs.octs, order: prefs.order, starts: prefs.starts, pure: prefs.pure === '1' };
    const degs = degreesOf(o.kind, o.type), list = groups(o);
    run = { o, degs, list, names: names(o.root, degs), hold: 0, S: grader({ groups: list, root: o.root, tol: +prefs.tol, fix: prefs.fix, octaves: o.octs === 2, lead: prefs.lead === '1', cents: (n) => (o.pure ? pureCents(n.semis, degs) : 0) }) };
    show('play', titleOf(o));
    $('where').textContent = (o.kind === 'arp' ? 'Chord tones ' : 'Intervals ') + DIRS[o.dir] + (o.octs === 2 ? ', 2 octaves' : '') + (o.pure ? ', pure tuning' : '') + (prefs.fix ? '' : ', Fix misses off');
    $('vol-name').textContent = o.kind === 'arp' ? 'Organ' : 'Drone';
    $('vol').setAttribute('aria-label', $('vol-name').textContent + ' volume');
    $('vol').value = prefs.vol;
    $('dots').replaceChildren(...list.map(() => el('i')));
    pStrip.reset(); say('Take your time.', o.octs === 2 ? 'Start ' + (o.dir === 'down' ? 'high' : o.dir === 'up' ? 'low' : 'low to go up and high to go down') + ', so there is room for two octaves.' : 'Let each note ring for half a second.');
    target = null; pending = null;
    drawGroup(); drone(); stayOn();
  }

  function say(big, small, cls) { const b = el('b', cls || '', big); $('status').replaceChildren(b, document.createTextNode(small || '')); }

  function drawGroup() { // the notes of this group, big
    const S = run.S, st = S.steps[S.pos], g = run.list[st.g], two = prefs.say === 'both';
    run.shown = st.g;
    const wide = run.o.octs === 2, pair = g.notes.length === 2, way = g.down ? 'down' : 'up';
    $('ask').textContent = 'Play ' + (pair ? sayNote(g.notes[0]) + ' and ' + (g.notes[1].far ? 'the ' + (g.down ? 'lower ' : 'higher ') : '') + sayNote(g.notes[1]) : g.notes.slice(0, 4).map(sayNote).join(' ')) + (pair || !wide ? ', going ' + way : ', two octaves ' + way);
    // Under a note: its degree, if both are asked for, and over two octaves where to start and which note is past the octave.
    const under = (n, i) => [two ? n.deg : '', !wide ? '' : i === 0 ? (g.down ? 'start high' : 'start low') : pair && n.far ? '2nd octave' : ''].filter(Boolean).join(' · ');
    $('tiles').className = pair ? '' : wide ? 'many eight' : 'many';
    run.tiles = g.notes.map((n, i) => { const t = el('div', 'tile'); t.append(el('b', '', sayNote(n)), el('small', '', under(n, i)), el('em')); return t; });
    $('tiles').replaceChildren(...run.tiles);
    mark();
  }
  function mark() { // which note is wanted, how the three in a row stand, how far along
    const S = run.S, at = S.steps[S.now()], F = S.fix;
    run.tiles.forEach((t, i) => t.classList.toggle('now', i === at.i));
    $('pips').hidden = !(F && F.drill);
    if (F && F.drill) { $('pips').querySelectorAll('i').forEach((p, i) => p.classList.toggle('on', i < F.n)); $('pips').querySelector('span').textContent = F.n + ' of ' + THREE + ' in a row'; }
    [...$('dots').children].forEach((d, g) => {
      const mine = S.steps.map((s, i) => [s, i]).filter(([s]) => s.g === g);
      d.className = g === at.g ? 'now' : mine[mine.length - 1][1] >= S.pos ? '' : mine.every(([, i]) => S.first[i] && S.first[i].ok) ? 'good' : 'part';
    });
  }

  let moveT = 0;
  function judge(midi, t) { // a note was played, and its pitch read
    if (!run || run.S.done || t < run.hold) return;
    if (moveT) { clearTimeout(moveT); moveT = 0; drawGroup(); } // (the last group was still on show)
    const S = run.S, r = S.heard(midi); if (!r) return;
    const now = getCtx().currentTime, st = S.steps[r.step], tile = run.tiles[st.i], em = tile.lastChild, it = the(sayNote(r.note)), what = r.wrong ? 'That was ' + the(sayPitch(midi)) + '.' : offBy(r.cents);
    const cap = what[0].toUpperCase() + what.slice(1), cls = r.ok ? 'good-t' : 'bad-t';
    target = r.kind === 'same' || r.kind === 'octave' ? target : r.wrong ? null : r.note;
    if (r.kind !== 'same' && r.kind !== 'octave') { pStrip.hit(r.wrong ? null : r.cents); em.className = cls; em.textContent = r.wrong ? '✗' : (r.ok ? '✓ ' : '✗ ') + cents(r.cents); }
    const next = S.done ? null : the(sayNote(S.steps[S.now()].note));
    if (r.kind === 'same') say('Now ' + it, r.note.semis % 12 === 0 && r.note.semis ? 'The one ' + (Math.abs(r.note.semis) > 12 ? 'two octaves' : 'an octave') + ' away.' : '');
    else if (r.kind === 'octave') say('Right note, wrong octave', 'Play ' + it + ' ' + (r.low ? 'higher' : 'lower') + '.');
    else if (r.kind === 'wait') say(cap, 'Play ' + it + '.', 'bad-t');
    else if (r.kind === 'on') say(cap, '', cls);
    else if (r.kind === 'fixed') say(cap, 'Put right. Go on.', cls);
    else if (r.kind === 'again') say(cap, 'Play ' + it + ' again.', cls);
    else if (r.kind === 'three') say(cap, 'Now right ' + THREE + ' times in a row' + (S.fix.lead ? ', from ' + next + ' each time.' : '.'), cls);
    else if (r.kind === 'reset') say(cap, 'Back to 0. ' + (S.fix.lead ? 'From ' + next + ' again.' : 'Again.'), cls);
    else if (r.kind === 'count') say(cap, S.fix.n + ' of ' + THREE + '. ' + (S.fix.lead ? 'From ' + next + ' again.' : 'Again.'), cls);
    else if (r.kind === 'lead') say('Now ' + next, it[0].toUpperCase() + it.slice(1) + ' was ' + offBy(r.cents) + '.');
    // After a miss, a note already on its way was meant for what the page showed before.
    if (['again', 'three', 'reset'].includes(r.kind)) run.hold = now + 0.15;
    if (S.done) { mark0(); moveT = setTimeout(() => { moveT = 0; end(true); }, 900); }
    else if (S.steps[S.pos].g !== run.shown) { mark0(); moveT = setTimeout(() => { moveT = 0; if (run) drawGroup(); }, 700); }
    else mark();
  }
  function mark0() { run.tiles.forEach((t) => t.classList.remove('now')); $('pips').hidden = true; }

  function end(whole, quiet) { // over: kept if there is something to keep, and reported
    const r = run; if (!r) return;
    clearTimeout(moveT); moveT = 0; run = null; target = null; pending = null; sound.stop();
    if (r.wake) r.wake.release().catch(() => {});
    const t = tally(r.S), o = r.o;
    if (t.n < 2) { if (!quiet) history.back(); return; }
    const s = { t: Date.now(), id: idOf(o), kind: o.kind, root: o.root, type: o.type, dir: o.dir, octs: o.octs, whole, ...t };
    runs.push(s); runs = runs.slice(-1000); save('itr-runs', runs);
    if (!quiet) report(s, r);
  }

  /* ---------------- Listening ---------------- */

  let quiz = null; // { octs, q (the question, see ear.js), rec (this round, kept in runs from its first answer on), tiles, lit (timers) }

  function startEar() {
    getCtx().resume();
    quiz = { octs: +prefs.octs, q: null, lit: [], rec: { t: Date.now(), id: '', kind: 'ear', type: 'ear', dir: 'up', root: 0, octs: +prefs.octs, whole: true, n: 0, ok: 0, got: 0, per: {} } };
    quiz.rec.id = idOf(quiz.rec);
    show('listen', 'Listening');
    nextEar();
  }
  function leaveEar() { quiz.lit.forEach(clearTimeout); quiz = null; sound.hush(); }
  function nextEar() {
    quiz.q = ear.ask(quiz.octs, quiz.q);
    $('listen').scrollTop = 0;
    drawEar(); playEar();
  }
  async function playEar() { // the low note, then the high one, each lit as it sounds
    const Z = quiz; Z.lit.forEach(clearTimeout); Z.lit = []; Z.tiles.forEach((t) => t.classList.remove('now'));
    try {
      const at = await sound.piano([Z.q.low, Z.q.low + Z.q.semis], 1);
      if (!at || quiz !== Z) return;
      const light = (i) => Z.tiles.forEach((t, j) => t.classList.toggle('now', i === j));
      at.forEach((s, i) => Z.lit.push(setTimeout(light, 1000 * s, i))); Z.lit.push(setTimeout(light, 1000 * at[1] + 1800, -1));
    } catch (e) { if (quiz === Z) toast('The piano did not load. Check the connection, then tap Play it again.'); }
  }
  function drawEar() {
    const { q, rec } = quiz, over = q.done, names = over ? ear.notes(q) : ['?', '?'], n = ear.left(q), last = q.wrong[q.wrong.length - 1], all = ear.list(quiz.octs), cap = (s) => s[0].toUpperCase() + s.slice(1);
    $('l-score').textContent = rec.n ? rec.ok + ' of ' + rec.n + ' right on the first guess' : (quiz.octs === 2 ? 'Up to two octaves' : 'Up to an octave');
    const big = el('b', over ? (q.right ? 'good-t' : 'bad-t') : last ? 'bad-t' : '', over ? (q.right ? 'Yes: ' + q.name : cap(q.name)) : last ? 'Not ' + (last === 24 ? '' : 'the ') + all[last - 1].name : 'Which interval?');
    const nth = ['first', 'second', 'third'][q.wrong.length];
    $('l-say').replaceChildren(big, document.createTextNode(over ? names.join(' to ') + ', the 1 and the ' + q.deg + '. ' + (q.right ? 'Right on the ' + nth + ' guess.' : 'That was the last guess.') : n + (n === 1 ? ' guess' : ' guesses') + ' left'));
    quiz.tiles = names.map((x, i) => { const t = el('div', 'tile'); t.append(el('b', '', x), el('small', '', over ? (i ? q.deg : '1') : i ? 'high' : 'low')); return t; });
    $('l-notes').replaceChildren(...quiz.tiles);
    $('l-grid').className = 'chips four' + (over ? ' over' : '');
    $('l-grid').replaceChildren(...all.map((x) => {
      const no = q.wrong.includes(x.semis), yes = over && x.semis === q.semis, b = el('button', no ? 'no' : yes ? 'yes' : '');
      b.append(el('b', '', (no ? '✗ ' : yes ? '✓ ' : '') + x.deg), el('small', '', x.name));
      b.disabled = over || no; b.onclick = () => guessEar(x.semis);
      return b;
    }));
    $('l-next').disabled = !over;
  }
  function guessEar(semis) {
    const { q, rec } = quiz, r = ear.guess(q, semis); if (!r) return;
    if (q.done) {
      const p = rec.per[q.deg] = rec.per[q.deg] || [0, 0, 0, 0, 0], first = q.right && !q.wrong.length;
      rec.n++; p[0]++; if (first) { rec.ok++; p[1]++; } if (q.right) { rec.got++; p[2]++; }
      if (rec.n === 1) { runs.push(rec); runs = runs.slice(-1000); }
      save('itr-runs', runs); // (after every answer, as the phone may close the app at any time)
    }
    drawEar();
    if (r === 'out') playEar(); // heard once more, now with its name
  }

  /* ---------------- after a run, and progress ---------------- */

  const lean = (p) => { const m = p[0] - p[4]; return m ? Math.round(p[2] / m) : null; };
  const leans = (c) => (c === null ? '–' : Math.abs(c) < 3 ? 'centred' : Math.abs(c) + (c > 0 ? ' sharp' : ' flat'));
  const degSort = (a, b) => { const v = (d) => +d.replace(/[♭♯]/g, '') + (d.includes('♭') ? -0.4 : d.includes('♯') ? 0.4 : 0); return v(a) - v(b); };
  function degTable(per, nm) {
    const t = el('table'), h = el('tr'); h.append(el('th', '', 'Note'), el('th', '', ''), el('th', '', 'In tune'), el('th', '', 'On average')); t.append(h);
    Object.keys(per).sort(degSort).forEach((d) => {
      const p = per[d], tr = el('tr'), bar = el('td', 'wide'), s = el('span', 'share'), i = el('i'); i.style.width = pct(p[1], p[0]) + '%'; s.append(i); bar.append(s);
      tr.append(el('td', '', d + (nm ? ' ' + nm(d) : '')), bar, el('td', '', p[1] + ' of ' + p[0]), el('td', '', leans(lean(p)))); t.append(tr);
    });
    return t;
  }
  function earTable(per) {
    const t = el('table'), h = el('tr'); h.append(el('th', '', 'Interval'), el('th', '', ''), el('th', '', 'First guess'), el('th', '', 'In three')); t.append(h);
    ear.list(2).filter((x) => per[x.deg]).forEach((x) => { const p = per[x.deg], tr = el('tr'), bar = el('td', 'wide'), s = el('span', 'share'), i = el('i'); i.style.width = pct(p[1], p[0]) + '%'; s.append(i); bar.append(s); tr.append(el('td', '', x.deg), bar, el('td', '', p[1] + ' of ' + p[0]), el('td', '', p[2] + ' of ' + p[0])); t.append(tr); });
    return t;
  }
  function report(s, r) {
    show('report', titleOf(s));
    const box = $('report'), score = el('p', 'score', pct(s.ok, s.n) + '%');
    score.append(el('small', '', ' in tune'));
    const by = (d) => { const x = r.degs.find((q) => q.deg === d); return x ? r.names[mod(x.semis)] : ''; };
    const worst = Object.keys(s.per).filter((d) => s.per[d][1] < s.per[d][0]).sort((a, b) => s.per[a][1] / s.per[a][0] - s.per[b][1] / s.per[b][0] || s.per[b][3] - s.per[a][3])[0];
    const prev = runs.slice(0, -1).filter((x) => x.whole && x.id === s.id).slice(-1)[0];
    box.replaceChildren(score,
      el('p', 'note', s.ok + ' of ' + s.n + ' notes within ' + prefs.tol + ' cents the first time.' + (s.m ? ' On average ' + Math.round(s.abs / s.m) + ' cents off.' : '') + (s.whole ? '' : ' Stopped early.')),
      el('p', 'note', (worst ? 'Work on the ' + worst + ' (' + by(worst) + ')' + (Math.abs(lean(s.per[worst]) || 0) >= 5 ? ': it runs ' + (lean(s.per[worst]) > 0 ? 'sharp.' : 'flat.') : '.') : 'Every note in tune the first time.') + (prev ? ' Last time ' + pct(prev.ok, prev.n) + '%.' : '')),
      degTable(s.per, by));
    $('next-key').textContent = 'Up a fourth: ' + spelled(mod(s.root + 5), s.kind, s.type)[0];
  }
  function add(list) { const per = {}; list.forEach((r) => Object.keys(r.per).forEach((d) => { const p = per[d] = per[d] || [0, 0, 0, 0, 0]; r.per[d].forEach((v, i) => { p[i] += v; }); })); return per; }
  function renderProgress() {
    const box = $('progress'), from = Date.now() - 30 * 864e5, list = runs.filter((r) => r.t >= from), out = [];
    if (!list.length) { box.replaceChildren(el('p', 'note', 'Nothing in the last 30 days. Play an exercise and it shows here.')); return; }
    out.push(el('p', 'note', 'The last 30 days. Only the first try at each note counts, so playing it again to put it right does not raise the numbers.'));
    [['int', 'Intervals over a drone'], ['arp', 'Chord tones over a chord']].forEach(([k, text]) => { const l = list.filter((r) => r.kind === k); if (l.length) out.push(el('h2', '', text), degTable(add(l))); });
    const heardL = list.filter((r) => r.kind === 'ear'); if (heardL.length) out.push(el('h2', '', 'Listening'), earTable(add(heardL)));
    out.push(el('h2', '', 'Latest'));
    const t = el('table');
    list.slice(-15).reverse().forEach((r) => { const tr = el('tr'); tr.append(el('td', '', titleOf(r)), el('td', '', r.kind === 'ear' ? (r.octs === 2 ? '2 octaves' : '1 octave') : DIRS[r.dir] + (r.octs === 2 ? ' ×2' : '')), el('td', '', pct(r.ok, r.n) + '%'), el('td', '', new Date(r.t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }))); t.append(tr); });
    out.push(t); box.replaceChildren(...out);
  }

  /* ---------------- listening ---------------- */

  // A note is reported about a fifth of a second after its attack. Its tuning is read over GRADE seconds after the attack
  // (past the pick noise, and long enough for a low F), or up to the next note. That is where the finger landed: sliding
  // into tune after it does not change the grade, though the thin line on the strip follows it.
  const GRADE = [0.06, 0.46], KEEP = 2.5;
  let buf = new Float32Array(0), bufAt = 0, sr = 48000, pending = null, target = null, near = null;
  let quiet = []; // the input's level every half second (see leak)

  function read(p, until) {
    pending = null;
    const got = pitchNear(buf, sr, p.t + GRADE[0] - bufAt, until - bufAt, p.midi);
    const midi = got ? got.midi : p.midi;
    near = midi;
    if (view === 'tuner') tuned(midi, true); else judge(midi, p.t);
  }
  function block(data, t, notes) {
    const keepN = Math.min(buf.length, Math.max(0, Math.round(sr * KEEP) - data.length)), all = new Float32Array(keepN + data.length);
    all.set(buf.subarray(buf.length - keepN)); all.set(data, keepN); buf = all; bufAt = t - keepN / sr;
    const now = t + data.length / sr;
    for (const n of notes) { if (pending) read(pending, Math.min(pending.t + GRADE[1], n.t - 0.01)); pending = n; near = n.midi; quiet = []; }
    if (pending && now >= pending.t + GRADE[1]) read(pending, pending.t + GRADE[1]);
    if (view === 'tuner' || (run && target)) {
      const p = near !== null && !pending ? pitchNear(buf, sr, now - 0.16 - bufAt, now - bufAt, near) : null;
      if (view === 'tuner') tuned(p ? p.midi : null, false); else if (!pending) pStrip.live(p && Math.abs(run.S.off(p.midi, target)) < SPAN * 1.5 ? run.S.off(p.midi, target) : null);
    }
    leak(data);
  }
  // The Mustang mixes what reaches it by Bluetooth into what it sends over USB, so with the phone's Bluetooth on the
  // drone comes back in and spoils the readings. A string dies away; a sound that holds steady for three seconds with
  // no note played is the drone.
  let sum = 0, count = 0, warned = false;
  function leak(d) {
    for (let i = 0; i < d.length; i++) sum += d[i] * d[i];
    count += d.length; if (count < sr / 2) return;
    quiet.push(Math.sqrt(sum / count)); sum = count = 0;
    if (!sound.playing()) { quiet = []; return; }
    if (quiet.length > 8) quiet.shift();
    const q = quiet.slice(-6);
    if (!warned && quiet.length > 7 && Math.min(...q) > 0.002 && Math.max(...q) < 1.08 * Math.min(...q)) { warned = true; toast('The drone is coming back in through the input. Turn off the phone’s Bluetooth, so that only the bass is heard.'); }
  }

  function tuned(midi, hit) {
    if (midi === null) { tStrip.live(null); return; }
    const m = Math.round(midi), c = Math.round((midi - m) * 100);
    $('t-note').textContent = FLATS[mod(m)] + (Math.floor(m / 12) - 1);
    $('t-cents').textContent = c === 0 ? 'In tune' : offBy(c); $('t-cents').className = Math.abs(c) <= 5 ? 'good-t' : '';
    if (hit) tStrip.hit(null);
    tStrip.live(c);
  }

  let input = null, level = 0, connecting = false;
  const CAPTURE = `class Capture extends AudioWorkletProcessor {
    constructor() { super(); this.buf = new Float32Array(2048); this.n = 0; this.t = 0; }
    process(inputs) {
      const ch = inputs[0] && inputs[0][0];
      if (ch) {
        if (this.n === 0) this.t = currentFrame / sampleRate;
        this.buf.set(ch, this.n); this.n += ch.length;
        if (this.n >= this.buf.length) { this.port.postMessage({ t: this.t, data: this.buf }, [this.buf.buffer]); this.buf = new Float32Array(2048); this.n = 0; }
      }
      return true;
    }
  }
  registerProcessor('capture', Capture);`;

  function setInput(label) {
    const bad = !input && label !== 'Connect USB';
    $('input-label').textContent = label; $('input').title = label;
    $('input').classList.toggle('on', !!input); $('input').classList.toggle('bad', bad);
    if (bad) toast(label === 'Allow the mic' ? 'The app needs permission to use the microphone input.' : label + '.');
  }
  function closeInput() {
    if (!input) return;
    input.stream.getTracks().forEach((t) => { t.onended = null; t.stop(); });
    input.node.port.onmessage = null; input.src.disconnect(); input.node.disconnect();
    input = null; level = 0; pending = null; near = null; buf = new Float32Array(0);
  }
  async function listenTo(stream, id, label) {
    const c = getCtx(); sr = c.sampleRate;
    if (!c.captureReady) c.captureReady = c.audioWorklet.addModule(URL.createObjectURL(new Blob([CAPTURE], { type: 'application/javascript' })));
    await c.captureReady;
    const src = c.createMediaStreamSource(stream), sink = c.createGain(), node = new AudioWorkletNode(c, 'capture', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' });
    const listener = RP.analysis.liveListener(sr, 0.5);
    node.port.onmessage = (ev) => {
      const d = ev.data.data; let peak = 0;
      for (let i = 0; i < d.length; i += 4) peak = Math.max(peak, Math.abs(d[i]));
      level = Math.max(peak, level * 0.8);
      block(d, ev.data.t, listener.push(d, ev.data.t));
    };
    sink.gain.value = 0; // the input is listened to, never played back
    src.connect(node); node.connect(sink); sink.connect(c.destination);
    input = { id, stream, src, node };
    stream.getAudioTracks()[0].onended = () => { closeInput(); setInput('USB unplugged'); };
    setInput(label);
  }
  // Find the USB input and open it. Nothing else is ever opened (?any: the default input, for trying it on a computer).
  async function connect() {
    if (connecting || SIM) return;
    connecting = true;
    try {
      const md = navigator.mediaDevices;
      if (!md || !md.getUserMedia) throw new Error('no audio input');
      getCtx().resume();
      const list = async () => (await md.enumerateDevices()).filter((d) => d.kind === 'audioinput');
      let devs = await list();
      if (!devs.some((d) => d.label)) { (await md.getUserMedia({ audio: true })).getTracks().forEach((t) => t.stop()); devs = await list(); } // names stay hidden until the mic is allowed
      const usb = devs.find((d) => /usb|mustang/i.test(d.label)), dev = usb || (ANY_INPUT && devs.length ? { deviceId: '', label: 'Default input' } : null);
      if (input && dev && input.id === dev.deviceId) return;
      closeInput();
      if (!dev) { setInput('No USB input'); return; }
      const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
      if (dev.deviceId) audio.deviceId = { exact: dev.deviceId };
      await listenTo(await md.getUserMedia({ audio }), dev.deviceId, usb ? 'USB connected' : dev.label);
    } catch (e) { closeInput(); setInput(e && e.name === 'NotAllowedError' ? 'Allow the mic' : 'No USB input'); } finally { connecting = false; }
  }
  function meter() {
    const db = level > 0 ? 20 * Math.log10(level) : -100;
    $('level').style.height = Math.max(0, Math.min(100, ((db + 60) / 60) * 100)) + '%';
    $('level').style.background = level > 0.95 ? 'var(--bad)' : '';
    requestAnimationFrame(meter);
  }

  /* ---------------- wiring ---------------- */

  $('go').onclick = start;
  $('again').onclick = start;
  $('next-key').onclick = () => { prefs.root = mod(prefs.root + 5); keep(); start(); };
  $('l-again').onclick = () => { getCtx().resume(); playEar(); };
  $('l-next').onclick = nextEar;
  $('stop').onclick = () => end(false);
  $('skip').onclick = () => { if (!run || run.S.done) return; if (moveT) { clearTimeout(moveT); moveT = 0; } run.S.skip(); target = null; pending = null; pStrip.reset(); if (run.S.done) { end(true); return; } say('Skipped', 'It is not counted unless you had played it.'); if (run.S.steps[run.S.pos].g !== run.shown || !run.tiles) drawGroup(); else mark(); };
  $('vol').oninput = () => { prefs.vol = +$('vol').value; keep(); sound.volume(prefs.vol / 100); };
  $('input').onclick = connect;
  $('tuner-btn').onclick = () => { show('tuner', 'Tuner'); tStrip.reset(5); near = null; $('t-note').textContent = '–'; $('t-cents').textContent = ''; if (!input) connect(); };
  $('progress-btn').onclick = () => { show('progress', 'Progress'); renderProgress(); };
  $('settings-btn').onclick = () => { show('settings', 'Settings'); renderPrefs(); };
  $('clear').onclick = () => { if (!runs.length) toast('There is no history yet.'); else if (confirm('Clear all ' + runs.length + ' runs? This cannot be undone.')) { runs = []; save('itr-runs', runs); toast('Cleared.'); } };
  $('build').textContent = 'Version ' + BUILD;

  // Out of sight: the drone stops and the exercise waits where it is.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (run) sound.stop(); if (quiz) sound.hush(); return; }
    if (run) { getCtx().resume(); if (!run.S.done) drone(); stayOn(); }
    if (input && input.stream.getAudioTracks()[0].readyState === 'ended') { closeInput(); connect(); }
  });
  // A new version on the server is loaded when the app comes back on screen with nothing being played.
  const FILES = ['index.html', 'styles.css', 'app.js', 'listen.js', 'tune.js', 'music.js', 'grade.js', 'ear.js', 'sound.js'];
  const latest = () => Promise.all(FILES.map((f) => fetch(f, { cache: 'no-cache' }).then((r) => (r.ok ? r.text() : Promise.reject())))).then((t) => t.join('')).catch(() => null);
  let loaded = null; latest().then((t) => { loaded = t; });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !run && !quiz && loaded) latest().then((t) => { if (t && t !== loaded && !run && !quiz) location.reload(); }); });
  // The browser only lets sound run after a touch.
  document.addEventListener('pointerdown', () => { if (input || run || quiz) getCtx().resume(); });
  if (navigator.mediaDevices && !SIM) {
    navigator.mediaDevices.addEventListener('devicechange', () => { if (input || $('input-label').textContent !== 'Connect USB') connect(); });
    if (navigator.permissions) navigator.permissions.query({ name: 'microphone' }).then((p) => { if (p.state === 'granted') connect(); }).catch(() => {}); // allowed on an earlier visit
  }
  if ('serviceWorker' in navigator && !SIM) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));

  // ?sim: no instrument needed. sim.judge(midi) is a note already read; sim.pluck(midi) sounds one into the real listener,
  // through the same input path as the bass; sim.leak(true) sends a steady tone in, as Bluetooth would the drone.
  if (SIM) {
    let dest = null, tone = null;
    const wire = async () => { if (!dest) { await getCtx().resume(); dest = getCtx().createMediaStreamDestination(); await listenTo(dest.stream, 'sim', 'Simulated'); } return dest; };
    window.sim = {
      run: () => run, quiz: () => quiz, wire, judge: (m) => judge(m, getCtx().currentTime + 1),
      async pluck(midi, len) {
        const d = await wire(), c = getCtx(), t = c.currentTime + 0.05, L = len || 1.2;
        for (let h = 1; h <= 6; h++) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = RP.tune.hz(midi) * h; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.25 / h, t + 0.004); g.gain.setTargetAtTime(0, t + 0.01, 0.9 / h); g.gain.setTargetAtTime(0, t + L, 0.01); o.connect(g); g.connect(d); o.start(t); o.stop(t + L + 0.1); }
      },
      async leak(on) { const d = await wire(); if (tone) { tone.stop(); tone = null; } if (on) { const c = getCtx(), g = c.createGain(); tone = c.createOscillator(); tone.frequency.value = 130.8; g.gain.value = 0.05; tone.connect(g); g.connect(d); tone.start(); } },
    };
  }
  if (history.state) history.replaceState(null, '');
  show('home'); renderHome(); meter();
})();
