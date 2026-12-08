# Task 19: Bug and Robot Stomp

Read `docs/tasks/GAME-COMMON.md` first; every rule there applies. Game id: `bug-stomp`. Smoke `PORT=4705`.

## Goal

PRD: "Slow-moving cartoon bugs or friendly wind-up bots march toward a central picnic basket or toy castle; kids run around stomping them into confetti before they reach the center."

## Behaviour

- The Floor is a bright picnic cloth (a big bold gingham pattern drawn cheaply with a few translucent rectangles) with a large central picnic basket (radius about `0.12 * UNIT`).
- Every 1.5 to 3 s a creature spawns just outside a random edge and marches slowly toward the basket (about `0.07 * UNIT` per second), wobbling its legs. Types: a round ladybird bug, a wind-up robot with a turning key, a friendly beetle. Radius about `0.07 * UNIT` (at least `0.12 * UNIT` hit radius). At most 6 alive.
- A Contact overlapping a creature squashes it into confetti (about 25 particles) with a pop sound (rising bloop); a Strike makes a bigger burst. Each squash adds a star on a row at the top (up to 10, celebration, reset).
- If a creature reaches the basket it does not hurt anything: it munches briefly (basket wobbles, a giggle sound), then waddles away and out of the Floor. There is no failure state.
- `window.__bugStomp = { stomped, munched, alive }` each frame, plus `creatures: [{x, y}]`.

## Logic and tests (`src/bug-stomp-logic.ts`)

`spawnPoint(W, H, rand)` (always outside the Floor on an edge), `stepCreature(c, dt, target)` and `reached(c, target)`; tests with a seeded random function: spawn is always on an edge, marching reduces the distance, `reached` triggers at the basket radius.

## Smoke

Poll `creatures`, move the mouse onto the first creature, assert `stomped` increased within 20 s.
