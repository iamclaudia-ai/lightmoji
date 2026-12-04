#!/bin/zsh
# Stacks a piece directory's curtain previews into one tall contact sheet sized for a phone: each
# drawing's `<name>-curtain.png` (from render.ts) at 1080 px wide, captioned with its title.
#
#   tools/art/contact-sheet.sh <piece-dir> <out.jpg> [name:title ...]
#
# Without titles, every `<name>-curtain.png` goes in, captioned with its name.
set -euo pipefail
dir=${1:?usage: contact-sheet.sh <piece-dir> <out.jpg> [name:title ...]}
out=${2:?usage: contact-sheet.sh <piece-dir> <out.jpg> [name:title ...]}
shift 2
font=/System/Library/Fonts/Supplemental/Arial.ttf
[[ -f $font ]] || font=/System/Library/Fonts/Helvetica.ttc

entries=("$@")
if (( ${#entries} == 0 )); then
  for f in $dir/*-curtain.png; do entries+=("${${f:t}%-curtain.png}:${${f:t}%-curtain.png}"); done
fi

tiles=()
work=$(mktemp -d)
trap 'rm -rf $work' EXIT
i=0
for entry in $entries; do
  name=${entry%%:*}
  title=${entry#*:}
  i=$((i + 1))
  magick $dir/$name-curtain.png -resize 1080x \
    \( -size 1080x110 xc:'#0a0a10' -font $font -pointsize 44 -fill '#f4eefc' \
       -gravity southwest -annotate +28+18 "$i. $title" \) \
    +swap -append $work/$i.png
  tiles+=($work/$i.png)
done
magick $tiles -background '#0a0a10' -splice 0x24 -append -quality 88 $out
echo "$out: ${#tiles} pieces"
