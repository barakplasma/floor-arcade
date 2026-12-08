# Task 21: Colour Spots

Read `docs/tasks/GAME-COMMON.md` first; every rule there applies. Game id: `colour-spots`. Smoke `PORT=4707`.

## Goal

PRD (Color & Shape Twister): "Projects large primary-color shapes (Red Circle, Blue Square, Yellow Star). Voice and visual cues prompt kids to stand on a matching color/shape, celebrating once all prompted spots are occupied." Use the product name **Colour Spots** everywhere (never "Twister", it is a trademark). Add the **Colour Spot** term to `GLOSSARY.md`.

## Behaviour

- 5 large spots scattered on a dark floor so they do not overlap (radius about `0.12 * UNIT`), each a bold coloured shape with a white outline: red circle, blue square, yellow star, plus green triangle and purple heart or diamond.
- A round: the game picks N distinct spots to prompt, where N = `S.playerCapacity` (1 or 2). The cue is both visual and spoken: a big banner at the top shows the colour swatch and shape icon for each prompted spot, the prompted spots pulse and glow, and `say()` speaks "Stand on the red circle" (or "Red circle and blue square" for 2). Repeat the voice cue every 12 s while waiting.
- A spot counts as occupied when a Contact has been inside it for 0.4 s continuously (hand or foot or mouse, any Contact; occupancy can be by any Contact because the system cannot tell children apart). When all prompted spots are occupied at the same time: celebration (confetti burst, rising arpeggio, spots dance), `say()` "Hooray!", then a new round after 3 s. Wrong spots are simply ignored (they sparkle softly when touched, no buzzer).
- If a round has been waiting 40 s the prompted spots start glowing more strongly (a hint), nothing else.
- `window.__colourSpots = { rounds, prompted: [index...], spots: [{x, y, r}] }` each frame.

## Logic and tests (`src/colour-spots-logic.ts`)

`placeSpots(n, W, H, rand)` (no overlap, inside the Floor, leaves the Launcher-sized margin), `pickPrompt(n, spots, rand)`, `occupied(spot, contacts, dwellState, dt)`, `cueText(prompted, spots)` (the spoken sentence), `allOccupied(...)`; tests: sentence for 1 and 2 spots, distinct picks, dwell needs 0.4 s, round completes only when all are held at once.

## Smoke

Read `prompted` and `spots` from `window.__colourSpots`; hold the mouse on the (single) prompted spot for 1 s; assert `rounds` increased (with `playerCapacity` 1; set it via the panel select `#playerCapacity` first, and restore 2 afterwards).
