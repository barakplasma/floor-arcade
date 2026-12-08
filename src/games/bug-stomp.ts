import type { Game } from '../game';
import type { Contact } from '../tracking';
import { drawContactGlow } from '../tracking';
import { view } from '../settings';
import { bloop, say } from '../audio';
import { spawnPoint, stepCreature, offFloor, type Creature } from '../bug-stomp-logic';
import { drawEmoji, emojiDisc } from '../emoji';
import icon from '../assets/bug-stomp.webp';

const MAX_ALIVE = 6, MAX_STARS = 10, MAX_PARTICLES = 60, LIFE = 0.8;
type Particle = { x: number; y: number; vx: number; vy: number; age: number; hue: number };
let creatures: Creature[] = [];
let particles: Particle[] = [];
let stomped = 0, munched = 0, stars = 0, nextSpawn = 0.5, wobble = 0, celebrate = 0;
const state = { stomped: 0, munched: 0, alive: 0, creatures: [] as { x: number; y: number }[] };

const U = () => view.UNIT;
const basket = () => ({ x: view.W / 2, y: view.H / 2, r: 0.12 * U() });
const KIND_HUE = [0, 200, 130]; // ladybird, robot, beetle
const TAU = 6.2832;

function burst(x: number, y: number, n: number, hue: number) {
  for (let i = 0; i < n && particles.length < MAX_PARTICLES; i++) {
    const a = Math.random() * TAU, v = U() * (0.2 + Math.random() * 0.5);
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, hue: (hue + Math.random() * 120) % 360 });
  }
}

function spawn() {
  const p = spawnPoint(view.W, view.H, Math.random, 0.08 * U());
  creatures.push({ ...p, kind: Math.floor(Math.random() * 3), phase: Math.random() * TAU, speed: 0.07 * U(), mode: 'march', t: 0, dx: 0, dy: 0 });
}

function drawCloth(c: CanvasRenderingContext2D) {
  const s = U() * 0.14;
  c.fillStyle = '#14060a'; c.fillRect(0, 0, view.W, view.H); // dark base: a projector only adds light
  c.fillStyle = 'rgba(255,50,60,0.3)';
  for (let x = 0; x < view.W; x += s * 2) c.fillRect(x, 0, s, view.H);
  for (let y = 0; y < view.H; y += s * 2) c.fillRect(0, y, view.W, s);
}

function drawBasket(c: CanvasRenderingContext2D, b: { x: number; y: number; r: number }) {
  const w = Math.sin(wobble * 30) * wobble * 0.25;
  c.save(); c.translate(b.x, b.y); c.rotate(w);
  c.fillStyle = '#ffb347'; c.strokeStyle = '#7a3b00'; c.lineWidth = b.r * 0.08;
  c.beginPath(); c.arc(0, 0, b.r, 0, TAU); c.fill(); c.stroke();
  c.strokeStyle = '#ffe08a'; c.lineWidth = b.r * 0.1;
  for (const k of [-0.5, 0, 0.5]) { c.beginPath(); c.arc(0, 0, b.r * (0.9 - Math.abs(k) * 0.3), 0, TAU); c.stroke(); }
  c.strokeStyle = '#7a3b00'; c.lineWidth = b.r * 0.12;
  c.beginPath(); c.arc(0, -b.r * 0.1, b.r * 0.75, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
  c.restore();
}

const BUG = ['🐞', '🐜', '🐛']; // kind 0..2; the 🦋 flutters on the star row
const BUG_FILL = ['#ff2b2b', '#4fc3ff', '#5bff7a'];
function drawCreature(c: CanvasRenderingContext2D, k: Creature, R: number) {
  const x = k.x + (k.mode === 'munch' ? Math.sin(k.t * 25) * R * 0.05 : 0);
  emojiDisc(c, BUG[k.kind], x, k.y + Math.sin(k.phase) * R * 0.05, R, BUG_FILL[k.kind], R * 0.3);
}

function frame(c: CanvasRenderingContext2D, dt: number, _t: number, contacts: Contact[]) {
  dt = Math.min(dt, 0.1);
  const b = basket(), R = 0.07 * U(), HIT = 0.12 * U();
  nextSpawn -= dt;
  if (nextSpawn <= 0) { if (creatures.length < MAX_ALIVE) spawn(); nextSpawn = 1.5 + Math.random() * 1.5; }
  wobble = Math.max(0, wobble - dt);
  celebrate = Math.max(0, celebrate - dt);

  let sounds = 0;
  creatures = creatures.filter(k => {
    const was = k.mode;
    stepCreature(k, dt, b);
    if (was === 'march' && k.mode === 'munch') { munched++; wobble = 0.8; if (sounds++ < 8) bloop(300, 500, 0.25, 0.3); if (sounds++ < 8) bloop(500, 350, 0.2, 0.25, 0.12); }
    if (offFloor(k, view.W, view.H)) return false;
    const hit = contacts.find(m => Math.hypot(m.x - k.x, m.y - k.y) < HIT + m.r * 0.5);
    if (!hit) return true;
    stomped++; stars++;
    burst(k.x, k.y, hit.strike ? 35 : 25, KIND_HUE[k.kind]);
    if (sounds++ < 8) bloop(300 + stars * 40, 700 + stars * 60, hit.strike ? 0.3 : 0.2, 0.4);
    if (stars >= MAX_STARS) { stars = 0; celebrate = 1.5; for (let i = 0; i < 4; i++) burst(Math.random() * view.W, Math.random() * view.H * 0.5, 15, i * 90); say('Hooray!'); }
    return false;
  });

  drawCloth(c);
  drawBasket(c, b);
  drawEmoji(c, '🧺', b.x, b.y, b.r * 1.4);
  drawContactGlow(c, contacts);
  for (const k of creatures) drawCreature(c, k, R);

  particles = particles.filter(p => (p.age += dt) < LIFE);
  for (const p of particles) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    c.fillStyle = `hsla(${p.hue},100%,60%,${1 - p.age / LIFE})`;
    c.fillRect(p.x - R * 0.12, p.y - R * 0.12, R * 0.24, R * 0.24);
  }

  // Star row at the top: big bright stars, no text.
  const sr = 0.04 * U(), gap = sr * 2.6, x0 = view.W / 2 - gap * (MAX_STARS - 1) / 2;
  c.lineWidth = sr * 0.12; c.strokeStyle = '#7a5200';
  for (let i = 0; i < MAX_STARS; i++) {
    const x = x0 + i * gap, y = sr * 1.8, on = i < stars || celebrate > 0, r = sr * (celebrate > 0 ? 1 + Math.sin(_t * 12 + i) * 0.15 : 1);
    c.fillStyle = on ? '#ffe14d' : 'rgba(255,255,255,0.35)';
    c.beginPath();
    for (let j = 0; j < 10; j++) { const rr = j % 2 ? r * 0.45 : r, a = -Math.PI / 2 + j * Math.PI / 5; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    c.closePath(); c.fill(); c.stroke();
    if (on) drawEmoji(c, '🦋', x, y - r * 0.1 + (celebrate > 0 ? Math.sin(_t * 8 + i) * r * 0.3 : 0), r * 1.5);
  }

  state.stomped = stomped; state.munched = munched; state.alive = creatures.length;
  state.creatures = creatures.map(k => ({ x: k.x, y: k.y }));
}

export const bugStomp: Game = {
  id: 'bug-stomp',
  title: 'Bug Stomp',
  icon,
  start() {
    creatures = []; particles = []; stomped = munched = stars = 0; nextSpawn = 0.3; wobble = celebrate = 0;
    (window as any).__bugStomp = state;
  },
  stop() { creatures = []; particles = []; },
  frame,
};
