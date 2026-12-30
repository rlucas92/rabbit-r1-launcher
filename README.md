# R1 Launcher

An original, pixel-style home screen for the **Rabbit R1** running a **LineageOS 21 GSI**
(Android 14). It replaces the stock launcher with a small system of HTML/JS mini-apps that use
the R1's scroll wheel, side button and rotating camera, with a UI designed in Figma.

> Unofficial hobby project. Not affiliated with, endorsed by or supported by Rabbit Inc.
> Unlocking and flashing your R1 voids the warranty and can brick it. Read [Risks](#risks) first.

| Home | Notifications | Menu | Power menu | Settings | Compass |
|---|---|---|---|---|---|
| ![](docs/screens/home.png) | ![](docs/screens/notifications.png) | ![](docs/screens/menu.png) | ![](docs/screens/power-menu.png) | ![](docs/screens/settings.png) | ![](docs/screens/bussola.png) |

| Settings: a group | Settings: Storage |
|---|---|
| ![](docs/screens/settings-group.png) | ![](docs/screens/settings-memoria.png) |

Camera, all 21 looks (order of the wheel; full table in [Camera looks](#camera-looks)):

| Warm 400 | Slide film | Black & white | Expired film | Instant | Night cinema | Summer '90 |
|---|---|---|---|---|---|---|
| ![](docs/screens/camera-calda-400.png) | ![](docs/screens/camera-diapositiva.png) | ![](docs/screens/camera-bianco-e-nero.png) | ![](docs/screens/camera-scaduta.png) | ![](docs/screens/camera-istantanea.png) | ![](docs/screens/camera-cinema-notte.png) | ![](docs/screens/camera-estate-90.png) |

| Teal & orange | Sepia print | Cross-processed | Pushed 3200 | Toy camera | Pastel | Pixel blocks |
|---|---|---|---|---|---|---|
| ![](docs/screens/camera-petrolio.png) | ![](docs/screens/camera-seppia.png) | ![](docs/screens/camera-cross.png) | ![](docs/screens/camera-notte-3200.png) | ![](docs/screens/camera-giocattolo.png) | ![](docs/screens/camera-pastello.png) | ![](docs/screens/camera-pixel.png) |

| 1-bit dither | Handheld console | CRT | VHS | Thermal | Green phosphor | 4 colours |
|---|---|---|---|---|---|---|
| ![](docs/screens/camera-pixel-b-n.png) | ![](docs/screens/camera-palmare.png) | ![](docs/screens/camera-tubo-catodico.png) | ![](docs/screens/camera-videocassetta.png) | ![](docs/screens/camera-termica.png) | ![](docs/screens/camera-fosfori-verdi.png) | ![](docs/screens/camera-4-colori.png) |

| Photos on the iPhone over Wi-Fi | Viewer | Multi-select |
|---|---|---|
| ![](docs/screens/iphone-gallery.png) | ![](docs/screens/iphone-viewer.png) | ![](docs/screens/iphone-select.png) |

Screenshots use the built-in demo data, not real notifications.
The screenshots show the original Italian labels; the app itself is now in English.

## Features

- **Pixel UI from Figma**: black screens, Press Start 2P + VT323 fonts, Pixel Icon Library icons,
  1 CSS px = 1 screen px (480×640), one shared stylesheet `assets/ui/ui.css`.
- **Mini-app system**: every app is a folder in `apps/` with `index.html` + `manifest.json`,
  served from inside the APK (WebView + `WebViewAssetLoader`), with a JS bridge `window.r1`.
- **Home**: clock, date, weather (Open-Meteo), battery and the latest notifications. The weather uses the
  device position (one low-power reading at most every 30 min, no GPS kept on); with no position, or if you
  type a city in Settings → Weather, it uses that city.
- **Notifications**: notifications from the supported apps (Gmail and ChatGPT) as cards in each app's
  colour, plus optional direct Gmail over IMAP with an app password (stored encrypted, on the R1 only).
  A new one arrives at the top of the home filled with its app colour for 4 s; in other apps a banner
  drops from the top (swipe it up to send it away). Swipe a card left to delete it (short swipe: X button,
  long swipe: gone). Gmail cards disappear when the mail is read, archived or deleted elsewhere (only the
  read state is checked; nothing changes in Gmail); ChatGPT cards expire after 2 hours.
- **Camera**: 21 film looks rendered in a WebGL shader (warm 400, slide, B&W, expired, instant with
  frame, night cinema, pixel, handheld console, CRT, VHS, thermal, green phosphor, 4-colour…:
  full list in [Camera looks](#camera-looks)),
  two controls per look (horizontal and vertical swipe: grain, contrast, warmth, pixel size, threshold…),
  a random light leak for every shot on the expired-film looks, optional orange date stamp, instant shutter on the side button, quick consecutive shots
  (JPEG encoding runs in a worker). Photos carry the GPS position in their EXIF (see [Location](#location)).
- **Camera roll**: grid by day, full view, share, delete. Photos are kept once, in
  `Pictures/Rullino`, so Android's gallery sees them too. **Share** opens the launcher's own menu
  (wheel + side button or touch, back to close): Wi-Fi / iPhone, the apps that accept a photo with their
  icon, and Android's share sheet as a fallback.
- **Wi-Fi share to iPhone/Mac**: a QR code opens a web gallery served by the R1 on the local network
  (random token in the URL, LAN only, keeps running with the screen off, stops after 30 min idle).
  Fullscreen viewer with swipe, download, multi-select, ZIP, and **save straight to Photos** through
  the iOS share sheet once the R1's own certificate is trusted (the R1 creates a tiny local CA; its
  private key never leaves the device).
- **Gemini**: talk to Google's AI with the side button (press, speak, press again or pause), spoken answer
  through Android's on-device voice, chat cards, wheel to scroll. Uses the **free** Gemini API tier with your own
  key, typed on the R1 (Settings → Gemini) and kept encrypted there; never in this repo. On the free tier Google
  may use the conversations to improve its products. Needs Wi-Fi.
- **Penguin Frog** (this fork): a push-to-talk voice remote for [Home Assistant](https://www.home-assistant.io/).
  Hold the side button, speak, release: the command runs through Home Assistant's preferred
  [Assist pipeline](https://www.home-assistant.io/voice_control/voice_remote_local_assistant/) and the answer is
  spoken on the R1. A press in another app opens it. See [Penguin Frog](#penguin-frog-home-assistant).
- **Home deck** (this fork): the home screen is a deck of pages that the wheel flips: the clock, Penguin Frog,
  **House** and **Shortcuts**. House holds the lights and switches from Home Assistant: a press opens a
  light's page, where the side button is Power and the wheel changes its brightness, warmth or colour.
  Shortcuts runs scenes, scripts and buttons at a press. Tiles show the icons set in Home Assistant, drawn
  as pixels. Only what has the label `expose-to-r1` in Home Assistant shows. A double press goes back a
  level. Past a page's end the wheel flips on; past the last page it opens the app menu. Hold the button to
  talk to Penguin Frog from any page. See
  [The home deck: House and Shortcuts](#the-home-deck-house-and-shortcuts).
- **Compass**: pixel-art compass rose and a coordinates view (latitude/longitude, altitude,
  accuracy, speed, satellites); the wheel switches view. The R1 has no magnetometer, so the direction comes
  from walking: the GPS course, or the line between two GPS fixes far enough apart for their error (about
  20 m in a straight line, best outdoors). Then the gyroscope holds it while you stand still and turn, shown
  as estimated and fading as it drifts (10 min), until the next walk sets it again. No direction is made up:
  until then the rose stays grey and says how far to walk.

  | Not oriented yet | Oriented (gyroscope) | Coordinates (sample position) |
  |---|---|---|
  | ![](docs/screens/bussola-walk.png) | ![](docs/screens/bussola.png) | ![](docs/screens/bussola-coords.png) |
- **Native bottom menu** (swipe up from the bottom edge) and a **custom power menu**
  (power off / restart / sleep).
- **Back**: swipe from the left edge (on the home deck: a swipe to the right from anywhere), or press the side
  button twice.
- **Settings**, in groups with the path on top (back goes up one level): Screen and sound (brightness,
  volume), Network (Wi-Fi, Update over Wi-Fi), Location, weather, Accounts (Gmail, Gemini),
  **Storage** (free space, what takes it, empty the cache, delete photos older than 1–12 months after a
  confirm with Cancel preselected), System (info, controls test, dev).
- **Shake to wake** (this fork): three quick jolts wake the screen, for 10 minutes after it goes off. After that the
  R1 sleeps deeply and only the side button wakes it. The accelerometer only reports while the processor is awake, so
  a wake lock holds it awake for that window; the numbers to tune are at the bottom of `ButtonService.kt`.
  `button-remap.sh` also turns Android's lock screen off, so a wake lands in the launcher.
- **Screen and battery**: screen off after 3 min idle on battery; always on while plugged in, at 100% until
  you change the brightness in Settings (that level then holds until the next time it is plugged in).
  The Camera closes itself after 3 min without use.


### Camera looks

All 21 looks, in the order of the wheel. Swipe left/right and up/down on the preview to adjust the two
controls of each look (the hint at the bottom of the screen names them). Looks with a light leak get a
different random one (position, colour, size) for every photo.

| # | Italian name (screenshots) | Look | Type | ↔ swipe | ↕ swipe | Random light leak |
|---|---|---|---|---|---|---|
| 1 | Calda 400 | Warm 400 | film | warmth | contrast |  |
| 2 | Diapositiva | Slide film | film | colour | contrast |  |
| 3 | Bianco e nero | Black & white | film | grain | contrast |  |
| 4 | Scaduta | Expired film | film | light leak | contrast | yes |
| 5 | Istantanea | Instant (white frame) | film | warmth | exposure |  |
| 6 | Cinema notte | Night cinema | film | halation | contrast |  |
| 7 | Estate 90 | Summer '90 (disposable, orange date) | film | light leak | contrast | yes |
| 8 | Petrolio | Teal & orange | film | warmth | contrast |  |
| 9 | Seppia | Sepia print | film | grain | contrast |  |
| 10 | Cross | Cross-processed | film | colour | contrast |  |
| 11 | Notte 3200 | Pushed 3200 | film | grain | exposure |  |
| 12 | Giocattolo | Toy camera | film | light leak | vignette | yes |
| 13 | Pastello | Pastel | film | fade | exposure |  |
| 14 | Pixel | Pixel blocks | pixel/retro | pixel size | colours |  |
| 15 | Pixel B/N | 1-bit dither | pixel/retro | pixel size | threshold |  |
| 16 | Palmare | Handheld console (4 greens) | pixel/retro | pixel size | threshold |  |
| 17 | Tubo catodico | CRT | pixel/retro | scanlines | curvature |  |
| 18 | Videocassetta | VHS | pixel/retro | colour bleed | noise |  |
| 19 | Termica | Thermal | pixel/retro | threshold | contrast |  |
| 20 | Fosfori verdi | Green phosphor monitor | pixel/retro | scanlines | contrast |  |
| 21 | 4 colori | 4 colours (black, cyan, magenta, white) | pixel/retro | pixel size | threshold |  |

## Hardware mapping

| R1 hardware | Android event | In the launcher |
|---|---|---|
| Scroll wheel | `KEYCODE_DPAD_UP` / `DOWN` | `r1.on('wheel', e => e.dir)`; moves the selection; in the Camera it changes film |
| Side button, single press | remapped to `F12` (see `button-remap.sh`) | app action, sent after a 300 ms wait for a second press: in menus and Settings it chooses, on the home deck it belongs to the page in front, elsewhere it opens Penguin Frog. Only the Camera acts right away, so the shutter does not lag |
| Side button, double press | | back: up one level, as the back swipe does |
| Side button, triple press | | sleep (screen off). The screen also sleeps by itself after Android's screen timeout |
| Side button, hold | | our power menu (a very long hold falls back to Android's own) |
| Rotating camera | two camera devices | the Camera's flip button (bottom right) switches between them |
| Touch screen 480×640 | | normal web events |
| Accelerometer / gyroscope | sensors | `r1.motion(true); r1.on('motion', …)` |
| Accelerometer, screen off | sensor, read by `ButtonService` | a shake wakes the screen |

Android keeps `KEYCODE_POWER` to itself, so `button-remap.sh` installs keylayout files that map the
side button to `F12` **with the WAKE flag** (it still wakes the screen), and an accessibility service
(`ButtonService`) receives it in every app.

## Setup guide

You need a Mac or Linux PC with `adb` / `fastboot` (Android platform tools), a USB-C cable and
about an hour. Everything below happens on **your own device, at your own risk**.

### 1. Unlock the bootloader (official route)

Rabbit offers an official bootloader unlock for the R1 (see their support article about unlocking
the bootloader) using the official web Flash Tool at <https://rabbit-hmi-oss.github.io/flashing/>.
Follow their instructions to put the device in fastboot, then:

```bash
fastboot flashing unlock      # confirm on the device; this wipes it
fastboot getvar unlocked      # → unlocked: yes
```

Download the official rabbitOS firmware zip from
<https://github.com/rabbit-hmi-oss/firmware/releases>: you need its `vbmeta*.img` now, and the
whole zip if you ever go back to rabbitOS.

### 2. Flash the LineageOS 21 GSI

This project was built on Andy Yan's **LineageOS 21 GSI**, `arm64_bgN` variant
(<https://sourceforge.net/projects/andyyan-gsi/>, folder `lineage-21-pre-qpr2-td`).

```bash
# in the bootloader, from the unpacked rabbitOS firmware folder:
for p in vbmeta vbmeta_system vbmeta_vendor; do
  fastboot --disable-verity --disable-verification flash ${p}_a $p.img
done
fastboot reboot fastboot                        # userspace fastboot (fastbootd)
for c in system_a-cow vendor_a-cow product_a-cow; do fastboot delete-logical-partition $c; done
fastboot flash system_a lineage-21.0-<date>-UNOFFICIAL-arm64_bgN-signed.img
fastboot reboot bootloader
# flash the three vbmeta images again as above, then:
fastboot -w                                      # wipe data
fastboot reboot
```

The first boot takes a few minutes. Enable **Developer options → USB debugging** and set a density
that fits the 2.88" screen:

```bash
adb shell wm density 180
```

### 3. Install the launcher

Requirements: JDK 17 (`brew install openjdk@17`, or set `JAVA_HOME`) and the Android SDK.

```bash
git clone https://github.com/andreaperaltro/rabbit-r1-launcher.git
cd rabbit-r1-launcher
bash build-install.sh         # builds the debug APK, installs it, makes it the home app
```

Grant the permissions it asks for (camera, microphone), then allow notification access:

```bash
adb shell cmd notification allow_listener dev.andrea.r1launcher/dev.andrea.r1launcher.NotifService
```

### 4. Kiosk mode

```bash
bash kiosk.sh on     # hides status bar icons and the gesture handle, disables the LineageOS home
                     # screen off after 3 min idle (stays on while plugged in), no ambient display, brightness control allowed
bash kiosk.sh off    # restores everything
```

The status bar flags reset at every reboot: run `kiosk.sh on` again.

### 5. Side button remap (optional, needs rooted debugging)

Enable **Developer options → Rooted debugging**, then:

```bash
bash button-remap.sh    # keylayouts in /data/system/devices/keylayout + accessibility service
bash button-revert.sh   # undo
```

Nothing is flashed: the change lives in `/data` and survives reboots.

### Gemini key (optional)

Create a free key at <https://aistudio.google.com/apikey>, then open **Gemini** (or Settings → Gemini) on the R1
and type it. Grant the microphone once: `adb shell pm grant dev.andrea.r1launcher android.permission.RECORD_AUDIO`.
The model can be changed there (default `gemini-flash-latest`; on 404/429 it falls back to other Flash models).

### Penguin Frog (Home Assistant)

This part was added in this fork and was built on **CipherOS 7.0 (Android 16)**, not on the LineageOS GSI.

1. In Home Assistant, set up an Assist pipeline with speech-to-text and text-to-speech, and create a
   long-lived access token (your profile → Security).
2. Join the R1 to the same Wi-Fi as Home Assistant.
3. With the R1 on the cable, run `./ha-setup.sh` in a terminal and give it the address (for example
   `http://homeassistant.local:8123`) and the token. Both are stored on the R1 only, encrypted. Asked this
   way the token is typed hidden. `./ha-setup.sh <address> <token>` also works, but leaves the token in
   your shell history.
4. On the home screen, hold the side button, speak, release. Penguin Frog comes to the front while you hold.

What it is not: Home Assistant does not see the R1 as a satellite device, so there is no wake word, no
announcements or timers on the R1, and the command carries no room. Home Assistant on a home network is
usually plain `http`, so the launcher allows `http` to any address, and the token crosses your Wi-Fi unencrypted,
as it does from a browser.

To restyle it, edit `apps/pfrog/index.html`: the colours are CSS variables at the top. Open the file in a
desktop browser to try it (space = side button, a sample command plays), then `./push-app.sh pfrog`.

The character is `apps/pfrog/frog.png`, a 36 × 36 pixel-art picture with a transparent background. It is a
licensed stock picture, so it is not in this repository and the page shows no character without it. Make it
from the purchased file with `tools/frog-png.py <picture.eps>` (needs Ghostscript and Pillow), or put your own
36 × 36 picture there. The page redraws the eyes and the beak over the picture to animate him, at the places
set in `draw()`.

To test without Home Assistant: `python3 tools/fake-ha.py`, `adb reverse tcp:8123 tcp:8123`, then
`HA_URL=http://localhost:8123 HA_TOKEN=test ./ha-setup.sh`. It plays your own recording back, which checks
the button, the microphone and the speaker.

#### The home deck: House and Shortcuts

| On the home screen | What it does |
|---|---|
| Turn the wheel | Acts on what is outlined. In a list it moves the outline; on a light's page it changes the setting that is showing. Past the end of a deck page: the next page. Past the last page: the app menu |
| Press | Does what the outlined thing says: a notification opens, Lights or Devices opens, a light's page opens, a switch turns on or off, a shortcut runs. On a light's page: Power. On the clock with nothing selected: Penguin Frog |
| Double press | Back: up one level. From the top of a page: the clock |
| Triple press | Sleep, as everywhere |
| Hold | Talk to Penguin Frog. The microphone starts when the hold is recognised (0.35 s): a tick, a short tone, and he comes to the front. After his answer the page you were on comes back |

No action needs the wheel and the button together.

Two pages of the deck hold what Home Assistant has. **House** is the lights and switches, in three levels.
**Shortcuts** is one list of things to run: scenes, scripts and buttons.

<p align="center">
  <img src="docs/screens/house.png" alt="The House page: Lights and Devices" width="200">
  <img src="docs/screens/house-lights.png" alt="Lights: a lamp that is on, with its own icon, and two things that are off" width="200">
  <img src="docs/screens/house-light.png" alt="A light's page: Power, three tabs, and Brightness at 60%" width="200">
  <img src="docs/screens/shortcuts.png" alt="Shortcuts: scenes, a script and a button" width="200">
</p>

| Level | Shows | The wheel | A press |
|---|---|---|---|
| House | Two tall tiles: **Lights** and **Devices**, each saying how many are on. One with nothing in it is left out | Moves the outline. Past the first or last tile it flips the deck | Opens it |
| Lights or Devices | Lights: **All lights**, then each room's lights and switches, under the room's name when there is more than one room. Devices: switches that are one named part of a device. A light's tile says its brightness, such as "60%", and ends in `›` | Moves the outline. The list loops | A light: opens its page. A switch, or a light that can only be on or off: turns it on or off |
| A light's page | A **Power** button, and under it one of Brightness, Warmth or Colour, chosen with tabs | Changes the setting that is showing, and the light follows | Power: turns the light on or off |
| Shortcuts | Each [scene](https://www.home-assistant.io/integrations/scene/), [script](https://www.home-assistant.io/integrations/script/) and button, by name, under a heading for its kind when there is more than one kind | Moves the outline. Past the first or last row it flips the deck | Runs or presses it. Its tile says "done" for three seconds. A script that takes a while says what it is doing until it ends, then "done", and a press on it while it runs does nothing |

Colour says the kind: lights are orange, shortcuts pink, devices and plain switches teal. A fill says it is
on: what is on is a solid tile that stands up on a hard shadow, and what is off is a plain line with a thin
rule under it. The state is always a word or a number too. A tile that opens a page ends in `›`; a tile
that acts at a press does not.

**A light's page.** The tabs are chosen by touch: tap Brightness, Warmth or Colour, and the wheel then
changes that one. A tab shows only if the light offers it, and the page always opens on Brightness. A press
of the side button is always Power, so the outline stays on the Power button, and the marker on the scale
shows what the wheel changes. Opening the page changes nothing: the light changes when the wheel turns, or
at a press. One click of the wheel is 10% of brightness (down to 0, which turns the light off), a tenth of
the light's range of whites for warmth (up is cooler), or 15° of hue at full saturation for colour.
Brightness and warmth stop at their ends; colour goes round. `−` and `+` do the same by touch.

The line above the title names the levels above. Tap a name to jump to it. A tap on the title bar goes up
one level, and so does a swipe to the right, as a double press does. On the home deck the swipe can start
anywhere on the screen; in other apps it starts at the left edge, so their own sideways gestures keep
working. After more than two minutes away, House starts again at its first level.

##### Everyday use

Each of these starts on House, with the outline on **Lights**.

| To do this | Do this |
|---|---|
| Turn every light off | Press to open Lights. **All lights** is outlined: press to open it, and press again for Power |
| Turn one lamp on or off | Press to open Lights, turn the wheel to the lamp, press to open it, and press again for Power |
| Dim a lamp | Open the lamp as above, and turn the wheel |
| Change a lamp's warmth or colour | Open the lamp, tap **Warmth** or **Colour**, and turn the wheel |
| Run a scene or a script | Turn the wheel past the last tile to flip to Shortcuts, turn to the one you want, press |
| Go back | Double press, swipe to the right, or tap the title bar |
| Say it instead | Hold the side button from any level, wait for the tone, and speak |

Lists below the first level go round, so the last row is one click up from the first.

The first version of this page listed everything by room, with a second box on every light. For a house
with one room of three lights and ten scenes, counted from the first level:

| Task | First version | Now |
|---|---|---|
| All lights off | 10 clicks, 2 presses | 0 clicks, 3 presses |
| One lamp off | 10 clicks, 2 presses | 1 click, 3 presses |
| Dim a lamp | 10 clicks and 3 presses, then the wheel | 1 click and 2 presses, then the wheel |
| Change a lamp's colour | 14 clicks and 3 presses, then the wheel | 1 click, 2 presses and a tap, then the wheel |
| Run a scene | 8 clicks, 2 presses | 1 click, 1 press |

The counts were worked out from the pages' lists, not timed on the device. What they assume is in
[docs/rooms-design.md](docs/rooms-design.md#wheel-clicks-and-presses-before-and-after).

##### Choosing what shows

Only what has the [label](https://www.home-assistant.io/docs/organizing/labels/) `expose-to-r1` in Home
Assistant is listed. Until something has it, each page says "Nothing to show yet" and names the label. To
put things on the R1, in Home Assistant:

1. **Create the label.** Go to **Settings → Areas, labels & zones**, open the **Labels** tab, select
   **Create label** and name it `expose-to-r1`.
2. **Label each room.** In **Settings → Areas, labels & zones**, select the edit button on the room's card
   and add the label under **Add labels**.
3. **Label the lights and switches.** In **Settings → Devices & services**, open the **Entities** tab,
   select **Enter selection mode**, select the ones you want, then **Add label**. A label on a device covers
   its lights and switches too.
4. **Label the shortcuts.** In **Settings → Automations & scenes**, open the **Scenes** or **Scripts** tab
   and do the same. A button, or an `input_button` helper, is labelled as in step 3.
5. **Look on the R1.** Flip to the clock, wait a moment, and flip back. A label change shows the next time
   a page starts watching the house.

The menu names are from Home Assistant's [labels](https://www.home-assistant.io/docs/organizing/labels/) and
[areas](https://www.home-assistant.io/docs/organizing/areas/) pages, checked against 2026.12. To take
something off the R1, remove its label. The rules:

- A light or switch shows when it has the label (on itself or on its device) and its room
  ([area](https://www.home-assistant.io/docs/organizing/areas/)) has it too. A room's label only allows the
  room: it shows nothing by itself.
- A shortcut is a scene, a script, a `button` or an `input_button` with the label **on itself**. It needs no
  room. A label on a device does not make the device's buttons shortcuts: a picture frame labelled for its
  "Pause slideshow" switch does not offer its "Reboot" button.
- An automation cannot be started directly. To run one from the R1, make an `input_button` helper, have the
  automation start when it is pressed, and label the helper. The automation's own conditions then still
  apply.
- A row under Devices follows the light and switch rule.
- The label is matched by its Home Assistant ID, `expose_to_r1`, so "expose-to-r1" and "Expose to R1" both
  work.
- With nothing to show, House also says how many labelled lights or switches are in a room without the
  label.
- If you remove a label while a page is open, that thing can still be used until the page next starts
  watching the house.

Hidden entities are left out, label or not, and so are a device's settings (entity category "config" or
"diagnostic", such as a voice satellite's mute switch).
A switch that is one named part of a device, such as a voice satellite's "Timer ringing" or a picture
frame's "Pause slideshow", is a row under **Devices** and not under Lights. A switch that is the device
itself, such as a smart plug, is listed under Lights with its room, with a teal icon. Each socket of a power
strip has a name of its own in Home Assistant, so it goes under Devices too.
Lights that Home Assistant combines into a [light group](https://www.home-assistant.io/integrations/group/)
show as the group's one tile, and the bulbs in it need no label. With two or more lights, **All lights** is
the first row of Lights, for the whole house. It says how many are on ("2 of 4"), and its page works like a
light's: Power turns them all off if any is on, and on otherwise; the wheel changes the lights that are on.

##### Icons

A tile shows the icon set for that light, switch or shortcut in Home Assistant, drawn as pixels: the
icon's 24 x 24 grid with every cell fully on or off, at twice the size. Without one it shows the page's own
bulb, bolt or sparkle. To set an icon in Home Assistant:

- **A scene or a script:** open it under **Settings → Automations & scenes**, then **Menu → Rename**, which
  has the icon ([scenes](https://www.home-assistant.io/docs/scene/editor/),
  [scripts](https://www.home-assistant.io/docs/scripts/editor/)).
- **A light or a switch:** **Settings → Devices & services → Entities**, select it, then **Settings**. The
  icon field is in that dialog. Home Assistant's
  [page on it](https://www.home-assistant.io/docs/configuration/customizing-devices/) names the dialog and
  not the field.

The whole [Material Design Icons](https://pictogrammers.com/library/mdi/) set, 7,447 icons, is inside the
app (`app/src/main/assets/ui/mdi.json`), so any icon works with no internet and no rebuild. Icons from
another set than `mdi:` show the page's own icon.

##### Things to try

After a change to the files in `apps/rooms` or `apps/shortcuts`, send it with `./push-app.sh rooms` and go
back to the home screen. No rebuild is needed. The two pages share their style and code,
`apps/rooms/house.css` and `apps/rooms/house.js`, so `rooms` is the one to send for either.

- **Give each lamp its own icon.** Pick one in Home Assistant, as above, and it shows on the R1 the next
  time the page starts watching.
- **The frame from the R1.** Label the picture frame's scripts and each is a row in Shortcuts: "Frame: next
  picture", "Frame: previous picture", "Frame: send the picture to my phone" and "Frame: sync with the
  album". Next and Previous say "waking the frame" while the frame wakes and redraws, which takes about a
  minute, and the sync says "syncing". From the R1 the sync is always a plain one: the launcher sends a
  script no data, so it cannot ask for a resync.
- **Your own text for a long script.** Add the script's entity ID and a few words to `RUNNING`, near the
  top of `apps/rooms/house.js`. Its row then says them from the press until the script ends.
- **A button for an automation.** Make an `input_button` helper, start an automation from it, label it.
- **Your own colours.** The kinds' colours are the first lines of `house.css`: `--orange` for lights,
  `--pink` for shortcuts, `--teal` for devices, `--purple` for the shadow. The lines under them give each
  kind its dim colour, `--kd`, for the rule under what is off. Text on a fill is black, so keep the fills
  light: the three there now are 6.9:1 or better against black.
- **Fewer scenes.** Every labelled scene is a row. Label only the ones you run from the R1, and leave a
  lamp's colour presets to the lamp's own Colour tab.
- **Hand it to someone else.** Ask a person who has not seen the page to turn off one lamp, with no
  instructions, and watch where they stop. It is the quickest test of whether the page explains itself.

##### How it works, and its limits

A row shows what you asked for at once and keeps it until Home Assistant reports the same, or three seconds
pass. If Home Assistant refuses or does not answer, the row says "no answer".

A script that takes a while says so. Home Assistant reports a script as on while it runs. While it does,
the script's tile stays filled, and a press on it gives the firmer vibration and sends nothing. When the
script ends, its row says "done" for three seconds. A script listed in `RUNNING` in `apps/rooms/house.js`
says its own text from the press: the picture frame's next and previous picture say "waking the frame", and
its sync says "syncing". If Home Assistant does not report a listed script running within about three
seconds, its row says "no answer". A script that is not listed says "done" at the press, as a scene does,
and "running" only if Home Assistant still reports it running after that.

<p align="center">
  <img src="docs/screens/shortcuts-frame.png" alt="Shortcuts: the frame's next picture row says waking the frame" width="200">
</p>

While House or Shortcuts is in front the launcher holds one WebSocket connection to Home Assistant and gets
every change as it happens. A flip between the two keeps the connection; it closes half a second after you
flip away from both, or the screen goes off. A new connection takes about two and a half seconds on the R1
to list the house. A press made before the list has come is held and sent when it arrives.

A page can only: turn on or off the lights and switches in that list; give a light a brightness, a colour
temperature or a hue and saturation; run the scenes and scripts in that list; and press its buttons. The
launcher checks each value's range and sends a script or a button no data. The address and the token stay
in the native part of the launcher, as for Penguin Frog.

To change the deck, edit `DECK` in `app/src/main/assets/home/index.html` (folder names from `apps/`) and
rebuild. A page of the deck is an ordinary mini-app that calls `r1.deck('next' | 'prev')` when the wheel passes
its ends, and has `"deck": true` in its manifest so the app menu opens it in the deck. The deck sends `back`
to the page in front first: a page that used it sets `handled` on the event, and otherwise the clock comes
back. The app menu's names are `"name"` in each `manifest.json`: House is the folder `apps/rooms`.
After `build-install.sh`, an R1 that already has the apps keeps its own copies of them (the launcher never
overwrites an app that is there), so send `rooms` and `shortcuts` again with `push-app.sh`. `./dev.sh rooms`
serves House from the Mac; Shortcuts there is `index.html?shortcuts`, and Home Assistant's icons are not
served by it. Why the pages work this way is in [docs/rooms-design.md](docs/rooms-design.md) and
[docs/light-page-icons-shortcuts-design.md](docs/light-page-icons-shortcuts-design.md). The rules to keep
when adding a page or a feature for this device are in
[docs/designing-for-the-r1.md](docs/designing-for-the-r1.md).

`tools/deck-check.sh` turns the real wheel device over USB and checks which page comes to the front; it never
presses. `tools/button-check.sh` presses the real side button over USB, away from House and Shortcuts, and
checks that two presses go back and three sleep. `node tools/r1-eval.mjs '<expression>'` runs JavaScript in
the launcher's page on the R1, to look at what a page holds. Opening `apps/rooms/index.html#check` runs the
pages' own checks and never connects to the house.

Limits: lights, switches, scenes, scripts and buttons only (no covers, fans or media players). A script
that needs fields runs without them. A script that is running cannot be started again from the R1 until it
ends, whatever its mode in Home Assistant, and its row cannot tell whether it ended well. Warmth and Colour on a light's page are reached by touch only, or by
asking Penguin Frog. A press is sent 0.3 seconds after the button is let go, because it may be the first of
two. Penguin Frog can miss what is said in the first third of a second of a hold: wait for the tone. A lamp
may report a slightly different white or hue than the one asked for.

Tried on an R1 on 2026-12-29, against a hub with one room, three lights and one scene labelled:

- House, Lights and Shortcuts listed them, with the icons set in Home Assistant drawn as pixels.
- A light's page, by the real wheel, side button and a tap on a tab, with the commands recorded instead of
  sent: opening sent nothing, a turn sent brightness, a press sent off, a tap on Warmth sent nothing and the
  next turn sent a colour temperature.
- A press right after a flip to Shortcuts went out 51 ms later. Before the connection was kept across the
  flip, it waited 2.4 s.
- The launcher refused a command for a light without the label, and actions outside its list: "turn off"
  for a scene or a script, "press" for a light. Running a script without the label was not tried, because
  a miss would have changed the picture on the frame.
- The pages' own checks, and `tools/deck-check.sh` with the flip to Shortcuts and back.

Not tried yet: a real light followed through a change, a real scene or script run from the R1, a `button`
or `input_button` on a real hub, a press on a row under Devices, and a spoken command after the tone.

A running script's text was added on 2026-12-30. It was checked in a desktop browser against the simulated
house, with the pages' own checks, and the picture above is from there. It has not been tried on an R1 or
against a real hub yet.

### 6. Connecting: USB cable

All scripts source `_adb.sh`, which uses the **USB cable**. You can pin a device with
`R1_SERIAL=…` or a `.r1_serial` file (git-ignored). If adb says "device not found":
`adb kill-server; adb start-server`, and check the cable carries data (some only charge).

**Updating without the cable: Settings → Network → Update over Wi-Fi.** On this GSI adb asks for no
authorization (`ro.adb.secure=0`), so with wireless debugging on, anyone on the same Wi-Fi can get a
root-capable shell. That's why the launcher turns it on only for **15 minutes** and only on the network
you marked as home, and turns it off by itself when the time ends, when the Wi-Fi changes or drops, at
every restart, or with **Turn off now** (if it is turned on from Android's settings, the launcher turns it
off). Then on the Mac `./wifi-update.sh [app ...]` finds the R1 on the network (mDNS), installs the latest
build (and the mini-apps named), and disconnects. The other scripts also fall back to Wi-Fi while the
window is open (`R1_WIFI=0` = cable only). The first install of this feature needs the cable, and the
permission granted by `kiosk.sh`. Don't make wireless debugging persistent.

### Going back

- Remove the launcher: `adb uninstall dev.andrea.r1launcher` and `adb shell wm density reset`.
- Stock rabbitOS: flash the official firmware with Rabbit's web Flash Tool.

## Building a mini-app

```bash
bash new-app.sh clock "Clock" "⏰"   # copies apps/hello to apps/clock
# edit apps/clock/index.html
bash push-app.sh clock               # copies it to the R1 and opens it (no APK rebuild)
bash dev.sh clock                    # live mode: serve it from your computer
```

`manifest.json`:

```json
{ "name": "Clock", "icon": "⏰", "description": "shown under the name", "pixel": "clock", "order": 10 }
```

`pixel` is the name of an icon in `assets/ui/icons/` used in the menu; `"kind": "setting"` lists
the app inside Settings instead of the main menu.

Include the bridge and the shared style:

```html
<link rel="stylesheet" href="https://appassets.androidplatform.net/assets/ui/ui.css">
<script src="https://appassets.androidplatform.net/assets/r1.js"></script>
```

Design rules: the screen is 480×640 and 1 CSS px is one screen pixel; keep text at the font's
native sizes (multiples of 8 px for Press Start 2P) so it stays crisp.

### `window.r1` API

| Area | API |
|---|---|
| Events | `r1.on(type, fn)` / `r1.off(type, fn)`; types: `wheel` `{dir}`, `button` `{type: down \| up \| press \| longpress \| cancel}`, `motion`, `back`, `notification`, `notification-removed`, `gmail-status` |
| Navigation | `r1.home()`, `r1.open(appId)`, `r1.apps()`, `r1.openDev()` |
| Device | `r1.info()`, `r1.battery()`, `r1.online()`, `r1.vibrate(ms)`, `r1.beep()`, `r1.motion(on)` |
| Volume | `r1.volume(stream)`, `r1.setVolume(stream, level)` |
| Speech | `r1.speak(text, lang)` |
| Notifications | `r1.notifications()`, `r1.notificationAccess()`, `r1.dismissNotification(key)`, `r1.dismissAllNotifications()`, `r1.appName(pkg)`, `r1.appColor(pkg)` |
| Gmail | `r1.gmailStatus()`, `r1.gmailSetup(email, appPassword)`, `r1.gmailForget()` |
| Photos | `r1.savePhoto(…)`, `r1.savePhotoAsync(…)` → Promise, `r1.photos(folder)`, `r1.deletePhoto(folder, name)`, `r1.sharePhoto(folder, name)`, `r1.shareTargets()`, `r1.sharePhotoTo(folder, name, pkg, cls)` |
| Wi-Fi share | `r1.startPhotoServer(folder)` → URL + QR, `r1.stopPhotoServer()`, `r1.photoServerState()` |
| Settings | `r1.openWifiSettings()`, `r1.openSettings()`, `r1.buttonServiceActive()`, `r1.openAccessibilitySettings()`, `r1.freeSpace()`, `r1.storageInfo()`, `r1.clearCache()` → Promise, `r1.wifiUpdateStatus()` |
| Page controls | `r1.captureButton(on)` (side button to the page), `r1.captureBack(on)` (back / edge swipe to the page, e.g. to close a menu), `r1.captureHold(on)` (a held button to the page: `down` and `up`, no power menu) |
| Home Assistant | `r1.assistStatus()`, `r1.assistStart()`, `r1.assistStop()`, `r1.assistCancel()` with `assist` events; `r1.haWatch()` / `r1.haUnwatch()` with `ha-areas` events `{areas, noArea}` or `{error}`; `r1.haSet(entityId, 'turn_on' \| 'turn_off', {brightness_pct, color_temp_kelvin, hs_color})` → Promise |
| Home deck | `r1.inDeck`, `r1.deck('next' \| 'prev')`, `r1.deckPages(count, index)`, `r1.showApps()`; the deck sends `resume` `{from}` and `pause` to its pages, and `back` (set `handled` on the event if the page used it) and the button's `down` and `up` to the page in front |
| Camera / mic | standard `navigator.mediaDevices.getUserMedia()` |

See `app/src/main/assets/r1.js` for exact signatures. In a desktop browser `r1` is simulated from
the keyboard (↑/↓ = wheel, space = button, Esc = back).

Demo data for screenshots:

```bash
adb shell am start -n dev.andrea.r1launcher/.MainActivity -a dev.andrea.r1launcher.DEMO --ez on true   # false to turn off
```

## Project layout

```
app/src/main/java/…/MainActivity.kt   WebView, bridge, menu, power menu, back gesture
app/src/main/java/…/SideButton.kt      press / double / hold logic
app/src/main/java/…/ButtonService.kt   accessibility service (side button everywhere, power actions)
app/src/main/java/…/Assist.kt          Penguin Frog: one voice command through Home Assistant's Assist pipeline
app/src/main/java/…/HomeAssistant.kt   House and Shortcuts: the labelled lights, switches, scenes, scripts and buttons, over Home Assistant's WebSocket API
app/src/main/java/…/NotifService.kt    notification listener (+ demo mode)
app/src/main/java/…/GmailWatcher.kt    Gmail over IMAP
app/src/main/java/…/PhotoServer.kt     Wi-Fi photo page (http + https with a local CA)
app/src/main/assets/                   home, r1.js, ui.css, fonts, icons, phone web gallery
apps/                                  mini-apps (camera, rullino, notifiche, impostazioni, gmail, hello, pfrog, rooms = House, shortcuts)
tools/                                 stand-in Home Assistant, deck check, page eval over USB
*.sh                                   build, push, kiosk, button remap, live dev
```

## Known limitations

- **Play Integrity** fails with an unlocked bootloader: some apps (banking, the Claude app login…) won't work.
- **Kiosk flags reset after a reboot**: run `kiosk.sh on` again.
- **Power off / restart** open Android's own power dialog and tap it through the accessibility
  service (normal apps can't shut the device down). If the labels differ on your build, the dialog stays open.
- Android's privacy indicator (green dot while the camera is on) can't be hidden.
- A real kiosk / device-owner mode isn't available on this GSI.
- Built and tested on one R1 with one GSI build; other builds may need changes.

## Location

The GPS works on this GSI (indoors it found a fix in a few seconds). The launcher turns it on only while a
page needs it, the Compass and the Camera, and stops it when the page closes or the screen turns off: no
location use in the background. The weather uses a one-off, low-power reading instead.

The Compass gets its direction from the path you walk (about 20 m in a straight line, best outdoors:
indoors the GPS error is often as large as the steps you take) and holds it with the gyroscope.

**Privacy: the position in photos is on by default.** Photos taken with the Camera save where they were taken
(GPS latitude, longitude and altitude in the EXIF, only from a fix less than 2 minutes old). Photos you share
from the R1 (Wi-Fi gallery, save to iPhone Photos) keep that position. Turn it off in
**Settings → Location in photos**.

## Risks

Unlocking the bootloader and flashing a GSI **voids your warranty**, wipes your data, and a wrong
step can **brick** the device. rabbitOS features don't work while LineageOS is installed.
Everything here is provided as is, without warranty, **at your own risk**.
Not affiliated with Rabbit Inc.; "Rabbit" and "r1" are their trademarks. No rabbitOS or LineageOS
image is included in this repository.

## Credits

- **Andy Yan** for the LineageOS GSI builds, and the LineageOS project.
- The Rabbit R1 community, whose experiments showed what the device can do.
- **Press Start 2P** (CodeMan38) and **VT323** (Peter Hull), SIL Open Font License 1.1.
- **Pixel Icon Library** by HackerNoon, CC BY 4.0.
- **Material Design Icons** by Pictogrammers, Pictogrammers Free License: the icons picked in Home Assistant.
- Built by Andrea Perato with Claude (Anthropic) for research, code and Figma-to-code.

## License

Code: [MIT](LICENSE). Fonts and icons keep their own licenses: see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
