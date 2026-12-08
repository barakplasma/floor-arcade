import type { Game } from '../game';
import type { Contact } from '../tracking';
import { drawContactGlow } from '../tracking';
import { view } from '../settings';
import { bloop } from '../audio';
import { bubbleGrid, noteFreq } from '../pure';
import icon from '../assets/bubble-pop-it.webp';

const HUES = [320, 190, 50, 130, 270, 20]; // soft pastel hues
const REFILL_AFTER = 1.2, GROW = 0.6, POPPABLE = 0.6, MAX_NOTES = 6, LIFE = 0.5;

type Bubble = { col: number; row: number; hue: number; phase: number; since: number }; // since: seconds since popped, Infinity = whole
type Particle = { x: number; y: number; vx: number; vy: number; age: number; hue: number };
let grid = bubbleGrid(1, 1), gw = 0, gh = 0;
let bubbles: Bubble[] = [];
let particles: Particle[] = [];

function layout() {
  grid = bubbleGrid(view.W, view.H); gw = view.W; gh = view.H;
  bubbles = [];
  for (let r = 0; r < grid.rows; r++) for (let c = 0; c < grid.cols; c++)
    bubbles.push({ col: c, row: r, hue: HUES[(c + r) % HUES.length], phase: Math.random() * 6.28, since: Infinity });
}

// 0 while waiting to refill, then eases from 0 to 1 over GROW seconds.
const scaleOf = (b: Bubble) => {
  const k = Math.min(1, Math.max(0, (b.since - REFILL_AFTER) / GROW));
  return k * k * (3 - 2 * k);
};

function frame(c: CanvasRenderingContext2D, dt: number, t: number, contacts: Contact[]) {
  if (view.W !== gw || view.H !== gh) layout();
  c.fillStyle = '#05060b'; c.fillRect(0, 0, view.W, view.H);
  drawContactGlow(c, contacts);

  const R = grid.d / 2;
  let notes = 0;
  for (const b of bubbles) {
    if (b.since !== Infinity) b.since += dt;
    if (b.since >= REFILL_AFTER + GROW) b.since = Infinity;
    const s = b.since === Infinity ? 1 : scaleOf(b);
    const x = (b.col + 0.5) * grid.cw, y = (b.row + 0.5) * grid.ch + Math.sin(t * 0.8 + b.phase) * R * 0.06;
    if (s >= POPPABLE && contacts.some(k => Math.hypot(k.x - x, k.y - y) < k.r + R * s)) {
      b.since = 0;
      for (let i = 0; i < 12; i++) {
        const a = Math.random() * 6.28, v = R * (0.8 + Math.random() * 1.6);
        particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, hue: b.hue });
      }
      if (notes++ < MAX_NOTES) { const f = noteFreq(b.col, grid.cols); bloop(f, f * 0.98, 0.5, 0.3); }
      continue;
    }
    if (s <= 0) continue;
    const r = R * s, hl = `hsla(${b.hue},100%,90%,`;
    const g = c.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.05, x, y, r);
    g.addColorStop(0, hl + '0.9)'); g.addColorStop(0.35, `hsla(${b.hue},90%,75%,0.55)`); g.addColorStop(1, `hsla(${b.hue},90%,65%,0.55)`);
    c.save(); c.shadowColor = `hsla(${b.hue},100%,70%,0.8)`; c.shadowBlur = r * 0.5;
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill(); c.restore();
    c.strokeStyle = hl + '0.9)'; c.lineWidth = Math.max(2, r * 0.06); c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.stroke();
  }

  particles = particles.filter(p => (p.age += dt) < LIFE);
  for (const p of particles) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    c.fillStyle = `hsla(${p.hue},100%,80%,${0.8 * (1 - p.age / LIFE)})`;
    c.beginPath(); c.arc(p.x, p.y, R * 0.07, 0, 6.2832); c.fill();
  }
}

export const bubblePopIt: Game = {
  id: 'bubble-pop-it',
  title: 'Bubble Pop-It',
  icon,
  start() { layout(); particles = []; },
  stop() { particles = []; },
  frame,
};
