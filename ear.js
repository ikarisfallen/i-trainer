// Listening: an interval is played and the player says which it is, in at most three guesses. The questions and the
// guesses only: no sound and no page in here, so that tools/music-check.js can test it.
(function (RP) {
  'use strict';

  const TRIES = 3;
  // By semitones, from 1: the degree the higher note is over the lower one, and the interval's name.
  const ALL = [
    ['♭2', 'minor 2nd'], ['2', 'major 2nd'], ['♭3', 'minor 3rd'], ['3', 'major 3rd'], ['4', 'perfect 4th'], ['♭5', 'tritone'],
    ['5', 'perfect 5th'], ['♭6', 'minor 6th'], ['6', 'major 6th'], ['♭7', 'minor 7th'], ['7', 'major 7th'], ['8', 'octave'],
    ['♭9', 'minor 9th'], ['9', 'major 9th'], ['♭10', 'minor 10th'], ['10', 'major 10th'], ['11', 'perfect 11th'], ['♯11', 'sharp 11th'],
    ['12', 'perfect 12th'], ['♭13', 'minor 13th'], ['13', 'major 13th'], ['♭14', 'minor 14th'], ['14', 'major 14th'], ['15', 'two octaves'],
  ].map(([deg, name], i) => ({ deg, name, semis: i + 1 }));
  const list = (octs) => ALL.slice(0, octs === 2 ? 24 : 12);

  // The next question: any interval but the last one, on any note from F2 to G3 (so that the higher note is G5 at most).
  // way: 'down' plays the higher note first, 'both' is either, by chance. The 1 is the lower note whichever comes first.
  function ask(octs, last, way) {
    const l = list(octs).filter((x) => !last || x.semis !== last.semis), x = l[Math.floor(Math.random() * l.length)];
    return { ...x, low: 41 + Math.floor(Math.random() * 15), down: way === 'down' || (way === 'both' && Math.random() < 0.5), wrong: [], done: false, right: false };
  }
  // A guess. Returns 'right', 'wrong' (try again), 'out' (that was the last guess), or null (already over, or already guessed).
  function guess(q, semis) {
    if (q.done || q.wrong.includes(semis)) return null;
    if (semis === q.semis) { q.done = q.right = true; return 'right'; }
    q.wrong.push(semis);
    if (q.wrong.length < TRIES) return 'wrong';
    q.done = true; return 'out';
  }
  const left = (q) => TRIES - q.wrong.length;
  // The two notes' names. The higher one is spelled by its degree: the ♭10 of C is E♭, not D♯.
  function notes(q) {
    const M = RP.music, n = +q.deg.replace(/[♭♯]/g, ''), acc = q.deg.replace(/\d/g, ''), plain = ((n - 1) % 7) + 1, root = M.mod(q.low);
    const names = M.names(root, [M.degree('1'), M.degree(acc + plain)]);
    return [names[0], names[M.mod(q.semis)]];
  }

  RP.ear = { TRIES, list, ask, guess, left, notes };
})(window.RP = window.RP || {});
