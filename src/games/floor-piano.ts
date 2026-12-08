import type { Game } from '../game';
import type { Contact } from '../tracking';
import { drawContactGlow } from '../tracking';
import { view, S } from '../settings';
import { note, drum } from '../audio';
import { keyIndexAt, padIndexAt, nextMelodyStep } from '../pure';
import icon from '../assets/floor-piano.webp';

const FREQS = [261.63, 293.66, 329.63, 349.23, 392, 440, 493.88, 523.25]; // C4 to C5
const KEY_HUES = [0, 30, 55, 120, 175, 215, 265, 310];
const PAD_COLORS = ['#ff3b3b', '#3b8bff', '#ffd23f', '#35e06b']; // circle, square, triangle, star
// Twinkle Twinkle Little Star, first 16 notes, as key indexes
const MELODY = [0, 0, 4, 4, 5, 5, 4, 3, 3, 2, 2, 1, 1, 0, 4, 4];
const MAX_SOUNDS = 8, MAX_RIPPLES = 24, LIT = 0.4, RIPPLE = 0.7, FLASH = 0.6;

type Ripple = { x: number; y: number; age: number; color: string; big: boolean };
let ripples: Ripple[] = [];
let lit: number[] = FREQS.map(() => Infinity); // seconds since each key was played
let prev = new Set<string>(); // "contactId:k3" / "contactId:p1" present on the previous frame
let step = 0, flash = Infinity;

const keyColor = (i: number, l: number, a: number) => `hsla(${KEY_HUES[i]},90%,${55 + 30 * l}%,${a})`;

function padLayout() {
  const { W, H, UNIT } = view, h = 0.12 * UNIT;
  return [0, 1, 2, 3].map(i => ({ x: W * (i + 0.5) / 4, y: H * (5 / 6), h }));
}

function shape(c: CanvasRenderingContext2D, i: number, x: number, y: number, h: number) {
  c.beginPath();
  if (i === 0) c.arc(x, y, h, 0, 6.2832);
  else if (i === 1) c.roundRect(x - h, y - h, 2 * h, 2 * h, h * 0.2);
  else if (i === 2) { c.moveTo(x, y - h); c.lineTo(x + h, y + h * 0.8); c.lineTo(x - h, y + h * 0.8); c.closePath(); }
  else { for (let k = 0; k < 10; k++) { const r = k % 2 ? h * 0.45 : h, a = -1.5708 + k * 0.6283; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); }
}

function frame(c: CanvasRenderingContext2D, dt: number, t: number, contacts: Contact[]) {
  const { W, H, UNIT } = view, bandH = H * (2 / 3), n = FREQS.length, pads = padLayout();
  c.fillStyle = '#05060b'; c.fillRect(0, 0, W, H);
  drawContactGlow(c, contacts);

  const now = new Set<string>();
  let sounds = 0;
  for (const k of contacts) {
    const ki = keyIndexAt(k.x, k.y, W, bandH, n), pi = ki < 0 ? padIndexAt(k.x, k.y, pads) : -1;
    const id = ki >= 0 ? `${k.id}:k${ki}` : pi >= 0 ? `${k.id}:p${pi}` : '';
    if (!id) continue;
    now.add(id);
    if (prev.has(id) || sounds >= MAX_SOUNDS) continue;
    sounds++;
    const vol = k.strike ? 0.6 : 0.25;
    let color: string;
    if (ki >= 0) {
      note(FREQS[ki], k.strike ? 1.2 : 0.8, vol);
      lit[ki] = 0; color = keyColor(ki, 0.5, 1);
      if (S.pianoFollow) {
        const s = nextMelodyStep(step, ki, MELODY);
        if (s !== step && s === 0) flash = 0;
        step = s;
      }
    } else { drum(pi, vol); color = PAD_COLORS[pi]; }
    ripples.push({ x: k.x, y: k.y, age: 0, color, big: k.strike });
    if (ripples.length > MAX_RIPPLES) ripples.shift();
  }
  prev = now;
  flash += dt;

  const glow = S.pianoFollow ? MELODY[step] : -1;
  (window as any).__pianoGlow = glow;
  const gap = 0.008 * UNIT, kw = W / n;
  for (let i = 0; i < n; i++) {
    lit[i] += dt;
    let l = Math.max(0, 1 - lit[i] / LIT);
    if (flash < FLASH) l = Math.max(l, 1 - flash / FLASH);
    if (i === glow) l = Math.max(l, 0.35 + 0.35 * Math.sin(t * 3));
    c.save(); c.shadowColor = keyColor(i, 1, 0.9); c.shadowBlur = UNIT * (0.01 + 0.05 * l);
    c.fillStyle = keyColor(i, l, 0.6 + 0.4 * l);
    c.beginPath(); c.roundRect(i * kw + gap, gap, kw - 2 * gap, bandH - 2 * gap, UNIT * 0.03); c.fill(); c.restore();
  }
  pads.forEach((p, i) => {
    c.save(); c.shadowColor = PAD_COLORS[i]; c.shadowBlur = UNIT * 0.03; c.fillStyle = PAD_COLORS[i]; c.globalAlpha = 0.85;
    shape(c, i, p.x, p.y, p.h); c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = UNIT * 0.01; c.stroke(); c.restore();
  });

  ripples = ripples.filter(r => (r.age += dt) < RIPPLE);
  for (const r of ripples) {
    const k = r.age / RIPPLE;
    c.save(); c.globalAlpha = 1 - k; c.strokeStyle = r.color; c.lineWidth = UNIT * 0.012;
    c.beginPath(); c.arc(r.x, r.y, UNIT * (r.big ? 0.32 : 0.2) * (0.15 + 0.85 * k), 0, 6.2832); c.stroke(); c.restore();
  }
}

export const floorPiano: Game = {
  id: 'floor-piano',
  title: 'Floor Piano',
  icon,
  start() { ripples = []; lit = FREQS.map(() => Infinity); prev = new Set(); step = 0; flash = Infinity; },
  stop() { ripples = []; (window as any).__pianoGlow = -1; },
  frame,
};
