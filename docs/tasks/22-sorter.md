# Task 22: Colour and Shape Sorter

Read `docs/tasks/GAME-COMMON.md` first; every rule there applies. Game id: `sorter`. Smoke `PORT=4708`.

## Goal

PRD: "Floating gems, fruits, or shapes drift across the center; kids push or kick them into matching colored corner baskets."

## Behaviour

- Four large baskets, one in each corner (about `0.2 * UNIT` wide), each a bold saturated colour: red, blue, yellow, green, drawn as a rounded bucket with a bright rim and a glowing mouth.
- Items (about 8 alive at a time) drift slowly across the centre of the Floor from edge to edge (straight lines with a gentle sine, speed about `0.05 * UNIT` per second), each `0.09 * UNIT` across: gems (diamond shapes), fruits (strawberry red, blueberries blue, banana yellow, apple green drawn as simple bold shapes) and plain shapes, each with a colour that matches exactly one basket. Items that leave the Floor respawn at the opposite edge (they never get lost).
- A Contact pushes an item: on overlap give it velocity away from the Contact centre (the Contact's own speed, estimated by id, times 1.2, with a minimum of `0.25 * UNIT`/s; a Strike doubles it), with drag (halves in 1 s) and a soft bounce off the Floor edges.
- An item that reaches the mouth of the matching basket is sorted: it shrinks into the basket with a sparkle burst, a happy chime (a note whose pitch depends on the basket), the basket bounces, and a new item spawns at a random edge. An item that reaches a wrong basket is gently bounced back out with a soft "boing" and a small wobble, no penalty, no sound of failure.
- A row of up to 10 small stars fills per sorted item; at 10 a celebration (all baskets flash, a little tune) and reset.
- `window.__sorter = { sorted, bounced, items: [{x, y, colour}], baskets: [{x, y, colour}] }` each frame.

## Logic and tests (`src/sorter-logic.ts`)

`stepItem(item, dt, W, H)`, `push(item, contact, prev)`, `basketAt(baskets, x, y)`, `isMatch(item, basket)`, `respawn(rand, W, H)`; tests: drag, bounce, kick direction, match vs wrong basket, respawn on an edge.

## Smoke

Read an item and its matching basket from `window.__sorter`; sweep the mouse from the item to the basket (several attempts, up to 15 s total); assert `sorted` or `bounced` increased (it is hard to be sure of a match in a random scene, so require `sorted + bounced > 0` and, if you can, `sorted > 0`).
