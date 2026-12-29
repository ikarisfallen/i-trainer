// What the app plays: the drone and the chord. Both are steady (no vibrato, no chorus), as they are what the player
// tunes to.
(function (RP) {
  'use strict';

  let ctx = null, out = null, on = null, vol = 0.6;
  const getCtx = () => (ctx = ctx || new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }));
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function bus() {
    if (out) return out;
    const c = getCtx(), lim = c.createDynamicsCompressor(); // (so that the voices adding up cannot clip)
    lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.003; lim.release.value = 0.25;
    out = c.createGain(); out.gain.value = vol; out.connect(lim); lim.connect(c.destination);
    return out;
  }

  // The drone of the song practice app (its droneStart): sines on the 1 and the 5 in three octaves, from C2 up, and an
  // octave higher for C, D♭ and D, which are muddy that low. Here the 5 can be left out (a scale with a ♭5).
  function droneVoices(root, fifth, cents) {
    const base = 36 + root + (root <= 2 ? 12 : 0), v = [];
    for (const o of [0, 12, 24]) { v.push([base + o, 0.126]); if (fifth) v.push([base + 7 + o + cents(7) / 100, 0.126]); }
    return v.map(([m, g]) => ({ f: hz(m), g, wave: null }));
  }
  // The chord as an organ: its four notes from the octave under middle C, and the 1 again below them. An organ's drawbars
  // are the note's own harmonics: here 8', 4', 2⅔', 2' and a little 1⅓' and 1'.
  let organ = null;
  function organVoices(root, semis, cents) {
    if (!organ) { const h = [0, 1, 0.55, 0.32, 0.22, 0, 0.08, 0, 0.08]; organ = getCtx().createPeriodicWave(new Float32Array(h.length), new Float32Array(h), { disableNormalization: true }); }
    const base = 48 + root;
    return [{ f: hz(base - 12), g: 0.1, wave: organ }].concat(semis.map((s) => ({ f: hz(base + s + cents(s) / 100), g: 0.085, wave: organ })));
  }

  function stop() {
    if (!on) return;
    const c = getCtx(), t = c.currentTime, d = on; on = null;
    d.g.gain.cancelScheduledValues(t); d.g.gain.setTargetAtTime(0, t, 0.12);
    d.osc.forEach((o) => o.stop(t + 0.9));
  }
  function start(voices) {
    stop();
    const c = getCtx(), t = c.currentTime, g = c.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.4); g.connect(bus());
    on = { g, osc: voices.map((v) => { const o = c.createOscillator(), a = c.createGain(); if (v.wave) o.setPeriodicWave(v.wave); o.frequency.value = v.f; a.gain.value = v.g; o.connect(a); a.connect(g); o.start(t); return o; }) };
  }
  const volume = (v) => { vol = v; if (out) out.gain.setTargetAtTime(v, getCtx().currentTime, 0.03); };

  // The piano (piano/, a note every minor third from F♯2 to F♯5; the notes between are the nearest one, sped up or slowed
  // down). It has its own way to the speaker, so the drone's volume does not touch it.
  const FILES = { 42: 'Fs2', 45: 'A2', 48: 'C3', 51: 'Ds3', 54: 'Fs3', 57: 'A3', 60: 'C4', 63: 'Ds4', 66: 'Fs4', 69: 'A4', 72: 'C5', 75: 'Ds5', 78: 'Fs5' };
  const got = {}; let keys = [], turn = 0; // (turn: a sound still loading when another is asked for, or the page is left, is dropped)
  // The first four seconds of a recording (they last up to 20, and nothing is held that long), and the gain that evens it
  // out: they were recorded at about a third of full level, the high ones lower still.
  function ready(b) {
    const n = Math.min(b.length, Math.round(4 * b.sampleRate)), s = getCtx().createBuffer(b.numberOfChannels, n, b.sampleRate); let peak = 0;
    for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c).subarray(0, n); s.copyToChannel(d, c); for (const v of d) peak = Math.max(peak, Math.abs(v)); }
    return { buf: s, gain: Math.min(4, 0.8 / (peak || 1)) };
  }
  const sample = (midi) => { const at = Object.keys(FILES).map(Number).reduce((a, b) => (Math.abs(b - midi) < Math.abs(a - midi) ? b : a)); got[at] = got[at] || fetch('piano/' + FILES[at] + '.mp3').then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('no piano')))).then((b) => getCtx().decodeAudioData(b)).then(ready).catch((e) => { delete got[at]; throw e; }); return got[at].then((k) => ({ ...k, rate: Math.pow(2, (midi - at) / 12) })); };
  const loadPiano = (midis) => Promise.all(midis.map(sample));
  function hush() { turn++; const t = getCtx().currentTime; keys.forEach((k) => { k.g.gain.cancelScheduledValues(t); k.g.gain.setTargetAtTime(0, t, 0.04); k.s.stop(t + 0.3); }); keys = []; }
  // Notes one after the other: `each` seconds apart, the last one left to ring. Returns when each starts, in
  // seconds from now, or null if it was dropped.
  async function piano(midis, each) {
    hush();
    const me = turn, s = await loadPiano(midis), c = getCtx();
    if (me !== turn) return null;
    const t = c.currentTime + 0.06;
    s.forEach(({ buf, rate, gain }, i) => {
      const n = c.createBufferSource(), g = c.createGain(), on = t + i * each, off = on + (i === s.length - 1 ? 2.2 : each);
      n.buffer = buf; n.playbackRate.value = rate; g.gain.setValueAtTime(gain, on); g.gain.setTargetAtTime(0, off, 0.08);
      n.connect(g); g.connect(c.destination); n.start(on); n.stop(off + 0.6); keys.push({ s: n, g });
    });
    return s.map((_, i) => 0.06 + i * each);
  }

  RP.sound = { loadPiano, piano, hush, getCtx, droneVoices, organVoices, start, stop, volume, playing: () => !!on };
})(window.RP = window.RP || {});
