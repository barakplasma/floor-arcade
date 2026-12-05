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
