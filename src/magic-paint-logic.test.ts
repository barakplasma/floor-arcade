import { describe, expect, it } from 'vitest';
import { buttonLayout, crackLines, interpolate, onButton, pushLeaf, stepLeaf, type Leaf } from './magic-paint-logic';
import { Dwell } from './dwell';

const seeded = (s: number) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const leaf = (x: number, y: number): Leaf => ({ x, y, vx: 0, vy: 0, rot: 0, spin: 0, r: 20, hx: x, hy: y, hue: 0 });

describe('interpolate', () => {
  it('leaves no gap larger than the spacing and ends at b', () => {
    const p = interpolate({ x: 0, y: 0 }, { x: 100, y: 0 }, 8);
    expect(p[p.length - 1]).toEqual({ x: 100, y: 0 });
    let prev = 0; for (const q of p) { expect(q.x - prev).toBeLessThanOrEqual(8); prev = q.x; }
  });
  it('gives one point for a zero-length or tiny move', () => {
    expect(interpolate({ x: 5, y: 5 }, { x: 5, y: 5 }, 8)).toEqual([{ x: 5, y: 5 }]);
    expect(interpolate({ x: 0, y: 0 }, { x: 1, y: 0 }, 8)).toHaveLength(1);
  });
});

describe('pushLeaf', () => {
  const c = { x: 100, y: 100, r: 30 };
  it('ignores a far leaf', () => { const l = leaf(300, 100); expect(pushLeaf(l, c, 500)).toBe(false); expect(l.vx).toBe(0); });
  it('pushes away from the Contact even when still', () => { const l = leaf(130, 100); expect(pushLeaf(l, c, 0)).toBe(true); expect(l.vx).toBeGreaterThan(0); expect(Math.abs(l.vy)).toBeLessThan(1e-9); });
  it('adds a perpendicular swirl that grows with speed', () => {
    const a = leaf(130, 100), b = leaf(130, 100); pushLeaf(a, c, 100); pushLeaf(b, c, 1000);
    expect(Math.abs(b.vy)).toBeGreaterThan(Math.abs(a.vy)); expect(a.vy).not.toBe(0);
  });
  it('survives a Contact exactly on the leaf', () => { const l = leaf(100, 100); pushLeaf(l, c, 0); expect(Number.isFinite(l.vx + l.vy)).toBe(true); });
});

describe('stepLeaf', () => {
  it('slows by drag and a slow leaf 0 drifts home', () => {
    const l = leaf(100, 100); l.vx = 400; for (let i = 0; i < 60; i++) stepLeaf(l, 1 / 30, 1);
    expect(Math.hypot(l.vx, l.vy)).toBeLessThan(40); expect(l.x).toBeGreaterThan(100);
    const m = leaf(100, 100); m.x = 160; for (let i = 0; i < 600; i++) stepLeaf(m, 1 / 30, 0);
    expect(Math.abs(m.x - 100)).toBeLessThan(10);
  });
});

describe('crackLines', () => {
  it('makes 3 to 5 arms, each within the max length', () => {
    const r = seeded(5);
    for (let i = 0; i < 100; i++) {
      const s = crackLines(50, 60, r, 100);
      expect(s.length % 3).toBe(0); expect(s.length / 3).toBeGreaterThanOrEqual(3); expect(s.length / 3).toBeLessThanOrEqual(5);
      for (const [x1, y1, x2, y2] of s) { expect(Math.hypot(x1 - 50, y1 - 60)).toBeLessThanOrEqual(101); expect(Math.hypot(x2 - 50, y2 - 60)).toBeLessThanOrEqual(101); }
    }
  });
});

describe('scene buttons', () => {
  for (const [W, H] of [[1280, 720], [720, 1280]]) it(`fit ${W}x${H}, 0.14 UNIT across, no overlap`, () => {
    const b = buttonLayout(W, H), U = Math.min(W, H);
    expect(b).toHaveLength(3);
    for (const x of b) { expect(x.r * 2).toBeCloseTo(0.14 * U); expect(x.x - x.r).toBeGreaterThanOrEqual(0); expect(x.x + x.r).toBeLessThanOrEqual(W); expect(x.y - x.r).toBeGreaterThanOrEqual(0); }
    expect(b[1].x - b[0].x).toBeGreaterThan(2 * b[0].r);
  });
  it('dwells 1 s on a button then triggers once', () => {
    const b = buttonLayout(1280, 720)[1], d = new Dwell(1); let fired = 0;
    for (let i = 0; i < 25; i++) if (d.update(0.1, onButton(b, { x: b.x, y: b.y, r: 0 }))) fired++;
    expect(fired).toBe(2); // 1 s each at 0.1 s steps: frames 10 and 20
    expect(onButton(b, { x: b.x + 500, y: b.y, r: 10 })).toBe(false);
  });
});
