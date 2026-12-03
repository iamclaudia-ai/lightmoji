#!/bin/zsh
# Cross-checks the Swift port of the H70B3 protocol against smokkelaar's Python, byte for byte:
# encryption at every block boundary, command frames, PNG (decoded and CRC-checked), effect, packets.
#   tools/curtain-ble/xcheck/run.sh <path to a govee-individual-led-control clone> [work dir]
set -euo pipefail
here=${0:a:h}
clone=${1:?usage: run.sh <smokkelaar clone> [work dir]}
work=${2:-$here/../build/xcheck}
mkdir -p $work
xcrun swiftc -O -o $work/xcheck $here/../CurtainProbe/GoveeProtocol.swift $here/main.swift
(cd $work && ./xcheck . > swift.txt)
bun $here/../../brightness-test/make.ts $work > /dev/null
uv run --quiet --with cryptography python -I $here/check.py $clone/custom_components/govee_led_control $work
