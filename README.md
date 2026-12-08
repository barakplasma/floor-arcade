# FloorArcade

For AI/human handoff see [AGENTS.md](AGENTS.md).

An arcade of floor games for ages 0–5. A projector puts a game on the floor, a camera watches small hands and feet, and the children play by touching and stomping. This is a fork of [sistillisteph/tummy-time-aquarium](https://github.com/sistillisteph/tummy-time-aquarium). The first game, the Aquarium, is that project ported: fish swim to a reaching hand and scatter with a splash when it slaps the floor.

Games so far (one bullet each; add yours as a new line at the end of the list, so parallel pull requests do not conflict):

- **Aquarium**: fish swim to a reaching hand and scatter with a splash when it slaps the floor; lily pads tilt when touched, a treasure chest opens, and three themes (Koi Pond, Deep Sea, Outer Space) are switchable in the settings.
- **Bubble Pop-It**: oversized glowing bubbles that pop with musical notes when touched or stomped, then gently refill.
- **Floor Piano**: rainbow keys and four drum pads that play when touched, louder when stomped, with an optional follow-the-glowing-key melody.
- **Photo Booth**: a permanent instant replay: the whole camera picture, mirrored, shown about 5 seconds late so children see themselves a moment ago. No buttons; frames stay in memory on the device and are never saved or sent.
- **Toddler Soccer**: a big floaty beach ball to kick or swat into wide goals, with confetti and a whistle.
- **Whack-a-Frog**: frogs and turtles pop out of lily pads and splash happily when touched, harmless crabs just giggle.
- **Colour Spots**: five big coloured shapes; stand on the ones the voice and the banner ask for, and everyone cheers.
- **Lava Islands**: hop between stepping-stone islands on a glowing magma floor; each island slowly sinks and a new one rises nearby, every hop earns a star.
- **Bug Stomp**: friendly bugs and wind-up robots march toward a picnic basket; touch or stomp them into confetti and collect stars.
- **Colour and Shape Sorter**: gems, fruit and shapes drift across the Floor; push or kick each into the corner basket of its colour, and a wrong basket just bounces it back.
- **Laser Sweep**: a slow bright beam sweeps the Floor; jump over it or step around it, and touching it only makes it wobble and boing.
- **Magic Paint and Leaf Swirl**: glowing watercolour trails, swirling autumn leaves and crackling ice under hands and feet, switched with three big buttons.
More games are to come.

🎥 **See the original in action:** [watch the Instagram reel](https://www.instagram.com/reel/DfgbFkXxLg8/)

Terms used here (Floor, Contact, Strike, Dwell, Launcher, Home tile, Calibration, Instant replay) are defined in [GLOSSARY.md](GLOSSARY.md).

## What you need

- A projector and a camera: a laptop with a USB webcam, a Chromebook, or a single Android phone (see "One phone, no laptop")
- A light, hard floor with a matte finish, such as pale tile, projected on directly. This is the floor the project is made for. A plain white blanket or sheet on any floor is the second choice. A dark foam play mat is reported to work too, as long as *Light under hand* stays on; this is reported, not tested here.
- A dim room, with a little soft light on so the camera can still see hands and feet
- No internet while playing: the built app runs from local files and makes no requests to other sites (the browser check in `scripts/smoke.mjs` confirms this)

## Run it

**Hosted:** open `https://<user>.github.io/floor-arcade/` (replace `<user>` with the GitHub account that publishes the project) in Chrome on a laptop, Chromebook or Android phone. Camera access needs HTTPS, which GitHub Pages provides. Publishing happens from the `main` branch only, and the repository owner must set Settings → Pages → Source to "GitHub Actions" once.

**Local:**

```bash
npm install
npm run dev
```

Open the address it prints (localhost works for the camera). Internet is needed once, for `npm install` and the tracking-model download on the first run. For fully offline use, run `npm run build` and serve the `dist/` folder with any static server. MediaPipe's runtime tries to send usage numbers to Google once a minute; the app blocks that request, so nothing leaves the device (apart from the optional Reporting you switch on yourself).

Drag the window onto the projector, press **F** for fullscreen, then **Start camera**.

You can try it with no camera: the mouse (or a finger on a touch screen) acts as a Contact, and clicking makes a splash.

## One phone, no laptop

Put the phone on the tripod beside the projector with its rear camera facing the Floor, and connect it to the projector with USB-C to HDMI. The ⚙ button shows and hides the settings panel; there are also Fullscreen and Back to Launcher buttons in it. This path is untested on real hardware.

## Set up (once per room layout)

1. **Mount** the camera and projector side by side on one tripod, both angled down at the Floor. A table also works but throws a long, stretched picture; use the projector's own keystone correction to square it before calibrating. Keep the tripod stable and off to the side, never above the children.
2. **Aim the camera** at the same patch of floor. It should see the whole projected area.
3. **Calibrate:** press **C**. Four numbered coloured dots appear on the floor. In the camera preview, click the centre of dot 1, 2, 3 and then 4. Now the game lines up with real hands and feet on the floor.
4. **Test it:** put your hand on the floor. Fish should come to it. Slap the floor and they should scatter. Turn on **Show hand dots** to see where the program thinks your hand is.
5. **Tune the slap:** watch the bar under *Slap detection* as you reach and slap. Put the red line above where gentle reaching gets to and below where a slap gets to.
6. Press **H** to hide the panel.

## Playing

The Launcher shows one tile per game. Stand or rest a hand on a tile for 2 seconds to start that game. To go back, stay on the 🏠 corner for 3 seconds; it only counts for a Contact that arrives after the corner has been empty for a second. Esc also returns to the Launcher. The **Children** setting (1 or 2) is how many children the tracker looks for at once.

Keys: **H** hide panel, **F** fullscreen, **C** calibrate, **Esc** cancel or go back.

## Try it with only a phone

Open the hosted page on the phone, tap Start camera, and tick Test view. Prop the phone so the camera sees your whole body and step back. The body tracker finds feet by first finding a whole person, so a phone pointed straight down at feet alone is expected to find nothing; hands are found from any angle. Untested on a real phone.

The ✕ in the panel's corner (or ⚙) hides the settings panel; while Test view is on, the 📷✕ button beside ⚙ switches it off. The panel's "Tracking stats" block shows how often a body, feet and hands were found, detection speed, Strike counts and the fastest foot seen, so a stomp test can be read on the phone itself.

## Feet

The camera must see whole bodies, so mount it high and angled rather than straight down. Hands held above the floor (above knee height) are ignored on purpose. Foot tracking and footstep Strikes have not been tested with real children yet.

## Tips

- **Hands not detected?** Add a bit of soft room light. The hand tracker needs to see skin and fingers. *Light under hand* (on by default) also shines a warm glow on the hand, which helps.
- The tracker is trained mostly on adult hands. Small hands usually work, but tracking is better when the camera is closer (around 1–1.5 m) and sees the hand from above.
- **Fish scatter too easily?** Raise *Slap threshold*. **Slaps are ignored?** Lower it.
- **Fish don't come close enough?** Raise *Reach distance*.
- On tile, glare from the projector can bounce straight into the camera. If tracking drops in one bright patch, move the camera off the mirror angle.
- A wide-angle external webcam mounted near the projector keeps all four Calibration corners and whole bodies in view.
- If you move the camera or projector, recalibrate (C).
- Settings and calibration save automatically.
- Floor motion (Settings, off by default, experimental): moving blobs inside the Calibration area also count as touches, useful for crawling toddlers the body tracker misses. Not yet tried with real children.
- Performance on a Chromebook has not been tested.

## Light floors

A projector can only add light, so on light grey tile dark or dull colours barely show. The games use bright, saturated colours with strong edges. *Floor brightness* (Normal, Bright by default, Extra bright) boosts the picture further; it is switched off in Test view. *Preview on a light floor* shows on a normal monitor roughly what the projection looks like on light tile. Darkening the room helps more than any setting.

## Reporting (optional)

Off until a Rustrak address (a Sentry DSN) is pasted into the panel's Reporting field on that device. Then errors, timings, tracking numbers and notes you type are sent there. Camera pictures are never sent, except in a Clip (below). No address is stored in the repo or the built site.

**Clips.** The panel's "Record a clip" button sends a short video (5, 10 or 20 seconds) of the camera picture with the tracker markers drawn on it, to help debug tracking. It is sent only when an adult presses the button and confirms, only to the Rustrak address you set, and never automatically. Without that press nothing is recorded or sent. A 10 s clip from a still scene is well under 1 MB; the recording stops at 4 MB.

For readable stack traces, set four repository secrets: `SENTRY_AUTH_TOKEN`, `SENTRY_URL`, `SENTRY_ORG`, `SENTRY_PROJECT`. Without them the build still works; source maps are simply not uploaded.

## Safety

- Nothing heavy over the children. The projector and camera go on a stable tripod, shelf or table off to the side, with legs taped down or weighted. Never hang them above the children.
- The projector beam should never shine into anyone's eyes. Lower the brightness if it's very bright.
- Running and stomping games on a hard floor need bare feet or grip socks, never ordinary socks.
- Cords taped down and out of reach.
- Short sessions, always supervised.
