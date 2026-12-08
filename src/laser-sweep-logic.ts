export type Beam = { x1: number; y1: number; x2: number; y2: number };

export const TELEGRAPH = 2, CROSS = 8, TURN = 14;
const LANES = [CROSS, CROSS, TURN, CROSS]; // seconds of sweep per pattern; each pattern runs two sweeps (20 s, or 32 s for the turn)

export type Phase = { pattern: number; telegraph: boolean; u: number; sweep: number };

// Where a clock `t` falls: pattern 0..3, telegraphing or sweeping, progress u in 0..1, and how many sweeps have fully finished.
export function phaseAt(t: number): Phase {
  const lens = LANES.map(s => TELEGRAPH + s), total = 2 * lens.reduce((a, b) => a + b, 0);
  let r = ((t % total) + total) % total, done = Math.floor(t / total) * 8;
  for (let p = 0; p < 4; p++) for (let k = 0; k < 2; k++) {
    if (r < lens[p]) return { pattern: p, telegraph: r < TELEGRAPH, u: Math.max(0, (r - TELEGRAPH) / LANES[p]), sweep: done };
    r -= lens[p]; done++;
  }
  return { pattern: 0, telegraph: true, u: 0, sweep: done };
}

// The beam segments for a pattern at progress u (0..1).
export function beamAt(pattern: number, u: number, W: number, H: number): Beam[] {
  if (pattern === 0) { const y = H * u; return [{ x1: 0, y1: y, x2: W, y2: y }]; }
  if (pattern === 1) { const x = W * u; return [{ x1: x, y1: 0, x2: x, y2: H }]; }
  if (pattern === 2) {
    const a = 2 * Math.PI * u, R = Math.hypot(W, H) / 2, dx = Math.cos(a) * R, dy = Math.sin(a) * R;
    return [{ x1: W / 2 - dx, y1: H / 2 - dy, x2: W / 2 + dx, y2: H / 2 + dy }];
  }
  const x = W * u, y = H * u;
  return [{ x1: 0, y1: y, x2: W, y2: y }, { x1: W - x, y1: 0, x2: W - x, y2: H }]; // pattern 3: a bar down and a bar leftwards
}

// Does a disc (x, y, r) touch a beam of the given width? Edge touching counts.
export function touches(b: Beam, x: number, y: number, r: number, width: number): boolean {
  const dx = b.x2 - b.x1, dy = b.y2 - b.y1, l2 = dx * dx + dy * dy;
  const k = l2 ? Math.min(1, Math.max(0, ((x - b.x1) * dx + (y - b.y1) * dy) / l2)) : 0;
  return Math.hypot(x - (b.x1 + k * dx), y - (b.y1 + k * dy)) <= width / 2 + r;
}
