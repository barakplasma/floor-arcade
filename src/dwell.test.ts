import { describe, it, expect } from 'vitest';
import { Dwell } from './dwell';

const run = (d: Dwell, secs: number, inside: boolean, dt = 0.125) => {
  let fired = 0;
  for (let i = 0; i < Math.round(secs / dt); i++) if (d.update(dt, inside)) fired++;
  return fired;
};

describe('Dwell', () => {
  it('triggers at 2 s and not before', () => {
    const d = new Dwell(2);
    expect(run(d, 1.8, true)).toBe(0);
    expect(run(d, 0.2, true)).toBe(1);
  });
  it('leaving at 1 s then waiting 1 s gives progress 0, no trigger', () => {
    const d = new Dwell(2);
    expect(run(d, 1, true)).toBe(0);
    expect(run(d, 1, false)).toBe(0);
    expect(d.progress).toBeCloseTo(0, 5);
  });
  it('drains gradually', () => {
    const d = new Dwell(2);
    run(d, 1, true); run(d, 0.5, false);
    expect(d.progress).toBeCloseTo(0.25, 5);
  });
  it('mustArrive never triggers when inside from the first frame', () => {
    const d = new Dwell(3, true);
    expect(run(d, 10, true)).toBe(0);
    expect(d.progress).toBe(0);
  });
  it('mustArrive triggers after leave then return', () => {
    const d = new Dwell(3, true);
    run(d, 1, true); run(d, 1.25, false);
    expect(run(d, 3.5, true)).toBe(1);
  });
  it('does not trigger again while staying inside', () => {
    const d = new Dwell(2);
    expect(run(d, 2, true)).toBe(1);
    expect(run(d, 1.8, true)).toBe(0);
  });
  it('mustArrive is disarmed again after triggering', () => {
    const d = new Dwell(1, true);
    run(d, 1.25, false);
    expect(run(d, 1, true)).toBe(1);
    expect(run(d, 5, true)).toBe(0);
  });
  it('mustArrive ignores a brief tracking dropout', () => {
    const d = new Dwell(3, true);
    run(d, 1, true); run(d, 0.25, false);
    expect(run(d, 10, true)).toBe(0);
  });
});
