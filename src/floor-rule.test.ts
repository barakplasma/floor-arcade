import { describe, expect, it } from 'vitest';
import { floorDetections } from './floor-rule';

type P = { x: number; y: number; visibility?: number };
// A body with every landmark hidden at the origin, then overrides by index.
const body = (over: Record<number, P>): P[] => Array.from({ length: 33 }, (_, i) => over[i] ?? { x: 0, y: 0, visibility: 0 });
const standing = body({
  15: { x: 0.3, y: 0.5 }, 16: { x: 0.7, y: 0.5 },            // wrists hanging at the hips
  25: { x: 0.4, y: 0.7 }, 26: { x: 0.6, y: 0.7 },            // knees
  27: { x: 0.4, y: 0.9, visibility: 0.9 }, 28: { x: 0.6, y: 0.9, visibility: 0.9 },
});
const hands = (palms: { cx: number; cy: number }[], poses: P[][]) => floorDetections(palms, poses).filter(d => d.kind === 'hand');

describe('floorDetections', () => {
  it('feet: an ankle at visibility 0.5 is a foot, one at 0.49 is not', () => {
    const b = body({ 27: { x: 0.4, y: 0.9, visibility: 0.5 }, 28: { x: 0.6, y: 0.9, visibility: 0.49 } });
    expect(floorDetections([], [b])).toEqual([{ kind: 'foot', cx: 0.4, cy: 0.9 }]);
  });
  it('whose hand: a palm within 0.08 of a wrist belongs to that body, one farther away has none', () => {
    expect(hands([{ cx: 0.3, cy: 0.52 }], [standing])).toEqual([]);                  // owned, above knee: dropped
    expect(hands([{ cx: 0.3, cy: 0.62 }], [standing])).toHaveLength(1);              // 0.12 from the wrist: no owner, kept
    expect(hands([{ cx: 0.5, cy: 0.52 }], [standing])).toHaveLength(1);              // between the wrists: no owner, kept
  });
  it('hand with no body: kept even high up', () => {
    expect(hands([{ cx: 0.5, cy: 0.1 }], [])).toEqual([{ kind: 'hand', cx: 0.5, cy: 0.1 }]);
  });
  it('hand with a body: kept at the higher knee, dropped above it', () => {
    // wrist moved to the palm so the palm is owned
    const at = (cy: number) => hands([{ cx: 0.3, cy }], [standing.map((p, i) => (i === 15 ? { x: 0.3, y: cy } : p))]).length;
    expect(at(0.7)).toBe(1);
    expect(at(0.69)).toBe(0);
  });
  it('standing child with arms hanging gives two feet and no hands', () => {
    const r = floorDetections([{ cx: 0.31, cy: 0.52 }, { cx: 0.69, cy: 0.52 }], [standing]);
    expect(r.map(d => d.kind)).toEqual(['foot', 'foot']);
  });
  it('no bodies, two palms gives two hands', () => {
    expect(floorDetections([{ cx: 0.2, cy: 0.3 }, { cx: 0.8, cy: 0.3 }], []).map(d => d.kind)).toEqual(['hand', 'hand']);
  });
});
