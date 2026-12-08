import { describe, expect, it } from 'vitest';
import { associate, bubbleGrid, coverFit, keyIndexAt, launcherLayout, nextMelodyStep, noteFreq, padIndexAt, solveHomography } from './pure';

const apply = (h: number[], [x, y]: number[]) => {
  const w = h[6] * x + h[7] * y + h[8];
  return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w];
};

describe('solveHomography', () => {
  it('maps each of four source points to its target', () => {
    const src = [[0.21, 0.18], [0.83, 0.22], [0.9, 0.87], [0.12, 0.8]];
    const dst = [[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]];
    const h = solveHomography(src, dst)!;
    expect(h).not.toBeNull();
    src.forEach((p, i) => {
      const [u, v] = apply(h, p);
      expect(Math.abs(u - dst[i][0])).toBeLessThan(1e-9);
      expect(Math.abs(v - dst[i][1])).toBeLessThan(1e-9);
    });
  });

  it('maps the centre of a square to the centre of the target square', () => {
    const sq = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const dst = [[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]];
    const [u, v] = apply(solveHomography(sq, dst)!, [0.5, 0.5]);
    expect(Math.abs(u - 0.5)).toBeLessThan(1e-9);
    expect(Math.abs(v - 0.5)).toBeLessThan(1e-9);
  });

  it('returns null when all source points are collinear', () => {
    const line = [[0, 0], [1, 1], [2, 2], [3, 3]];
    expect(solveHomography(line, [[0, 0], [1, 0], [1, 1], [0, 1]])).toBeNull();
  });
});

describe('associate', () => {
  const tracks = [
    { id: 0, cx: 0.1, cy: 0.1 }, { id: 1, cx: 0.9, cy: 0.1 },
    { id: 2, cx: 0.9, cy: 0.9 }, { id: 3, cx: 0.1, cy: 0.9 },
  ];
  const moved = tracks.map(t => ({ cx: t.cx + 0.02, cy: t.cy + 0.02 }));

  it('gives each moved detection its own original track', () => {
    expect(associate(tracks, moved, 0.1)).toEqual(tracks);
  });

  it('matches correctly when detections come in a different order', () => {
    const order = [2, 0, 3, 1];
    const res = associate(tracks, order.map(i => moved[i]), 0.1);
    expect(res).toEqual(order.map(i => tracks[i]));
  });

  it('returns null for a detection beyond maxDist of every track', () => {
    expect(associate(tracks, [{ cx: 0.5, cy: 0.5 }], 0.1)).toEqual([null]);
  });

  it('gives a track to only one of two nearby detections', () => {
    const res = associate([tracks[0]], [{ cx: 0.11, cy: 0.1 }, { cx: 0.12, cy: 0.1 }], 0.1);
    expect(res).toEqual([tracks[0], null]);
  });

  it('returns all null when there are no tracks', () => {
    expect(associate([], moved, 0.1)).toEqual([null, null, null, null]);
  });
});

describe('coverFit', () => {
  it('same aspect fills the screen exactly', () => {
    expect(coverFit(1280, 720, 640, 360)).toEqual({ x: 0, y: 0, w: 640, h: 360 });
  });
  it('wide picture on a tall screen crops the sides', () => {
    const r = coverFit(1280, 720, 400, 800);
    expect(r.h).toBe(800); expect(r.w).toBeGreaterThan(400); expect(r.x).toBeLessThan(0);
    expect(r.x + r.w / 2).toBeCloseTo(200);
  });
  it('tall picture on a wide screen crops top and bottom', () => {
    const r = coverFit(720, 1280, 800, 400);
    expect(r.w).toBe(800); expect(r.h).toBeGreaterThan(400); expect(r.y).toBeLessThan(0);
    expect(r.y + r.h / 2).toBeCloseTo(200);
  });
});

describe('bubbleGrid', () => {
  it('gives 6 x 4 at 16:9 with big bubbles', () => {
    const g = bubbleGrid(1280, 720);
    expect([g.cols, g.rows]).toEqual([6, 4]);
    expect(g.d).toBeGreaterThanOrEqual(0.12 * 720);
  });
  it('keeps bubbles big on odd shapes', () => {
    for (const [w, h] of [[400, 800], [3000, 500], [200, 200]]) expect(bubbleGrid(w, h).d).toBeGreaterThanOrEqual(0.12 * Math.min(w, h));
  });
});

describe('noteFreq', () => {
  it('rises left to right across the pentatonic scale', () => {
    const f = [0, 1, 2, 3, 4, 5].map(c => noteFreq(c, 6));
    expect(f).toEqual([...f].sort((a, b) => a - b));
    expect(noteFreq(0, 6)).toBeCloseTo(261.63);
    expect(noteFreq(5, 6)).toBeCloseTo(880);
    expect(noteFreq(0, 1)).toBeCloseTo(261.63);
  });
});

describe('keyIndexAt', () => {
  it('maps x to a key inside the band and -1 outside', () => {
    expect(keyIndexAt(0, 0, 800, 400, 8)).toBe(0);
    expect(keyIndexAt(799, 399, 800, 400, 8)).toBe(7);
    expect(keyIndexAt(250, 100, 800, 400, 8)).toBe(2);
    expect(keyIndexAt(100, 400, 800, 400, 8)).toBe(-1);
    expect(keyIndexAt(-1, 100, 800, 400, 8)).toBe(-1);
    expect(keyIndexAt(800, 100, 800, 400, 8)).toBe(-1);
  });
});

describe('padIndexAt', () => {
  const pads = [{ x: 100, y: 500, h: 50 }, { x: 300, y: 500, h: 50 }];
  it('finds the pad or -1', () => {
    expect(padIndexAt(100, 500, pads)).toBe(0);
    expect(padIndexAt(349, 451, pads)).toBe(1);
    expect(padIndexAt(200, 500, pads)).toBe(-1);
  });
});

describe('nextMelodyStep', () => {
  const m = [0, 0, 4];
  it('advances on the right key, stays on a wrong key, wraps at the end', () => {
    expect(nextMelodyStep(0, 0, m)).toBe(1);
    expect(nextMelodyStep(1, 3, m)).toBe(1);
    expect(nextMelodyStep(2, 4, m)).toBe(0);
  });
});

describe('launcherLayout', () => {
  type L = ReturnType<typeof launcherLayout>;
  const inside = (l: L, W: number, H: number) => l.tiles.every(t => t.x >= 0 && t.y >= 0 && t.x + l.side <= W && t.y + l.side <= H);
  const overlap = (l: L) =>
    l.tiles.some((a, i) => l.tiles.some((b, j) => i < j && a.x < b.x + l.side && b.x < a.x + l.side && a.y < b.y + l.side && b.y < a.y + l.side));
  it('puts one tile in the centre, capped at 0.35 * UNIT', () => {
    const l = launcherLayout(1, 1280, 720);
    expect(l.side).toBeCloseTo(0.35 * 720);
    expect(l.tiles[0].x + l.side / 2).toBeCloseTo(640);
  });
  it('lays four tiles at 16:9 in one row', () => {
    expect(new Set(launcherLayout(4, 1280, 720).tiles.map(t => t.y)).size).toBe(1);
  });
  it.each([[1280, 720], [390, 844]])('fits thirteen tiles with no overlap at %ix%i', (W, H) => {
    const l = launcherLayout(13, W, H);
    expect(l.side).toBeGreaterThan(0);
    expect(inside(l, W, H)).toBe(true);
    expect(overlap(l)).toBe(false);
  });
  it('centres a short last row', () => {
    const W = 1280, l = launcherLayout(13, W, 720), lastY = l.tiles[12].y;
    const row = l.tiles.filter(t => t.y === lastY), k = row.length;
    expect(k).toBeLessThan(l.tiles.filter(t => t.y === l.tiles[0].y).length);
    expect(row[0].x + (k * l.side + (k - 1) * l.gap) / 2).toBeCloseTo(W / 2);
  });
});
