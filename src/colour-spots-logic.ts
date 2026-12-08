// Pure logic for Colour Spots, no DOM.
export const SPOT_DEFS = [
  { colour: 'red', shape: 'circle', hex: '#ff3b3b' },
  { colour: 'blue', shape: 'square', hex: '#3b8bff' },
  { colour: 'yellow', shape: 'star', hex: '#ffd23f' },
  { colour: 'green', shape: 'triangle', hex: '#35e06b' },
  { colour: 'purple', shape: 'diamond', hex: '#c03bff' },
] as const;
export const DWELL = 0.4; // seconds a Contact must stay inside a spot
export type Spot = { x: number; y: number; r: number };
type Pt = { x: number; y: number };

// n spots of radius 0.12 UNIT that do not overlap, keep a margin from the Floor edge (Launcher-sized) and below the top banner.
export function placeSpots(n: number, W: number, H: number, rand: () => number = Math.random): Spot[] {
  const unit = Math.min(W, H);
  let spots: Spot[] = [];
  // a Floor too small for 5 spots at 0.12 UNIT gets smaller spots rather than overlapping ones
  for (let f = 1; f > 0.2; f *= 0.9) {
    const r = 0.12 * unit * f, m = r + 0.1 * unit, top = r + 0.2 * H;
    spots = [];
    for (let tries = 0; spots.length < n && tries < 300; tries++) {
      const x = m + rand() * Math.max(0, W - 2 * m), y = top + rand() * Math.max(0, H - top - m);
      if (spots.every(s => Math.hypot(s.x - x, s.y - y) >= 2.4 * r)) spots.push({ x, y, r });
    }
    if (spots.length === n) break;
  }
  return spots;
}

// n distinct indexes of spots, in ascending order.
export function pickPrompt(n: number, spots: Spot[], rand: () => number = Math.random): number[] {
  const pool = spots.map((_, i) => i), out: number[] = [], want = Math.min(n, pool.length);
  while (out.length < want) out.push(pool.splice(Math.floor(rand() * pool.length) % pool.length, 1)[0]);
  return out.sort((a, b) => a - b);
}

// New held seconds for a spot: grows while any Contact is inside, drains twice as fast when empty (a one-frame tracking dropout does not reset it).
export function occupied(spot: Spot, contacts: Pt[], held: number, dt: number): number {
  const inside = contacts.some(k => Math.hypot(k.x - spot.x, k.y - spot.y) <= spot.r);
  return inside ? held + dt : Math.max(0, held - 2 * dt);
}

export const isHeld = (held: number) => held >= DWELL;

// "Stand on the red circle" / "Red circle and blue square"
export function cueText(prompted: number[]): string {
  const names = prompted.map(i => `${SPOT_DEFS[i].colour} ${SPOT_DEFS[i].shape}`);
  if (names.length === 1) return `Stand on the ${names[0]}`;
  const s = names.join(' and ');
  return s[0].toUpperCase() + s.slice(1);
}

export const allOccupied = (prompted: number[], held: number[]) => prompted.length > 0 && prompted.every(i => isHeld(held[i] ?? 0));
