# A light's page, Home Assistant's icons, and Shortcuts: design

Status: asked for by the owner on 29 Dec 2026, who chose an option for each decision the same day. Built on top of [the House page by
kind](rooms-design.md#second-design-the-house-page-by-kind), which is built on the same branch and not merged
yet. Nothing here has shipped, so there is no behaviour to stay compatible with.

## Requirements

- A light is one tile that shows its brightness. The whole tile is one button: a press, by the side button
  or by touch, opens that light's page.
- The light's page has a Power button at the top that says whether the light is on and turns it on or off.
  Below it is exactly one of Brightness, Warmth or Colour, chosen with small tabs.
- The wheel always changes the setting that is visible. Tabs are chosen by touch.
- A tile shows the entity's own Home Assistant icon, not the same bulb for every light.
- The app menu says "House", not "Rooms".
- A second page, "Shortcuts", next to House: scenes, and other buttons that trigger automations.
- Kept: only what has the label `expose-to-r1` shows, the launcher refuses a command for anything else,
  opening a level changes nothing in the house, and a state is a word as well as a colour.

## The light's page

```
 House › Lights
┌─□ CORNER LIGHT ════════════┐
│ ┌────────────────────────┐ │
│ │ ☼  Power            on │ │   filled when on. A press of the side button, or a tap
│ └────────────────────────┘ │
│  Brightness  Warmth  Colour │   tabs: touch. The chosen one is underlined in the kind's colour
│  ──────────                 │
│            60%              │   the wheel changes this
│   −  ██████████▒▒▒▒▒▒  +   │
└────────────────────────────┘
```

## Settled

- **The value stop inside a tile goes, and so does `LIGHT_PRESS`.** A light is one stop of the wheel, on or
  off. This is the "press opens the light" option the owner asked to be able to try, with the settings list
  and the open setting folded into one page.
- **Three levels, not four.** `House > Lights > a light`. The open setting is no longer a level of its own,
  and its "press when done" button goes: a double press, a swipe to the right or a tap on the title bar
  goes back, as everywhere.
- **All lights opens a page too**, with the same Power button and tabs, for the lights that are on.
- **A switch, and a light that can only be on or off, still turn on or off at a press.** A page with
  nothing but a Power button would be a step that offers nothing. So a press means two things in one list:
  a tile that opens a page ends in `›`, and a tile that turns on or off does not.
- **The page opens on Brightness**, every time. Tabs only show what the light offers; a light with
  brightness only has no tab row. A tab is 76 px tall, the touch size, however small its label.
- **Opening stays safe.** Opening a light's page changes nothing. The light changes when the wheel turns,
  as on an open setting today.
- **An entity with no icon set in Home Assistant keeps its kind's pixel icon** (bulb, bolt, sparkle).
  Home Assistant can hand out its own default for each kind, but that is one bulb for every light and one
  palette for every scene, so it would add a lookup and tell nothing apart.
- **An icon's name is checked before it is used**, as letters, digits and hyphens after `mdi:`. A name the
  app has no shape for shows the kind's icon.
- **The whole icon set is in the app**, about 2.6 MB, so any icon picked in Home Assistant works without a
  rebuild and without the internet. Icons from other sets than `mdi:` fall back to the kind's icon.
- **A shortcut needs only its own label**, as a scene does today: no second label, and no room.
- **The launcher still sends one list**, with the shortcuts in it, and a page can still only run what that
  list held.
- **"House" is the name in the app menu.** The app's folder stays `rooms`: the folder name is in the deck,
  the scripts and the copy already on the R1.
- **Same branch and pull request** as the House page by kind, as the owner asked for that work.

## Decisions

### 1. On a light's page, what does a press of the side button do?

The wheel is taken by the visible setting, so the press is the only other input without touch.

- **A. Power.** The Power button is the outlined thing, and a press turns the light on or off.
  - + On and off stays quick: open the light, press.
  - + Matches the owner's description: a button at the top for on/off, tabs by touch.
  - − Warmth and Colour can only be reached by touch, or by asking Penguin Frog.
  - − The wheel and the press act on two different things on one screen. "The outline is the cursor" gets
    an exception, written into the design rules: the outline shows what the press does, and the marker on
    the scale shows what the wheel does.
- **B. Next tab.** A press moves from Brightness to Warmth to Colour and round again.
  - + Every setting is reachable with the wheel and the button.
  - − On/off on the page needs a tap, or a turn of Brightness down to 0.
  - − A light with one setting has no tabs, so its press would have to mean something else.
- **C. Back**, as "press when done" is today.
  - − It repeats the double press, and leaves on/off and the tabs to touch.

**Chosen: A.** B lost because on/off is the everyday task and the owner asked for tabs by touch; C because it repeats the double press.
Depends on: nothing.

### 2. How are Home Assistant's icons drawn?

Home Assistant's icons are Material Design Icons: smooth shapes on a 24 x 24 grid. The page's own icons are
pixel art.

- **A. As pixels.** Each icon is drawn on its 24 x 24 grid with every cell fully on or off, then shown at
  twice the size, 48 px, as the pixel icons are.
  - + Sits with the pixel fonts and icons. Tried on the owner's eight icons: all stay readable.
  - − Very fine detail can close up (the small rays of `light-flood-up`).
- **B. Smooth, as Home Assistant shows them.**
  - + Exactly the icon picked in Home Assistant.
  - − Smooth curves beside pixel type: two styles on one row.
- **C. Keep the pixel icons, and pick one by the entity's name or icon name** (a lamp, a strip, a plug).
  - + One style, no new files.
  - − Only a handful of shapes, and a table to keep up. Not what was asked.

**Chosen: A.** B lost to keeping one style on a row; C does not show the icon picked in Home Assistant.
Depends on: nothing.

### 3. Where does Shortcuts live, and what happens to Scenes inside House?

- **A. A deck page of its own, and scenes move there.** The wheel flips clock, Penguin Frog, House,
  Shortcuts. House keeps Lights and Devices.
  - + What the owner asked for: a top-level item. One flip from House, and one place for a scene.
  - − A second page to build, sharing the look and the press logic with House.
  - − House is left with two tiles.
- **B. A deck page of its own, and scenes stay in House too.**
  - + Nothing moves for someone used to House > Scenes.
  - − The same scene in two places.
- **C. A tile inside House**, in place of Scenes.
  - + The least to build.
  - − Not top level.

**Chosen: A.** B lost because the same scene would be in two places; C is not top level.
Depends on: nothing.

### 4. What can be a shortcut?

Today the launcher allows on/off for lights and switches, and running a scene. Anything more is a change to
the launcher's own list of what a page may do. Every kind below needs the label, as a scene does.

- **A. Scenes only, for now.**
  - + No change to what the launcher allows.
  - − The frame's scripts, and the automations still to be made, cannot be shortcuts until a later change.
- **B. Scenes, scripts and buttons** (a `button`, or an `input_button` helper). Each kind gets one action
  and no data: run, or press. An automation becomes a shortcut by starting on a press of an `input_button`.
  - + The frame's scripts work today: next picture, send the picture to the phone.
  - + A button is how Home Assistant means an automation to be started by hand: its own conditions still apply.
  - − A script can do anything, so the label is the only gate. A script that needs fields runs without them.
- **C. B, and automations themselves**, started directly.
  - + No helper to make for each automation.
  - − Starting an automation directly skips its trigger and its conditions, which can surprise.
  - − An automation's "on" means enabled, not running, so its tile would have no honest state.

**Chosen: B.** A lost because the frame's scripts would have to wait; C because starting an automation
directly skips its conditions.
Depends on: 3 (with C there, these are rows of the tile inside House).

## Open questions

None for anyone but the owner.

## Evidence

- A light's tile, its value stop and `LIGHT_PRESS`: `apps/rooms/index.html`, `thingRow()` and `stop()`
- The settings list and the open setting: `apps/rooms/index.html`, `build()` at `path.length === 3`, `paintOpen()`
- What the launcher allows: `app/src/main/java/dev/andrea/r1launcher/HomeAssistant.kt`, `set()` and `ACTIONS`
- The list of what shows, and the label: `HomeAssistant.kt`, the `AREAS` template
- The deck's pages: `app/src/main/assets/home/index.html`, `DECK`
- The app menu's names: `apps/*/manifest.json`, read in `MainActivity.kt`
- Home Assistant's default icons by kind, from its `frontend/get_icons` command: `mdi:lightbulb` for a
  light, `mdi:palette` for a scene, `mdi:script-text` for a script
- Icons set by the owner in Home Assistant on 29 Dec 2026: four lights (`mdi:floor-lamp-dual`,
  `mdi:wall-sconce-outline`, `mdi:light-flood-up`, `mdi:lamp-outline`), every scene, and two of the seven scripts
- Material Design Icons 7.4.47: 7,447 icons, one path each, [Pictogrammers Free
  License](https://pictogrammers.com/docs/general/license/)
- The pixel test: each icon's path filled on a 24 x 24 canvas, each cell on when at least 43% covered, shown at 48 px
