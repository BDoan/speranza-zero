#!/bin/bash
# Builds the valley and its hotel, from the scripts to the files in public/assets.
#
#   PYTHON=venv/bin/python tools/art/world.sh <surfaces> <work folder> <folder with node_modules of @gltf-transform/cli> [step …]
#
#   shapes   all buildings and furniture, unwrapped for their light      1 minute
#   rough    their light, grainy but good enough to look at              6 minutes on four cores
#   fine     their light as the game gets it                             1 hour
#   put      cleans the light, packs the models, copies it all           2 minutes
#
# Without steps: shapes rough put. The surfaces come from textures.py, <work folder>/sky.exr from sky.py.
# The light belongs to the shapes: as soon as a wall, a lamp or a piece of furniture has moved, it has to be computed again.
# After any other change, such as names, loot or solids, `shapes put` is enough. `fine` goes on where it was stopped.
set -euo pipefail

if [ $# -lt 3 ]; then sed -n '2,14s/^# \{0,1\}//p' "$0"; exit 1; fi
here=$(cd "$(dirname "$0")" && pwd)
assets=$(cd "$here/../../public/assets" && pwd)
tex=$(cd "$1" && pwd)
mkdir -p "$2"
work=$(cd "$2" && pwd)
modules=$(cd "$3" && pwd)
shift 3
[ $# -gt 0 ] || set -- shapes rough put

py() { "${PYTHON:-python3}" -I -W ignore "$here/$1" "${@:2}" | { grep -v '^Fra:\|^ *$\|blend  \| INFO: \|^Warning: No mesh' || true; }; }

shapes() {
  py level.py "$tex" "$work"
  py light.py uv "$tex" "$work" level
  py hotel.py "$tex" "$work"
  py light.py uv "$tex" "$work" hotel
  mkdir -p "$work/out"
  py hotel_out.py "$work" "$work/out"
}

# light <"part pass samples" …>   Leaves out what has been computed since the shapes were made.
light() {
  local job done="$work/light.txt"
  [ "$done" -nt "$work/hotel.uv.blend" ] || : > "$done"
  for job in "$@"; do
    if grep -qx "$job" "$done"; then continue; fi
    # shellcheck disable=SC2086
    py light.py bake "$tex" "$work" $job
    { grep -v "^${job% *} " "$done" || true; echo "$job"; } > "$done.new"
    mv "$done.new" "$done"
  done
}

rough() {
  light 'hotel lamp 8' 'hotel sky 6' 'hotel bounce 6' 'hotel sun 4' 'boxes lamp 24' 'boxes sky 24' 'boxes bounce 24' 'boxes sun 8' \
    'people lamp 24' 'people sky 24' 'people bounce 24' 'level sky 10' 'level bounce 10' 'level sun 6' \
    'ground sky 16' 'ground bounce 16' 'ground sun 8' 'probe sky 32' 'probe bounce 32'
}

fine() {
  light 'hotel lamp 96' 'hotel sky 96' 'hotel bounce 96' 'hotel sun 24' 'boxes lamp 64' 'boxes sky 64' 'boxes bounce 64' 'boxes sun 24' \
    'people lamp 64' 'people sky 64' 'people bounce 64' 'level sky 96' 'level bounce 96' 'level sun 24' \
    'ground sky 96' 'ground bounce 96' 'ground sun 24' 'probe sky 144' 'probe bounce 144'
}

put() {
  local to="$work/game" out="$work/out"
  py light.py finish "$tex" "$work" "$to/level"
  node "$here/pack.mjs" "$modules" "$out/shell.raw.glb" "$out/shell.glb" "$out/kit.raw.glb" "$out/kit.glb" "$work/level.raw.glb" "$out/level.glb"
  mkdir -p "$assets/level" "$assets/hotel"
  cp "$to"/level/* "$out/level.glb" "$assets/level/"
  cp "$to"/hotel/* "$out/shell.glb" "$out/kit.glb" "$assets/hotel/"
}

for step in "$@"; do
  case $step in
    shapes | rough | fine | put) "$step" ;;
    *) echo "unknown step: $step" >&2; exit 1 ;;
  esac
done
