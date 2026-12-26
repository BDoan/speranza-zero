# Art: how it is made, and whose it is

Every model and picture in `public/assets` comes out of the scripts in `tools/art`. They run in Blender as a Python module,
without a window and without a graphics card. Nothing was drawn by hand and nothing was bought.

## Sources

| What | From | Licence |
| :--- | :--- | :--- |
| Bodies, faces, skins, eyes, hair, clothes | MakeHuman assets (Data Collection AB, Joel Palmius, Jonas Hauquier) and its community packs suits01 and hair01 (Margaret Toigo, Elvaerwyn, culturalibre, RehmanPolanski), npm package `ara3d-data` | CC0 1.0 |
| Movements of people | Universal Animation Library 1 and 2, Quaternius | CC0 1.0 |
| Surfaces: concrete, rust, stone, soil, grass, bark | Poly Haven and ambientCG, npm package `aframe-enviropacks` | CC0 1.0 |
| Furniture, lamps, vases, plants and cloth in the hotel | 35 models and three surfaces by 17 Poly Haven artists, npm package `fitout-assets`, thinned out and painted again by `furniture.py` and `fittings.py`. Who made which: [`tools/art/furniture-sources.txt`](../tools/art/furniture-sources.txt) | CC0 1.0 |
| Sky and its light | "Table Mountain 1 (Pure Sky)", Greg Zaal and Jarod Guest, Poly Haven | CC0 1.0 |
| Letters | Barlow and Barlow Condensed, The Barlow Project Authors, npm `@fontsource` | SIL OFL 1.1 |
| Wide letters of headings | Archivo at width 125 and weight 800, cut down to 8 KB (`src/ui/fonts`), The Archivo Project Authors | SIL OFL 1.1 |
| Letters on the hotel's signs, and on the papers and labels of what lies in cases (only inside the pictures `public/assets/hotel/signs.webp` and `public/assets/finds`) | Cinzel, The Cinzel Project Authors; Limelight, Nicole Fally and Sorkin Type; Caveat, The Caveat Project Authors; npm `@fontsource` | SIL OFL 1.1 |
| Handwriting in Grandma's album | Caveat 700 as above, cut down to 41 KB: plain English letters, digits and signs, and `· × É é À à – ‘ ’ “ ” …` (`src/ui/fonts`) | SIL OFL 1.1 |
| Letters of the letters after a raid, both cut down by `letters_mail.py` (`src/ui/fonts/mail-*.woff2`, 37 KB, fetched with the first letter) | Limelight as above for the hotel's letterhead; Special Elite, Brian J. Bonislawsky (Astigmatic), for the typewriter; npm `@fontsource` | SIL OFL 1.1; Special Elite Apache 2.0 |
| Letters on the signs, posters and dials of the machine hall (in the picture `public/assets/power/signs.webp`) | Josefin Sans, The Josefin Sans Project Authors; Limelight as above, npm `@fontsource` | SIL OFL 1.1 |
| Letters on painted guns (`src/entities/letters`), cut down by `letters.py` | Rye, Permanent Marker, Bangers, Press Start 2P, Special Elite, Lobster, Black Ops One, UnifrakturCook, Monoton, Limelight, Creepster, Rubik Wet Paint, Gochi Hand, Alfa Slab One, npm `@fontsource`; who made them: `public/licences.txt` | SIL OFL 1.1; Permanent Marker and Special Elite Apache 2.0 |
| Most icons (`src/ui/icons.ts`) and the pictures on painted guns (`src/entities/motifs.ts`) | Phosphor Icons 2.1, npm `@phosphor-icons/core` | MIT |
| Wardens, guns, lift cabins, cases, buildings, terrain, plants, the other icons | made for this game | as this repository |
| Loading pictures (`public/cover*.webp`), pictures of the dam (`src/ui/pictures`) | taken in the game; snow and rain drawn over it | as this repository |
| Pictures of the things that lie in cases, small and large, and of the medicine (`public/assets/finds`) | 58 models of our own, photographed by `finds.py` | as this repository |
| Pictures of the 48 rivals in the album (`public/assets/people/neighbors.webp`) | taken in the game by `neighbors.mjs` | as this repository |
| Pictures of guns and faces in the menus | taken by the game itself when it runs (`src/engine/pictures.ts`, `lobby.ts`) | as this repository |
| Fire and smoke (`public/assets/fx/fire.webp`) | simulated by `tools/fx` | as this repository |
| Music, voice, recorded sounds | see [SOUND.md](SOUND.md) | for this game, some CC0 |

Full texts: [`public/licences.txt`](../public/licences.txt).

Rules for new art: this repository is public, so only CC0 or work of our own goes in, with its source in the table above.
No files from asset stores. Quaternius' kits released since August 2026 use a licence of his own and may not be committed.
Pictures or models made with an AI service: write the prompt down here.

## Prompts used with AI services

Models and pictures: none so far. Music, the voice and the recorded sounds: all prompts are in [SOUND.md](SOUND.md).

## Building it

```bash
python3 -m venv venv && venv/bin/pip install bpy pyoidn numpy pillow scipy
```

| Script | Makes |
| :--- | :--- |
| `folk.py`, `folk_body.py`, `folk_clothes.py`, `folk_hair.py`, `folk_head.py`, `folk_hotel.py`, `folk_wear.py`, `folk_pack.mjs` | The wardrobe: 28 body shapes, 47 changes of the face, 15 skins, and every piece of clothing, hair, hat and mask, all on one body (about five minutes) |
| `body.py`, `makehuman.py`, `people.py`, `rig.py` | The figure all clothes and gear are made on, with its 65 bones |
| `moves.py` | Bones and all movements of people: `public/assets/people/moves.glb` |
| `neighbors.mjs` | Photographs of the 48 rivals for Grandma's album: the face of each and what they do when nobody is looking, all on one sheet (`public/assets/people/neighbors.webp`), and from which side one sees that best (`src/config/neighbors.json`). The game takes them itself, in a browser |
| `guns.py` | Four guns with every sight, barrel, muzzle and magazine as separate parts |
| `arsenal.py`, `household.py`, `gunparts.py` | The ten unusual guns, one file each: six of iron, four out of things from home, and what both are made with. The game loads one only when somebody carries it |
| `sidearms.py` | The four small guns for the hip, in the same way as `plain.py` and with its functions (`public/assets/guns/sidearms.glb`, 0.7 MB, and `sidearms.json`) |
| `plain.py` | The six cheap guns, all in one file with one picture (`public/assets/guns/plain.glb`, 2.1 MB) and where their parts sit (`plain.json`). Built from the pieces in `gunparts.py`; the game fetches it after the title |
| `letters.py` | The lettering on guns that belong to somebody: free fonts, cut down to the letters that are painted (52 KB for all 14). A new word there may need a new letter here. The paint itself is made by the game: `src/entities/wraps.ts` |
| `oddities.py` | The 13 odd attachments, all in one file (`public/assets/guns/oddities.glb`), parts that move as nodes of their own, and where those turn (`oddities.json`) |
| `gadgets.py` | What one can throw, and what it leaves behind: ducklings, a snowman, a heap of snow. All in one file with one picture (`public/assets/guns/gadgets.glb`) |
| `tricks.py` | What the tricks of some guns bring along: a bus, a judge's hammer, a parcel, a sign for a wet floor, a gnome, a sheep and a cardboard bush (`public/assets/guns/tricks.glb`). The game fetches it only when somebody carries one of those guns |
| `finds.py`, `finds_paper.py` | The 53 things one finds and the five kinds of medicine: a small model of each, photographed in one light onto one sheet (`public/assets/finds/finds.webp`), larger onto one sheet per page of Grandma's album (`public/assets/finds/<page>.webp`), and where each lies on them (`src/ui/finds.json`). The second one draws the maps, plans, labels and pages (small ones 20 minutes, large ones 45; a new thing alone one or two) |
| `gear.py` | Helmets, vests and backpacks on the common body, each a node of its own, all in one file with one picture of 2048² (`public/assets/gear/worn.glb`), and a light version of the same for people from 4 m on |
| `machines.py`, `robots.mjs` | The six Wardens, with the parts that can be shot off |
| `terrain.py`, `ground.py`, `level.py`, `kit.py`, `bl.py`, `decals.py`, `plants.py`, `props.py` | The valley, its buildings, plants, cabin and cases, and the simple solids for walking and shooting |
| `rooms.py` | Any building from floor plans: rooms painted on a grid of metres become walls, floors, doors, windows and the simple solids; a cut tears a corner away |
| `hotel.py`, `hotel_inside.py`, `hotel_signs.py`, `house_out.py` | The Grand Hotel Acquaferma: plans of its seven floors, stairs, columns, railings, the fallen corner, signs, and its files for the game |
| `hotel_rooms.py`, `dressing.py`, `hotel_things.py` | What stands in its rooms, floor by floor. Every piece of furniture is kept once and copied when the game loads |
| `furniture.py`, `furnish.py`, `fittings.py` | The furniture: thinned out from free models, or made with the shapes of `build.py`, all on two sets of pictures. `furnish.py` also holds some of the machines for the hall in the dam |
| `dam.py` | The dam: its face with gates and stairs, the road on top, the lake behind it, and the solid concrete round the hall |
| `powerhouse.py`, `powerhouse_plan.py`, `powerhouse_rooms.py`, `powerhouse_things.py`, `power_signs.py` | The machine hall inside it: walls and vault, lists of parts, openings and names, what stands where, generators, crane, turbines and desks, and its signs, posters and dials |
| `town_plan.py`, `town.py`, `town_works.py`, `town_houses.py`, `town_rooms.py`, `town_big.py`, `town_square.py` | The town of Stillwater: a plan of lists, and what is built from it. Wall, stairs, canal, railway, houses, shops, the big buildings from outside, the festival |
| `town_things.py`, `town_train.py`, `town_signs.py` | Its pieces (windows, shop fronts, stalls, cows, small cars), the night train, and 60 signs |
| `light.py` | Light and shade of the valley, of the town, of the hotel with its 87 lamps and of the machine hall, once with its red lamps and once with the mains on, computed with path tracing and cleaned with a denoiser |
| `world.sh` | All of it in the right order: the valley, the hotel, the machine hall and the town, their light, packed and put into `public/assets`. Steps can be done for one place alone: `shapes:town`, `rough:town`, `fine:town`, `put:town` |
| `textures.py`, `shrink.py`, `sky.py` | Surfaces (packed: colour, bumps, roughness), sky and reflections |
| `gltf_out.py`, `pack.mjs` | Files for the game: rounded numbers, meshopt compression, a light version for the distance (`--error` = how far a surface may move, as a share of the piece, `--most` = the same in metres, `--least` = loose parts smaller than this are left out) |
| `../fx/sheets.py`, `../fx/fluid.py` | A fireball, a puff of smoke and a flame, simulated and photographed picture by picture onto one sheet |
| `../audio/mix.py` | The recorded sounds, see [SOUND.md](SOUND.md) |

What the circus works with, and what the 48 rivals pull out when nobody is looking, needs no file: the game makes it out of simple
shapes with colours in their corners when it is needed (`src/entities/things.ts`, `src/entities/hobby`).

Axes: the tools use x = east, y = north, z = up. The game uses x = east, y = up, z = south. Machines and people face +z when
not turned.

## Limits

| | Now | Goal for the Fold 7 |
| :--- | ---: | ---: |
| Draw calls, about 40 enemies in the valley | 105 (relay house) to 228 (in front of the hotel), 141 to 222 in the town | 200 to 300 |
| Triangles, about 40 enemies in the valley | 430,000 to 860,000, of which 150,000 to 200,000 for the shadows; 1,010,000 at the worst place of the town, looking along all of Main Street | 1,000,000 |
| The same in the machine hall, 59 enemies, 32 of them in the hall | up to 160 draw calls and 470,000 triangles | |
| Download before the title | 26.4 MB, 2.6 MB of it the town | 25 to 30 MB |
| Download after it | 15 MB while one looks around at home: hotel, machine hall, music, jokes and guns. 43.2 MB in all in a raid. 0.5 MB for each unusual gun and 113 KB for each voice that is met | as little as possible |
| Biggest picture | 2048² | 2048² |
