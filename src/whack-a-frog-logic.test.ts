import { describe, expect, it } from 'vitest';
import { addPoint, hit, nextSpawn, padLayout } from './whack-a-frog-logic';

const seeded = (s: number) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);

describe('padLayout', () => {
  for (const [W, H] of [[1280, 720], [720, 1280], [400, 400]]) it(`fits ${W}x${H}`, () => {
    const p = padLayout(W, H);
    expect(p).toHaveLength(6);
    for (const a of p) {
      expect(a.r).toBeGreaterThanOrEqual(0.09 * Math.min(W, H));
      expect(a.x - a.r).toBeGreaterThanOrEqual(0); expect(a.x + a.r).toBeLessThanOrEqual(W);
      expect(a.y - a.r).toBeGreaterThanOrEqual(0); expect(a.y + a.r).toBeLessThanOrEqual(H * 0.86);
    }
    for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) expect(Math.hypot(p[i].x - p[j].x, p[i].y - p[j].y)).toBeGreaterThan(p[i].r * 2);
  });
  it('is 0.11 UNIT on 16:9', () => expect(padLayout(1280, 720)[0].r).toBeCloseTo(79.2));
});

describe('nextSpawn', () => {
  it('waits for the timer', () => expect(nextSpawn({ timer: 1, busy: [] }, 0.5, seeded(1))).toBeNull());
  it('never spawns beyond 3 or on a busy pad', () => {
    const r = seeded(7);
    expect(nextSpawn({ timer: 0, busy: [0, 1, 2] }, 0.1, r)).toBeNull();
    for (let i = 0; i < 200; i++) {
      const b = [0, 1], sp = { timer: 0, busy: b }, c = nextSpawn(sp, 0.1, r);
      expect(c && b.includes(c.pad)).toBeFalsy();
      expect(sp.timer).toBeGreaterThanOrEqual(1); expect(sp.timer).toBeLessThanOrEqual(2);
    }
  });
  it('mixes kinds with about one crab in five', () => {
    const r = seeded(3), n: Record<string, number> = { frog: 0, turtle: 0, crab: 0 };
    for (let i = 0; i < 2000; i++) n[nextSpawn({ timer: 0, busy: [] }, 0, r)!.kind]++;
    expect(n.crab / 2000).toBeGreaterThan(0.15); expect(n.crab / 2000).toBeLessThan(0.25);
    expect(n.frog).toBeGreaterThan(n.turtle); expect(n.turtle).toBeGreaterThan(0);
  });
  it('returns null with no free pad', () => expect(nextSpawn({ timer: 0, busy: [0, 1] }, 0, seeded(2), 2)).toBeNull());
});

describe('hit', () => {
  const pad = { x: 100, y: 100, r: 50 };
  it('counts overlap with the Contact radius', () => {
    expect(hit(pad, { x: 100, y: 100, r: 0 })).toBe(true);
    expect(hit(pad, { x: 170, y: 100, r: 30 })).toBe(true);
    expect(hit(pad, { x: 200, y: 100, r: 30 })).toBe(false);
  });
});

describe('addPoint', () => {
  it('counts up and celebrates on the tenth then resets', () => {
    let n = 0, c = 0;
    for (let i = 0; i < 10; i++) { const r = addPoint(n); n = r.n; if (r.celebrate) c++; }
    expect(c).toBe(1); expect(n).toBe(0); expect(addPoint(4)).toEqual({ n: 5, celebrate: false });
  });
});
