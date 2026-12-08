import { describe, it, expect } from 'vitest';
import { Ring, containFit } from './booth';

describe('Ring', () => {
  it('warms up, then returns the frame from about DELAY ago', () => {
    const r = new Ring<number>(5, 100);
    for (let i = 0; i <= 40; i++) r.push(i / 12, i); // 0 .. 3.33 s
    expect(r.delayed(3.33)).toBeNull();
    expect(r.buffered(3.33)).toBeCloseTo(3.33, 1);
    for (let i = 41; i <= 90; i++) r.push(i / 12, i);
    const now = 90 / 12; // 7.5 s
    expect(r.delayed(now)).toBe(30); // t = 2.5 s
  });
  it('evicts frames no longer needed and returns them', () => {
    const r = new Ring<number>(5, 100), gone: number[] = [];
    for (let i = 0; i <= 120; i++) gone.push(...r.push(i / 12, i));
    expect(gone.length + r.length).toBe(121);
    expect(r.length).toBeLessThanOrEqual(5 * 12 + 2);
    expect(r.delayed(10)).toBe(60);
  });
  it('caps memory and clears', () => {
    const r = new Ring<number>(5, 10), gone: number[] = [];
    for (let i = 0; i < 50; i++) gone.push(...r.push(i * 0.01, i));
    expect(r.length).toBe(10);
    expect(gone.length).toBe(40);
    expect(r.clear().length).toBe(10);
    expect(r.length).toBe(0);
  });
});
describe('containFit', () => {
  it('letterboxes without cropping', () => {
    expect(containFit(16, 9, 800, 800)).toEqual({ x: 0, y: 175, w: 800, h: 450 });
    expect(containFit(16, 9, 1600, 450)).toEqual({ x: 400, y: 0, w: 800, h: 450 });
  });
});
