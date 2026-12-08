// Pure logic, no DOM: tests run under Node.
export type Scene = 'paint' | 'leaves' | 'ice';
export const SCENES: Scene[] = ['paint', 'leaves', 'ice'];
export type Pt = { x: number; y: number };
export type Leaf = { x: number; y: number; vx: number; vy: number; rot: number; spin: number; r: number; hx: number; hy: number; hue: number };
export type Seg = [number, number, number, number];

// Points along a -> b every `spacing` px, ending exactly at b (a itself is not included).
export function interpolate(a: Pt, b: Pt, spacing: number): Pt[] {
  const d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.ceil(d / Math.max(spacing, 0.001)));
  const out: Pt[] = [];
  for (let i = 1; i <= n; i++) out.push({ x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n });
  return out;
}

// Swirl a leaf away from a Contact: radial push plus a perpendicular part that grows with the Contact's speed (px/s).
export function pushLeaf(leaf: Leaf, c: { x: number; y: number; r: number }, speed: number): boolean {
  const dx = leaf.x - c.x, dy = leaf.y - c.y, d = Math.hypot(dx, dy) || 0.001, reach = c.r + leaf.r;
  if (d > reach) return false;
  const nx = dx / d, ny = dy / d, f = 1 - d / reach, away = 120 + 300 * f, swirl = Math.min(speed, 1500) * 0.4 * (0.3 + f);
  leaf.vx += nx * away - ny * swirl; leaf.vy += ny * away + nx * swirl;
  leaf.spin += (speed * 0.004 + 3) * (nx >= 0 ? 1 : -1);
  return true;
}

// One leaf step: drag, spin, and a gentle drift home for every 4th leaf once it is slow.
export function stepLeaf(l: Leaf, dt: number, index: number) {
  const k = Math.exp(-2.2 * dt);
  l.vx *= k; l.vy *= k; l.spin *= Math.exp(-1.5 * dt);
  if (Math.hypot(l.vx, l.vy) < 25 && index % 4 === 0) { l.vx += (l.hx - l.x) * 0.5 * dt; l.vy += (l.hy - l.y) * 0.5 * dt; }
  l.x += l.vx * dt; l.y += l.vy * dt; l.rot += l.spin * dt;
}

// A crack: 3 to 5 thin lines from (x, y), each with a short side branch, none longer than maxLen.
export function crackLines(x: number, y: number, rand: () => number, maxLen = 100): Seg[] {
  const n = 3 + Math.floor(rand() * 3), segs: Seg[] = [], off = rand() * 6.2832;
  for (let i = 0; i < n; i++) {
    const a = off + (i / n) * 6.2832 + (rand() - 0.5) * 0.6, len = maxLen * (0.55 + 0.45 * rand());
    const mid = 0.5 + 0.2 * rand(), mx = x + Math.cos(a) * len * mid, my = y + Math.sin(a) * len * mid;
    const a2 = a + (rand() - 0.5) * 0.5, ex = mx + Math.cos(a2) * len * (1 - mid), ey = my + Math.sin(a2) * len * (1 - mid);
    segs.push([x, y, mx, my], [mx, my, ex, ey]);
    const b = a + (rand() < 0.5 ? -1 : 1) * (0.6 + rand() * 0.5), bl = len * 0.35;
    segs.push([mx, my, mx + Math.cos(b) * bl, my + Math.sin(b) * bl]);
  }
  return segs;
}

export type Button = { scene: Scene; x: number; y: number; r: number };
// Three giant round buttons along the top edge, each 0.14 UNIT across.
export function buttonLayout(W: number, H: number): Button[] {
  const U = Math.min(W, H);
  return SCENES.map((scene, i) => ({ scene, x: W / 2 + (i - 1) * 0.22 * U, y: 0.1 * U, r: 0.07 * U }));
}
export const onButton = (b: Button, c: { x: number; y: number; r: number }) => Math.hypot(c.x - b.x, c.y - b.y) <= b.r + c.r;
