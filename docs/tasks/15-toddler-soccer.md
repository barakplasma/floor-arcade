# Task 15: Toddler Soccer

Read `docs/tasks/GAME-COMMON.md` first; every rule there applies. Game id: `toddler-soccer`. Smoke `PORT=4701`.

## Goal

PRD: "Top-down pitch with extra-wide goals and a large, floaty beach-ball-style soccer ball. Kicking or swatting the ball sends it flying with confetti bursts and a whistle on every goal."

## Behaviour

- Pitch fills the Floor: a bright green field with bold white lines (centre circle, no clutter), goals as wide glowing openings in the middle 50 % of the top and bottom edges, depth about `0.08 * UNIT`.
- One large beach-ball (radius about `0.09 * UNIT`, panels in bright colours, spinning with its velocity). Floaty physics: strong drag (velocity halves in about 1.5 s), soft bounce off the pitch edges (restitution 0.7), speed cap about `1.2 * UNIT` per second.
- A Contact kicks the ball: when a Contact circle overlaps the ball, push the ball away from the Contact centre with speed = max(`0.35 * UNIT`/s, the Contact's own speed estimated from its previous position by id) times 1.2; a Strike doubles it. A Contact standing still on the ball keeps nudging it out gently so it never sticks. Several Contacts work at once.
- Goal (ball centre crosses a goal line inside the goal mouth): confetti burst (about 40 particles, capped), a whistle (two quick rising synthesised tones), the lit goal flashes; after 1 s the ball respawns at the centre with a soft pop. No score text; keep a row of up to 5 small stars that fill with each goal and reset after 5 with a bigger celebration.
- Ball never gets lost: if it is inside an edge pocket slower than a threshold for 3 s it floats back toward the centre.
- `window.__toddlerSoccer = { goals, ballX, ballY }` each frame.

## Logic and tests (`src/toddler-soccer-logic.ts`)

`stepBall(ball, dt, W, H)` (drag, bounce, cap), `kick(ball, contact, prev)` and `goalAt(ball, W, H)` pure, with tests: drag halves speed, bounce reverses velocity inside the field, kick direction away from the Contact, goal only through the mouth not beside it.

## Smoke

Move the mouse onto the ball and sweep it toward the top goal repeatedly (up to 15 s of attempts, checking `window.__toddlerSoccer.goals`); assert at least one goal.
