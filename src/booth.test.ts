import { describe, it, expect } from 'vitest';
import { boothStep, newBooth, RECORD, LOOPS } from './booth';

const DT = 0.125;
describe('boothStep', () => {
  it('stays idle without the button', () => {
    let s = newBooth();
    for (let i = 0; i < 80; i++) s = boothStep(s, DT, false).state;
    expect(s.phase).toBe('idle');
  });
  it('resets when the button is released early', () => {
    let s = newBooth();
    for (let i = 0; i < 6; i++) s = boothStep(s, DT, true).state; // 0.75 s
    for (let i = 0; i < 8; i++) s = boothStep(s, DT, false).state;
    for (let i = 0; i < 6; i++) s = boothStep(s, DT, true).state;
    expect(s.phase).toBe('idle');
  });
  it('runs idle, counting, recording, playing, idle; recording lasts 5 s; playing lasts the told loops', () => {
    let s = newBooth(), clip = 0;
    const secs: Record<string, number> = { counting: 0, recording: 0, playing: 0 }, order = ['idle'], counts = new Set<number>();
    for (let i = 0; i < 2000 && !(order.length > 1 && s.phase === 'idle'); i++) {
      const r = boothStep(s, DT, true, clip);
      if (r.state.phase !== 'idle') secs[r.state.phase] += DT;
      s = r.state;
      if (r.count) counts.add(r.count);
      if (order[order.length - 1] !== s.phase) order.push(s.phase);
      if (s.phase === 'recording' && s.t >= RECORD) clip = 4; // the Game learns the clip length only after recording
    }
    expect(order).toEqual(['idle', 'counting', 'recording', 'playing', 'idle']);
    expect([...counts].sort()).toEqual([1, 2, 3]);
    expect(Math.abs(secs.recording - RECORD)).toBeLessThanOrEqual(DT); // one frame of slack while the Game learns the clip length
    expect(secs.playing).toBeCloseTo(LOOPS * 4, 1);
  });
});
