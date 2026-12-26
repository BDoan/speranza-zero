# Handoffs

The current state of the game for whoever works on it next. The newest entry is at the top; entries #000 to #005 belong to
the first version, "Speranza Zero", oldest first.

---

## Handoff #059: A sidearm and a second gun
- **Date:** 26 December 2026
- **What it is:** the second half of the owner's wish never to be helpless without ammo (ADR-067): two more places for guns, and four small new ones.
- **What comes next:** see the roadmap: the cheese works, or goals that change each raid.

### Where things are
- `LifterLoadout.second` and `.side` beside `.weapon`. `src/systems/armory.ts` calls these places `GunPlace`; `equip`, `buy`, `put` and `worn` take one. `placed` counts what has to be at home: a part for each gun it sits on, rounds once.
- `src/combat/arms.ts`: all guns of a raid in one list. `other` is the next one with rounds, `better` goes back to a real gun after a crate, `all` is what buttons and lists show.
- `src/entities/stow.ts` hangs guns on the back and into the holster, for the lobby and the raid.
- The four guns: numbers in `GUNS` (`small`, `loads`, `soft`, `tint` are new there), tricks in `src/combat/arsenal.ts` (`LAST`, `CONFETTI`, `kindle`), models from `tools/art/sidearms.py`. They borrow the sounds of other guns at another speed.
- A gun without an end has `spare: Infinity`. `roundsLeft` in `src/ui/dom.ts` writes it as a sign. It never goes into a save.
- `src/ui/pages/gear.ts`: the tabs MAIN, SECOND and SIDEARM decide which gun the page is about.

### Checked
- **By script:** buying, moving a gun from one place to another, losing, buying back, old and broken saves. Fifteen raids of the test bot at rank 3 without an error: 7 of 10 came home that began with an empty main gun, 4 of 5 with two full ones.
- **In pictures:** all four small guns in play, armory, raid screen and bag at 728 × 656, 384 × 780 and 840 × 330; armory at 1000 × 562.
- **Not checked:** by ear, on a real phone, and with a real gamepad.

---

## Handoff #058: Something to hit with, and ammo crates
- **Date:** 26 December 2026
- **What it is:** the first half of the owner's wish never to be helpless without ammo (ADR-066): a button HIT with six things to hit with, and crates with rounds in the valley.
- **What comes next:** the other half: a place for a sidearm and one for a second gun of one's own. `Arms` in `src/combat/arms.ts` knows one gun from home and one that was found.

### Where things are
- `src/combat/melee.ts`: what each thing does (`CLUBS`), the three blows (`ROW`), the leap, who is hit. `src/entities/clubs.ts`: their shapes. The movements `slap`, `back` and `smash` come from `tools/art/moves.py`.
- `Controls.hit` is the button, `Player.leapTo` the leap, `Melee.dry` says that FIRE hits now. `streak` in `src/fx/arsenal.ts` is the trail behind a swing.
- They are gear of the kind `melee` (`src/systems/armory.ts`), with a place CLOSE UP in the armory and five recipes. Whoever has none in an old save gets the pan.
- `src/world/ammo.ts`: the crates, their 42 places (`SPOTS`) and what is written on them. `Arms.low` decides when the sign turns up, `Arms.full` when a crate says no.
- Old arrangements of the buttons find a free place for HIT by themselves (`squeeze` in `src/ui/layout.ts`). On a gamepad the right stick hits, and crouching has moved to the cross.

### Checked
- **By script:** ten raids of the test bot at rank 3, all without an error: 3 of 5 came home with a full gun, and 3 of 5 that began without a single round, with 16 blows and one crate each.
- **Cinema:** its light was painted again, finer. Same measures, looked at from five places.
- **In pictures:** all six things in play, all places of the crates (three were bad and are gone), the raid screen at 728 × 656, 384 × 780, 840 × 330 and 1366 × 768, armory and map.
- **Not checked:** by ear, on a real phone, and with a real gamepad.

---

## Handoff #057: The department store from the inside
- **Date:** 26 December 2026
- **What it is:** the GALERIE STILLWATER in the town can be walked into: three sales floors round a hall under a glass dome, with moving stairs, a stockroom, and the manager's office. In the office there is a switch, and it starts BLACK FRIDAY (ADR-065).
- **What comes next:** see the roadmap: the cheese works, or goals that change each raid.

### Where things are
- `src/world/store.ts`: what one can do in there, and the sale, second by second. `escalator.ts`, `dummies.ts` (mannequins), `lisl.ts` (the balloon cow) beside it. `src/ai/shoppers.ts`: who lives there and what they want.
- `tools/art/store*.py` build it: `store_plan.py` has all measures, `store_signs.py` the signs, `store_things.py` the furniture, `store_rooms.py` where it stands. `world.sh` bakes its light; the lamps are baked apart and go on floor by floor (`uSale`).
- Ways in: the broken window in Main Street, the goods gate in the alley, and the great door, which only opens with the sale (`valley.gates.galerie`, `Nav.bar`).
- `Warden.onWake`: what happens the moment somebody wakes up. The bed of the emperor throws its Mauler out, because it is too large to climb out of it.
- `Player.onLanded`: something soft to fall on. It is used by the heap of mattresses.
- The furniture of the store, the cinema and the town breaks like that of the hotel (`PARTS`, `ENDS`, `PRICES` in `src/fx`), and the store writes a bill of its own (`SENDERS` in `src/config/mail.ts`).
- Pictures that are stuck on furniture, like the screens of the televisions, are part of the building. `House.stuck` finds those that lie in the box of a piece, and `Wrecks` moves them along with the part they are on.

### Mended on the way
- Signs on furniture were a grey pattern, in the cinema too: its film posters can be seen now. A piece only lists its signs, and `Dressing.put` sticks them onto the building (`World.pictures`).
- The title OPEN A CASE of the card for the very first raid was dark on dark, and the tips for the buttons covered the card.
- From inside a house only that part of the town is drawn that doors and windows show.

### Checked
- **By script:** about 65 raids of the test bot, all without an error since the last changes. Begun with the sale, it carried the microwave home from 8 of 8 raids at level 1 and 3 of 8 at level 4. Three raids in a row leave the store as it was.
- **Arrival:** nobody who stood still died within a minute, 26 times out of 26, with lifts 1, 2, 3 and 5 at levels 1 and 5.
- **Furniture:** one piece of each kind in all houses shot to bits; everything stands again with the next raid.
- **In the browser:** the whole way from the title to the sale and home at 728 × 656, every floor, and the card of the first raid at 728 × 656 and 840 × 330. 125 to 268 draw calls and 0.3 to 0.85 million triangles in the store; streets need up to a third fewer than before.
- **Not checked:** by ear, and on a real phone.

---

## Handoff #056: A fair arrival with any lift, and the cinema from the inside
- **Date:** 26 December 2026
- **What it is:** two things. Whoever steps off the lift has time to look round now, and arrives with another lift each raid (ADR-063). And the cinema LUX in the town can be walked into: lobby, stalls, balcony, projection room, three films and an
  audience of machines (ADR-064).
- **What comes next:** see the roadmap: the department store, or goals that change each raid.

### Where things are: the arrival
- `src/engine/raid.ts`: `draw()` picks the lift (1, 2, 3 or 5; never the same twice running; always lift 3 for somebody's first raid; `setup.from` for tests). `landing`, `crowded()` and `arriving()` keep it fair. All numbers stand at the top: `UNNOTICED`,
  `DOORSTEP`, `BACK_TO_NORMAL`, `TOO_CLOSE`.
- `CLEARING` and `ELSEWHERE` in `src/ai/director.ts`: groups whose place is too near the station get another one. `tooSoon` in `src/ai/company.ts`: the regulars of hotel, hall and town who live beside the station come home later.
- `Station.exit` in `level.json` now only tells which station is that of the very first raid and of the title. Whether a lift takes somebody home is up to the raid (`raid.lifts`), and so is the color of its rope on the map.

### Where things are: the cinema
- `src/world/cinema.ts`: what one can do in there. `src/world/film.ts`: the screen, the beam and the shadows in it. `src/world/reels.ts`: the three films, drawn while they run, so they cost no download. `src/ai/moviegoers.ts`: the audience.
- `tools/art/cinema*.py` build it, `world.sh` bakes its light three times: daylight, lamps, and the light of the screen, which the game mixes.
- `Warden.rapt`: somebody who watches the film notices next to nothing. `Warden.late`: somebody on the way out or back in, who has to be moved along even if nobody sees them.

### Checked
- **Arrival, by script:** before, three machines stood 6 to 12 m from the doors, and somebody who did nothing was dead after 7 to 42 seconds, 16 times out of 16. Now, from four lifts and at levels 1, 4 and 7, 33 of 36 were still alive after a minute, and
  the other three died after 45 seconds or later. That was before the first hits were made weaker. The test bot at level 2 took its first hit after 3 to 15 seconds before and after 13 to 267 now, and came home from 8 of 18 raids instead of 2 of 8.
- **All 12 pairs** of a lift to arrive with and a lift to go home with.
- **Cinema, by script:** 18 raids without an error, 10 of them begun in the cinema; 40 to 180 draw calls and 0.15 to 0.8 million triangles in there.
- **In the browser:** all four arrivals with their map, and every room of the cinema, at 728 × 656.
- **Not checked:** by ear, and on a real phone.

---

## Handoff #055: Rubber, honey, popcorn and hot rounds
- **Date:** 26 December 2026
- **What it is:** four kinds of rounds that do something besides hurting (ADR-062), in the shop, on the bench and in the valley. With this everything the owner asked for around the base is there.
- **What comes next:** see the roadmap: the big buildings of the town, beginning with the cinema.

### Where things are
- `src/combat/loads.ts`: what each kind does, with all its numbers at the top. How hard the bullets themselves hit: `AMMO_SPECS`; out of the Cloudburst: `CANISTERS`, both in `src/combat/ballistics.ts`.
- `src/combat/knacks.ts`: `load` is the trick of the rounds beside `now`, the trick of the gun. New for both: `wall()`, a bullet has met a wall.
- `src/fx/rounds.ts`: corn, honey and the bees (one instanced mesh for all swarms). `src/combat/tint.ts`: `dye`, which paints over somebody; it came out of `own/bodies.ts`.
- `src/ui/cartridges.ts`: the drawings of all eight kinds. They are SVG, so they cost no download.

### Good to know
- Honey, Heat Wave, Big Head and Small Business all set `Foe.slow`. Two of them on the same enemy do not add up: the last one to write it wins.
- The bees hum with the sound of the Live Wire, played nearly twice as fast.

### Checked
- **In the browser:** each kind fired at people and a machine, seen from the side and from behind the player; shop and bench at 728 × 656, 384 × 780 and 840 × 330.
- **By script:** 39 raids of the bot without an error: 25 with the carbine and each kind, 14 with other guns, among them two that belong to somebody. With the carbine, rubber and honey did about as much damage per raid as ball rounds, popcorn a little more. Hot ones did
  a third less and were made stronger after that; two more raids with them came close to ball rounds. Few raids each, so only a rough look.
- **Not checked:** by ear, and on a real phone.

---

## Handoff #054: Six cheap guns
- **Date:** 26 December 2026
- **What it is:** a pistol, a tin submachine gun, a shotgun with a magazine, a hunting rifle, a black rifle and a machine gun, for 350 to 2,400 tokens, common in the valley and with a recipe each from the first workbench on (ADR-061).
- **What comes next:** kinds of ammunition.

### Where things are
- `GUNS` in `src/combat/ballistics.ts` has their numbers. New there: `light`, how much faster one is on foot with a gun.
- `src/entities/guns.ts`: `PLAIN_GUNS` share the file `plain`. `fileOf(gun)` tells which file a gun's shapes lie in; until that is here, a gun of the old four stands in.
- Prices, jokes and how often they are found: `GEAR` and `FINDS` in `src/systems/armory.ts`. Who carries them: `gunOf` in `src/ai/rival.ts`.
- `SOUNDS_LIKE` in `src/audio/sound.ts`: which old recording a plain gun uses, and how high.
- The models: `tools/art/plain.py` (one minute of baking), then `tools/art/pack.mjs`.

### Checked
- **In the browser:** all six in the shop at 728 × 656, two of them at 384 × 780 and 840 × 330; in a raid at the hip, aimed, fired, reloaded and while running, with both hands where they belong.
- **By script:** 56 raids played by the bot, four or five with each gun, so only a rough look. Pistol, tin gun, black rifle and machine gun do about as much damage per raid as carbine and Vesper, the shotgun a quarter less than the
  Knocker. The hunting rifle did half as much as the Longhand and fires faster since then (75 instead of 58 a minute), which was not measured again; five of the seven or eight guns that lie about in the end are plain ones.
- **Not checked:** by ear. The sounds are the old recordings at another speed. Whether running 9 % faster with the pistol can be felt.

---

## Handoff #053: People who want things
- **Date:** 26 December 2026
- **What it is:** tasks. Three or four of the people in the base, or the dog, want something out of the valley: 42 requests, each with a note and a thank-you. They pay more than the shop does, or add a piece of
  gear, and every fifth favor everybody gives a present together. The plate BUILD is the BOARD now, with two sides: TASKS and BUILD.
- **What comes next:** plain cheap guns, then kinds of ammunition.

### Where things are
- `src/config/errands.ts`: who asks for what, from which level on, and what there is on top. `src/systems/errands.ts`: `askAround` (new wishes after each raid), `give`, `refuse`, `pays` (tokens and
  experience follow from what the things are worth), the present.
- `src/ui/pages/favors.ts`: the notes on the board, and `wish()`, the way there from the page of a trader or the dog. The rows are those of `plans.ts`, with `pays` instead of a price.
- `src/engine/camp.ts`: `VISITS` is whom the camera can look in the face: now Grandma, Lupe, Henk and Kit as well. HELP stands beside TALK for whoever wants something.

### Good to know
- Saved are only ids: `hideout.asks` (open), `asked` (the last 16, which do not come again soon) and `favors` (how many were done).
- What somebody asks for counts like a starred plan, without using up a star: marked in the valley, kept out of SELL ALL (`wishes` in `src/systems/stars.ts`).
- The one-time jobs of the traders (`CONTRACTS`) are something else and stay as they were.

### Checked
- **In the browser** at 728 × 656, 384 × 780 and 840 × 330 with touch: notes of everybody opened, things given, a wish sent away, the present, HELP beside Henk, and a raid with the way from its last page to the board.
- **By script:** 300 raids in a row: all 42 come up, nobody has two wishes at once, each can be paid with exactly what it asks for, broken saves load.
- **Not checked:** if the pay feels right to a real player.

---

## Handoff #052: Building, making and cooking with what comes home
- **Date:** 26 December 2026
- **What it is:** the second step of the base. Things from raids are good for more than selling: six parts of the house are built up with them (stash, workbench, sick bay, kennel, kitchen, radio), the
  workbench has 65 recipes, Grandma cooks one dish for the next raid, and up to four plans can be starred. What they still need carries a star in the valley and is not sold with the rest.
- **What comes next:** tasks (people who want certain things), then plain cheap guns, then kinds of ammunition.

### Where things are
- `src/config/works.ts`, `recipes.ts`, `meals.ts`: what there is, what it needs, and its jokes. A need is `[what, how many]`: the id of a find, or a whole category.
- `src/systems/needs.ts`: have I got it, take it, pay it. `stars.ts`: stars and what is put by. `works.ts`: what each step does (`stashRows`, `refillPrice`, `dig`, `boons`). `making.ts`: what a recipe gives.
- `src/ui/pages/plans.ts`: the row that opens, the same for all three. `works.ts`, `bench.ts`, `kitchen.ts` fill it; `town.ts` has the pages, `next()` is the way from a place to its next step.
- `src/engine/camp.ts`: `SIGHTS` is how the camera looks at a corner of the house, `hammer(part)` the dust and the noise, `furnish()` puts up what is built. The furniture itself: `furnish` in `tools/art/base.py`.
- `src/systems/saveGame.ts`: `comeHome()` is where the dog digs, Henk sweeps, the medicine is filled up and dinner is over.

### Good to know
- Built parts are in `hideout.built`, but the bench and the sick bay keep their old fields. Always ask `levelOf(p, part)`.
- Things on the floor are in `profile.stash` as well, in the rows below the shelves (`onFloor`). `normalizeGridItems` puts them there.
- What the house does in a raid are ordinary perks (`src/combat/perks.ts`), handed over as `RaidSetup.boons`.
- A plan can be opened from anywhere with `desk.plan(part)`.

### Checked
- **In the browser** at 728 × 656, 384 × 780 and 840 × 330 with touch and 1366 × 768 with a mouse: all six parts built from nothing to the end with their buttons, tabs of the bench, dinner, a full stash with things on the
  floor, then down with a dish of beans, given up, and home: the dog had dug, Henk had swept, the medicine was full.
- **By script:** all 65 recipes and all 15 steps can be paid with exactly what they ask for; every need exists and has a hint; made things cost 44 to 85 % of the shop; old and broken saves load.
- **Not checked:** how long it takes a real player to build it all, and the marks on things on the ground in the valley by eye.

---

## Handoff #051: A base to come home to
- **Date:** 26 December 2026
- **What it is:** the owner wants "a base of operations that has people to interact, and storage that can be expanded, workbenches", and loves dogs. This is the first of three steps: the old top
  station of the cableway, 68 metres above the valley, where one walks about. Odile sits at the radio, Bram stands behind his counter, Dr. Seva in the sick bay, Grandma by the fire, and the circus has the
  terrace. A dog follows wherever one goes: six breeds, a name of one's own, five tricks, a ball to throw, and it can be petted. The tab TOWN is called BASE now. All pages from before are still
  one tap away, on the door plates above, and each has its place in the house: whoever walks up to the bench, the stash, the wardrobe or the album opens it.
- **What comes next:** step 2: things to build with what comes home (stash, bench, sick bay, kennel, kitchen, radio), recipes, jobs, and plain cheap guns. Step 3: kinds of ammunition.

### Where things are
- `tools/art/base*.py` builds the house (`tools/art/world.sh`, place `base`), `public/assets/base/` is what comes out. `src/world/base.ts`: the finished house. `spot(name)` and `turn(name)` give a
  place and which way one looks there. `build(part, step)` puts up the furniture of a step: `kennel`, `bench`, `stash`, `med`, `kitchen`, `radio`. The models of all steps are there already.
- `src/engine/camp.ts`: life in the base: who stands where, what one can walk up to (`lay()`), what the buttons offer (`offers()`), the camera on each page (`aim()`).
- `src/engine/stroll.ts`: walking without a gun. `src/ai/hound.ts`: what the dog does. `src/entities/dog.ts`: how it moves. `src/config/dogs.ts`: breeds and names. `tools/art/dog.py`: the models.
- `src/ui/pages/town.ts`: the walk (`walk()`, `tick()`, `act()`), the page of the dog, the telescope, and the people as before.
- `src/engine/game.ts`: `look()` and `move()` decide whether a page plays in the base or in the lobby in front of the station (`src/engine/lobby.ts`). People are the same in both: `Lobby.lend()` and `gather()`.
- `src/controls/input.ts`: `setActive(on, roams)`. At home the mouse stays free, one drags to look about.

### Good to know
- **It comes after the title.** The files of the base (1.5 MB) and of one dog (0.2 MB) are fetched while the player is in the menus. Until then BASE looks as TOWN did.
- RAID, GEAR and the page after a raid still play in front of the station. Between there and the base the picture goes dark for a moment.
- A new thing to walk up to is one line in `lay()`, and a word in `Doable`.
- Above 48 metres neither grass nor stones are drawn, and all trees are the simple ones (`HIGH` in `src/world/plants.ts`): from the base one sees the whole valley at once.
- The dog is saved in `hideout.dog`. Whoever has none yet gets a St. Bernard called Fondue.
- Places in the model that wait for step 2: `kitchen`, `jobs`, `trophies`, `pegs`.

### Checked
- **In the browser** at 728 × 536, 728 × 656, 656 × 608, 384 × 780 and 840 × 330 with touch, and at 1366 × 768 with keyboard and mouse: walking with a real touch and with W, looking about, every
  page from the door plates, the telescope, petting, throwing and bringing back, all six dogs, Henk answers when he is spoken to, Esc leaves. Then down into a raid, given up, and back into the base.
- **How much is drawn:** looked at in four directions from seven places: at most 187 calls and 875,000 triangles. The script needs 0.4 ms for a picture on the test machine.
- **Not checked:** how fast it is on the real phone, and how the dogs sound to a person.

---

## Handoff #050: What the town left lying about
- **Date:** 25 December 2026
- **What it is:** fifteen new things to find in the town below the station, from popcorn that is still warm to the cup of the cheese rolling. Each has a small model of its own, a
  picture, a text and a hint. Grandma's album has two more pages for them: MAIN STREET (6,000 tokens, WINDOW SHOPPER) and THE LAST FESTIVAL (9,000 tokens, BIG CHEESE). Her
  microwave exists now, too. Whoever brings it home is thanked for it on the shopping list. In the same change: a letter that is torn up very fast tears the right copy, and the map in a raid can be read
  again now that the place is twice as long.
- **What comes next:** photographs of what one wears in the slots of MY GEAR. Nice to have here: Grandma's voice for the two pages (see below).

### Where things are
- `LOOT_TEMPLATES` in `src/types/game.ts`: names, sizes, worth and texts, at the end of the list. Which case holds what is up to `src/world/loot.ts`.
- `src/config/scrapbook.ts`: the pages, and in `WHERE` a hint for each thing. `Leaf.thanks` is what Grandma writes instead as soon as one certain thing is on the page. `DREAMS`,
  the list of things that did not exist yet, is gone.
- `tools/art/finds.py`: the models. `disc`, `round_ring` and `cheese` are new helpers for whoever builds something round. `finds_paper.py`: all that is written on them.
- `src/ui/icons.ts`: a sign for each of them until its picture is there.
- `src/ui/map/chart.ts`, `part()`: the map opens on the part of the place where the player is, at most twice as large as the whole. Two fingers or the wheel show the rest.
  `src/ui/map/paint.ts`: names of places that find no room are left out until one comes closer. The big buildings come first. Houses with floors are always written.

### Good to know
- **They belong to the town.** Without its lists in `src/world/loot.ts` (`AT_HOME.town`, `SURE`, `NOT_IN_BOXES`) they would lie in every case of the valley. If a case changes, look
  at its hint in `WHERE`.
- Grandma says nothing yet about the two pages and the microwave, her words only stand there. The lines would be called `street`, `festival` and `list-thanks`: add them to `ALBUM` in
  `src/config/lines.ts` and record them with `tools/audio/voices.py`, name `Album`. They are played as soon as they exist.
- The glow round a thing now ends before its picture does. It had been cut off at the edge of the cow bell.
- The marks of the album's pages share the height of the book (on the upright, folded phone its width) and get lower when there are more of them. Eight fit everywhere, down to 24 pixels on
  a screen of 840 × 330. Two or three more would need another way.
- `station_watch` is called Railway Watch. "Stationmaster's" did not fit on a sticker of the folded phone.
- The insides of the big buildings are still missing, so the hints speak of what stands outside: the microwave waits at the doors of the department store. When there is an inside, the hint moves in.

### Checked
- **What lies where:** the town's 31 cases filled 2,000 times with the game's own tables. Per raid: microwave, popcorn and left shoe always, hand 97 %, badge 94 %, watch and fork 93 %, clock 87 %,
  robot, bell and perfume 85 %, cheese 71 %, film reel 27 %. Ticket and cup come from the night train and the rolling cheese only. None of the fifteen turned up in 3,000 cases of the hotel and
  3,000 of the valley. All cases of the town together are worth about 55,900 tokens (hotel 58,700, power hall 51,300 by the same count).
- **The album** at 728 × 656, 656 × 608, 728 × 536, 384 × 780, 360 × 640, 840 × 330 and 823 × 390, and on a PC at 1366 × 768 and 900 × 700: no mark runs under the navigation, no name or hint is
  cut. Five faults were found and repaired there: marks taller than the book on the unfolded phone and beside THE NEIGHBORS, two on the low screen, a name that was too long, a dot on a number.
- **Pictures:** all 28 looked at, no glow is cut at an edge.
- **Tearing:** three taps in one breath tear the first copy, then the second, and then the yellow one stays.
- **The map** in a raid, in the valley and in the town, at 728 × 656, 384 × 780 and 840 × 330: no two names of places lie on each other. On the smallest screen the name of the machine hall
  still touches the signs of the lifts beside it.
- **The finished version** (`npm run build`, 728 × 656, by touch), together with the tricks of #049: from the title over stash and album, with a find from close up, down into a raid, to the map
  with a mark. No errors.
- **Not tried:** the real phone, and a raid in which somebody carries one of them home from the town.

## Handoff #049: All fifty have a trick
- **Date:** 25 December 2026
- **What it is:** the 22 guns that belong to somebody and had no trick yet (#042) have one now. They bring something along (a ghost bus, a judge's gavel, parcels from above, a wet floor, a cardboard
  bush, garden gnomes, sheep to count), change somebody (big head, wrong turn, all pink, snowman, holiday photo, wool, signs, very small), or bring company (power chords, a bass drop, a surprise
  party, ducks, machines that change sides, playing cards). Goran's borrows from thirteen others and never says which. What each of them does: `GAME_DEV_BIBLE.md` section 5. Why like this: ADR-057.
- **What comes next:** the owner wants plain guns, easy to find and cheap to make and to buy. After those come recipes and kinds of ammunition for the workbenches of the new base, which is
  built first, together with the world. Later: number 51, a present from Grandma for a full album (needs a `mine` line in `src/config/lines.ts`), and a film of the 22 tricks. This work
  rests at the moment.

### Where things are
- `src/combat/own/freight.ts`: what brings something along. `bodies.ts`: what changes somebody. `parties.ts`: what brings company, and `goran`. The numbers stand at the top of each file.
- `src/fx/tricks.ts`: wool, packing, water, chords, somebody turning pink. `ghost.ts`: the bus. `puddles.ts`: water on the floor. `snaps.ts`: the photographs, which are real ones of whoever was hit.
- `tools/art/tricks.py` makes `public/assets/guns/tricks.glb` (half a megabyte): gavel, parcel, sign, bush, gnomes, sheep. It is only fetched when somebody carries one of the eight guns in
  `PROPPED` (`src/config/ownguns.ts`).
- New tools in `Knacks`: `hang()` keeps a thing over somebody's head, `props.add()` draws one of the models for this frame, `borrow()` hands out another gun's trick.
- Switches that others may use too: `Foe.slow` and `Foe.might` (how fast somebody is and how hard they hit), `Foe.send()` (they have to go somewhere first), `Person.swell` (size of the
  head), `Rival.pitch` (their voice), `Player.screen` (how much of the player one sees) and `Stage.photograph()`.

### Good to know
- **A trick that changes somebody has to change them back itself**, also when they die, when the gun is put away, and when the raid ends.
- `props.add()` holds for one frame: only call it inside `update`.
- What sticks in somebody (umbrellas, rivets) uses `Grip` in `src/combat/trick.ts`. The bones of people are not in the scene: ask `person.frame(bone, out)`, which counts
  from the feet, and put `person.root.matrixWorld` in front of it.
- Whoever has shrunk stays as thick for bullets as before (`solids()` in `robots.ts`), or the trick would be a punishment.
- A machine that changes sides is a new one on the team `player`. Whatever shoots has to let that team pass. `spent` means that there is nothing to take off it.
- Words and photographs can be seen through walls. The sheet with the words is wiped when it is full: whoever keeps a word for long asks for it again with `comic.learn()`.

### Checked
- All 22 one by one, alone and with the buttons of the raid screen, in 728 × 656 and 840 × 330.
- 154 raids by the bot, 88 with the tricks and 66 with the same guns without: no errors, nothing impossible in health, shield or magazines. A shot does mostly 1 to 1.3 times what it does without
  the trick; Contempt of Court does 1.55 times as much.
- 36 more after the town (#048) had come, 32 of them with the 22 tricks: no errors. Small Business had done less than the same gun from the shop, because the bot missed whoever had shrunk. That is mended,
  and it is level with it now: what it really does is that the small ones hurt less.
- Changing guns in the middle of everything, with all fifty and with the fourteen from the shop. The finished website by touch.
- **Not checked:** the real phone, how loud and how bright all of it is there, and how strong it feels to a person.

## Handoff #048: A town below the station
- **Date:** 25 December 2026
- **What it is:** the valley is twice as long. Behind the station a wall drops six metres to the town of Stillwater, which was left in the middle of its 87th cheese
  festival: Main Street under the rope, a square with the largest fondue pot in the world, a canal, a railway, and lift 5 at the far end. 27 houses, five shops to
  walk into, a ruin, a courtyard with stairs to a roof, and the outsides of six big buildings. About 30 machines and rivals live there, most of whom have come for
  something else than the player. One can roll a one-ton cheese through it, shoot a church bell, make a cow play the drums, and stop a train that runs in its sleep.
  The cabin on the title now rides over all of it. Why like this: ADR-055 and ADR-056.
- **What comes next:** the insides of the big buildings, each with its own checkpoint. The cinema LUX first (machines watch a film, and stay peaceful as long as it runs), then the
  department store GALERIE STILLWATER with its Black Friday, then cheese works, railway station and church. Fifteen finds of the town are in the tables already
  (`AT_HOME.town` and `SURE` in `src/world/loot.ts`), and lie in the cases as soon as `LOOT_TEMPLATES` knows them.

### Where things are
- `tools/art/town_plan.py`: where everything lies. Streets, houses, bridges, shops, trees and the names on the map are lists there; the rest of the tools reads them.
- `tools/art/town.py` builds it out of `town_works.py` (wall, stairs, ramp, canal, railway), `town_houses.py` (houses out of a few numbers each), `town_rooms.py` (what one can walk into),
  `town_big.py` (the big buildings from outside), `town_square.py` (festival, lamps, cows, cars), `town_things.py` and `town_train.py` (pieces) and `town_signs.py` (60 signs).
  `town.py <textures> <work> preview.jpg <camera>…` gives quick looks.
- `tools/art/world.sh`: `shapes:town`, `rough:town`, `fine:town`, `put:town`. The town is a house without a roof for these tools (`OPEN` in `light.py`): it has its own model, its own furniture and
  its own light, and stands in the light of the valley.
- `src/world/town.ts` (`Town`): what is on in town during a raid. `train.ts` (`NightTrain`), `rolling.ts` (`CheeseRoll`), `bell.ts` (`Bell`), `band.ts` (`Band`). `crush.ts` (`Crush`): whatever is heavy and
  rolls, for train and wheel: who is hit, who is pushed aside, who is flat.
- `src/ai/townsfolk.ts` (`Townsfolk`): who lives there and what they are busy with. `src/ai/company.ts` (`Company`) is the part it shares with the hotel and the hall: they come in one after the
  other, out of sight, when the player gets near, and mind their own business until somebody disturbs them.
- `src/engine/player.ts`, `shade()`: how much of the picture lies in shade, for the eyes. `src/ai/nav.ts`, `squeeze()`: ways up narrow stairs.

### Good to know
- **Heights:** the street lies at y = -6 (`ground.TOWN`), the bed of the canal at -9, the ground ends at z = 240. The valley above has not moved.
- **Everything goes back** when a raid ends or begins: whoever moves a loose piece or switches a solid off has to put it back in `dispose()`. `boxes` that belong to the level are never released.
- **Loose pieces** (`d.loose` in the tools, `House.loose` in the game) get a mesh of their own as soon as the furniture has loaded: the four parts of the train, its doors, the wheel, its wedge, the bell, the
  drummer, the wheel of the mill. The small cars are pieces of the kit, so that something can roll over them; bus and lorry are part of the shell.
- **Machines that watch something** use `watch(at, keen)`: they stand and look there, and see little else. `Townsfolk` tells the queue when somebody stands in front of it.
- **Ways:** the squares of the ways are a metre wide with their middle at the half, and need .38 m on each side. Flights of stairs may not climb more than .7 m on a metre.
- **The big ones** cannot get everywhere: a Bulwark does not fit through the arches and the narrow streets. That is meant to be a way to get rid of one.
- **Train and player:** it brakes for nobody. Whoever stands in its way is thrown aside with up to 150 damage, of which shield and vest take their share, and nobody in good health is dead at once.
- The raid map draws the town by itself. `LANDMARKS` in the plan are the names on roofs of buildings that nobody gets into yet.

### Checked
- **Walking:** 269,961 spots of the town on a quarter metre grid. 269,861 can be reached on foot, there is no trap, and the player gets to all 31 cases. The machines' ways lead to all 31 as well, and to all in
  hotel (31) and hall (26).
- **Raids with a bot:** 24 in the town (rank 1: 5 of 5 of the last series got home after about six minutes with 17 to 21 cases opened; rank 3: 3 of 5), 3 each in hotel and hall. No errors, nobody under the ground.
  Three raids in a row start alike: everything is back in its place.
- **Who lives there:** 27 machines and rivals at rank 1, 30 at rank 3, 33 at rank 5, counted. The queue, the fans before the stage and the sleeper by the pot stay peaceful until they are disturbed.
- **Train:** flattens a Skitter, a Mauler and a Bulwark; rivals jump aside or fly; stops 23 seconds after the lever, opens its doors, its luggage opens, and it takes the player home. **Wheel:** down the ramp, over a parked
  car and two machines, into the mill, and leaves the FIRST PRIZE behind. **Bell and band:** stun and dance, and end again.
- With the final light and the other threads' work: six more raids from the station (rank 1 and 3), all of which found their way down into the town; five got home. Draw calls 141 to 222, up to 860,000 triangles
  (1,010,000 at the worst place). 26.4 MB up to the title, 41.1 MB in a raid.
- **Not checked:** the real phone (speed, heat, brightness), how anything sounds to a person, milk that leaks from the wagon, and machines inside a car of the train.

## Handoff #047: In somebody else's clothes
- **Date:** 25 December 2026
- **What it is:** whoever was caught at their hobby (#035, #043) leaves the player their clothes. CLOTHES, the first slot under ON YOU in MY GEAR, is a closet with all of them:
  coat, trousers, shoes and hat, and the paint and dirt on the face. Body, face, hair and beard stay the lifter's own, and armor and backpack go over it. In the valley, rivals
  who mean harm take the player for the owner of those clothes: they let the player come near, wave, say hello, and then look twice. Why like this: ADR-054.
- **What comes next:** nothing has to. Nice would be: Odile, Bram, Dr. Seva and the circus have a word to say about new clothes, and the lifter's own clothes in other colours.

### Where things are
- `src/ui/pages/closet.ts`: the closet. `CLOTHES` in `src/config/neighbors.ts`: what each outfit is called, and a line about it. On the page The Neighbors, whoever was caught
  has a button WEAR IT, or GIVE BACK.
- `hideout.outfit` in the save is the name of the owner. Without it the lifter wears their own. `repair()` takes away what nobody has earned.
- `src/entities/look.ts`: `yourLook(armorClass, as)`. `borrow()` puts the owner's clothes on the lifter, `tuck()` leaves out hair and beard where a hood of wool or a cloth
  before the face has no room for them. `Outfit.as` says whose clothes somebody wears.
- `src/entities/wardrobe.ts`: what is strapped to the thighs disappears under a coat or a robe (`strapped`, `hemOf`), and trousers stay tight where shin guards are (`guards`).
- `src/ai/mixup.ts`: `Mixup`, one for every squad, and `wave()`. `Foe.mistakes()` asks it before a fight begins. `Arena.guise` is the owner of the player's clothes,
  `Arena.mistaken()` tells the raid screen.
- `src/config/lines.ts`: four new moments for each of the 48. `wear`: the player puts on their clothes at home. `twin`: they meet the player in their own clothes. `fooled`: they take the
  player for a friend. `wise`: they have looked twice.

### Good to know
- **Other clothes are another person.** `Lobby.clad()` builds a new `Person` when `outfit.as` changes. `wear()` is only for armor and backpacks.
- **The mix-up works once with every squad.** Seen from 27 m on, they believe it for as long as nothing happens. Nearer than that they need 12 seconds, and once somebody has said hello (17 m) 1.8
  seconds after the last word. While nobody sees the player, no time passes. Numbers: top of `mixup.ts`.
- It never happens when the owner stands among them, when one of them wants their gun back (#039), after a shot, and with the hotel's staff. A wave of the player's own
  (T, or the button) makes friends in six of ten cases while they believe it.
- In half of the raids the owner comes down as well, to see who has their clothes.
- **A new rival** needs a line in `CLOTHES`, the four moments, and a look from all sides at how their clothes sit on the lifter: in `/dev/lab.html`, `new lab.Person(lab.yourLook(2, 'Haru'))`, with a
  heavy vest and a large backpack.
- **Sounds that are not words** ("Shhh", "Mm", "Mwah") were spelled out letter by letter by the voices. `NOISES` in `tools/audio/voices.py` says how they are spoken, and
  `shush()` makes a real "shh" out of each voice's own. Another one without a vowel needs an entry there.
- The voices grew by a fifth, 23 KB for everybody one meets.

### Checked
- All 48 outfits from the front and from behind, with and without heavy armor and backpacks. The closet, the slot and the buttons in the album on both screens of the phone and on a
  computer, by touch.
- 48 changes of clothes in a row: the graphics memory does not grow. Home alive, home without the gear, the way down and the first steps in borrowed clothes. The lifter costs as much to draw as before.
- Eleven scenes with squads, near and far: greeting and second look, a shot at somebody who believes it, a truce, friends, the owner among them, the owner of a gun, out of sight for a while.
- What the raid screen shows of it, in 728 × 656, 360 × 840 and 840 × 360. The 192 new lines and the mended ones with a speech recognizer.
- **Not checked:** the real phone, how it sounds to a person, and whether the seconds of being believed are too many or too few.

## Handoff #046: Films, balloons and a torn bill, to listen to
- **Date:** 25 December 2026
- **What it is:** fifteen sounds that other parts of the game asked for: eleven for the cinema of Stillwater, three for the guns there is only one of (`inflate`, `pfft`, `baa`),
  and `rip` for the letters with the bill (#045). All of them are free recordings or played by us, note by note. What they are, how long and where their cuts can fall: `docs/SOUND.md`.
- **What comes next:** the second part of the valley that answers back: see the plan at the end. Then the vehicles and the new pieces of the town. This work rests at the moment.

### Good to know
- **Long pieces that are only heard in one place** lie in `rounds.ogg` and are unpacked when somebody comes near (`ROUNDS` in `mix.py`, `unroll()` in `sound.ts`). For whoever calls
  `sound.loop('muzak')` nothing changes. A loop out of earshot rests, and goes on later where it would be by then: `sound.loop('film-love', 0)` stays with its pictures whatever happens.
- **Lengths:** `projector` 3.00 s, `film-love` 28.08 s (a bar is 1.755 s), `film-horror` 16.00 s (a chord every 2 s, the monster at 12.0 s), `film-slides` 16.00 s (a new picture at 0, 4, 8 and
  12 s), `popcorn` 4.00 s.
- `film-tears` silences the raid's band for 2.4 seconds: for a moment one hears nothing but the strip slapping round. That is the time for everybody to turn round slowly.
- The band also steps back for films, the polka, the disco, the lift and the music box, the nearer the more.
- An old sound that now stands at another place in `sounds.ogg` is packed anew and so no longer the same to the last bit, but it is the same recording.

### Checked
- The love story in a raid in the real game, recorded and compared with the piece itself: it starts, rests out of earshot, and goes on at the right place, 8 thousandths of a second off.
- Every new sound with the recogniser, every old one against its version of before. No sound that was there is missing.
- **Not checked:** the real phone, and what it sounds like to a person.

### The second part: planned, not begun
- **For all of it:** `Effects.watchers` (`shot(from, to)`, `blast(at, size)`, so far only for `src/world/rotor.ts`) tells what flies by. Give `shot` a third value, above 0 for the player's
  bullets, and pass over a second shot with the same `to` within 0.05 seconds, because `impact()` tells it again. `Furniture` should hand out its `Host` and a `charge(house, kind, at)`.
  Small new things (a bird, a fish) go into `SHAPES` (`shapes.ts`), `FALL` and `HOUSEHOLD` (`stuff.ts`).
- **Trees that fall** (`src/fx/woods.ts`): `valley.data.trees` has rows `[kind, x, y, z, size, yaw, sun, open]`; numbers 0 to 31 stand where one can walk. Their trunks are cylinders from `valley.ts`:
  `solids.cylinder(x, z, r)` finds one, `moveCylinder(i, y)` sinks it. At size 1 a pine is 8.8 m high (crown from 5.7 m, 4.2 m to each side), a cypress 9.6 m and 1.1 m. `plants.ts` draws them as
  instances and needs a small method that hides or moves one. The fall is the one of the lamp posts (`street.ts`), with the crown pressed flat, needles, dust, and damage along the trunk. Birds fly up first,
  and one of them drops something. In the cold the snow comes down with it; in a storm lightning may strike one, which burns and falls. Bill: "Pine tree, 80 years old".
- **The dam leaks** (`src/fx/waters.ts`): its face is z = -(70.8 + 0.3786 y) for y from -0.7 to 20.6 and |x| from 17.5 to 86, with the spillway in the middle, and the lake stands at y 20.3. At most eight
  jets, stronger the lower they are, and after 16 to 26 seconds a cork and a sticking plaster, which stay. A calm voice asks for maintenance, then advises guests to learn to swim, then says it was chewing gum.
- **The pool:** 52 by 13.4 m around (0, -0.72, -65.6). Shots splash on the surface instead of making dust on the ground below it. A blast throws up a column of water, rain, and flopping fish.
- **The supply pod takes off once more:** a cylinder at (10, -1.64, -30), 1.35 m wide to each side and 2.9 m high, from `pod()` in `tools/art/level.py`. It needs an entry `pod` in `SORTS`, and its lettering has to be hidden
  when it leaves; the crate beside it stays. "I already crashed. What more do you want?" Countdown, up 55 m, a cough, a parachute too late, and home into its own crater.
- **Recordings that fit** are all in npm `@storytype/sounds-earshot`: `tree-fall`, `twigs-snap`, `crow-caw`, `geese-honk`, `hose-spray`, `splash-*`, `cork-pop`, `rocket-launch`, `hit-slap`, `countdown-*`.
- **The town's own vehicles** are part of its shell. `Yard` then has to look for them there at given places: five or six cars, a bus and a lorry, listed by the world thread.

## Handoff #045: You have got mail
- **Date:** 25 December 2026
- **What it is:** whoever had something broken in a raid writes a letter afterwards. The envelopes lie on the page after a raid, with the sum in their window. Inside is a real
  bill on paper: what is gone and what each piece cost, what is still open from before, a remark by hand about the dearest thing, a stamp. TEAR IT UP tears it in two, and there is
  a pink copy under it, and a yellow one under that. It never costs anything. Why like this: ADR-053. In the same change, what people say in a raid and the points for a
  hit no longer lie on top of each other.
- **What comes next:** fifteen new things to find in the town below the station, with two more pages in the album. Then photographs of what one wears in the slots of MY GEAR.
  Nice to have for the letters: a voice for the town, and paper that sounds like paper (see below).

### Where things are
- `src/config/mail.ts`: everything they write. `SENDERS` has the letterhead, headings, first sentences, small print, stamps and the voice of each sender, `REMARKS` what stands
  there by hand, by the beginning of the name of a thing in `src/fx/bill.ts`, and `REMARK` what fits everything.
- `src/systems/mail.ts`: `post()` makes the letters out of `summary.bill` and adds to what is owed (`hideout.owed`: for each sender how many letters there were, and the sum).
- `src/ui/mail.ts` and `mail.css`: the envelope, and `Letters`, which lies over the menus. Whatever opens a letter calls `desk.letter(mail, done)`.
- `tools/art/letters_mail.py`: the two fonts, cut down.
- Raid screen: `Overlay.voices()` in `src/ui/raid/overlay.ts` puts what is said into one block at the bottom of the picture and gives back where that begins; `Cards.above()` in
  `cards.ts` moves the points for a hit above it, and leaves out the oldest if there is no room. `gap()` and `room()` in `src/ui/raidHud.ts` measure what the buttons leave free. In the
  low wide picture of the closed phone the points stand beside the aim instead.

### Good to know
- **A new house** (`house` in a `Charge`) without a sender of its own is written to by the town. A sender of its own needs one entry in `SENDERS`, and a colour in `mail.css`.
- **A new name for a thing** in `bill.ts`: look whether a remark in `REMARKS` began with the old one. It falls back to a general remark, so nothing breaks.
- The letters are played with sounds that were there already. If a recording of paper being torn is ever added under the name `rip`, it is played at once.
- The Concierge reads his own letters aloud, with lines that he has from the hotel. Power company and town are silent.
- Six things stand on the list one by one, four on a small screen. The rest is one line that unfolds the list.
- Esc closes a letter, Enter tears it up. As long as one lies there, no key reaches the page behind it.

### Checked
- By real taps in 728 × 656, 728 × 536, 384 × 780 and 840 × 330, with keys in 1366 × 768 and 1920 × 1080: one to three envelopes, short and long lists, the first letter and the
  twentieth, all copies torn. In 360 × 640 the paper can be scrolled by 7 pixels.
- A whole raid by touch in which real furniture was broken, up to its bill. All menus by touch, a raid that is won and one that is lost, and a whole raid with keys and mouse.
- Spoken lines and points with up to three people talking, on seven sizes, with the buttons on either side.
- An old save without debts, and one with nonsense in them.
- **Not checked:** the real phone, and how it sounds.

## Handoff #044: The valley answers back
- **Date:** 25 December 2026
- **What it is:** what stands about outdoors can be shot and blown up, like the furniture indoors (#023, #037): three cars, two lorries, the bus of line 42, eight lamp
  posts, six solar panels, 14 large crates, eight barrels and three braziers. The vehicles sound an alarm that lures enemies, talk, burn, blow up, land again
  and have a last word. Eight sounds for the town of Stillwater come along, and are silent until it opens. Why like this: ADR-052.
- **What comes next:** the crashed supply pod takes off once more, the dam leaks where it is shot, a blast in the pool throws up a column of water, birds fly out of
  trees. Then the town: its eight vehicles are part of its shell, and its new pieces need lines in `PARTS`, `ENDS` and `PRICES` (#037).

### Where things are
- `src/fx/yard.ts` (`Yard`): finds these things in the valley's one large model, by the size of their solid boxes and posts (`SORTS`), and takes one out of it when it is
  hit first. To the furniture it is a house like the hotel (`Home` in `wrecks.ts`), called `valley`.
- `src/fx/traffic.ts` (`Traffic`): cars, lorries and the bus. `MODELS` has everything that is different from one to the next: where its wheels are, its signal, what it says, how
  many seconds pass between the fire and the bang, how far that reaches.
- `src/fx/street.ts` (`Street`): lamp posts that come down, solar panels that go off.
- `src/fx/speaker.ts` (`Speaker`): a thing that says something, so that the raid screen can write its words above it.
- `src/fx/furniture.ts`: the new answers `shell` and `sun`. `src/fx/ruins.ts`: three new ways to end, `motor`, `timber` and `short`. `src/fx/bill.ts`: what it costs.
- `tools/audio/mix.py`: `traffic()`, `town()` and `polka()`. `tools/audio/machines.py` speaks the fifteen lines.

### Good to know
- **One more car in the level** works at once, wherever it stands and however it is turned. Another kind of car needs a line in `SORTS` (its box as in `tools/art/build.py`), `ENDS`,
  `PARTS`, `PRICES` and `MODELS`.
- Nothing is copied before the first bullet. Then the thing gets a mesh of its own on the valley's material: one more draw call for each thing that was hit.
- The bill (`summary.bill`) has a new house, `valley`. Whoever draws it needs a name for that.
- `Host.say()` and `Host.speak()` give back what ends the sound early: the bang interrupts the lorry in the middle of its sentence.
- `Effects.update()` moves the furniture before it draws flames. `fx.fire()` lasts for one picture only, so whoever burns has to ask for it before that.
- `Wrecks.refit()` measures what is left of a wreck anew, after its wheels have come off. Without that it hangs in the air on the box it once had.
- What things say belongs into `SPOKEN` in `src/audio/sound.ts` (first part of the name, metres).
- The names of the sounds for the town: `train-rolls`, `level-crossing`, `wheel-rolls` and `polka` go round and round (`sound.loop()`), `train-brakes`, `cow`, `church-bell` and `squash` are
  played once. The polka has 120 beats a minute.

### Checked
- Every kind of thing in pictures, from the first bullet to the last smoke: cars that land on their belly and on their roof, the lorry whose cab comes off, the bus.
- Eleven raids by the bot in all three weathers, most of them two in a row in the same valley, while it shot at everything it came by: no errors, and everything stood there again in the
  second raid. All of it takes 0.02 to 0.05 ms of a picture on average here, and once about 8 ms when the bus is hit first.
- Every new sound with a recogniser that says what it hears. The old ones are the same as before, to the last bit.
- The finished website and the finished page by touch, up to the middle of a raid.
- **Not checked:** the real phone, what all of it sounds like to a person, and whether three to five seconds are enough to run away.

## Handoff #043: The Neighbors
- **Date:** 25 December 2026
- **What it is:** the last page of Grandma's album has a place for each of the 48 rivals. Whoever was never met is a dark outline with a hint. Whoever
  was met shows the face, and whoever was caught at their hobby (#035) shows that as well. A tap on one of them, and they come out of a little cloud in
  front of the station, beside the page: a shadow with crossed arms, somebody with a gun who says hello, or somebody at their hobby who jumps up when the
  player taps them. Grandma has a remark about everybody who was caught. She also reads aloud what she wrote on the other pages, once each.
  Why like this: ADR-051.
- **What comes next:** nothing has to. Nice would be: more than one remark about each of them, or a nod from Grandma, who juggles in the background while her
  voice speaks.

### Where things are
- `src/config/neighbors.ts`: the page itself, its prize, and a hint for each of the 48 (`HINTS`).
- `src/ui/pages/neighbors.ts`: the chapter of the album, and `newcomers()`, the strip on the page after a raid that says who has a new picture.
- `src/engine/guest.ts`: whoever stands beside the page (`Guest`). `call()` dresses somebody bit by bit, 5 ms in every picture, so that nothing stops.
  `poke()` is the finger. `src/engine/lobby.ts` has the place for them (`GUEST`) and a view of its own, `guest`, which looks from as far away as they need room.
- `tools/art/neighbors.mjs`: photographs everybody. Its two files are `public/assets/people/neighbors.webp` (96 pictures, 0.8 MB, fetched when the page is
  opened for the first time) and `src/config/neighbors.json` (which colour lies behind them, from which side one sees best what they do, and how much room that takes).
- `src/systems/scrapbook.ts`: `has()` counts whoever was caught, `pinUp()` marks somebody as new.
- `src/ui/pages/scrapbook.ts`: a `Chapter` can do three more things. `says()` is what stands in her handwriting instead of the note of the page, `note()` is a
  label below whoever stands beside the paper, and `enter()` may give back a line that she says to that. `say()` speaks it.

### Good to know
- **Somebody has new clothes, another hobby, or is new:** run `tools/art/neighbors.mjs` again, with their names behind it. Two minutes for all.
- Words may only begin when the page is there: the camera moves then, and that hushes everybody. `say()` waits 0.6 s for it.
- Her advice about somebody who was not caught yet is spoken only the first time. Written it is always there.
- Whoever has lost their own gun to the player stands there without it.
- A guest is one more person in the picture of the town: 91 to 156 draw calls and up to 640,000 triangles with the whole circus behind them.
- Those the player never met are black all over (`SHADOW`), whatever the light. Only that they are there is given away.
- The paper is narrow beside a guest, and the tabs are only signs on both screens of the phone.

### Checked
- All 48 beside the page, one after the other, and looked at. No errors.
- Being caught by a tap: stare, fright, the line, and beginning again. A shadow and somebody who was only met.
- The page in 728 × 656, 360 × 840, 840 × 330 and 1280 × 720: new people being stuck in, the full page, the prize and the stamp.
- From a raid to the page of whoever was caught there, with one and with five new people. In and out of the page while somebody comes, and while somebody is
  being caught: nobody stays behind, and the graphics memory does not grow the second time.
- **Not checked:** how it sounds, and speed on the phone.

## Handoff #042: Tricks for the guns there is only one of
- **Date:** 25 December 2026
- **What it is:** 28 of the fifty guns that belong to somebody (#034, #038) do something now that no other gun does, and say so in comic words over whoever
  is hit. What each of them does: `GAME_DEV_BIBLE.md` section 5. Why like this: ADR-050. They play the recordings of #040.
- **What comes next:** the other 22: Osk, Ludo, Petra, Rike, Vik, Zuri, Noor, Yun, Greta, Dalia, Suri, Imani, Mei, Carla, Ngozi, Runa, Vesna, Goran, Mato, Ulf,
  Dario and Femi. Those need things and people of their own: a bus, a judge's hammer, gnomes. The sounds for them exist and are silent so far. After that a gun
  from Grandma for a full album (#041), which needs a `mine` line in `src/config/lines.ts`.

### Where things are
- In the code such a trick is a *knack*. `src/combat/knack.ts`: what one can do (`aim` before a hit counts, `hit` after it, `killed`, `fired`, `loaded`, `free`,
  `update`, a `gauge` round the aim, a `sign` beside the health).
- `src/combat/own/`: the tricks. `scores.ts` counts something, `bills.ts` has to do with money and luggage, `moods.ts` looks after its owner, `grudges.ts` has it
  in for others. The numbers stand at the top of each file.
- `src/combat/knacks.ts` (`Knacks`, `raid.knacks`): calls the one that belongs to the gun in the hands, and lends all of them the same tools: `over()` writes over
  somebody's head, `badge()` keeps something there, `gun()` writes beside the gun, `deal()`, `shove()`, `trip()`, `pay()`, `heal()`, `guard()`, `near()`, `after()`.
- `src/fx/comic.ts` (`Comic`): the words themselves. All of them are written onto one sheet when a gun is taken into the hands, and drawn in one go.
- `src/config/ownguns.ts`: `line` is what the card says about the trick.

### Good to know
- **A new trick:** a line in one of the lists in `src/combat/own/` under the owner's id, its words in `cuts`, a `line` in `LIST`. Nothing else has to know about it.
- `killed` comes before the `hit` of the same shot. Whatever `hit` writes then wipes out the word for the kill, so most tricks do nothing in `hit` when `killed` is set.
- Only what comes straight out of the gun counts (`Damage.gun`). What a trick does itself must not set it, or it calls itself.
- All pellets of one shot arrive in `hit` as one blow. `aim` is asked for each of them.
- A knack lives as long as the raid and goes on when another gun is out: whoever is in the slow cooker stays in there.
- Letters: A to Z, figures and ` !?+-%.,:'&/`. `|` begins a new line. Long words belong in two lines, or they lie under the buttons on the cover screen.
- Words go up in a pile over a head, stay below the compass, step aside when there is no room, and make way when their owner begins to talk.
- `dev/raid.ts` can put any gun into the hands: a loadout with `own: 'mara'`.

### Checked
- Every trick by itself, shot by shot, with the damage of each hit. The special cases: machines, giants, shields, empty magazines, a full backpack, somebody who dies
  in the middle of it.
- 84 raids by the bot, 56 with the tricks and 28 with the same guns without: no errors, nothing impossible in health, shield or magazines. A shot does between 1 and 1.9 times what
  it does without the trick, mostly 1.1 to 1.4. The bot is patient and stands still a lot, so Inner Peace and Monologue look stronger with it than they are.
- Changing guns in the middle of everything, with all fifty and with the fourteen from the shop.
- The words of all 28 in 728 × 656 and 840 × 330, also while somebody is talking. The finished website by touch: a gun taken off somebody, used, changed, brought home.
- **Not checked:** the real phone, how loud and how bright all of it is there, and how strong it feels to a person.

## Handoff #041: Grandma's album
- **Date:** 25 December 2026
- **What it is:** an album of everything one has ever carried home, as a second view of the stash (STASH | ALBUM). Five pages with a sticker for each
  thing, a dark shape with a hint for what one never had, and a prize for each full page. Things can be looked at from close up. In a raid, whatever is
  not in the album yet is NEW. In the code the album is called *scrapbook*, because `album.ts` is the page of the fifty guns. Why like this: ADR-049.
- **What comes next:** a page for everybody one has met. The frame for it is there, see below, and so is Grandma's voice for all of it (#039).

### Where things are
- `src/config/scrapbook.ts`: the pages (`PAGES`) with Grandma's words, prizes and names, a hint for each thing (`WHERE`), and what the game does not have
  yet but the album has a place for (`DREAMS`: the microwave).
- `src/systems/scrapbook.ts`: what is in it. `stick()` puts things in when they come home (`comeHome()` calls it), `has()` says whether a place is
  filled, `takePrize()` pays, `titleOf()` is the name a full page gives. Saved as `hideout.scrapbook`. A save without one begins with what lies in the stash.
- `src/ui/pages/scrapbook.ts`: the book, its tabs and its pages. A page is a `Chapter`: what it collects, what a tap does, and, if it likes, who stands
  beside it. `closeUp()` and `showAll()` make the large view of things.
- `src/ui/closeup.ts`: the large view itself, for anything that has a picture: `d.look(list, at)` in the menus.
- `src/ui/finds.ts`: `sharp(id)` fetches the large picture. They lie on one sheet per page, `public/assets/finds/<page>.webp`, 0.5 MB each, and nobody
  loads one before looking at a thing of that page.
- `collector()` in `src/ui/finds.ts`: who says what is new. The game sets it, `isNew(item)` asks it, and `NEW` in `src/ui/parts.ts` is the tag.

### Good to know
- **A new thing** needs its id on a page in `PAGES` and a hint in `WHERE`. Without them it stands on a last page, ODDS AND ENDS, and nothing breaks.
- **Its pictures**, small and large: photograph it with `finds.py`, once with and once without `LARGE=1`, each into a folder of its own, then `finds.py atlas`
  and `finds.py scrapbook`. Both take everything else from the sheets there are, so nobody has to photograph the rest again. Without a large picture the
  small one is shown larger.
- **The microwave** is a dark shape until it exists. Model and pictures are done. It only needs a line in `LOOT_TEMPLATES` (id `microwave`, 2 × 2), a
  place in `src/world/loot.ts` and a hint.
- **Another kind of page** (people, say): a leaf in `BOOK`, a `Chapter` in `OTHERS`, and `has()` and `scrapbookOf(p).fresh` have to know its ids. With
  `view()` the paper is narrow and somebody can stand beside it.
- The save in the cloud takes 8,000 characters for the whole hideout. The album needs about 1,000 of them when it is full.
- In somebody's very first raid nothing is marked as new, because everything is.
- The handwriting is Caveat, cut down to plain English letters and a few signs (`docs/ART.md` says which). Any other letter needs a new cut.

### Checked
- By touch in 728 × 656, 384 × 780 and 840 × 330: turning pages by tab and by swipe, looking at things from close up and going on, taking a prize, the
  name on the page RAID, and the way from a raid to the page of the best new thing.
- With keys and mouse on a PC: Q and E turn the pages of the menus, the arrows turn the album, Esc goes back one step, and no key reaches the page behind.
- Looked at in 728 × 536 and 360 × 640 as well, and on a PC from 900 × 700 to 2560 × 1080.
- One whole raid with real keys and a real mouse, one won and one lost by touch, and the finished website as well as the copy for the private page.
- Found on the way: when the phone runs out of memory, the message about it lay over the letters of the title on the cover screen. Repaired in `index.html`.
- **Not checked:** the real phone, Firefox and Safari. Whether the hints help is a guess.

## Handoff #040: Everything that exists is a recording now
- **Date:** 25 December 2026
- **What it is:** 35 new sounds. Eighteen for the tricks of the guns there is only one of (#038), six lines of a navigation system for the one that turns
  people round, two for the generator on the crane, and nine odd parts and household guns that were computed until now. The game computes only
  what nobody can record: 13 signals and beeps.
- **What comes next:** the tricks themselves (weapons). Nobody plays the 24 new names yet. The nine recordings made for `household()` are still
  outside the repository (#020). When they come, compare them with `found()` and keep the better ones.

### Where things are
- `tools/audio/mix.py`: `rotor()`, `ownguns()`, `found()`. `tools/audio/gps.py` speaks the navigation system's lines.
- `src/audio/sound.ts`: how far each of them carries (`REACH`), and for which ones the music steps back (`DUCK`).
- `src/audio/householdClips.ts` and `oddClips.ts` are gone.
- `src/world/rotor.ts` plays `sling-snaps` and `rotor-falls` instead of three borrowed sounds.

### The new names, and when something happens in them
| Name | Seconds | |
| :--- | ---: | :--- |
| `till`, `card`, `like` | 1.2, 0.3, 0.2 | a cash register opens; a playing card slaps down; a little plop of approval |
| `drum`, `gavel` | 0.9, 1.5 | one beat of a big drum; a judge's hammer |
| `again` | 0.4 | the last blow played backwards: it swells, and hits at the very end |
| `shush`, `snore` | 0.6 to 0.9, 1.8 | |
| `boing`, `shrink`, `bowl` | 0.9, 0.5, 4.2 | a spring; somebody gets smaller; a singing bowl |
| `stamp`, `shutter` | 0.4, 0.6 | a rubber stamp, down after 0.09; an old camera with its bulb |
| `chord-1`, `chord-2`, `chord-3` | 0.6, 0.8, 1.8 | a guitar that gets angrier; the last one bends its neck |
| `drop` | 1.6 | a breath in, the bass drops after 0.35, a clap after 0.95 |
| `bus` | 2.3 | a night bus that does not stop: horn after 0.3, closest after 1.0 |
| `gps-1` to `gps-6` | 1.1 to 2.0 | "Recalculating.", "Make a U-turn when possible.", "You have arrived. Just not here.", "Please turn around. And keep going.", "Your destination is behind you.", "Wrong way. Again." |

### Checked
- After the mix all 189 sounds from before are the same, bit for bit, and so are the 154 lines. `sounds.ogg` has grown by 447 KB, to 2.8 MB, and what the game keeps
  unpacked by about 20 MB, to 97 MB.
- YAMNet, at the same loudness for each: rooster 0.93 to 0.97, singing bowl 0.86, bell of the alarm 0.92, snore 0.64, foghorn 0.45 to 0.49, gull (bird) 0.59 to 0.74, boing up to
  0.50, cash register 0.41, camera 0.41. It hears a bus as a vehicle (0.43) and the guitar as heavy metal (0.13).
- Not checked: how any of it sounds to a person.

---

## Handoff #039: They want their guns back
- **Date:** 25 December 2026
- **What it is:** whoever walks about with somebody's own gun (#038) meets the owner. They are always on the next lift, the raid begins with
  "Vik is down here, and wants FAMILY TIES back.", and when they see it they say so, each in their own words. Nobody is peaceful any more then. After a
  minute they come looking for the player. The game also remembers now who was ever caught at their hobby (#035), and what at.
- **What comes next:** a page for them in Grandma's album. Her voice for it is recorded already.

### Where things are
- `src/config/lines.ts`: `mine` is what each of the 50 says when they see their gun, `deed` is what they were at when they were caught
  ("riding a stick horse"), written so that it fits behind a name and a comma. `ALBUM` holds what Grandma says about the pages of her album and
  about each of the 48.
- `src/ai/chatter.ts`: `say()` makes `mine` out of `meet` for whoever is owed a gun, and `fight` out of it the second time. `Ties` is what the talk has to
  know about the player and everybody.
- `src/engine/raid.ts`: `owes(name)` looks at both guns the player carries, `busted(who)` counts whoever is caught.
- `src/ai/rival.ts`: `HUNT` says after how many seconds they come, and how near. `claim()` is the end of peace with somebody who meant no harm.
- `src/engine/game.ts`: `deploy()` puts the owner to the front of the line. `hideout.caught` holds the names, beside `met`.

### Good to know
- Somebody who is caught at their hobby by a player with their gun says both: the excuse first, and then "that is mine".
- With somebody owed there is no truce, whatever one says to them, not even in a raid with peaceful lifters. But there they do not shoot either: they only complain.
- The voices swallowed the word "I" at the beginning of a sentence ("Said sorry about the lake"). espeak gives it no stress there, and the voice then
  leaves it out. `Speech.sounds()` in `tools/audio/voices.py` puts a light stress on it now. 310 lines were recorded again.
- To record only some people: put their names behind the folders, see the top of `voices.py`. `voices.json` is written at the very end, so while it runs
  the game reads the new sounds in the wrong places.

### Checked
- Hostile, peaceful and caught ones with the player holding their gun: what they say, in which order, and what they do then. How they come nearer
  from 60 metres when nobody sees anybody. No errors.
- The card, the points and the notes in 728 × 656, 360 × 840 and 840 × 330.
- A speech recognizer understands the new lines. Nobody has heard them yet.
- **Not checked:** the real phone, and whether it is too much when somebody comes who is angry anyway.

## Handoff #038: Take it off them
- **Date:** 25 December 2026
- **What it is:** the guns there is only one of (#034) can be taken off their owners and kept, and any gun one finds can be used at once, with
  one's own on the back. Every one of the fifty has a joke. Why there is only one of each: ADR-048.
- **What comes next:** a trick for each of them. So far they only hit 15 % harder.

### Where things are
- `src/config/ownguns.ts`: name, owner and joke of all fifty, `OWN_FORCE`, and `giveBack()`: what the page after a raid says when a gun is back
  with its owner.
- `src/systems/armory.ts`: they are gear with the key `gun:mara` (`OWN_GEAR`), saved as `loadout.weapon.own` beside `platform`. `trophies(p)`: which
  ones are at home. Not for sale, never two of one, and `loseKit()` writes a plain gun into the last kit, or SAME KIT AGAIN would sell one.
- `src/combat/arms.ts` (`Arms`): the gun from home and the one that was found, which one is in the hands, what is left in each. `use(item)` takes one out of a
  pack, `swap()` changes them, `loot` is the one that has to come home. `Player.arm()` puts a gun into the hands, `Raid.wield()` is what the
  buttons call.
- `src/entities/people.ts`: `strap` is where a gun hangs on somebody's back, `behind` how far a backpack pushes it out.
- `src/ai/rival.ts`: `own` is the gun they carry, `disarm()` takes it off the body. `GunRack.robbed` holds the names of those whose gun is at home with the
  player. They come with something else.
- `src/ui/only.ts`: the golden card, in packs and on the page after a raid. `src/ui/pages/album.ts`: the page in the armory.

### Good to know
- Whoever remembers the gun of the player has to follow `p.onArm`: it can change in the middle of everything. `Oddities.refit()` is what the odd
  attachments do then. `p.changing` is true for half a second: no shots, no sights, no medicine, no throwing.
- A wish to change guns waits up to 0.8 seconds for free hands (`PATIENCE`), for instance until a roll is over.
- The pack of somebody with such a gun always has it, whatever else is rolled. `Raid.taken()` is the moment it changes hands.
- A key that opens nothing in an open sheet still reaches the player: X over the map changes guns. X over a pack takes the first gun in it.
- `dev/raid.ts` has to know every event of `RaidEvents`; the type check does not look at that file.

### Checked
- All 14 kinds of guns on the back from two sides, and changed in the middle of firing, loading, healing and rolling, from a pack, from the bag
  and one for another.
- Home with one, home with two, dead with one, dead in the middle of changing: what is in the armory afterwards, and who has theirs back.
- The button against all others in 120 layouts: three shapes, ten sizes, both hands, old saved places too. Keys and mouse wheel on a PC, also over an
  open bag and an open map. Pack, bag and the page after a raid in 728 × 656, 840 × 330, 360 × 840 and on a PC in 1280 × 720.
- 21 raids by the bot, which took 63 guns out of packs and changed them 163 times, mostly at bad moments: no errors, and no gun or round in the wrong place.
- **Not checked:** the real phone. How strong 15 % feel is a guess.

## Handoff #037: Furniture that breaks
- **Date:** 25 December 2026
- **What it is:** 458 of the hotel's 824 pieces of furniture and 93 in the machine hall have an end now, 86 kinds of them. Whoever shoots long
  enough at a chair has fifteen parts of a chair on the floor, and they stay there until the next raid. Chandeliers come down in one piece on
  whoever stands below. The locked doors of the hotel fall out of their frames, and there is a wall of bricks behind them with a word
  from the management. Red barrels burn, blow up and set off the next one, blue ones rise on a column of bubble bath, and the fire
  extinguisher flies through the room. The hotel keeps a bill of all that. With 15 new sounds, made of free ones. Why like this: ADR-047.

### Where things are
- `src/fx/wrecks.ts` (`Wrecks`): how things fall. It takes a piece out of the mesh of its room (`House.take()`), finds the parts it is made of,
  and moves their corners: they fall, tumble, bounce off walls, and lie down on the floor, on a table, or on each other.
- `src/fx/ruins.ts` (`Ruins`): who ends in which way. The table `ENDS` has a line for each kind: how it ends, how many bullets of a common rifle
  that takes, what comes off before, and how far it hops when it is hit.
- `src/fx/furniture.ts` finds what a shot or a blast meets, as before, and hands on how hard it was: `Effects.shot(…, worth)` counts in rifle bullets.
- `src/fx/bricks.ts`: the wall and the signs behind the 29 locked doors.
- `src/fx/bill.ts` (`Bill`): what each kind costs, and what one reads when the first one of it is gone. After a raid the bill is in
  `summary.bill`, the dearest first. Nobody ever pays it.
- `tools/audio/mix.py`: `ruins()`.

### Good to know
- A new building needs nothing if its furniture comes in the same lists as the hotel's. A new kind of piece needs up to three lines: what flies out of
  it (`PARTS` in `furniture.ts`), how it ends (`ENDS`), and what it costs (`PRICES` in `bill.ts`). What has no line stays whole.
- The parts are those of the model: whatever hangs together by its triangles is one part, and what is smaller than 4.5 cm stays with its neighbour. A
  model that is made of one single skin cannot fall apart, it can only topple (`over`).
- Nothing new is drawn for it, so a room full of rubble costs as much as a tidy one. Up to 240 parts may move at a time; when there are more, the
  oldest lie down at once. What lies still costs nothing.
- Rubble is in nobody's way: the solid box of a broken piece is switched off (`Solids.setBox`), and feet, bullets and the machines' ways go through what
  is left of it. The ways of machines and rivals were computed with the furniture in place and still lead round it.
- `House.take()` counts as "moved": when the house shuts or the raid ends, everything is whole again (`House.whole()`).
- What breaks within 30 m of the player goes on the bill, whoever has done it. The note for the first of each kind comes at most every 2.4 seconds,
  and brings 10 points like other small jokes.
- **For the page after a raid** (`src/ui/pages/after.ts`): it does not show the bill yet. It could be a slip of paper from the management.
- The ballroom's chandelier is not drawn for somebody who stands right below it: its part of the room begins 4.4 m above the floor, and
  `ROOMS.inside` in `src/world/house.ts` allows 1.3 m above the eyes. It falls all the same.

### Checked
- Pictures of about 60 kinds, each before, on its way, and at rest, from close by, and of the rubble from far away.
- Nine raids of the bot in eight rooms of the hotel and in three weathers, with seven guns: no errors, 4 to 24 pieces broken in each, up to 136
  parts on the move, 0.04 to 0.09 ms for a picture on average.
- The next raid starts with every corner where it was.
- The sounds with a recogniser (see SOUND.md), and that no older one has changed.
- The finished website and the copy for the private page start, load everything and play, without an error.
- **Not checked:** the real phone, and how it sounds to a person.

## Handoff #036: Pictures of everything one can find
- **Date:** 25 December 2026
- **What it is:** the 38 things that lie in cases and the five kinds of medicine have a picture instead of a line sign, everywhere: bag, cases,
  cards, stash, town, gear page. Gear shows a photograph of the piece itself. The page after a raid begins with the best find, and all the rest
  stands on a shelf instead of in a list. Why like this: ADR-046.

### Where things are
- `tools/art/finds.py`: one small model per thing, and the photographer. `finds_paper.py`: everything written or drawn on them. How to call them
  stands at the top of the first one. They write `public/assets/finds/finds.webp` (all pictures on one sheet) and `src/ui/finds.json` (where each
  lies on it).
- `src/ui/finds.ts`: `find(id)` gives the picture as SVG text, `showGear(host, key)` lets the game photograph a piece of gear, `show(host, item)`
  takes either. Until a picture is there, a thing shows its line sign, so nobody waits for them.
- `src/ui/pages/after.ts`: `haul()` is the best find with its story, `shelf()` packs all others into rows eight cells wide.
- `src/ui/raidSheets.ts`, `src/ui/raid/cards.ts`, `src/ui/pages/{stash,desk,gear}.ts`, `src/ui/parts.ts` (`tile`, `row`) use them.

### Good to know
- **A new thing** needs its line in `LOOT_TEMPLATES`, a function in `finds.py` and a line in its table `THINGS`. Photograph only that one (about 30
  seconds), then run `finds.py atlas`: the sheet grows by itself.
- Without a picture a thing shows its line sign, and nothing breaks.
- Names of CSS movements (`@keyframes`) count for the whole game, not for one file. Four of them had the same name in two files, so the lift's
  card blinked and small notices came in wrongly. Look first whether a name is taken.
- Rays stand behind epic and mythic things on the page after a raid and in the stash (`.home .epic > i:has(> .shot)::before`).
- The map offers the floors of the house nearest to the player as long as it shows the whole valley, and else of the one in its middle
  (`Chart.pick()`).

### Checked
- By touch: menus with buying and selling, cases, bag, pocket and medicine, the gun page, one raid won and one lost, and the map (23 steps).
- With real keys and a real mouse: one whole raid from the title to the page after it, and down again. It found that Esc no longer left that
  page, because the best find is always chosen there. Repaired, and tried again.
- Every page with pictures, the bag and the cases looked at in 728 × 656, 384 × 780, 840 × 330 and on a PC in 1366 × 768.
- The finished website and the copy for the private page fetch the sheet and show it.
- **Not checked:** the real phone, and Firefox and Safari.

## Handoff #035: Caught in the act
- **Date:** 25 December 2026
- **What it is:** rivals have time for themselves. As long as they think that nobody is looking, each of the 48 does what only they do: Joss
  rides a horse on a stick, Ludo swims on the road, Vik knits a scarf that has been finished for a while. Whoever sneaks up can watch.
  Whoever is noticed sees them freeze, stare, throw up their arms, drop everything and look for the gun. Besides, 198 new lines: for being
  caught, for slipping on a peel, for thawing as a snowman and for having to dance. Why like this: ADR-045.

### Where things are
- `src/ai/pastime.ts`: `Leisure` is the clock of a squad: when they begin, and for how long. It runs four times as fast while the player could
  see them. `nook()` looks for a place with level ground, headroom, and nothing in the way.
- `src/entities/hobby/`: `hobby.ts` (`Hobby`) takes over the body: hands, feet, back, eyes, things in hands and on the ground, and how it all
  ends (`stop()` freezes, `drop()` startles, `pack()` tidies up). The 48 ideas are in `home.ts`, `play.ts`, `stage.ts`, `wonder.ts` and `work.ts`,
  one function each: it makes the things, and gives back what happens in every picture. `index.ts` says how much room each of them needs.
- `src/entities/things.ts`: how a thing is made: a list of simple shapes with colours becomes one mesh, and all of them share one material.
  The things of the circus are made the same way.
- `src/ai/rival.ts`: `play()` starts and ends it, `startle()` is the moment they are caught, `company()` is how a friendly one notices somebody.
  All its numbers are at the top of the file: `ABSORBED`, `COMPANY`, `FRIGHT`, `PLAIN`.
- `src/config/lines.ts`: `caught`, `slip`, `thaw` and `dance` for everybody. They are said from `rival.ts`, and from `banana.ts`, `snowday.ts` and
  `dance.ts` in `src/combat`.

### Good to know
- A new hobby: an entry in one of the five files, and one in `LARGE` if it needs more room than usual. Places are given from the feet: x is
  to the left, z is ahead, in metres for a body of usual size (`h.size` for the others).
- While they are at it they see and hear less than half as far (`senses.keen`). A noise makes them look up; if there was nothing, they go on.
- Friendly ones do not look out for the player. They notice whoever comes closer than 3 m, or 8 m in front of them. Those who have made
  peace may be watched.
- The gun hangs on their back until both hands are free again: about 0.6 seconds after the fright.
- Whoever lies on their belly puts the head back when they stare at somebody, and round what is up in the world (`gaze.side`). What lies on a
  lap is told so with `h.lap()`: it sinks down on the seat when its owner jumps up.
- The things of one hobby are 1 to 10 draw calls and 500 to 8,400 triangles, usually 3 and 2,600. It costs 0.1 ms in every picture, as much
  as walking, and 1 to 9 ms once when it begins. The material must be known before the raid, or the picture stops when the first one begins:
  `crumb()` is drawn once in `Game.rehearse()`, and never thrown away.
- Whoever calls out to a rival has been heard. Hostile ones now turn round to where the voice came from.
- `tools/audio/voices.py` records a line again with a pause before it when the voice swallows the first sound of it (`spoken()`): some said
  "quad" for "squad". 77 lines had that. British voices now say "there" and "here" as one would in London.

### Checked
- Each of the 48 from three sides or moments, in the hands and on the ground. In raids: hostile and friendly pairs, a noise, a shout, a shot from
  behind, a mate who falls, the snow globe, the mirror ball, and the gallery of the hotel.
- 22 raids by the bot in the valley and the hotel, six of them with everybody's own gun (#034): no errors, nobody with the gun on their back
  in a fight. In about half of them somebody is seen or caught at it.
- 79 of 80 random places in the valley have room for a small one close by, 73 for a large one. A search takes 0.01 ms.
- No new graphics program when one begins, and two at a time cost 4 to 16 draw calls.
- A speech recogniser understands the new lines.
- **Not checked:** how they sound, whether they are funny, and speed on the phone.

---

## Handoff #034: Everybody has a gun of their own
- **Date:** 25 December 2026
- **What it is:** each of the 48 rivals, The Concierge and Bellhop carry a gun nobody else has, painted in the colours they wear, with its
  name on it. Looks only, so far. The owner loves Borderlands and wild things, and asked for more unique weapons. Why the game paints
  them itself: ADR-044.
- **What comes next:** taking such a gun off its owner and keeping it, a page in the armory for all fifty, and a trick for each.

### Where things are
- `src/config/ownguns.ts`: whose gun is which, and what it is called. `ownGun('Mara')`. In a `WeaponBuild` the owner stands in `own`;
  `fitted()` drops it when it does not go with the gun.
- `src/entities/wraps.ts` (`ART`): the fifty designs, a few lines each. `src/entities/brush.ts` (`Brush`): what they paint with (stripes, plaid, waves, pictures,
  words, a name), and `PLANS`: where on each of the 14 guns stock, guard, magazine and name lie, and what stays bare.
- `src/entities/coat.ts` (`coat()`): lays the strip round the gun, in the material. `src/entities/motifs.ts`: 56 small pictures. `src/entities/letters`: 14 kinds of letters.
- `src/entities/guns.ts` (`GunRack`): `need(['paint'])` fetches all of that as a file of its own, 80 KB. `paint(name)` paints ahead of time, `assemble()`
  puts the paint on. 18 strips are kept, the oldest leave.
- `Game.rumors()` looks who comes next, and fetches the unusual guns of the first ones, three kinds with the one of The Concierge.
  Whoever has another one waits for a later raid (`letPass()` in `names.ts`). `Game.unpack()` paints the guns of the first ten behind the shut
  doors, `dressAhead()` those of the later ones, long before they turn up.

### How to paint a gun
- Everything is measured in centimetres from where the grip meets the receiver: x to the muzzle, y down, seen from the right. The left side is painted
  as a mirror picture, only words are not. A design asks for places by name (`b.on('stock guard', ...)`, `b.at('stock', (x, y, r) => ...)`, `b.name(...)`), so it does not
  need to know which gun it is on.
- Guns made of many things (wood, brass, shells, a bowl of ketchup) have `keys`: the colours that take paint. Guns with round parts say
  `round`, or a picture on the side would show again on top.
- A new letter in a word needs a new run of `tools/art/letters.py`. Without it the word is partly written in the letters of the menus.
- Look at it from both sides, with a short barrel, and with the long scope.

### Good to know
- The magazines of the four common guns were built inside out: one saw their back walls, black. `guns.py` turns them the right way round now.
- The strip for a rival has 8 pixels for a centimetre (1024 x 512), the one for the player at home 16.

### Checked
- All fifty from both sides, and seven of them with short and long barrels, scopes, drums and odd parts. In the hands of twelve rivals in the valley.
- 74 raids by the bot, 48 of them with painted guns: no errors, and no harder than before. The finished build by touch.
- 1 to 31 ms to paint one, 0.5 seconds for all fifty, on this machine. **Not checked:** the same on the phone.

---

## Handoff #033: Recordings for everything that exists
- **Date:** 25 December 2026
- **What it is:** 25 sounds that the game computed while it loaded are recordings or real instruments now: an empty gun, a shot that a plate stops,
  shells on the floor, the feet of Skitters (nothing is heard more often), the Wrecker's arm, a Shrike that falls, a heart, first aid that has
  worked, the river, the blades of the Sawtooth, the Live Wire, the Millrace, the canary, the Kettle, the Trombone, the Corkscrew, the
  Jack-in-the-box, the bell of the Good Seats and the Crystal Ball. It finishes what ADR-034 began.

### Where things are
- `leftovers()` in `tools/audio/mix.py`: all of them, with the same names as before, so nothing in the game had to change.
- `src/audio/clips.ts`: the 13 sounds that stay computed, because they are signals. `arsenalClips.ts` is gone: what was left of it is in
  `clips.ts`, how far its sounds carry in `REACH` in `sound.ts`.
- `tools/audio/bank.py`: a harp and a celesta more.

### Good to know
- The old heartbeat was a tone of 74 and 66 Hz. A phone's speaker cannot play that, so nobody has ever heard it there. The new one has overtones.
- `brass` and `jack-note` are played faster and slower for other notes: they have to stay at 233 and 523 Hz.
- What still waits for a recording: `cock` and `coin` (`oddClips.ts`) and seven sounds in `householdClips.ts`. They are made already and lie outside
  the repository (see #020).

### Checked
- Each new sound next to the old one: as loud as it (the loudest 60 thousandths of a second, without what a phone cannot play), as long as it, and what a
  sound recogniser takes it for. A heart, a canary, a ratchet, a chainsaw, a stream and a brass instrument are taken for just that. The old ones
  were taken for ring tones, car horns and whistles.
- `brass` is 5 cents off its note, `jack-note` 1. Two runs of the mixer give the same bytes.
- Five raids by the bot with the guns, attachments and gear in question, in clear weather, storm and frost: every sound is heard, none is
  missing. Both finished builds by touch: no errors. 221 KB more to download.
- **Not checked:** how they sound to a person, and on the phone's own speaker.

---

## Handoff #032: The machine hall inside the dam
- **Date:** 25 December 2026
- **What it is:** the second huge building, behind the two orange gates in the dam: a hall 72 m long and 16 m high under the lake, a
  cellar with the turbines, a control room, the crew's rooms, a strong room, and a stair tower and a freight lift up to the road on top,
  24 m above the valley, with a lift station of its own (L4). It is dark, and most of what is in there sleeps, until somebody pulls the main
  switch. What happens then: [GAME_DEV_BIBLE.md](GAME_DEV_BIBLE.md), section 2. Why like this: ADR-041 to ADR-043.

### Where things are
- `src/world/works.ts` (`Works`): the story of the main switch. Lamps, generators, the horn, the strong room, lift 4, the clock, the thing
  in the lake, and what hands can do in there (`offers()`). All its times are at the top of the file.
- `src/ai/foreman.ts` (`Foreman`): a `Bulwark` who fights for nobody (team `works` in `targets.ts`) until he has a reason. The hard hat hangs on
  his turret (`Machine.hang()`), and leaves on its own when he falls.
- `src/ai/nightShift.ts` (`NightShift`): who is in there. Machines can be `off`: they hang in their cradles, hear and see nothing, and `rouse()`
  wakes them. `src/ai/company.ts` holds what the hall and the hotel (`Tenants`) have in common.
- `src/world/hoist.ts` (`Hoist`): the freight lift. Its platform is a floor that moves (`Solids.moveStorey()`), and carries whoever and
  whatever is on it.
- `src/world/rotor.ts` (`Rotor`): the inside of generator three on the crane. It is one of the `watchers` in `src/fx/effects.ts`: things of a
  raid that are told about every shot and every blast. What it stands on and what stands in its way moves with it (`Solids.moveCylinder()`).
- `src/world/sight.ts` (`Sight`): the hall is cut into nine parts with openings between them. A part is drawn when one can look into it,
  through as many openings as it takes. An opening can be shut by name, as the strong room is.
- `src/world/house.ts` (`House`): the same class as for the hotel. New: `turn()` swaps a piece for its other state (`swaps`), `loose` holds pieces
  that move by themselves, `shut` the solids of gates.
- `Lift.dead`: a station without power. `Valley.rest()` and `Game.fetchRest()`: the hall is fetched after the title (ADR-042).
- `src/ai/nav.ts`: a search for a way knows twelve far corners of the valley (ADR-043). `close()` keeps everybody from choosing a place
  behind a shut door.
- `tools/art/dam.py` (the dam with gates, road and lake), `powerhouse.py` (the rooms), `powerhouse_rooms.py` (what stands in them),
  `powerhouse_things.py` (the machines), `powerhouse_plan.py` (lists for the game: parts, openings, names), `power_signs.py` (its signs).

### Good to know
- **Two kinds of lamps.** The red ones always burn (`lamp.webp`). What the mains light has a picture of its own (`main.webp`), and
  `weatherUniforms.uMains` says how many metres from the switch it reaches by now. Surfaces and people ask the same number, so the light
  runs through the hall with the lamps.
- Openings are boxes as deep as the wall they are in. Flat ones made the edges of doors vanish for whoever stood close beside them.
- Everything that hangs over the road on top of the dam has to end above the hall: the ceiling is at 17 m, the road at 24.35 m.
- Changed only names, loot, solids or openings? `world.sh … shapes:power put` keeps no light. Write the list with `powerhouse.py` into a
  folder of its own, copy only `power.json` over the old one, and run `put`: that takes two minutes instead of two hours.
- `Company`, `Works` and `Hoist` see the raid as a `Yard`, a short list of what they may use. Tests can hand them something smaller.
- The Foreman says 14 lines (`WORKS_VOICES`).
- In raids with a bot the bot never runs away from The Foreman. A person should.
- Test tools: `dev/raid.html`, then `test.raid.works`, `test.valley().works`, and `test.load(false)` to try a raid before the hall has arrived.

### Checked
- 114 raids by the bot in the hall, on ranks 1, 2 and 4, and 18 in the hotel: no errors, nobody falls out of the world.
  In calm raids it comes home, on the highest rank it mostly does not. 28,000 climbs over furniture and railings, nobody trapped.
- The story of the switch from start to end: hat, warning, fight, robbery, clock from six to seven, lamps out and on again, lift 4 dead, called,
  ridden home with, and dead again in the next raid. The freight lift with everybody on it, up and down: nobody falls off. The
  rotor falls with and without light, kills what stands below, can be walked on, and hangs again in the next raid.
- 270 random views from inside, each drawn whole and as the game draws it: what is left out cannot be seen. All rooms looked at with the
  final light.
- 1,500 ways between random places, up and down through all floors: one is given up (17 of 600 before ADR-043).
- 18 to 160 draw calls and 65,000 to 570,000 triangles in the hall with 59 enemies awake, up to 176 and 770,000 in the control room, which
  sees the valley and the hall. Measured without a graphics card, so nothing about speed.
- Download of the real build: 22.2 MB up to the title, 33.9 MB in a raid; the hall is 1.7 MB of that, plus its share of surfaces.
- A raid that starts before the hall has arrived: it appears when it is there.
- **Not checked:** real speed, heat and brightness on the phone.

## Handoff #031: Things to throw sound real, and a band for the disco
- **Date:** 25 December 2026
- **What it is:** recordings in place of the twelve computed sounds of #029: a slide whistle under the peel, a duck that quacks, ducklings,
  frost, a snowman with bells on, a music box, a scratch between two records, and a disco with strings, brass, bass, guitar and congas.
  `src/audio/gadgetClips.ts` is gone. 185 KB more in `sounds.ogg`. The names, and what the game does with them, are the same as before.

### Where things are
- `tools/audio/mix.py`: `gadgets()` and `disco()`, one entry for each sound. How far each carries: `REACH` in `src/audio/sound.ts`.
- `tools/audio/bank.py`: takes single notes of an orchestra out of Fluid R3 GM (MIT licence) for music that we write ourselves. The bank has
  148 MB and is not in here, only the 59 notes and drums that are needed (`tools/audio/free/band-*.ogg`, 356 KB, not shipped to players).
- Where every recording comes from: [SOUND.md](SOUND.md), "Whose it is".

### Good to know
- The disco has to last exactly 4 seconds and start on its first beat (`sound.loop('disco', 0)`): the ball flashes and everybody dances with
  `TEMPO` in `src/combat/dance.ts`. The music box lasts 6 seconds, eight bars.
- `endless(…, 0)` is for music that already goes round by itself. With a cross-fade its beginning would be louder.
- The scratch is made of `brass-fight` and `brass-drop`, so new music means mixing again.
- Among the recordings we wait for is a real slide whistle. It may take the place of the one in `slip`.

### Checked
- The bot threw all four kinds for six raids: each of the twelve is heard, none is missing, no errors. Mixing again gives the same files, and the
  other 137 sounds kept their takes and lengths.
- A sound recogniser takes the duck for a duck, the peeps for a bird, the ice for breaking glass, the scratch for scratching, the
  music box for a glockenspiel and the disco for music. It has no opinion on the snowman.
- **Not checked:** how all this sounds to a person.

## Handoff #030: A map of the valley
- **Date:** 25 December 2026
- **What it is:** MAP beside the bag, M on the keyboard, right on a gamepad's cross. The whole valley and all seven floors of the hotel, with the
  way so far, lifts, the pod, cases that have been seen, in frost the fires, and a mark that the player sets with a tap. Nobody draws it:
  it comes out of the level's own data. Why like this: ADR-040.

### Where things are
- `src/ui/map/land.ts` (`Land`): turns the valley into shapes, in metres seen from above. `Land.of(valley)` takes about 0.12 seconds here, in
  small pieces, behind the cabin's doors (`Game.survey()`). `build()` sorts everything solid by its height over the floor it stands on.
- `src/ui/map/loops.ts`: from a field of numbers to closed lines (heights, meadows, roads, mountains).
- `src/ui/map/paint.ts`: draws what stands still, 1 to 4 ms, and only when the view changes. Names look for a free place themselves.
- `src/ui/map/chart.ts` (`Chart`): fingers, mouse, floors, and what moves, drawn in every picture. `RaidSheets.map()` opens the sheet.
- `src/engine/raid.ts`: `found` (cases somebody has seen), `trail` (the way so far) and `mark`. A mark is a marker like the lifts, so the
  compass and the valley show it too.

### Good to know
- What the map reads: `solids` (heights, limit), `data.boxes`, `cyls`, `floors`, `shelters` (names), `stations`, `lifts`, `trees`, `bushes`,
  `level/splat.webp`, `valley.house.data.places` (the names and heights of floors and rooms), and the meshes named `water` and `mountains`.
- A new house with several floors needs places like the hotel's and one more `this.houses.push(this.house(NAME, places))` in `Land.build()`.
  The largest place on a height gives the floor its name, the others are rooms on it. The button takes a digit out of the name, or R for
  a roof, or the first letter of the last word.
- On another map `Game.survey()` has to forget the old `Land`.

### Checked
- By touch: pushing, two fingers, the mark, snapping to a lift, floors, walking with the map open, folding the phone meanwhile. With real keys and a
  mouse in four sizes of window, and with a gamepad that was made up. One raid won with keys and mouse, one won and one lost by touch.
- The new button has a free place in 55 layouts: five shapes, three sizes, both hands, and layouts saved before it existed.
- 6,702 buttons and texts in four shapes compared with the version before: only the new button is new.
- **Not checked:** how readable it is on the real phone in the sun, and whether somebody new finds it.

## Handoff #029: Things to throw
- **Date:** 25 December 2026
- **What it is:** Top Banana (a peel), Duck and Cover (a rubber duck with five children), Snow Day (a snow globe) and Last Dance (a disco
  ball) for the THROW button of #025. One kind hangs on the lifter's belt, two or three of it for each raid; the peel is free. Rivals throw
  ducks and drop peels. What they do: [GAME_DEV_BIBLE.md](GAME_DEV_BIBLE.md), section 5. Why like this: ADR-039. 540 KB more, fetched
  while the game loads, because the lifter wears one at home.

### Where things are
- `src/combat/gadgets.ts` (`Gadgets`, `raid.gadgets`): the button, the arm, the way through the air, the belt, and the numbers that all
  share (`GADGETS`). `antic.ts` is what one of them has to be able to do once it has left the hand (`Antic`). `banana.ts`, `duck.ts`,
  `snowday.ts` and `dance.ts` are one each, with their numbers at the top. `throws.ts` holds the maths, also for the Cloudburst.
- `src/fx/gadgets.ts`: what one sees. `Cast` draws every kind in one go, no matter how many there are.
- Ten sounds and two loops, a music box and a disco: recorded since #031, `gadgets()` and `disco()` in `tools/audio/mix.py`.
- `src/entities/people.ts`: `gesture(name, seconds, till)` stops a movement half way until `carryOn()`, `palm()` is the place in the right
  hand, `hip` the one at the belt, and there is a clip for getting up from the floor.
- `Player.slip()`: the feet go, and he is up again after 0.95 seconds.
- `weatherUniforms.uWinter` in `src/world/materials.ts`: two places, middle and radius, inside which snow lies on everything.
- `tools/art/gadgets.py` builds the models: `public/assets/guns/gadgets.glb`.

### Good to know
- Adding one: its name in `GadgetId`, a row in `armory.ts`, a line in `GADGETS`, a class that is an `Antic`, and its model, also in `sample()`,
  so that the graphics card has seen it before the raid.
- `LifterLoadout.gadget` is missing in old saves and in the free kit. That means the peel (`gadgetOf`).
- While it is held a new press of AIM or FIRE, a roll, reloading, medicine or USE puts it away. A press during something else is
  remembered for 0.45 seconds.
- Thrown at somebody it goes to where they will be, for a peel one step further (`lead()`). In 32 throws at running rivals 26 slipped.
- A quarter of a second after its first bounce the duck turns the right way up and looks at whoever it is about (`Duck.fly`). Things fly as
  something thin and are drawn no lower than on the floor (`Gadgets.update`).
- Whoever lies on the floor, stands in the snow or dances is `stunned` anew in every step. Nobody freezes twice in the same winter,
  or two globes would beat any giant.
- `raid.blast(…, bare)` hurts and pushes without a fireball, for things that bring a picture of their own.
- To try one: `/dev/raid.html`, `test.start({ loadout: { …, gadget: 'disco' } })`. The bot throws too (`bored` in `dev/bot.ts`).

### Checked
- 38 raids by the bot, no errors. All four in pictures: at people, small machines, flying ones and giants, two domes at once, in frost and
  storm, a snowman who dies (his pack lies beside the heap), the player on a peel and under the ball.
- One to four draw calls more, and less than a millisecond of a step with everything going on.
- Buying, making, wearing, losing, saves without one and with one that does not exist. The belt, the armory and the button.
- Both builds, the finished one played by touch.
- **Not checked:** how holding and letting go feels under a thumb, how it sounds, whether it is funny, and speed on the phone.

## Handoff #028: The Foreman gets a voice
- **Date:** 25 December 2026
- **What it is:** 13 recorded lines, a deep voice out of a small loudspeaker, and a card for the machine that runs the hall in the dam. His
  running joke is the clock on the wall of the hall: it stopped at six, and his shift ends at seven. So far nobody but a rival could
  say anything in a raid. Now anybody can who has a name for it. He himself came with the machine hall (#032).

### Where things are
- `src/config/lines.ts`: `WORKS_VOICES`. Whoever is at work has moments of their own (`Duty`): `hat`, `bare`, `count`, `angry`, `power`,
  `vault`, and `idle0` to `idle3` for the way round. `cardOf()` finds what is on somebody's card.
- `src/ai/chatter.ts`, `Talker`: what `arena.say(who, line)` needs: `call` (the name of the lines), `eye()`, and if there is something like a
  mouth, `talk(seconds)`. A line with `everywhere` in `RULES` is heard all over the place: farther than 30 m away it comes out of the ceiling.
- `src/engine/portrait.ts`, `Sitter`: who sits for the picture on a card. `person()` is a rival, `machine()` a Warden with a `turret`.
- `tools/audio/voices.py`: `horn()` is the loudspeaker, `gong()` the ding-dong before he talks to himself, `squeal()` comes before `angry`.

### Good to know
- To give another machine a voice: an entry in `WORKS_VOICES`, one in `WHO`, `call` in its class, and `this.arena.say(this, 'bare')`.
  Voice, words over its head, card and turns come by themselves, as soon as it is one of `raid.foes`.
- Two lines cannot cut each other off unless the later one weighs more: his threats weigh 6.5, his warnings 6, his last words 7.

### Checked
- With a private merge of this and the machine hall: without a hat, with one, at the main switch, at the safe, shot, and the player shot.
- A speech recogniser understands all 13 lines. One raid of the bot in the valley and one in the hotel, and both builds.
- **Not checked:** how he sounds, and whether he is funny.

## Handoff #027: Storms carry the circus away
- **Date:** 25 December 2026
- **What it is:** in a storm the things of the stranded circus fly through the valley: umbrellas, balloons, a beach ball, a folding chair,
  letters, the washing on its line, a clown on a unicycle whom nobody has ever seen, the lifter's lost sandwich, and once the whole
  tent, lit by lightning. They go with the gusts, climb over walls, and can be shot. With seven new sounds. Besides, two for the machine
  hall: music for its lift, and a shift horn. Why like this: ADR-038.

### Where things are
- `src/fx/gale.ts` (`Gale`): one method for each act. `OFTEN` comes from a shuffled deck, `SELDOM` between two seconds out in the
  storm. An act gives back a `Troop`: `step(dt)` until it is over, `shot(from, to, reach)` for bullets (`reach` 0) and explosions.
  `upwind()` finds a place from where something crosses what the player looks at, `drift()` flies over the ground and up along walls.
- `src/fx/stuff.ts`: a thing can now be `blown` (the storm has it, it never lies down) or led (`lead()`, `letGo()`: somebody else moves it).
- `src/fx/shapes.ts`: all small shapes are here now, the furniture's and the storm's.
- `Effects.shot()` asks the furniture and the storm what a shot goes through. `fx.gale` exists in storms only.
- `tools/audio/mix.py`: `storm()` and `lounge()`. For the machine hall: `sound.loop('muzak')` and `sound.play('shift-horn', place)`.

### Good to know
- A new act is a method, a word in `Act` and a place in one of the two lists. Give things that one leads a `gone()` or a `loose()` at the end.
- Nobody sees anything new while he is under a roof, and none of it is in anybody's way: it goes through people and stops no bullet.
- To try one: `/dev/raid.html`, `test.start({ weather: 'hurricane' })`, then `test.raid.fx.gale.begin('clown')`.
- `muzak` is computed from the notes of the song's horns. If the song changes, `tune` in `lounge()` has to change too.
- Things closer to the lens than half a metre shrink away, or a leaf covers the whole picture.

### Checked
- Every act in pictures, on its way, shot at, and next to an explosion. In 150 places of the valley each finds room at one of eight looks
  in 95 cases of 100 or more, and half of the clown's rides last the full 26 seconds.
- Whole raids of the bot in storms, one in frost, one in clear weather and a fight in the hotel: no errors. Both finished builds played
  by touch: no errors.
- 0.03 ms of a picture on average and up to eight draw calls more for one act, 17 for all nine at once.
- **Not checked:** how it sounds to a person, and whether it is funny.

## Handoff #026: The circus talks, and throws on the beat
- **Date:** 25 December 2026
- **What it is:** Lupe, Arvid, Henk, Kit and Grandma have voices and 69 lines. Tap somebody behind the lifter: they turn to the player and
  answer, with a bubble over their head. Now and then they say something by themselves. Whoever comes home alive is thrown on the beat of
  the song, with a "Hip, hip, hooray!" from all of them. When the song asks who has got the sandwich, the lifter hangs in the air until
  Henk has answered. 360 KB more, fetched when the menus are there.

### Where things are
- `src/config/lines.ts`: `TROUPE_VOICES`, and `WELCOMES`: who says what when the player comes home, town and circus mixed.
- `src/engine/gossip.ts` (`Gossip`): who may talk. Nobody talks into the lifter's jokes, nor into the question of the song. `poke()` is a
  tap, `cheer()` the shout of all of them, `update()` what they say by themselves (not if the player has switched the jokes off).
- `src/ui/pages/shout.ts` (`Shout`): the bubble, the three dots over somebody who has something new to say, and who was tapped. Five
  times a second the bubble looks for the place where it hides the least: over the head, next to it, or below.
- `src/engine/troupe.ts`: `Toss` throws on the beat, and `HANG` is the throw that waits for Henk. `Meal` is the sandwich in his hands.
- `src/audio/score.ts`, `beat`: which piece of music plays and where it is, in beats, as the player hears it. `ASKS`: when the song falls
  silent, asks, and goes on.
- `src/systems/turns.ts`: whose turn it is, kept on the device, so that a joke comes back only after all the others.
- `tools/audio/voices.py`: how the five sound, and `crowd()`, which makes one shout out of all of them.

### Good to know
- Whatever should happen on a beat reads `sound.score.beat` in every picture and gets a little faster or slower (`Toss.pace()`,
  `Person.tempo()`): a clock of its own would drift away. A shout is given to the sound card in advance (`Sound.shout()`).
- The bubbles lie over the shade and under all plates. The bubble keeps clear of what has the class `me` or `first`.
- `HEART` in `gossip.ts` belongs to the recordings: how long after its beginning a shout falls on the beat (`CROWD` in `voices.py`).
- A new song needs new numbers in `ASKS`.
- A tap takes the floor from whoever is talking. A welcome does not: when somebody was tapped first, it is left out (`Gossip.busy`).

### Checked
- The way home with the real music, in real time, on the test computer: every throw within 0.05 beats, the shouts on the beat, nobody
  talks into the question, Henk answers 0.8 beats after the last hit.
- Two and a half minutes on the raid page: five lines by themselves, Henk's answer when the song asks there too, and his excuses when the
  lifter turns round.
- All five tapped on the raid page and on both pages after a raid, on the inner screen, the cover screen and in windows of 1600 × 900 and
  1366 × 768. The town pages, and the welcomes with people from the town and the circus.
- The bubble takes less than 0.1 ms of a picture on the test computer, a new line 1.6 ms once.
- A speech recogniser understands all 69 lines.
- One robot raid in the valley and one in the hotel, and both builds.
- **Not checked:** how it sounds, whether it is funny, and whether the beat is right on the phone, where sound may come later than
  the browser says.

## Handoff #025: A button to throw with
- **Date:** 25 December 2026
- **What it is:** THROW on the phone, G on the keyboard, the right shoulder button on a gamepad. It shows the thing and how many are left. The things
  themselves are not part of this: nothing shows until the raid fills `hud.gadget`. Waving has moved from G to T.

### Where things are
- `Controls.toss` in `src/engine/player.ts`: true while the thing is held ready, false when it is let go and flies, null when it has to be put
  away without a throw (the bag is open, the game was paused, the window is gone). The shortest tap is true for one step.
- `HudState.gadget` in `src/engine/hud.ts`: the key in the armory and how many are left; null hides the button, none left makes it pale.
- `RaidHud.pictureOf` gets the picture from `Pictures.gear()` as soon as the key changes. Where that has none there is a sign (`toss`).
- `src/ui/layout.ts`: the three standard places. `squeeze()` finds one in a layout that a player has saved without this button: as near as
  the others leave room, and as large as they have become. Any button that is added later gets that too.
- `src/controls/keys.ts`, `keysOf()`: a key that a player has given to something else stays there when a new thing wants it from the start.

### Checked
- By touch, with keys and with a gamepad that was made up: the shortest tap, holding and sliding, letting go, and the four ways to put it away.
- The places of all buttons in five sizes of screen, in all three layouts, for both hands and for saved layouts. CLAW had two buttons on top of
  each other, and RELOAD on the wrong side for left-handed players; both are repaired.
- **Not checked:** how it feels with a real thing in the hand.

## Handoff #024: The menus on a computer, and the first raid
- **Date:** 25 December 2026
- **What it is:** the menus have keys and use a wide window: pages at the top in the middle, names on the things in the stash, a title
  screen with a camera place of its own. Somebody who has never come home is led through the first raid by one line, on the phone too.
  The roll button shows when it climbs. New loading pictures with the hotel. Why the first raid is like this: ADR-037.

### Where things are
- `src/ui/home.ts`, `key()`: the keys of the menus. They press buttons, nothing else: Enter the one with the class `enter`, Esc `.back`.
  A new page gets both by giving its buttons these classes. `menuKey()` in `src/ui/caps.ts` draws the key, only with a keyboard.
- `src/ui/pages/raid.ts`, `first()`: the plate YOUR FIRST RAID. On the phone the figure needs that place, so it is missing there.
- `src/engine/raid.ts`: `setup.first` is true until somebody has come home once. `h.lead` is the step (`case`, then `lift`), and
  `wayToCase()` hangs the yellow sign on the nearest case. A place with a goal of its own (`h.goal`) switches the steps off.
- `src/ui/raid/cards.ts`, `lead()`: the words.
- `src/engine/player.ts`: `climbs` is looked up every 0.15 seconds with the same `wayOver()` that the roll takes, so the sign cannot lie.
- `src/engine/lobby.ts`: four camera places for the title. `index.html` has a still of each: `public/cover.webp` (unfolded),
  `cover-tall.webp`, `cover-wide.webp`, `cover-pc.webp`.

### Good to know
- When the valley around the station changes, the four stills need renewing. The title comes to life out of them, so they have to match
  it: open `/?still&title` in the four shapes, set `game.lobby.time = 0` and `game.lobby.ride = 100`, take a few steps with
  `game.step(1 / 60, true)`, and save what is on the canvas.
- After a click no button keeps the focus on a computer, or Enter would press it again.
- The mouse is asked for before the full screen, and the full screen waits for the answer (`Mouse.answered`): it uses the click up.
- Between #018 and #022 a raid did not start with ten of the guns one can build, for example a Sawtooth with its iron sight: `simplify()`
  of meshoptimizer stops the game when it is asked for more triangles than a shape has. Always hand it `Math.min()`.

### Checked
- In full Chromium with nothing but real keys and mouse moves, from the title to the menu after it: three raids won at 1920 × 1080, one
  lost at 1366 × 768. Enter leads down again, and after coming home the steps are gone. For those that were won the player could not
  die and whatever came close fell by itself: they show that the way works, not how hard it is.
- 25 presses of the menu keys. All menu pages in four sizes of window, the title in seven, the first raid in five.
- All 6,133 guns one can build, the four of #022 among them, are put together without an error, and a raid with the Sawtooth starts.
- On the phone nothing has moved: 6,506 buttons and texts in four shapes compared with the version before. The touch tests went
  through, one raid won and one lost among them.
- **Not checked:** a real computer, a real gamepad, Firefox and Safari, and how somebody new gets on with it.

## Handoff #023: The hotel's furniture answers when it is shot
- **Date:** 25 December 2026
- **What it is:** 641 of the hotel's 824 pieces of furniture do something when a bullet, a beam, a flame or a blast hits them. Thirty kinds of
  answers: beds and sofas lose their feathers, bathtubs and toilets become fountains (one of them with a rubber duck), wardrobes throw
  out boxer shorts with hearts on them, the piano loses its keys and plays them, the radio plays the game's own songs. With 22 new sounds, made
  of free ones. Besides, eight sounds for the machine hall in the dam, which nothing uses yet. Why like this: ADR-036.

### Where things are
- `src/fx/furniture.ts` (`Furniture`): `PARTS` says which piece answers in which way, and where on it: a washbasin is water below and a mirror above.
  `HEARD` has the sound for each answer. `shot(from, to, how many)` finds what a line goes through, `blast(at, size)` what an explosion shakes.
- `src/fx/stuff.ts` (`Stuff`): thirteen little things that fly, tumble, land and lie there for a while (feather, letter, sock, shorts, duck, pan,
  book, key...), each kind drawn in one go. `toss()` takes one from anywhere else too.
- `Effects` asks for the answers in `impact()`, `bolt()` and `explosion()`, `Raid.bullet()` for bullets of the player, and three guns of the household
  for themselves (umbrellas, flames, the lighthouse).
- `tools/audio/mix.py`: `furniture()` and `hall()`.
- For the machine hall: `sound.play('main-switch')`, `lamps-on` for every row of lamps, `vault`, `wake`, `drip` and `groan` now and then;
  `sound.loop('generator')` and `sound.loop('turbine')`.

### Good to know
- A new building needs nothing if its furniture comes in the same lists as the hotel's (`house.data.pieces` and `rows`). A new piece needs a line in
  `PARTS`, or it only takes the bullet.
- The furniture itself never changes: rooms are joined into a few big shapes, and one piece cannot be taken out of them. If `House` could
  make one row vanish or sink, vases and lamps could be gone afterwards and a chandelier could come down.
- Bullets fly through what has no solid of its own, as before, but the furniture notices them on their way.
- Things are drawn larger the farther away they are (`big`, up to 1.8 times), or a sock is a dot from across a hall.
- The hot glow round the mark of a blast is gone after 1.3 seconds instead of 2.6. In dark rooms it looked like red paint.

### Checked
- Every kind of answer in pictures, by a shot and by a blast, close by and in the view of the real game.
- Seven fights of the bot in the hotel in three weathers, four of them with the household guns, and three whole raids: no errors.
- A shot costs 0.025 ms, a blast 0.3 ms, 300 things in the air 0.2 ms of a picture on the test computer, and three draw calls more.
- What a sound recogniser takes the new sounds for: glass, a gong, a flush, a piano and a squeaking toy are clear. Billiard balls and leaves are not.
- **Not checked:** speed on the phone, and how it sounds to a person.

## Handoff #022: Four guns out of the household
- **Date:** 25 December 2026
- **What it is:** Hush (a coat hanger that shoots cocktail umbrellas), Riveter (a stapler with an alarm clock), Stoker (a barbecue) and
  Breakwater (a lighthouse), for the player and for rivals. That makes ten unusual guns. What they do: [GAME_DEV_BIBLE.md](GAME_DEV_BIBLE.md),
  section 5. Why like this: ADR-035.

### Where things are
- `src/combat/trick.ts`: `Trick`, what such a gun does once its trigger is pulled (`fire()` for the player, `rival()` for the others,
  `update()`), and `Grip`, which keeps something stuck in a body that moves. `hush.ts`, `riveter.ts`, `stoker.ts`, `breakwater.ts` are one
  each, with their numbers at the top. `Arsenal` keeps them, asks them for the ring round the aim (`gauge`) and has the small jobs that
  all share: `begin()`, `meant()`, `seen()`, `word()`, `once()` (a hint the first time).
- `src/entities/quirks.ts` (`Quirk`): the second part that moves on each of them, be it umbrella, hand of the clock, marshmallow or gull.
- `src/fx/household.ts`: what one sees. `Many` draws any number of the same small thing in one go.
- `src/audio/householdClips.ts`: seven computed sounds. A recording of the same name takes the place of each (see #020 for what waits);
  the other five are recordings already. The lamp of the Breakwater is timed so that its sound ends with the shot (`LAMP`).
- `tools/art/household.py` builds the four, `gunparts.py` is what they share with `arsenal.py`. Built the same way as the others (#007).

### Good to know
- Adding a gun with a trick: as in #007, then a class that is a `Trick`, and its name in `Arsenal.tricks`.
- Whoever dies of an umbrella is `carried`: their body belongs to `Hush` until it is out of sight. The bag with their things stays below.
  Heavy machines stay where they are.
- Whoever burns is stunned, and `Stoker.panic()` runs them round in circles with the gun on their back. Whoever sees the player within
  the light of the Breakwater starts to aim anew (`Track.watched = 0`).
- An umbrella counts as a round. Picked up, it goes back to the spare ones, so 20 of them last a whole raid.
- `test.raid.arsenal.rivets.ring()` on the test page lets all rivets go off.
- A gun with a short rail needs `iron` in its sockets: how much further forward the open sight sits.
- `refine()` keeps the seams of the paint now, or striped and lettered things look torn from a few steps away. Only the hotel's furniture
  may tear (`refine(g, true)`): nobody sees it there, and it saves more.
- The rough shapes for the shadows are white and hang on every gun, on a layer of their own. Whoever sets the layers of a whole gun
  leaves them out (`isShade`). The small pictures in the armory did not, and black barrels had white patches.

### Checked
- About 450 raids by the bot, no errors. It came home from 87 % of them with the Riveter, 83 % with the Breakwater, 73 % with the
  Hush and 72 % with the Stoker (15 to 40 raids each); with the carbine from 80 to 93 %.
- A big fight with eight rivals who carry these guns: 255 draw calls and 790,000 triangles at most.
- Buying, making, losing and insuring them, old saves, the armory and the workbench on four shapes of the screen.
- The finished build by touch: down with the lift, and fire.
- **Not checked:** speed and feel on the phone. Balance is the bot's opinion only. It holds the trigger of a gun that charges now
  (`dev/bot.ts`), and since then the Breakwater does as well as the carbine; before, it let go too early.
- **Done since,** together with the hard hat (Thick Skull): the doctor's coat sits 4 mm further out, so that the pads on the chest
  strap of the Rucksack no longer show through it. `raid.kit.dress('helmet:hard')` puts something on in the middle of a raid, with
  what it does. Print on a helmet is `words()` and `sticker()` in `tools/art/gear.py`; the light version leaves the letters out.

## Handoff #021: A circus lives round the station
- **Date:** 25 December 2026
- **What it is:** five people behind the lifter in the menus, each with something to do all day, and a welcome for whoever comes home
  alive: all five throw the lifter into the air. Who they are: [GAME_DEV_BIBLE.md](GAME_DEV_BIBLE.md), section 4. Nothing new to download:
  they wear pieces that were there already, and their things are made of simple shapes in code.

### Where things are
- `src/engine/troupe.ts` (`Troupe`): one class for each of their days (`Act`): `Snack`, `Porter`, `Dancer`, `Juggler`, `Fixer`; `Toss` is the
  welcome. `lob()` says how many beats of the song a throw takes, how high it goes and how often the lifter turns over (since #026).
- `src/entities/look.ts`, `TROUPE`: what they wear. `bare` means no light on the arm.
- `src/engine/lobby.ts`, `seen()`: whether the camera sees the road or the station. They change places while it sees neither.
- `src/entities/people.ts`: `reach` takes a hand to any place, `gaze` turns the head, `fist()` closes the hands, `habit(name, true)`
  begins a pastime at once. Works for everybody who holds no gun.

### Good to know
- They are dressed while the title is on the screen, 4 ms of every picture. Who is not ready joins when the camera is far away or
  looks somewhere else, never in view.
- More than 9 m away they move in every second picture, and who is outside the picture does not move at all.
- Two pastimes used to run into each other, because the first one never let go. `Person.weights()` fades them now.
- The lifter wears no backpack and holds no gun while he flies.
- In frost the snow settles on them and their things like on everybody else (`entityShading`).

### Checked
- Raid page, gear, stash, town, home alive and lost, on the inner screen, the cover screen and a wide window; sun, frost and storm.
- From the title with a tap at once, and from the welcome back to the road: nobody appears or vanishes in view.
- Raid page 116 to 136 draw calls and about 610,000 triangles (96 and 553,000 before), welcome 88 and 431,000 (71 and 355,000). All five
  together take 0.2 ms of a picture on the test computer, dressing them 0.3 seconds in all.
- One robot raid in the valley and one in the hotel, the four pages of the town, both builds: no faults.
- **Not checked:** speed on the phone.

## Handoff #020: Real steps, doors and weather, and rooms that echo
- **Date:** 25 December 2026
- **What it is:** 44 sounds that the game used to compute are recordings now: feet, reloading, silenced guns, doors, chests, bandages,
  falls, hits on walls, motors, steam, wind, rain, fire. Rooms and halls have an echo of their own. Before it, in pull request 22:
  the words and moments of 103 more jokes, for wild attachments, for whatever one puts on for the first time, and for the four guns
  that come next. Why like this: ADR-034. How it is done, and whose recordings they are: [SOUND.md](SOUND.md).

### Where things are
- `tools/audio/mix.py`: `everyday()` makes them, from `tools/audio/free`. `endless()` is for what goes round and round.
- `src/audio/sound.ts`: `ECHOES`, `around()`, `foot(what, how loud, whose)`, `DULLED` (what is muffled by ceilings although it does not
  carry far), `snow`.
- `src/engine/raid.ts`: `walls()` measures a room. `burn()`: fires are heard on their own floor only.
- `src/audio/banter.ts`: `ROOMS`, his remarks about places. Every room of the hotel that has one was tried.

### What waits
- 30 recordings (jokes l to s, a rooster, a pig, a gull, a stapler, an alarm clock, an umbrella, flames, a foghorn, a slide whistle) are
  finished but not here: they have to come through the owner. They go into `tools/audio/takes`, then `mix.py` puts in 103 lines and nine
  sounds (`cock`, `coin`, `alarm`, `gull`, `umbrella`, `carried`, `gun-riveter`, `gun-stoker`, `gun-breakwater`). Until then he keeps
  quiet at those moments, and rooster and pig are computed. Afterwards `cock` and `coin` can go from `oddClips.ts`.
- `pop`, `tada`, `honk`, `crystal` and `cork` are asked for since pull request 22.

### Good to know
- A floor sounds like the `kind` of its solid. For steel stairs or floorboards in a new building nothing else has to be done.
- A place with a roof counts as indoors when `House.place()` or a shelter has a name for it (`Raid.dry`).

### Checked
- Loudness of every new sound next to the one it replaces, out of the packed file. What a sound recogniser takes them for, before and after.
- Shots, steps and a chest in the open, in a bedroom, the ballroom, the lobby and the turbine hall: half a second later the lobby is
  about 6 dB louder than the bedroom.
- Three raids of the bot, one in each weather, and both finished builds by touch: no errors.
- **Not checked:** how it sounds to a person.

## Handoff #019: The hotel's staff, and hair with round edges
- **Date:** 25 December 2026
- **What it is:** clothes, faces, voices and 38 lines for The Concierge and his Bellhop on the fourth floor, and new shapes for all
  hair and beards. Who they are: [GAME_DEV_BIBLE.md](GAME_DEV_BIBLE.md), section 4.

### Where things are
- `src/entities/look.ts`, `STAFF`: what they wear. A word like `dye:hat:#dba83a` gives one part a colour of its own, whatever the
  palette says; it works for everybody.
- `src/config/lines.ts`, `STAFF_VOICES`: what they say, and the job on their card (`job`). They are not among the 48, so the card
  comes in every raid and nobody has to collect them.
- `tools/art/folk_hotel.py`: tailcoat, tunic, shirt front with a bow tie, keys, suitcase, bell, pillbox, top hat, curled moustache, monocle.
  Anybody may wear them: Casimir has the top hat.
- Whoever wears the bell rings when a shot hits the head (`Rival.onZone`).

### Good to know
- `shell()` in `folk_hair.py` works out how far every spot of the scalp is from the edge of the hair, in metres. `surface()` cuts the
  mesh along that line, so the edge is as round as the outline that was drawn, however few triangles there are. The edge dives under
  the skin. `face=degrees` keeps hair out of the face.
- Hair under a hat is pressed flat up to a finger's width beside it, where it can still be seen. Everything else hides only what lies a
  bit inside its own edge (`covers()` in `folk.py`).
- Strands of hair that falls from the crown are worked out in the shader from the place on the head (`cloth.z` below -0.1).
- Goggles on a forehead: rubber, rim and glass of each eye move together (`cups()` in `wardrobe.ts`), or the glass sinks into its rim.
- Trousers fall over the boots, only breeches are stuck into them. The leg of the boot spreads the trousers and is then left out.
- The face on a card is framed by the joint of that person's head and the top of their hat (`portrait.ts`), and seen from below when
  they look down.

### Checked
- All 54 faces from close up, both uniforms from every side, all 50 cards.
- Both stand in their suite, say their lines, get their cards, and ring. Nine robot raids, six of them beside the staff: no faults.
- Both builds start and load the voices.
- **Not checked:** how the two voices sound to a person.

## Handoff #018: The Grand Hotel
- **Date:** 25 December 2026
- **What it is:** the first huge building: seven floors, 824 pieces of furniture, 31 things to search and up to 25 inhabitants on the
  west side of the valley. With it came everything that floors need: stairs, falling, ways through the house for enemies,
  light indoors, and a picture that leaves out what nobody can see. What happens on each floor: [GAME_DEV_BIBLE.md](GAME_DEV_BIBLE.md),
  section 2. Why like this: ADR-031 to ADR-033.
- **New to install:** `meshoptimizer`. Run `npm install` before the next build.

### Where things are
- `src/world/house.ts` (`House`): puts the furniture into its rooms, lights it, draws only the parts of the house that are near, and
  knows the name of every room.
  `RANGE`, `ROOMS` and `CORRIDORS` say from how far each part shows, `SIMPLE` from how far with fewer triangles.
- `src/world/surfaces.ts`: all surfaces of the valley and the hotel in one stack of pictures. Every corner of a mesh carries the number of its
  surface, so a floor with everything on it is one draw call. A new surface goes to the end of `KINDS`, here and in `tools/art/build.py`.
- `src/world/solids.ts`: floors have a thickness (`thick`), and bullets, feet and eyes have solids of their own (`BLOCKS_…`).
- `src/ai/nav.ts`: squares of 1 m on as many storeys as there are, with stairs, doors and drops. `leads()` tells whether a kind of
  enemy can get somewhere at all, `shun` keeps everybody out of fires.
- `src/ai/tenants.ts` (`Tenants`): who lives on which floor, and what each of them does until the player shows up.
- `src/engine/vault.ts`, `Player.brink()`: diving over things, and stopping at an edge.
- `src/engine/detail.ts`: fewer triangles for what is far away, rough shapes for the shadows. People, machines, guns and buildings
  use it by themselves.
- `src/world/loot.ts`: anything in the hotel's list `cases` can be opened, with a door that turns or a drawer that slides.
- `Raid.show()` and `sees()`: whoever walls hide is not drawn.
- `tools/art/world.sh`: builds everything, from the plans to the files in `public/assets`.

### How to make another building
1. A script like `hotel.py`: plans painted with letters on a grid of metres, a list that says what each letter is, and calls to
   `rooms.py` for walls, doors, windows and stairs. Solids come out by themselves.
2. Furniture with `Dressing` (`dressing.py`): `put('sofa', x, y, z, turn)`, or `wall('bed', 'N', …)` for something with its back to a wall,
   and `lamp()`, `fire()` and `case()`. The pieces are in `furnish.py`, `furniture.py` and `fittings.py`. The machines for the hall in the
   dam are there already.
3. `world.sh … shapes rough put`, and look at it in `dev/raid.html`. When nothing moves any more: `fine put`.
4. Light and lamps come in pictures of the building's own, so it needs its own `Baked` and its own zones in `House`.
5. Who lives there: a list like the one in `tenants.ts`.

### Good to know
- Everything in the hotel is written in its own metres: x from the back to the front, y from south to north, z from the lobby floor up.
  In the game that is x − 71, z = −(y + 11), height + 0.45. A storey is 3.4 m.
- What fits through a door: `wide` in `wardens.ts` is half of the room that a machine needs. Skitters, flying machines and people go through
  every door, a Wrecker needs 1.6 m, a Bulwark 3.4 m. The great portal and the grand stairs let everything in.
- Whoever stands on another floor counts as far away, for ears, noises and the voices (`apart()` in `senses.ts`).
- Light on people indoors comes from a grid of points on each floor (`people.png`), light on furniture from the corners of its box (`pieces.png`).
- Rooms are darker than they look: the picture gets brighter as the eyes get used to it (`Stage.eyes`). Set it to 1 for test pictures.
- The camera looks past posts and bars, but not through walls. In narrow rooms it moves closer.
- A new piece of furniture that is thin or taller than a person needs an own solid, or the camera and bullets go through it.
- The Concierge and the Bellhop: `STAFF` in `look.ts`. Clothes and voices of their own came with #019.

### Checked
- Every room and every case can be reached. Every kind of enemy finds its way in and out, or knows that it does not fit.
- 24 robot raids that start inside the house and search it from the hall to the roof: home alive 14 times. Six whole raids from the lift: 3 times.
  No faults, nobody stuck.
- About 24,000 dives over everything low in the valley: nobody ended in a wall or fell out of the world. 61 deadly edges: nobody fell
  walking, everybody could jump.
- Six raids of 100 seconds in which 35 lines of sight were drawn to every enemy at every step: nobody who could be seen was missing
  for longer than a quarter of a second.
- With 41 enemies in the valley: 105 to 228 draw calls, 430,000 to 770,000 triangles.
- **Not checked:** real speed, heat and brightness on the phone.

## Handoff #017: Mouse and keyboard
- **Date:** 25 December 2026
- **What it is:** the raid can be played on a computer: the mouse turns the view without end, every action has a key that can be
  changed, the raid screen shows keys instead of touch buttons, and everything grows with the window. The phone is as it was.
  The menus work with a mouse, but are not made for a wide window yet: that comes next. Why like this: ADR-030.

### Where things are
- `src/controls/keys.ts`: which key does what (`KEYS`), its name, changing it (`bind`). Only changed keys are saved (`options.keys`).
- `src/controls/mouse.ts` (`Mouse`): takes the mouse for a raid and gives it back, tries again where the browser wants patience, and
  leaves the arrow free where the page may not have it (`loose`): then the edges of the window turn the view.
- `src/controls/input.ts`: `device` is what was used last. `away` means that the raid waits for the mouse. `rest()` reads the
  gamepad while the raid stands still.
- `src/ui/scale.ts`: how large the interface is drawn (`ui.k`), and with what the player plays (`ui.device`).
- `src/ui/pc.css`: everything that looks different on a computer hangs on the class `.desk`. No other style sheet has to know.
- `src/ui/raid/readout.ts` (gun, medicine and bag with their keys), `src/ui/keyList.ts` (the list of keys), `src/ui/caps.ts` (a key as a picture).

### Good to know
- The interface counts in its own pixels. In styles take `cqw`, `cqh` and `cqmin`, never `vw`, `vh` and `vmin`; in code take `ui.w`, `ui.h`
  and `placeOf()`, because `getBoundingClientRect()` gives pixels of the window.
- A mouse that is held sends its clicks to the element that holds it. That is why `Input` listens on the window.
- After Esc a browser refuses the mouse for a good second. `Mouse.grab()` keeps asking for 1.7 seconds.
- What rivals and the lifter say stands between the buttons (`Pads.gap()`), wherever these have been moved to.
- Ctrl crouches too, but only where Ctrl and W do not shut the page: on a Mac, and on a full screen in Chromium.
- For tests in a large window take the full Chromium (`executablePath: '/opt/pw-browsers/chromium'` and `--headless=new`). Playwright's
  small headless one stands still for up to 40 seconds now and then at 1920 × 1080; the full one did not in 20 raids.

### Checked
- In full Chromium with real presses and clicks: every key, both buttons, changing keys and changing them back, the bag, a case,
  pause and going on, losing the mouse; a simulated gamepad; a page that may not hold the mouse.
- On the phone nothing has moved: 6,834 buttons and texts on 15 screens in four shapes were compared with the version before, and
  the touch tests, one raid won and one lost among them, went through.
- **Not checked:** a real computer, a real gamepad, Firefox and Safari, and how the mouse feels in a hand.

## Handoff #016: The town talks back
- **Date:** 25 December 2026
- **What it is:** Odile, Bram and Dr. Seva greet the player, comment on the pay for a job, and have a word when a raid is over, on paper and
  with the voices recorded in #014.

### Where things are
- `src/ui/pages/talk.ts` (`Talk`, one for each page that needs it): which line comes next, the speech bubble in town and the note with a
  face after a raid. `stage()` belongs into every drawing of the page. A tap on the person gets another line.
- `src/engine/gossip.ts` (`Gossip`): the voice and the nod, and that nobody talks into the lifter's sentence. Silent while `away`.
- `src/config/lines.ts`: `WELCOMES` says who speaks after a raid, and who answers.
- Which lines somebody has had is in the browser's own memory (`sz_town_v1`), not in the save.

### Good to know
- After a job is paid, the trader speaks first and the lifter has the last word (`Game.talk()`).
- `Desk.free()` is the part of the screen that no plate covers. The bubble hangs at the belt of whoever stands there; if the camera in
  `Lobby.aim()` changes for them, `SHOWN` in `talk.ts` has to follow.
- `sound.cast.fetch(name)` gives back a promise now.
- The raid screen is brought up to date after the raid itself. Whatever a raid hands to the stage may be gone when the picture is drawn:
  that was a fault at the end of every card (`Portrait.take()`).

### Checked
- Town, pay, winning, losing, and leaving while somebody is about to speak, in the real game; the pages on the inner screen and on the
  cover screen upright and sideways.
- A listener understood the lines over the song.
- **Not checked:** how it sounds to a person.

## Handoff #015: Thirteen odd attachments
- **Date:** 25 December 2026
- **What it is:** a rooster, opera glasses, a crystal ball, a party horn, a dragon's head, a tea cosy, a trombone, a corkscrew, a
  candelabra, a goldfish bowl, a piggy bank, a jack-in-the-box and a lunchbox, each to be screwed onto a gun and each with a trick.
  What they do: [GAME_DEV_BIBLE.md](GAME_DEV_BIBLE.md), section 5. Why like this: ADR-029.

### Where things are
- `src/combat/ballistics.ts`: `ODDITIES` lists them, the tables for sights, muzzles, barrels and magazines have their numbers. `suits(gun, kind, id)` says what goes on which gun,
  `fitted(build)` leaves out what does not, `oddOn(build)` gives the odd parts that are really on.
- `src/combat/oddities.ts` (`Oddities`, one for each raid): the tricks. Its constants are at the top. `Raid.bullet()` asks it for a
  bent or drilled line, `Player` tells it when a shot, a reload or a round happens. `rival()` is the small part that rivals can do.
- `src/fx/oddities.ts`: what one sees: notes, coins and bubbles (`Bits`), the arrow (`Vane`), the stage (`Curtains`), and sprites.
- `src/entities/oddParts.ts` (`OddMoves`): what moves on the gun: rooster, slide, fish, clown, flames, lid. `src/entities/guns.ts` puts
  the parts on; the file is only loaded when an odd part is needed.
- `src/audio/oddClips.ts`: their sounds, computed. The tunes are "Pop! Goes the Weasel" and a scale.
- `src/engine/pictures.ts`, `gear(key, gun)`: a real picture of any attachment, helmet, vest or backpack. The armory asks for one
  when its row comes into view.
- `tools/art/oddities.py`: the models.

### Worn gear, repaired along the way
- The road sign of the vest No Entry is a piece of its own now (`sign`) that keeps its form. `src/entities/settle.ts` lays it on the
  vest, whatever is worn beneath: a line in `SITS_ON` does the same for any other stiff piece on a soft one.
- Straps round a leg are marked with `gives()` in `gear.py`. Without it the game takes a strap that moves with one bone only for
  something stiff, and it sinks into wide trousers.
- `pack.mjs` has `--most`: metres that a surface may be off in the light version, for single meshes less.

### Building the models
```bash
SIZE=1024 python -I tools/art/oddities.py <out>
node tools/art/pack.mjs <folder> <out>/oddities.raw.glb public/assets/guns/oddities.glb   # and copy <out>/oddities.json next to it

# the gear, light version (the full one as in #011)
node tools/art/pack.mjs <folder> --error 0.035 --most 0.012,sign=0.001,pads=0.005,hard=0.0008 --least 0.035,hard=0.05 <out>/worn.raw.glb public/assets/gear/worn_lo.glb
```

### Good to know
- A new odd part: a function in `oddities.py`, its id in `OddId` and `ODDITIES`, its numbers beside the plain parts, a line in `GEAR`, a chance in `FINDS`.
- The stage shows whoever is behind a wall in gold: a second mesh on the same bones that is only drawn where something is before it.
  It counts as `deep` metres nearer than it is, so that arms and guns do not hide a body from itself.
- `sound.quips.say('honk' | 'tada' | 'pop' | 'crystal' | 'cork')` when the horn, the top of the scale, the clown, a bent shot and a
  drilled one do their thing.

### Checked
- 81 raids by the bot with every odd part, with four at once and with rivals who carry them, in three kinds of weather: no errors. It got
  home 67 times (83 %), with a plain gun 18 of 19 times. It does not know the tricks, so for it they are mostly weight.
- Every odd magazine on all four common guns: shot empty, reloaded, and reloaded half full.
- Saves: from before the odd parts, with parts nobody owns, with nonsense, lost, insured, bought again, on a gun that does not take them.
- The rack forgets all guns after a raid; four raids in a row end with the same number of shapes in memory.
- The armory's lists at four sizes of the Fold's screens. The No Entry vest, knee pads and gaiters on six bodies, near and far, running
  and kneeling.
- Not checked: how it feels and how fast it is on the phone.

## Handoff #014: Rivals with personalities, voices and a card
- **Date:** 25 December 2026
- **What it is:** 48 rivals who each have a character, 19 lines and a voice of their own, talk to each other, and are introduced by a
  card with their living face. What one hears and sees: [GAME_DEV_BIBLE.md](GAME_DEV_BIBLE.md), sections 4, 6 and 7. Why like this:
  ADR-028. Where the voices come from: [SOUND.md](SOUND.md).

### Where things are
- `src/config/lines.ts`: every word. `VOICES` for rivals, `TOWN_VOICES` for Odile, Bram and Dr. Seva (see #016),
  `script(name)` for all lines of a person by moment.
- `src/ai/chatter.ts` (`Chatter`, one for each raid): who gets a word in. `RULES` has the weight of every moment, how long it still makes
  sense, and when the same person may say it again. The rest of the game only calls `raid.say(rival, moment)`.
- `src/audio/voices.ts` (`sound.cast`): fetches, unpacks and speaks. `tools/audio/voices.py` records.
- `src/ui/raid/meet.ts`: the card. It leaves a hole for the face; `src/engine/portrait.ts` takes the picture and lays it into the hole
  after everything else (`stage.inset`).
- `src/ui/raid/overlay.ts`, `captions()`: the words over their heads.
- `profile.hideout.met`: whose faces are not new. It is inside `hideout` because the rules of the cloud save know only fixed keys.

### Good to know
- A line without a recording still works: one hears a radio and reads the words. So text can be tried before it is recorded.
- The file of a name is its lower case without "Dr." and "The".
- The portrait uses layer 6 and moves the sun for a moment. Whoever adds lights to the valley has to keep them off that layer.
- `calm()` in `voices.py` cuts a hiss that the model adds after the last word, unless the word ends in one.

### Checked
- A listener (Whisper) understood all 951 lines, save for a few single words. In the middle of raids, between music and gunfire, it
  still got about nine words in ten up to 20 metres away, and eight in ten in a storm.
- Rivals and the player's lifter let each other finish (`quips.talking`, `quips.hush()`), except when it cannot wait.
- The card costs three draw calls.
- Raids of the bot in clear weather, cold and storm; the card on the inner screen, the cover screen upright and sideways, and wide.
- **Not checked:** how it sounds to a person. Speed on the phone while a card is up.

## Handoff #013: 137 more jokes, each with its moment
- **Date:** 25 December 2026
- **What it is:** the player's lifter has 154 lines instead of 17, in the same voice, and about 80 moments for them. What he is
  like: [GAME_DEV_BIBLE.md](GAME_DEV_BIBLE.md), section 7. Rules that keep him funny, and all prompts: [SOUND.md](SOUND.md).

### Where things are
- `src/audio/quips.ts`: `LINES` (words), `MOMENTS` (what fits when, weight, rest, odds), `Quips.say(moment, delay, lines?)`. It gives
  back how many seconds it takes until he has said it, or 0 when he keeps quiet.
- `src/audio/banter.ts`: `Banter.update()` compares what the screen knows with a moment ago and finds most of the moments. For a new
  place add its name to `ROOMS`, for a new find add it to `FINDS`. Both have entries for the hotel, which is not in the valley yet.
- Ready, but not asked for by anything yet: `pop`, `tada`, `honk`, `crystal`, `cork`, for odd things on guns.
- `quips.talking` and `quips.hush(seconds)`: for other people who speak. He lets them finish.
- `Game.click()`: remarks on what is bought, put on, sold, or too dear.
- `voice.ogg` is 154 small files one behind the other. `sounds.json` has the first byte, the number of bytes and the seconds of each.
- `src/fx/marks.ts`: big marks lie over the bumps of the ground like a cloth (`drape()`). A sprite with a `floor` fades into it.

### Checked
- Every line that comes out of the packed file against its recording. All words by a speech recognizer. The voice against the
  first recording: as alike as that recording is to itself, or nearly.
- 25 raids of the bot with sound, twelve of them as three evenings of four raids: 5 to 8 lines a minute, he talks for a fifth of the
  time, only short ones such as "Taxi!" come more than once in an evening. The bot meets somebody all the time; people will hear less.
- **Not checked:** whether it is funny.

## Handoff #012: A band, wisecracks and outrageous effects
- **Date:** 25 December 2026
- **What it is:** music that follows the raid, a lifter who cracks jokes, 44 recorded sounds, and all effects made new. What
  one hears and sees: [GAME_DEV_BIBLE.md](GAME_DEV_BIBLE.md), sections 7 and 8. Why like this: ADR-026 and ADR-027. Where every sound comes
  from, licences, prompts, and how to add more: [SOUND.md](SOUND.md).

### Where things are
- `src/audio/score.ts`: the band. The raid only says how heated it is (`Raid.music()`); at home it plays by itself.
- `src/audio/quips.ts`: what the player's lifter says. `sound.quips.say(moment, delay)`; `MOMENTS` has the lines, the weight, the
  rest and the odds of each. He finishes what he is saying unless the next thing is urgent, and drops what matters less
  meanwhile. `onSay` gives the words to the screen.
- `src/audio/sound.ts`: everything else. `play(name, place)` takes any sound, recorded or computed.
- `src/fx/effects.ts`: explosions, wrecks, lightning, fireworks, pillars of light, the end of a giant. `src/fx/arsenal.ts`: what
  the unusual guns do. Both are lists of sprites; `src/fx/sprites.ts` draws them all at once.
- `src/engine/stage.ts` bends the picture where a blast passes (`waves`), blows it out (`flash`) and pulls its colours apart
  (`punch`). All of it is part of the last pass, so it costs next to nothing when nothing happens.
- `Raid.rideOn()`: the way home, with fireworks. The view turns back to the doors and the valley, until the player looks round.
- `tools/audio/mix.py` mixes the recordings, `tools/fx/sheets.py` simulates fire and smoke.

### Good to know
- An effect that is there for one picture only (`life: 0`, `reach()`, `put()` from an update) has to be asked for before
  `fx.update(dt)`, as the raid does it.
- Three waves can bend the picture at a time. The weakest gives way.
- `Effects.much` is lower on weaker phones, and `share()` lowers it for what is far away. Use it for the number of sprites.
- "Calm camera" in the settings also takes most of the flash and the colours at the edges away.
- `await test.listen(60)` in `/dev/raid.html` gives back what one would hear, faster than real time.
- Also mended: a flyer that was shot down over a slope crashed again and again, up to 60 times.

### Checked
- A dozen raids of the bot in clear weather, cold and storm, with sound: no faults. Every change of the music on the beat, no
  gaps, nothing clipped.
- By touch at 728 × 656: title, settings, going down, pause, the lift, home alive. The finished build and the copy for the test
  page too. The song starts a quarter of a second after the first touch.
- Everything together downloads 24.8 MB with two unusual guns, 3.1 MB of it music and sound.
- Flashes, for people who are sensitive to them: the end of a giant is one large flash in a second, guns make none, and in a
  whole raid large parts of the picture never jump more than three times a second, turning the view included.
- **Not checked:** how it sounds. Nobody who worked on it could hear anything, only measure it. Speed on the phone.

## Handoff #011: Helmets, vests and backpacks
- **Date:** 25 December 2026
- **What it is:** six helmets, eight vests and six backpacks, bought and worn one by one, each with an effect of its own, on the
  player, in the menus and on rivals. What they do: [GAME_DEV_BIBLE.md](GAME_DEV_BIBLE.md), section 5. Why like this: ADR-025.

### Where things are
- `src/systems/armory.ts`: `GEAR` has one line for each piece: price, what it does, and a joke (`quip`) for whoever taps it.
- `src/combat/perks.ts`: `PERKS` says which numbers of the raid a piece changes. `raid.player.perks` is the sum of what is worn.
- `src/combat/kit.ts` (`Kit`, one for each raid): what is more than a number: canary, mask, Backfire, lightning, steps and cases
  through walls. `raid.kit.signs` tells the screen which piece is ready and how far the others are.
- `src/entities/worn.ts`: `WORN` says which nodes of the gear file a piece is made of and what it hides of head and hair.
- `tools/art/gear.py`: all models. `public/assets/gear/worn.glb` is for close by, `worn_lo.glb` for 4 m and more.
- Leaping, falling and blows: `leap()`, `blow()` and `weigh()` in `src/engine/player.ts`. New sounds at the end of
  `src/audio/arsenalClips.ts`, steam and feathers in `src/fx/arsenal.ts`.

### Adding a piece
1. A function in `gear.py` and a line in its `PIECES`, then `python -I gear.py <MakeHuman assets> <Quaternius> <out>`;
   with `RAW=1` and the piece's name it only takes a picture, in a few seconds. `node pack.mjs <folder> <out>/worn.raw.glb
   public/assets/gear/worn.glb`, and with `--error 0.035 --least 0.035` the same for `worn_lo.glb`.
2. Its id in `src/types/game.ts` and `WORN`, a line in `GEAR`, its numbers in `PERKS`, its chance to be found in `FINDS`.

### Good to know
- Saves: `loadout.helmet`, `vest` and `pack` are optional. Whoever wore one of the better vests before also gets the helmet that
  came with it (`giveWorn()`). The four plain vests are still `armorClass` 2 to 5.
- Bag and pocket have no fixed size any more: `raid.bagSize`, `raid.pocketSize`. The lift is `wait` seconds away, not always 19.
- `Person.animate()` puts back what the mixer wrote last for every bone that is turned afterwards (`clipped`). The mixer leaves
  a bone alone that a clip holds still, so without that the turn is added again in every picture.
- In tests: put pieces into `loadout`, then `new Raid(...)`. A machine is only fooled by the Borrowed Face after 12 quiet seconds.

### Checked
- Every effect one by one with its numbers. More than 300 raids by the bot with all kinds of sets, two hours of random leaps
  with the Kettle without getting stuck, no faults after the last fix. With plain gear it came home as often as before.
- All pieces on ten bodies, near and far; armory, shop and bag (7×5, pocket 4×2) on four screen shapes; old saves.
- **Not checked:** speed and feel on the phone, and whether prices are right for somebody who is not a bot.

## Handoff #010: New raid screen
- **Date:** 25 December 2026
- **What it is:** compass, clock, lift card, shield and health, buttons, pick-up cards, hints round the aim, the bag beside a
  case, pause menu and button editor, all made new. What the player sees: [GAME_DEV_BIBLE.md](GAME_DEV_BIBLE.md), section 6.
  Why like this: ADR-024.

### Where things are
- `src/engine/hud.ts` (`HudState`): everything the raid tells the screen, renewed every frame by `Raid.report()`. What is told
  once goes through `hud.tell()`: a thing picked up, scrap, experience (`earn()` in `raid.ts` gives and tells it).
- `src/ui/raidHud.ts`: the frame. Its parts are in `src/ui/raid`: `compass`, `vitals` (bars and conditions), `cards` (what was
  taken, experience, name of the place, the lift), `pads` (buttons and their editor), `overlay` (the canvas: stick, aim, danger,
  signs in the valley), `signs` (worn gear that does something of its own, from `raid.kit.signs`; a new piece needs its icon
  there), `ink` (colours and lettering of the canvases).
- `src/ui/raidSheets.ts`: bag, case, pause menu. Styles: `raid.css` for the screen, `sheets.css` for what lies over it.
- `src/ui/layout.ts`: standard places and sizes of the buttons for each screen shape. Saved layouts from before still count.

### Good to know
- Everything in `raid.css` is written as `.raid .name`. A sheet lies inside `.raid` too, so do not call something in it `side`,
  `top`, `card`, `lift`, `life` or `time`.
- `Live` (`src/ui/dom.ts`) writes to the page only when something has changed. Use it for whatever is renewed every frame.
- A sign that belongs to a place gets its height with `up`; from about two metres on it shows an arrow.
- `raid.bagSize` and `raid.pocketSize` say how many squares there are; the backpack decides them. The sheet was tried with bags from 5 × 3 to 7 × 5, a
  pocket of 4 × 2 and nine things in a case, on all three shapes.
- A finger that opens a sheet may lie where a button appears. `RaidSheets.beside()` keeps it from pressing that when it lifts.

### Checked
- Ride, fight, case, lift, last call, defeat, all sheets and the editor at 728 × 656, 384 × 780 and 840 × 330, some of it at
  728 × 536 and 656 × 608; left-handed, BIG and CLAW; Millrace and Bellringer.
- By touch on all three shapes: opening a case, taking one thing and all, pocket, dropping, using a bandage from the bag,
  walking with the bag open, moving a button, shooting afterwards; whole raids won and lost.
- **Not checked:** how it feels and how fast it is on the phone.

## Handoff #009: Everybody looks different
- **Date:** 25 December 2026
- **What it is:** 48 rivals with a name, a body, a face, hair and clothes of their own, the three people of Cresta, and a new
  look for the player's own lifter. The hood that everybody wore is gone. Why like this: ADR-023.

### Where things are
- `src/entities/look.ts`: who is who. One line of words for each person: `f 31 cau fit 1.02 coat slim boots brim waves rust`.
  `CAST` = rivals, `TOWN` = Cresta, `YOU` = the player. `lookOf(name)` reads a line, `stranger(seed)` mixes a new one.
- `src/entities/wardrobe.ts`: the tailor. `tailor(dress)` takes pieces out of the wardrobe, bends them to a body and a face,
  lays them over each other, dyes them and returns one mesh. `folkMaterial()` draws all of it with one material: dyes, prints
  (camo, stripes, plaid, knitting patterns), face paint, dirt, the light on the arm, and cloth that swings.
- `src/entities/people.ts`: `Person` moves such a body. `wear()` changes helmet, vest and backpack, `mark()` the armband,
  `habit()` lets somebody talk, sit, dance, lean on a rail or phone instead of holding a gun.
- `src/ai/rival.ts`: `dressAhead()` works on the next three rivals for a moment in every picture.
- `src/engine/lobby.ts`: `FOLK` says who stands in the station and what they do there.
- `tools/art/folk*.py`: makes the wardrobe, see [ART.md](ART.md). `public/assets/people/folk.bin` has every piece once, on the
  same body, with what each point needs to follow any other body.

### Good to know
- A new person is one line in `CAST` and the name in `LIFTERS` (`src/config/names.ts`). A new palette is one line in `PALETTES`.
- Gear is modelled once. `fitGear()` bends vests to the body and the clothes under them, and moves helmets and backpacks as a
  whole. What a helmet hides of hat, hair or mask is told by `covers` in `src/entities/worn.ts`.
- Rivals wear a band on the left arm in the colour of their squad: red shoots, green is friendly. `Squad.turn()` changes it.
- `moves.glb` has the bones and all movements, nothing to look at. Gear is in `public/assets/gear`, clothes and bodies in `folk.bin`.
- A vest is made of many things in layers. `Ground.lay()` moves everything at one place by the same amount, so that a badge stays
  in front of its plate; what `islands()` finds (tiles, pouches, pads on one bone) keeps its form. `bends()` in `worn.ts` says
  which pieces follow the body at all.
- `/dev/lab.html`: `lab.lookOf('Mara')`, `lab.read('<line>', 'any name')`, `new lab.Person(look, true)`.
- No hoods round a face: they did not look good on anybody (word of the owner).

### Checked
- All 51 people and the player in armor 1 to 5 from the front and from behind, the menus at 728 x 656, both builds from the title
  to the town. Nine raids of the test player without a fault: 24 different rivals in five of them, no memory left behind, the
  slowest step of the game 11 to 15 ms on the test machine (24 to 56 ms before the rivals were dressed bit by bit).
- Pictures of a raid with six people in them: 208 to 238 draw calls, 870,000 to 990,000 triangles.

### Not checked
- Speed and heat on the phone.

## Handoff #008: New menus and title screen
- **Date:** 25 December 2026
- **What it is:** an animated title screen, all menus made new, movement between them, cabin doors between home and raid.
  What the player sees: [GAME_DEV_BIBLE.md](GAME_DEV_BIBLE.md), section 3. Why like this: ADR-022. The raid screen followed
  in #010.

### Where things are
- `src/ui/title.ts` + `index.html`: loading and title. `public/cover*.webp` is the first picture of the title for each
  screen shape, so that the loading picture turns into the live valley without a jump. Take new ones when the view changes.
- `src/ui/home.ts`: the frame of the menus (bars, cabin on the cable, messages, questions). One file for each page in
  `src/ui/pages`; what a page may ask of the frame and of the game is in `desk.ts`.
- `src/ui/doors.ts`: the cabin doors. `shut(trip, act, { need, until })` shuts, waits for `need`, does `act`, opens.
- `src/engine/lobby.ts`: where the camera, the lifter and the town stand for each page, and the flight from the title.
- `src/engine/pictures.ts`: pictures of guns for the menus, taken by the game itself. A gun with a file of its own is only
  fetched when its picture is on the screen (`gunPicture()` in `desk.ts`).
- Styles: `style.css` (colours, letters, buttons, switches), `home.css` (menus), `raid.css` (raid screen and its sheets),
  `doors.css`. Three shapes: inner screen, cover screen upright, cover screen sideways; the inner screen also with the bars
  of the browser.

### Good to know
- A new slot in `GEAR` (`src/systems/armory.ts`) shows up on the GEAR page by itself. Its name and icon go into `PLACES` in
  `src/ui/pages/gear.ts`.
- `?still` goes straight to the menus with the clock standing, `?still&title` stays on the title.
- Things tests can hold on to: `[data-tab]`, `[data-kit]`, `[data-slot]`, `[data-key]`, `[data-med]`, `[data-item]`,
  `[data-job]`, `[data-place]`, `.down`, and `.home header .x` for the settings.

### Checked
- Every page at 728 × 656, 728 × 536, 384 × 780 and 840 × 330, no faults.
- By touch: title, all tabs, buying, equipping, selling, settings, GO DOWN, bag, pause, giving up, riding home alive, selling
  the haul, going down again.
- Production build and the private test page.
- **Not checked:** how smooth the flight and the doors are on the phone.

## Handoff #007: Six unusual guns
- **Date:** 25 December 2026
- **What it is:** Twice Shy, Bellringer, Sawtooth, Cloudburst, Live Wire and Millrace: models, sounds, effects, prices,
  workshop, rivals. What they do: [GAME_DEV_BIBLE.md](GAME_DEV_BIBLE.md), section 5. Why like this: ADR-021.

### Adding a gun
1. `src/types/game.ts` (`WeaponPlatformId`), `src/config/names.ts` (`GUN_NAMES`), one entry in `GUNS`
   (`src/combat/ballistics.ts`) with its parts, what it `fires` and what rivals make of it (`foe`).
2. `tools/art/arsenal.py`: a function that builds it and its sockets. Then
   `python -I arsenal.py <out> <gun>`, `node pack.mjs <folder> <out>/<gun>.raw.glb public/assets/guns/<gun>.glb`, and
   `<out>/arsenal.json` goes to `public/assets/guns/`. Add it to `UNUSUAL` (`src/entities/guns.ts`).
3. What bullets cannot do goes into `src/combat/arsenal.ts` (one for each raid), what flies into `src/combat/shots.ts`, light
   and dust into `src/fx/arsenal.ts`, sounds into `src/audio/arsenalClips.ts`.
4. Price in `GEAR`, chance to be found in `FINDS` (`src/systems/armory.ts`), a recipe in `src/systems/hideoutData.ts`.

### Good to know
- A gun with a file of its own has to be fetched before `GunRack.assemble()`: `await rack.need(['sawtooth'])`.
- `fits(gun, part)` says whether a part can go on. A part that does not fit stays chosen, counts as the plainest one and
  is neither insured nor lost.
- `Foe.toss()` and `Foe.daze()` throw and stun anybody, `Player.toss()` lifts the player. `Arena.blast()` uses them.
- `HudState.gauge` (`src/engine/hud.ts`) tells how fast the Millrace turns and how often the Bellringer has rung. The raid
  screen draws it round the aim (`gauge()` in `src/ui/raid/overlay.ts`).
- `/dev/raid.html`: `await test.guns()` fetches all guns, `test.guns(undefined, [...])` chooses what rivals bring.

### Checked
- Several hundred test fights and 82 raids played by the bot, no faults. With the carbine it came home 12 times out of 14,
  whether rivals carried the new guns or not.
- Old saves load. Shop, workshop and raid at 728 × 536, 656 × 608, 384 × 780 and 840 × 330. The private test page.
- Also mended: the picture no longer stretches when the phone is folded or turned during a raid, and the sheet with sparks,
  smoke and glow is the right way up.
- **Not checked:** speed and feel on the phone.

## Handoff #006: Last Lift Out, first checkpoint
- **Date:** 24 December 2026
- **Where:** on `main` since 24 December 2026; the owner tried it and approved it for the live site. Merging does not change
  the site: somebody has to deploy (see "Going live"). Until that is done the site still runs handoff #005.
- **What it is:** the game built again from the ground up, except the save data and the web server. New engine code, enemies,
  models, sounds, menus. One map, one complete raid loop. What it does and why: [GAME_DEV_BIBLE.md](GAME_DEV_BIBLE.md),
  [DECISIONS.md](DECISIONS.md) from ADR-013 on.

### Where to look first
- `src/engine/game.ts`: loading, home, raids, saving, quality. `src/engine/raid.ts`: one raid.
- `src/config/tuning.ts`: every number behind the feel, also on sliders in the game (TUNE).
- `src/config/names.ts`: every name the player reads. Do not use names from other games.
- `src/types/game.ts` + `src/systems/saveGame.ts`: what is saved. Old ids stay as they are; `repair()` fills what is missing.
- `src/cloud/firebase.ts`: signing in and the save in the cloud. `Game.pull()` reads it after signing in; until that has
  worked once, `Game.push()` writes nothing, so a bad connection cannot replace an older game with a new one.

### Testing without a phone
- `npm run dev`, then `/dev/lab.html` (models and valley) or `/dev/raid.html` (a raid at once; `dev/bot.ts` plays by itself).
- In development `window.game` is the running game. With `?still` in the address its clock stands still and
  `game.step(1 / 60, false)` moves it on without drawing: a whole raid takes a few seconds that way.
- Without a graphics card a picture takes about a second. Look at single pictures, do not play in real time.

- `npm run build:page` makes a copy for a private test page (`dist-page/`). It works without a server of its own: no
  sign-in, no cloud save, relative addresses, and models as text files, because such pages do not serve model files.

### Checked for this checkpoint
- Types, production build, the web server with the build (packed files, 404 for missing ones).
- About 500 raids played by the bot. With the free kit it came home in 25 of 26 raids at level 1, 53 of 73 at level 2,
  33 of 55 at level 3, 20 of 31 at level 4 and 11 of 22 at level 6. Nobody got stuck.
- All menus and raid screens at 728 × 536, 656 × 608, 384 × 780 and 840 × 330.
- Two thumbs at once, tap and hold on AIM, saving across a reload and in the middle of a raid, sound after the first touch,
  steady pictures on 60, 90, 120 and 144 Hz screens, quality going down and up again.

### Not checked yet
- **Speed on the real phone.** Only a phone can tell. Settings, SOUND & PICTURE, COPY A SPEED REPORT gives the numbers.
  The report also lists faults (`src/systems/faults.ts`): errors, shaders the phone cannot build, a page that ended without
  warning. When something breaks, a note at the top of the screen offers to copy it. Nothing is sent anywhere by itself.
  To find the place in the minified file, build the same commit with `npx vite build --sourcemap`.
- Tilting to aim, gamepad, wake lock and full screen on a real device.
- Signing in with Google on the live site. The cloud save itself was tried with stand-ins for the database: saves written by
  the old version's own code open with the same tokens, experience, stash, gun, contracts and trust, and what the new version
  writes keeps to `firestore.rules`.

### Going live
The site is a Cloud Run service (`speranza-zero`, `us-east1`) that is deployed from the owner's Google chat:
`npm install`, `npm run build`, then upload with `server.js`, `dist/` and the production `node_modules`. `dist/` is now about
34 MB (models plus their packed copies) instead of 1 MB. Rules and database stay unchanged.

### Known limits
- One map. Spawns vary, the valley does not.
- Vests change pads and helmet; choosing helmets, vests and backpacks one by one comes next.
- The far mountains and the snow on them are simple.

---

# Older entries: "Speranza Zero"

## Handoff #000 — Project Genesis & Infrastructure Lock
- **Date:** 2026-12-23
- **Milestone:** M0 — Studio Bootstrap
- **Completed:**
  - Completed verified Dec 2026 research into *Escape from Tarkov* (1.0, Steam, Unity 6, 4 Terminal endings, Seasons) and *ARC Raiders* (17M+ copies, UE5, ML locomotion, *Frozen Trail 2.0*, *Ceasefire* PvE, Game Pass).
  - Profiled target hardware: **Samsung Galaxy Z Fold 7** (8.0" `2184×1968` `1.11:1` 120Hz inner display, 6.5" `2520×1080` `21:9` cover screen, Snapdragon 8 Elite / Adreno 830, no S Pen).
  - Locked creative pillars via user interview: Procedural 3D Third-Person OTS + First-Person Tarkov ADS; Fold 7 Dual-Thumb + Gyro + Gamepad API + Cover-Screen Hideout; All 4 Tarkov×ARC pillars fused; 100% pure code.
  - Created GitHub repository: `https://github.com/BDoan/speranza-zero` (public).
  - Provisioned Google Cloud Starter Tier project `quick-filament-64flp` (`us-east1`) + named Firestore Enterprise database `speranza-zero-db`.
  - Authored `README.md`, `docs/RESEARCH.md`, `docs/GAME_DEV_BIBLE.md`, `docs/DECISIONS.md`, `docs/ROADMAP.md`, `docs/HANDOFFS.md`, and `firebase-blueprint.json`.
- **Next Immediate Checkpoint:** Complete **Milestone 1 (Playable 3D Topside Combat & Extraction Vertical Slice)**, audit & deploy `firestore.rules`, deploy live on Google Cloud Run, verify gameplay, and append Handoff #001 + update `README.md`.

---

## Handoff #001 — Milestone 1 Live Playable Checkpoint Shipped
- **Date:** 2026-12-23
- **Milestone:** M1 — Topside Combat & Extraction Vertical Slice
- **Live Playable URL:** `https://speranza-zero-152217429270.us-east1.run.app`
- **Alternate Run URL:** `https://speranza-zero-ecmtymvwlq-ue.a.run.app`
- **GitHub Repository:** `https://github.com/BDoan/speranza-zero`
- **Cloud Infrastructure:**
  - GCP Project: `quick-filament-64flp` (Starter Tier, `us-east1`)
  - Cloud Run Service: `speranza-zero` (revision `speranza-zero-00001-qzc`, `Ready: True`)
  - Firestore Enterprise DB: `speranza-zero-db` (`--free-tier-limited`, `us-east1`)
  - Security Rules Audit: **5/5 PASS** (zero findings; ESLint clean; released to `cloud.firestore/speranza-zero-db`)
  - Firebase Auth: Google Sign-In enabled & authorized for both Cloud Run URLs + `http://localhost`
- **Implemented Systems (100% Pure Code):**
  - Procedural 3D Mediterranean-Brutalist *Dam Overlook* sector (`src/world/damOverlook.ts`) + runtime Canvas2D PBR textures (`src/engine/textures.ts`)
  - Live Procedural 3D Modular Gunsmith (`src/entities/weapons3d.ts`): 3 weapon platforms, 3 optics (Iron, Reflex Holo, 4× Tactical Scope), 3 muzzles (Flash, Brake, Titan Suppressor), 3 barrels, 3 magazines, and 4 Tarkov ammo calibers (HP Flesh, FMJ, AP-M, EMP-Ion)
  - Layered ARC Energy Shield + Tarkov 7-Zone Localized Limb Health & Field Meds (`src/combat/ballistics.ts`)
  - Procedural Articulated Enemies (`src/entities/actors.ts`): *Ticks*, *Wasps* (destructible rotors!), apex *Leaper* (destructible legs + 2.5× rear core weakpoint!), and autonomous *Rival AI Raiders* (*Strider-04* & *Valkyrie-7*) with dynamic ARC combat, **Truce Signal**, betrayal handling, and **Ceasefire PvE** raid toggle
  - Pure-Code Web Audio HRTF Spatial Sound Engine (`src/audio/synth.ts`)
  - Galaxy Z Fold 7 Controls (`src/controls/inputManager.ts`): Dual-thumb touch + drag-to-aim Fire button + Gyroscope fine-aim + Gamepad API + Desktop Pointer-Lock KBM
  - Speranza Hideout Hub, Grid Stash, 2×2 Death-Proof Secure Pouch, Caravan Expedition progress, and Cloud Vault Sync (`src/ui/appUi.ts`, `src/cloud/firebase.ts`)
- **Verification Passed:**
  - `tsc --noEmit && vite build` zero errors (266 kB gzipped client bundle)
  - `node --check server.js` passed
  - `npx eslint firestore.rules` zero errors + independent security auditor score **5/5**
  - Cloud Run `Ready: True`, `RoutesReady: True`
- **Next Milestone Entry Checklist (M2 — Deep Tarkov Fusion):**
  1. Collect Fold 7 playtest feedback on M1 touch ergonomics, camera sensitivity, frame pacing, and gunfeel.
  2. Build visual drag-and-drop 2D physical Grid Stash Tetris (`10×12`) with rotate-on-tap.
  3. Add Speranza Hideout Workbench crafting (forging AP-M/EMP ammo, suppressors, and Shield Mk.III from ARC cores) & 3 Traders with multi-stage contracts.
  4. Add pinch/drag 3D orbital Gunsmith weapon inspection viewer.

---

## Handoff #002 — Milestone 2 Live Playable Checkpoint (*Deep Tarkov Fusion*)
- **Date:** 2026-12-23
- **Milestone:** M2 — Deep Tarkov Fusion (Grid Stash Tetris, Traders & Contracts, Hideout Crafting, Orbital 3D Gunsmith)
- **Live Playable URL:** `https://speranza-zero-152217429270.us-east1.run.app` (user confirmed keeping default `.run.app` URL)
- **Cloud Run Revision:** `speranza-zero-00002-5bt` (`us-east1`, 100% traffic, `Ready: True`)
- **GitHub Repository:** `https://github.com/BDoan/speranza-zero` (`main`)
- **Delivered in M2 (100% Pure Code):**
  - **Physical 2D Grid Stash Tetris (`src/systems/stashGrid.ts`):** True `8×6` Stash + `2×2` Secure Pouch spatial occupancy matrix (`1×1`, `1×2`, `2×1`, `2×2`), tap-to-place collision highlighting, 90° rotation, Auto-Sort Tetris packer, and seamless legacy M1 cloud save coordinate normalization.
  - **3 Speranza Traders & 8 Live Contracts (`src/systems/hideoutData.ts`):** *Shani* (+20% ARC/Intel), *Vittore* (+20% Weapon Parts/Valuables + **1,500 CR Gear Insurance** returning 3,200 CR on KIA), and *Dottore* (+25% Medical Isotopes) with Reputation tiers and auto-tracked raid/craft Contracts.
  - **Hideout Workbench & Med Station Crafting:** Level 1→3 upgrades + 6 salvage recipes (*EMP Ion Charge Kit*, *Class 4 Ceramic*, *Class 5 Titan + Shield Mk.III*, *Caravan Expedition Bulkhead*, *Trauma Bundle*, *Med-Isotope Synthesis*).
  - **Procedural Gunsmith 2.0:** **KESTREL-12** 12-gauge 8-pellet semi-auto combat shotgun (`src/combat/ballistics.ts`, `src/entities/weapons3d.ts`), 360° touch/mouse **Orbital 3D Inspection Stage**, zoom slider, and live **Test-Fire SFX** dry audition.
  - **In-Raid Tactical Telemetry:** Live distance & cardinal bearings to Ascender ALPHA & BRAVO on the top compass bar + mid-raid **BAG [`Tab`]** modal to lock mythic loot into the 2×2 Secure Pouch on the fly.
- **Verification Passed:**
  - `tsc --noEmit && vite build` zero errors (`274.80 kB` gzipped client bundle)
  - `node --check server.js` passed
  - `npx eslint firestore.rules` clean (unchanged 5/5 audited ruleset remains active on `speranza-zero-db`)
  - Cloud Run revision `speranza-zero-00002-5bt` deployed and verified `Ready: True`
- **Next Milestone Entry Checklist (M3 — Living Rust Belt):**
  1. Add **ARC *BASTION*** heavy siege hex-walker boss (destructible dual shoulder turrets + Gatling barrage) and *Escalation* threats: ***FIREFLY*** (flamethrower drone) & ***COMET*** (seismic patrol sphere).
  2. Add **Dynamic Map Conditions**: *Cold Snap* (frostbite meter + indoor shelter warming + procedural snow/frost shader) and *Shrouded Sky Hurricane* (directional wind drag, reduced fog visibility, shield-degrading flying debris).
  3. Upgrade Rival Raider AI into multi-raider encounters with a full **Comms Diplomacy Wheel** (*Hold Fire / Team Up on Bastion / Warn ARC*) and emergent flares.

---

## Handoff #003 — Milestone 2.5 Live Playable Checkpoint (*Rust Belt Visual Overhaul & Custom HUD Layout*)
- **Date:** 2026-12-24
- **Milestone:** M2.5 — Rust Belt Visual Overhaul & Movable/Resizable Touch HUD Editor
- **Live Playable URL:** `https://speranza-zero-152217429270.us-east1.run.app`
- **Cloud Run Revision:** `speranza-zero-00003-rvp` (`us-east1`, 100% traffic, `Ready: True`)
- **GitHub Repository:** `https://github.com/BDoan/speranza-zero` (`main`)
- **Delivered in M2.5 (100% Pure Code):**
  - **Pure-Code PBR Normal Maps & PMREM Sky Reflections (`src/engine/textures.ts`):** Runtime 512×512 Sobel tangent-space PBR normal maps for terrain, formwork concrete, peeling terracotta brick, ribbed corrugated rust-steel, cracked tarmac, military crates, and beveled aerospace white ARC ceramic armor + `createMediterraneanEnvMap(renderer)` golden-hour reflection probe.
  - **Sculpted 3D Terrain, GLSL Sky & Iconic Landmarks (`src/world/damOverlook.ts`):** Analytic vertex-displaced heightfield (`sampleDamTerrainHeight`) with biome vertex colors & outer Apennine mountain rim, GLSL Rayleigh/Mie sky shader with drifting FBM clouds + colossal distant shattered Orbital Ring, curved `ExtrudeGeometry` Italian aqueduct colonnade & overpass arch, angled dam spillway + reflective runoff pool, crashed smoking ARC Drop-Pod crater with pulsing orange strobe, tilted solar arrays, umbrella Stone Pines, and **650 GPU-instanced wind-swaying grass tufts**.
  - **Sculpted Cassette-Futurist Actors & Bunker Armory (`src/entities/actors.ts`, `src/engine/raidEngine.ts`):** Layered-poncho Raiders with rounded visor helmets, bedroll packs, twin shield canisters, and flexing whip radio antennas; curved `LatheGeometry` ARC Wasps with dual ducted-fan shroud rings (trailing orange sparks & smoke when rotors break), curved-carapace ARC Leapers with articulated hydraulic piston legs & HDR caged Fusion Core, curved ceramic Ticks, and a moody **Speranza Subterranean Bunker Armory Bay** behind the 360° Orbital Gunsmith.
  - **Selective HDR UnrealBloom & `ULTRA / 120Hz` Toggle:** Three.js `EffectComposer` + `UnrealBloomPass` + `ACESFilmic` `OutputPass` with a 1-tap `ULTRA` vs `FAST (120Hz)` toggle in Hideout and mid-raid (`localStorage` persisted).
  - **Movable & Resizable Touch HUD Editor (`src/systems/hudLayout.ts`, `src/ui/appUi.ts`, `src/styles/main.css`):** Drag all 9 combat & quick-action HUD buttons anywhere on screen, scale each (`65%–175%`), adjust opacity (`35%–100%`), choose `Default`, `4-Finger Claw`, or `Big Thumbs` presets, and auto-save separate responsive layouts per Galaxy Z Fold 7 form factor (`fold-unfolded`, `fold-cover`, `desktop`)—accessible from **Hideout → Controls** or live mid-raid via the **`HUD`** button.
  - **Living Studio Docs Updated:** Added **Section 8 (Pure-Code Visual Overhaul & PBR Art Direction Spec)** and expanded **Section 7 (Custom HUD Editor)** in `docs/GAME_DEV_BIBLE.md`, added M2.5 to `docs/ROADMAP.md` & `README.md`, and recorded **ADR-010** & **ADR-011** in `docs/DECISIONS.md`.
- **Verification Passed:**
  - `tsc --noEmit && vite build` zero errors (`298.93 kB` gzipped client bundle)
  - `node --check server.js` passed (`/healthz` reports `milestone: "M2.5"`)
  - `npx eslint firestore.rules` clean (unchanged 5/5 audited ruleset remains active on `speranza-zero-db`)
  - Cloud Run revision `speranza-zero-00003-rvp` deployed (6.2 MB upload) and verified `Ready: True`
- **Next Milestone Entry Checklist (M3 — Living Rust Belt):**
  1. Add **ARC *BASTION*** heavy siege hex-walker boss (destructible dual shoulder turrets + Gatling barrage) and *Escalation* threats: ***FIREFLY*** (flamethrower drone) & ***COMET*** (seismic patrol sphere).
  2. Add **Dynamic Map Conditions & Phase 2 Weather Shaders**: *Cold Snap* (frostbite meter + indoor shelter warming + snow/frost shader) and *Shrouded Sky Hurricane* (directional wind drag, storm darkening, lightning flashes, shield-degrading flying debris).
  3. Upgrade Rival Raider AI into multi-raider squads with a full **Comms Diplomacy Wheel** (*Hold Fire / Team Up on Bastion / Warn ARC*) and emergent flares.

---

## Handoff #004 — Milestone 3 Live Playable Checkpoint (*Living Rust Belt* + Fold 7 Chest-Opening Fix)
- **Date:** 2026-12-24
- **Milestone:** M3 — Living Rust Belt (Apex Bosses, Dynamic Weather Survival, Rival Comms Wheel, Phase 2 Combat FX & Fold 7 Chest-Looting Fix)
- **Live Playable URL:** `https://speranza-zero-152217429270.us-east1.run.app`
- **Cloud Run Revision:** `speranza-zero-00004-744` (`us-east1`, 100% traffic, `Ready: True`, `RoutesReady: True`)
- **GitHub Repository:** `https://github.com/BDoan/speranza-zero` (`main`)
- **Delivered in M3 (100% Pure Code):**
  - **Galaxy Z Fold 7 Multi-Touch Chest-Opening Fix (`src/ui/appUi.ts`, `src/styles/main.css`, `src/engine/raidEngine.ts`):** Fixed 5 compounding mobile web issues preventing chest looting on Android Chrome—high-contrast safety-orange `#hud-interact-btn` (`z-index: 23` above `.touch-layer` & movable HUD buttons), dirty-checked DOM text updates so child nodes aren't rebuilt mid-tap, instant `pointerdown` handlers across interact & all 4 quick-action pills (working even while holding the left thumbstick), `4.6m` 2D horizontal reach, clean `InputManager.setActive(false/true)` modal pausing, and a 1-tap **Take All** button.
  - **3 New Apex ARC Bosses & Threats (`src/entities/actors.ts`, `src/engine/raidEngine.ts`, `src/types/game.ts`):**
    - ***ARC Bastion*** (`1,150 HP + 220 Shield`, AC 5, 6-legged siege hex-walker, 4-round Gatling barrage, **2 destructible shoulder turrets**, HDR dorsal reactor core, live Boss Health Bar, mythic *Bastion Reactor Matrix* `11,500 CR` loot).
    - ***ARC Firefly*** (incendiary flamethrower hunter-drone with volatile underbelly fuel tank weakpoint, *Volatile Incendiary Cell* `3,900 CR` loot).
    - ***ARC Comet*** (rolling geodesic patrol orb charging an expanding ground seismic shockwave ring dodgable with roll i-frames).
  - **Dynamic Map Conditions & Phase 2 Weather Shaders (`src/world/damOverlook.ts`, `src/audio/synth.ts`, `src/ui/appUi.ts`):**
    - ***Cold Snap* (`+35% Loot`):** Snow-dusted terrain palette, 780 falling snow particles, frostbite edge vignette & hypothermia damage, plus 3 marked **Warming Shelters** with flickering fire-barrel braziers.
    - ***Shrouded Sky Hurricane* (`+50% Loot`):** Storm GLSL sky with `uLightning` sheet lightning + Web Audio rolling thunder, 780 angled rain streaks, physical crosswind drag, and peak-gust shield debris outside shelters.
  - **Rival Raider Squads & 4-Option Diplomacy Comms Wheel (`src/ui/appUi.ts`, `src/engine/raidEngine.ts`):** 3 autonomous Rival Raiders launching combat sky flares + **COMMS (`G`)** 4-command wheel (*Don't Shoot Truce*, *Focus ARC Boss Rally*, *Trade Med for Salvage*, *Warning: ARC Inbound Flank Cover*).
  - **Phase 2 Visual FX, Props & Contracts (`src/entities/weapons3d.ts`, `src/systems/hideoutData.ts`):** Ejecting bouncing shell casings, sustained-fire glowing overheating barrels, dynamic muzzle & blast point lights, pooled persistent ground scorch decals, camera recoil/blast shake, strung overhead power cables, abandoned rusted utility rover, and 3 new M3 Trader Contracts (*Siege Breaker*, *Titan Slayer*, *Storm Runner*).
  - **Living Studio Docs Updated:** Updated `README.md`, `docs/ROADMAP.md`, `docs/GAME_DEV_BIBLE.md` (v3.0), and added **ADR-012** in `docs/DECISIONS.md`.
- **Verification Passed:**
  - `tsc --noEmit && vite build` zero errors (`47 modules`, `309.35 kB` gzipped client bundle)
  - `node --check server.js` passed (`/healthz` reports `milestone: "M3"`)
  - Pruned production deploy size: `6.2M` (`1.2M dist` + `5.0M node_modules`)
  - Cloud Run revision `speranza-zero-00004-744` deployed and verified `Ready: True`, `BaseImageValidated: True`, `ConfigurationsReady: True`, `RoutesReady: True`
- **Next Milestone Entry Checklist (M4 — Endgame, Multi-Map & 120Hz Fold 7 Mastery):**
  1. Build 2 additional full procedural maps selectable at Deploy: **Buried Plaza** (tight vertical terracotta urban courtyard ruins) and **Pendola Pass** (alpine snowfields + crashed Orbital Frigate hull).
  2. Implement **Caravan Expedition Prestige** (voluntary ARC-style wipe reset unlocking permanent carry-over perks & cosmetic Raider poncho palettes).
  3. Implement the **4 Irreversible Story Endings (*Terminal* Arc):** *Savior, Survivor, Debtor, and Fallen*.
  4. Add Fold 7 **PWA manifest** ("Add to Home Screen" native full-screen app experience), 120Hz adaptive DPR scaler, and final 6.5" Cover-Screen Hideout Companion polish.

---

## Handoff #005 — M3 Hotfix: Verified Mobile Chrome Stacking Context Fix (Chest & Bag Opening)
- **Date:** 2026-12-24
- **Milestone:** M3.0.1 Hotfix — Galaxy Z Fold 7 Touch Layer Stacking & Modal Guard
- **Live Playable URL:** `https://speranza-zero-152217429270.us-east1.run.app`
- **Cloud Run Revision:** `speranza-zero-00005-h22` (`us-east1`, 100% traffic, `Ready: True`, `RoutesReady: True`)
- **GitHub Repository:** `https://github.com/BDoan/speranza-zero` (`main`)
- **Root Cause Diagnosed & Resolved:**
  - On mobile Chromium (Android Chrome / Galaxy Z Fold 7), `position: fixed` on `.raid-hud` automatically creates a `z-index: 0` stacking context even without an explicit `z-index`, trapping both `.hud-top` (`BAG [TAB]`, `HUD`, etc.) and `.center-prompts` (the orange `#hud-interact-btn`) underneath `.touch-layer` (`z-index: 13`), whose transparent `#touch-stick-zone` and `#touch-look-zone` swallowed every tap.
  - **Fix Applied (`src/styles/main.css`, `src/ui/appUi.ts`, `server.js`):**
    1. Stratified explicit sibling z-indices: `.touch-layer` (`z-index: 15`, rendered BEFORE HUD in DOM) < `.raid-hud` (`z-index: 20`) < `.center-prompts` (hoisted out of `.raid-hud` as a direct sibling at `z-index: 25`) < HUD Editor (`30–36`) < `.modal-backdrop` (`z-index: 40`).
    2. Switched `#btn-raid-bag` and `#btn-raid-hud-edit` to `pointerdown` (matching `#hud-interact-btn` and quick pills), removed `this.lastHud` null gate on Bag modal, and added a `350ms` `modalOpenedAt` debounce guard on `#loot-backdrop` clicks to prevent touch-release synthetic clicks from immediately closing a newly opened modal.
    3. Updated `server.js` to send `Cache-Control: no-store` on `index.html` so mobile Chrome never loads stale bundles.
- **Verification Passed:**
  - `tsc --noEmit && vite build && node --check server.js` zero errors (`309.45 kB` gzipped).
  - Live automated Chromium browser verification at Galaxy Z Fold 7 Unfolded viewport (`728×656`) with `Touch Overlay: Forced ON`: verified real coordinate taps on `BAG [TAB]`, `COMMS [G]`, and left-quarter / center / right-quarter of `#hud-interact-btn` (`TAP / [F] OPEN Raider Drop Footlocker` and `OPEN ARC TICK Salvage`, spanning across both `#touch-stick-zone` and `#touch-look-zone`) all opened their modals cleanly, stayed open past 500ms, transferred loot via `Take All` (`BAG 0 → BAG 1`), and produced zero JS errors.
  - Cloud Run revision `speranza-zero-00005-h22` deployed (`6.2M` pruned bundle) and verified `Ready: True`.

