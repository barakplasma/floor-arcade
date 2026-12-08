import { describe, it, expect } from 'vitest';
import { placeSpots, pickPrompt, occupied, isHeld, cueText, allOccupied } from './colour-spots-logic';

const seeded = (s = 1) => () => (s = (s * 16807) % 2147483647) / 2147483647;

describe('placeSpots', () => {
  it('places 5 non-overlapping spots inside the Floor', () => {
    for (const [W, H] of [[1280, 720], [720, 1280], [400, 400]]) for (let s = 1; s < 20; s++) {
      const sp = placeSpots(5, W, H, seeded(s));
      expect(sp).toHaveLength(5);
      for (const a of sp) {
        expect(a.x - a.r).toBeGreaterThan(0); expect(a.x + a.r).toBeLessThan(W);
        expect(a.y - a.r).toBeGreaterThan(0); expect(a.y + a.r).toBeLessThan(H);
        for (const b of sp) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(2 * a.r);
      }
    }
  });
});

describe('pickPrompt', () => {
  const sp = placeSpots(5, 1280, 720, seeded(3));
  it('picks distinct spots, even with a rand that returns 0 or nearly 1', () => {
    for (const r of [seeded(7), () => 0, () => 0.999999]) for (const n of [1, 2]) {
      expect(new Set(pickPrompt(n, sp, r)).size).toBe(n);
    }
  });
  it('never picks more than there are spots', () => expect(pickPrompt(9, sp)).toHaveLength(5));
});

describe('occupied', () => {
  const s = { x: 100, y: 100, r: 50 };
  it('needs 0.4 s inside', () => {
    let h = 0;
    h = occupied(s, [{ x: 110, y: 100 }], h, 0.3); expect(isHeld(h)).toBe(false);
    h = occupied(s, [{ x: 110, y: 100 }], h, 0.15); expect(isHeld(h)).toBe(true);
  });
  it('drains when empty and ignores contacts outside', () => {
    expect(occupied(s, [{ x: 300, y: 100 }], 0.3, 0.1)).toBeCloseTo(0.1);
    expect(occupied(s, [], 0.05, 0.1)).toBe(0);
  });
});

describe('cueText and allOccupied', () => {
  it('speaks 1 and 2 spots', () => {
    expect(cueText([0])).toBe('Stand on the red circle');
    expect(cueText([1, 2])).toBe('Blue square and yellow star');
  });
  it('completes only when all prompted are held at once', () => {
    expect(allOccupied([0, 1], [0.5, 0.1, 0, 0, 0])).toBe(false);
    expect(allOccupied([0, 1], [0.5, 0.4, 0, 0, 0])).toBe(true);
    expect(allOccupied([], [])).toBe(false);
  });
});
