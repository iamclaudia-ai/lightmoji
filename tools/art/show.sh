#!/bin/zsh
# Puts a still on the curtain from the test iPhone (the CurtainProbe app must be installed: see
# tools/curtain-ble/README.md). Takes a one-step show file made by tools/art/render.ts; the curtain
# keeps the picture after the app quits, until a scene is picked again.
#
#   tools/art/show.sh <name>.show.json [device-udid]
set -euo pipefail
show=${1:?usage: show.sh <name>.show.json [device-udid]}
device=${2:-00008120-000268DA26F3C01E} # Claudia's iPhone 15
app=ai.iamclaudia.curtainprobe

xcrun devicectl device copy to --device $device --domain-type appDataContainer \
  --domain-identifier $app --source $show --destination Documents/show.json >/dev/null
echo "show.json copied; connecting"
timeout 90 xcrun devicectl device process launch --console --terminate-existing --device $device \
  $app -- -show show.json -scanSeconds 30
