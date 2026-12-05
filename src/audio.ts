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
