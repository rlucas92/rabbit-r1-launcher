# Rooms: implementation plan

## Design

Design doc: `docs/rooms-design.md`. Chosen: (1) a House page that opens rooms; (2) two stops on a light's
row, on/off and `›`; (3) a setting opens on the whole screen and the wheel changes it there; (4) double press
is back everywhere, triple press sleeps, lists loop, breadcrumbs jump back by touch; (5) the microphone
starts when a hold is recognised, with a tick, a tone and Penguin Frog in front. Hold and turn is removed.

## Pull requests

One in the launcher fork (`rlucas92/rabbit-r1-launcher`, branch `feat/rooms-redesign`, base `penguin-frog`),
as the owner asked: the side button, the deck and the Rooms page together. The pfrog docs are a second
pull request only because they are in another repository. Commit and push only when the owner says so. Both
repos are public: scan each diff for the hub address and tokens first.

Build in the order below, so the button and the deck can be checked before the Rooms page depends on them.

### Launcher, part A: the side button and the deck

1. `app/src/main/java/dev/andrea/r1launcher/SideButton.kt`
   - Add a `back: () -> Unit` parameter. Count the presses that end within `DOUBLE_MS` of each other
     (keep the constant; it is the tuning knob).
   - On each "up" that counts as a press: `n++`. If `n == 1` and `instant()`: send "press" now. If `n == 2`
     and the first was instant: send "cancel". If `n == 3`: clear the timer, `sleep()`, `n = 0`. Otherwise
     (re)start one timer of `DOUBLE_MS` that settles: `n == 1` and not instant sends "press"; `n == 2` calls
     `back()`; then `n = 0`.
   - Keep as they are: "down" and "up" events, `longFired`, the held-past-`LONG_MS` return, the "up" without
     a "down".
   - Rewrite the header comment: press, double press = back, triple press = sleep.
2. `MainActivity.kt`
   - Move the body of the `KEYCODE_BACK` branch in `dispatchKeyEvent` (`:870-876`) into `private fun onBack()`
     and call it from both there and the new `back = { onBack() }` argument at `:87`.
   - Narrow `instant` at `:90` to the Camera only: `{ web.url?.contains("/apps/camera/") == true }`. Today it
     is also true in the app menu and in pages that take the button (Settings, the photo roll's share
     sheet), so the first press of a double press would act before "back" arrives: Settings would enter a
     group and leave it again, the share sheet would run the outlined option, the menu would close and
     reload. Cost: a press in those places now waits the same 0.3 s as everywhere else. `pageWantsButton`
     keeps its other use at `:898`.
   - Add `@JavascriptInterface fun beep()` next to `vibrate`:
     `main.post { beep(android.media.AudioManager.STREAM_MUSIC) }`, reusing the existing `beep(stream)` at
     `:502` (the file writes the class out in full; it has no import for it).
   - Fix the comments at `:85` and `:88-89`.
3. `ButtonService.kt`: give `outside` `back = { performGlobalAction(GLOBAL_ACTION_BACK) }`; fix the class comment.
4. `app/src/main/assets/r1.js`: add `beep() { N && N.beep && N.beep(); }`. In the desktop simulation, Escape
   sends "back". Update the header comment.
5. `app/src/main/assets/home/index.html`
   - "back": `r1.on('back', () => { const e = {}; tell(page, 'back', e); if (!e.handled) show(0, 'back'); })`.
     A page that used it sets `e.handled = true` (the frames share objects). Call `r1.captureBack(true)`
     beside `r1.captureHold(true)` so a left-edge swipe reaches the deck.
   - Button: on "down" record `downAt`, `from`, `back`, reset `talked = false` (the guard at `:186` needs
     it) and start `holdTimer`; nothing is sent to TALK yet. When the timer fires:
     `talked = true; tell(TALK, 'button', { type: 'down' }); show(TALK, 'back')`. On "up": send "up" to TALK
     only if `talked`. Remove the `ponytail:` note at `:179`.
   - Also forward "down" and "up" to the page in front when it is neither the clock nor TALK. Today that
     page only gets "press" (`:188`), so Rooms could not show "pressed" while the button is down.
   - Remove hold and turn: `turned`, and the branch at `:164-167`. While the button is down the wheel is ignored.
   - Rewrite the deck's comment block at `:103-107`.
6. `apps/pfrog/index.html`: in `down()`, add `r1.beep()` after `r1.vibrate(20)`. The page counts a release
   within `TAP_MS` of its "down" as a tap and drops the command (`:102-103`). The deck's "down" now arrives
   0.35 s into the hold, so a hold of 0.35 to 0.7 s would be dropped: have the deck send
   `{ type: 'down', held: true }` and let `down()` set `downAt` back by `TAP_MS` when `held` is set. A
   finger on the frog keeps the tap test.
7. `tools/button-check.sh` (new, modelled on `tools/deck-check.sh`): with the R1 on the clock page, send
   presses to `/dev/input/event0` (key 116) and check with `r1-eval.mjs` and `dumpsys power`: from Penguin
   Frog's page a double press shows page 0; a triple press puts the screen to sleep; one press does neither.
   It never runs on Rooms. Confirm the button's input device with `adb shell getevent -pl` first; nothing
   in the repo names it.
8. `README.md`: the gestures table (`:143-145`, including that only the Camera acts on a press at once), the deck table (`:278-284`), the r1.js table (`:386-398`),
   and the sentences about hold and turn and the microphone under "The home deck and Rooms" (`:296-320`).

### Launcher, part B: the Rooms page

Rewrite `apps/rooms/index.html`. One file, no build step, no new dependency.

- **State**: `path`, a stack of levels (`house`, `{room}`, `{room, light}`, `{room, light, setting}`), and
  the outlined stop for each level, remembered as Settings does (`selOf`, `apps/impostazioni/index.html:116`).
- **Kinds** (the base later kinds extend):
  `KINDS = { light: { says(e), press(e), settings(e) }, switch: { says, press, settings: () => [] } }`.
  A setting is `{ name, type: 'onoff' | 'amount' | 'round', says(e), step(e, dir) }`. Move today's
  arithmetic into the `step` functions unchanged: brightness 10% a click, warmth a tenth of the light's
  range, colour 15 degrees with the `asked` hue memory (`:196-223`). Keep `percent`, `short`, `can`,
  `together` and the light-group filter in `apply()` (`:155-158`).
- **Drawing**: build a level's rows once when the level opens or the set of entities changes; otherwise
  `paint()` updates text and classes of the existing nodes. Moving the outline swaps one class, as `moveSel`
  does in Settings (`:375`). Rows are `<button>` elements (`aria-pressed` for on/off); the open setting has
  `role="slider"` with `aria-valuenow`; errors go to an `aria-live="polite"` element.
- **Asked values**: replace `settle()` and `SETTLE_MS` with a map per entity: what was asked and until when
  (`PENDING_MS = 3000`). A report from Home Assistant replaces it when it matches (same on/off; brightness
  within 5 points; warmth within 150 K; hue within 20 degrees) or when the time is up. If the time is up and
  on/off still differs, or `haSet` answers with an error, the row says "no answer".
- **Inputs**: wheel moves the outline and loops inside a room and a light's settings; on the House page its
  ends call `r1.deck('next' | 'prev')` as today; on an open setting it calls the setting's `step`. Press does
  the outlined thing. `r1.on('back', e => { if (path.length > 1) { up(); e.handled = true; } })`. "down" and
  "up" add and remove a `pressed` class on the outlined stop; "pause" removes it too, because a hold shows
  Penguin Frog and pauses Rooms before any "up" arrives.
- **Resume**: from `prev` or `next`, show the House page with the outline on the first or last room. From
  `back`, keep the level unless more than `REST_MS = 120000` passed since "pause".
- **Deck dots**: `r1.deckPages(1, 0)`. Rooms is one page now.
- **Copy**: "Looking for the house", today's "No rooms yet" and error texts, "no answer", "unavailable",
  "press when done", "not in use" for warmth or colour the light is not showing.
- **A check that stays**: opening the page with `#check` runs asserts on the three pieces of logic that can
  break quietly (a report matching what was asked, a breadcrumb line that collapses to `…`, an amount
  clamping and a round setting wrapping) and writes "checks pass" or the first failure on the screen. With
  `#check` the page returns before `r1.haWatch()`, so the check never connects to the house.

Also in part B:

- `app/src/main/assets/r1.js`: add a third room and an on/off-only light to `fakeHouse`, so looping and a
  one-part light row can be seen without a hub.
- `tools/deck-check.sh`: its Rooms lines set the old page's `sel`; change them to the House page's outline.
- `README.md`: rewrite the Rooms paragraphs (`:286-320`) and the Limits.
- `docs/rooms-design.md` and `docs/rooms-plan.md`.

### pfrog, `docs/r1-rooms-redesign`

After the owner has tried it on the R1. `docs/steps/optional-rabbit-r1.md`: the Concepts rows for the deck
and Rooms, step 9's table and steps 4 and 5 (the "wheel:" switch and hold and turn), "Done when", the note
on the double press (`:356`), and the `**Checked:**` line with what was run. Search `docs/` and `README.md`
for "double press", "hold and turn" and "tile", and update every place.

## Verification

The R1 is on USB. Build with
`ANDROID_HOME=/opt/homebrew/share/android-commandlinetools JAVA_HOME=$(/usr/libexec/java_home -v 21) bash build-install.sh`.
Never `am force-stop` the launcher; after an install check the accessibility service and the home activity.

The build installs the home deck and `r1.js` only. Pages in `apps/` are copied on first run and never
overwritten (`MainActivity.kt:840`), so after every build also run `./push-app.sh pfrog` and
`./push-app.sh rooms`. `push-app.sh` leaves the page open by itself, where the side button goes straight to
it and Rooms is live on the real house: return to the home deck at once
(`adb shell am start -a android.intent.action.MAIN -c android.intent.category.HOME`) before any check.

Part A:

- `tools/button-check.sh` and `tools/deck-check.sh` pass.
- By hand, with the owner: a hold of half a second gives the tick, the tone and Penguin Frog, and a spoken
  command is still understood (this checks whether the tone or the later start costs the first word). A
  plain press shows no microphone indicator. In the Camera, a double press discards the photo and leaves.
  In Settings a double press goes up a level and a single press still enters a group. In the app menu a
  double press closes the menu and the page beneath is unchanged. In the photo roll's share sheet a double
  press closes the sheet and nothing is shared. One left-edge swipe sends exactly one "back".

Part B:

- The check: `adb shell am start -n dev.andrea.r1launcher/.MainActivity -d
  "https://appassets.androidplatform.net/apps/rooms/index.html#check"` shows "checks pass" (`push-app.sh`
  opens the page without the `#check`). Then return to the home deck.
- On the R1 with `r1.haSet` in the Rooms frame replaced by a recorder (`tools/r1-eval.mjs`), so no real
  device is switched. Go to the home deck first and install the recorder after the last reload. Drive the
  wheel and presses with `__r1emit` inside the Rooms frame, not the real button, and have every press
  expression first assert that the recorder is still in place. Send "back" at the deck's top page with an
  object (`__r1emit('back', {})`), since only the deck's handler can end on the clock. Walk House, room, settings and an open
  setting; check the recorded commands, that the outline loops, that "back" climbs one level each time and
  ends on the clock, and that no row node is replaced during a press (compare node identity before and after).
- Take screenshots of the four screens with `adb exec-out screencap` and check them against the Settled
  list: target sizes, text sizes, every state.
- Then, with the owner's go-ahead and the lamp's brightness and colour temperature noted first and restored
  after: one real on/off and one real brightness change, to see that the row does not flip back.

Not verifiable from here: how the double press feels in the hand, and whether twice the wheel clicks in a
room is acceptable. Those are the owner's to judge on the prototype.
