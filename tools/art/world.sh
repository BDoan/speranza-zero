#!/bin/bash
# Builds the valley and its big buildings, from the scripts to the files in public/assets.
#
#   PYTHON=venv/bin/python tools/art/world.sh <surfaces> <work folder> <folder with node_modules of @gltf-transform/cli> [step …]
#
#   shapes   all buildings and furniture, unwrapped for their light      2 minutes
#   rough    their light, grainy but good enough to look at              12 minutes on four cores
#   fine     their light as the game gets it                             2 hours
#   put      cleans the light, packs the models, copies it all           3 minutes
#
# Without steps: shapes rough put. Each can be kept to one place: shapes:power, rough:hotel, fine:level, put:town.
# `put:town` is enough where only the town has changed since the last whole `put`. The valley always goes as a whole.
# The surfaces come from textures.py, <work folder>/sky.exr from sky.py.
# The light belongs to the shapes: as soon as a wall, a lamp or a piece of furniture has moved, it has to be computed again.
# After any other change, such as names, loot or solids, `shapes put` is enough. `fine` goes on where it was stopped.
set -euo pipefail

if [ $# -lt 3 ]; then sed -n '2,15s/^# \{0,1\}//p' "$0"; exit 1; fi
here=$(cd "$(dirname "$0")" && pwd)
assets=$(cd "$here/../../public/assets" && pwd)
tex=$(cd "$1" && pwd)
mkdir -p "$2"
work=$(cd "$2" && pwd)
modules=$(cd "$3" && pwd)
shift 3
[ $# -gt 0 ] || set -- shapes rough put

# Every place with the script that builds it. The valley comes first: light on the houses comes from there.
places=(level hotel power town base cinema store)
declare -A script=([level]=level.py [hotel]=hotel.py [power]=powerhouse.py [town]=town.py [base]=base.py [cinema]=cinema.py [store]=store.py)

py() { "${PYTHON:-python3}" -I -W ignore "$here/$1" "${@:2}" | { grep -v '^Fra:\|^ *$\|blend  \| INFO: \|^Warning: No mesh' || true; }; }

shapes() {
  py "${script[$1]}" "$tex" "$work"
  py light.py uv "$tex" "$work" "$1"
  if [ "$1" != level ]; then py house_out.py "$work" "$1" "$work/out/$1"; fi
}

# light <place> <"part pass samples" …>   Leaves out what has been computed since the shapes were made.
light() {
  local place=$1 job done="$work/light.$1.txt"
  shift
  [ "$done" -nt "$work/$place.uv.blend" ] || : > "$done"
  for job in "$@"; do
    if grep -qx "$job" "$done"; then continue; fi
    # shellcheck disable=SC2086
    py light.py bake "$tex" "$work" $job
    { grep -v "^${job% *} " "$done" || true; echo "$job"; } > "$done.new"
    mv "$done.new" "$done"
  done
}

# What burns inside a house: its lamps, and where there is a main switch also what that turns on, and the film on a screen. The town lies in the
# open air: its lamps shine into the picture of the sky's light, and people there take the light near the ground.
burns() { case $1 in power | store) echo lamp main ;; cinema) echo lamp main film ;; town) ;; *) echo lamp ;; esac; }

# baked <place> <samples for: walls, sun on them, furniture and people, sun on furniture>
baked() {
  local k jobs=()
  if [ "$1" = level ]; then
    light level "level sky $2" "level bounce $2" "level sun $3" "ground sky $4" "ground bounce $4" "ground sun $5" "probe sky $((2 * $4))" "probe bounce $((2 * $4))"
    return
  fi
  for k in $(burns "$1") sky bounce; do jobs+=("$1 $k $2"); done
  jobs+=("$1 sun $3")
  for k in $(burns "$1") sky bounce; do
    jobs+=("$1_boxes $k $4")
    if [ "$1" != town ]; then jobs+=("$1_people $k $4"); fi
  done
  light "$1" "${jobs[@]}" "$1_boxes sun $5"
}

rough() { baked "$1" 8 4 24 8; }
fine() { baked "$1" 96 24 72 24; }

# put [house]
put() {
  local at out="$work/out" models=() houses=("${places[@]:1}")
  if [ $# -gt 0 ]; then houses=("$1"); else models=("$work/level.raw.glb" "$out/level.glb"); fi
  py light.py finish "$tex" "$work" "$work/game" "$@"
  for at in "${houses[@]}"; do models+=("$out/$at/shell.raw.glb" "$out/$at/shell.glb" "$out/$at/kit.raw.glb" "$out/$at/kit.glb"); done
  node "$here/pack.mjs" "$modules" "${models[@]}"
  mkdir -p "$assets/level"
  cp "$work"/game/level/* "$assets/level/"
  if [ $# -eq 0 ]; then cp "$out/level.glb" "$assets/level/"; fi
  for at in "${houses[@]}"; do
    mkdir -p "$assets/$at"
    cp "$work/game/$at"/* "$out/$at/shell.glb" "$out/$at/kit.glb" "$assets/$at/"
    cp "$tex/${at}_c.webp" "$assets/$at/signs.webp"
  done
}

for step in "$@"; do
  only=${step#*:}
  case $step in
    put | put:level) put ;;
    shapes | rough | fine) for place in "${places[@]}"; do "$step" "$place"; done ;;
    shapes:* | rough:* | fine:* | put:*)
      if [ -z "${script[$only]:-}" ]; then echo "unknown place: $only" >&2; exit 1; fi
      "${step%%:*}" "$only" ;;
    *) echo "unknown step: $step" >&2; exit 1 ;;
  esac
done
