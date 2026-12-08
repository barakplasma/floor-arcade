import { describe, it, expect } from 'vitest';
import { stepBall, kick, goalAt, type Ball } from './toddler-soccer-logic';

const W = 1000, H = 600;
const mk = (o: Partial<Ball> = {}): Ball => ({ x: 500, y: 300, vx: 0, vy: 0, r: 54, spin: 0, ...o });

describe('stepBall', () => {
  it('drag halves the speed in about 1.5 s', () => {
    const b = mk({ vx: 200 });
    for (let i = 0; i < 150; i++) stepBall(b, 0.01, W, H);
    expect(Math.hypot(b.vx, b.vy)).toBeCloseTo(100, 0);
  });
  it('bounces off a side wall with restitution 0.7', () => {
    const b = mk({ x: W - 54.01, vx: 100 });
    stepBall(b, 0.001, W, H);
    expect(b.vx).toBeLessThan(0); expect(Math.abs(b.vx)).toBeCloseTo(70, 0);
    expect(b.x).toBeLessThanOrEqual(W - b.r);
  });
  it('bounces off the top edge outside the mouth but not inside it', () => {
    const a = mk({ x: 100, y: 50, vy: -100 }); stepBall(a, 0.001, W, H);
    expect(a.vy).toBeGreaterThan(0);
    const m = mk({ x: 500, y: 50, vy: -100 }); stepBall(m, 0.001, W, H);
    expect(m.vy).toBeLessThan(0);
  });
  it('caps the speed', () => {
    const b = mk({ vx: 9999 }); stepBall(b, 0.001, W, H);
    expect(Math.hypot(b.vx, b.vy)).toBeLessThanOrEqual(1.2 * 600 + 1e-6);
  });
});

describe('kick', () => {
  it('sends the ball away from the Contact', () => {
    const b = mk(); expect(kick(b, { x: 500, y: 360, r: 30 }, undefined, 0.016, false, 600)).toBe(true);
    expect(b.vy).toBeLessThan(0); expect(Math.abs(b.vx)).toBeLessThan(1e-6);
    expect(Math.hypot(b.vx, b.vy)).toBeCloseTo(0.35 * 600 * 1.2, 3);
  });
  it('misses when apart, uses own speed, doubles on a strike', () => {
    expect(kick(mk(), { x: 0, y: 0, r: 10 }, undefined, 0.016, false, 600)).toBe(false);
    const fast = mk(); kick(fast, { x: 500, y: 350, r: 30 }, { x: 500, y: 50 }, 1, false, 600);
    expect(Math.hypot(fast.vx, fast.vy)).toBeCloseTo(360, 3);
    const s = mk(), n = mk();
    kick(s, { x: 500, y: 350, r: 30 }, undefined, 1, true, 600); kick(n, { x: 500, y: 350, r: 30 }, undefined, 1, false, 600);
    expect(Math.hypot(s.vx, s.vy)).toBeCloseTo(2 * Math.hypot(n.vx, n.vy), 3);
  });
  it('a Contact exactly on the ball still pushes it and the ball ends outside', () => {
    const b = mk(); kick(b, { x: 500, y: 300, r: 30 }, undefined, 0.016, false, 600);
    expect(Math.hypot(b.x - 500, b.y - 300)).toBeCloseTo(84, 3);
  });
});

describe('goalAt', () => {
  it('counts only through the mouth', () => {
    expect(goalAt(mk({ x: 500, y: 5 }), W, H)).toBe('top');
    expect(goalAt(mk({ x: 500, y: H - 5 }), W, H)).toBe('bottom');
    expect(goalAt(mk({ x: 100, y: 5 }), W, H)).toBeNull();
    expect(goalAt(mk({ x: 500, y: 300 }), W, H)).toBeNull();
  });
});
