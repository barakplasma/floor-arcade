// Floor-motion Contacts: pure helpers (no DOM). Frames are greyscale Uint8Array, w x h, row-major.
export const MOTION_W = 80, MOTION_H = 45;
export type Blob = { cx: number; cy: number; area: number }; // cx, cy normalized 0..1, area in cells
export type MotionTrack = Blob & { id: number; seen: number };
export const MOTION_ID_BASE = 1_000_000; // separate from hand/foot ids (small) and the mouse (0)
export const MOTION_MAX_BLOBS = 4;

// Point inside the polygon (normalized coords); an empty polygon means the whole frame.
export function inPoly(x: number, y: number, poly: number[][]): boolean {
  if (poly.length < 3) return true;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export const polyMask = (w: number, h: number, poly: number[][]) => {
  const m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[y * w + x] = inPoly((x + 0.5) / w, (y + 0.5) / h, poly) ? 1 : 0;
  return m;
};

// Absolute difference, thresholded, inside mask. A 3x3 neighbour vote then drops isolated noise cells.
// Returns the active mask and the fraction of masked cells that moved (before the vote), so callers can spot a lighting change.
export function diffMask(prev: Uint8Array, cur: Uint8Array, w: number, h: number, mask: Uint8Array, thresh = 24): { active: Uint8Array; fraction: number } {
  const raw = new Uint8Array(w * h);
  let n = 0, moved = 0;
  for (let i = 0; i < raw.length; i++) {
    if (!mask[i]) continue;
    n++;
    if (Math.abs(cur[i] - prev[i]) > thresh) { raw[i] = 1; moved++; }
  }
  const active = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    if (!raw[i]) continue;
    const s = raw[i - 1] + raw[i + 1] + raw[i - w] + raw[i + w] + raw[i - w - 1] + raw[i - w + 1] + raw[i + w - 1] + raw[i + w + 1];
    if (s >= 2) active[i] = 1;
  }
  return { active, fraction: n ? moved / n : 0 };
}

// 4-connected components of the active mask, largest first, tiny ones dropped.
export function blobs(active: Uint8Array, w: number, h: number, minArea = 6, max = MOTION_MAX_BLOBS): Blob[] {
  const seen = new Uint8Array(w * h), out: Blob[] = [];
  const stack: number[] = [];
  for (let s = 0; s < active.length; s++) {
    if (!active[s] || seen[s]) continue;
    let sx = 0, sy = 0, area = 0;
    seen[s] = 1; stack.push(s);
    while (stack.length) {
      const i = stack.pop()!, x = i % w, y = (i / w) | 0;
      sx += x; sy += y; area++;
      if (x > 0 && active[i - 1] && !seen[i - 1]) { seen[i - 1] = 1; stack.push(i - 1); }
      if (x < w - 1 && active[i + 1] && !seen[i + 1]) { seen[i + 1] = 1; stack.push(i + 1); }
      if (y > 0 && active[i - w] && !seen[i - w]) { seen[i - w] = 1; stack.push(i - w); }
      if (y < h - 1 && active[i + w] && !seen[i + w]) { seen[i + w] = 1; stack.push(i + w); }
    }
    if (area >= minArea) out.push({ cx: (sx / area + 0.5) / w, cy: (sy / area + 0.5) / h, area });
  }
  return out.sort((a, b) => b.area - a.area).slice(0, max);
}

// More than this share of the Calibration area moving at once is a lighting change or a camera bump, not a child.
export const GLOBAL_MOTION = 0.4;

// Match blobs to tracks by nearest centre (greedy), keep ids stable, drop tracks unseen for `ttl` ms.
export function trackBlobs(tracks: MotionTrack[], found: Blob[], now: number, nextId: { v: number }, maxDist = 0.15, ttl = 250): MotionTrack[] {
  const used = new Set<MotionTrack>(), next: MotionTrack[] = [];
  for (const b of found) {
    let best: MotionTrack | null = null, bd = maxDist;
    for (const t of tracks) { if (used.has(t)) continue; const d = Math.hypot(t.cx - b.cx, t.cy - b.cy); if (d < bd) { bd = d; best = t; } }
    if (best) { used.add(best); next.push({ ...b, id: best.id, seen: now }); }
    else next.push({ ...b, id: MOTION_ID_BASE + nextId.v++, seen: now });
  }
  for (const t of tracks) if (!used.has(t) && now - t.seen < ttl) next.push(t);
  return next;
}

// One motion step: returns the new tracks. A huge global change clears everything (and the caller still replaces its previous frame).
export function motionStep(prev: Uint8Array, cur: Uint8Array, mask: Uint8Array, tracks: MotionTrack[], now: number, nextId: { v: number }): MotionTrack[] {
  const { active, fraction } = diffMask(prev, cur, MOTION_W, MOTION_H, mask);
  if (fraction > GLOBAL_MOTION) return [];
  return trackBlobs(tracks, blobs(active, MOTION_W, MOTION_H), now, nextId);
}

// The camera watches the projected Floor, so the Game's own moving pictures (and the glow drawn under each Contact) look like motion.
// screenChange: cells of the downscaled stage picture that changed, grown by one cell for calibration error and camera blur.
export function screenChange(prev: Uint8Array, cur: Uint8Array, w: number, h: number, thresh = 24): Uint8Array {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (Math.abs(cur[y * w + x] - prev[y * w + x]) <= thresh) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const X = x + dx, Y = y + dy;
      if (X >= 0 && X < w && Y >= 0 && Y < h) out[Y * w + X] = 1;
    }
  }
  return out;
}

// Drop camera cells whose Floor point (map: camera cell -> stage cell, -1 off the Floor) changed in any recent stage step.
// Several steps, because the camera sees the projector's picture a little late.
export function liveMask(mask: Uint8Array, map: Int32Array, changed: Uint8Array[]): { mask: Uint8Array; ignored: number } {
  const out = new Uint8Array(mask.length);
  let ignored = 0;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const j = map[i];
    if (j >= 0 && changed.some(c => c[j])) { ignored++; continue; }
    out[i] = 1;
  }
  return { mask: out, ignored };
}
