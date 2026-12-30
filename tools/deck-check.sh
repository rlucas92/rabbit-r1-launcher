#!/bin/bash
# Checks the home deck on the R1 (on the cable, screen on): turns the real wheel device and looks at
# which page is in front. It only turns the wheel between pages; it never presses, so nothing in the
# house is switched. Needs Node 22 or newer.
# Usage: tools/deck-check.sh
set -euo pipefail
source "$(dirname "$0")/../_adb.sh"
cd "$(dirname "$0")"
WHEEL=/dev/input/event2        # och1970_holl_key: 108 is a click down, 103 a click up
turn() { adb shell "sendevent $WHEEL 1 $1 1; sendevent $WHEEL 0 0 0; sendevent $WHEEL 1 $1 0; sendevent $WHEEL 0 0 0"; sleep 0.7; }
expect() { local got; got=$(node r1-eval.mjs 'page'); [ "$got" = "$1" ] && echo "✓ $2" || { echo "✗ $2: page $got, expected $1"; exit 1; }; }

adb shell input keyevent WAKEUP
adb shell am start -a android.intent.action.MAIN -c android.intent.category.HOME >/dev/null
sleep 3
node r1-eval.mjs 'sel = -1, notifs = [], render(), 0' >/dev/null      # no cards on the clock page, so one click flips
expect 0 "the home screen opens on the clock"
turn 108; expect 1 "a click down flips to Penguin Frog"
turn 108; expect 2 "another flips to House"
node r1-eval.mjs 'frames[1].contentWindow.eval("house(Infinity), 0")' >/dev/null      # the outline on House's last tile, so one click down leaves it
turn 108; expect 3 "a click down from the end of House flips to Shortcuts"
turn 103; expect 2 "a click up from the top of Shortcuts flips back to House"
node r1-eval.mjs 'frames[1].contentWindow.eval("house(0), 0")' >/dev/null      # the outline on House's first tile, so one click up leaves it
turn 103; expect 1 "a click up from the top of House flips back to Penguin Frog"
turn 103; expect 0 "and back to the clock"
turn 103; expect 0 "the clock is the first page: a click up stays"
