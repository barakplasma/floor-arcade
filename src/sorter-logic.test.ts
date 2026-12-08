import { describe, it, expect } from 'vitest';
import { stepItem, push, basketAt, isMatch, respawn, makeBaskets, type Item } from './sorter-logic';

const W = 1000, H = 600, U = 600;
const item = (o: Partial<Item> = {}): Item => ({ x: 500, y: 300, dx: 0, dy: 0, px: 0, py: 0, colour: 0, kind: 0, phase: 0, inside: true, sink: 0, wobble: 0, ...o });
const seq = (...v: number[]) => { let i = 0; return () => v[i++ % v.length]; };

describe('sorter logic', () => {
  it('push speed halves in 1 s', () => {
    const i = item({ px: 200 }); stepItem(i, 1, W, H); expect(i.px).toBeCloseTo(100);
  });
  it('bounces softly off the Floor edge', () => {
    const i = item({ x: 30, px: -300 }); stepItem(i, 0.1, W, H);
    expect(i.px).toBeGreaterThan(0); expect(i.x).toBeGreaterThanOrEqual(0.045 * U);
  });
  it('an item that has not entered yet is not bounced', () => {
    const i = item({ x: -20, dx: 30, inside: false }); stepItem(i, 0.1, W, H);
    expect(i.x).toBeGreaterThan(-20); expect(i.inside).toBe(false);
  });
  it('kick goes away from the Contact, min speed, strike doubles', () => {
    const i = item(); const c = { x: 450, y: 300, r: 40, strike: false };
    expect(push(i, c, null, U)).toBe(true);
    expect(i.px).toBeCloseTo(0.25 * U); expect(i.py).toBeCloseTo(0);
    push(i, { ...c, strike: true }, null, U); expect(i.px).toBeCloseTo(0.5 * U);
    push(i, c, { x: 350, y: 300, dt: 0.1 }, U); expect(i.px).toBeCloseTo(1000 * 1.2);
  });
  it('no kick when not overlapping', () => {
    const i = item(); expect(push(i, { x: 100, y: 100, r: 40, strike: false }, null, U)).toBe(false); expect(i.px).toBe(0);
  });
  it('kick from exactly the same point still moves', () => {
    const i = item(); push(i, { x: 500, y: 300, r: 40, strike: false }, null, U); expect(i.py).toBeLessThan(0);
  });
  it('matches the right basket and not the wrong one', () => {
    const bs = makeBaskets(W, H), b = basketAt(bs, bs[1].x + 5, bs[1].y - 5, U)!;
    expect(b.colour).toBe(1); expect(isMatch(item({ colour: 1 }), b)).toBe(true); expect(isMatch(item({ colour: 2 }), b)).toBe(false);
    expect(basketAt(bs, 500, 300, U)).toBeNull();
  });
  it('respawns on an edge, moving inward', () => {
    for (let e = 0; e < 4; e++) {
      const i = respawn(seq((e + 0.1) / 4, 0.5, 0.3, 0.3), W, H);
      expect(i.x < 0 || i.x > W || i.y < 0 || i.y > H).toBe(true);
      expect(i.inside).toBe(false);
      const cx = i.x + i.dx - W / 2, cy = i.y + i.dy - H / 2;
      expect(Math.abs(cx) < Math.abs(i.x - W / 2) || Math.abs(cy) < Math.abs(i.y - H / 2)).toBe(true);
    }
  });
});
