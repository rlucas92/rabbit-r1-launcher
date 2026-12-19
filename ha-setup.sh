#!/bin/bash
# Gives the launcher your Home Assistant address and a long-lived access token, for the
# Penguin Frog app. Both are stored on the R1 only, encrypted (see Assist.kt).
# Create the token in Home Assistant: your profile > Security > Long-lived access tokens.
# Usage: ./ha-setup.sh      (asks for both; HA_URL and HA_TOKEN in the environment skip the questions)
set -euo pipefail
source "$(dirname "$0")/_adb.sh"
PKG=dev.andrea.r1launcher
[ -n "${HA_URL:-}" ] || read -r -p "Home Assistant address (for example http://homeassistant.local:8123): " HA_URL
[ -n "${HA_TOKEN:-}" ] || { read -r -s -p "Long-lived access token (not shown): " HA_TOKEN; echo; }
[ -n "$HA_URL" ] && [ -n "$HA_TOKEN" ] || { echo "Both the address and the token are needed." >&2; exit 1; }
# the token travels on adb's input, never on a command line; the launcher reads the file once and deletes it
HA_URL="$HA_URL" HA_TOKEN="$HA_TOKEN" python3 -c 'import json, os; print(json.dumps({"url": os.environ["HA_URL"], "token": os.environ["HA_TOKEN"]}))' \
  | adb shell "run-as $PKG sh -c 'umask 077; cat > files/ha-setup.json'"
adb shell am start -n $PKG/.MainActivity -d "https://appassets.androidplatform.net/apps/pfrog/index.html" >/dev/null
echo "✓ Saved on the R1. Hold the side button and talk to Penguin Frog."
