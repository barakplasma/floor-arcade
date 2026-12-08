import type { Game } from '../game';
import type { Contact } from '../tracking';
import { drawContactGlow } from '../tracking';
import { view } from '../settings';
import { bloop } from '../audio';
import { stepBall, kick, goalAt, GOAL_DEPTH, type Ball } from '../toddler-soccer-logic';
import { drawEmoji } from '../emoji';
import icon from '../assets/toddler-soccer.webp';

type Confetti = { x: number; y: number; vx: number; vy: number; age: number; hue: number };
const MAX_CONFETTI = 60, LIFE = 1.2, RESPAWN = 1, STUCK_AFTER = 3, PANELS = [0, 50, 200, 130, 320, 270];
declare global { interface Window { __toddlerSoccer?: { goals: number; ballX: number; ballY: number } } }

let ball: Ball, goals = 0, stars = 0, goalTimer = 0, litGoal: 'top' | 'bottom' | null = null, stuck = 0, pop = 0;
let confetti: Confetti[] = [], prev = new Map<number, { x: number; y: number; at: number }>(), now = 0, gw = 0, gh = 0;

function respawn() {
  ball = { x: view.W / 2, y: view.H / 2, vx: 0, vy: 0, r: 0.09 * view.UNIT, spin: 0 };
  goalTimer = 0; litGoal = null; stuck = 0; pop = 0.4; gw = view.W; gh = view.H;
  bloop(300, 700, 0.15, 0.25);
}

function burst(n: number) {
  for (let i = 0; i < n && confetti.length < MAX_CONFETTI; i++) {
    const a = Math.random() * 6.28, v = view.UNIT * (0.2 + Math.random() * 0.6);
    confetti.push({ x: ball.x, y: ball.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, hue: Math.random() * 360 });
  }
}

function frame(c: CanvasRenderingContext2D, dt: number, t: number, contacts: Contact[]) {
  const { W, H, UNIT: U } = view;
  if (W !== gw || H !== gh) { // resize: keep the ball in the same relative place
    if (ball && gw && gh) { ball.x *= W / gw; ball.y *= H / gh; ball.r = 0.09 * U; gw = W; gh = H; } else respawn();
  }
  dt = Math.min(dt, 0.1); now += dt;

  if (goalTimer > 0) {
    goalTimer -= dt; ball.vx *= 0.9; ball.vy *= 0.9; stepBall(ball, dt, W, H);
    if (goalTimer <= 0) respawn();
  } else {
    let kicked = 0;
    for (const k of contacts) {
      const p = prev.get(k.id);
      if (kick(ball, k, p, p ? now - p.at : 0, k.strike, U) && kicked++ === 0) bloop(220, 330, 0.12, 0.2);
    }
    for (const k of contacts) prev.set(k.id, { x: k.x, y: k.y, at: now });
    for (const [id, p] of prev) if (now - p.at > 0.5) prev.delete(id);
    stepBall(ball, dt, W, H);
    // a slow ball in an edge pocket floats back toward the centre after a while
    const edge = ball.x < ball.r * 1.5 || ball.x > W - ball.r * 1.5 || ball.y < ball.r * 1.5 || ball.y > H - ball.r * 1.5;
    stuck = edge && Math.hypot(ball.vx, ball.vy) < 0.05 * U ? stuck + dt : 0;
    if (stuck > STUCK_AFTER) {
      const dx = W / 2 - ball.x, dy = H / 2 - ball.y, d = Math.hypot(dx, dy) || 1;
      ball.vx = dx / d * 0.12 * U; ball.vy = dy / d * 0.12 * U;
    }
    const g = goalAt(ball, W, H);
    if (g) {
      goals++; stars++; litGoal = g; goalTimer = RESPAWN;
      const big = stars >= 5; if (big) stars = 0;
      burst(big ? 60 : 40);
      bloop(900, 1000, 0.12, 0.35); bloop(1200, 1400, 0.25, 0.35, 0.13); // whistle: two quick rising tones
      if (big) { bloop(500, 1000, 0.5, 0.3, 0.3); bloop(700, 1400, 0.5, 0.3, 0.5); }
    }
  }
  pop = Math.max(0, pop - dt);
  window.__toddlerSoccer = { goals, ballX: ball.x, ballY: ball.y };

  // pitch: bright saturated green with bold white lines
  c.fillStyle = '#12c24a'; c.fillRect(0, 0, W, H);
  c.fillStyle = 'rgba(255,255,255,0.1)';
  for (let i = 0; i < 8; i += 2) c.fillRect(0, i * H / 8, W, H / 8);
  const lw = 0.012 * U;
  c.strokeStyle = '#fff'; c.lineWidth = lw;
  c.strokeRect(lw, lw, W - 2 * lw, H - 2 * lw);
  c.beginPath(); c.moveTo(0, H / 2); c.lineTo(W, H / 2); c.stroke();
  c.beginPath(); c.arc(W / 2, H / 2, 0.2 * U, 0, 6.2832); c.stroke();
  // goals: wide glowing mouths in the middle half of the top and bottom edges
  const d = GOAL_DEPTH * U;
  for (const side of ['top', 'bottom'] as const) {
    const y = side === 'top' ? 0 : H - d, lit = litGoal === side, flash = lit && Math.floor(t * 8) % 2 === 0;
    c.save(); c.shadowColor = lit ? '#ffe600' : '#fff'; c.shadowBlur = d * (flash ? 1.4 : 0.6);
    c.fillStyle = flash ? '#fff7a8' : lit ? '#ffe600' : '#fffbe0'; c.fillRect(W * 0.25, y, W * 0.5, d); c.restore();
    c.strokeStyle = '#ff2d95'; c.lineWidth = lw * 1.5; c.strokeRect(W * 0.25, y, W * 0.5, d);
    for (const gx of [0.4, 0.5, 0.6]) drawEmoji(c, '🥅', W * gx, y + d / 2, d * 0.9);
  }
  drawContactGlow(c, contacts);

  // ball: spinning panels, bold outline
  const sc = 1 + pop * 0.6;
  c.save(); c.translate(ball.x, ball.y); c.rotate(ball.spin); c.scale(sc, sc);
  c.shadowColor = 'rgba(0,0,0,0.3)'; c.shadowBlur = ball.r * 0.3;
  for (let i = 0; i < PANELS.length; i++) {
    c.fillStyle = `hsl(${PANELS[i]},${i ? 100 : 0}%,${i ? 55 : 98}%)`;
    c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, ball.r, i * 1.0472, (i + 1) * 1.0472); c.closePath(); c.fill();
  }
  c.shadowBlur = 0; c.strokeStyle = '#fff'; c.lineWidth = ball.r * 0.12; c.beginPath(); c.arc(0, 0, ball.r, 0, 6.2832); c.stroke();
  c.strokeStyle = '#ff2d95'; c.lineWidth = ball.r * 0.05; c.stroke();
  c.restore();
  c.save(); c.translate(ball.x, ball.y); c.rotate(ball.spin); c.scale(sc, sc); drawEmoji(c, '⚽', 0, 0, ball.r * 1.7); c.restore();

  // star row: fills with each goal
  const sr = 0.025 * U;
  for (let i = 0; i < 5; i++) {
    const x = W / 2 + (i - 2) * sr * 2.6, y = H / 2 - 0.3 * U;
    c.fillStyle = i < stars ? '#ffe600' : 'rgba(255,255,255,0.35)'; c.strokeStyle = '#fff'; c.lineWidth = lw * 0.6;
    c.beginPath();
    for (let j = 0; j < 10; j++) { const rr = j % 2 ? sr * 0.45 : sr, a = j * 0.6283 - 1.5708; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    c.closePath(); c.fill(); c.stroke();
  }

  confetti = confetti.filter(p => (p.age += dt) < LIFE);
  for (const p of confetti) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 0.5 * U * dt;
    c.fillStyle = `hsla(${p.hue},100%,60%,${1 - p.age / LIFE})`; c.fillRect(p.x, p.y, 0.02 * U, 0.012 * U);
  }
}

export const toddlerSoccer: Game = {
  id: 'toddler-soccer',
  title: 'Toddler Soccer',
  icon,
  start() { goals = 0; stars = 0; confetti = []; prev = new Map(); now = 0; gw = 0; gh = 0; respawn(); },
  stop() { confetti = []; prev = new Map(); window.__toddlerSoccer = undefined; },
  frame,
};
