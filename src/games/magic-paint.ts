import type { Game } from '../game';
import type { Contact } from '../tracking';
import { drawContactGlow } from '../tracking';
import { view } from '../settings';
import { crunch } from '../audio';
import { Dwell } from '../dwell';
import { buttonLayout, crackLines, interpolate, onButton, pushLeaf, SCENES, stepLeaf, type Leaf, type Scene, type Seg } from '../magic-paint-logic';
import icon from '../assets/magic-paint.webp';

const TRAIL_TAU = 4, FADE_STEP = 0.15, N_LEAVES = 40, MAX_CRACKS = 200, CRACK_LIFE = 20, CRACK_GAP = 0.15, MAX_STAMPS = 40;
type Crack = { segs: Seg[]; age: number };
type Track = { x: number; y: number; t: number; crackT: number };

let scene: Scene = 'paint', marks = 0, clock = 0, fadeAcc = 0;
let off: HTMLCanvasElement | null = null, octx: CanvasRenderingContext2D | null = null;
let leaves: Leaf[] = [], moved = new Set<Leaf>(), cracks: Crack[] = [], tracks = new Map<number, Track>();
let dwells: Dwell[] = [], lw = 0, lh = 0;
const LEAF_COLORS = ['#ff8a00', '#ff3b2f', '#ffd400', '#c8641e'];

function reset(s: Scene) {
  scene = s; marks = 0; cracks = []; leaves = []; moved = new Set(); tracks = new Map(); fadeAcc = 0;
  dwells = SCENES.map(() => new Dwell(1));
  lw = view.W; lh = view.H;
  if (s === 'paint') {
    off = off || document.createElement('canvas');
    off.width = Math.max(2, Math.round(view.W / 2)); off.height = Math.max(2, Math.round(view.H / 2));
    octx = off.getContext('2d');
  } else if (s === 'leaves') {
    const { W, H, UNIT } = view;
    for (let i = 0; i < N_LEAVES; i++) { // jittered grid, so leaves cover the Floor
      const x = W * (((i % 8) + 0.5 + (Math.random() - 0.5) * 0.7) / 8), y = H * (0.22 + 0.78 * (Math.floor(i / 8) + 0.5 + (Math.random() - 0.5) * 0.7) / 5);
      leaves.push({ x, y, vx: 0, vy: 0, rot: Math.random() * 6.28, spin: 0, r: UNIT * (0.045 + 0.02 * Math.random()), hx: x, hy: y, hue: i % LEAF_COLORS.length });
    }
  }
}

function drawLeaf(c: CanvasRenderingContext2D, l: Leaf) {
  c.save(); c.translate(l.x, l.y); c.rotate(l.rot);
  c.fillStyle = LEAF_COLORS[l.hue]; c.strokeStyle = '#fff3c8'; c.lineWidth = Math.max(2, l.r * 0.12);
  c.beginPath(); c.moveTo(0, -l.r); c.bezierCurveTo(l.r * 0.9, -l.r * 0.5, l.r * 0.9, l.r * 0.4, 0, l.r);
  c.bezierCurveTo(-l.r * 0.9, l.r * 0.4, -l.r * 0.9, -l.r * 0.5, 0, -l.r); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(0, -l.r * 0.8); c.lineTo(0, l.r * 1.25); c.stroke(); c.restore();
}

function drawButton(c: CanvasRenderingContext2D, i: number, b: { x: number; y: number; r: number }, on: boolean, p: number) {
  const { UNIT } = view, col = ['#ff4fd8', '#ff9a1f', '#39d5ff'][i];
  c.save(); c.shadowColor = col; c.shadowBlur = on ? UNIT * 0.06 : UNIT * 0.01;
  c.fillStyle = on ? col : '#0b0d18'; c.strokeStyle = col; c.lineWidth = UNIT * 0.012;
  c.beginPath(); c.arc(b.x, b.y, b.r, 0, 6.2832); c.fill(); c.stroke(); c.restore();
  c.save(); c.translate(b.x, b.y); c.fillStyle = on ? '#fff' : col; c.strokeStyle = '#fff'; c.lineWidth = UNIT * 0.006;
  const r = b.r * 0.55;
  if (i === 0) { c.beginPath(); c.moveTo(0, -r); c.bezierCurveTo(r, 0, r * 0.8, r, 0, r); c.bezierCurveTo(-r * 0.8, r, -r, 0, 0, -r); c.fill(); }
  else if (i === 1) { c.rotate(0.6); c.beginPath(); c.moveTo(0, -r); c.bezierCurveTo(r * 0.9, -r * 0.4, r * 0.9, r * 0.4, 0, r); c.bezierCurveTo(-r * 0.9, r * 0.4, -r * 0.9, -r * 0.4, 0, -r); c.fill(); }
  else { c.lineWidth = UNIT * 0.01; c.strokeStyle = on ? '#fff' : col; c.beginPath(); for (let k = 0; k < 3; k++) { const a = k * 1.0472; c.moveTo(Math.cos(a) * r, Math.sin(a) * r); c.lineTo(-Math.cos(a) * r, -Math.sin(a) * r); } c.stroke(); }
  c.restore();
  if (p > 0) { c.save(); c.strokeStyle = '#fff'; c.lineWidth = UNIT * 0.014; c.beginPath(); c.arc(b.x, b.y, b.r * 1.12, -1.5708, -1.5708 + 6.2832 * p); c.stroke(); c.restore(); }
}

function frame(c: CanvasRenderingContext2D, dt0: number, _t: number, contacts: Contact[]) {
  const dt = Math.min(dt0, 0.1), { W, H, UNIT } = view;
  if (W !== lw || H !== lh) reset(scene);
  clock += dt;
  const btns = buttonLayout(W, H);
  let next = -1;
  btns.forEach((b, i) => { if (dwells[i].update(dt, contacts.some(k => onButton(b, k))) && SCENES[i] !== scene) next = i; });
  if (next >= 0) reset(SCENES[next]);
  const free = contacts.filter(k => !btns.some(b => onButton(b, k))); // a Contact on a button only switches the scene

  c.fillStyle = scene === 'ice' ? '#6fd2ff' : scene === 'leaves' ? '#12301a' : '#05060b'; c.fillRect(0, 0, W, H);

  if (scene === 'paint' && octx && off) {
    fadeAcc += dt;
    // fade in steps: tiny per-frame alphas would stall on 8-bit rounding and leave ghosts
    if (fadeAcc >= FADE_STEP) { octx.globalCompositeOperation = 'destination-out'; octx.fillStyle = `rgba(0,0,0,${1 - Math.exp(-fadeAcc / TRAIL_TAU)})`; octx.fillRect(0, 0, off.width, off.height); octx.globalCompositeOperation = 'source-over'; fadeAcc = 0; }
    for (const k of free) {
      const tr = tracks.get(k.id), r = Math.max(k.r, UNIT * 0.05) / 2;
      const pts = tr && clock - tr.t < 0.3 ? interpolate({ x: tr.x / 2, y: tr.y / 2 }, { x: k.x / 2, y: k.y / 2 }, r * 0.5) : [{ x: k.x / 2, y: k.y / 2 }];
      const step = Math.ceil(pts.length / MAX_STAMPS); // cap stamps per Contact per frame
      for (let i = step - 1; i < pts.length; i += step) {
        const hue = (k.id * 67 + clock * 40 + i * 2) % 360, g = octx.createRadialGradient(pts[i].x, pts[i].y, 0, pts[i].x, pts[i].y, r);
        g.addColorStop(0, `hsla(${hue},100%,60%,0.55)`); g.addColorStop(1, `hsla(${hue},100%,60%,0)`);
        octx.fillStyle = g; octx.beginPath(); octx.arc(pts[i].x, pts[i].y, r, 0, 6.2832); octx.fill(); marks++;
      }
    }
    c.drawImage(off, 0, 0, W, H);
  } else if (scene === 'leaves') {
    leaves.forEach((l, i) => {
      for (const k of free) {
        const tr = tracks.get(k.id), speed = tr && clock > tr.t ? Math.hypot(k.x - tr.x, k.y - tr.y) / (clock - tr.t) : 0;
        if (pushLeaf(l, { x: k.x, y: k.y, r: Math.max(k.r, UNIT * 0.05) }, speed) && !moved.has(l)) { moved.add(l); marks++; }
      }
      stepLeaf(l, dt, i);
      l.x = Math.min(W, Math.max(0, l.x)); l.y = Math.min(H, Math.max(0, l.y));
      drawLeaf(c, l);
    });
  } else if (scene === 'ice') {
    for (const k of free) {
      const tr = tracks.get(k.id);
      // a new spot (or a long rest) and at most every CRACK_GAP seconds per Contact
      if (!tr || (clock - tr.crackT >= CRACK_GAP && (Math.hypot(k.x - tr.x, k.y - tr.y) > UNIT * 0.02 || clock - tr.crackT > 1))) {
        cracks.push({ segs: crackLines(k.x, k.y, Math.random, 0.15 * UNIT), age: 0 });
        if (cracks.length > MAX_CRACKS) cracks.shift();
        marks++; crunch(0.25);
        if (tr) tr.crackT = clock; else tracks.set(k.id, { x: k.x, y: k.y, t: clock, crackT: clock });
      }
    }
    cracks = cracks.filter(cr => (cr.age += dt) < CRACK_LIFE);
    c.save(); c.lineCap = 'round'; c.strokeStyle = '#fff'; c.lineWidth = Math.max(2, UNIT * 0.004);
    for (const cr of cracks) { c.globalAlpha = Math.min(1, (CRACK_LIFE - cr.age) / 5); c.beginPath(); for (const s of cr.segs) { c.moveTo(s[0], s[1]); c.lineTo(s[2], s[3]); } c.stroke(); }
    c.restore();
  }

  // remember positions for speed and interpolation; expire stale ids
  for (const k of contacts) {
    const tr = tracks.get(k.id);
    if (tr) { tr.x = k.x; tr.y = k.y; tr.t = clock; } else tracks.set(k.id, { x: k.x, y: k.y, t: clock, crackT: -1 });
  }
  for (const [id, tr] of tracks) if (clock - tr.t > 2) tracks.delete(id);

  drawContactGlow(c, contacts);
  btns.forEach((b, i) => drawButton(c, i, b, SCENES[i] === scene, dwells[i].progress));
  (window as any).__magicPaint = { scene, marks, buttons: btns.map(b => ({ scene: b.scene, x: b.x, y: b.y, r: b.r })) };
}

export const magicPaint: Game = {
  id: 'magic-paint',
  title: 'Magic Paint',
  icon,
  start() { clock = 0; reset('paint'); },
  stop() { off = null; octx = null; leaves = []; cracks = []; tracks = new Map(); moved = new Set(); (window as any).__magicPaint = undefined; },
  frame,
};
