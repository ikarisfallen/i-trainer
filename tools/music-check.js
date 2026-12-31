// Checks the notes asked for, their names, and the grading.   node tools/music-check.js
'use strict';
const path = require('path');
globalThis.window = globalThis;
['music.js', 'grade.js', 'ear.js'].forEach((f) => require(path.join(__dirname, '..', f)));
const M = RP.music, { grader, tally } = RP.grade;
let bad = 0;
const is = (what, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g !== w) { bad++; console.log('WRONG  ' + what + '\n   got  ' + g + '\n   want ' + w); } else console.log('ok     ' + what); };
const spelt = (kind, type, root) => { const d = M.degreesOf(kind, type), n = M.names(root, d); return d.map((x) => n[x.semis % 12]).join(' '); };
const told = (o) => { const d = M.degreesOf(o.kind, o.type), n = M.names(o.root, d); return M.groups(o).map((g) => g.notes.map((x) => n[M.mod(x.semis)]).join(' ')).join(' | '); };

is('C Dorian', spelt('int', 'dorian', 0), 'C D E♭ F G A B♭');
is('F Lydian', spelt('int', 'lydian', 5), 'F G A B C D E');
is('C♯ Dorian, not D♭', spelt('int', 'dorian', 1), 'C♯ D♯ E F♯ G♯ A♯ B');
is('D♭ Ionian', spelt('int', 'ionian', 1), 'D♭ E♭ F G♭ A♭ B♭ C');
is('A♭7', spelt('arp', 'dom7', 8), 'A♭ C E♭ G♭');
is('C°7 has a plain A', spelt('arp', 'dim', 0), 'C E♭ G♭ A');
is('B♭m7', spelt('arp', 'min7', 10), 'B♭ D♭ F A♭');
is('Bø7', spelt('arp', 'half', 11), 'B D F A');
is('C Mixolydian up', told({ kind: 'int', type: 'mixolydian', root: 0, dir: 'up' }), 'C D | C E | C F | C G | C A | C B♭ | C C');
is('C Mixolydian down', told({ kind: 'int', type: 'mixolydian', root: 0, dir: 'down' }), 'C B♭ | C A | C G | C F | C E | C D | C C');
is('C△7 up from each', told({ kind: 'arp', type: 'maj7', root: 0, dir: 'up', starts: [0, 1, 2, 3] }), 'C E G B | E G B C | G B C E | B C E G');
is('C△7 from the 1 and 3, up then down', told({ kind: 'arp', type: 'maj7', root: 0, dir: 'both', starts: [0, 1] }), 'C E G B | C B G E | E G B C | E C B G');
is('down goes down', M.groups({ kind: 'arp', type: 'maj7', dir: 'down', starts: [1] })[0].notes.map((n) => n.semis), [4, 0, -1, -5]);
is('pure ♭7: Dorian, Mixolydian', ['dorian', 'mixolydian'].map((t) => M.pureCents(10, M.degreesOf('int', t))), [18, -4]);

is('C Ionian up, two octaves: 14 pairs, to the second 1', ((g) => [g.length, g.map((x) => x.notes[1].semis), g.findIndex((x) => x.notes[1].far)])(M.groups({ kind: 'int', type: 'ionian', dir: 'up', octs: 2 })), [14, [2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24], 7]);
is('  and down', M.groups({ kind: 'int', type: 'ionian', dir: 'down', octs: 2 }).map((g) => g.notes[1].semis).slice(5, 9), [-10, -12, -13, -15]);
is('C7 from the 3, two octaves up and down', M.groups({ kind: 'arp', type: 'dom7', dir: 'both', octs: 2, starts: [1] }).map((g) => g.notes.map((n) => n.semis)), [[4, 7, 10, 12, 16, 19, 22, 24], [4, 0, -2, -5, -8, -12, -14, -17]]);
is('two octaves always fit on the bass, F1 to E4', Object.keys(M.CHORDS).every((type) => [...Array(12).keys()].every((root) => M.groups({ kind: 'arp', type, dir: 'both', octs: 2, starts: [0, 1, 2, 3] }).every((g) => { const s = g.notes.map((n) => root + n.semis), lo = Math.min(...s), hi = Math.max(...s); return [...Array(9).keys()].some((o) => lo + 12 * o >= 29 && hi + 12 * o <= 64); }))), true);

const make = (x) => grader({ groups: M.groups({ kind: 'int', type: 'ionian', dir: 'up', ...x }), root: 0, tol: 20, fix: true, lead: true, cents: () => 0, ...x });
const play = (S, list) => list.map((m) => { const r = S.heard(m); return r && r.kind; });
let S = make();
is('in tune goes on; 20 cents is in, 21 is out', play(S, [36, 38.2, 36, 40.21]), ['on', 'on', 'on', 'again']);
is('right the second time goes on', [play(S, [40.1]), S.pos], [['fixed'], 4]);
S = make();
is('missed twice: three in a row, each from the 1', play(S, [36, 38.3, 38.3, 36, 38, 36, 38, 36, 38]), ['on', 'again', 'three', 'lead', 'count', 'lead', 'count', 'lead', 'fixed']);
is('  and then the next pair', [S.pos, S.fix], [2, null]);
S = make();
is('a miss in the three starts them again', play(S, [36, 38.3, 38.3, 36, 38, 36, 38, 36, 37.7, 36, 38, 36, 38, 36, 38]), ['on', 'again', 'three', 'lead', 'count', 'lead', 'count', 'lead', 'reset', 'lead', 'count', 'lead', 'count', 'lead', 'fixed']);
is('  only the first try is scored', (({ n, ok }) => [n, ok])(tally(S)), [2, 1]);
S = make({ lead: false });
is('three of the note alone', play(S, [36, 38.3, 38.3, 38, 38, 38]), ['on', 'again', 'three', 'count', 'count', 'fixed']);
S = make();
is('the first note has none before it', play(S, [36.3, 36.3, 36, 36, 36]), ['again', 'three', 'count', 'count', 'fixed']);
S = make();
is('the 1 again is not a miss of the 2', play(S, [36, 36.05, 38]), ['on', 'same', 'on']);
is('another octave is fine', play(S, [48, 52]), ['on', 'on']);
S = make({ groups: [{ notes: [{ deg: '1', semis: 0 }, { deg: '1', semis: 12 }] }] });
is('the octave has to be another 1', play(S, [36, 36.02, 48]), ['on', 'same', 'on']);
S = make({ fix: false });
is('fix off: out of tune goes on, a wrong note waits', play(S, [36.4, 39, 38]), ['on', 'wait', 'on']);
is('  and is scored a miss', (({ n, ok, per }) => [n, ok, per['2']])(tally(S)), [2, 0, [1, 0, 0, 0, 1]]);
S = make({ cents: (n) => (n.semis === 4 ? -14 : 0) });
is('pure 3rd: judged from 14 cents under', [play(S, [36, 38, 36, 39.7]), S.first[3].cents], [['on', 'on', 'on', 'on'], -16]);
S = make({ octaves: true, groups: M.groups({ kind: 'int', type: 'ionian', dir: 'up', octs: 2 }).slice(6, 10) }); // 1-1, 1-9, 1-10, 1-11
is('two octaves: the octave is checked, and not counted a miss', play(S, [36, 48, 36, 38, 50, 48, 52, 64]), ['on', 'on', 'on', 'octave', 'on', 'on', 'octave', 'on']);
is('  every first try right', (({ n, ok }) => [n, ok])(tally(S)), [6, 6]);
is('  the three in a row keep to it', play(S, [36, 53.4, 53.4, 36, 41, 53, 36, 53, 36, 53]), ['on', 'again', 'three', 'lead', 'octave', 'count', 'lead', 'count', 'lead', 'fixed']);

const E = RP.ear, q = (semis, low) => ({ ...E.list(2)[semis - 1], low, wrong: [], done: false, right: false });
is('Listening: 12 intervals, or 24', [E.list(1).length, E.list(2).length, E.list(2)[23].semis], [12, 24, 24]);
let x = q(3, 48);
is('right on the third guess', [E.guess(x, 4), E.guess(x, 4), E.guess(x, 5), E.left(x), E.guess(x, 3), x.right, E.guess(x, 7)], ['wrong', null, 'wrong', 1, 'right', true, null]);
x = q(3, 48);
is('out after three', [E.guess(x, 4), E.guess(x, 5), E.guess(x, 7), x.done, x.right], ['wrong', 'wrong', 'out', true, false]);
is('the notes: C ♭3, C ♭10, F ♯11, C 15, B 3', [q(3, 48), q(15, 48), q(18, 41), q(24, 48), q(4, 47)].map(E.notes), [['C', 'E♭'], ['C', 'E♭'], ['F', 'B'], ['C', 'C'], ['B', 'D♯']]);
const PC = (n) => (({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 })[n[0]] + (n.includes('♭') ? 11 : n.includes('♯') ? 1 : 0)) % 12;
is('every name is the pitch played, on every note', E.list(2).every((i) => [...Array(15).keys()].every((k) => { const y = q(i.semis, 41 + k), [a, b] = E.notes(y); return PC(a) === y.low % 12 && PC(b) === (y.low + y.semis) % 12; })), true);
for (const o of [1, 2]) {
  const seen = {}; let last = null, twice = 0, out = 0;
  for (let i = 0; i < 6000; i++) { const y = E.ask(o, last); if (last && y.semis === last.semis) twice++; if (y.low < 41 || y.low + y.semis > 79) out++; seen[y.semis] = (seen[y.semis] || 0) + 1; last = y; }
  is(o + ' octave: all come up, never twice running, all within the piano', [Object.keys(seen).length, twice, out, Math.min(...Object.values(seen)) > 3000 / (12 * o)], [12 * o, 0, 0, true]);
}
is('Listening up, down, either', ['up', 'down', 'both', undefined].map((w) => { const n = [...Array(400).keys()].filter(() => E.ask(1, null, w).down).length; return n === 0 ? 'never down' : n === 400 ? 'always down' : n > 140 && n < 260 ? 'half and half' : n; }), ['never down', 'always down', 'half and half', 'never down']);
console.log(bad ? bad + ' WRONG' : 'all good');
process.exit(bad ? 1 : 0);
