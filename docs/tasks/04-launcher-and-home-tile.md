# Task 04: Launcher and Home tile

Read `docs/tasks/README.md` and `GLOSSARY.md` first. Task 01 must be merged.

## Goal

Children start and leave a Game on the Floor themselves, by Dwell, with no adult at the laptop. The platform has exactly two states: Launcher, or one running Game.

## Files

- Create `src/dwell.ts`, `src/dwell.test.ts`, `src/launcher.ts`.
- Edit `src/main.ts`, `src/audio.ts`, `scripts/smoke.mjs`.
- Edit `index.html` only to show `#game-aquarium` while the Aquarium runs and hide it otherwise.

## Dwell (`src/dwell.ts`)

Pure logic, no drawing:

```ts
export class Dwell {
  progress = 0;                       // 0..1, for drawing the ring
  constructor(seconds: number, mustArrive = false);
  update(dt: number, inside: boolean): boolean;   // true on the frame it triggers
}
```

- While `inside`, `progress` rises to 1 over `seconds`. While not inside, it falls at the same rate (leaving is never punished by an instant reset).
- On reaching 1 it returns `true` once and resets to 0.
- `mustArrive`: the Dwell starts disarmed. It becomes armed on the first update with `inside === false`. While disarmed, `progress` stays 0. After triggering it is disarmed again. This is what stops a baby lying on the Home tile from ending the Game.

Tests: triggers at 2 s and not before; leaving at 1 s then waiting 1 s gives progress 0 with no trigger; drain is gradual (after 1 s in, 0.5 s out, progress is about 0.25); `mustArrive` never triggers when inside from the first frame; `mustArrive` triggers after leave-then-return; after triggering, staying inside does not trigger again.

## Launcher (`src/launcher.ts`)

- Draws a dark, softly glowing background and one tile per entry of `games`, centred in a row. Tile side is `0.35 * UNIT` (about 28 cm on the target Floor), rounded corners, the game's `icon` emoji large in the middle and its `title` under it.
- Colours: bright, saturated tiles on a near-black background. The Floor is often a dark foam play mat, where pale or low-contrast shapes disappear.
- Call `drawContactGlow(c, contacts)` (from `src/tracking.ts`) after the background and before the tiles. Without it, hands on the dark Launcher are hard for the camera to see.
- Each tile owns a `Dwell(2)`. A tile is "inside" when any Contact's centre is within the tile. Draw the progress as a ring around the tile.
- Exports `frame(c, dt, t, contacts): Game | null`, returning the Game to launch on the frame its Dwell triggers.

## Platform (`src/main.ts`)

- `active: Game | null`, starting as `null` (Launcher).
- On launch: call `say(game.title)`, then `game.start()`.
- While a Game runs, draw the Home tile on top of it: bottom-left corner, side `0.22 * UNIT`, a 🏠 emoji at 60 % opacity, with a `Dwell(3, true)` ring. When it triggers: `active.stop()`, `active = null`. Create a fresh Home tile Dwell at every launch.
- `Esc` (when not calibrating) also returns to the Launcher.
- **Soft transition:** switching in either direction fades through black over 0.6 s using `globalAlpha`. No flashes, no instant cuts.

## Voice (`src/audio.ts`)

Add `say(text: string)`: cancel any current utterance, then `speechSynthesis.speak(new SpeechSynthesisUtterance(text))` with `volume = S.volume`. Do nothing if `S.volume` is 0 or `speechSynthesis` is missing.

## Smoke check (`scripts/smoke.mjs`)

Extend the existing script; the page now opens on the Launcher:

1. Hold the mouse on the Aquarium tile for 2.5 s; assert the Game started (expose `window.__activeGame` as the active game's `id` or `null`, set from `main.ts`).
2. Run the existing click-makes-a-splash assertion.
3. Move the mouse onto the Home tile, hold 3.5 s; assert `window.__activeGame === null`.
4. Launch again by Dwell, press `Esc`, assert `window.__activeGame === null`.

## Not in this task

More games, generated images, settings for dwell times, any change to tracking.

## Done when

```bash
npm test                # dwell tests pass
npm run build
node scripts/smoke.mjs  # exits 0 with the new steps
```
