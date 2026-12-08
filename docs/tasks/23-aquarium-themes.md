# Task 23: Aquarium themes, lily pads and treasure chests

Read `docs/tasks/GAME-COMMON.md` first; every rule there applies. Game id: `aquarium-themes`. Smoke `PORT=4709`.

## Goal

PRD (Aquarium and Pond, expanded): "Fish swim toward reaching hands and scatter with bubbles on floor slaps. Adds interactive lily pads, opening treasure chests, and switchable themes (Koi Pond, Deep Sea, Outer Space)." Today only the Koi Pond fish exist. Edit `src/games/aquarium.ts` (this is the only task that does, so conflicts are not a worry), keep every current behaviour and the existing smoke check (`scripts/games/aquarium.mjs`) passing.

## Behaviour

- Setting `aquariumTheme`: select `#aquariumTheme` in the panel under the Aquarium controls with `Koi Pond` (default), `Deep Sea`, `Outer Space`; stored in `S`, applied on change without reloading. A theme changes the background palette, the creatures and the decorations; all colours stay bright (light-floor rule in GAME-COMMON). Switching resets creatures gently (fade in).
  - **Koi Pond**: today's koi on teal water, plus the new lily pads and chest below.
  - **Deep Sea**: bright cyan to blue water with light rays, fish replaced by bright jellyfish (pulsing bells, trailing tentacles) and small colourful reef fish; bubbles; chest is a sunken chest with a glowing lock.
  - **Outer Space**: dark purple background with bright stars, creatures are flying saucers, little rockets and comets that swim like fish do; the pads are small planets; the chest is a glowing crate.
- **Lily pads** (Koi Pond; planets in Space, coral in Deep Sea): 4 large pads (radius about `0.09 * UNIT`) floating with a slow drift. A Contact over a pad pushes it away and makes it tilt and dip with a ripple and a soft splash sound; pads settle back slowly. Fish are not scared by pads.
- **Treasure chest**: one chest (about `0.14 * UNIT` wide) placed in the lower third. A Contact on it for 0.5 s opens it: the lid animates open, a burst of coins or gems (about 20 particles, capped) with bubbles rises, a rising sparkle chime plays, and a few extra fish swim up toward the chest. It closes by itself after 5 s and can be reopened.
- `window.__aquarium = { theme, chestOpens, padTouches }` each frame (add to whatever the existing smoke reads, do not remove anything).

## Logic and tests (`src/aquarium-logic.ts`)

`padStep(pad, dt, contacts)` (drift, push, settle), `chestState(state, dt, onChest)` (closed, opening, open, closing), `themeOf(name)` palette lookup; tests: a pad pushed away returns toward its rest position, the chest needs 0.5 s to open and closes after 5 s, unknown theme falls back to Koi Pond.

## Smoke (`scripts/games/aquarium.mjs`, extend it, keep what is there)

Select each theme via `#aquariumTheme`, assert `window.__aquarium.theme` changes and the canvas is not flat; hold the mouse on the chest (expose `chest: {x, y}` in `window.__aquarium`) and assert `chestOpens` increases; touch a pad (expose `pads`) and assert `padTouches` increases.
