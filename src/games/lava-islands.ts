import type { Game } from '../game';
import type { Contact } from '../tracking';
import { drawContactGlow } from '../tracking';
import { view } from '../settings';
import { bloop, note } from '../audio';
import { lifeStage, islandAt, placeIsland, RISE, SINK, WOBBLE, type Spot } from '../lava-islands-logic';
import { drawEmoji } from '../emoji';
import icon from '../assets/lava-islands.webp';

const COUNT = 4, MAX_STARS = 8, HOP_GAP = 1, PLOP_GAP = 0.7, MAX_PARTICLES = 60, CELEBRATE = 1.8;

type Island = Spot & { age: number; life: number; phase: number; glow: number; scale: number; warm: number; wx: number };
type Particle = { x: number; y: number; vx: number; vy: number; age: number; life: number; star: boolean; hue: number };
type Seen = { island: Island | null; at: number; plop: number };

let islands: Island[] = [], particles: Particle[] = [], seen = new Map<number, Seen>();
let clock = 0, lastHop = -Infinity, hops = 0, stars = 0, celebrate = 0, gw = 0, gh = 0;

const ease = (k: number) => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };

function spawn(age: number) {
  const s = placeIsland(islands, view.W, view.H, Math.random, view.UNIT);
  if (s) islands.push({ ...s, age, life: 14 + Math.random() * 8, phase: Math.random() * 6.28, glow: 0, scale: 0, warm: 0, wx: 0 });
}

function reset() {
  islands = []; particles = []; seen = new Map(); clock = 0; lastHop = -Infinity; hops = 0; stars = 0; celebrate = 0;
  gw = view.W; gh = view.H;
  for (let i = 0; i < COUNT; i++) spawn(RISE + Math.random() * 6); // staggered so they do not all sink together
}

function burst(x: number, y: number, n: number, star: boolean, hue: number, speed: number) {
  for (let i = 0; i < n && particles.length < MAX_PARTICLES; i++) {
    const a = Math.random() * 6.28, v = speed * (0.4 + Math.random());
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (star ? 0 : speed * 0.5), age: 0, life: star ? 0.9 : 0.7, star, hue });
  }
}

function starPath(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  c.closePath();
}

function drawLava(c: CanvasRenderingContext2D, t: number) {
  const { W, H, UNIT: U } = view;
  c.fillStyle = '#ff7a00'; c.fillRect(0, 0, W, H);
  const blobs: [number, number, number, number, string][] = [
    [0.25, 0.3, 0.5, 0.0, '255,224,0'], [0.75, 0.6, 0.6, 2.1, '255,60,0'], [0.5, 0.85, 0.5, 4.2, '255,200,20'], [0.8, 0.15, 0.45, 1.3, '255,235,60'],
  ];
  for (const [bx, by, br, ph, col] of blobs) {
    const x = (bx + Math.sin(t * 0.15 + ph) * 0.15) * W, y = (by + Math.cos(t * 0.12 + ph) * 0.15) * H, r = br * Math.max(W, H);
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${col},0.85)`); g.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  }
  c.strokeStyle = 'rgba(255,250,170,0.7)'; c.lineWidth = Math.max(2, U * 0.006);
  for (let i = 0; i < 10; i++) { // slow bubbles rising
    const k = (t * (0.03 + (i % 3) * 0.015) + i * 0.173) % 1;
    const x = ((i * 0.37 + Math.sin(t * 0.3 + i) * 0.02) % 1) * W, y = H * (1.05 - k * 1.1), r = U * (0.02 + (i % 4) * 0.008) * (0.6 + k * 0.6);
    c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.stroke();
  }
  const fl = [[0.12, 0.2], [0.88, 0.35], [0.2, 0.8], [0.7, 0.9], [0.5, 0.08]];
  fl.forEach(([fx, fy], n) => drawEmoji(c, '🔥', fx * W, fy * H + Math.sin(t * 2 + n) * U * 0.01, U * (0.08 + 0.01 * Math.sin(t * 3 + n))));
}

function drawIsland(c: CanvasRenderingContext2D, i: Island) {
  const r = i.r * i.scale; if (r < 1) return;
  const x = i.x + i.wx, y = i.y, hue = 175 - 140 * i.warm; // teal warming toward orange as it nears sinking
  const g = c.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
  g.addColorStop(0, `hsl(${hue},85%,72%)`); g.addColorStop(1, `hsl(${hue},85%,45%)`);
  c.save();
  c.shadowColor = i.glow > 0.05 ? `rgba(255,255,255,${0.3 + 0.7 * i.glow})` : 'rgba(255,255,200,0.5)'; c.shadowBlur = r * (0.25 + 0.6 * i.glow);
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill();
  c.restore();
  c.fillStyle = `hsla(${hue},85%,38%,0.7)`; // rock speckles
  for (let k = 0; k < 5; k++) { const a = i.phase + k * 1.3; c.beginPath(); c.arc(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.45, r * (0.08 + (k % 3) * 0.03), 0, 6.2832); c.fill(); }
  c.strokeStyle = `rgba(255,255,255,${0.85 + 0.15 * i.glow})`; c.lineWidth = Math.max(3, r * 0.09);
  c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.stroke();
  drawEmoji(c, i.warm > 0.5 ? '🌋' : '🏝️', x, y, r * 1.2); // the island heats up before it sinks
}

function drawStars(c: CanvasRenderingContext2D) {
  const U = view.UNIT, sp = 0.08 * U, x0 = view.W / 2 - sp * (MAX_STARS - 1) / 2, y = view.H - 0.06 * U;
  for (let k = 0; k < MAX_STARS; k++) {
    const lit = k < stars || celebrate > 0;
    starPath(c, x0 + k * sp, y - (celebrate > 0 ? Math.abs(Math.sin(clock * 8 + k)) * 0.03 * U : 0), 0.035 * U);
    c.fillStyle = lit ? '#fff200' : 'rgba(255,255,255,0.25)'; c.fill();
    c.strokeStyle = '#ffffff'; c.lineWidth = Math.max(2, 0.006 * U); c.stroke();
  }
}

function frame(c: CanvasRenderingContext2D, dt: number, _t: number, contacts: Contact[]) {
  if (view.W !== gw || view.H !== gh) reset();
  dt = Math.min(dt, 0.1); clock += dt;
  drawLava(c, clock);

  // Island lives: sinking ones are replaced by new ones rising nearby.
  for (const i of islands) {
    i.age += dt;
    const st = lifeStage(i.age, i.life);
    i.scale = st === 'rising' ? ease(i.age / RISE) : st === 'sinking' ? 1 - ease((i.age - (i.life - SINK)) / SINK) : 1;
    i.warm = i.age > i.life - WOBBLE ? ease((i.age - (i.life - WOBBLE)) / WOBBLE) : 0;
    i.wx = st === 'wobbling' ? Math.sin(clock * 22 + i.phase) * i.r * 0.05 * i.warm : 0;
    i.glow = Math.max(0, i.glow - dt * 3);
  }
  islands = islands.filter(i => i.age < i.life);
  for (let n = islands.filter(i => lifeStage(i.age, i.life) !== 'sinking').length; n < COUNT; n++) {
    const before = islands.length; spawn(0); if (islands.length === before) break; // no room: try again next frame
  }

  // Contacts: glow, plop on lava, hop between islands.
  const solid = islands.filter(i => i.scale > 0.5).map(i => ({ x: i.x, y: i.y, r: i.r * i.scale, i }));
  let sounds = 0;
  for (const k of contacts) {
    const hit = islandAt(solid, k.x, k.y)?.i ?? null;
    let s = seen.get(k.id);
    if (!s || clock - s.at > 3) s = { island: null, at: clock, plop: -Infinity };
    if (hit) {
      hit.glow = 1;
      if (s.island && s.island !== hit && clock - lastHop >= HOP_GAP && sounds < 6) {
        lastHop = clock; hops++; sounds += 2;
        note(784, 0.4, 0.3); note(1047, 0.5, 0.25);
        burst(hit.x, hit.y, 14, true, 55, view.UNIT * 0.5);
        if (++stars >= MAX_STARS) { celebrate = CELEBRATE; [523, 659, 784, 1047].forEach((f, n) => bloop(f, f * 1.01, 0.4, 0.25, n * 0.12)); burst(view.W / 2, view.H / 2, 40, true, 55, view.UNIT * 0.9); }
      }
      s.island = hit;
    } else if (clock - s.plop > PLOP_GAP && sounds < 6) {
      s.plop = clock; sounds++;
      bloop(260, 110, 0.18, 0.25);
      burst(k.x, k.y, 5, false, 30, view.UNIT * 0.2);
    }
    s.at = clock; seen.set(k.id, s);
  }
  for (const [id, s] of seen) if (clock - s.at > 3) seen.delete(id);
  if (celebrate > 0 && (celebrate -= dt) <= 0) { celebrate = 0; stars = 0; }

  drawContactGlow(c, contacts);
  // Draw the sinking ones first so the rising ones sit on top.
  for (const i of islands) drawIsland(c, i);

  particles = particles.filter(p => (p.age += dt) < p.life);
  for (const p of particles) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    c.fillStyle = `hsla(${p.hue},100%,${p.star ? 60 : 70}%,${1 - p.age / p.life})`;
    if (p.star) { starPath(c, p.x, p.y, view.UNIT * 0.03); c.fill(); }
    else { c.beginPath(); c.arc(p.x, p.y, view.UNIT * 0.008, 0, 6.2832); c.fill(); }
  }
  drawStars(c);

  (window as any).__lavaIslands = { hops, islands: islands.map(i => ({ x: i.x, y: i.y, r: i.r * i.scale })) };
}

export const lavaIslands: Game = {
  id: 'lava-islands',
  title: 'Lava Islands',
  icon,
  start() { reset(); },
  stop() { islands = []; particles = []; seen = new Map(); },
  frame,
};
