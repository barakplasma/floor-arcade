// Pure Whack-a-Frog rules (no DOM).
export type Kind = 'frog' | 'turtle' | 'crab';
export type Pad = { x: number; y: number; r: number };
export type Spawner = { timer: number; busy: number[] }; // busy: pad indices in use

export const MAX_CREATURES = 3, FLOWERS = 10;

// Six pads, 3x2 on landscape and 2x3 on portrait, centred in the area above the flower row (bottom 14 %).
export function padLayout(W: number, H: number): Pad[] {
  const U = Math.min(W, H), cols = W >= H ? 3 : 2, rows = 6 / cols, ah = H * 0.86;
  const cw = W / cols, ch = ah / rows, r = Math.min(0.11 * U, cw / 2.2, ch / 2.2);
  const pads: Pad[] = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) pads.push({ x: (i + 0.5) * cw, y: (j + 0.5) * ch, r });
  return pads;
}

// Returns a new creature spec when one is due (timer 1..2 s, max 3, free pad only, ~1 in 5 crabs, some turtles), else null.
export function nextSpawn(s: Spawner, dt: number, rand: () => number, padCount = 6): { pad: number; kind: Kind } | null {
  s.timer -= dt;
  if (s.timer > 0) return null;
  s.timer = 1 + rand();
  if (s.busy.length >= MAX_CREATURES) return null;
  const free: number[] = [];
  for (let i = 0; i < padCount; i++) if (!s.busy.includes(i)) free.push(i);
  if (!free.length) return null;
  const pad = free[Math.min(free.length - 1, Math.floor(rand() * free.length))];
  const k = rand();
  return { pad, kind: k < 0.2 ? 'crab' : k < 0.45 ? 'turtle' : 'frog' };
}

// A Contact touches a creature when it overlaps the pad circle.
export const hit = (pad: Pad, c: { x: number; y: number; r: number }) => Math.hypot(c.x - pad.x, c.y - pad.y) < pad.r + c.r;

// One more point: returns the new flower count and whether it just celebrated (then the row resets).
export const addPoint = (n: number) => (n + 1 >= FLOWERS ? { n: 0, celebrate: true } : { n: n + 1, celebrate: false });
