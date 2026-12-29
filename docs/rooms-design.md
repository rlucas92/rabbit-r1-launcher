# Rooms: design

Status: chosen by the owner on 20 Dec 2026. The build steps are in [rooms-plan.md](rooms-plan.md).
The rules that carry over to other pages are in [designing-for-the-r1.md](designing-for-the-r1.md).

Rooms is the part of the home deck that controls the house through Home Assistant. This note redesigns how
it is used, and sets the patterns that later device types, scenes and other functions build on. The first
build is a prototype with lights and switches only.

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
| Press | Does what the outlined thing says: a light turns on or off, a `›` opens, an open setting closes |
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

- **Chosen: B. A House page that opens rooms.** Rooms is one page of the deck, a list of rooms.
- A. Room after room (today): rejected, the wheel passes every row of every room and there is no place for
  house-wide things.
- C. Room after room with a list on demand: chosen first, then dropped. A room page cannot both loop and
  walk on to the next room.

### 2. On a room, how do you reach both on/off and a light's settings?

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
- **All lights stays**, as the first row of a room with two or more lights, with the same two parts.
- **Hold and turn is removed** (12), from Rooms and from the home deck.
- **Device kinds are described, not hard-wired.** For each kind the page holds what its row says, what a
  press does, and its settings. Each setting is one of a few shared types: *on/off*, *amount* (two ends:
  brightness, warmth), *round* (goes round: colour). Light and switch are the first two kinds.

Look and accessibility:

- **Touch targets are at least 76 px (7 mm) both ways** (9). Rows are 88 px tall, `›`, `−` and `+` are 88 px
  wide, breadcrumbs have a 76 px tall touch area.
- **Text**: 32 px for names, 28 px for states and breadcrumbs, the pixel title font in multiples of 8 only.
- **State is a word as well as a colour.** Unavailable is a dashed border and the word.
- **No bar on a row**: the percentage says it. The bar is on the open setting, with its track outlined in
  the dim grey (10).
- **The value is white on black**, outside the scale, so it reads on any colour.
- **Every state is drawn**: off, on, unavailable, outlined, pressed, no answer; a value at either end;
  looking for the house, cannot reach the house, no rooms yet.
- **Motion**: only colour changes on a row, 120 ms. Levels change at once. Nothing loops or blinks.
- **Real controls underneath**: rows are buttons with their pressed state, the open setting is a slider with
  its value, "no answer" is a status.
- **Words**: "brightness", "warmth", "colour", "unavailable". No "wheel:" label.
- **Kept on purpose**: the launcher's black, white and pixel fonts, 30 px margin, 10 px padding and radius.

Left out for now, on purpose: opening the only room directly when the house has one; named colour swatches
to tap; a slide between levels; faster steps on a fast spin.

## How it grows

Not in the prototype. Here to check that the patterns hold.

| Kind | Its row says | A press | Settings |
|---|---|---|---|
| Light | 60% | on/off | brightness, warmth (*amount*), colour (*round*), effect (*choice*) |
| Switch | on | on/off | none |
| Scene, script, button | its name | runs it; the row says "done" | none |
| Fan | 50% | on/off | speed (*amount*), preset (*choice*), swing (*on/off*) |
| Blind, cover | open 40% | open or close; stop while moving | position (*amount*) |
| Speaker, media player | playing, and the title | play/pause | volume (*amount*), source (*choice*), next and previous (*action*) |
| Heating | 21°, heat | opens its settings | target (*amount*), mode (*choice*) |
| Lock | locked | lock; unlock needs a second press | none |
| Sensor | 21.4 °C | nothing; the wheel passes it | none |

Two more setting types cover all of it: *choice* (the wheel picks one from a list) and *action* (a press
runs it).

- **Scenes**: built. A room's scenes are its first rows, by name, above All lights. Scenes with no area are
  rows on the House page, above the rooms. A press runs the scene and the row says "done". Folding many
  scenes into one `Scenes ›` row is not built.
- **Devices**: built. A switch that is one named part of a device (a voice satellite's "Timer ringing", a
  picture frame's "Pause slideshow") is a row on the Devices page, the last row of the House page, and not in
  its room. Home Assistant's entity registry tells them apart: the device's main entity has no name of its
  own. One flat list, each row with the device's name in front. A level for each device is not built.
- **Order of rooms**: by name today. Later from Home Assistant's floors, or the most used first.
- **Other Home Assistant functions** go on the House page as rows: everything off, a running timer, what is
  playing.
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
- The owner's house today: one room with two lights (one is a light group) and two switches.
