# A light's page, Home Assistant's icons, and Shortcuts: plan

## Design

From [light-page-icons-shortcuts-design.md](light-page-icons-shortcuts-design.md), chosen by the owner on
29 Dec 2026:

1. On a light's page a press of the side button is **Power**. Tabs are touch only.
2. Home Assistant's icons are drawn **as pixels**: the 24 x 24 grid, hard cells, shown at 48 px.
3. **Shortcuts is a deck page of its own**, after House. Scenes move there; House keeps Lights and Devices.
4. A shortcut is a **scene, a script, a `button` or an `input_button`** with the label. Automations are not
   started directly.

Everything under "Settled" in the design note holds: one stop per light, no `LIGHT_PRESS`, three levels,
All lights opens a page, a switch or an on/off-only light toggles at a press, the page opens on Brightness,
no icon set means the kind's pixel icon, the app menu says "House" and the folder stays `rooms`.

## Where things stand

Branch `feat/house-by-kind`, pushed, pull request 2 into `penguin-frog`, not merged. The House page by kind,
the label filter and the look are built on it. This work goes on the same branch, in the commits below.
pfrog's docs are on `docs/r1-house-by-kind`, pull request 40.

## Commit 1: the launcher lists icons and shortcuts, and allows running them

`app/src/main/java/dev/andrea/r1launcher/HomeAssistant.kt`

- The `AREAS` template:
  - `shown.ids` keeps today's test for `states.light` and `states.switch`: the entity or its device has
    the label, and it is not hidden.
  - A second list, `run.ids`, is built from `states.scene`, `states.script`, `states.button` and
    `states.input_button` with the entity's **own** label only (`s.entity_id in labelled`, not hidden). A
    label on a device must not turn that device's buttons into shortcuts: a frame labelled for "Pause
    slideshow" would otherwise offer every button it has.
  - Each light and switch gains `'icon': s.attributes.get('icon')`.
  - `scenes` is replaced by `shortcuts`: everything in `run.ids`, sorted by name, each
    `{'id', 'name', 'state', 'icon'}`. No area is needed.
  - `areas` and `no_area` are unchanged (lights and switches only).
- `onAreas`: `kept(house.optJSONArray("shortcuts"))`, and emit `{ areas, noArea, shortcuts }`. `kept`
  already drops anything with an entity category, which is what keeps a device's "Restart" and "Identify"
  buttons out, label or not.
- `set()`: replace the `allowed` expression with one table, domain to the actions it takes:
  `light` and `switch`: `turn_on`, `turn_off`; `scene` and `script`: `turn_on`; `button` and
  `input_button`: `press`. Data is read for a light being turned on only, as today, so a scene, script or
  button never gets any. The `listed` test is unchanged. The refusal says "Not one of the house's lights,
  switches or shortcuts".
- The class comment and the two doc comments: the new kinds, the event's shape.

`app/src/main/java/dev/andrea/r1launcher/MainActivity.kt`: add `"shortcuts"` to `BUTTON_APPS` (line 49), so
a press belongs to the page when it is opened by itself, and fix the comment at line 1268.

`app/src/main/assets/r1.js`

- The event comment: `shortcuts`, `icon`, and `press`.
- The sample house: `fakeScenes` becomes `fakeShortcuts`, with the two scenes, a script
  (`script.frame_next_picture`, "Frame: next picture", `icon: 'mdi:image-album'`) and an input button
  (`input_button.movie_night`, "Movie night"). Give `light.lamp` `icon: 'mdi:floor-lamp'` and leave the
  other lights without one. `haWatch` emits `shortcuts`. `fakeSet` takes `press`, and `turn_on` for a script.

## Commit 2: the icons, in the app

- `app/src/main/assets/ui/mdi.json`: one object, icon name to its path, made from `@mdi/svg` 7.4.47
  (7,447 icons, one path each; about 2.3 MB, compressed in the app). One file and not 7,447.
  Made with: `npm pack @mdi/svg@7.4.47`, unpack, then a few lines of Python that read each
  `svg/<name>.svg`, take the one `d="..."`, and write `{name: d}`. The command goes in the commit message.
  `ponytail:` the page reads the whole file once to draw a few icons; split it by first letter if that
  proves slow on the R1.
- `app/src/main/assets/ui/mdi-LICENSE.txt`: the package's `LICENSE`, unchanged.
- `README.md` Credits and `THIRD-PARTY-NOTICES.md`: Material Design Icons, Pictogrammers Free License.

## Commit 3: the page, split in three files and shared by two deck pages

The House page and Shortcuts share the look, the tiles, the outline, the press and "done" logic. So the one
file `apps/rooms/index.html` becomes:

| File | Holds |
|---|---|
| `apps/rooms/house.css` | The page's style block, as it is |
| `apps/rooms/house.js` | The page's script, as it is |
| `apps/rooms/index.html` | The head and the body's markup, loading the two with relative addresses |
| `apps/shortcuts/index.html` | The same markup, with `<html data-root="shortcuts">`, loading `../rooms/house.css` and `../rooms/house.js` |
| `apps/shortcuts/manifest.json` | `"name": "Shortcuts"`, `"pixel": "sparkle"`, `"order": 3`, `"deck": true`, a description |

`apps/rooms/manifest.json`: `"name": "House"`. Its `"pixel"` stays `sun`: `home` is the app menu's own Home entry. `./push-app.sh rooms` then sends the code
for both pages; say so in the README.

`app/src/main/assets/home/index.html`: `DECK = ['pfrog', 'rooms', 'shortcuts']`, and the two comments that
say "Rooms".

In `house.js`:

**The root.** `let ROOT = document.documentElement.dataset.root || (location.search === '?shortcuts' ?
'shortcuts' : 'house')`. `path[0]` is the root. The `?shortcuts` form opens Shortcuts from the `rooms`
folder alone, for `./dev.sh rooms` and the scratch copy, where `../rooms/` has nothing to resolve against.
`house.js` stays a classic script, so `house()` is still a global: `tools/deck-check.sh` calls it.
- `house`: `areas = [Lights, Devices]`, as today without Scenes.
- `shortcuts`: one level. `apply()` makes one area, `{ id: '+shortcuts', name: 'Shortcuts', entities:
  r.shortcuts }`, and the first level lists its rows the way a section lists its rows today, with a
  heading (Scenes, Scripts, Buttons) above each kind when more than one kind has rows. Sort by kind, then
  name. The body takes `k-scene`. Past the first and last row the wheel flips the deck, as on the House
  level. `levelName(0)` is "Shortcuts".
- The hint, by root. House: "Nothing to show yet. In Home Assistant, add the label expose-to-r1 to a room,
  and to the lights and switches in it." with the `noArea` sentence. Shortcuts: "Nothing to show yet. In
  Home Assistant, add the label expose-to-r1 to a scene, a script or a button."

**A press before the list has come.** Flipping to a page starts a new connection, and the launcher refuses
everything until that connection has sent its list (`listed` is empty until then, on purpose). The page
already shows its old rows by then, so on Shortcuts the first press could be refused. In `send()`, the one
place every command goes through: when the page has asked to watch and no `ha-areas` has come since, wait
for the next one, then send. The row shows what was asked at once, as today. If no list comes within
`PENDING_MS`, or an error comes, the row says "no answer". `pause` drops what is waiting.
- When nothing is waiting for a list, `send()` calls `r1.haSet` at once and in the same turn, as today:
  `check()` is synchronous and counts what was sent right after a press.
- What is held goes out inside the `ha-areas` handler, and the rows' "asked" window (`want()`'s `until`)
  starts again then, so a list that comes late does not leave the row a moment from "no answer".
- The expiry is a function of its own, so `check()` can call it without waiting.

**Kinds.** `KINDS` gains `script`, `button` and `input_button`, all with the scene's shape: colour
`scene`, `says` "done" after a press, no settings, and a `press` that sends `turn_on` (scene, script) or
`press` (the two buttons). `runScene` becomes one `run(x)` that takes the action from the kind. Icons when
none is set: `sparkle` for a scene, `code` for a script, `bolt` for a button.

**One stop per light.** Remove `LIGHT_PRESS`, the `.val` part, `active()` on stops, `nextStop()`, and the
"hand the outline back" line at the end of `paint()`. The wheel goes back to stepping the index, and
`stop()` to `moveTo(i); run()`.
- A light with settings: `part(..., { go: true })`, a press runs `openLevel(x.id)`, and its `.word` says
  the value (`kind.says(x)`).
- A light with no settings, and a switch: a press runs `kind.press`, as today.
- All lights: the same rule (it has settings when any light dims).

**The light's page** replaces levels 3 and 4. `path` is at most three long; `SETTINGS` keys are no longer
path entries.
- `let tab`: the key of the visible setting. `openLevel` of a light sets it to the first of
  `kind.settings(x)`. If a report takes the visible setting away, fall back to the first. If a report
  leaves the open light with no settings at all, go up to the list (`path.length = 2`), where its tile now
  toggles: this is the "setting gone" fallback in `apply()` today, one level up.
- Markup, inside `#open`: a Power tile (`part()` with the power icon, filled when on, `aria-pressed`), a
  `#tabs` row of buttons (`role="tab"`, `aria-selected`, 76 px tall, hidden when the light has one
  setting), then the value, the error line and the scale that are there today. `#done` goes.
- `#open` shows when `path.length === 3`. `things()`' `what` argument is `tab`, so All lights leads with a
  light that can change the visible setting, as it did with `path[3]`.
- Wheel at level 3: `stepOpen(dir)` on `SETTINGS[tab]`. Press: `kind.press(thingNow())`, with "pressed"
  shown on the Power tile at button down. A tap on a tab: sets `tab`, rebuilds the scale, paints, and
  changes nothing in the house. A tap on Power, `−` or `+`: as the button and the wheel.
- The Power tile is the one stop, and is outlined. The scale's own marker shows what the wheel changes.
- `levelKey()` for the page: the light's id and its settings' keys, not `tab` (a tab is not a rebuild of
  the level's stops) and never what is on.
- The existing rule stays: opening the page sends nothing.

**Home Assistant's icons.** `entityIcon(x)` returns the address for `--px`:
- no `x.icon`, or one that is not `/^mdi:[a-z0-9-]+$/`, or a name `mdi.json` does not hold: the kind's
  icon, as today (for a light, the outline or the solid bulb by state);
- otherwise a PNG data address, made once per name and kept in a `Map`: fill the path on a 24 x 24 canvas,
  set each cell fully on (alpha 110 or more of 255) or off, copy to a 48 x 48 canvas with
  `imageSmoothingEnabled = false`, `toDataURL()`. Drawn at its natural 48 px, so nothing is rescaled.
- `mdi.json` is fetched once, the first time any icon from it is needed (an entity's, or the Power tile's), from
  `new URL('/assets/ui/mdi.json', location.origin)`. Until it arrives tiles show the kind's icon; then
  `paint()`. A failed fetch leaves the kind's icons and is not tried again until the page is loaded again.
- Used on light, switch, device and shortcut tiles. The House level's three tiles and All lights keep the
  kind's icon.
- The Power tile's icon is `mdi:power`, through the same path: the launcher's pixel icons have no power
  symbol. Until `mdi.json` arrives the tile has no icon.

**`check()`**, rewritten where the page changed. Kept, with the same nodes: "a press and a report change
the rows in place", the step functions' checks, the breadcrumb checks. New or changed:
- House has Lights first and Devices last, and no Scenes.
- A light is one stop: the wheel takes one click from a light that is on to the next row.
- A press on a dimmable light opens its page and sends nothing; the page shows Power, the tabs the light
  offers, and Brightness.
- On the page: a wheel step sends brightness; a press sends `turn_off` for a light that is on; a tap on
  Warmth shows Warmth and sends nothing, and the next wheel step sends `color_temp_kelvin`.
- A report that removes the visible setting falls back to the first tab. A report that leaves the open
  light with no settings goes up to the list, and nothing throws.
- A press sent after `resume` and before the next list is held, and goes out when the list arrives. With
  no list within `PENDING_MS`, the row says "no answer" and nothing is sent.
- A press on an on/off-only light, and on a switch, toggles it.
- All lights opens a page; its Power turns every light off.
- An icon name that is not `mdi:` plus letters, digits and hyphens is not used.
- With the root set to shortcuts (the check sets it and calls `apply()`): a scene and a script send
  `turn_on`, a button sends `press`, each row says "done"; headings are not stops; an empty list shows the
  Shortcuts hint.
  For this `ROOT` is a `let`, changed only by `check()`.

## Commit 4: docs, in both repositories

Launcher:
- `README.md`: the Features bullet; the heading "The home deck and Rooms" becomes "The home deck: House and
  Shortcuts" (pfrog links to its anchor: update those); the levels table (three levels, the light's page);
  Everyday use and its counts, worked out again; Choosing what shows (shortcuts and their label; icons come
  from Home Assistant, **Settings → Devices & services → Entities → the entity → Icon**, checked against
  Home Assistant's docs first); Things to try without `LIGHT_PRESS`; Limits; what was tried; Project
  layout; Credits. Two things to say plainly: a label on a device does not make its buttons shortcuts; and
  after `build-install.sh` an R1 that already has the apps keeps its old copies (the launcher never
  overwrites them), so send `rooms` and `shortcuts` again. `./dev.sh` works for `rooms` only; Shortcuts
  there is `index.html?shortcuts`, and Home Assistant's icons are not served by it.
- `docs/screens/house.png` and `house-lights.png`: taken again on the R1, since House no longer has Scenes.
- `docs/rooms-design.md`: a short "Third design" section that links the design note, and the click table.
- `docs/designing-for-the-r1.md`: the outline rule's exception on a light's page, tabs as touch-only and
  why, and "a value stop inside a tile" under Tried and dropped.
- `tools/deck-check.sh`: its messages say House; add one more click down to Shortcuts and back.
  `tools/button-check.sh`: also refuse to press when Shortcuts is in front.

pfrog's links to the README go to the `penguin-frog` branch, so they are right only once launcher pull
request 2 is merged; pull request 40 already says to merge it second. pfrog, on `docs/r1-house-by-kind`: step 9 of `docs/steps/optional-rabbit-r1.md` (levels, the light's page,
Shortcuts, icons, "Settings to try" without `LIGHT_PRESS`, the app menu's name, Done when, what was tried),
`docs/guide.md`, `docs/design.md`, the sentence in `CLAUDE.md`, and the links to the README's anchor.

## Verification

1. `apps/rooms/index.html#check` says "checks pass", from a scratch copy served with local addresses
   (`/private/tmp/.../rooms-check/shoot.sh` does this; it must also copy `apps/shortcuts` and keep the two
   folders side by side so `../rooms/` resolves).
2. Screenshots at 480 x 640 of: House, Lights with Home Assistant icons, a light's page on each tab, All
   lights' page, Shortcuts, both hints. Look at each.
3. `./gradlew -q assembleDebug`.
4. The finished template, rendered on the hub read-only: no error; labelled scripts and buttons appear
   under `shortcuts` with their icons; and nothing is under `shortcuts` that does not carry the label
   itself (render it once more with a stand-in label that only a device has, and see no button listed).
5. On the R1, if it is still on USB: `build-install.sh`, copy `apps/rooms` and `apps/shortcuts` by hand
   (never `push-app.sh`, which opens the page on the real house), put a recorder in place of `r1.haSet` in
   both frames before any press, then: icons draw, a light's page works by wheel, press and tap, Shortcuts
   lists and "runs" into the recorder. Flip to Shortcuts and press at once: the recorder gets the command
   after the list arrives. With the real `haSet`: a command for an unlabelled script is refused.
   `tools/deck-check.sh`. Never `am force-stop` the launcher.
6. Scan every diff for the hub's address and token before a push. Say in both pull requests what was and
   was not run on the device.

## Changed while building

- **The connection is kept across a flip.** On the R1 a new connection took 2.4 s to list the house, so the
  first press after a flip to Shortcuts waited that long. `HomeAssistant.unwatch()` now closes the
  connection half a second later, and `watch()` before that keeps it and hands the new page the list it
  holds. The page still holds a press made before a list has come, for a first connection.
- `check()` is `async`, because a wheel step is sent after a short wait.
- A shortcut is never shown as on: a script that is running reports "on", and the title would count it.

## Not in this plan

- Starting an automation directly, and scripts that need fields.
- A second label for shortcuts.
- Home Assistant's default icon for an entity with none set.
- Renaming the `rooms` folder.
