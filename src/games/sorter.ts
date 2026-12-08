import type { Game } from '../game';
import type { Contact } from '../tracking';
import { drawContactGlow } from '../tracking';
import { view } from '../settings';
import { bloop, note } from '../audio';
import { makeBaskets, respawn, stepItem, push, basketAt, isMatch, type Item, type Basket, type Pt } from '../sorter-logic';
import icon from '../assets/sorter.webp';

const COL = ['#ff3b3b', '#2f7bff', '#ffe500', '#2fe65a'];
const NOTES = [523.25, 659.25, 783.99, 1046.5];
const ITEMS = 8, SINK = 0.4, STARS = 10, MAX_PARTICLES = 60, TAU = 6.2832;

type Particle = { x: number; y: number; vx: number; vy: number; age: number; colour: number };
let gw = 0, gh = 0, clock = 0;
let baskets: Basket[] = [], items: Item[] = [], particles: Particle[] = [];
let bounce: number[] = [0, 0, 0, 0];
let sorted = 0, bounced = 0, stars = 0, flash = 0;
let prevs = new Map<number, Pt & { t: number }>();
let timers: number[] = [];

const state = { sorted: 0, bounced: 0, items: [] as { x: number; y: number; colour: number }[], baskets: [] as { x: number; y: number; colour: number }[] };
(window as any).__sorter = state;

function scatter(): Item { // a starting item already on the Floor, drifting along its path
  const it = respawn(Math.random, view.W, view.H);
  const k = 0.15 + Math.random() * 0.7;
  if (it.dx) it.x = k * view.W; else it.y = k * view.H;
  it.inside = true; return it;
}
function layout() {
  gw = view.W; gh = view.H; baskets = makeBaskets(gw, gh);
  items = Array.from({ length: ITEMS }, scatter);
  particles = []; prevs.clear();
}

function sparkle(x: number, y: number, colour: number) {
  const U = view.UNIT;
  for (let i = 0; i < 14 && particles.length < MAX_PARTICLES; i++) {
    const a = Math.random() * TAU, v = U * (0.2 + Math.random() * 0.4);
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, colour });
  }
}

function celebrate() {
  flash = 1.2; stars = 0;
  [0, 1, 2, 3, 3].forEach((n, i) => timers.push(window.setTimeout(() => note(NOTES[n] * (i === 4 ? 2 : 1), 0.4, 0.3), i * 160)));
}

function drawItem(c: CanvasRenderingContext2D, it: Item, r: number, t: number) {
  const col = COL[it.colour];
  c.save(); c.translate(it.x, it.y);
  if (it.wobble > 0) c.rotate(Math.sin(t * 30) * 0.3 * it.wobble);
  c.fillStyle = col; c.strokeStyle = '#fff'; c.lineWidth = Math.max(2, r * 0.14); c.lineJoin = 'round';
  c.shadowColor = col; c.shadowBlur = r * 0.6;
  c.beginPath();
  if (it.kind === 0) { c.moveTo(0, -r); c.lineTo(r * 0.8, 0); c.lineTo(0, r); c.lineTo(-r * 0.8, 0); c.closePath(); }
  else if (it.kind === 1) {
    if (it.colour === 2) { c.arc(0, 0, r, 0.4, Math.PI - 0.4); c.arc(0, -r * 0.35, r * 0.9, Math.PI - 0.6, 0.6, true); c.closePath(); } // banana crescent
    else if (it.colour === 1) { c.arc(-r * 0.4, r * 0.25, r * 0.55, 0, TAU); c.moveTo(r * 0.95, -r * 0.1); c.arc(r * 0.4, -r * 0.3, r * 0.55, 0, TAU); } // blueberries
    else if (it.colour === 0) { c.moveTo(0, r); c.lineTo(-r * 0.85, -r * 0.3); c.quadraticCurveTo(0, -r * 1.2, r * 0.85, -r * 0.3); c.closePath(); } // strawberry
    else c.arc(0, r * 0.1, r * 0.9, 0, TAU); // apple
  } else if (it.colour % 3 === 0) c.arc(0, 0, r, 0, TAU);
  else if (it.colour % 3 === 1) { c.moveTo(0, -r); c.lineTo(r, r * 0.8); c.lineTo(-r, r * 0.8); c.closePath(); }
  else c.rect(-r * 0.85, -r * 0.85, r * 1.7, r * 1.7);
  c.fill(); c.shadowBlur = 0; c.stroke();
  if (it.kind === 1 && it.colour === 3) { c.fillStyle = '#fff'; c.fillRect(-r * 0.05, -r * 0.95, r * 0.1, r * 0.35); } // apple stalk
  c.restore();
}

function drawBasket(c: CanvasRenderingContext2D, b: Basket, k: number, lit: number) {
  const U = view.UNIT, w = 0.2 * U, h = 0.17 * U, col = COL[b.colour], s = 1 + k * 0.15;
  c.save(); c.translate(b.x, b.y); c.scale(s, s);
  c.shadowColor = col; c.shadowBlur = U * (0.04 + 0.06 * lit);
  c.fillStyle = col; c.strokeStyle = '#fff'; c.lineWidth = U * 0.012; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(-w / 2, -h / 2 + h * 0.15); c.lineTo(-w * 0.38, h / 2 - U * 0.02);
  c.quadraticCurveTo(-w * 0.36, h / 2, -w * 0.3, h / 2); c.lineTo(w * 0.3, h / 2);
  c.quadraticCurveTo(w * 0.36, h / 2, w * 0.38, h / 2 - U * 0.02); c.lineTo(w / 2, -h / 2 + h * 0.15); c.closePath();
  c.fill(); c.shadowBlur = 0; c.stroke();
  c.fillStyle = '#fff'; c.beginPath(); c.ellipse(0, -h / 2 + h * 0.1, w * 0.54, h * 0.16, 0, 0, TAU); c.fill(); // bright rim
  c.fillStyle = lit > 0 ? '#fff' : col; c.globalAlpha = 0.9; c.beginPath(); c.ellipse(0, -h / 2 + h * 0.1, w * 0.44, h * 0.1, 0, 0, TAU); c.fill(); // glowing mouth
  c.restore();
}

function frame(c: CanvasRenderingContext2D, dt: number, t: number, contacts: Contact[]) {
  if (view.W !== gw || view.H !== gh) layout();
  dt = Math.min(dt, 0.1); clock += dt;
  const U = view.UNIT, W = view.W, H = view.H;
  c.fillStyle = '#05060b'; c.fillRect(0, 0, W, H);
  drawContactGlow(c, contacts);

  let sounds = 0;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (it.sink > 0) {
      it.sink += dt;
      if (it.sink >= SINK) items[i] = respawn(Math.random, W, H);
      continue;
    }
    for (const k of contacts) {
      const p = prevs.get(k.id);
      push(it, k, p && clock - p.t < 0.3 ? { x: p.x, y: p.y, dt: clock - p.t } : null, U);
    }
    stepItem(it, dt, W, H, clock);
    if (it.wobble > 0) continue;
    const b = basketAt(baskets, it.x, it.y, U);
    if (!b) continue;
    const bi = baskets.indexOf(b);
    bounce[bi] = 1;
    if (isMatch(it, b)) {
      it.sink = 0.0001; it.px = it.py = it.dx = it.dy = 0; it.x = b.x; it.y = b.y;
      sorted++; stars++; sparkle(b.x, b.y, b.colour);
      if (sounds++ < 8) note(NOTES[b.colour], 0.5, 0.35);
      if (stars >= STARS) celebrate();
    } else {
      const d = Math.hypot(it.x - b.x, it.y - b.y) || 1;
      const ox = d > 1 ? (it.x - b.x) / d : Math.SQRT1_2, oy = d > 1 ? (it.y - b.y) / d : Math.SQRT1_2;
      it.px = ox * 0.45 * U; it.py = oy * 0.45 * U; it.wobble = 0.5; bounced++;
      if (sounds++ < 8) bloop(320, 160, 0.25, 0.25);
    }
  }
  for (const k of contacts) prevs.set(k.id, { x: k.x, y: k.y, dt: 0, t: clock });
  for (const [id, p] of prevs) if (clock - p.t > 0.3) prevs.delete(id);

  // baskets
  flash = Math.max(0, flash - dt);
  for (const b of baskets) {
    const i = baskets.indexOf(b);
    bounce[i] = Math.max(0, bounce[i] - dt * 3);
    drawBasket(c, b, Math.sin(bounce[i] * Math.PI), flash > 0 ? 1 : bounce[i]);
  }
  for (const it of items) {
    const k = it.sink > 0 ? Math.max(0, 1 - it.sink / SINK) : 1;
    if (k > 0) drawItem(c, it, 0.045 * U * k, clock);
  }

  particles = particles.filter(p => (p.age += dt) < 0.6);
  for (const p of particles) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    c.globalAlpha = 1 - p.age / 0.6; c.fillStyle = COL[p.colour];
    c.beginPath(); c.arc(p.x, p.y, U * 0.012, 0, TAU); c.fill();
  }
  c.globalAlpha = 1;

  // star row at the bottom centre
  const sr = U * 0.02, gap = sr * 3, x0 = W / 2 - (STARS - 1) * gap / 2;
  for (let i = 0; i < STARS; i++) {
    const on = i < stars || flash > 0;
    c.fillStyle = on ? '#ffe500' : 'rgba(255,255,255,0.18)'; c.strokeStyle = '#fff'; c.lineWidth = Math.max(1, sr * 0.2);
    c.beginPath();
    for (let j = 0; j < 10; j++) { const a = -Math.PI / 2 + j * Math.PI / 5, rr = j % 2 ? sr * 0.45 : sr; c.lineTo(x0 + i * gap + Math.cos(a) * rr, H - U * 0.05 + Math.sin(a) * rr); }
    c.closePath(); c.fill(); if (on) c.stroke();
  }

  state.sorted = sorted; state.bounced = bounced;
  state.items = items.map(i => ({ x: i.x, y: i.y, colour: i.colour }));
  state.baskets = baskets.map(b => ({ x: b.x, y: b.y, colour: b.colour }));
}

export const sorter: Game = {
  id: 'sorter',
  title: 'Sorter',
  icon,
  start() { sorted = bounced = stars = 0; flash = 0; bounce = [0, 0, 0, 0]; clock = 0; layout(); },
  stop() { timers.forEach(clearTimeout); timers = []; particles = []; items = []; prevs.clear(); },
  frame,
};
