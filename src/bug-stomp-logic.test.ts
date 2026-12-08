import { describe, it, expect } from 'vitest';
import { spawnPoint, stepCreature, reached, offFloor, MUNCH_TIME, type Creature } from './bug-stomp-logic';

const seeded = (s: number) => () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
const mk = (x: number, y: number): Creature => ({ x, y, kind: 0, phase: 0, speed: 100, mode: 'march', t: 0, dx: 0, dy: 0 });
const basket = { x: 500, y: 300, r: 60 };

describe('bug stomp logic', () => {
  it('spawns outside the Floor, on an edge', () => {
    const r = seeded(7);
    for (let i = 0; i < 500; i++) {
      const p = spawnPoint(1000, 600, r);
      expect(p.x < 0 || p.x > 1000 || p.y < 0 || p.y > 600).toBe(true);
      expect(p.x >= -40 && p.x <= 1040 && p.y >= -40 && p.y <= 640).toBe(true);
    }
  });
  it('marching reduces the distance', () => {
    const c = mk(0, 0), d0 = Math.hypot(500, 300);
    stepCreature(c, 0.5, basket);
    expect(Math.hypot(500 - c.x, 300 - c.y)).toBeLessThan(d0);
  });
  it('reached triggers at the basket radius only', () => {
    expect(reached({ x: 500, y: 361 }, basket)).toBe(false);
    expect(reached({ x: 500, y: 360 }, basket)).toBe(true);
  });
  it('munches, then leaves and ends up off the Floor', () => {
    const c = mk(500, 380);
    for (let i = 0; i < 5; i++) stepCreature(c, 0.1, basket);
    expect(c.mode).toBe('munch');
    for (let i = 0; i < MUNCH_TIME * 10 + 1; i++) stepCreature(c, 0.1, basket);
    expect(c.mode).toBe('leave');
    for (let i = 0; i < 300 && !offFloor(c, 1000, 600); i++) stepCreature(c, 0.1, basket);
    expect(offFloor(c, 1000, 600)).toBe(true);
  });
});
