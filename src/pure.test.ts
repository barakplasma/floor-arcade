import { describe, expect, it } from 'vitest';
import { associate, solveHomography } from './pure';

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
