// Pure logic for Lava Islands (no DOM). Sizes are in the same units as W and H (pixels).
export type Spot = { x: number; y: number; r: number };
export type Stage = 'rising' | 'steady' | 'wobbling' | 'sinking';

export const RISE = 2, SINK = 2, WOBBLE = 4; // seconds; the last WOBBLE seconds wobble, the final SINK of them sink

// Where an island with total life `life` is at `age`.
export function lifeStage(age: number, life = 18): Stage {
  if (age < RISE) return 'rising';
  if (age >= life - SINK) return 'sinking';
  return age >= life - WOBBLE ? 'wobbling' : 'steady';
}

export function islandAt<T extends Spot>(islands: T[], x: number, y: number): T | null {
  let best: T | null = null, bd = Infinity;
  for (const i of islands) { const d = Math.hypot(x - i.x, y - i.y); if (d <= i.r && d < bd) { bd = d; best = i; } }
  return best;
}

// A free spot inside the Floor, not overlapping `existing`, hopping distance from one of them. null if there is no room.
// shortcut: the fallback scans a coarse grid, fine for 4 to 6 islands.
export function placeIsland(existing: Spot[], W: number, H: number, rand: () => number, U = Math.min(W, H)): Spot | null {
  const r = Math.min(0.13 * U, W / 2, H / 2), gap = 0.02 * U;
  const ok = (x: number, y: number) =>
    x >= r && x <= W - r && y >= r && y <= H - r && existing.every(e => Math.hypot(x - e.x, y - e.y) >= e.r + r + gap);
  if (!existing.length) return { x: r + rand() * Math.max(0, W - 2 * r), y: r + rand() * Math.max(0, H - 2 * r), r };
  for (let i = 0; i < 60; i++) {
    const a = existing[Math.floor(rand() * existing.length)], ang = rand() * Math.PI * 2;
    const d = a.r + r + gap + rand() * 0.07 * U; // centres 0.28 to 0.35 U apart: a small hop
    const x = a.x + Math.cos(ang) * d, y = a.y + Math.sin(ang) * d;
    if (ok(x, y)) return { x, y, r };
  }
  const near = (x: number, y: number) => existing.some(e => Math.hypot(x - e.x, y - e.y) <= e.r + r + 0.2 * U);
  const step = Math.max(r / 2, 1);
  for (let y = r; y <= H - r; y += step) for (let x = r; x <= W - r; x += step) if (ok(x, y) && near(x, y)) return { x, y, r };
  return null;
}
