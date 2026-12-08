import { describe, it, expect } from 'vitest';
import { themeOf, THEMES, makePad, padStep, makeChest, chestState } from './aquarium-logic';

const pad = () => { const p = makePad(0.5, 0.5); p.rx = p.x = 500; p.ry = p.y = 300; return p; };

describe('themeOf', () => {
  it('finds each theme and falls back to Koi Pond', () => {
    for (const n of Object.keys(THEMES)) expect(themeOf(n).name).toBe(n);
    expect(themeOf('nope').name).toBe('koi');
    expect(themeOf(undefined).name).toBe('koi');
    expect(themeOf('toString').name).toBe('koi');
  });
});

describe('padStep', () => {
  it('is pushed away by a contact, flags the touch once, and settles back', () => {
    const p = pad(); let began = 0;
    for (let i = 0; i < 20; i++) if (padStep(p, 0.05, [{ x: 480, y: 300, r: 20 }], 60, 0)) began++;
    expect(began).toBe(1);
    expect(p.x).toBeGreaterThan(510);
    expect(p.dip).toBeGreaterThan(0.5);
    for (let i = 0; i < 400; i++) padStep(p, 0.05, [], 60, 0);
    expect(Math.hypot(p.x - 500, p.y - 300)).toBeLessThan(1);
    expect(p.dip).toBeLessThan(0.01);
  });
  it('ignores a far contact', () => {
    const p = pad();
    expect(padStep(p, 0.05, [{ x: 900, y: 900, r: 20 }], 60, 0)).toBe(false);
  });
});

describe('chestState', () => {
  it('needs 0.5 s to open', () => {
    const s = makeChest();
    for (let i = 0; i < 4; i++) expect(chestState(s, 0.1, true)).toBe(false);
    expect(s.phase).toBe('closed');
    expect(chestState(s, 0.1, true)).toBe(true);
    expect(s.phase).toBe('opening');
  });
  it('a broken hold starts over', () => {
    const s = makeChest();
    chestState(s, 0.4, true); chestState(s, 0.1, false); chestState(s, 0.4, true);
    expect(s.phase).toBe('closed');
  });
  it('closes by itself after 5 s and can reopen', () => {
    const s = makeChest(); chestState(s, 0.5, true);
    for (let i = 0; i < 40; i++) chestState(s, 0.1, false);
    expect(s.phase).toBe('open'); expect(s.lid).toBe(1);
    for (let i = 0; i < 12; i++) chestState(s, 0.1, false);
    expect(s.phase === 'closing' || s.phase === 'closed').toBe(true);
    for (let i = 0; i < 10; i++) chestState(s, 0.1, false);
    expect(s.phase).toBe('closed'); expect(s.lid).toBe(0);
    chestState(s, 0.5, true);
    expect(['opening', 'open']).toContain(s.phase);
  });
});
