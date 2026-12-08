import type { Game } from '../game';
import type { Contact } from '../tracking';
import { drawContactGlow } from '../tracking';
import { view, S } from '../settings';
import { bloop, say, cheer as hooray } from '../audio';
import { SPOT_DEFS, placeSpots, pickPrompt, occupied, allOccupied, cueText, type Spot } from '../colour-spots-logic';
import { drawEmoji } from '../emoji';
import icon from '../assets/colour-spots.webp';

const EMOJI = ['🍎', '🫐', '🍋', '🍏', '🍇']; // one fruit per colour, matches the spot
const N = SPOT_DEFS.length, REPEAT = 12, HINT = 40, CHEER = 3, MAX_BITS = 60, TAU = 6.2832;

type Bit = { x: number; y: number; vx: number; vy: number; age: number; life: number; color: string; size: number };
let spots: Spot[] = [], prompted: number[] = [], held: number[] = [], bits: Bit[] = [];
let rounds = 0, waited = 0, sinceCue = 0, cheer = -1, lastW = 0, lastH = 0;
let touched: boolean[] = []; // a Contact was in a spot last frame, so sparkles fire on entry only

function shape(c: CanvasRenderingContext2D, i: number, x: number, y: number, h: number) {
  c.beginPath();
  if (i === 0) c.arc(x, y, h, 0, TAU);
  else if (i === 1) c.roundRect(x - h * 0.9, y - h * 0.9, h * 1.8, h * 1.8, h * 0.2);
  else if (i === 2) { for (let k = 0; k < 10; k++) { const r = k % 2 ? h * 0.45 : h, a = -1.5708 + k * 0.6283; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); }
  else if (i === 3) { c.moveTo(x, y - h); c.lineTo(x + h, y + h * 0.8); c.lineTo(x - h, y + h * 0.8); c.closePath(); }
  else { c.moveTo(x, y - h); c.lineTo(x + h * 0.8, y); c.lineTo(x, y + h); c.lineTo(x - h * 0.8, y); c.closePath(); }
}

function burst(x: number, y: number, n: number, color: (k: number) => string, speed: number, size: number) {
  const { UNIT } = view;
  for (let k = 0; k < n && bits.length < MAX_BITS; k++) {
    const a = Math.random() * TAU, v = UNIT * speed * (0.4 + Math.random() * 0.6);
    bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - UNIT * speed * 0.3, age: 0, life: 0.8 + Math.random() * 0.6, color: color(k), size: UNIT * size });
  }
}

function newRound() {
  const prev = prompted.join();
  prompted = pickPrompt(S.playerCapacity, spots);
  for (let k = 0; k < 5 && prompted.join() === prev; k++) prompted = pickPrompt(S.playerCapacity, spots); // a different cue each time
  held = spots.map(() => 0); waited = 0; sinceCue = 0; cheer = -1;
  say(cueText(prompted));
}

function layout() {
  lastW = view.W; lastH = view.H;
  spots = placeSpots(N, view.W, view.H);
  held = spots.map(() => 0); touched = spots.map(() => false);
}

function frame(c: CanvasRenderingContext2D, dt: number, t: number, contacts: Contact[]) {
  const { W, H, UNIT } = view;
  dt = Math.min(dt, 0.1);
  if (W !== lastW || H !== lastH) { layout(); if (prompted.length) newRound(); }
  c.fillStyle = '#05060b'; c.fillRect(0, 0, W, H);
  drawContactGlow(c, contacts);

  if (cheer < 0) {
    waited += dt; sinceCue += dt;
    if (sinceCue >= REPEAT) { sinceCue = 0; say(cueText(prompted)); }
    spots.forEach((s, i) => {
      held[i] = occupied(s, contacts, held[i], dt);
      const inside = held[i] > 0 && contacts.some(k => Math.hypot(k.x - s.x, k.y - s.y) <= s.r);
      if (inside && !touched[i] && !prompted.includes(i)) burst(s.x, s.y, 8, () => '#fff', 0.25, 0.012); // soft sparkle, no buzzer
      touched[i] = inside;
    });
    if (allOccupied(prompted, held)) {
      cheer = 0; rounds++;
      const hex = prompted.map(i => SPOT_DEFS[i].hex);
      for (const i of prompted) burst(spots[i].x, spots[i].y, 20, k => hex[k % hex.length], 0.6, 0.016);
      [523.25, 659.25, 783.99, 1046.5].forEach((f, k) => bloop(f, f, 0.35, 0.3, k * 0.12));
      hooray();
    }
  } else {
    cheer += dt;
    if (cheer >= CHEER) newRound();
  }

  const hint = cheer < 0 && waited > HINT;
  spots.forEach((s, i) => {
    const d = SPOT_DEFS[i], on = prompted.includes(i);
    const pulse = 0.5 + 0.5 * Math.sin(t * 5);
    const dance = cheer >= 0 && on ? 1 + 0.12 * Math.sin(cheer * 14 + i) : 1;
    const h = s.r * dance * (on && cheer < 0 ? 1 + 0.06 * pulse : 1);
    c.save();
    c.translate(s.x, s.y);
    if (cheer >= 0 && on) c.rotate(0.25 * Math.sin(cheer * 10 + i));
    c.shadowColor = d.hex; c.shadowBlur = UNIT * (on ? (hint ? 0.12 : 0.05) * (0.6 + 0.4 * pulse) + 0.02 : 0.015);
    c.fillStyle = d.hex; c.globalAlpha = on ? 1 : 0.55 + 0.3 * Math.min(1, held[i] / 0.4);
    shape(c, i, 0, 0, h); c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = UNIT * 0.01; c.stroke();
    c.globalAlpha = 1; drawEmoji(c, EMOJI[i], 0, 0, h * 1.1);
    c.restore();
  });

  // banner: the shape and colour of each prompted spot, big, centred at the top
  const by = H * 0.1, bh = Math.min(0.07 * UNIT, H * 0.08), gap = bh * 3.2;
  prompted.forEach((i, k) => {
    const x = W / 2 + (k - (prompted.length - 1) / 2) * gap;
    c.save(); c.shadowColor = SPOT_DEFS[i].hex; c.shadowBlur = UNIT * 0.04; c.fillStyle = SPOT_DEFS[i].hex;
    shape(c, i, x, by, bh * (1 + 0.05 * Math.sin(t * 5))); c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = UNIT * 0.01; c.stroke(); c.restore();
    drawEmoji(c, EMOJI[i], x, by, bh * 1.1);
  });

  bits = bits.filter(b => (b.age += dt) < b.life);
  for (const b of bits) {
    b.x += b.vx * dt; b.y += b.vy * dt; b.vy += UNIT * 0.8 * dt;
    c.save(); c.globalAlpha = 1 - b.age / b.life; c.fillStyle = b.color;
    c.beginPath(); c.arc(b.x, b.y, b.size, 0, TAU); c.fill(); c.restore();
  }

  (window as any).__colourSpots = { rounds, prompted: prompted.slice(), spots: spots.map(s => ({ x: s.x, y: s.y, r: s.r })) };
}

export const colourSpots: Game = {
  id: 'colour-spots',
  title: 'Colour Spots',
  icon,
  start() { bits = []; rounds = 0; layout(); prompted = []; newRound(); },
  stop() { bits = []; spots = []; prompted = []; held = []; speechSynthesis?.cancel?.(); (window as any).__colourSpots = { rounds: 0, prompted: [], spots: [] }; },
  frame,
};
