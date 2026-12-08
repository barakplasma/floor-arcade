# Task 17: Whack-a-Frog

Read `docs/tasks/GAME-COMMON.md` first; every rule there applies. Game id: `whack-a-frog`. Smoke `PORT=4703`.

## Goal

PRD: "Friendly frogs and turtles pop out of lily pads. Stomping a frog makes it splash happily (+1 point); gentle crabs serve as harmless decoys that giggle when stepped on."

## Behaviour

- A pond: bright water, 6 large lily pads (radius about `0.11 * UNIT`, 3 by 2 arranged to fit the Floor, centred).
- Every 1 to 2 s a random free pad spawns a creature that rises out of it: frog (most often), turtle (sometimes, takes 2 touches shown by its shell cracking into a happy face), or crab (decoy, about one in five). It stays visible for 3 s with a gentle bob, then sinks away on its own (no penalty). At most 3 creatures at once.
- Touch (any Contact overlapping the creature's pad circle) or Strike on a frog or turtle makes it splash happily: water ripple, a happy croak (a short pitch glide), the point adds a star. Touching a crab makes it giggle (a quick wobble and a giggle sound of 3 rising short notes); no points lost, no penalty.
- Points are shown as lily flowers blooming on a row at the bottom, one per point, up to 10, then a celebration (fireworks of sparkles, a little tune) and the row resets. No digits.
- `window.__whackAFrog = { splashes, giggles, alive }` each frame.

## Logic and tests (`src/whack-a-frog-logic.ts`)

`padLayout(W, H)` for the six pads (fits 16:9 and portrait), `nextSpawn(state, dt, rand)` spawn rules (max 3, never on a busy pad, crab ratio), `hit(creature, contact)`; tests with a seeded random function.

## Smoke

Poll `window.__whackAFrog.alive`; when a creature exists, find its pad (expose pad centres as `window.__whackAFrog.pads` and creatures as `creatures: [{x, y, kind}]`), move the mouse onto a frog's pad; assert `splashes` increased within 20 s.
