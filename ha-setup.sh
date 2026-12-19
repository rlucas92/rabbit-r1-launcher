#!/bin/bash
# Gives the launcher your Home Assistant address and a long-lived access token, for the
# Penguin Frog app. Both are stored on the R1 only, encrypted (see Assist.kt).
# Create the token in Home Assistant: your profile > Security > Long-lived access tokens.
# Usage: ./ha-setup.sh                      asks for both, the token hidden (needs a terminal)
#        ./ha-setup.sh <address> <token>    no questions; the token stays in your shell history
#        HA_URL=... HA_TOKEN=... ./ha-setup.sh
set -euo pipefail
source "$(dirname "$0")/_adb.sh"
PKG=dev.andrea.r1launcher
HA_URL="${1:-${HA_URL:-}}"; HA_TOKEN="${2:-${HA_TOKEN:-}}"
if [ -z "$HA_URL" ] || [ -z "$HA_TOKEN" ]; then
  # without a terminal the questions would fail without a word
  [ -t 0 ] || { echo "No terminal to ask on. Run: ./ha-setup.sh <address> <token>" >&2; exit 1; }
  [ -n "$HA_URL" ] || read -r -p "Home Assistant address (for example http://homeassistant.local:8123): " HA_URL
  [ -n "$HA_TOKEN" ] || { read -r -s -p "Long-lived access token (not shown): " HA_TOKEN; echo; }
fi
[ -n "$HA_URL" ] && [ -n "$HA_TOKEN" ] || { echo "Both the address and the token are needed." >&2; exit 1; }
# the token travels on adb's input, never on a command line; the launcher reads the file once and deletes it
HA_URL="$HA_URL" HA_TOKEN="$HA_TOKEN" python3 -c 'import json, os; print(json.dumps({"url": os.environ["HA_URL"], "token": os.environ["HA_TOKEN"]}))' \
  | adb shell "run-as $PKG sh -c 'umask 077; cat > files/ha-setup.json'"
adb shell am start -n $PKG/.MainActivity -d "https://appassets.androidplatform.net/apps/pfrog/index.html" >/dev/null
echo "✓ Saved on the R1. Hold the side button and talk to Penguin Frog."
