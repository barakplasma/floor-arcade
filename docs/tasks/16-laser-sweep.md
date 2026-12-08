# Task 16: Laser Jump and Sweep

Read `docs/tasks/GAME-COMMON.md` first; every rule there applies. Game id: `laser-sweep`. Smoke `PORT=4702`.

## Goal

PRD: "A slow, brightly telegraphed light beam sweeps across the floor. Kids jump over or step around the beam; touching it triggers a playful bounce animation rather than ending the round."

## Behaviour

- Dark floor with a faint bright grid. A beam is a wide (about `0.05 * UNIT`) glowing bar in a saturated colour. Patterns cycle every 20 s: (1) a horizontal bar sweeping top to bottom, (2) a vertical bar sweeping left to right, (3) a long arm rotating slowly around the Floor centre (one turn in 14 s), (4) two parallel bars sweeping in opposite directions. Speed is slow: crossing the Floor takes about 8 s.
- Telegraph: for 2 s before each sweep starts, a pulsing dashed outline shows the lane, and a rising two-note cue plays. During the sweep a soft hum pitch follows the beam position.
- A Contact touching the beam triggers a playful bounce: the beam wobbles (a ripple travels along it), a spring "boing" (a quick falling-then-rising bloop), sparkles at the Contact, and the Contact's spot is surrounded by a ring that fades. The beam keeps moving; nothing ends, resets or gets worse. At most one boing per Contact per 0.6 s.
- A small star trail fills one star for every full sweep completed (no text); after 5 stars a celebration burst, then they reset.
- `window.__laserSweep = { sweeps, boings, pattern }` each frame.

## Logic and tests (`src/laser-sweep-logic.ts`)

`beamAt(pattern, t, W, H)` returns the beam as a segment or rectangle, and `touches(beam, x, y, r)`; test position at `t = 0`, the end of a sweep, rotation wrap, and edge touching.

## Smoke

Hold the mouse still in the middle of the Floor until `boings` increases (at most 20 s); assert it did, and that `sweeps` is a number.
