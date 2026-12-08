import { S } from './settings';

let actx: AudioContext | null = null;
export function audio(): AudioContext | null {
  if (!actx) { try { actx = new (window.AudioContext || (window as any).webkitAudioContext)(); } catch { return null; } }
  if (actx.state === 'suspended') actx.resume();
  return actx;
}
export function say(text: string) {
  if (S.volume <= 0 || typeof speechSynthesis === 'undefined') return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text); u.volume = S.volume;
  speechSynthesis.speak(u);
}
export function bloop(freqStart: number, freqEnd: number, dur: number, vol: number, delay = 0) {
  const a = audio(); if (!a || S.volume <= 0) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(freqStart, t);
  o.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol * S.volume, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.05);
}

// Piano-ish tone: sine plus a quiet octave-up partial, 20 ms attack, exponential decay.
export function note(freq: number, dur: number, vol: number) {
  const a = audio(); if (!a || S.volume <= 0) return;
  const t = a.currentTime, g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol * S.volume, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  g.connect(a.destination);
  for (const [f, k] of [[freq, 1], [freq * 2, 0.25]]) {
    const o = a.createOscillator(), og = a.createGain();
    o.type = 'sine'; o.frequency.value = f; og.gain.value = k;
    o.connect(og).connect(g); o.start(t); o.stop(t + dur + 0.05);
  }
}

let noiseBuf: AudioBuffer | null = null;
function noise(a: AudioContext) {
  if (!noiseBuf) {
    noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}
function burst(a: AudioContext, t: number, dur: number, vol: number, type: BiquadFilterType, freq: number) {
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = noise(a); f.type = type; f.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(a.destination); s.start(t); s.stop(t + dur + 0.02);
}
// Synthesised drums: 0 kick, 1 snare, 2 hat, 3 clap.
export function drum(i: number, vol: number) {
  const a = audio(); if (!a || S.volume <= 0) return;
  const t = a.currentTime, v = vol * S.volume;
  // kick: phone speakers cannot play below ~150 Hz, so add a mid thump and a click on top of the low boom
  if (i === 0) { bloop(150, 40, 0.3, vol); bloop(320, 90, 0.2, vol * 0.9); burst(a, t, 0.03, v * 0.8, 'lowpass', 1200); }
  else if (i === 1) { burst(a, t, 0.18, v, 'bandpass', 1800); bloop(200, 120, 0.1, vol * 0.6); }
  else if (i === 2) burst(a, t, 0.06, v * 0.7, 'highpass', 7000);
  else { burst(a, t, 0.04, v, 'bandpass', 1500); burst(a, t + 0.03, 0.12, v, 'bandpass', 1500); }
}

// Soft ice crunch: a short filtered noise burst.
export function crunch(vol: number) {
  const a = audio(); if (!a || S.volume <= 0) return;
  burst(a, a.currentTime, 0.08, vol * S.volume, 'bandpass', 2600);
}

// Cheerful rising arpeggio, used instead of speech for celebrations (synthesised speech sounded bad).
export function cheer() {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => bloop(f, f * 1.02, 0.25, 0.22, i * 0.09));
  bloop(1046.5, 1046.5, 0.5, 0.2, 0.36);
}
