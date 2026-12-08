// Pure logic for Bug Stomp (no DOM).
export type Creature = {
  x: number; y: number; kind: number; phase: number; speed: number;
  mode: 'march' | 'munch' | 'leave'; t: number; dx: number; dy: number; // dx,dy: leave direction
};
export const MUNCH_TIME = 1;

// A point just outside a random edge of the Floor.
export function spawnPoint(W: number, H: number, rand: () => number, margin = 40): { x: number; y: number } {
  const side = Math.floor(rand() * 4) % 4, u = rand();
  if (side === 0) return { x: u * W, y: -margin };
  if (side === 1) return { x: W + margin, y: u * H };
  if (side === 2) return { x: u * W, y: H + margin };
  return { x: -margin, y: u * H };
}

export const reached = (c: { x: number; y: number }, target: { x: number; y: number; r: number }) =>
  Math.hypot(target.x - c.x, target.y - c.y) <= target.r;

// Marches toward target; at the basket it munches, then leaves along (dx, dy). Never fails anything.
export function stepCreature(c: Creature, dt: number, target: { x: number; y: number; r: number }) {
  c.phase += dt * 8; c.t += dt;
  if (c.mode === 'march') {
    const d = Math.hypot(target.x - c.x, target.y - c.y) || 1;
    c.x += (target.x - c.x) / d * c.speed * dt; c.y += (target.y - c.y) / d * c.speed * dt;
    if (reached(c, target)) {
      c.mode = 'munch'; c.t = 0;
      const m = Math.hypot(c.x - target.x, c.y - target.y) || 1;
      c.dx = (c.x - target.x) / m; c.dy = (c.y - target.y) / m;
    }
  } else if (c.mode === 'munch') {
    if (c.t >= MUNCH_TIME) c.mode = 'leave';
  } else { c.x += c.dx * c.speed * 1.5 * dt; c.y += c.dy * c.speed * 1.5 * dt; }
}

export const offFloor = (c: { x: number; y: number }, W: number, H: number, m = 60) =>
  c.x < -m || c.y < -m || c.x > W + m || c.y > H + m;
