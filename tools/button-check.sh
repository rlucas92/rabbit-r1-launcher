#!/bin/bash
# Checks the side button's press counting on the R1 (on the cable): sends short presses to the real button
# device and looks at which home deck page is in front and whether the screen is on. It presses only on the
# clock and Penguin Frog's page, never on House or Shortcuts, so nothing in the house is switched. It never holds the
# button, so the microphone does not start. Needs Node 22 or newer.
# Usage: tools/button-check.sh
set -euo pipefail
source "$(dirname "$0")/../_adb.sh"
cd "$(dirname "$0")"
BUTTON=/dev/input/event0       # mtk-kpd: key 116, which button-remap.sh turns into F12
SETTLE=1                       # seconds; longer than SideButton.DOUBLE_MS, so the presses have been counted
press() {
  local safe; safe=$(node r1-eval.mjs '!["rooms", "shortcuts"].includes(DECK[page - 1])')
  [ "$safe" = "true" ] || { echo "✗ House or Shortcuts is in front: stopped before pressing"; exit 1; }
  local one="sendevent $BUTTON 1 116 1; sendevent $BUTTON 0 0 0; sendevent $BUTTON 1 116 0; sendevent $BUTTON 0 0 0"
  local cmd="$one" i; for ((i = 1; i < $1; i++)); do cmd="$cmd; sleep 0.1; $one"; done
  adb shell "$cmd"; sleep "$SETTLE"
}
expect() { local got; got=$(node r1-eval.mjs 'page'); [ "$got" = "$1" ] && echo "✓ $2" || { echo "✗ $2: page $got, expected $1"; exit 1; }; }
awake() { adb shell dumpsys power | grep -q 'mWakefulness=Awake'; }

adb shell input keyevent WAKEUP
adb shell am start -a android.intent.action.MAIN -c android.intent.category.HOME >/dev/null
sleep 3
node r1-eval.mjs 'sel = -1, notifs = [], render(), 0' >/dev/null      # no cards on the clock page, so a press opens Penguin Frog
expect 0 "the home screen opens on the clock"
press 1; expect 1 "a press on the clock shows Penguin Frog"
press 1; expect 1 "a press on his page leaves him in front"
awake && echo "✓ and the screen stays on" || { echo "✗ a press put the screen to sleep"; exit 1; }
press 2; expect 0 "a double press goes back to the clock"
node r1-eval.mjs 'show(TALK, "prev"), page' >/dev/null
expect 1 "Penguin Frog in front again"
press 3
awake && { echo "✗ a triple press left the screen on"; exit 1; } || echo "✓ a triple press puts the screen to sleep"
expect 1 "and did not go back first"
adb shell input keyevent WAKEUP
