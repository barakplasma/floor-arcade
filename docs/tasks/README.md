# FloorArcade task briefs

PR 1 (tasks 01–06) delivered the platform plus the ported Aquarium. PR 2 (tasks 07 and 08, run one after the other) adds the Test view and optional reporting. The other ten games come later, one PR each.

Each brief is written for an agent that has not seen any earlier discussion. Read `GLOSSARY.md` first and use its terms in code, comments and UI text. Words listed there under _Avoid_ must not appear as new identifiers.

## Order

```mermaid
flowchart LR
  T1[01 Migrate] --> T2[02 Test the core]
  T1 --> T3[03 Feet and floor rule]
  T1 --> T4[04 Launcher and Home tile]
  T3 --> T6[06 Touch and phone]
  T4 --> T6
  T2 --> T5[05 Offline proof and docs]
  T6 --> T5
```

Task 01 runs alone. Tasks 02, 03 and 04 run in parallel, each in its own git worktree. Task 06 runs after 03 and 04 are merged. Task 05 runs last.

## Rules for every task

- Touch only the files your brief lists. If you believe another file needs changing, stop and report it.
- No new npm dependencies.
- No new features, options or abstractions beyond the brief.
- Before reporting done, run every command in your brief's "Done when" section and paste the real output. If a command fails, report the failure; do not describe the task as done.
- Commit on the branch you were given. Do not push.

## Orchestrator's job

1. Start one Sonnet agent per brief, in the order above.
2. When an agent reports done: read the diff, then run `npm run build`, `npm test` and `node scripts/smoke.mjs` yourself.
3. Merge 02, 03 and 04 one at a time, re-running the three commands after each merge.
4. Generate the Aquarium tile image for task 05 (see that brief).

## Shared contracts (fixed by task 01, relied on by 02–04)

```ts
// src/tracking.ts
export type Contact = {
  id: number;
  kind: 'hand' | 'foot' | 'mouse';
  x: number; y: number;   // Floor position, CSS pixels
  r: number;              // radius, CSS pixels
  strike: boolean;        // true only on the frame a Strike fires
};
export function contactsNow(now: number): Contact[];

// src/game.ts
export interface Game {
  id: string;
  title: string;
  icon: string;           // one emoji until task 05
  start(): void;
  stop(): void;
  frame(c: CanvasRenderingContext2D, dt: number, t: number, contacts: Contact[]): void;
}
```

## Target setup

- **Floor:** light grey matte tile, projected on directly. About 1.4 × 0.8 m (a Magcubic HY320, throw ratio about 1.1:1, from about 1.5 m). Size everything as a fraction of the Floor.
- **Mount:** camera and projector side by side on one tripod, both angled down at the Floor.
- **Devices:** a laptop with a USB webcam, or a single Android phone acting as camera, computer and video source.
- **Hosting:** GitHub Pages, built by `.github/workflows/ci.yml` (created in task 01). Camera access needs HTTPS or localhost.

## Cannot be checked by an agent

A real projector, a real camera angle, a real phone driving the projector, and real children. Those need a floor test by the owner after PR 1.

## Adding a Game

Add files only; nothing else needs editing (the registry in `src/games/index.ts` and the Launcher grid pick the Game up).

- `src/games/<id>.ts`: exports a `Game` (see `src/game.ts`) whose `id` is `<id>`.
- `src/assets/<id>.webp`: the Launcher tile picture.
- `scripts/games/<id>.mjs`: `export default async function check(ctx)` with `ctx = { page, launch, active, whole, pixels, hold, fail, sleep, startCamera }`; call `launch(id)` first. Without this file the smoke test only launches the Game.
- Optional: new terms in `GLOSSARY.md`, a line in `README.md`.
