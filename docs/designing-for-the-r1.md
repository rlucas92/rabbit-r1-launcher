# Designing features for the R1

Notes for adding a page or a feature to this launcher. They come from building the House page (the app `rooms`), where the first
version was confusing, the second was clear but busy, and the third sorted the house by kind. [rooms-design.md](rooms-design.md) has the full story of that
page; this file keeps the rules that should carry over to anything else.

## What the device gives you

| Part | What it is | What follows from it |
|---|---|---|
| Screen | 480 x 640, 2.88 inches, about 278 pixels per inch. A page's CSS pixel is one screen pixel | 7 mm, a comfortable touch target, is 76 px. The "44 px" rule from phones is 4 mm here |
| Wheel | Clicks up and down. It has no position, only steps | Good for moving in a list and for changing one value. It cannot point at something across the screen |
| Side button | One button, on the same side as the wheel | Press, double press, triple press and hold are four different things. Wheel and button together is hard to do: never ask for it |
| Touch | A finger covers about a third of the screen's width | Fine for a tap on a big row. Poor for small targets, sliders and anything near another target |
| Vibration, tone | Short ticks, one tone | The only feedback that works when you are not looking |
| Microphone | Penguin Frog, on a hold | Anything long or awkward to dial is better said |

## What each input means

These hold in every page. A feature that needs one of them to mean something else needs a different design.

| Input | Means | Never |
|---|---|---|
| Wheel | Acts on what is outlined: it moves the outline in a list, on a page for one thing's settings it changes the value that is showing | Two meanings on one screen. A mode switch for the wheel |
| Press | Does what the outlined thing says | "Next field", "change mode", or anything the row does not say |
| Double press | Back: up one level | Anything else. The launcher takes it before the page does |
| Triple press | Sleep | |
| Hold (0.35 s) | Talk to Penguin Frog | A page's own hold action |
| Tap | A press on the thing tapped | A different result from wheel then press on the same thing |
| Swipe to the right | Back. On the home deck it can start anywhere | A drag to the right for anything else in a deck page |
| Swipe up from the bottom edge | The app menu | |

## Rules that held up

**One screen, one job for the wheel.** If the wheel must do a second thing, that is a second screen. On
the House page a light opens on a page of its own, and only there does the wheel change a value. The first version
switched the wheel's job with a small label, and a turn meant to scroll changed a real light.

**The outline is the cursor.** Exactly one thing is outlined, and both the wheel and the press act on it.
A row is one stop and does one thing at a press: a tile that opens a page ends in `›`, and a tile that
acts does not. The one exception is a page where the wheel changes a value, such as a light's page. There
the outline stays on what a press does (Power), and the marker on the scale shows what the wheel changes.

**What only touch can reach must be optional.** The tabs on a light's page are touch only, because the
wheel and the button are both taken. That holds because the page opens on the tab used most (Brightness),
and the others can be asked of Penguin Frog.

**Lists, in one column.** The wheel goes up and down, so the outline should too. A grid makes it zigzag.

**Lists loop, except at the top of a deck page.** Below the first level a list goes round, with a firmer
vibration where it wraps. On the first level the ends of the list flip the deck, so the wheel can always
leave the page.

**Sort by what people come to do.** The first level of the House page is by kind (Lights, Scenes, Devices),
with the everyday one first, and rooms are headings inside it. A first level by room put every kind of thing
in one long list.

**Show only what was asked for.** The House page lists what has the label `expose-to-r1` in Home Assistant.
A page that lists everything the house has is too long for five rows.

**Shallow and named.** Four levels was the most the House page needed. Breadcrumbs above the title name the levels
above, fold into `…` when they do not fit, and jump back on a tap.

**Say what happened, where it happened.** A row is changed in place and never rebuilt, so nothing blinks.
It shows what was asked at once, keeps it until the house reports the same or three seconds pass, and
says "no answer" on that row if the house refused. An error at the top of the screen is not seen.
Something that takes a while says what it is doing on its row until the house reports it has ended, and
only then "done": the frame's next picture says "waking the frame" for the minute the frame takes.

**Answer the button at once.** A press reaches the page 0.3 s after the button is let go, because it may
be the first of two. Show "pressed" on the outline at button down, or the press feels missed.

**Opening is safe.** Moving the outline, opening a level, opening a light's page and choosing a tab change
nothing in the house. Only a press on an action, or a turn of the wheel on a light's page, does. After two minutes away a page
starts again at its first level, so a turn never changes something on a screen nobody remembers opening.

**A spin is one command.** Wheel steps are shown at once and sent when the wheel has rested 0.2 s.

**Amounts stop, circles go round.** Brightness and warmth stop at their ends with a firmer vibration.
Colour goes round. Say which end was reached on the screen too.

## Sizes and look

- Touch targets at least 76 px both ways. Rows are 88 px tall and as wide as the screen allows.
- Names 32 px, states and breadcrumbs 28 px. The pixel title font only in multiples of 8 px.
- About five rows fit under a title. A list longer than that scrolls with the outline.
- State is a word as well as a colour: "on", "60%", "unavailable", "no answer".
- Colour says the kind, and a fill says it is on. Lights are orange, shortcuts pink, devices teal, each with a
  pixel icon. What is on is a solid tile on a hard shadow; what is off is a plain line with a thin rule
  under it; unavailable has a dashed rule. The white outline is the cursor, and a ring in the shadow's
  colour is pressed. No gradients, glows, blinking or looping motion. Only colour changes, in 120 ms.
- Text on a fill is black. Check each pair: 4.5:1 for text, 3:1 for a shape that carries meaning.
- Use the words Home Assistant uses: brightness, area, scene, unavailable.

## Vibration and sound

| Signal | Means |
|---|---|
| 8 ms tick | One step of the wheel |
| 15 ms, once | A press that turned something on, ran something or opened a level |
| 15 ms, twice | A press that turned something off |
| 40 ms bump | The end of a range, a list going round, or a press that could do nothing |
| Tone | The microphone has started |

## Adding to House and Shortcuts

A kind of device is one entry in `KINDS` in `apps/rooms/house.js`: what its row says, what a press does,
and its settings. Light and switch are there today, and scene, script and button for Shortcuts. A setting has one of a few types: on/off, amount (stops at two ends), round (goes
round). "How it grows" in [rooms-design.md](rooms-design.md) lists how fans, blinds, speakers, heating and
locks are meant to fit, and the two setting types they still need (choice and action).

Before adding a kind, answer three questions:

1. What does its row say in a word or a number?
2. What is the one thing a press does? If a press could be dangerous or surprising (unlock a door), it
   should open the thing or ask for a second press, not act.
3. Which of its settings are worth the wheel? Leave the rest to Home Assistant's own app.

The native side keeps a list of what a page may do (`HomeAssistant.kt`): which kinds of entity, which
actions, which values and their ranges. Add to that list for a new kind. A page cannot reach anything else.

## Adding a page to the deck

A deck page is an ordinary mini-app in `apps/`, named in `DECK` in `app/src/main/assets/home/index.html`.
It must call `r1.deck('next' | 'prev')` when the wheel passes the ends of its first level, take `back` and
set `handled` on the event while it has a level to go up, and stop its work on `pause`.

## Testing without switching anything

- In a desktop browser the page runs against a simulated house (`fakeHouse` in `r1.js`): arrow keys are the
  wheel, space is the press, Esc is back.
- `apps/rooms/index.html#check` runs the pages' own checks and never connects to the house.
- On the R1, replace `r1.haSet` in the House and Shortcuts frames with a recorder (`tools/r1-eval.mjs`) before pressing
  anything, and read what it recorded. The rows are real devices.
- `tools/deck-check.sh` and `tools/button-check.sh` send real wheel clicks and button presses over USB and
  stay away from House and Shortcuts.

## Tried and dropped

| Idea | Why it went |
|---|---|
| A "wheel:" label that switches what the wheel does | You had to remember the mode, and the label was far from the selected thing |
| Hold and turn | The wheel and the button are on the same side of the device |
| A grid of tiles | The outline zigzags under an up and down wheel |
| A bar on every row | The percentage says it. The bar belongs on the light's page |
| Showing the new state, then the house's last answer | The page contradicted itself for a moment: the blink |
| Starting the microphone at button down | Android's microphone indicator flashed on every press |
| A back swipe only from a 30 px strip at the left edge | Under 3 mm wide: too hard to hit with a finger |
| A `›` box beside every light, as a second stop | Twice the wheel clicks for every light, on or off, and two boxes to read |
| A light's value as a second stop while the light is on | The same tile did two things, and how many clicks a lamp was away changed with what was on |
| A list of a light's settings, each opening on a screen of its own | Two levels to reach Brightness, and a "press when done" to leave it. One page with tabs is one level |
| A new connection to the house for each deck page | The first press after a flip waited 2.4 s for the new connection's list |
| A first level by room | With one real room it was a step that sorted nothing |
| The same white outline for every row | A scene, a light and a switch could only be told apart by reading |
| Borderless dark grey slabs for what is off | 1.3:1 on black: the edges barely showed |
