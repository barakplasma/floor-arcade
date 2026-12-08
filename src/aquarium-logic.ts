// Pure logic for Aquarium themes, pads and the treasure chest (no DOM).

export type ThemeName = 'koi' | 'deepsea' | 'space';
export type Theme = {
  name: ThemeName; label: string;
  bgIn: [number, number, number]; bgOut: [number, number, number]; // radial gradient centre and edge at full glow
  kinds: string[];        // creature kinds
  colors: string[];       // bright creature colours
  pad: string;            // pad kind: lily, coral, planet
  chest: { body: string; band: string; glow: string };
};

export const THEMES: Record<ThemeName, Theme> = {
  koi: {
    name: 'koi', label: 'Koi Pond', bgIn: [60, 190, 205], bgOut: [25, 130, 150],
    kinds: ['koi'], colors: [], pad: 'lily', chest: { body: '#e8902a', band: '#ffd84a', glow: '#fff2a0' },
  },
  deepsea: {
    name: 'deepsea', label: 'Deep Sea', bgIn: [40, 200, 255], bgOut: [10, 90, 200],
    kinds: ['jelly', 'jelly', 'reef'], colors: ['#ff6fd8', '#ffe14a', '#7dff8a', '#ff9a3c', '#b48bff', '#ffffff'],
    pad: 'coral', chest: { body: '#e8a02a', band: '#ffe45a', glow: '#5cf0ff' },
  },
  space: {
    name: 'space', label: 'Outer Space', bgIn: [90, 40, 150], bgOut: [30, 10, 70],
    kinds: ['saucer', 'rocket', 'comet'], colors: ['#7dff8a', '#ffe14a', '#ff6fd8', '#5cf0ff', '#ff9a3c'],
    pad: 'planet', chest: { body: '#8a5cff', band: '#5cf0ff', glow: '#ff9bf0' },
  },
};

// Unknown or missing names fall back to Koi Pond.
export const themeOf = (name?: string): Theme => (name && Object.prototype.hasOwnProperty.call(THEMES, name) ? THEMES[name as ThemeName] : THEMES.koi);

// ---------- Lily pads ----------
export type Pad = {
  fx: number; fy: number;      // rest position as fractions of the Floor
  x: number; y: number; vx: number; vy: number;
  rx: number; ry: number;      // rest position in pixels (set by the caller each frame, so a resize re-lays out)
  dip: number; tiltDir: number; phase: number; hit: boolean;
};
export const makePad = (fx: number, fy: number, phase = 0): Pad => ({ fx, fy, x: 0, y: 0, vx: 0, vy: 0, rx: 0, ry: 0, dip: 0, tiltDir: 0, phase, hit: false });

// Drift, push away from Contacts, settle back to rest. Returns true on the frame a touch begins.
export function padStep(p: Pad, dt: number, contacts: { x: number; y: number; r: number }[], radius: number, drift = radius * 0.15): boolean {
  p.phase += dt;
  const tx = p.rx + Math.cos(p.phase * 0.4) * drift, ty = p.ry + Math.sin(p.phase * 0.33) * drift;
  let touching = false;
  for (const c of contacts) {
    const dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy);
    if (d < radius + c.r * 0.5) {
      touching = true;
      const a = d > 1 ? Math.atan2(dy, dx) : 0;
      p.vx += Math.cos(a) * radius * 6 * dt; p.vy += Math.sin(a) * radius * 6 * dt;
      p.tiltDir = a;
    }
  }
  p.vx += (tx - p.x) * 6 * dt; p.vy += (ty - p.y) * 6 * dt;
  const damp = Math.max(0, 1 - 3 * dt); p.vx *= damp; p.vy *= damp;
  p.x += p.vx * dt; p.y += p.vy * dt;
  p.dip += ((touching ? 1 : 0) - p.dip) * Math.min(1, dt * (touching ? 12 : 2.5));
  const began = touching && !p.hit; p.hit = touching;
  return began;
}

// ---------- Treasure chest ----------
export type Chest = { phase: 'closed' | 'opening' | 'open' | 'closing'; hold: number; t: number; lid: number };
export const makeChest = (): Chest => ({ phase: 'closed', hold: 0, t: 0, lid: 0 });
export const CHEST_HOLD = 0.5, CHEST_OPEN_FOR = 5, CHEST_LID_TIME = 0.4;

// A Contact held on the chest for 0.5 s opens it; it closes by itself 5 s after opening. Returns true on the frame it starts opening.
export function chestState(s: Chest, dt: number, onChest: boolean): boolean {
  let opened = false;
  if (s.phase === 'closed' || s.phase === 'closing') {
    s.hold = onChest ? s.hold + dt : 0;
    if (s.hold >= CHEST_HOLD - 1e-9) { s.phase = 'opening'; s.t = 0; s.hold = 0; opened = true; }
  }
  if (s.phase === 'opening' || s.phase === 'open') {
    s.t += dt;
    if (s.t >= CHEST_OPEN_FOR) s.phase = 'closing';
    else if (s.t >= CHEST_LID_TIME) s.phase = 'open';
  }
  if (s.phase === 'closing') { s.lid = Math.max(0, s.lid - dt / CHEST_LID_TIME); if (s.lid === 0) s.phase = 'closed'; }
  else if (s.phase !== 'closed') s.lid = Math.min(1, s.lid + dt / CHEST_LID_TIME);
  return opened;
}
