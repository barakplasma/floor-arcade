# Task 09: Bubble Pop-It

Read `docs/tasks/README.md` and `GLOSSARY.md` first (the "Rules for every task" apply).

## Goal

Second Game. PRD: "Oversized glowing bubbles arranged in a grid. Touching or stomping any bubble pops it with musical notes and auto-refills gently so toddlers never run out of targets."

## Files

Create `src/games/bubble-pop-it.ts` and `src/assets/bubble-pop-it.webp` (Launcher icon, see below). Edit `src/main.ts` (add to `games`), `scripts/smoke.mjs`, `README.md` (one line in the games list). Add a pure helper plus tests in `src/pure.ts` / `src/pure.test.ts` only if you extract logic (the note picker, the grid layout).

## Behaviour

- Export `bubblePopIt: Game` with `id: 'bubble-pop-it'`, `title: 'Bubble Pop-It'`, `icon` imported from the webp. Follow the contract and style of `src/games/aquarium.ts` (`start`, `stop`, `frame`, `drawContactGlow`, sizes as fractions of `view.UNIT`, no failure states, no text on screen, no timers the child can lose).
- A grid of bubbles filling the Floor, about 4 rows by 6 columns at 16:9 (derive columns and rows from `view.W`/`view.H` so each bubble diameter is at least `0.12 * UNIT`; recompute when the view size changes). Bubbles are glowing translucent discs, soft pastel colours with a radial highlight, a gentle bob (slow sine, phase per bubble). Dark background like the Launcher.
- Any Contact (hand, foot or mouse) whose circle overlaps a bubble pops it: use overlap of the Contact's `r` with the bubble radius, not only the centre. Hands and feet both pop on touch; do not require `strike`. The mouse pops on click or hover, same as any Contact.
- Pop = short burst of soft particles (about 12, fade over 0.5 s), and a musical note via `bloop` from `src/audio.ts`: pentatonic scale (C D E G A, two octaves) so any combination sounds pleasant. The note comes from the bubble's column, left to right low to high. Cap at 6 notes per frame so a sweep does not clip.
- Auto-refill: a popped bubble reappears in the same cell after about 1.2 s by growing from zero size with a soft ease (scale 0 to 1 over 0.6 s). It cannot be popped while smaller than 60 % of full size. No bubble is ever permanently gone, the grid is never empty for long.
- Never ends, no score, no levels.
- A Contact standing still on a bubble pops it once; it pops again only after the bubble refills.
- `stop()` clears particles and timers; `start()` resets the grid.

## Icon

`src/assets/bubble-pop-it.webp`, 512 by 512, dark background with a cluster of glowing pastel bubbles, matching `aquarium.webp`'s look. Generate it by drawing on a canvas with a small throwaway Node/Playwright script (screenshot a canvas page, convert with `cwebp` or Playwright's page screenshot to png then `sharp` if installed, otherwise `cwebp`/`ffmpeg`/`python3 PIL`). Do not use an image-generation service and do not commit the script.

## Smoke (`scripts/smoke.mjs`)

Add a block after the Aquarium checks: launch Bubble Pop-It from the Launcher (tiles are laid out in `src/launcher.ts`, centred in a row, so with two Games each tile centre is at `x = W/2 ± (side+gap)/2`, y = H/2; compute it in the script and Dwell 2.5 s), check `active() === 'bubble-pop-it'`, click a few places, assert pixels near each click changed, assert no console errors and that external requests stay `[]`. Update `launchAquarium` if it breaks because the Aquarium tile moved.

## Not in this task

No camera changes, no new settings, no new dependencies, no other games, no Launcher redesign (only what two tiles need).

## Done when

`npm test`, `npm run build` and `node scripts/smoke.mjs` all pass. Create a branch `game/bubble-pop-it` from `origin/main`, commit there (message ending with the two trailer lines given in the repo's recent commits), do not push, and report the commit hash, what you verified and anything you skipped.
