// Pure logic, no DOM: tests run under Node.
import { Dwell } from './dwell';

export const HOLD = 1, COUNT = 3, RECORD = 5, LOOPS = 2;
export type Phase = 'idle' | 'counting' | 'recording' | 'playing';
export type Booth = { phase: Phase; t: number; dwell: Dwell };
export const newBooth = (): Booth => ({ phase: 'idle', t: 0, dwell: new Dwell(HOLD) });

// One frame. `clip` is the Take's length in seconds, 0 until it is known: recording waits at its end for it.
// Returns the next state and what to draw: count 3/2/1 (0 outside the countdown), progress 0..1 of the current phase.
export function boothStep(s: Booth, dt: number, onButton: boolean, clip = 0): { state: Booth; count: number; progress: number } {
  let { phase, t } = s;
  const dwell = s.dwell, out = (count: number, progress: number) => ({ state: { phase, t, dwell }, count, progress });
  if (phase === 'idle') {
    if (!dwell.update(dt, onButton)) return out(0, dwell.progress);
    phase = 'counting'; t = 0;
    return out(COUNT, 0);
  }
  t += dt;
  if (phase === 'counting') {
    if (t >= COUNT) { phase = 'recording'; t = 0; return out(0, 0); }
    return out(COUNT - Math.floor(t), t / COUNT);
  }
  if (phase === 'recording') {
    if (t >= RECORD && clip > 0) { phase = 'playing'; t = 0; return out(0, 0); }
    return out(0, Math.min(1, t / RECORD));
  }
  if (t >= LOOPS * clip) { phase = 'idle'; t = 0; return out(0, 0); }
  return out(0, t / (LOOPS * clip));
}
