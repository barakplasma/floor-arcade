# FloorArcade

Games projected onto a floor and played by small children with their hands and feet, watched by one camera.

## Language

**Floor**:
The projected play area, as children see it on the ground.
_Avoid_: Screen, stage, canvas

**Contact**:
One place where a hand, a foot, a moving blob (floor motion, opt-in) or the test mouse is on the **Floor**. A body part held above the **Floor** is not a **Contact**.
_Avoid_: Pointer, hand, touch, cursor

**Strike**:
A **Contact** that arrives fast: a slap, a stomp or a footstep landing.
_Avoid_: Hit, slap, stomp, tap, click

**Dwell**:
A **Contact** staying inside one target long enough to trigger it.
_Avoid_: Hover, hold, long-press

**Player capacity**:
How many children the tracker looks for at once. It is only a number: no **Game** knows which child a **Contact** belongs to.
_Avoid_: Player, player count, user

**Game**:
One self-contained activity on the **Floor**. A **Game** that has rounds runs and restarts them itself.
_Avoid_: Mini-game, app, level

**Launcher**:
The view shown when no **Game** is running, where a **Dwell** on a game tile starts that **Game**.
_Avoid_: Menu, lobby, home screen

**Home tile**:
The corner target inside a running **Game** that returns to the **Launcher**. It triggers only for a **Contact** that arrives from outside it and then **Dwells**.
_Avoid_: Exit button, back button

**Calibration**:
The one-time alignment that tells the camera where the **Floor** is.
_Avoid_: Setup, alignment

**Test view**:
The camera picture shown on the device's own screen with the **Game** and tracking markers drawn over it, for trying the arcade without a projector. **Calibration** is ignored while it is on.
_Avoid_: AR mode, XR, preview, debug mode

**Instant replay**:
Photo Booth's permanent view: the full camera picture, mirrored, delayed by `DELAY_S` (5) seconds, from a short in-memory buffer of small frames. Nothing is recorded, saved or sent.
_Avoid_: Take, recording, photo

**Bright floor**:
The *Floor brightness* boost and the *Preview on a light floor* setting, which make the picture show on a light tile floor.
_Avoid_: Night mode

**Clip**:
A short opt-in video of the camera picture with the tracker markers drawn on it, sent to the owner's Rustrak.
_Avoid_: Recording, replay

**Colour Spot**:
One of five big coloured shapes (red circle, blue square, yellow star, green triangle, purple diamond) projected by Colour Spots. A prompted spot counts as occupied once any **Contact** has stayed inside it for 0.4 s.
_Avoid_: Twister (a trademark)

**Cheer**:
The short synthesised celebration sound (`cheer()`), played when a round is won. It replaced a spoken "Hooray".
_Avoid_: Fanfare, applause
