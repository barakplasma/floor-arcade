import { describe, it, expect } from 'vitest';
import { beamAt, touches, phaseAt } from './laser-sweep-logic';

describe('beamAt', () => {
  it('starts at the top / left at u = 0', () => {
    expect(beamAt(0, 0, 100, 50)[0]).toEqual({ x1: 0, y1: 0, x2: 100, y2: 0 });
    expect(beamAt(1, 0, 100, 50)[0]).toEqual({ x1: 0, y1: 0, x2: 0, y2: 50 });
  });
  it('ends at the bottom / right at u = 1', () => {
    expect(beamAt(0, 1, 100, 50)[0].y1).toBe(50);
    expect(beamAt(1, 1, 100, 50)[0].x1).toBe(100);
  });
  it('rotation wraps: a full turn equals the start, always through the centre', () => {
    const a = beamAt(2, 0, 100, 50)[0], b = beamAt(2, 1, 100, 50)[0];
    expect(b.x1).toBeCloseTo(a.x1); expect(b.y1).toBeCloseTo(a.y1);
    expect((a.x1 + a.x2) / 2).toBeCloseTo(50); expect((a.y1 + a.y2) / 2).toBeCloseTo(25);
  });
  it('two bars move in opposite directions', () => {
    const [h, v] = beamAt(3, 0.25, 100, 100);
    expect(h.y1).toBe(25); expect(v.x1).toBe(75);
  });
});

describe('touches', () => {
  const b = { x1: 0, y1: 10, x2: 100, y2: 10 };
  it('hits on the bar and just at the edge', () => {
    expect(touches(b, 50, 10, 0, 4)).toBe(true);
    expect(touches(b, 50, 16, 4, 4)).toBe(true); // 6 = width/2 + r exactly
    expect(touches(b, 50, 16.1, 4, 4)).toBe(false);
  });
  it('misses past the segment end', () => {
    expect(touches(b, 110, 10, 2, 4)).toBe(false);
  });
});

describe('phaseAt', () => {
  it('telegraphs for 2 s, then sweeps 8 s, then the next sweep begins', () => {
    expect(phaseAt(0)).toMatchObject({ pattern: 0, telegraph: true, u: 0, sweep: 0 });
    expect(phaseAt(6)).toMatchObject({ telegraph: false, u: 0.5 });
    expect(phaseAt(10)).toMatchObject({ pattern: 0, telegraph: true, sweep: 1 });
    expect(phaseAt(20).pattern).toBe(1);
    expect(phaseAt(40).pattern).toBe(2);
  });
  it('wraps after all four patterns and keeps counting sweeps', () => {
    expect(phaseAt(92)).toMatchObject({ pattern: 0, sweep: 8 });
  });
});
