# Rooms: design

Status: the first design was chosen by the owner on 20 Dec 2026; its build steps are in
[rooms-plan.md](rooms-plan.md). On 29 Dec 2026 the owner chose a second design, [the House page by
kind](#second-design-the-house-page-by-kind), which replaces the House and Room levels and the look, and
the same day a third, [a light's page, Home Assistant's icons and
Shortcuts](#third-design-a-lights-page-icons-and-shortcuts), which replaces the light's tile and its settings
and moves scenes to a page of their own. The rest of this note is the first design, kept as the record of
why the inputs work as they do; where a later design replaced something, it says so.
The rules that carry over to other pages are in [designing-for-the-r1.md](designing-for-the-r1.md).

Rooms is the part of the home deck that controls the house through Home Assistant. This note redesigns how
it is used, and sets the patterns that later device types, scenes and other functions build on. The first
build is a prototype with lights and switches only.

## Third design: a light's page, icons and Shortcuts

Asked for by the owner on 29 Dec 2026, after trying the second design on the R1. The four decisions, their
options and the evidence are in
[light-page-icons-shortcuts-design.md](light-page-icons-shortcuts-design.md); the build steps are in
[light-page-icons-shortcuts-plan.md](light-page-icons-shortcuts-plan.md). In brief:

<p align="center">
  <img src="screens/house-lights.png" alt="Lights: one tile for each light, with its own icon" width="200">
  <img src="screens/house-light.png" alt="A light's page: Power, three tabs, and Brightness at 60%" width="200">
  <img src="screens/shortcuts.png" alt="Shortcuts: scenes, a script and a button" width="200">
</p>

- **A light's tile is one button.** A press opens the light's page. The value in the tile ("60%") is only
  a word. This replaces decision 2 below: the value as a second stop, and the `LIGHT_PRESS` setting, are
  gone.
- **A light's page.** A Power button on top, and under it one of Brightness, Warmth or Colour, chosen with
  tabs. The wheel always changes the setting that is showing, a press of the side button is always Power,
  and the tabs are touch only. The light's settings list and the open-setting level, with its "press when
  done", are gone: the house has three levels.
- **Icons from Home Assistant.** A tile shows the icon set for that entity, drawn on the icon's 24 x 24
  grid with hard cells so it sits with the pixel type. The whole Material Design Icons set is inside the
  app.
- **Shortcuts.** A deck page after House for what is run and not switched: scenes, scripts, `button` and
  `input_button`. Each needs the label on itself. House keeps Lights and Devices. The app menu says House
  and Shortcuts.

What it costs: turning a light off is one press more than in the second design, because the first press
on a tile now opens it. The owner chose that for a tile that always does the same thing. Warmth and Colour
need a finger on the screen.

One thing came out of trying it on the R1. A flip from House to Shortcuts closed the connection to Home
Assistant and opened a new one, and the new one took 2.4 s to list the house, during which a press on a
shortcut waited. The launcher now keeps the connection for half a second after a page stops watching, so a
flip between the two keeps it: the same press went out 51 ms after the flip.

## Second design: the House page by kind

Chosen by the owner on 29 Dec 2026, after a week with the first design. Built on the branch
`feat/house-by-kind`, together with the label filter.

The second design's own screenshots were replaced by the third design's, above. All of them are from the R1,
showing the pages' sample house.

### What was wrong

The owner's report, and what the hub held that day:

| Report | Cause |
|---|---|
| Landing on a room is busy: scenes, lights and switches in one long list | The house has one real room, so the House level added a step and no order. That room's list held everything |
| The House page is long | Ten scenes, nine of them colour presets of one lamp, and eight of those with no area: eight rows above the first room |
| A light has two boxes, on/off and `›` | Decision 2 of the first design. Every light cost two wheel stops, on or off |
| A scene, a light and a switch look the same | Every row was a white outline. The kind was only in the name |
| Things show that are never used from the R1 | Everything in Home Assistant was listed. The only way to leave something out was to hide it everywhere |

### Decisions

**1. How is the house organised?** The third design moved Scenes to the Shortcuts page.

- **Chosen: a House page by kind.** `House > Lights | Scenes | Devices`. Each is a tall tile with its
  colour, its icon and a summary, and opens a short list. Rooms are headings inside Lights. With three tiles
  nothing on the House page scrolls.
- A deck page per kind, flipped with the wheel as rabbitOS 2 flips its cards: not chosen. One level
  shallower, but a long list is a long walk to the next page.
- Keep `Rooms > Living Room` and tidy the room page with icons, colours and grouped scenes: not chosen. The
  smallest change, but the extra level stays.

Lights is first because the owner's everyday tasks are lights on and off, dimming and colours.

**2. How does one light give both on/off and its settings?** Replaces decision 2 of the first design.
Replaced in turn by the third design: a press opens the light's page.

- **Chosen: press what you change.** One tile per light. A press on the tile turns it on or off. While the
  light is on and has settings, its value ("60%") is the next stop of the wheel, inside the same tile, and a
  press there opens the settings with the outline on Brightness. An off light has one stop.
- Press toggles, and the settings open by touch or by voice only: not chosen. No route to dimming with the
  wheel and the button.
- Press opens the light, with Power as its first row: not chosen as the default, because on/off then takes
  two presses. The owner asked to be able to try it, so it is built: set `LIGHT_PRESS` to `'open'` at the top
  of `apps/rooms/index.html`.

The value is part of every light's tile from the start and only stops being a stop of the wheel, so a row
keeps all its parts and is still changed in place. When a light goes off under the outline, the outline
moves to that light's tile. A tap on a value that is not a stop is a tap on its tile.

**3. What shows?**

- **Chosen: only what has the label `expose-to-r1` in Home Assistant.** A light or switch needs the label
  on itself or its device, and on its room. A scene needs only its own.
- A room's label showing everything in the room: not chosen. One label on a room would bring back the busy
  list.
- Ignoring labels on rooms: not chosen. A room's label is how a whole room is kept off the R1.
- With nothing labelled, showing everything: not chosen. The page shows a hint that names the label.
- A room's scenes inside the room, or in both places: not chosen. Scenes are only under Scenes.

The filter is in the launcher (`HomeAssistant.kt`), not only on the page, so a page cannot switch something
without the label. The label is matched by its ID, `expose_to_r1`. The template uses `label_entities`,
`label_devices` and `label_areas`, and not `labels(device_id(x))`: for something with no device that is
`labels(none)`, which returns every label. A label change shows the next time the page comes to the front,
or when a light, switch or scene changes. Following label changes live would need another subscription, and
is not built.

**4. The look**

Three looks were drawn on the same seven screens: Sticker windows (thick outlines, striped title bars, hard
offset shadows), Phosphor (one hue per section, thin rules, fills only where something is on) and Card stack
(a band of colour on top, borderless slabs, closest to rabbitOS 2).

- **Chosen: Sticker windows, with Phosphor's off rows.** A striped title bar per level. What is on is a
  solid tile in its kind's colour, standing on a hard shadow in a second colour. What is off is a plain line
  with a thin rule under it, so a long list is not a column of boxes.
- Card stack: not chosen. Its off slabs were dark grey on black, 1.3:1, so their edges barely showed.

The principle: **colour says the kind, a fill says it is on.** The state is still a word or a number too.

| Thing | Colour | Used for |
|---|---|---|
| Lights | `#ff8a1f` orange | Title bar, bulb icon, the fill of a light that is on |
| Scenes | `#ff4fa8` pink | Title bar, icon, the fill while a scene says "done" |
| Devices and plain switches | `#19e0c8` teal | Title bar, icon, the fill of a switch that is on |
| Shadow | `#b07cff` purple under orange, teal under pink, pink under teal | The shadow of what is on, and the ring while pressed |
| Rule under what is off | `#c26100`, `#cf4590`, `#109282` | The kind's dim colour: 5.0:1, 4.9:1 and 5.5:1 on black |
| Dim text | `#9a9a9a` | Room headings, "off", breadcrumbs: 7.5:1 on black |

Black text on the fills is 8.9:1 on orange, 6.9:1 on pink and 12.5:1 on teal. The cursor is a 5 px white
outline. On a tile that is on, the shadow reaches 3 px further, so it still shows outside the outline.
A light's bulb is an outline when off and solid with rays when on. There are no gradients or glows; the
title bar's stripes are hard lines.

Changed from the first design's look: the 2 px grey box round every row is gone, the radius is 6 px and not
10, and the title is black on the kind's colour. A light's value is 60 px tall, under the 76 px touch size:
the tile round it takes the tap when the value is not a stop, and is 88 px tall.

### Wheel clicks and presses, before and after

Counted from the House level with the outline on its first row, for the owner's house on 29 Dec 2026:
one room with three lights and ten scenes, taking Corner light and TV lamp as on and Sunset Lamp as off.
The second and third designs assume the three lights, their room and the scene Default have the label, and
nothing under Devices, so House holds one tile. The counts were worked out from the pages' lists, not timed
on the device. Lists loop below the House level, so the shorter way round is counted.

| Task | First design | Second design | Third design |
|---|---|---|---|
| All lights off | 10 clicks, 2 presses | 0 clicks, 2 presses | 0 clicks, 3 presses |
| TV lamp off | 10 clicks, 2 presses | 2 clicks, 2 presses | 1 click, 3 presses |
| Reach TV lamp's Brightness | 10 clicks, 3 presses | 1 click, 3 presses | 1 click, 2 presses |
| Reach Corner light's Colour | 14 clicks, 3 presses | 5 clicks, 3 presses | 1 click, 2 presses, 1 tap |
| Run the scene Default | 8 clicks, 2 presses | 1 click, 2 presses | 1 click, 1 press |

In the first design, eight of the clicks in every row were the walk past the scenes with no area to reach
the room. In the second, a light that is on had two stops and a light that is off had one, so the counts
for one lamp changed by a click or two with what was on. In the third every light is one stop, so the
counts depend only on where the lamp is in the list; on/off costs a press more, and a setting a press less.
With a tile under Devices, the scene is one click further.

### Not built

- A Frame section (next picture, send to the phone). Those are scripts, which the launcher does not allow
  yet: it needs an entry in the list of what a page may do, and a label rule of its own.
- Folding a lamp's colour scenes into the lamp's own page. Labels already keep them off the R1.

### Sources

- rabbitOS 2's cards: <https://rabbit.tech/newsroom/rabbitos-2-launch>
- A colour per control on the OP-1: <https://teenage.engineering/guides/op-1/original/layout>
- Home Assistant 2026.2's Home dashboard, by summaries and areas: <https://www.home-assistant.io/blog/2026/02/04/release-20262>
- The tile card, where the icon toggles and the rest opens more: <https://www.home-assistant.io/dashboards/tile>
- The M5Stack Dial as a Home Assistant control: <https://docs.m5stack.com/en/homeassistant/applications/dashboard/dial_v1.1_ha_hmi>
- Icons: the [Pixel Icon Library](https://pixeliconlibrary.com) by HackerNoon, CC BY 4.0. The two bulbs are in
  `apps/rooms/icons/`, with the licence note.

## Requirements

- The wheel needs no switch to say what it does. It moves where moving is expected, and changes a value when
  a setting is open.
- A light has a quick on/off, and a way to its settings: brightness, warmth, colour.
- Nothing blinks or jumps after a press. It is always clear what the press did.
- Everything uses four inputs only: the wheel, a single press, a double press, and touch. No action needs
  the wheel and the button together.
- Hold to talk works as today, with a clear sign that Penguin Frog is listening.
- The patterns leave room for other devices, scenes, more rooms, and other Home Assistant functions.

## The inputs

| Input | Does |
|---|---|
| Wheel | Acts on what is outlined. In a list it moves the outline, and the list loops. On an open setting it changes the value |
| Press | Does what the outlined thing says: a light turns on or off, a light's value opens its settings, an open setting closes |
| Double press | Back: up one level. Everywhere in the launcher |
| Triple press | Sleep. The screen also sleeps by itself after a minute, as today |
| Hold | Talk to Penguin Frog. The microphone starts when the hold is recognised (0.35 s): a tick, a short tone, and he comes to the front |
| Touch | A tap is a press on that thing. A tap on a breadcrumb jumps back to it. A swipe to the right is back: from anywhere on the home deck, from the left edge in other apps |

## Review of today's page

Run with the usability heuristics, cognitive load, accessibility (WCAG 2.1 AA) and visual craft lenses.
Verdict: **needs work**. The look is sound; the interaction model is the problem.

| # | Finding | Lens | Why it matters |
|---|---|---|---|
| 1 | The wheel has two meanings on one screen, told apart by a small "wheel: move" label far from the selected tile | Consistency, recognition over recall | You must remember the mode. A turn meant to scroll changes a real light |
| 2 | In a "wheel:" mode the wheel cannot leave the page. The way out is to press through the cycle | User control and freedom | No visible exit |
| 3 | After a press the tile shows the new state, then goes back to Home Assistant's last answer after 0.7 s, then changes again | Visibility of system status | This is the blink: the page contradicts itself |
| 4 | A press arrives 0.3 s after the button is let go (the launcher waits for a second press), with nothing on screen meanwhile | Visibility of system status | Reads as a missed press, so people press again |
| 5 | The "wheel:" label and the "2 on" count trade places; the bar appears and disappears with the mode; every change redraws all tiles | Minimalist design, extraneous load | Things move that the user did not touch |
| 6 | The bar means brightness, warmth or colour depending on the mode, with the same look | Recognition | One sign, three meanings |
| 7 | "No answer" replaces the count at the top right and goes at the next redraw | Error recovery | The error is not on the tile that failed, and does not last |
| 8 | A two-column grid walked by an up/down wheel | Mental model | The outline zigzags; a list moves the way the wheel turns |
| 9 | The screen is about 278 pixels per inch, so the usual 44 px touch target is 4 mm here. The "wheel:" label is about 40 px tall and the room name 24 px | Accessibility: target size | Both are the only touch route to their function, and too small to hit |
| 10 | The bar's track is #333 on black, about 1.7:1 | Accessibility: non-text contrast (1.4.11) | The empty part of the bar is close to invisible |
| 11 | "move", "bright", "away" are the page's own words | Match with the real world | Home Assistant says "brightness" and "unavailable" |
| 12 | Hold and turn needs the wheel and the button at once, on the same side of the device, and is not on the screen | Operable, recognition | Hard to do, and nothing says it exists (owner's report) |
| 13 | Every press starts the microphone for a moment, and Android shows its microphone indicator | Visibility of system status | An icon appears for something the user did not ask for |

What passes: text contrast (dim grey on black is about 7.5:1, the accent about 6.7:1), state is never shown
by colour alone, the outline is a clear focus indicator, and there are no gradients, glows or looping motion.

## The screens

The first design's screens. The House and Room levels were replaced by [the second
design](#second-design-the-house-page-by-kind); Light settings and Open setting work the same, in the new look.

On the 480 x 640 screen. The box is the outline.

```
 House                     Room                      Light settings            Open setting

                           Rooms                     Rooms › Living Room       … › Corner light
 ROOMS           3 on      LIVING ROOM     2 on      CORNER LIGHT              BRIGHTNESS
┌───────────────────┐     ┌──────────────┐┌───┐     ┌───────────────────┐
│ Living Room 2 on ›│     │All lights 1/2││ › │     │ Power          on │            60%
└───────────────────┘     └──────────────┘└───┘     └───────────────────┘
  Pond         off ›        Corner     60%   ›        Brightness    60% ›       ┌──────────────┐
  Kitchen      1 on ›       TV lamp    off   ›        Warmth      2700K ›       │██████████    │
                            Fan        off            Colour     orange ›    −  └──────────────┘  +

                                                                               press when done
```

- **House**: one row per room, with how many things are on. A press opens the room. This is the page of the
  deck, so past its first and last row the wheel flips the deck, as today. Every list below it loops.
- **Room**: a row per light and switch, and All lights first when there are two or more lights. A light's
  row has two parts, each a stop for the wheel: on/off, and `›` for its settings. A switch has one part.
- **Light settings**: Power, then what the light offers. A press on Power turns it on or off; a press on
  another row opens it.
- **Open setting**: the value in large type, a scale that shows where it is (a level for brightness, a row of
  whites for warmth, a row of colours for colour, with the current one outlined), and `−` and `+` for touch. The wheel changes the value and the light
  follows. An amount stops at its ends with a bump; colour goes round. A press closes it.
- **Breadcrumbs**: the line above the title names the levels above, never the current one. Each is a touch
  target that jumps to that level. When they do not fit on one line, the earliest become `…`.

## Decisions

### 1. How do you move between rooms?

Replaced on 29 Dec 2026: the House page lists kinds, and rooms are headings inside Lights.

- **Chosen: B. A House page that opens rooms.** Rooms is one page of the deck, a list of rooms.
- A. Room after room (today): rejected, the wheel passes every row of every room and there is no place for
  house-wide things.
- C. Room after room with a list on demand: chosen first, then dropped. A room page cannot both loop and
  walk on to the next room.

### 2. On a room, how do you reach both on/off and a light's settings?

Replaced on 29 Dec 2026 by one tile per light, with its value as a stop while it is on. Twice the wheel
clicks did prove tiresome.

- **Chosen: A. Two stops on a row** (the owner's first proposal): an on/off part and a `›` part.
- B. Press toggles, settings by a tap on `›` or by hold and turn: chosen first, then dropped with hold and
  turn. Without it the settings had no route by wheel and button.
- C. Press opens the light: rejected, on/off would take two presses and a way back.

If twice the wheel clicks proves tiresome, the cheap change is to make `›` touch-only again and try it.

### 3. In a light's settings, how does the wheel come to change a value?

- **Chosen: A. Open a setting to change it**, on the whole screen.
- B. Grab a setting in the list (as Settings does for volume): rejected, grabbed or not is a small
  difference on a small screen.
- C. The wheel always changes and the press moves on: rejected, a press would no longer mean "do this".

### 4. How do you go back?

- **Chosen (owner's proposal): a double press goes back, everywhere. Sleep moves to a triple press. Lists
  loop. Breadcrumbs at the top show the way and jump back by touch.**
- The header as a wheel stop, going back past the top of a list, a Back row at the end: all rejected, the
  double press replaces them and the wheel then only ever moves or changes.

### 5. When does the microphone start?

- **Chosen: when a hold is recognised (0.35 s), with a cue**: a tick, a short tone, and Penguin Frog comes
  to the front and bobs, as he already does on a hold.
- At button down (today): rejected, Android's microphone indicator flashes on every press.
- Known cost: he can miss what is said in the first third of a second. The tone is the sign to speak.

## Settled

Interaction:

- **Lists, not a grid** (finding 8). One column of rows: the name on the left, the state on the right.
- **Rows are changed in place** (5). A row keeps all its parts in every state.
- **A row shows what was asked until the house agrees** (3): at once, and until Home Assistant reports that
  state or 3 seconds pass.
- **A failure is shown on the row that failed** (7): "no answer", until the next action on that row.
- **The outline answers the button at once** (4): it shows "pressed" while the button is down.
- **Opening a setting changes nothing.** The light changes only when the wheel turns.
- **After a rest, start at the top.** If Rooms comes back to the front after more than two minutes, it shows
  the House page, so a turn of the wheel never changes a light on a screen nobody remembers opening.
- **Haptics**: a light tick for each step, a firmer bump at the end of a range and where a list loops, one
  tick for on and two for off.
- **All lights stays**. Since the second design it is the first row of Lights, for the whole house.
- **Hold and turn is removed** (12), from Rooms and from the home deck.
- **Device kinds are described, not hard-wired.** For each kind the page holds what its row says, what a
  press does, and its settings. Each setting is one of a few shared types: *on/off*, *amount* (two ends:
  brightness, warmth), *round* (goes round: colour). Light and switch are the first two kinds.

Look and accessibility:

- **Touch targets are at least 76 px (7 mm) both ways** (9). Rows are 88 px tall, `−` and `+` are 88 px
  wide, breadcrumbs have a 76 px tall touch area.
- **Text**: 32 px for names, 28 px for states and breadcrumbs, the pixel title font in multiples of 8 only.
- **State is a word as well as a colour.** Unavailable is a dashed rule and the word.
- **No bar on a row**: the percentage says it. The bar is on the open setting, with its track outlined in
  the dim grey (10).
- **The value is white on black**, outside the scale, so it reads on any colour.
- **Every state is drawn**: off, on, unavailable, outlined, pressed, no answer; a value at either end;
  looking for the house, cannot reach the house, no rooms yet.
- **Motion**: only colour changes on a row, 120 ms. Levels change at once. Nothing loops or blinks.
- **Real controls underneath**: rows are buttons with their pressed state, the open setting is a slider with
  its value, "no answer" is a status.
- **Words**: "brightness", "warmth", "colour", "unavailable". No "wheel:" label.
- **Kept on purpose**: the launcher's black background and pixel fonts. The second design added a colour
  for each kind.

Left out for now, on purpose: opening the only room directly when the house has one; named colour swatches
to tap; a slide between levels; faster steps on a fast spin.

## How it grows

Not in the prototype. Here to check that the patterns hold.

| Kind | Its row says | A press | Settings |
|---|---|---|---|
| Light | 60% | on/off | brightness, warmth (*amount*), colour (*round*), effect (*choice*) |
| Switch | on | on/off | none |
| Scene, script, button | its name | runs it; the row says "done". A script that takes a while says what it is doing until it ends | none |
| Fan | 50% | on/off | speed (*amount*), preset (*choice*), swing (*on/off*) |
| Blind, cover | open 40% | open or close; stop while moving | position (*amount*) |
| Speaker, media player | playing, and the title | play/pause | volume (*amount*), source (*choice*), next and previous (*action*) |
| Heating | 21°, heat | opens its settings | target (*amount*), mode (*choice*) |
| Lock | locked | lock; unlock needs a second press | none |
| Sensor | 21.4 °C | nothing; the wheel passes it | none |

Two more setting types cover all of it: *choice* (the wheel picks one from a list) and *action* (a press
runs it).

- **Scenes**: built. Every labelled scene is a row under Scenes on the House page, by name, whatever its
  area. A press runs the scene and the row says "done".
- **Devices**: built. A switch that is one named part of a device (a voice satellite's "Timer ringing", a
  picture frame's "Pause slideshow") is a row under Devices, the last tile of the House page, and not under
  Lights. Home Assistant's entity registry tells them apart: the device's main entity has no name of its
  own. One flat list, each row with the device's name in front. A level for each device is not built.
- **Order of rooms**: by name today. Later from Home Assistant's floors, or the most used first.
- **Other Home Assistant functions** go on the House page as tiles of their own kind and colour, such as the
  picture frame.
- **Voice that knows the room**: a hold inside a room could tell Home Assistant which room is meant.
  "Penguin Frog, open the kitchen" could land on that room.
- **What the launcher allows**: today the native part knows lights and switches by name and allows two
  actions. For the first new kind it should move to a table per kind of device: what each can do and which
  actions and values are allowed. The page draws from that and cannot do anything outside the table.

## Evidence

- The wheel's switch, and the wheel changing a value when it is not on "move": `apps/rooms/index.html:56`, `:175`, `:233`
- Every draw rebuilds all tiles: `apps/rooms/index.html:130`
- The page returns to Home Assistant's last answer after 0.7 seconds: `apps/rooms/index.html:52`, `:164`
- The "wheel:" label and the count share one place: `apps/rooms/index.html:18`; "no answer" goes there: `:171`
- A press is sent 0.3 seconds after release; a second press sleeps: `app/src/main/java/dev/andrea/r1launcher/SideButton.kt:30`, `:63`
- Every button down starts the microphone: `app/src/main/assets/home/index.html:180`
- Hold and turn in the deck: `app/src/main/assets/home/index.html:164`
- "back" on the home deck always shows the clock and is not passed to pages: `app/src/main/assets/home/index.html:158`, `:195`
- Settings: two levels with `enter()` and `up()`, a remembered selection per level, a "< Settings >" line that
  goes up, moving the selection without a redraw, `−` and `+` on a value: `apps/impostazioni/index.html:115`, `:149`, `:375`
- The Camera's stronger haptic at the end of a range: `apps/camera/index.html:577`
- The screen sleeps by itself after the system timeout, 60 s on this R1: `MainActivity.kt:98`
- Screen: 480 x 640 at 2.88 inches is about 278 pixels per inch, so 7 mm is about 76 px.
- The owner's house on 20 Dec 2026: one room with two lights (one is a light group) and two switches.
