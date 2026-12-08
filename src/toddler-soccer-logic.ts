// Pure Toddler Soccer physics: no DOM.
export type Ball = { x: number; y: number; vx: number; vy: number; r: number; spin: number };
export type Pt = { x: number; y: number };

export const RESTITUTION = 0.7, HALF_LIFE = 1.5, MAX_SPEED = 1.2, MIN_KICK = 0.35, GOAL_DEPTH = 0.08;
const unit = (W: number, H: number) => Math.min(W, H);
const inMouth = (x: number, W: number) => x >= W * 0.25 && x <= W * 0.75;

export function stepBall(b: Ball, dt: number, W: number, H: number) {
  const f = Math.pow(0.5, dt / HALF_LIFE); b.vx *= f; b.vy *= f;
  const cap = MAX_SPEED * unit(W, H), sp = Math.hypot(b.vx, b.vy);
  if (sp > cap) { b.vx *= cap / sp; b.vy *= cap / sp; }
  b.x += b.vx * dt; b.y += b.vy * dt; b.spin += (b.vx - b.vy) / b.r * dt * 0.5;
  if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * RESTITUTION; }
  if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx) * RESTITUTION; }
  if (!inMouth(b.x, W)) { // the goal mouths are open: the ball may pass through them
    if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy) * RESTITUTION; }
    if (b.y > H - b.r) { b.y = H - b.r; b.vy = -Math.abs(b.vy) * RESTITUTION; }
  } else { // behind the goal line: a back wall
    if (b.y < -b.r) { b.y = -b.r; b.vy = Math.abs(b.vy) * RESTITUTION; }
    if (b.y > H + b.r) { b.y = H + b.r; b.vy = -Math.abs(b.vy) * RESTITUTION; }
  }
}

/** Kick the ball away from a Contact that overlaps it. Returns true when it kicked. prev: the same Contact id's last position. */
export function kick(b: Ball, c: Pt & { r: number }, prev: Pt | undefined, dt: number, strike: boolean, U: number): boolean {
  let dx = b.x - c.x, dy = b.y - c.y, d = Math.hypot(dx, dy);
  if (d >= b.r + c.r) return false;
  if (d < 1e-6) { dx = 0; dy = -1; d = 1; }
  const own = prev && dt > 0 ? Math.hypot(c.x - prev.x, c.y - prev.y) / dt : 0;
  const speed = Math.max(MIN_KICK * U, own) * 1.2 * (strike ? 2 : 1);
  b.vx = dx / d * speed; b.vy = dy / d * speed;
  b.x = c.x + dx / d * (b.r + c.r); b.y = c.y + dy / d * (b.r + c.r); // never stick inside the Contact
  return true;
}

/** The goal the ball is in, by its centre crossing the goal line (the inner edge of the goal box) inside the mouth. */
export function goalAt(b: Ball, W: number, H: number): 'top' | 'bottom' | null {
  if (!inMouth(b.x, W)) return null;
  const depth = GOAL_DEPTH * unit(W, H);
  if (b.y < depth * 0.5) return 'top';
  if (b.y > H - depth * 0.5) return 'bottom';
  return null;
}
