#!/bin/zsh
# Uploads an animated GIF (60x26, under 15 KB: tools/art/animate.ts) to the curtain from the test
# iPhone, once. The curtain is meant to loop it by itself, until a scene is picked again.
#
#   tools/curtain-ble/gif.sh <name>.gif [device-udid]
set -euo pipefail
gif=${1:?usage: gif.sh <name>.gif [device-udid]}
device=${2:-00008120-000268DA26F3C01E} # Claudia's iPhone 15
app=ai.iamclaudia.curtainprobe

xcrun devicectl device copy to --device $device --domain-type appDataContainer \
  --domain-identifier $app --source $gif --destination Documents/upload.gif >/dev/null
echo "upload.gif copied; connecting"
timeout 90 xcrun devicectl device process launch --console --terminate-existing --device $device \
  $app -- -gif upload.gif -scanSeconds 30
