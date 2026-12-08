// Logic with no DOM access, so unit tests can import it under Node.

// ---------- Homography (camera -> projector) ----------
export function solveHomography(src: number[][], dst: number[][]): number[] | null {
  const A: number[][] = [], b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  // Gaussian elimination with partial pivoting
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-12) return null;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  return [...b.map((v, i) => v / A[i][i]), 1];
}

// Pure: one entry per detection, null = start a new track. Greedy nearest match, no track used twice.
export function associate<T extends { cx: number; cy: number }>(
  tracks: T[], dets: { cx: number; cy: number }[], maxDist: number,
): (T | null)[] {
  const used = new Set<T>();
  return dets.map(d => {
    let best: T | null = null, bd = maxDist;
    for (const t of tracks) { if (used.has(t)) continue; const dd = Math.hypot(t.cx - d.cx, t.cy - d.cy); if (dd < bd) { bd = dd; best = t; } }
    if (best) used.add(best);
    return best;
  });
}

// Rectangle (CSS pixels, may start off-screen) where a vw x vh picture fills W x H undistorted, centred, long side cropped.
export function coverFit(vw: number, vh: number, W: number, H: number): { x: number; y: number; w: number; h: number } {
  const k = Math.max(W / vw, H / vh), w = vw * k, h = vh * k;
  return { x: (W - w) / 2, y: (H - h) / 2, w, h };
}

// Bubble grid for a W x H Floor: about 0.28 * UNIT per cell, so 6 x 4 at 16:9. Bubble diameter is 0.8 of the smaller cell side.
export function bubbleGrid(W: number, H: number): { cols: number; rows: number; cw: number; ch: number; d: number } {
  const cell = 0.28 * Math.min(W, H);
  const cols = Math.max(1, Math.round(W / cell)), rows = Math.max(1, Math.round(H / cell));
  const cw = W / cols, ch = H / rows;
  return { cols, rows, cw, ch, d: 0.8 * Math.min(cw, ch) };
}

// Pentatonic C D E G A over two octaves, low to high with the column.
const PENTA = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25, 783.99, 880];
export function noteFreq(col: number, cols: number): number {
  return PENTA[cols < 2 ? 0 : Math.round(col * (PENTA.length - 1) / (cols - 1))];
}

// Piano key under (x, y) for n keys across W, in a band H tall from the top; -1 outside the band.
export function keyIndexAt(x: number, y: number, W: number, bandH: number, n: number): number {
  if (x < 0 || x >= W || y < 0 || y >= bandH) return -1;
  return Math.floor(x / (W / n));
}

// Drum pad under (x, y); pads are a centre and half-size (a square test); -1 for none.
export function padIndexAt(x: number, y: number, pads: { x: number; y: number; h: number }[]): number {
  return pads.findIndex(p => Math.abs(x - p.x) <= p.h && Math.abs(y - p.y) <= p.h);
}

// Follow the Glowing Key: advance only when the key played is the one expected, wrap at the end.
export function nextMelodyStep(step: number, played: number, melody: number[]): number {
  return played === melody[step] ? (step + 1) % melody.length : step;
}

// Launcher grid: n tiles centred in the W x H view, below the gear (top) and above the Home tile band (bottom).
// Picks the column count with the largest tile side; a short last row is centred. Tiles are top-left corners.
export function launcherLayout(n: number, W: number, H: number): { side: number; gap: number; tiles: { x: number; y: number }[] } {
  const U = Math.min(W, H), gap = 0.06 * U, top = 58, bottom = 0.25 * U, areaH = H - top - bottom;
  let cols = 1, side = -Infinity;
  for (let c = 1; c <= n; c++) {
    const r = Math.ceil(n / c), s = Math.min(0.35 * U, (W - (c + 1) * gap) / c, (areaH - (r + 1) * gap) / r);
    if (s >= side) { side = s; cols = c; } // ties go to more columns: fewer rows
  }
  const rows = Math.ceil(n / cols), y0 = top + (areaH - (rows * side + (rows - 1) * gap)) / 2;
  const tiles = Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / cols), inRow = Math.min(cols, n - row * cols), x0 = (W - (inRow * side + (inRow - 1) * gap)) / 2;
    return { x: x0 + (i % cols) * (side + gap), y: y0 + row * (side + gap) };
  });
  return { side, gap, tiles };
}
