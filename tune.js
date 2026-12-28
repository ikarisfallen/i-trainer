// How well in tune a note was. listen.js says that a note started and roughly which one it is; this reads its pitch to
// a cent or so, over a stretch of the held note.
(function (RP) {
  'use strict';

  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const midiOf = (f) => 69 + 12 * Math.log2(f / 440);
  const median = (a) => { const s = a.slice().sort((p, q) => p - q), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };

  // The pitch of the sound in x between `from` and `to` (seconds), looked for within a tone of `near` (MIDI, may be
  // fractional). Returns { midi, spread, frames } or null. spread: how far apart the readings were, in cents (half of
  // them lie within this of the middle one): large for a slide, or a note mixed with another.
  //
  // A frame is 0.15 s, one every 30 ms, and the answer is the middle reading. In each, the sound is compared with
  // itself one period later to find the period, then several periods later (about 50 ms), where the same error in the
  // period shows up several times larger: that is what makes a low F readable to a cent.
  function pitchNear(x, sr, from, to, near) {
    const dec = Math.max(1, Math.round(sr / 12000)), fs = sr / dec, a = Math.max(0, Math.round(from * sr)), n = Math.floor((Math.min(x.length, Math.round(to * sr)) - a) / dec);
    const T = fs / hz(near), k = Math.max(1, Math.round((0.05 * fs) / T)), F = Math.round(0.15 * fs), hop = Math.round(0.03 * fs);
    if (n < 0.08 * fs) return null;
    const y = new Float64Array(n);
    for (let i = 0; i < n; i++) { let v = 0; for (let j = 0; j < dec; j++) v += x[a + i * dec + j]; y[i] = v / dec; }
    // How alike the sound is to itself `lag` samples later: 1 the same, 0 nothing in common.
    const like = (s, len, lag) => { let r = 0, e = 0; for (let i = s, end = s + len - lag; i < end; i++) { const p = y[i], q = y[i + lag]; r += p * q; e += p * p + q * q; } return e > 0 ? (2 * r) / e : 0; };
    const peak = (s, len, lo, hi) => { // the lag between lo and hi with the most likeness, between samples
      lo = Math.max(2, Math.floor(lo)); hi = Math.min(Math.ceil(hi), len - 8);
      let best = -1, at = 0; const v = [];
      for (let l = lo - 1; l <= hi + 1; l++) { v.push(like(s, len, l)); if (l >= lo && l <= hi && v[v.length - 1] > best) { best = v[v.length - 1]; at = l; } }
      const i = at - lo + 1, p = v[i - 1], q = v[i], r = v[i + 1], den = p - 2 * q + r;
      if (!at || q < p || q < r) return null; // (no peak in reach, only an edge)
      return { lag: at + (den ? (0.5 * (p - r)) / den : 0), v: q };
    };
    const out = [], len = Math.min(F, n), wide = Math.pow(2, 2 / 12);
    let loud = 0; const lvl = (s) => { let e = 0; for (let i = s; i < s + len; i++) e += y[i] * y[i]; return Math.sqrt(e / len); };
    for (let s = 0; s + len <= n; s += hop) loud = Math.max(loud, lvl(s));
    for (let s = 0; s + len <= n; s += hop) {
      if (lvl(s) < 0.1 * loud || loud < 0.001) continue; // (stopped)
      const one = peak(s, len, T / wide, T * wide);
      if (!one || one.v < 0.6) continue;
      const kk = Math.max(1, Math.min(k, Math.floor((0.55 * len) / one.lag))), far = kk > 1 ? peak(s, len, kk * one.lag - 0.45 * one.lag, kk * one.lag + 0.45 * one.lag) : null;
      const lag = far && far.v >= 0.5 && Math.abs(far.lag / kk / one.lag - 1) < 0.03 ? far.lag / kk : one.lag;
      out.push(midiOf(fs / lag));
    }
    if (!out.length) return null;
    const m = median(out);
    return { midi: m, spread: 100 * median(out.map((v) => Math.abs(v - m))), frames: out.length };
  }

  RP.tune = { pitchNear, hz, midiOf, median };
})(window.RP = window.RP || {});
