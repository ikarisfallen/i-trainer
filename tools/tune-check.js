// How close tune.js reads a pitch.
//   node tools/tune-check.js                 made-up plucked notes from F1 to E4, up to 45 cents out, some over a ringing string
//                                            (each kind of note in its own process, side by side: under a minute)
//   node tools/tune-check.js --case 3        one kind only
//   node tools/tune-check.js <take.wav> ...  a recording: every note heard, with its cents (open strings should repeat)
'use strict';
const fs = require('fs'), path = require('path');
globalThis.window = globalThis;
require(path.join(__dirname, '..', 'listen.js'));
require(path.join(__dirname, '..', 'tune.js'));
require(path.join(__dirname, 'listen-test.js'));
const T = globalThis.ListenTest, { pitchNear, hz } = RP.tune, SR = 48000;
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function pluck(x, t0, midi, len, amp, fund, stiff) {
  const f = hz(midi), n0 = Math.round(t0 * SR), N = Math.round(len * SR);
  for (let h = 1; h <= 10; h++) {
    const fh = f * h * Math.sqrt(1 + stiff * h * h), ph = rnd() * 6.28, g = (h === 1 ? fund : 0.8 / h) * amp;
    for (let i = 0; i < N && n0 + i < x.length; i++) { const s = i / SR; x[n0 + i] += g * Math.min(1, s / 0.004) * Math.exp(-s * (1.2 + 0.7 * h)) * Math.min(1, (N - i) / 400) * Math.sin(2 * Math.PI * fh * s + ph); }
  }
}
const WIN = [0.06, 0.46];
function heard(x, sr) { // the app's own way: the live listener for the attacks, then the long read
  const L = RP.analysis.liveListener(sr, 0.5), out = [];
  for (let i = 0; i + 2048 <= x.length; i += 2048) L.push(x.slice(i, i + 2048), i / sr).forEach((n) => out.push(n));
  out.sort((a, b) => a.t - b.t);
  return out.map((n, i) => ({ ...n, p: pitchNear(x, sr, n.t + WIN[0], Math.min(n.t + WIN[1], out[i + 1] ? out[i + 1].t - 0.01 : Infinity), n.midi) }));
}

const CASES = [['plain', 1, 0, 0], ['quiet fundamental', 0.15, 0, 0], ['stiff string', 1, 0.0001, 0], ['over a ringing string', 1, 0, 0.35]];
const files = process.argv.slice(2), only = files[0] === '--case' ? +files[1] : null;
if (!files.length) {
  const { spawn } = require('child_process');
  Promise.all(CASES.map((_, i) => new Promise((done) => spawn(process.execPath, [__filename, '--case', i], { stdio: 'inherit' }).on('exit', done)))).then((codes) => {
    const bad = codes.filter(Boolean).length;
    console.log(bad ? 'PROBLEMS: ' + bad : 'all good');
    process.exit(bad ? 1 : 0);
  });
} else if (only === null) {
  for (const f of files) {
    const buf = fs.readFileSync(f), { x, sr } = T.unwav(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
    console.log(path.basename(f));
    for (const n of heard(x, sr)) { const m = n.p && Math.round(n.p.midi); console.log('  ' + n.t.toFixed(2).padStart(6), !n.p ? 'not read (' + n.midi.toFixed(2) + ')' : T.name(m).padEnd(4) + ((n.p.midi - m) * 100).toFixed(1).padStart(6) + ' cents   spread ' + n.p.spread.toFixed(1) + '   listener alone ' + ((n.midi - m) * 100).toFixed(1)); }
  }
} else {
  let bad = 0;
  for (const [tag, fund, stiff, ring] of [CASES[only]]) {
    seed = 11 + only;
    const errs = [], alone = []; let lost = 0;
    for (let m = 29; m <= 64; m++) for (let r = 0; r < 3; r++) {
      const off = Math.round((rnd() - 0.5) * 90), x = new Float32Array(SR * 1.5);
      if (ring) pluck(x, 0.1, m >= 36 ? m - 7 : m + 7, 1.9, ring, 1, 0);
      pluck(x, 0.7, m + off / 100, 1.2, 0.35, fund, stiff);
      for (let i = 0; i < x.length; i++) x[i] += (rnd() - 0.5) * 0.001;
      const n = heard(x, SR).filter((q) => Math.abs(q.t - 0.7) < 0.1)[0];
      if (!n || !n.p || Math.abs(n.p.midi - m) > 1) { lost++; continue; }
      errs.push(Math.abs(n.p.midi * 100 - m * 100 - off)); alone.push(Math.abs(n.midi * 100 - m * 100 - off));
    }
    const q = (a, p) => a.sort((c, d) => c - d)[Math.floor(p * (a.length - 1))].toFixed(1);
    console.log(tag.padEnd(24), `${errs.length} read, ${lost} lost. Cents off: median ${q(errs, 0.5)}, 90% within ${q(errs, 0.9)}, worst ${q(errs, 1)}   (listener alone: ${q(alone, 0.5)}, ${q(alone, 0.9)}, ${q(alone, 1)})`);
    if (+q(errs, 0.9) > 5 || lost > 4) bad++;
  }
  process.exit(bad ? 1 : 0);
}
