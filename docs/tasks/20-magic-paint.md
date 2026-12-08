# Task 20: Magic Paint and Leaf Swirl

Read `docs/tasks/GAME-COMMON.md` first; every rule there applies. Game id: `magic-paint`. Smoke `PORT=4706`.

## Goal

PRD: "Zero-goal sensory playground. Crawling or walking leaves glowing watercolor trails, scatters autumn leaves, or cracks virtual ice beneath hands and feet."

## Behaviour

Three scenes in one Game, switched hands-free by three giant round icon buttons along the top edge (each about `0.14 * UNIT`: a paint blob, a leaf, an ice crystal). A Contact held on a button for 1 s switches to that scene (a growing ring shows progress, reuse `Dwell` from `src/dwell.ts`). Start in Paint. The active button glows.

1. **Paint**: every Contact leaves a glowing watercolor trail that slowly fades over about 12 s. Draw into an offscreen canvas at half the stage resolution: each frame fade it a little (`destination-out` with small alpha), stamp soft coloured discs along each Contact's path (interpolate between frames so fast movement leaves no gaps), colour cycles through the rainbow per Contact id and over time. Blend the offscreen canvas onto the stage. Bright colours.
2. **Leaves**: about 40 autumn leaves (orange, red, yellow, brown outlines made with simple paths) rest on the Floor; Contacts push them away with a swirl (leaf velocity away from the Contact plus a perpendicular component proportional to the Contact's speed), they spin, slow down by drag, and a few drift back to rest. Cap at 50.
3. **Ice**: a bright frosty blue ice sheet covers the Floor. A Contact cracks it: on entering a new spot (and at most every 0.15 s per Contact) add a crack, a branching set of 3 to 5 thin white lines up to `0.15 * UNIT` long, with a soft crunch sound (short noise burst); cracks persist for 20 s then fade, and the ice slowly "heals". Cap the stored cracks at 200.

All three: no goal, no score. Scene switching resets that scene's contents.
`window.__magicPaint = { scene: 'paint'|'leaves'|'ice', marks }` each frame (`marks` = trail stamps, moved leaves or cracks made, whichever applies).

## Logic and tests (`src/magic-paint-logic.ts`)

`interpolate(a, b, spacing)` (points along a segment), `pushLeaf(leaf, contact, speed)`, `crackLines(x, y, rand)`, scene switch dwell; tests with a seeded random function.

## Smoke

Drag the mouse across the Floor and assert `marks` increased in Paint; dwell on the leaf button (read the button position from `window.__magicPaint.buttons`) and drag again; then the ice button; assert `scene` changes each time and `marks` increases in each scene.
