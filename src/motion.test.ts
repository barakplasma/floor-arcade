import { describe, expect, it } from 'vitest';
import { MOTION_H as H, MOTION_ID_BASE, MOTION_W as W, blobs, diffMask, inPoly, liveMask, motionStep, polyMask, screenChange, trackBlobs } from './motion';

const frame = (v = 100) => new Uint8Array(W * H).fill(v);
const box = (f: Uint8Array, x0: number, y0: number, s: number, v: number) => { for (let y = y0; y < y0 + s; y++) for (let x = x0; x < x0 + s; x++) f[y * W + x] = v; return f; };
const whole = polyMask(W, H, []);

describe('motion', () => {
  it('inPoly: empty polygon is the whole frame, quad tests inside/outside', () => {
    expect(inPoly(0.9, 0.9, [])).toBe(true);
    const q = [[0.2, 0.2], [0.8, 0.2], [0.8, 0.8], [0.2, 0.8]];
    expect(inPoly(0.5, 0.5, q)).toBe(true);
    expect(inPoly(0.1, 0.5, q)).toBe(false);
  });
  it('finds a moving square at its centre', () => {
    const { active } = diffMask(frame(), box(frame(), 20, 10, 8, 200), W, H, whole);
    const b = blobs(active, W, H);
    expect(b).toHaveLength(1);
    expect(b[0].cx).toBeCloseTo(24 / W, 1); expect(b[0].cy).toBeCloseTo(14 / H, 1);
  });
  it('ignores single-cell noise and small flicker', () => {
    const cur = frame(); cur[500] = 255; cur[1500] = 255; box(cur, 40, 20, 2, 130);
    expect(blobs(diffMask(frame(), cur, W, H, whole).active, W, H)).toHaveLength(0);
  });
  it('ignores motion outside the mask', () => {
    const mask = polyMask(W, H, [[0, 0], [0.5, 0], [0.5, 1], [0, 1]]);
    expect(blobs(diffMask(frame(), box(frame(), 60, 10, 8, 200), W, H, mask).active, W, H)).toHaveLength(0);
  });
  it('caps blobs at 4, largest first', () => {
    const cur = frame();
    [[2, 2, 4], [20, 2, 5], [40, 2, 6], [60, 2, 7], [2, 30, 8]].forEach(([x, y, s]) => box(cur, x, y, s, 220));
    const b = blobs(diffMask(frame(), cur, W, H, whole).active, W, H);
    expect(b).toHaveLength(4);
    expect(b[0].area).toBeGreaterThan(b[3].area);
  });
  it('treats a whole-frame change as no motion', () => {
    expect(motionStep(frame(100), frame(200), whole, [], 0, { v: 0 })).toEqual([]);
  });
  it('keeps ids stable while a blob moves, new id for a new blob, expires stale ones', () => {
    const id = { v: 0 };
    let t = trackBlobs([], [{ cx: 0.3, cy: 0.5, area: 20 }], 0, id);
    expect(t[0].id).toBe(MOTION_ID_BASE);
    t = trackBlobs(t, [{ cx: 0.33, cy: 0.5, area: 20 }], 66, id);
    expect(t).toHaveLength(1); expect(t[0].id).toBe(MOTION_ID_BASE);
    t = trackBlobs(t, [{ cx: 0.9, cy: 0.1, area: 20 }], 132, id);
    expect(t.map(x => x.id).sort()).toEqual([MOTION_ID_BASE, MOTION_ID_BASE + 1]);
    t = trackBlobs(t, [], 500, id);
    expect(t).toHaveLength(0);
  });
});

describe('projected picture is not motion', () => {
  it('screenChange marks the changed cell and its neighbours only', () => {
    const prev = new Uint8Array(W * H), cur = new Uint8Array(W * H); cur[10 * W + 10] = 200;
    const c = screenChange(prev, cur, W, H);
    expect(c[10 * W + 10] + c[9 * W + 9] + c[11 * W + 11]).toBe(3);
    expect(c[10 * W + 12]).toBe(0);
    expect(screenChange(prev, prev, W, H).some(v => v)).toBe(false);
  });
  it('liveMask drops camera cells whose Floor point changed, keeps the rest and off-Floor cells', () => {
    const map = new Int32Array(W * H).map((_, i) => i); map[5] = -1;
    const changed = new Uint8Array(W * H); changed[100] = 1;
    const { mask, ignored } = liveMask(whole, map, [new Uint8Array(W * H), changed]);
    expect(mask[100]).toBe(0); expect(mask[101]).toBe(1); expect(mask[5]).toBe(1); expect(ignored).toBe(1);
  });
  it('a game animation under the camera no longer makes a blob', () => {
    const prev = frame(), cur = box(frame(), 20, 10, 8, 200);
    const map = new Int32Array(W * H).map((_, i) => i);
    const { mask } = liveMask(whole, map, [screenChange(prev, cur, W, H)]);
    expect(blobs(diffMask(prev, cur, W, H, mask).active, W, H)).toHaveLength(0);
  });
});
