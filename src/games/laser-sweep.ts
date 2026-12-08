import type { Game } from '../game';
import type { Contact } from '../tracking';
import { drawContactGlow } from '../tracking';
import { view } from '../settings';
import { bloop } from '../audio';
import { beamAt, phaseAt, touches, type Beam } from '../laser-sweep-logic';
import icon from '../assets/laser-sweep.webp';

const COOLDOWN = 0.6, WOBBLE = 1.2, RING = 0.8, MAX_SPARKS = 60, MAX_RINGS = 12, HUES = [330, 190, 55, 130];
type Spark = { x: number; y: number; vx: number; vy: number; age: number; hue: number };
type Ring = { x: number; y: number; age: number };

let clock = 0, sweeps = 0, boings = 0, wobble = Infinity;
let lastPattern = -1, lastTele = false, humT = 0, celebrate = 0;
let last = new Map<number, number>(); // contact id -> clock of its last boing
let sparks: Spark[] = [], rings: Ring[] = [];

function sparkle(x: number, y: number, n: number, hue: number) {
  for (let i = 0; i < n && sparks.length < MAX_SPARKS; i++) {
    const a = Math.random() * 6.2832, v = view.UNIT * (0.1 + 0.3 * Math.random());
    sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, hue });
  }
}

function strokeBeam(c: CanvasRenderingContext2D, b: Beam, wob: number, ripple: number) {
  const len = Math.hypot(b.x2 - b.x1, b.y2 - b.y1), n = 40, nx = -(b.y2 - b.y1) / len, ny = (b.x2 - b.x1) / len;
  c.beginPath();
  for (let i = 0; i <= n; i++) {
    const s = i / n, off = wob > 0 ? Math.sin(s * 30 - ripple * 25) * wob * view.UNIT * 0.02 : 0;
    c.lineTo(b.x1 + (b.x2 - b.x1) * s + nx * off, b.y1 + (b.y2 - b.y1) * s + ny * off);
  }
  c.stroke();
}

function frame(c: CanvasRenderingContext2D, dt: number, _t: number, contacts: Contact[]) {
  dt = Math.min(dt, 0.1); clock += dt;
  const { W, H, UNIT } = view, ph = phaseAt(clock), width = 0.05 * UNIT, hue = HUES[ph.pattern];
  const beams = beamAt(ph.pattern, ph.u, W, H);

  if (ph.sweep > sweeps) {
    sweeps = ph.sweep;
    if (sweeps % 5 === 0) { celebrate = 1.5; for (let i = 0; i < 4; i++) sparkle(Math.random() * W, Math.random() * H, 12, i * 90); bloop(523, 1046, 0.4, 0.2); bloop(659, 1318, 0.4, 0.2, 0.15); }
  }
  if (ph.pattern !== lastPattern || ph.telegraph !== lastTele) {
    if (ph.telegraph) { bloop(440, 440, 0.25, 0.15); bloop(660, 660, 0.3, 0.15, 0.25); } // rising two-note cue
    lastPattern = ph.pattern; lastTele = ph.telegraph;
  }
  humT -= dt;
  if (!ph.telegraph && humT <= 0) { humT = 0.5; bloop(110 + 110 * ph.u, 110 + 110 * ph.u, 0.5, 0.05); }

  if (!ph.telegraph) for (const k of contacts) {
    if (clock - (last.get(k.id) ?? -9) < COOLDOWN) continue;
    if (!beams.some(b => touches(b, k.x, k.y, k.r, width))) continue;
    last.set(k.id, clock); boings++; wobble = 0;
    bloop(520, 180, 0.12, 0.25); bloop(180, 640, 0.18, 0.25, 0.12);
    sparkle(k.x, k.y, 14, hue);
    rings.push({ x: k.x, y: k.y, age: 0 }); if (rings.length > MAX_RINGS) rings.shift();
  }
  for (const [id, at] of last) if (clock - at > 5) last.delete(id); // expire stale ids

  c.fillStyle = '#05060b'; c.fillRect(0, 0, W, H);
  c.strokeStyle = 'rgba(120,200,255,0.18)'; c.lineWidth = Math.max(1, UNIT * 0.003); c.beginPath();
  for (let x = 0; x <= W; x += UNIT / 6) { c.moveTo(x, 0); c.lineTo(x, H); }
  for (let y = 0; y <= H; y += UNIT / 6) { c.moveTo(0, y); c.lineTo(W, y); }
  c.stroke();
  drawContactGlow(c, contacts);

  wobble += dt;
  const wob = Math.max(0, 1 - wobble / WOBBLE);
  c.save(); c.lineCap = 'round';
  if (ph.telegraph) { // pulsing dashed outline of the lane the beam will start in
    c.setLineDash([UNIT * 0.04, UNIT * 0.03]); c.strokeStyle = `hsla(${hue},100%,70%,${0.5 + 0.4 * Math.sin(clock * 8)})`; c.lineWidth = width;
    for (const b of beamAt(ph.pattern, 0, W, H)) strokeBeam(c, b, 0, 0);
  } else {
    c.shadowColor = `hsl(${hue},100%,60%)`; c.shadowBlur = UNIT * 0.05;
    for (const b of beams) {
      c.strokeStyle = `hsl(${hue},100%,60%)`; c.lineWidth = width; strokeBeam(c, b, wob, wobble);
      c.strokeStyle = '#fff'; c.lineWidth = width * 0.3; strokeBeam(c, b, wob, wobble);
    }
  }
  c.restore();

  rings = rings.filter(r => (r.age += dt) < RING);
  for (const r of rings) {
    c.save(); c.globalAlpha = 1 - r.age / RING; c.strokeStyle = '#fff'; c.lineWidth = UNIT * 0.012;
    c.beginPath(); c.arc(r.x, r.y, UNIT * (0.06 + 0.1 * r.age / RING), 0, 6.2832); c.stroke(); c.restore();
  }
  sparks = sparks.filter(s => (s.age += dt) < 0.8);
  for (const s of sparks) {
    s.x += s.vx * dt; s.y += s.vy * dt;
    c.fillStyle = `hsla(${s.hue},100%,70%,${1 - s.age / 0.8})`; c.beginPath(); c.arc(s.x, s.y, UNIT * 0.012, 0, 6.2832); c.fill();
  }

  // star trail: one star per finished sweep, five to a round
  celebrate = Math.max(0, celebrate - dt);
  const filled = sweeps % 5, sz = UNIT * 0.035;
  for (let i = 0; i < 5; i++) {
    const x = W / 2 + (i - 2) * sz * 2.6, y = H - sz * 2, pulse = celebrate > 0 ? 1 + 0.3 * Math.sin(clock * 15) : 1;
    c.beginPath();
    for (let k = 0; k < 10; k++) { const rr = (k % 2 ? 0.45 : 1) * sz * pulse, a = -1.5708 + k * 0.6283; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    c.closePath(); c.lineWidth = UNIT * 0.006; c.strokeStyle = '#ffe14a';
    if (i < filled || celebrate > 0) { c.fillStyle = '#ffe14a'; c.fill(); }
    c.stroke();
  }
  (window as any).__laserSweep = { sweeps, boings, pattern: ph.pattern };
}

export const laserSweep: Game = {
  id: 'laser-sweep',
  title: 'Laser Sweep',
  icon,
  start() { clock = 0; sweeps = 0; boings = 0; wobble = Infinity; lastPattern = -1; lastTele = false; humT = 0; celebrate = 0; last = new Map(); sparks = []; rings = []; (window as any).__laserSweep = { sweeps: 0, boings: 0, pattern: 0 }; },
  stop() { sparks = []; rings = []; last = new Map(); },
  frame,
};
