// 8-bit party soundtrack + sound effects, synthesised with WebAudio (no audio files).
const _ = null;
// Lead melody, semitones above C5, one row per bar of 16 sixteenth notes.
const B1 = [7,_,7,_,12,_,7,_,9,_,7,_,4,_,_,_];
const B2 = [2,_,2,_,7,_,2,_,11,_,9,_,7,_,_,_];
const B3 = [4,_,4,_,9,_,12,_,11,_,9,_,7,_,4,_];
const B4 = [5,_,9,_,12,_,9,_,7,_,5,_,2,_,4,_];
const B5 = [12,_,14,_,16,_,12,_,14,_,12,_,11,_,7,_];
const B8 = [5,_,5,_,9,_,5,_,7,_,_,_,11,_,12,_];
const SONG = [B1, B2, B3, B4, B5, B2, B3, B8];
// [bass root (MIDI), arpeggio notes (semitones above C4)]
const C = [36, [0, 4, 7]], G = [43, [-1, 2, 7]], Am = [45, [0, 4, 9]], F = [41, [0, 5, 9]];
const CHORDS = [C, G, Am, F, C, G, Am, F];

const freq = m => 440 * 2 ** ((m - 69) / 12);
let ac = null, master = null, pulse = null, noiseBuf = null, timer = null;
let step = 0, nextT = 0, bpm = 138;
let enabled = localStorage.getItem('db.music') !== 'off';

function init() {
  if (ac) return true;
  const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return false;
  ac = new Ctx(); master = ac.createGain(); master.gain.value = .16; master.connect(ac.destination);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * .5, ac.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = 32, re = new Float32Array(n), im = new Float32Array(n); // 25% duty pulse wave
  for (let k = 1; k < n; k++) re[k] = 2 / (k * Math.PI) * Math.sin(k * Math.PI * .25);
  pulse = ac.createPeriodicWave(re, im);
  return true;
}
function tone(type, midi, t, dur, vol, out = master) {
  const o = ac.createOscillator(), g = ac.createGain();
  if (type === 'pulse') o.setPeriodicWave(pulse); else o.type = type;
  o.frequency.setValueAtTime(freq(midi), t);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + .02);
}
function noise(t, dur, vol, hp) {
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = hp;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + dur + .02);
}
function kick(t) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(40, t + .12);
  g.gain.setValueAtTime(.9, t); g.gain.exponentialRampToValueAtTime(.001, t + .15);
  o.connect(g).connect(master); o.start(t); o.stop(t + .16);
}
function playStep(i, t) {
  const S = 60 / bpm / 4, bar = Math.floor(i / 16) % SONG.length, s = i % 16;
  const m = SONG[bar][s]; if (m != null) tone('pulse', 72 + m, t, S * 1.8, .2);
  const [root, arp] = CHORDS[bar];
  if (s % 2 === 0) tone('triangle', root + (s % 4 === 2 ? 12 : 0), t, S * 1.6, .55);
  tone('square', 60 + arp[s % 3], t, S * .6, .045);
  if (s % 4 === 0) kick(t);
  if (s === 4 || s === 12) noise(t, .12, .3, 1200);
  if (s % 4 === 2) noise(t, .04, .12, 6000);
}
function schedule() {
  while (nextT < ac.currentTime + .12) { playStep(step, nextT); nextT += 60 / bpm / 4; step = (step + 1) % (SONG.length * 16); }
}

export const music = {
  get enabled() { return enabled; },
  // Must be called from a user gesture the first time (browser autoplay rules).
  start() {
    if (!enabled || !init()) return;
    if (ac.state === 'suspended') ac.resume();
    if (timer) return;
    nextT = ac.currentTime + .05; timer = setInterval(schedule, 25);
  },
  stop() { clearInterval(timer); timer = null; },
  toggle() { enabled = !enabled; localStorage.setItem('db.music', enabled ? 'on' : 'off'); enabled ? this.start() : this.stop(); return enabled; },
  setTempo(v) { bpm = v; },
};

export function sfx(name) {
  if (!init()) return;
  if (ac.state === 'suspended') ac.resume();
  const t = ac.currentTime + .01;
  const seq = {
    coin:   [[83, 0, .07], [88, .07, .18]],
    beep:   [[69, 0, .12]],
    go:     [[81, 0, .25]],
    finish: [[72, 0, .1], [76, .1, .1], [79, .2, .1], [84, .3, .35], [79, .45, .1], [84, .55, .45]],
    open:   [[76, 0, .05], [83, .05, .08]],
  }[name] || [];
  seq.forEach(([m, at, d]) => tone('pulse', m, t + at, d, .35));
}

// Pause the music while the tab is hidden.
document.addEventListener('visibilitychange', () => {
  if (!ac) return;
  if (document.hidden) ac.suspend(); else if (enabled) ac.resume();
});
