#!/bin/zsh
# Plays the color-cycle show on the curtain from the test iPhone (the CurtainProbe app must be
# installed: see tools/curtain-ble/README.md). Copies layout.json onto the phone, then runs it; the
# log, with the time each step went up, comes back on stdout.
#
#   tools/color-cycle/play.sh [device-udid]
set -euo pipefail
here=${0:a:h}
device=${1:-00008120-000268DA26F3C01E} # Claudia's iPhone 15
app=ai.iamclaudia.curtainprobe

xcrun devicectl device copy to --device $device --domain-type appDataContainer \
  --domain-identifier $app --source $here/layout.json --destination Documents/show.json >/dev/null
echo "show.json copied; connecting (the show itself takes about 2½ minutes)"
timeout 240 xcrun devicectl device process launch --console --terminate-existing --device $device \
  $app -- -show show.json -scanSeconds 30
