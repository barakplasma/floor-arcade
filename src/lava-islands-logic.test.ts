import { describe, it, expect } from 'vitest';
import { lifeStage, islandAt, placeIsland, type Spot } from './lava-islands-logic';

const seeded = (s: number) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
const overlaps = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r;

describe('lifeStage', () => {
  it('walks rising, steady, wobbling, sinking', () => {
    expect(lifeStage(0, 18)).toBe('rising');
    expect(lifeStage(1.9, 18)).toBe('rising');
    expect(lifeStage(5, 18)).toBe('steady');
    expect(lifeStage(13.9, 18)).toBe('steady');
    expect(lifeStage(14, 18)).toBe('wobbling');
    expect(lifeStage(15.9, 18)).toBe('wobbling');
    expect(lifeStage(16, 18)).toBe('sinking');
    expect(lifeStage(99, 18)).toBe('sinking');
  });
});

describe('islandAt', () => {
  const is = [{ x: 100, y: 100, r: 50 }, { x: 300, y: 100, r: 50 }];
  it('finds the island under a point, or null', () => {
    expect(islandAt(is, 120, 100)).toBe(is[0]);
    expect(islandAt(is, 300, 149)).toBe(is[1]);
    expect(islandAt(is, 200, 100)).toBeNull();
    expect(islandAt([], 1, 1)).toBeNull();
  });
});

describe('placeIsland', () => {
  it('places 4 islands inside the Floor, no overlap, each near another', () => {
    for (let seed = 1; seed < 30; seed++) {
      const rand = seeded(seed), W = 1280, H = 720, list: Spot[] = [];
      for (let i = 0; i < 4; i++) { const s = placeIsland(list, W, H, rand)!; expect(s).not.toBeNull(); list.push(s); }
      for (const a of list) {
        expect(a.x - a.r).toBeGreaterThanOrEqual(0); expect(a.x + a.r).toBeLessThanOrEqual(W);
        expect(a.y - a.r).toBeGreaterThanOrEqual(0); expect(a.y + a.r).toBeLessThanOrEqual(H);
        for (const b of list) if (a !== b) expect(overlaps(a, b)).toBe(false);
      }
      for (const a of list.slice(1)) expect(list.some(b => b !== a && Math.hypot(a.x - b.x, a.y - b.y) <= 0.35 * 720)).toBe(true);
    }
  });
  it('survives a tiny view and a full one', () => {
    const s = placeIsland([], 50, 30, seeded(1))!;
    expect(s.r).toBeLessThanOrEqual(4);
    expect(placeIsland([{ x: 25, y: 15, r: 100 }], 50, 30, seeded(2))).toBeNull();
  });
});
