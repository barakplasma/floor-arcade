import type { Game } from '../game';
import type { Contact } from '../tracking';
import { drawContactGlow } from '../tracking';
import { S, ctx, view, $ } from '../settings';
import { bloop, note } from '../audio';
import { themeOf, makePad, padStep, makeChest, chestState, type Pad, type Theme } from '../aquarium-logic';
import icon from '../assets/aquarium.webp';

const rand = (a: number, b: number) => a + Math.random() * (b - a);

// ---------- Sound ----------
function splashSound(vol = 1) {
  bloop(520, 150, 0.35, 0.35 * vol);
  for (let i = 0; i < 4; i++) bloop(700 + Math.random() * 700, 1400 + Math.random() * 600, 0.08, 0.12 * vol, 0.08 + i * 0.06 + Math.random() * 0.04);
}
function nibbleSound() { bloop(900 + Math.random() * 400, 1600, 0.07, 0.06); }

// ---------- Fish (koi seen from above, like looking into a pond) ----------
// spots: [colour, how many patches, patch size]
type Koi = { base: string; fin: string; spots: [string, number, number][]; metal?: boolean; tancho?: boolean };
const KOI: Koi[] = [
  { base: '#f4efe4', fin: 'rgba(255,250,242,0.42)', spots: [['#d9361a', 4, 0.55]] },                       // kohaku
  { base: '#f4efe4', fin: 'rgba(255,250,242,0.42)', spots: [['#d63a1c', 3, 0.5], ['#141414', 4, 0.22]] },  // sanke
  { base: '#19191b', fin: 'rgba(30,30,34,0.5)', spots: [['#d4401e', 3, 0.55], ['#f1ece2', 2, 0.4]] },     // showa
  { base: '#f2b42a', fin: 'rgba(255,214,120,0.45)', spots: [], metal: true },                               // ogon
  { base: '#e6e4da', fin: 'rgba(250,250,245,0.42)', spots: [], metal: true },                               // platinum
  { base: '#f4efe4', fin: 'rgba(255,250,242,0.42)', spots: [], tancho: true },                              // tancho
  { base: '#e8691a', fin: 'rgba(255,165,95,0.45)', spots: [['#f6e7d2', 2, 0.4]] },                          // orange
  { base: '#f5c42a', fin: 'rgba(255,224,130,0.45)', spots: [], metal: true },                               // yamabuki
];
// body half-width along the spine, nose (0) to tail base (1)
const PROFILE = [[0, 0.5], [0.04, 0.74], [0.1, 0.9], [0.22, 1], [0.38, 0.95], [0.55, 0.76], [0.72, 0.5], [0.88, 0.3], [1, 0.2]];
function widthAt(t: number) {
  for (let i = 1; i < PROFILE.length; i++) if (t <= PROFILE[i][0]) {
    const [s0, w0] = PROFILE[i - 1], [s1, w1] = PROFILE[i], k = (t - s0) / (s1 - s0);
    return w0 + (w1 - w0) * k * k * (3 - 2 * k);
  }
  return 0.2;
}
const SPINE_N = 18;
const rot = (x: number, y: number, a: number) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

// Fine scale texture, filled over each body
const scaleTile = document.createElement('canvas'); scaleTile.width = 14; scaleTile.height = 12;
{
  const g = scaleTile.getContext('2d')!;
  g.strokeStyle = 'rgba(0,0,0,0.16)'; g.lineWidth = 1;
  for (const [x, y] of [[0, 0], [14, 0], [7, 6], [0, 12], [14, 12]]) { g.beginPath(); g.arc(x, y, 7, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); }
  g.strokeStyle = 'rgba(255,255,255,0.13)';
  for (const [x, y] of [[0, 1], [14, 1], [7, 7], [0, 13], [14, 13]]) { g.beginPath(); g.arc(x, y, 5, 0.3 * Math.PI, 0.7 * Math.PI); g.stroke(); }
}
const scalePattern = ctx.createPattern(scaleTile, 'repeat')!;


class Fish {
  x: number; y: number; vx: number; vy: number; heading: number; wander: number; len: number; cruise: number;
  koi: Koi; girth: number; tailLen: number; z: number; swim: number; curv: number;
  patches: { color: string; blobs: { s: number; t: number; r: number }[] }[];
  phase: number; scared: number; excite: number; nibbleCd: number;
  kind: string; color: string; fade = 0; lure = 0;
  constructor() {
    const th = themeOf(S.aquariumTheme);
    this.kind = th.kinds[Math.floor(Math.random() * th.kinds.length)];
    this.color = th.colors.length ? th.colors[Math.floor(Math.random() * th.colors.length)] : '#fff';
    this.x = rand(0.15, 0.85) * view.W; this.y = rand(0.15, 0.85) * view.H;
    const a = rand(0, Math.PI * 2);
    this.vx = Math.cos(a); this.vy = Math.sin(a);
    this.heading = a; this.wander = a;
    this.len = rand(0.8, 1.25);         // relative body length
    this.cruise = rand(0.8, 1.2);       // relative cruise speed
    this.koi = KOI[Math.floor(Math.random() * KOI.length)];
    this.girth = rand(0.9, 1.12); this.tailLen = rand(0.9, 1.25);
    this.z = rand(0.2, 1);              // how far above the floor (shadow offset)
    this.swim = 0; this.curv = 0;
    this.patches = [];
    for (const [color, n, size] of this.koi.spots) for (let i = 0; i < n; i++) {
      const cs = rand(0.12, 0.85), ct = rand(-0.7, 0.7), blobs: { s: number; t: number; r: number }[] = [];
      for (let b = 0; b < 3; b++) blobs.push({ s: cs + rand(-0.07, 0.07), t: ct + rand(-0.45, 0.45), r: size * rand(0.09, 0.15) });
      this.patches.push({ color, blobs });
    }
    if (this.koi.tancho) this.patches.push({ color: '#d9361a', blobs: [{ s: 0.1, t: 0, r: 0.075 }] });
    this.phase = rand(0, 10); this.scared = 0; this.excite = 0; this.nibbleCd = rand(0, 2);
  }
  get L() { return view.UNIT * 0.17 * this.len * S.fishSize; }
  update(dt: number, hands: Contact[], fish: Fish[]) {
    const L = this.L, base = view.UNIT * 0.12 * this.cruise * S.speed;
    let ax = 0, ay = 0;
    this.fade = Math.min(1, this.fade + dt * 1.2); this.lure = Math.max(0, this.lure - dt);

    // Wander
    this.wander += rand(-1, 1) * 2.2 * dt;
    let desiredX = Math.cos(this.wander) * base, desiredY = Math.sin(this.wander) * base;
    let target: Contact | null = null;

    // Hands: swim toward the nearest one within reach
    if (this.scared <= 0) {
      let best = Infinity;
      for (const h of hands) {
        const d = Math.hypot(h.x - this.x, h.y - this.y);
        if (d < S.reach * view.UNIT && d < best) { best = d; target = h; }
      }
    }
    if (target) {
      const dx = target.x - this.x, dy = target.y - this.y, d = Math.hypot(dx, dy) || 1;
      const orbit = Math.max(target.r * 0.9, L * 0.6);
      this.excite = Math.min(1, this.excite + dt * 2);
      if (d > orbit) {
        const sp = base * (1.4 + 0.8 * Math.min(1, d / (S.reach * view.UNIT)));
        desiredX = dx / d * sp; desiredY = dy / d * sp;
      } else {
        // Circle the hand and "nibble"
        const dir = (this.phase % 2 < 1) ? 1 : -1;
        desiredX = (-dy / d * dir - dx / d * 0.4) * base;
        desiredY = (dx / d * dir - dy / d * 0.4) * base;
        this.nibbleCd -= dt;
        if (this.nibbleCd <= 0) { this.nibbleCd = rand(1.2, 3); nibbleSound(); spawnBubbles(this.x, this.y, 2, 0.4); }
      }
      this.wander = Math.atan2(desiredY, desiredX);
    } else {
      this.excite = Math.max(0, this.excite - dt);
    }

    if (this.scared > 0) {
      this.scared -= dt;
      desiredX = Math.cos(this.wander) * base * 3.2; desiredY = Math.sin(this.wander) * base * 3.2;
    }

    const steer = this.scared > 0 ? 3 : 1.8;
    ax += (desiredX - this.vx) * steer; ay += (desiredY - this.vy) * steer;

    // Keep some space from other fish
    for (const o of fish) {
      if (o === this) continue;
      const dx = this.x - o.x, dy = this.y - o.y, d = Math.hypot(dx, dy), min = (L + o.L) * 0.32;
      if (d < min) {
        if (d < 0.01) { ax += rand(-1, 1) * base; ay += rand(-1, 1) * base; continue; }
        const f = (min - d) / min * base * 6; ax += dx / d * f; ay += dy / d * f;
      }
    }

    // Soft walls
    const m = view.UNIT * 0.08, k = base * 0.08;
    if (this.x < m) ax += (m - this.x) * k; if (this.x > view.W - m) ax -= (this.x - (view.W - m)) * k;
    if (this.y < m) ay += (m - this.y) * k; if (this.y > view.H - m) ay -= (this.y - (view.H - m)) * k;
    if (this.x < m || this.x > view.W - m || this.y < m || this.y > view.H - m)
      this.wander = Math.atan2(view.H / 2 - this.y, view.W / 2 - this.x) + rand(-0.6, 0.6);

    this.vx += ax * dt; this.vy += ay * dt;
    const sp = Math.hypot(this.vx, this.vy), max = base * (this.scared > 0 ? 4.5 : 2.6);
    if (sp > max) { this.vx *= max / sp; this.vy *= max / sp; }
    this.x += this.vx * dt; this.y += this.vy * dt;
    this.x = Math.max(-L, Math.min(view.W + L, this.x)); this.y = Math.max(-L, Math.min(view.H + L, this.y));

    // Turn smoothly toward the direction of travel; the body curves into turns
    let turn = 0;
    if (sp > 1) {
      let da = Math.atan2(this.vy, this.vx) - this.heading;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      turn = da * Math.min(1, dt * 5);
      this.heading += turn;
    }
    const turnRate = dt > 0 ? turn / dt : 0;
    this.curv += (Math.max(-0.28, Math.min(0.28, turnRate * 0.09)) - this.curv) * Math.min(1, dt * 6);
    this.swim += (Math.min(1, sp / (base * 2.5)) - this.swim) * Math.min(1, dt * 3);
    this.phase += dt * (3.5 + 8 * this.swim + this.excite * 2);
  }
  scare(x: number, y: number, radius: number) {
    const dx = this.x - x, dy = this.y - y, d = Math.hypot(dx, dy);
    if (d > radius) return;
    const a = d > 1 ? Math.atan2(dy, dx) : rand(0, Math.PI * 2);
    const push = view.UNIT * 0.9 * (1 - d / radius * 0.6) * S.speed;
    this.vx += Math.cos(a) * push; this.vy += Math.sin(a) * push;
    this.wander = a + rand(-0.4, 0.4);
    this.scared = rand(1.2, 2.2); this.excite = 0;
  }
  // Build the body outline from a wiggling spine
  geometry() {
    const L = this.L, N = SPINE_N, bodyLen = 0.74 * L, maxW = 0.1 * L * this.girth;
    const c = Math.cos(this.heading), sn = Math.sin(this.heading);
    const amp = 0.035 + 0.05 * this.swim;
    const P: any[] = [];
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      P.push({ t, lx: 0.4 * L - t * bodyLen, ly: L * (amp * (0.12 + t * t) * Math.sin(this.phase - 3.6 * t) + this.curv * t * t) });
    }
    for (let i = 0; i < N; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(N - 1, i + 1)], p = P[i];
      let tx = b.lx - a.lx, ty = b.ly - a.ly; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
      p.x = this.x + p.lx * c - p.ly * sn; p.y = this.y + p.lx * sn + p.ly * c;
      p.tx = tx * c - ty * sn; p.ty = tx * sn + ty * c;          // points toward the tail
      p.nx = -p.ty; p.ny = p.tx;                                   // sideways
      p.w = widthAt(p.t) * maxW;
    }
    const side = (p: any, k: number): [number, number] => [p.x + p.nx * p.w * k, p.y + p.ny * p.w * k];

    const body = new Path2D();
    const smoothSide = (k: number, from: number, to: number, step: number) => {
      for (let i = from; i !== to; i += step) {
        const [x1, y1] = side(P[i], k), [x2, y2] = side(P[i + step], k);
        body.quadraticCurveTo(x1, y1, (x1 + x2) / 2, (y1 + y2) / 2);
      }
    };
    const h0 = P[0], fx = -h0.tx, fy = -h0.ty;
    const [lx0, ly0] = side(h0, 1), [rx0, ry0] = side(h0, -1);
    body.moveTo(lx0, ly0);
    smoothSide(1, 0, N - 1, 1);
    body.lineTo(...side(P[N - 1], 1)); body.lineTo(...side(P[N - 1], -1));
    smoothSide(-1, N - 1, 0, -1);
    body.lineTo(rx0, ry0);
    body.bezierCurveTo(rx0 + fx * h0.w * 1.05, ry0 + fy * h0.w * 1.05, lx0 + fx * h0.w * 1.05, ly0 + fy * h0.w * 1.05, lx0, ly0);
    body.closePath();

    // Tail: two flowing lobes that lag behind the body wave
    const T = P[N - 1], tl = 0.32 * L * this.tailLen;
    const wag = Math.sin(this.phase - 3.6 * 1.3) * (0.3 + 0.25 * this.swim) + this.curv * 1.5;
    const dir = (a: number) => rot(T.tx, T.ty, wag + a);
    const at = (a: number, d: number): [number, number] => { const [x, y] = dir(a); return [T.x + x * d, T.y + y * d]; };
    const tail = new Path2D();
    tail.moveTo(...side(T, 1));
    tail.quadraticCurveTo(...at(0.3, tl * 0.5), ...at(0.55, tl));
    tail.quadraticCurveTo(...at(0.12, tl * 0.75), ...at(0, tl * 0.6));
    tail.quadraticCurveTo(...at(-0.12, tl * 0.75), ...at(-0.55, tl));
    tail.quadraticCurveTo(...at(-0.3, tl * 0.5), ...side(T, -1));
    tail.closePath();
    const rays: number[][] = [];
    for (let k = -4; k <= 4; k++) rays.push([T.x, T.y, ...at(k * 0.12, tl * (0.95 - Math.abs(k) * 0.05))]);

    // Fins: pectoral (big, near head) and pelvic (small, mid-body)
    const fins = new Path2D();
    const flap = Math.sin(this.phase * 0.8) * 0.25 * (1 - this.swim * 0.6);
    const addFin = (idx: number, len: number, wid: number, spread: number) => {
      const p = P[idx];
      for (const k of [1, -1]) {
        const [dx, dy] = rot(p.tx, p.ty, k * (spread + flap));
        const bx = p.x + p.nx * p.w * k * 0.8, by = p.y + p.ny * p.w * k * 0.8;
        fins.ellipse(bx + dx * len * 0.85, by + dy * len * 0.85, len, wid, Math.atan2(dy, dx), 0, Math.PI * 2);
        fins.closePath();
      }
    };
    addFin(Math.round(0.2 * (N - 1)), 0.085 * L, 0.04 * L, 1.0);
    addFin(Math.round(0.55 * (N - 1)), 0.045 * L, 0.022 * L, 0.8);
    return { P, body, tail, fins, rays, maxW };
  }
  spinePoint(P: any[], t: number, k: number): [number, number] {
    const f = Math.max(0, Math.min(1, t)) * (SPINE_N - 1), i = Math.min(SPINE_N - 2, Math.floor(f)), u = f - i;
    const a = P[i], b = P[i + 1];
    const w = a.w + (b.w - a.w) * u;
    return [a.x + (b.x - a.x) * u + (a.nx + (b.nx - a.nx) * u) * w * k, a.y + (b.y - a.y) * u + (a.ny + (b.ny - a.ny) * u) * w * k];
  }
  draw(c: CanvasRenderingContext2D, g: ReturnType<Fish['geometry']>) {
    const L = this.L, { P, body, tail, fins, rays, maxW } = g, koi = this.koi;

    // fins and tail are see-through
    c.fillStyle = koi.fin; c.fill(fins); c.fill(tail);
    c.strokeStyle = 'rgba(255,255,255,0.18)'; c.lineWidth = Math.max(0.6, L * 0.004);
    c.beginPath(); for (const [x1, y1, x2, y2] of rays) { c.moveTo(x1, y1); c.lineTo(x2, y2); } c.stroke();

    c.save();
    c.fillStyle = koi.base; c.fill(body);
    c.clip(body);
    for (const patch of this.patches) {
      c.fillStyle = patch.color; c.beginPath();
      for (const b of patch.blobs) { const [x, y] = this.spinePoint(P, b.s, b.t); c.moveTo(x + b.r * L, y); c.arc(x, y, b.r * L, 0, Math.PI * 2); }
      c.fill();
    }
    // scales
    scalePattern.setTransform(new DOMMatrix().translate(this.x, this.y).rotate(this.heading * 180 / Math.PI).scale(L / 260));
    c.fillStyle = scalePattern; c.fill(body);
    // rounded shading: darker edges, light along the back
    c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = maxW * 0.9; c.stroke(body);
    c.lineCap = 'round'; c.lineJoin = 'round';
    const backLine = (w: number, a: number) => {
      c.strokeStyle = `rgba(255,255,255,${a})`; c.lineWidth = w; c.beginPath();
      for (let i = 1; i < SPINE_N * 0.8; i++) i === 1 ? c.moveTo(P[i].x, P[i].y) : c.lineTo(P[i].x, P[i].y);
      c.stroke();
    };
    const shimmer = koi.metal ? 0.12 + 0.08 * Math.sin(this.phase * 0.3 + this.x * 0.01) : 0;
    backLine(maxW * 0.9, 0.08 + shimmer * 0.5); backLine(maxW * 0.35, 0.14 + shimmer);
    // dorsal fin seen edge-on along the back
    c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = Math.max(1, L * 0.012); c.beginPath();
    for (let i = Math.round(SPINE_N * 0.3); i < SPINE_N * 0.68; i++) c.lineTo(P[i].x, P[i].y);
    c.stroke();
    c.restore();

    // eyes on the sides of the head
    for (const k of [1, -1]) {
      const [x, y] = this.spinePoint(P, 0.06, k * 0.78);
      c.fillStyle = '#0d0d0d'; c.beginPath(); c.arc(x, y, L * 0.017, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.arc(x - L * 0.005, y - L * 0.005, L * 0.006, 0, Math.PI * 2); c.fill();
    }
  }
}


// ---------- Deep Sea and Outer Space creatures (drawn pointing along +x, then rotated to the heading) ----------
function drawCreature(c: CanvasRenderingContext2D, f: Fish) {
  const L = f.L, col = f.color, sw = f.swim, ph = f.phase;
  c.save(); c.translate(f.x, f.y); c.lineJoin = 'round'; c.lineCap = 'round';
  c.strokeStyle = col; c.fillStyle = col; c.lineWidth = Math.max(2, L * 0.03);
  if (f.kind === 'jelly') {
    // bell pulses, tentacles trail behind
    c.rotate(f.heading);
    const pulse = 1 + 0.14 * Math.sin(ph * 0.9), r = L * 0.3;
    for (let k = -2; k <= 2; k++) {
      c.beginPath(); c.moveTo(-r * 0.2, k * r * 0.35);
      for (let j = 1; j <= 5; j++) c.lineTo(-r * 0.2 - j * L * 0.1, k * r * 0.35 + Math.sin(ph * 0.8 - j * 0.9 + k) * L * 0.04);
      c.stroke();
    }
    c.beginPath(); c.ellipse(0, 0, r * 0.8 * pulse, r * 1.1 / pulse, 0, -Math.PI / 2, Math.PI / 2, true);
    c.closePath(); c.fill(); c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.arc(r * 0.15, -r * 0.35, r * 0.2, 0, Math.PI * 2); c.fill();
  } else if (f.kind === 'reef') {
    c.rotate(f.heading);
    const w = Math.sin(ph) * 0.25 * (0.4 + sw), l = L * 0.38;
    c.beginPath(); c.moveTo(-l * 0.7, 0); c.lineTo(-l * 1.3, -l * 0.5 + w * l * 0.5); c.lineTo(-l * 1.3, l * 0.5 + w * l * 0.5); c.closePath(); c.fill(); c.stroke();
    c.beginPath(); c.ellipse(0, 0, l, l * 0.55, 0, 0, Math.PI * 2); c.fill(); c.stroke();
    c.strokeStyle = '#fff'; c.lineWidth = Math.max(2, L * 0.04);
    c.beginPath(); c.moveTo(-l * 0.1, -l * 0.5); c.lineTo(-l * 0.1, l * 0.5); c.stroke();
    c.fillStyle = '#10204a'; c.beginPath(); c.arc(l * 0.55, -l * 0.12, l * 0.1, 0, Math.PI * 2); c.fill();
  } else if (f.kind === 'saucer') {
    c.translate(0, Math.sin(ph * 0.5) * L * 0.02); c.rotate(Math.sin(ph * 0.4) * 0.12);
    const r = L * 0.3;
    c.fillStyle = '#baf3ff'; c.beginPath(); c.arc(0, -r * 0.12, r * 0.5, Math.PI, 0); c.fill(); c.stroke();
    c.fillStyle = col; c.beginPath(); c.ellipse(0, 0, r, r * 0.34, 0, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = '#fff';
    for (let k = -1; k <= 1; k++) { c.beginPath(); c.arc(k * r * 0.5, 0, r * 0.08, 0, Math.PI * 2); c.fill(); }
  } else if (f.kind === 'rocket') {
    c.rotate(f.heading); const l = L * 0.38;
    const flame = 0.7 + 0.3 * Math.sin(ph * 3);
    c.fillStyle = '#ffb02e'; c.beginPath(); c.moveTo(-l * 0.9, -l * 0.18); c.lineTo(-l * (1.3 + 0.5 * flame), 0); c.lineTo(-l * 0.9, l * 0.18); c.closePath(); c.fill();
    c.fillStyle = col; c.beginPath(); c.moveTo(l, 0); c.quadraticCurveTo(l * 0.3, -l * 0.42, -l * 0.9, -l * 0.28); c.lineTo(-l * 0.9, l * 0.28); c.quadraticCurveTo(l * 0.3, l * 0.42, l, 0); c.fill(); c.stroke();
    c.fillStyle = '#ff5a5a';
    for (const k of [-1, 1]) { c.beginPath(); c.moveTo(-l * 0.3, k * l * 0.3); c.lineTo(-l * 0.95, k * l * 0.65); c.lineTo(-l * 0.9, k * l * 0.28); c.closePath(); c.fill(); c.stroke(); }
    c.fillStyle = '#baf3ff'; c.beginPath(); c.arc(l * 0.25, 0, l * 0.15, 0, Math.PI * 2); c.fill();
  } else { // comet
    c.rotate(f.heading); const r = L * 0.13;
    const g = c.createLinearGradient(0, 0, -L * 0.7, 0); g.addColorStop(0, col); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.beginPath(); c.moveTo(0, -r); c.lineTo(-L * 0.7, -r * 0.2 + Math.sin(ph * 0.7) * r * 0.4); c.lineTo(-L * 0.7, r * 0.2 + Math.sin(ph * 0.7) * r * 0.4); c.lineTo(0, r); c.closePath(); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill(); c.stroke();
  }
  c.restore();
}

let fish: Fish[] = [];
function syncFishCount() {
  while (fish.length < S.fishCount) fish.push(new Fish());
  if (fish.length > S.fishCount) fish.length = S.fishCount;
}

// If the page loaded while hidden (zero size), the fish all spawned at 0,0: spread them out
export function spreadFish() {
  for (const f of fish) { f.x = rand(0.15, 0.85) * view.W; f.y = rand(0.15, 0.85) * view.H; }
}

// ---------- Bubbles, ripples ----------
const bubbles: { x: number; y: number; vx: number; vy: number; r: number; life: number; age: number }[] = [];
const ripples: { x: number; y: number; age: number; size?: number }[] = [];
function spawnBubbles(x: number, y: number, n: number, power = 1) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, Math.PI * 2), s = rand(0.05, 0.35) * view.UNIT * power;
    bubbles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: rand(0.006, 0.02) * view.UNIT, life: rand(0.8, 1.8), age: 0 });
  }
}
function splash(x: number, y: number, small = false) {
  ripples.push({ x, y, age: 0, size: small ? 0.5 : undefined });
  spawnBubbles(x, y, small ? 8 : 26, 1);
  const radius = S.reach * view.UNIT * 1.3 * (small ? 0.5 : 1);
  for (const f of fish) f.scare(x, y, radius);
  splashSound(small ? 0.5 : 1);
}

// ---------- Water ----------
// Caustics: the wobbly net of light you see on a pool floor, computed at low resolution and stretched (which also softens it)
const CW = 200; let CH = 112;
const caustCv = document.createElement('canvas'), caustCtx = caustCv.getContext('2d')!;
let caustImg: ImageData | null = null, caustFrame = 0;
function computeCaustics(time: number) {
  CH = Math.max(40, Math.round(CW * view.H / Math.max(1, view.W)));
  if (!caustImg || caustImg.height !== CH) { caustCv.width = CW; caustCv.height = CH; caustImg = caustCtx.createImageData(CW, CH); }
  const d = caustImg.data, TAU = 6.2831853, sc = 1.7 * TAU / CH, inten = 0.005;
  let k = 0;
  for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) {
    const px = i * sc - 250, py = j * sc - 250;
    let ix = px, iy = py, c = 1;
    for (let n = 0; n < 5; n++) {
      const tt = time * (1 - 3.5 / (n + 1));
      const nx = px + Math.cos(tt - ix) + Math.sin(tt + iy), ny = py + Math.sin(tt - iy) + Math.cos(tt + ix);
      ix = nx; iy = ny;
      c += 1 / Math.hypot(px / (Math.sin(ix + tt) / inten), py / (Math.cos(iy + tt) / inten));
    }
    c = 1.17 - Math.pow(c / 5, 1.4);
    const v = Math.min(1, Math.pow(Math.abs(c), 8));
    d[k] = v * 175; d[k + 1] = v * 240; d[k + 2] = v * 255; d[k + 3] = 255; k += 4;
  }
  caustCtx.putImageData(caustImg, 0, 0);
}

// Shadows are drawn small and stretched up, which blurs them softly
const SH_SCALE = 1 / 6;
const shadowCv = document.createElement('canvas'), shadowCtx = shadowCv.getContext('2d')!;

const motes = Array.from({ length: 60 }, () => ({ x: Math.random(), y: Math.random(), r: rand(0.6, 2.2), a: rand(0.08, 0.3), p: rand(0, 10), sp: rand(0.003, 0.012) }));

const stars = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), r: rand(0.8, 2.6), p: rand(0, 10) }));

function drawWater(c: CanvasRenderingContext2D, t: number, th: Theme) {
  const g = S.bgGlow;
  if (th.name !== 'koi') {
    const gr = c.createRadialGradient(view.W * 0.5, view.H * 0.4, 0, view.W * 0.5, view.H * 0.5, Math.hypot(view.W, view.H) * 0.6);
    gr.addColorStop(0, `rgb(${th.bgIn.join(',')})`);
    gr.addColorStop(1, `rgb(${th.bgOut.join(',')})`);
    c.fillStyle = gr; c.fillRect(0, 0, view.W, view.H);
    if (th.name === 'space') {
      for (const s of stars) {
        c.fillStyle = `rgba(255,255,255,${0.55 + 0.45 * Math.sin(t * 1.5 + s.p)})`;
        c.beginPath(); c.arc(s.x * view.W, s.y * view.H, s.r, 0, Math.PI * 2); c.fill();
      }
    } else { // light rays swaying down from the surface
      c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = `rgba(160,235,255,${0.04 + 0.12 * g})`;
      for (let i = 0; i < 5; i++) {
        const x = (i + 0.5) / 5 * view.W + Math.sin(t * 0.3 + i * 2) * view.UNIT * 0.1, w = view.UNIT * 0.09, sh = Math.sin(t * 0.2 + i) * w;
        c.beginPath(); c.moveTo(x - w * 0.3, 0); c.lineTo(x + w * 0.3, 0); c.lineTo(x + w * 2 + sh, view.H); c.lineTo(x - w * 2 + sh, view.H); c.closePath(); c.fill();
      }
      c.restore();
    }
    return;
  }
  const grd = c.createRadialGradient(view.W * 0.5, view.H * 0.45, 0, view.W * 0.5, view.H * 0.5, Math.hypot(view.W, view.H) * 0.6);
  grd.addColorStop(0, `rgb(${Math.round(30 + 30 * g)},${Math.round(140 + 50 * g)},${Math.round(165 + 40 * g)})`);
  grd.addColorStop(1, `rgb(${Math.round(10 + 15 * g)},${Math.round(90 + 40 * g)},${Math.round(120 + 30 * g)})`);
  c.fillStyle = grd; c.fillRect(0, 0, view.W, view.H);
  if (g <= 0) return;
  if (caustFrame++ % 2 === 0) computeCaustics(t * 0.3 + 23);
  c.save();
  c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.8 * g; c.imageSmoothingEnabled = true;
  c.drawImage(caustCv, 0, 0, view.W, view.H);
  c.restore();
}

function drawShadows(c: CanvasRenderingContext2D, geoms: [Fish, ReturnType<Fish['geometry']>][]) {
  const sw = Math.max(1, Math.round(view.W * SH_SCALE)), sh = Math.max(1, Math.round(view.H * SH_SCALE));
  if (shadowCv.width !== sw || shadowCv.height !== sh) { shadowCv.width = sw; shadowCv.height = sh; }
  shadowCtx.setTransform(1, 0, 0, 1, 0, 0); shadowCtx.clearRect(0, 0, sw, sh);
  shadowCtx.fillStyle = '#000';
  for (const [f, g] of geoms) {
    const off = f.L * (0.1 + 0.3 * f.z);
    shadowCtx.setTransform(SH_SCALE, 0, 0, SH_SCALE, off * 0.6 * SH_SCALE, off * SH_SCALE);
    shadowCtx.fill(g.body); shadowCtx.fill(g.tail); shadowCtx.fill(g.fins);
  }
  c.save(); c.globalAlpha = 0.38; c.imageSmoothingEnabled = true;
  c.drawImage(shadowCv, 0, 0, view.W, view.H); c.restore();
}

function drawMotes(c: CanvasRenderingContext2D, t: number) {
  for (const m of motes) {
    const x = ((m.x + t * m.sp + Math.sin(t * 0.3 + m.p) * 0.01) % 1 + 1) % 1 * view.W;
    const y = ((m.y + Math.cos(t * 0.25 + m.p) * 0.01) % 1 + 1) % 1 * view.H;
    c.fillStyle = `rgba(220,240,230,${m.a * (0.6 + 0.4 * Math.sin(t + m.p))})`;
    c.beginPath(); c.arc(x, y, m.r, 0, Math.PI * 2); c.fill();
  }
}

const prevIds = new Set<number>();

// ---------- Pads, chest, treasure ----------
const pads: Pad[] = [makePad(0.2, 0.28, 0), makePad(0.8, 0.3, 2), makePad(0.3, 0.62, 4), makePad(0.74, 0.6, 1)];
const chest = makeChest();
const bits: { x: number; y: number; vx: number; vy: number; age: number; life: number; color: string; r: number }[] = [];
const BIT_COLORS = ['#ffd84a', '#ff6fd8', '#5cf0ff', '#7dff8a', '#ffffff'];
const stats = { theme: 'koi', chestOpens: 0, padTouches: 0, chest: { x: 0, y: 0 }, pads: [] as { x: number; y: number }[] };
(window as any).__aquarium = stats;
let curTheme = '';
const timers = new Set<number>();

function drawPad(c: CanvasRenderingContext2D, p: Pad, th: Theme, R: number) {
  c.save();
  const s = 1 - 0.12 * p.dip, sq = 1 - 0.28 * p.dip; // dipping shrinks it; tilting squashes it along the push
  c.translate(p.x, p.y); c.rotate(p.tiltDir); c.scale(sq, 1); c.rotate(-p.tiltDir); c.scale(s, s);
  c.lineWidth = Math.max(2, R * 0.06); c.lineJoin = 'round';
  if (th.pad === 'lily') {
    c.fillStyle = '#5fe06a'; c.strokeStyle = '#d6ffb0';
    c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, R, 0.35, Math.PI * 2 - 0.35); c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.45)'; c.lineWidth = Math.max(1, R * 0.03);
    c.beginPath(); for (let k = 1; k < 5; k++) { c.moveTo(0, 0); c.lineTo(Math.cos(0.35 + k * 1.1) * R * 0.8, Math.sin(0.35 + k * 1.1) * R * 0.8); } c.stroke();
    c.fillStyle = '#ff9bd8'; c.beginPath(); c.arc(R * 0.35, -R * 0.3, R * 0.17, 0, Math.PI * 2); c.fill();
  } else if (th.pad === 'coral') {
    c.fillStyle = '#ff7a9a'; c.strokeStyle = '#ffd0dc';
    for (let k = 0; k < 6; k++) { const a = k * 1.047; c.beginPath(); c.arc(Math.cos(a) * R * 0.55, Math.sin(a) * R * 0.55, R * 0.5, 0, Math.PI * 2); c.fill(); c.stroke(); }
    c.fillStyle = '#ffb02e'; c.beginPath(); c.arc(0, 0, R * 0.4, 0, Math.PI * 2); c.fill();
  } else {
    const g = c.createRadialGradient(-R * 0.3, -R * 0.3, R * 0.1, 0, 0, R);
    g.addColorStop(0, '#ffe9a0'); g.addColorStop(1, '#ff7a3c');
    c.fillStyle = g; c.strokeStyle = '#ffd0a0'; c.beginPath(); c.arc(0, 0, R, 0, Math.PI * 2); c.fill(); c.stroke();
    c.strokeStyle = '#7dfff0'; c.lineWidth = Math.max(2, R * 0.08); c.beginPath(); c.ellipse(0, 0, R * 1.4, R * 0.4, -0.4, 0, Math.PI * 2); c.stroke();
  }
  c.restore();
}

function drawChest(c: CanvasRenderingContext2D, th: Theme, x: number, y: number, w: number, lid: number, t: number) {
  const h = w * 0.55, ch = th.chest;
  c.save(); c.translate(x, y); c.lineWidth = Math.max(2, w * 0.04); c.lineJoin = 'round'; c.strokeStyle = '#fff4c8';
  if (lid > 0.02) { // glow spills out when open
    const g = c.createRadialGradient(0, -h * 0.5, 0, 0, -h * 0.5, w * 0.9);
    g.addColorStop(0, ch.glow); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.globalAlpha = lid * (0.7 + 0.2 * Math.sin(t * 6)); c.fillStyle = g; c.fillRect(-w, -h * 1.9, w * 2, w * 1.8); c.globalAlpha = 1;
  }
  c.fillStyle = ch.body; c.beginPath(); c.roundRect(-w / 2, -h, w, h, w * 0.06); c.fill(); c.stroke();
  c.fillStyle = ch.band; c.fillRect(-w * 0.07, -h, w * 0.14, h);
  c.fillStyle = ch.glow; c.beginPath(); c.arc(0, -h * 0.6, w * 0.07, 0, Math.PI * 2); c.fill(); // the lock
  c.save(); c.translate(-w / 2, -h); c.rotate(-lid * 1.2); // lid hinges at the back
  c.fillStyle = ch.body; c.beginPath(); c.roundRect(0, -h * 0.45, w, h * 0.45, w * 0.06); c.fill(); c.stroke();
  c.fillStyle = ch.band; c.fillRect(w * 0.43, -h * 0.45, w * 0.14, h * 0.45);
  c.restore(); c.restore();
}

function frame(c: CanvasRenderingContext2D, dt: number, t: number, contacts: Contact[]) {
  const { UNIT } = view;
  const th = themeOf(S.aquariumTheme);
  if (curTheme !== th.name) { curTheme = th.name; fish = []; syncFishCount(); } // a new theme restarts the creatures, which fade in
  drawWater(c, t, th);
  drawContactGlow(c, contacts);

  for (const h of contacts) {
    // a camera hand appearing makes a small ripple
    if (h.kind === 'hand' && !prevIds.has(h.id)) ripples.push({ x: h.x, y: h.y, age: 0, size: 0.4 });
    if (h.strike) splash(h.x, h.y, h.kind === 'foot');
    if (Math.random() < dt * 3) spawnBubbles(h.x + rand(-1, 1) * h.r, h.y + rand(-1, 1) * h.r, 1, 0.15);
  }
  prevIds.clear(); for (const h of contacts) prevIds.add(h.id);

  // pads: floating and pushable; fish ignore them
  const R = UNIT * 0.09, hands = contacts.map(h => ({ x: h.x, y: h.y, r: h.r }));
  for (const p of pads) {
    p.rx = p.fx * view.W; p.ry = p.fy * view.H;
    if (p.x === 0 && p.y === 0) { p.x = p.rx; p.y = p.ry; }
    if (padStep(p, Math.min(dt, 0.1), hands, R)) {
      stats.padTouches++; ripples.push({ x: p.x, y: p.y, age: 0, size: 0.6 }); spawnBubbles(p.x, p.y, 4, 0.5);
      bloop(420, 260, 0.18, 0.2); bloop(900 + Math.random() * 300, 1500, 0.06, 0.08, 0.05);
    }
    drawPad(c, p, th, R);
  }
  // chest in the lower third; a held Contact opens it
  const cw = UNIT * 0.14, cx = view.W * 0.5, cy = view.H * 0.88;
  const onChest = contacts.some(h => Math.abs(h.x - cx) < cw * 0.6 + h.r * 0.3 && h.y > cy - cw * 0.8 - h.r * 0.3 && h.y < cy + h.r * 0.3);
  if (chestState(chest, Math.min(dt, 0.1), onChest)) {
    stats.chestOpens++;
    for (let i = 0; i < 20; i++) bits.push({ x: cx + rand(-0.4, 0.4) * cw, y: cy - cw * 0.5, vx: rand(-0.25, 0.25) * UNIT, vy: -rand(0.15, 0.55) * UNIT, age: 0, life: rand(1, 2), color: BIT_COLORS[i % BIT_COLORS.length], r: rand(0.012, 0.022) * UNIT });
    if (bits.length > 60) bits.splice(0, bits.length - 60);
    spawnBubbles(cx, cy - cw * 0.5, 8, 0.6);
    [660, 830, 990, 1320].forEach((f, i) => { const id = window.setTimeout(() => { timers.delete(id); note(f, 0.5, 0.18); }, i * 90); timers.add(id); }); // rising chime
    for (const f of fish.slice().sort(() => Math.random() - 0.5).slice(0, 3)) f.lure = 4; // a few fish swim up to look
  }
  drawChest(c, th, cx, cy, cw, chest.lid, t);
  const lureC = [{ id: -1, kind: 'hand', x: cx, y: cy - cw * 0.5, r: cw * 0.5, strike: false } as Contact];
  for (const f of fish) f.update(dt, f.lure > 0 ? lureC : contacts, fish);
  // fish nearer the surface (higher z) are drawn on top
  const geoms = fish.map(f => [f, f.geometry()] as [Fish, ReturnType<Fish['geometry']>]).sort((a, b) => a[0].z - b[0].z);
  if (th.name === 'koi') drawShadows(c, geoms);
  for (const [f, g] of geoms) { c.globalAlpha = f.fade; if (th.name === 'koi') f.draw(c, g); else drawCreature(c, f); c.globalAlpha = 1; }
  if (th.name !== 'space') drawMotes(c, t);
  for (let i = bits.length - 1; i >= 0; i--) { // coins and gems
    const b = bits[i]; b.age += dt;
    if (b.age > b.life) { bits.splice(i, 1); continue; }
    b.vy += UNIT * 0.3 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
    c.globalAlpha = 1 - b.age / b.life; c.fillStyle = b.color; c.strokeStyle = '#fff'; c.lineWidth = 2;
    c.beginPath(); c.arc(b.x, b.y, b.r, 0, Math.PI * 2); c.fill(); c.stroke(); c.globalAlpha = 1;
  }
  stats.theme = th.name; stats.chest.x = cx; stats.chest.y = cy - cw * 0.3; stats.pads = pads.map(p => ({ x: p.x, y: p.y }));

  // ripples
  for (let i = ripples.length - 1; i >= 0; i--) {
    const r = ripples[i]; r.age += dt;
    if (r.age > 1.4) { ripples.splice(i, 1); continue; }
    const size = r.size || 1;
    for (let k = 0; k < 4; k++) {
      const a = r.age - k * 0.14; if (a <= 0) continue;
      const rad = a * UNIT * 0.42 * size, fade = Math.max(0, 1 - a / 1.25) * (1 - k * 0.18);
      c.lineWidth = UNIT * 0.006 * size;
      c.strokeStyle = `rgba(0,10,20,${0.35 * fade})`;
      c.beginPath(); c.arc(r.x, r.y, Math.max(0, rad - UNIT * 0.007 * size), 0, Math.PI * 2); c.stroke();
      c.strokeStyle = `rgba(215,245,255,${0.55 * fade})`;
      c.beginPath(); c.arc(r.x, r.y, rad, 0, Math.PI * 2); c.stroke();
    }
  }
  // bubbles
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i]; b.age += dt;
    if (b.age > b.life) { bubbles.splice(i, 1); continue; }
    b.vx *= 1 - dt * 2.5; b.vy *= 1 - dt * 2.5;
    b.x += b.vx * dt + Math.sin(b.age * 6 + b.r) * 8 * dt; b.y += b.vy * dt;
    const fa = 1 - b.age / b.life;
    c.fillStyle = `rgba(200,235,255,${0.12 * fa})`; c.strokeStyle = `rgba(225,248,255,${0.6 * fa})`; c.lineWidth = 1.5;
    c.beginPath(); c.arc(b.x, b.y, b.r, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = `rgba(255,255,255,${0.8 * fa})`;
    c.beginPath(); c.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.22, 0, Math.PI * 2); c.fill();
  }

  if (S.showDots) for (const h of contacts) {
    c.strokeStyle = '#ffcf5c'; c.lineWidth = 3;
    c.beginPath(); c.arc(h.x, h.y, h.r, 0, Math.PI * 2); c.stroke();
  }
}

const onFishCount = () => syncFishCount();

export const aquarium: Game = {
  id: 'aquarium',
  title: 'Aquarium',
  icon,
  start() { curTheme = ''; chest.phase = 'closed'; chest.hold = 0; chest.lid = 0; bits.length = 0; syncFishCount(); $('fishCount').addEventListener('input', onFishCount); },
  stop() { $('fishCount').removeEventListener('input', onFishCount); timers.forEach(clearTimeout); timers.clear(); bits.length = 0; },
  frame,
};
