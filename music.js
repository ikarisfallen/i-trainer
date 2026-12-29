// Scales, chords, note names, and the notes each exercise asks for. No sound and no page in here, so that
// tools/music-check.js can test it.
(function (RP) {
  'use strict';

  const LETTERS = 'CDEFGAB', NATURAL = [0, 2, 4, 5, 7, 9, 11];
  const FLATS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'], SHARPS = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  const DEGREES = ['1', '♭2', '2', '♭3', '3', '4', '♭5', '5', '♭6', '6', '♭7', '7']; // for a note that is not in the exercise
  const mod = (n) => ((n % 12) + 12) % 12;

  const SCALES = {
    ionian: ['Ionian', '1 2 3 4 5 6 7'], dorian: ['Dorian', '1 2 ♭3 4 5 6 ♭7'], phrygian: ['Phrygian', '1 ♭2 ♭3 4 5 ♭6 ♭7'],
    lydian: ['Lydian', '1 2 3 ♯4 5 6 7'], mixolydian: ['Mixolydian', '1 2 3 4 5 6 ♭7'], aeolian: ['Aeolian', '1 2 ♭3 4 5 ♭6 ♭7'],
    locrian: ['Locrian', '1 ♭2 ♭3 4 ♭5 ♭6 ♭7'], harmonic: ['Harmonic minor', '1 2 ♭3 4 5 ♭6 7'], melodic: ['Melodic minor', '1 2 ♭3 4 5 6 7'],
    majpent: ['Major pentatonic', '1 2 3 5 6'], minpent: ['Minor pentatonic', '1 ♭3 4 5 ♭7'], blues: ['Blues', '1 ♭3 4 ♭5 5 ♭7'],
  };
  const CHORDS = {
    maj7: ['△7', '1 3 5 7'], dom7: ['7', '1 3 5 ♭7'], min7: ['m7', '1 ♭3 5 ♭7'],
    half: ['ø7', '1 ♭3 ♭5 ♭7'], dim: ['°7', '1 ♭3 ♭5 ♭♭7'], minmaj: ['m△7', '1 ♭3 5 7'],
  };

  // '♭3' -> { deg: '♭3', n: 3, semis: 3 }
  const degree = (deg) => { const n = +deg.replace(/[♭♯]/g, ''), acc = (deg.match(/♯/g) || []).length - (deg.match(/♭/g) || []).length; return { deg, n, semis: NATURAL[n - 1] + acc }; };
  const degreesOf = (kind, type) => (kind === 'arp' ? CHORDS : SCALES)[type][1].split(' ').map(degree);

  // Each note's name takes the letter its number asks for (the ♭3 of C is E♭, not D♯).
  function spellWith(rootName, degs) {
    const li = LETTERS.indexOf(rootName[0]), rpc = NATURAL[li] + (rootName[1] === '♭' ? -1 : rootName[1] === '♯' ? 1 : 0);
    return degs.map((d) => { const l = (li + d.n - 1) % 7, a = mod(rpc + d.semis - NATURAL[l] + 6) - 6; return { a, name: LETTERS[l] + (a < 0 ? '♭'.repeat(-a) : '♯'.repeat(a)) }; });
  }
  // The names of the notes on this root, by semitone above it. Of the root's two names (D♭ or C♯) the one that needs
  // fewer accidentals; a double sharp or flat is written as the plain note, which is easier to find.
  function names(root, degs) {
    const cost = (s) => s.reduce((t, x) => t + (Math.abs(x.a) > 1 ? 4 : Math.abs(x.a)), 0);
    const f = spellWith(FLATS[root], degs), s = spellWith(SHARPS[root], degs), use = cost(s) < cost(f) ? s : f, out = {};
    degs.forEach((d, i) => { out[mod(d.semis)] = Math.abs(use[i].a) > 1 ? FLATS[mod(root + d.semis)] : use[i].name; });
    return out;
  }

  // Cents a pure (beatless) note over the root is from the piano's. The ♭7 is the one that sits a pure fifth over a ♭3
  // (9:5), or, where there is no ♭3, two pure fourths over the root (16:9).
  const PURE = [0, 12, 4, 16, -14, -2, -10, 2, 14, -16, 18, -12];
  function pureCents(semis, degs) {
    const s = mod(semis);
    if (s === 10 && !degs.some((d) => d.semis === 3)) return -4;
    if (s === 6 && degs.some((d) => d.deg === '♭5')) return 10;
    return PURE[s];
  }

  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // The exercise as a list of groups, each a list of notes { deg, semis } (semis from the first 1: below it is minus).
  //  int: the 1 and each other note of the scale, up to the octave; going down, from a 1 down to each note.
  //  arp: the four chord tones from each chosen start (o.starts, 0 to 3), up from it, down from it, or up and then down.
  // Over two octaves (o.octs 2) the intervals go on past the octave, to the 1 two octaves off, and the chord tones are
  // played twice, eight notes in a row. far: the note is in the second octave.
  function groups(o) {
    const degs = degreesOf(o.kind, o.type), L = degs.length, at = (i) => { const k = ((i % L) + L) % L; return { deg: degs[k].deg, semis: degs[k].semis + 12 * Math.floor(i / L) }; };
    const N = o.octs === 2 ? 2 : 1, far = (i, n) => (Math.abs(i) > n ? { far: true } : {});
    const ups = o.dir !== 'down', downs = o.dir !== 'up', out = [];
    if (o.kind === 'int') {
      if (ups) for (let i = 1; i <= L * N; i++) out.push({ down: false, notes: [at(0), { ...at(i), ...far(i, L) }] });
      if (downs) for (let i = 1; i <= L * N; i++) out.push({ down: true, notes: [at(0), { ...at(-i), ...far(i, L) }] });
    } else {
      const steps = [...Array(L * N).keys()];
      for (const s of o.starts) {
        if (ups) out.push({ down: false, notes: steps.map((i) => ({ ...at(s + i), ...far(i, L - 1) })) });
        if (downs) out.push({ down: true, notes: steps.map((i) => ({ ...at(s - i), ...far(i, L - 1) })) });
      }
    }
    return o.order === 'mixed' ? shuffle(out) : out;
  }

  RP.music = { SCALES, CHORDS, FLATS, DEGREES, mod, degree, degreesOf, names, pureCents, groups };
})(window.RP = window.RP || {});
