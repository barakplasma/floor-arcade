# Task 18: Lava Floor and Safe Islands

Read `docs/tasks/GAME-COMMON.md` first; every rule there applies. Game id: `lava-islands`. Smoke `PORT=4704`.

## Goal

PRD: "Stepping-stone islands appear across a glowing magma floor. Kids hop from island to island before a stone slowly sinks and reappears nearby."

## Behaviour

- The Floor is animated magma: bright orange and yellow flowing noise (cheap: a few large moving radial gradients plus slow bubbles, no per-pixel work), cool teal stones on top. Keep colours bright for the light floor.
- 4 stepping-stone islands (large, radius about `0.13 * UNIT`, soft rock look with a bold light rim), placed so each is within about `0.35 * UNIT` of another (hopping distance for small children) and never overlapping.
- Each island lives 14 to 22 s. In its last 4 s it visibly wobbles and its colour warms, then slowly sinks into the lava (2 s, shrinking) while a new island rises (grows from nothing over 2 s) at a nearby free spot (within hopping distance of an existing one). There are always at least 3 islands. Nothing ever hurts anyone.
- Contacts on an island make it glow; a Contact on lava makes a soft bubbling "plop" and a few ember sparks (harmless). Moving a Contact (by id) from one island to another counts as a hop: a bright chime, star burst, and a counter of stars along the bottom (up to 8, then a celebration and reset). Hops count at most once per second.
- `window.__lavaIslands = { hops, islands: [{x, y, r}] }` each frame.

## Logic and tests (`src/lava-islands-logic.ts`)

`placeIsland(existing, W, H, rand)` (inside the Floor, no overlap, within hopping distance), `lifeStage(age)` (rising, steady, wobbling, sinking), `islandAt(islands, x, y)`; tests with a seeded random function and edge cases for a very small view.

## Smoke

Read `window.__lavaIslands.islands`; move the mouse onto island A, wait 0.3 s, then onto island B; assert `hops` increased (retry once if an island sank meanwhile).
