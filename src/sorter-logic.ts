export type Item = {
  x: number; y: number; dx: number; dy: number;   // position, drift velocity (px/s)
  px: number; py: number;                         // pushed velocity (decays)
  colour: number; kind: number; phase: number;    // colour 0..3, kind 0 gem, 1 fruit, 2 shape
  inside: boolean;                                // has been on the Floor (edge bounce only applies then)
  sink: number; wobble: number;                   // seconds since sorted (0 = not sinking), wobble timer
};
export type Basket = { x: number; y: number; colour: number };
export type Pt = { x: number; y: number; dt: number };

export const COLOURS = 4;
export const DRAG_HALF_LIFE = 1;   // push speed halves in 1 s

export const makeBaskets = (W: number, H: number): Basket[] => {
  const m = Math.min(W, H) * 0.14;
  return [{ x: m, y: m, colour: 0 }, { x: W - m, y: m, colour: 1 }, { x: W - m, y: H - m, colour: 2 }, { x: m, y: H - m, colour: 3 }];
};

// A new item just outside a random edge, drifting inward (never lost: it is always on a path across the Floor).
export function respawn(rand: () => number, W: number, H: number): Item {
  const U = Math.min(W, H), r = 0.045 * U, speed = 0.05 * U, edge = Math.floor(rand() * 4) % 4;
  const a = 0.2 + rand() * 0.6; // fraction along the edge, away from the corners
  const [x, y, dx, dy] = edge === 0 ? [-r, a * H, speed, 0] : edge === 1 ? [W + r, a * H, -speed, 0]
    : edge === 2 ? [a * W, -r, 0, speed] : [a * W, H + r, 0, -speed];
  return { x, y, dx, dy, px: 0, py: 0, colour: Math.floor(rand() * COLOURS) % COLOURS, kind: Math.floor(rand() * 3) % 3,
    phase: rand() * 6.28, inside: false, sink: 0, wobble: 0 };
}

export function stepItem(it: Item, dt: number, W: number, H: number, t = 0) {
  const U = Math.min(W, H), r = 0.045 * U;
  const k = Math.pow(0.5, dt / DRAG_HALF_LIFE);
  it.px *= k; it.py *= k;
  // gentle sine across the drift direction
  const s = Math.sin(t * 0.9 + it.phase) * 0.03 * U;
  const sx = it.dy !== 0 ? s : 0, sy = it.dx !== 0 ? s : 0;
  it.x += (it.dx + it.px + sx) * dt; it.y += (it.dy + it.py + sy) * dt;
  if (it.wobble > 0) it.wobble = Math.max(0, it.wobble - dt);
  if (!it.inside) { it.inside = it.x > r && it.x < W - r && it.y > r && it.y < H - r; return; }
  if (it.x < r) { it.x = r; it.px = Math.abs(it.px) * 0.6; it.dx = Math.abs(it.dx); }
  else if (it.x > W - r) { it.x = W - r; it.px = -Math.abs(it.px) * 0.6; it.dx = -Math.abs(it.dx); }
  if (it.y < r) { it.y = r; it.py = Math.abs(it.py) * 0.6; it.dy = Math.abs(it.dy); }
  else if (it.y > H - r) { it.y = H - r; it.py = -Math.abs(it.py) * 0.6; it.dy = -Math.abs(it.dy); }
}

// Kick an overlapped item away from the Contact. prev = the same Contact one frame earlier (for speed). Returns true if kicked.
export function push(it: Item, c: { x: number; y: number; r: number; strike: boolean }, prev: Pt | null, U: number): boolean {
  const d = Math.hypot(it.x - c.x, it.y - c.y);
  if (d >= c.r + 0.045 * U) return false;
  const speed = prev && prev.dt > 0 ? Math.min(3 * U, Math.hypot(c.x - prev.x, c.y - prev.y) / prev.dt) : 0;
  const v = Math.max(0.25 * U, speed * 1.2) * (c.strike ? 2 : 1);
  const nx = d > 1e-6 ? (it.x - c.x) / d : 0, ny = d > 1e-6 ? (it.y - c.y) / d : -1;
  it.px = nx * v; it.py = ny * v;
  return true;
}

// The basket whose mouth (within 0.09 UNIT of its centre) holds the point, or null.
export function basketAt(baskets: Basket[], x: number, y: number, U: number): Basket | null {
  for (const b of baskets) if (Math.hypot(x - b.x, y - b.y) < 0.09 * U) return b;
  return null;
}

export const isMatch = (it: Item, b: Basket) => it.colour === b.colour;
