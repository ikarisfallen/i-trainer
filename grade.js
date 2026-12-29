// The grading: takes the notes of an exercise one at a time, says how each was, and decides what to play next. No sound
// and no page in here, so that tools/music-check.js can test it.
//
// With Fix misses on (the player's design, after Practice Tracker's Fix mistakes): a note missed is played again. Right,
// and the exercise goes on. Missed again, and it has to be right three times in a row; a miss on the way starts the three
// again. For the three, the note is come to from the one before it (o.lead), as a finger already on the spot proves little.
(function (RP) {
  'use strict';

  const THREE = 3, NOTE = 0.5; // (a pitch within half a semitone of a note is that note, out of tune or not)
  const fold = (d) => ((d + 6) % 12 + 12) % 12 - 6; // the distance to the nearest octave of it

  // Any octave of a note is right, unless o.octaves is on (exercises over two octaves): then the first note of a group may
  // be played in any octave, and it settles where the others have to be. The right note in another octave is not counted
  // as a miss, as the listener can take a low note for the one above it: it is asked for again.
  // o: { groups, root (0 to 11), tol (cents), fix, lead, cents(note) (how far the note is meant to be from the piano's) }
  function grader(o) {
    const steps = [];
    o.groups.forEach((g, gi) => g.notes.forEach((note, i) => steps.push({ g: gi, i, note })));
    const S = {
      steps, pos: 0, first: [], fix: null, done: false, last: null, base: null, // (base: { g, oct }, the octave group g is being played in)
      // The note to play now, as a step's number: in the three times in a row, first the note before.
      now: () => (S.fix && S.fix.lead ? S.pos - 1 : S.pos),
      off: (midi, note) => 100 * fold(midi - o.root - note.semis) - o.cents(note),
      heard, skip,
    };
    const hasLead = () => o.lead && steps[S.pos].i > 0;
    function go() { S.fix = null; S.pos++; if (S.pos >= steps.length) S.done = true; }
    function skip() { if (!S.done) { if (!S.first[S.pos]) S.first[S.pos] = null; go(); } }

    // A note was played. Returns { step, note, cents, ok, wrong (another note), kind }, kind being what came of it:
    //  'on' (go on), 'again' (play it again), 'three' (now three in a row), 'count' (one of the three), 'reset' (a miss in
    //  the three), 'fixed' (the three are done, or right the second time), 'lead' (the note before, played), 'wait' (not
    //  the note, and not counted: still waiting), 'same' (the note before, still or again), 'octave' (the right note in the
    //  wrong octave, not counted; r.low: it was too low).
    function heard(midi) {
      if (S.done) return null;
      const at = S.now(), note = steps[at].note, cents = Math.round(S.off(midi, note)), wrong = Math.abs(cents) > 100 * NOTE, ok = Math.abs(cents) <= o.tol;
      const r = { step: at, note, cents, ok, wrong, midi }, last = S.last;
      const say = (kind) => { r.kind = kind; if (kind !== 'same' && kind !== 'wait') S.last = { midi, note }; return r; };
      if (last) {
        const still = Math.abs(midi - last.midi) < 0.6;
        // The same string again, when another note is wanted (or the same one an octave away, which only its height tells).
        if (still && last.note !== note && (wrong || last.note.semis !== note.semis && fold(last.note.semis - note.semis) === 0)) { r.ok = false; return say('same'); }
      }
      if (o.octaves && !wrong) {
        const g = steps[at].g, oct = Math.round((midi - o.root - note.semis - cents / 100) / 12);
        if (steps[at].i > 0 && S.base && S.base.g === g) { if (oct !== S.base.oct) { r.ok = false; r.low = oct < S.base.oct; r.kind = 'octave'; return r; } } else S.base = { g, oct };
      }
      const F = S.fix;
      if (F && F.lead) { if (wrong) return say('wait'); F.lead = false; return say('lead'); }
      if (!S.first[at]) S.first[at] = { cents, ok, wrong, midi };
      if (!o.fix) { if (wrong) return say('wait'); go(); return say('on'); }
      if (!F) { if (ok) { go(); return say('on'); } S.fix = { drill: false, n: 0, lead: false }; return say('again'); }
      if (!F.drill) { if (ok) { go(); return say('fixed'); } S.fix = { drill: true, n: 0, lead: hasLead() }; return say('three'); }
      if (!ok) { F.n = 0; F.lead = hasLead(); return say('reset'); }
      if (++F.n >= THREE) { go(); return say('fixed'); }
      F.lead = hasLead(); return say('count');
    }
    return S;
  }

  // The first try at each note, added up: { n, ok, sum, abs, per: { degree: [notes, in tune, cents added up, cents off
  // added up, wrong notes] } }. A wrong note counts as a miss, but its cents say nothing about tuning.
  function tally(S) {
    const t = { n: 0, ok: 0, sum: 0, abs: 0, m: 0, per: {} };
    S.first.forEach((f, i) => {
      if (!f) return;
      const p = t.per[S.steps[i].note.deg] = t.per[S.steps[i].note.deg] || [0, 0, 0, 0, 0];
      t.n++; p[0]++;
      if (f.ok) { t.ok++; p[1]++; }
      if (f.wrong) p[4]++; else { t.m++; t.sum += f.cents; t.abs += Math.abs(f.cents); p[2] += f.cents; p[3] += Math.abs(f.cents); }
    });
    return t;
  }

  RP.grade = { grader, tally, THREE };
})(window.RP = window.RP || {});
