import type { Game } from '../game';
import type { Contact } from '../tracking';
import { drawContactGlow } from '../tracking';
import { view } from '../settings';
import { bloop } from '../audio';
import { addPoint, FLOWERS, hit, nextSpawn, padLayout, type Kind, type Pad } from '../whack-a-frog-logic';
import icon from '../assets/whack-a-frog.webp';

const STAY = 3, RISE = 0.3, SINK = 0.4, SPLASH = 0.6, GIGGLE = 0.6, COOLDOWN = 0.5, MAX_SPARKS = 60;
type Creature = { pad: number; kind: Kind; age: number; hp: number; cd: number; splash: number; giggle: number; popped: boolean };
type Spark = { x: number; y: number; vx: number; vy: number; age: number; hue: number };
type Ripple = { x: number; y: number; r: number; age: number };

let pads: Pad[] = [], gw = 0, gh = 0;
let creatures: Creature[] = [], sparks: Spark[] = [], ripples: Ripple[] = [];
let spawner = { timer: 0.5, busy: [] as number[] };
let flowers = 0, splashes = 0, giggles = 0, celebrate = 0;
let state: { splashes: number; giggles: number; alive: number; pads: { x: number; y: number }[]; creatures: { x: number; y: number; kind: Kind }[] };

function layout() { pads = padLayout(view.W, view.H); gw = view.W; gh = view.H; }

function burst(x: number, y: number, n: number, speed: number, hue: number) {
  for (let i = 0; i < n && sparks.length < MAX_SPARKS; i++) {
    const a = Math.random() * 6.2832, v = speed * (0.4 + Math.random());
    sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.3, age: 0, hue });
  }
}

const ease = (k: number) => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
// 0 hidden, 1 fully up.
const lift = (c: Creature) => c.splash > 0 ? 1 : Math.min(ease(c.age / RISE), ease((STAY - c.age) / SINK));

function drawCreature(g: CanvasRenderingContext2D, c: Creature, p: Pad, t: number) {
  const s = lift(c); if (s <= 0.01) return;
  const R = p.r * 0.8 * s, wob = c.giggle > 0 ? Math.sin(c.giggle * 40) * 0.25 : 0;
  const x = p.x, y = p.y - p.r * 0.15 * s + Math.sin(t * 4 + c.pad) * p.r * 0.04 - (c.splash > 0 ? Math.sin(c.splash / SPLASH * 3.14) * p.r * 0.5 : 0);
  g.save(); g.translate(x, y); g.rotate(wob); g.lineWidth = Math.max(3, R * 0.07); g.strokeStyle = '#ffffff';
  const body = c.kind === 'frog' ? '#46ff3a' : c.kind === 'turtle' ? '#ffd93a' : '#ff5a4a';
  g.fillStyle = body;
  const eye = (ex: number, ey: number, er: number) => {
    g.fillStyle = '#fff'; g.beginPath(); g.arc(ex, ey, er, 0, 6.2832); g.fill(); g.stroke();
    g.fillStyle = '#10204a'; g.beginPath(); g.arc(ex, ey + er * 0.1, er * 0.45, 0, 6.2832); g.fill();
  };
  const smile = (w: number, y0: number) => { g.strokeStyle = '#10204a'; g.beginPath(); g.arc(0, y0, w, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); g.strokeStyle = '#fff'; };
  if (c.kind === 'frog') {
    g.fillStyle = body; g.beginPath(); g.ellipse(0, 0, R * 0.95, R * 0.8, 0, 0, 6.2832); g.fill(); g.stroke();
    eye(-R * 0.5, -R * 0.65, R * 0.3); eye(R * 0.5, -R * 0.65, R * 0.3); smile(R * 0.45, -R * 0.1);
    g.fillStyle = '#ff9ec8'; g.beginPath(); g.arc(-R * 0.65, R * 0.1, R * 0.12, 0, 6.2832); g.arc(R * 0.65, R * 0.1, R * 0.12, 0, 6.2832); g.fill();
  } else if (c.kind === 'turtle') {
    g.fillStyle = '#ff9d2e'; g.beginPath(); g.arc(0, 0, R, Math.PI, 0); g.closePath(); g.fill(); g.stroke(); // shell
    g.strokeStyle = '#fff3b0'; g.beginPath(); g.moveTo(-R * 0.5, 0); g.lineTo(-R * 0.3, -R * 0.7); g.moveTo(R * 0.5, 0); g.lineTo(R * 0.3, -R * 0.7); g.stroke();
    if (c.hp <= 1 && c.splash <= 0) { g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(0, -R); g.lineTo(R * 0.12, -R * 0.7); g.lineTo(-R * 0.1, -R * 0.5); g.lineTo(R * 0.1, -R * 0.3); g.stroke(); } // cracked
    g.strokeStyle = '#fff'; g.fillStyle = body; g.beginPath(); g.arc(0, R * 0.05, R * 0.38, 0, 6.2832); g.fill(); g.stroke(); // head
    eye(-R * 0.15, 0, R * 0.12); eye(R * 0.15, 0, R * 0.12); if (c.splash > 0) smile(R * 0.2, R * 0.08);
  } else {
    g.fillStyle = body; g.beginPath(); g.ellipse(0, 0, R * 0.9, R * 0.6, 0, 0, 6.2832); g.fill(); g.stroke();
    for (const sd of [-1, 1]) { g.beginPath(); g.arc(sd * R * 0.95, -R * 0.45, R * 0.3, 0, 6.2832); g.fill(); g.stroke(); }
    eye(-R * 0.3, -R * 0.55, R * 0.2); eye(R * 0.3, -R * 0.55, R * 0.2); smile(R * 0.3, -R * 0.05);
  }
  g.restore();
}

function drawFlower(g: CanvasRenderingContext2D, x: number, y: number, r: number, hue: number) {
  g.fillStyle = `hsl(${hue},100%,70%)`; g.strokeStyle = '#fff'; g.lineWidth = Math.max(2, r * 0.12);
  for (let i = 0; i < 5; i++) { const a = i * 1.2566; g.beginPath(); g.arc(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.45, 0, 6.2832); g.fill(); g.stroke(); }
  g.fillStyle = '#ffee33'; g.beginPath(); g.arc(x, y, r * 0.4, 0, 6.2832); g.fill();
}

function frame(c: CanvasRenderingContext2D, dt: number, t: number, contacts: Contact[]) {
  if (view.W !== gw || view.H !== gh) layout();
  dt = Math.min(dt, 0.1);
  let snd = 0;

  // water
  const bg = c.createLinearGradient(0, 0, 0, view.H); bg.addColorStop(0, '#19d4ff'); bg.addColorStop(1, '#1b8cff');
  c.fillStyle = bg; c.fillRect(0, 0, view.W, view.H);
  drawContactGlow(c, contacts);

  // spawn
  spawner.busy = creatures.map(k => k.pad);
  const sp = nextSpawn(spawner, dt, Math.random);
  if (sp) creatures.push({ pad: sp.pad, kind: sp.kind, age: 0, hp: sp.kind === 'turtle' ? 2 : 1, cd: 0, splash: 0, giggle: 0, popped: false });

  // pads, then creatures
  for (let i = 0; i < pads.length; i++) {
    const p = pads[i];
    c.fillStyle = '#39e05a'; c.strokeStyle = '#d9ffd0'; c.lineWidth = Math.max(3, p.r * 0.08);
    c.beginPath(); c.ellipse(p.x, p.y + p.r * 0.1, p.r, p.r * 0.85, 0, 0.35, 6.2832); c.lineTo(p.x, p.y + p.r * 0.1); c.closePath(); c.fill(); c.stroke();
  }
  for (const k of creatures) {
    k.age += dt; k.cd -= dt;
    k.splash = Math.max(0, k.splash - dt); k.giggle = Math.max(0, k.giggle - dt);
    const p = pads[k.pad];
    if (k.cd <= 0 && k.splash <= 0 && lift(k) > 0.4 && contacts.some(q => hit(p, q))) {
      k.cd = COOLDOWN;
      if (k.kind === 'crab') {
        k.giggle = GIGGLE; giggles++;
        if (snd < 8) { snd += 3; for (let n = 0; n < 3; n++) bloop(500 * 1.26 ** n, 520 * 1.26 ** n, 0.1, 0.25, n * 0.09); }
        burst(p.x, p.y, 4, p.r, 330);
      } else if (--k.hp <= 0) {
        k.splash = SPLASH; k.popped = true; splashes++; ripples.push({ x: p.x, y: p.y, r: p.r, age: 0 });
        burst(p.x, p.y, 12, p.r * 2, 190); burst(p.x, p.y, 4, p.r * 2, 50);
        if (snd < 8) { snd += 2; bloop(220, 520, 0.12, 0.4); bloop(520, 300, 0.12, 0.35, 0.12); }
        const r = addPoint(flowers); flowers = r.n;
        if (r.celebrate) {
          celebrate = 2;
          for (let n = 0; n < 5; n++) if (snd++ < 8) bloop(523 * 1.26 ** n, 540 * 1.26 ** n, 0.2, 0.3, n * 0.12);
        }
      } else { burst(p.x, p.y, 5, p.r, 50); if (snd++ < 8) bloop(200, 260, 0.1, 0.3); } // turtle's shell cracks
    }
    drawCreature(c, k, p, t);
  }
  creatures = creatures.filter(k => k.splash > 0 || (!k.popped && k.age < STAY));

  // ripples
  ripples = ripples.filter(r => (r.age += dt) < 0.8);
  for (const r of ripples) {
    const R0 = r.r;
    c.strokeStyle = `rgba(255,255,255,${0.9 * (1 - r.age / 0.8)})`; c.lineWidth = Math.max(3, R0 * 0.08);
    c.beginPath(); c.arc(r.x, r.y, R0 * (1 + r.age * 1.5), 0, 6.2832); c.stroke();
  }

  // sparkles
  sparks = sparks.filter(s => (s.age += dt) < 0.8);
  const U = view.UNIT;
  for (const s of sparks) {
    s.x += s.vx * dt; s.y += s.vy * dt; s.vy += U * 0.5 * dt;
    c.fillStyle = `hsla(${s.hue},100%,75%,${1 - s.age / 0.8})`; c.beginPath(); c.arc(s.x, s.y, U * 0.014, 0, 6.2832); c.fill();
  }

  // flower row, one per point
  const fr = Math.min(U * 0.05, view.W / (FLOWERS * 2.4)), fy = view.H * 0.93, fx0 = view.W / 2 - (FLOWERS - 1) * fr * 1.1;
  for (let i = 0; i < flowers; i++) drawFlower(c, fx0 + i * fr * 2.2, fy, fr * (celebrate > 0 ? 1 + 0.15 * Math.sin(t * 12 + i) : 1), (i * 36) % 360);
  if (celebrate > 0) { celebrate -= dt; burst(Math.random() * view.W, Math.random() * view.H * 0.8, 3, U * 0.4, Math.random() * 360); }

  state.splashes = splashes; state.giggles = giggles; state.alive = creatures.length;
  state.pads = pads.map(p => ({ x: p.x, y: p.y })); state.creatures = creatures.map(k => ({ x: pads[k.pad].x, y: pads[k.pad].y, kind: k.kind }));
}

export const whackAFrog: Game = {
  id: 'whack-a-frog',
  title: 'Whack-a-Frog',
  icon,
  start() {
    layout(); creatures = []; sparks = []; ripples = []; spawner = { timer: 0.5, busy: [] };
    flowers = 0; splashes = 0; giggles = 0; celebrate = 0;
    state = { splashes: 0, giggles: 0, alive: 0, pads: [], creatures: [] };
    (window as any).__whackAFrog = state;
  },
  stop() { creatures = []; sparks = []; ripples = []; delete (window as any).__whackAFrog; },
  frame,
};
