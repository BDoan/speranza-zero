# Sound: what one hears, how it is made, and whose it is

The owner asked for "something fun" instead of ambient music and for "outrageous" sounds, and picked the music from five
short tests: a party song with a brass band for the town and the way home, its beat for the valley, a circus beat for storms
and giants. All of it is original. No song, text or voice of anybody was copied, and it should stay that way.

## What there is

| File in `public/assets/audio` | What it is | Size |
| :--- | :--- | ---: |
| `song.ogg` | The song, 41 bars. Played in town; it starts at bar 33 ("Last lift out!") when the cabin takes you home | 810 KB |
| `prowl-a`, `prowl-b`, `brass-sneak`, `circus-sneak` | Nobody has seen you | 620 KB |
| `brass-hunted`, `circus-hunted`, `brass-fight`, `circus-fight` | Somebody looks for you; somebody has found you | 583 KB |
| `brass-build`, `brass-drop`, `circus-drop` | The lift is almost there; its doors open; a giant is down | 315 KB |
| `sounds.ogg`, `sounds.json` | 266 recorded sounds in 504 takes, one after another, and where each begins. Some go round and round: wind, rain, the river, fire, motors, a disco | 3170 KB |
| `rounds.ogg` | Eight long pieces that are only heard in one place, each packed on its own: the music of a lift, a music box, a polka, three silent films, a projector, a kettle full of corn | 633 KB |
| `voice.ogg` | 154 wisecracks of the player's lifter, each packed on its own. 103 more are written and wait for their recordings | 1115 KB |
| `public/assets/voices`: one file per person, `voices.json` | What 48 rivals, three townspeople, two people from the hotel, the five of the circus and The Foreman say: 1,570 lines, and the "Hip, hip, hooray!" of all five. `album.ogg` is what Grandma reads aloud | 6.8 MB. 88 to 151 KB for each rival, 57 to 117 KB for the others, 331 KB for the album |

What nobody can record (what a hit tells you, shields, the beeps of machines and buttons: 13 sounds) is computed when the game starts
(`src/audio/clips.ts`). Everything that exists out there is a recording.

- **`src/audio/score.ts`** plays the music. Every piece is cut on its bar lines, so any piece can follow any other: a change
  waits for the next bar (after at most 2.4 seconds), loops go round without a gap, and the drums before a lift start so that
  they end when its doors open. The raid only says how heated it is (`Raid.music()`): `tension`, `wild`, `doors`, `faint`.
- **`src/audio/quips.ts`** is the player's lifter, who has something to say about everything: his words (`LINES`), and for each
  of about 110 moments (`MOMENTS`) what fits, how much it matters, and how long and how often he keeps quiet about it. `FIRST`:
  what he says when he puts on a gun, an odd part, a helmet, a vest or a backpack for the first time. His voice is dry and
  close. Never put an echo on it: with one, nobody can tell who is talking.
- **`src/audio/banter.ts`** watches the raid and tells him when such a moment is there: somebody has seen him, the shield is
  gone, the third one down in a row, a room he has never been in. A few others are told where they happen (`quips.say('fell')`).
- **`src/audio/voices.ts`** (`sound.cast`) speaks the lines of everybody else. Somebody's file is fetched when they are about to
  turn up, stays packed, and gives out one line at a time. Voices have a curve of their own over distance, because words have to be
  understood: half as loud after 28 metres. Who gets a word in: `src/ai/chatter.ts` in a raid, `src/engine/gossip.ts` at home.
- **On the beat:** `sound.score.beat` says which piece plays and on which beat it is, as the player hears it. The dancers and
  the welcome follow it. `sound.shout()` plays something at an exact moment of the sound card's clock.
- **`src/audio/sound.ts`** plays everything else, with direction, distance and echo. Walls make it duller, a blast close by
  makes the ears ring, and the music steps back for the loudest things (`DUCK`).
- **Echo** (`ECHOES`): the valley answers late and softly, a room with carpets at once and briefly, a hall of marble long and
  brightly. Three times a second `Raid.walls()` measures how far the walls are, and `Sound.around()` mixes the two kinds of rooms:
  walls 3 m away are a room, 9 m a hall. A new building needs nothing for that but a roof and a name.
- **Furniture** (`HEARD` in `src/fx/furniture.ts`): what the hotel's things sound like when they are shot, 22 sounds. The radio plays
  our own song through a tin loudspeaker (`tin()` in `mix.py`), so a new song means mixing again.
- **Furniture that breaks** (`ruins()` in `mix.py`) has 15 more. Parts that land: `land-wood`, `land-metal`, `land-soft`, `land-glass` and `on-sand`. Things that
  give way: `break-wood`, `break-metal`, `nail` and `picture-falls`, `door-creaks` and `door-falls`, `chain-snaps` and `chandelier-falls`. What takes off:
  `foam` and `takes-off`. A chair is a dozen parts, so `Ruins` lets only a few of them be heard.
- **What a storm carries by** (`src/fx/gale.ts`) has seven sounds of its own, `gale-*`: a ball that bounces and one that loses its air, cloth,
  the tent, a balloon, and the bell and the wheel of a unicycle.
- **The machine hall in the dam** has ten sounds before it is open: `main-switch`, `lamps-on` (once for each row of lamps), `vault`,
  `wake` (a machine starts), `generator` and `turbine` (round and round), `drip` and `groan` (now and then, the dam under the lake),
  `shift-horn` (the whole valley hears it) and `muzak` (round and round, for its lift: `lounge()` in `mix.py` plays the notes of our song's
  horns as a bossa nova, on a tired tape and through a broken loudspeaker).
- **Things to throw** have twelve sounds (`gadgets()` and `disco()` in `mix.py`): `bonk` on a head; `splat` and `slip` for the peel; `squeak`, `quack` and
  `peep` for the duck and her children; `freeze`, `snowman` (with sleigh bells), `thaw` and the waltz of a `musicbox` for the winter under glass;
  `scratch`, when the needle goes from the game's own music to another record, and `disco`, which is on that one. The disco has 120 beats a
  minute and has to start on its first beat (`sound.loop('disco', 0)`), as the ball flashes and everybody dances to it.
- **What was computed for want of a recording** until handoff #033 is in `leftovers()` in `mix.py`: 25 sounds, from an empty gun to the river.
  Two of them are instruments and have to keep their pitch, because the game plays them faster or slower to make other notes:
  `brass` is the B flat below middle C (233 Hz), `jack-note` the C above it (523 Hz). `millrace-up` takes 0.66 seconds to its full
  speed, as the gun does, and `millrace-spin` goes on at that pitch.
- **The generator on the crane** (`rotor()`): `sling-snaps` is one of its two slings that tears, the other one 1.05 seconds later (`LURCH` in
  `src/world/rotor.ts`), and the air while it falls. `rotor-falls` is what comes then: 40 tons on an open turbine. The music steps back for that.
- **Guns there is only one of** (`ownguns()`) have 18 sounds for what they do besides shooting: `till`, `drum`, `again`, `shush`, `boing`, `bowl`, `stamp`,
  `shutter`, `chord-1` to `chord-3`, `drop`, `bus`, `gavel`, `snore`, `shrink`, `card` and `like`. Some begin before their blow, so start them
  early: `again` hits at its very end, `stamp` after 0.09 seconds, `drop` after 0.35 and again after 0.95, and `bus` blows its horn after 0.3 and is
  closest after 1.0.
- **A navigation system** turns people round. `gps-1` to `gps-6` are its six lines, each with a name of its own, so that the words on the screen can be the ones one hears:
  "Recalculating.", "Make a U-turn when possible.", "You have arrived. Just not here.", "Please turn around. And keep going.", "Your destination is
  behind you.", "Wrong way. Again." `tools/audio/gps.py` speaks them (Kokoro, a voice of its own between `af_heart` and `bf_emma`).
- **What stands about in the valley** (`traffic()`): the signals of a car, a lorry and a bus (`motor-horn`, `motor-beep`, `motor-bell`) and the chime of an open
  door (`motor-chime`), bullets in sheet metal (`motor-hit`), the radiator that boils until the bang (`motor-boils`, 2.65 seconds, played so fast or slow that it
  ends with it), what comes down again (`motor-falls`, `motor-lands`), wheels (`motor-tyre`), a lamp post (`post-creaks`, on the ground after 2.2 seconds, `post-falls`)
  and a solar panel (`short-circuit`).
- **The vehicles speak.** `car-1` to `car-4`, `car-fire`, `car-after`, and the same for `truck` and `bus`; the words are in `src/fx/traffic.ts`. `tools/audio/machines.py` says
  them with Kokoro in three voices: `af_nova` with `af_sarah` in the dashboard, `am_onyx` with `bm_george` behind the grille, `bf_isabella` with `bf_emma` over the seats.
  Whatever a thing says, these and the navigation system, is in `SPOKEN` in `sound.ts`: it carries far, the band steps back as long as it lasts, and the
  mountains hardly answer, because nobody understands words with an echo on them.
- **Balloons** (`balloons()`), for more of the guns there is only one of: `inflate` (0.47 s: a head fills with air), `pfft` (1.3 s, two takes: it leaves again) and
  `baa` (0.6 s, three sheep to count). `pfft` is no recording: `lips()` works out how rubber opens and shuts that air has to push open, a little
  different every time.
- **For the town of Stillwater** (`town()`), before it is open: `train-rolls` (round and round, heard from 130 m), `train-brakes`, `level-crossing` (round and round), `cow`,
  `church-bell`, `wheel-rolls` (round and round), `squash` and `polka` (round and round: eight bars of our own for accordion, tuba, drums and a cow, written as notes).
- **The cinema of Stillwater** (`cinema()`). Round and round: `projector` (3.00 seconds, 16 pictures each), `film-love` (28.08 s: 16 bars of a waltz of 1.755 s each on a tired
  piano, with the same wrong note every time), `film-horror` (16.00 s: an organ chord every two seconds, a bent saw, and at 12.0, 12.5 and 13.0 s the monster, which is a
  magnet), `film-slides` (16.00 s: bars of two seconds; the machine falls asleep a little more with each picture and is woken by the clack of the next one at 0, 4, 8 and 12 s) and
  `popcorn` (4.00 s). Once: `film-tears` (3.2 s: the strip rips and slaps against the reel, slower and slower), `popcorn-bursts` (2.3 s: the lid goes after 0.42 s, and lands after
  1.05 s), and an audience of ten small machines with whistles and buzzers for voices (`machine()`): `crowd-aww` (two takes of 1.8 s), `crowd-boo` (2.0 s, with stamping feet), `crowd-scream`
  (2.6 s, and away they run) and `crowd-claps` (2.5 s). Start the films with `sound.loop('film-love', 0)` at the moment of their first picture: then music and pictures stay together.
- **Paper that is torn in two** (`rip`, three takes) for the letters with the bill.
- **Somebody else's music** (`BANDS` in `sound.ts`: films, polka, disco, lift, music box) makes the raid's own band step back, the louder it is at the ear the more (`Score.guest`).
- **Nine sounds of odd parts and household guns** (`cock`, `coin`, `gun-riveter`, `alarm`, `gun-stoker`, `gun-breakwater`, `gull`, `umbrella`, `carried`) exist twice in
  `mix.py`: in `household()` out of recordings that were made for them and are not here yet, and in `found()` out of free ones, which are heard until then.
- **Feet** (`Sound.foot()`) sound like what they stand on, rivals' too: ground, stone, metal, wood, and snow outdoors in a cold snap.
- Music and voice are fetched after the game has started. Without them it plays on in silence.
- Of the voice only the bytes are kept. A line is unpacked in the quarter of a second before it is said: all 334 seconds
  unpacked would take 64 MB.
- The same goes for `rounds.ogg`: `sound.loop()` unpacks such a piece when somebody comes near enough to hear it (it takes a computer 50 ms at most) and forgets it when the last one stops.
  A loop out of earshot does not run at all. Whoever comes back hears it where it would be by then.
- `sounds.ogg` is unpacked as a whole when the game starts, and its 583 seconds take 112 MB. So whatever is long and only heard in one place belongs into `ROUNDS` in `mix.py`.
- Unpacked music takes 23 MB for each minute, so only what the moment needs is kept unpacked (`Score.need()`), about 65 MB at
  most.

## Changing it

- **A sound that is recorded:** `python tools/audio/mix.py` mixes all of them anew from `tools/audio/takes` and
  `tools/audio/free` and brings each to its loudness. A phone's speaker plays next to nothing below 180 Hz, so basses get
  overtones and loudness is measured above that line. Several places for one name in `sounds.json` are takes of the same
  sound; the game never plays the same one twice in a row.
- **A new sound:** one entry in `mix.py`, then `sound.play('name', place)`. How far it carries: `REACH` in `sound.ts`. Put a new group at the
  end of the list in `main()`: all groups draw their noise from one source, so everything before it stays as it is, to the last bit.
- **A recording that is not here yet** stops nobody: `mix.py` leaves out what is made of it and says so. A name that has no sound is simply not heard.
- **A sound that goes round and round:** `endless()` in `mix.py`, `sound.loop('name')` in the game. If it is long and only heard in one place, add its name to `ROUNDS`. Such a one cannot be played with `sound.play()`.
- **Music that we play ourselves** (the lounge, the music box, the disco) is written as notes in `mix.py`. `played('strings', 76, 0.5)` is a note of an
  orchestra: `BAND` in `tools/audio/bank.py` says which instruments and notes are here. For another one add it there and run
  `python tools/audio/bank.py FluidR3_GM.sf2`; where to get that file (148 MB, free) is written at its top.
- **Does it sound like what it should be?** Whoever cannot listen can ask a sound recogniser: YAMNet (`yamnet.tflite` of MediaPipe,
  4 MB, with the Python package `ai-edge-litert`) or `ast-finetuned-audioset`. Both are free and run without a graphics card.
  Play everything to it at the same loudness, about -20 dB: at full level it takes a snore for a lorry.
  Repeat the sound with uneven pauses, take away everything below 250 Hz as a phone does, and compare with the old one. It
  took our computed footsteps for a drum machine, the wind for the sea and the quiet guns for breaking glass. It cannot say what
  is good. And measure how loud it is to the ear (A-weighted) next to what it replaces.
- **What a rival says:** the words are in `src/config/lines.ts`, how somebody sounds in `WHO` of `tools/audio/voices.py`, how a
  moment is said in `HOW`. After a change `python tools/audio/voices.py <work> public/assets/voices [names]` records what is
  new and packs those people again. It needs no graphics card and about two seconds for each line. Some of these voices swallow
  the first sound of a line that begins with s, f, h, sh, ch, th, p, t or k ("quad" for "squad"): `spoken()` measures the first
  breath, and if it is too soft, says the line again with a short pause before it.
- **Sounds that are not words** ("Mm", "Hm", "Mwah", "Hiii") have no entry in the voices' dictionary, which spells them out: "em em". `NOISES` in `voices.py` says how they
  are spoken. A "Shhh!" is half a second of noise in the colour of that voice's own "sh" (`shush()`). Whoever writes a new noise adds it there, and then asks a speech
  recognizer what it hears.
- **A new wisecrack:** a take in `tools/audio/takes`, where it begins and ends in `LINES` of `mix.py`, its words in `LINES` and its
  moment in `MOMENTS` of `quips.ts`. Our own jokes only, none from other games. For the same man again: give the model a dozen
  seconds of `takes/voice.ogg` to listen to, and compare the voices afterwards.
- **New music:** 100 beats a minute in E minor (the circus: 140, D minor), cut on bar lines with 0.25 seconds before the first
  one, an entry in `PIECES`.
- **Listening without a phone:** `await test.listen(60)` in `/dev/raid.html` plays a raid with the bot and gives back a WAV
  file, faster than real time.

### So that he stays funny

He talks for about a fifth of a raid, six lines a minute in the middle of it all and fewer when it is calm. These rules keep
him from getting on one's nerves (`Quips.say()`):

- What weighs more goes first, and of two that weigh the same the one that came first. After each line he keeps quiet for a
  while (`BREATH`), except when something heavier happens.
- First come the lines he has never told, then those he told longest ago. The list goes on from one visit to the next (`sz_told_v1`).
- A joke of more than 1.8 seconds comes again only after 40 other lines, which is about one raid. Rather he says nothing. What he
  says about a new piece of gear comes again only after 120.
- He finishes his sentence, unless it is urgent. When he only talks to himself, enemies may interrupt him, loot may not.
- Whoever has heard enough: SETTINGS, "Wisecracks".

## Whose it is

| What | From | Licence |
| :--- | :--- | :--- |
| Music | made for this game with ElevenLabs Music v2.5 through Higgsfield, cut and levelled by us | for this game; not free to reuse, and not for music libraries |
| Voice of the player's lifter | made for this game with Seed Audio through Higgsfield | for this game |
| Recorded sounds (`tools/audio/takes`) | made for this game with Mirelo Text to SFX 2 through Higgsfield, mixed by `mix.py` | for this game |
| Cash register, springs, applause, bites, bubbles, clown's horn, clock, frying pan, laugh, gull, squish, wings (`cash-1`, `spring-*`, `applause`, `eat-*`, `bubbles-*`, `bicycle_horn-1`, `clock_tick-*`, `frying`, `laugh-1`, `seagull-4`, `squish-2`, `wing_flap-2`) | npm `game-sound-effects` 0.2.5 (Kenney, OpenGameArt, Freesound) | CC0 1.0 |
| Feet, falls and blows (`step-concrete-*`, `step-grass-*`, `step-snow-*`, `step-wood-*`, `soft-heavy-*`, `punch-heavy-*`, `plate-*`, `metal-light-*`, `wood-medium-*`, `generic-light-1`), cloth, leather, latches and doors (`cloth-*`, `gear`, `leather*`, `click-metal`, `latch-metal`, `creak-*`, `door-*`), tape (`tape`) | Kenney: Impact Sounds, RPG Audio, Casino Audio; npm `game-sound-effects` 0.2.5 | CC0 1.0 |
| `blades`, `breath-2`, `campfire-*`, `chain`, `crash`, `drill`, `gust`, `motor`, `rain-*`, `reload-*`, `shatter`, `steam`, `typewriter-*`, `unlock`, `zip` | OpenGameArt; npm `game-sound-effects` 0.2.5 | CC0 1.0 |
| Steel stairs (`step-metal-*`) | mypantsfelldown, freesound.org 398937, from Minetest Game 5.6.1 | CC0 1.0 |
| Gravel (`gravel-*`, `grit-*`) | lolamadeus, freesound.org 179341, from Minetest Game 5.6.1 | CC0 1.0 |
| Chopping wood (`chop-*`) | Sheyvan, freesound.org 476113, from Minetest Game 5.6.1 | CC0 1.0 |
| Hall and furniture: `anvil`, `balloon`, `bed`, `bulb`, `clang`, `clave`, `door-creak`, `drip-*`, `drum`, `gong`, `keys-*`, `leaves-1`, `nail`, `plate`, `popper`, `pot-lid`, `roller-door`, `squeak`, `switch`, `tap`, `trunk`, `tyres`, `workshop`, `zip-2`, `zip-3` | npm `@storytype/sounds-earshot` 1.6.1: [earshot](https://github.com/Leonxlnx/earshot) by Leon Lin, who renders them anew from CC0 recordings by BigSoundBank (Joseph Sardin), Breviceps, freesoundjon01, Joao_Janz, Kenney, Lightnessko, qubodup, richwise, Streety and Versilian Studios | MIT, its text is in `public/licences.txt` |
| `bottle-3`, `cowbell`, `crate`, `desk-bell`, `hand-bell`, `piano`, `splash`, `tinkle`, `tock`, `tubular-bell` | the same package, computed by earshot | MIT, as above |
| Storm and lounge: `ball-bounce`, `ball-kick`, `rim`, `shaker`, `ship-horn`, `whoosh-cloth` | the same package, from CC0 recordings by BigSoundBank, coalcon, Karoryfer Samples, SoundsExciting and Versilian Studios | MIT, as above |
| `brush`, `electric-piano`, `swipe-cloth`, `upright-bass`, `vibraphone`, `whoosh-gust` | the same package, computed by earshot | MIT, as above |
| `bicycle-bell`, `sheep-1`, `sheep-2` | npm `game-sound-effects` 0.2.5 (OpenGameArt) | CC0 1.0 |
| Things to throw: `chirp-robin`, `clap-group`, `duck-quack`, `ice-crack`, `ice-cubes`, `knock-hollow`, `pop-mouth`, `step-powder` | earshot, from CC0 recordings by BigSoundBank, BlueSiren, florianreichelt, Mrguff, OZØNA and Versilian Studios | MIT, as above |
| `cork-pop`, `wood-block` | the same package, computed by earshot | MIT, as above |
| Leftovers: `chainsaw`, `freewheel`, `fridge-hum`, `grinder`, `heart-beat`, `kettle-whistle`, `stream`, `vacuum-cleaner`, `whoosh-low`, `whoosh-spin`, `wings-flap` | earshot, from CC0 recordings by AO-SoundPawz, BigSoundBank (Joseph Sardin), Capashen, crharvey12, DJT4NN3R, Kinoton, ohrpilot and Sadiquecat | MIT, as above |
| Furniture that breaks: `drain-gurgle`, `drink-pour`, `drop-sack`, `floor-creak`, `hammer-drop`, `impact-slam`, `knock-table`, `land-wood`, `metal-drop`, `nail-drop`, `plate-break`, `rocket-launch`, `slam-door`, `step-floorboard`, `trap-snap`, `waves-sand` | earshot, from CC0 recordings by BenjaminNelan, BigSoundBank (Joseph Sardin), Capashen, DJT4NN3R, Kenney, Kinoton, lorenzgillner, qubodup, Sadiquecat and thatkellytrna | MIT, as above |
| `break-glass`, `break-rock`, `hit-wood`, `land-soft` | the same package, computed by earshot | MIT, as above |
| Guns there is only one of: `bass-drum`, `car-horn`, `car-passes`, `cash-register`, `frame-drum`, `gavel`, `slapstick`, `snore`, `tom-floor`, `tractor` | earshot, from CC0 recordings by BigSoundBank (Joseph Sardin), clubmydia+, Karoryfer Samples, Versilian Studios, vsco and Zott820 | MIT, as above |
| `card`, `jump-spring`, `singing-bowl`, `stamp` | the same package, computed by earshot | MIT, as above |
| Dogs: `breath-pant`, `dog-bark`, `dog-small`, `puppy-whimper`, `toy-squeak`, `wolf-howl` | earshot, from CC0 recordings by BigSoundBank (Joseph Sardin), Breviceps, giddster, i_o_i, JoseAgudelo and qubodup | MIT, as above |
| Odd parts and household guns: `coins-floor`, `doorbell`, `fire-whoosh`, `flag`, `pig`, `rooster`, `stapler` | earshot, from CC0 recordings by BigSoundBank (Joseph Sardin), egomassive, EpicSoundEffects, martian and qubodup | MIT, as above |
| Valley and town: `brake-drum`, `cow`, `elevator-ding`, `fly`, `impact-car`, `sheep`, `skateboard`, `splash-plunge`, `subway`, `train-passes`, `truck-reverse`, `water-plop` | earshot, from CC0 recordings by BenjaminNelan, BigSoundBank (Joseph Sardin), Bruno_Garcez, dslrguide, idomusics, Kenney, Qvantor, rombart, TRP, Versilian Studios, visionear and XfiXy8 | MIT, as above |
| Cinema and letters: `bubblewrap-pop`, `can-drop`, `flick-paper`, `pan-sizzle`, `paper-ball`, `paper-rip`, `pot_lid-set`, `saucepan-hit`, `washing_machine-spin`, `yawn-person` | earshot, from CC0 recordings by BigSoundBank (Joseph Sardin) | MIT, as above |
| `hit-metal`, `pop-soft`, `shutter-film`, `shutter-quick`, `tick-metal` | the same package, computed by earshot | MIT, as above |
| `quake` | the same package, computed by earshot | MIT, as above |
| `glass-heavy-*`, `glass-light-*`, `tin-*`; `dig`, `hammer-crack`, `hammer-hit`, `smash-*` | Kenney: Impact Sounds; npm `game-sound-effects` 0.2.5 | CC0 1.0 |
| `bird-1`, `bird-5` | npm `game-sound-effects` 0.2.5 (OpenGameArt) | CC0 1.0 |
| `ice-1` to `ice-4`, `squish-3` to `squish-5` | npm `game-sound-effects` 0.2.5 (OpenGameArt) | CC0 1.0 |
| Strings, brass, bass, two guitars, drums, music box, harp, celesta, recorder, accordion, tuba, a tired piano, an organ, a vibraphone, a ukulele, a double bass (`band-*`), single notes taken out by `bank.py` | Fluid R3 GM by Frank Wen and friends, from Ubuntu's package `fluid-soundfont-gm` | MIT, its text is in `public/licences.txt` |
| `bottle-1`, `bottle-2`, `dishes-3`, `flush`, `leaves-2`, `leaves-3`, `paper-*`; `coins`, `pot` | npm `game-sound-effects` 0.2.5; Kenney: RPG Audio | CC0 1.0 |
| Wind (`wind`) | Felix Blume, freesound.org 217506, from Blanket 0.8.0 | CC0 1.0 |
| Fireplace (`fireplace`, eight seconds of it) | ezwa, soundbible.com 1543, from Blanket 0.8.0 | public domain |
| Coins, fireworks, whoosh (`whoosh-fast`) | npm `sfx-brain-kit` 1.0.1 | CC0 1.0 |
| Record that is spun back | samples of Sonic Pi (`vinyl_backspin`) | CC0 1.0 |
| Trombone, sad and otherwise (`trombone-*`) | VSCO 2 Community Edition, Sam Gossner and Versilian Studios | CC0 1.0 |
| Voices of rivals and townspeople (`public/assets/voices`) | made for this game with Kokoro-82M, a free speech model that runs on any computer (weights: npm `kokoro-fp32a-shards`, `-b-`, `-c-` 1.0.0; speakers: npm `kokoro-js` 1.2.1), then changed by `tools/audio/voices.py` | model Apache 2.0; the recordings: as this repository |
| The navigation system (`tools/audio/takes/gps-*`) | made for this game with the same model by `tools/audio/gps.py` | as above |
| The car, the lorry and the bus (`tools/audio/takes/car-*`, `truck-*`, `bus-*`) | made for this game with the same model by `tools/audio/machines.py` | as above |
| Everything computed in `src/audio` | made for this game | as this repository |

Rules for more: CC0 (or MIT with its text in `public/licences.txt`), or made for this game. Good places to look: Ubuntu's archive
(`minetest-data`, the sources of `blanket`, and `fluid-soundfont-gm` with 189 instruments and drum kits) and npm (`@storytype/sounds-earshot` has 922 sounds with the names of all who recorded them).
Read the licence of every single file: next to those above lie others that ask for more. Sound libraries that are licensed for videos only (such as the Epidemic Sound tool
inside Higgsfield) may not be used. Prompts go into the list below. Using credits the owner already has is fine for what free
sources do not offer; buying more is not.

## Prompts

### Music

Model `elevenlabs_music_v2_5`. Pieces were cut from C, D, E and F; A and B were tests that were not picked.

**A, "Heist band"**, 120 s, not used:

> Instrumental soundtrack for a fun, cocky action game about scavengers who sneak into a robot-guarded dam, grab the loot and race for the last cable car out. Funky heist-movie groove meets 1990s big beat. Exactly 112 BPM, 4/4, E minor, locked to a click: no tempo changes, no key changes, no fade-in. Live funk drum kit with crisp breakbeats, fat fuzzy electric bass playing one catchy two-bar riff that everything is built on, twangy surf guitar with spring reverb, wah clavinet, punchy horn section stabs, cowbell and hand percussion. Tight, dry, punchy modern mix. Structure: 0:00 to 0:34 sneaking: only the bass riff played softly, finger snaps, shaker, closed hi-hat and a few sly muted guitar notes, no full drums. 0:34 to 0:51 hunted: the breakbeat kicks in under the same riff and clavinet chops join. 0:51 to 1:25 all-out fight: huge breakbeat drums, distorted bass, blaring horn stabs and a wild twangy surf guitar lead over the same riff. 1:25 to 1:43 build-up: snare roll, rising horns, tension climbing bar by bar. 1:43 to 2:00 the drop: the biggest, most triumphant version of the theme, then a hard stop on one last horn hit.

**B, "80s synth funk"**, 90 s, not used:

> Instrumental soundtrack for a fun, over-the-top arcade action game with giant robots. Retro 1980s synth funk meets modern electro rock. Exactly 120 BPM, 4/4, A minor, locked to a click: no tempo changes, no key changes, no fade-in. Bouncy slap bass and fat analog synth bass playing one catchy two-bar riff, big gated snare, punchy electronic drums, talkbox-style lead synth, bright synth brass stabs, crunchy distorted guitar power chords. Playful, swaggering, high energy, tight punchy modern mix. Structure: 0:00 to 0:16 sneaking: just the bass riff, finger snaps and ticking hi-hat. 0:16 to 0:32 hunted: drums kick in, synth chops join. 0:32 to 1:04 all-out fight: huge drums, distorted guitars, synth brass stabs and a wild lead synth over the same riff. 1:04 to 1:12 build-up with a snare roll and risers. 1:12 to 1:30 the drop: the biggest version of the theme, then a hard stop on one last hit.

**C, "Brass party beat"**, 108 s, `brass-*`:

> Rowdy, funny party rap beat with a live brass band, for a comedy heist game full of robots. Instrumental: no rapping and no singing, only a crowd shouting hey now and then. Exactly 100 BPM, 4/4, E minor, locked to a click: no tempo changes, no key changes, no fade-in. Booming 808 bass with slides, stomping kick, hard claps, skittering hi-hats, tubas and trombones, bright trumpets playing one big catchy two-bar riff that everything is built on, cowbell. Swaggering, goofy, huge, made for jumping at a festival. Loud, tight, punchy modern mix. Structure: 0:00 to 0:19 sneaking: only a tiptoeing tuba line, finger snaps and quiet hi-hats. 0:19 to 0:38 hunted: 808 bass and claps drop in under the same riff. 0:38 to 1:17 all-out fight: the full brass band blasts the riff over pounding drums with crowd shouts. 1:17 to 1:26 build-up: snare roll and rising horns. 1:26 to 1:46 the drop: the biggest version of the riff, then a hard stop on one last horn hit.

**D, "Circus trap beat"**, 80 s, `circus-*`:

> Demented circus trap beat for a comedy heist game full of robots: dark, goofy and dangerous at the same time. Instrumental, no singing and no rapping. Exactly 140 BPM with a half-time beat, 4/4, D minor, locked to a click: no tempo changes, no key changes, no fade-in. A wheezing circus organ, plucked strings, bassoon and xylophone play one catchy, sneaky two-bar melody that everything is built on; then distorted 808 bass, knocking trap drums, rolling hi-hats, gang shouts and big ugly trombones take it over. Loud, tight, punchy modern mix. Structure: 0:00 to 0:14 sneaking: only plucked strings, bassoon, xylophone and finger snaps. 0:14 to 0:27 hunted: 808 and trap drums drop in under the same melody. 0:27 to 0:55 all-out fight: distorted 808, huge drums, trombones blasting the melody, gang shouts. 0:55 to 1:02 build-up: snare roll and a rising circus organ. 1:02 to 1:16 the drop: the biggest, craziest version, then a hard stop on one last hit.

**E, the song**, 100 s, `song`:

> Rowdy, funny party rap song with a live brass band, exactly 100 BPM, E minor. Booming 808 bass, stomping kick, hard claps, one big catchy trumpet riff, tuba, cowbell. A charismatic, gravelly male rapper with a grin in his voice, quick bouncy flow, goofy ad-libs, a crowd shouting back, and a raspy half-sung hook. Clean words. Loud, punchy modern mix. A silly story about sneaking into a dam full of clumsy robots, stealing the toaster and catching the last cable car home. Lyrics: [Intro] Hey! Hey! Hey! Hey! Yo, who left the door open at the dam? [Verse 1] I walked in the dam like I'm paying the rent / Muddy boots, big grin, no clue where I went / Got a toaster, a lamp and a bucket of screws / And a sandwich I found, and I'm wearing your shoes / Little tin spider wanna nibble my ankle / I popped him like popcorn, I told him I'm thankful / Backpack jingle like a drawer full of spoons / I've been raiding this kitchen since a quarter past noon [Hook] Last lift out! (Hey!) Last lift out! (Hey!) / Hold that door, I got a fridge on my back now! / Last lift out! (Hey!) Last lift out! (Hey!) / Get on, get on, we are never coming back down! [Verse 2] Big rusty robot with an arm like a blender / Tripped on his own foot, return him to sender / Thirty-nine rockets and he missed every one / I was tying my laces, I was having my fun / Siren goes wee-oo, the bell goes ding / I got one minute left and I'm keeping the thing / Grandma on the balcony, yelling my name / Did you bring me a microwave? Grandma, same! [Hook] Last lift out! (Hey!) Last lift out! (Hey!) / Hold that door, I got a fridge on my back now! / Last lift out! (Hey!) Last lift out! (Hey!) / Get on, get on, we are never coming back down! [Outro] Wait, who's got my sandwich?

**F, "Prowl"**, 96 s, `prowl-*`:

> Instrumental background groove for quietly exploring an abandoned dam full of robots in a funny heist game. Exactly 100 BPM, 4/4, E minor, locked to a click: no tempo changes, no key changes, no fade-in, no fade-out, no big hits, no build-ups. The same live brass band and 808 world as a rowdy party rap beat, but on tiptoe: a sly muted trombone, a tiptoeing tuba line, upright bass, finger snaps, brushes, soft shuffling hi-hats, a lazy wah guitar, a whistled melody now and then, lots of space. Laid-back, cheeky, sneaky and cool, never sleepy and never ambient. Every eight bars one new playful idea comes in and another goes away, so that it does not get boring. Dry, warm, tight modern mix. No vocals, no singing, no rapping.

### The lifter's voice

Model `seed_audio`. The first recording, `takes/voice`:

> One man, a loud, gravelly, charismatic party rapper and hype man with a huge grin in his voice, shouts short lines for a comedy video game like an over-excited wrestling announcer. Every line is shouted with maximum energy, swagger and humour. After each line there is one full second of silence. Dry studio recording, no music, no background noise, no audience. The lines, in this order: "Let's go shopping!" ... "Double scrap!" ... "Triple toaster!" ... "Scrap party!" ... "Somebody call a mechanic!" ... "Warranty void!" ... "Timberrr!" ... "Uh oh. Big one!" ... "Ooh, shiny!" ... "Finders keepers!" ... "Jackpot!" ... "You're leaking, buddy!" ... "Here comes the weather!" ... "Last lift out! Move it, move it!" ... "Going up!" ... "And that's how you rob a dam!" ... "Well. That happened."

More of the same man. `@Audio 1` is a cut of 12.5 seconds from the recording above; the files are `takes/jokes-a` to `jokes-s`.

**a**

> The man in @Audio 1, with exactly the same loud, gravelly, charismatic voice, is the wisecracking hero of a comedy video game. In the middle of a wild fight against clumsy robots he shouts short jokes, gleeful and cocky, with a huge grin in his voice. After each line there is one full second of silence. Very close microphone, completely dry studio recording: no echo, no reverb, no music, no background noise. The lines, in this order: "I'm just browsing!" ... "Oh, now you're awake!" ... "Relax! I only want your insides!" ... "Bad spider! Bad!" ... "You're grounded!" ... "Strike!" ... "Bad kitty!" ... "That's gonna take two trips!" ... "Right in the warranty!" ... "Some assembly required!" ... "Oops! You dropped your everything!" ... "And stay scrap!" ... "Recycled!" ... "Catch!" ... "Special delivery!"

**b**

> The man in @Audio 1, with exactly the same loud, gravelly, charismatic voice, is the wisecracking hero of a comedy video game. He shows off after knocking down giant robots, full of swagger, like a showman who loves his own jokes. After each line there is one full second of silence. Very close microphone, completely dry studio recording: no echo, no reverb, no music, no background noise. The lines, in this order: "Dinner is served!" ... "Who ordered slices?" ... "Here comes the electric bill!" ... "Subtle." ... "Dibs on the backpack!" ... "Nothing personal! I just like your hat!" ... "Should've picked a different hobby!" ... "Oh, good. It has a gun on its gun." ... "That's a lot of robot!" ... "Missed me, sky!" ... "Wait, wait, wait, wait, wait!" ... "My ride's here!" ... "Two stars! Too many robots!" ... "Bye, toasters! Thanks for everything!"

**c**

> The man in @Audio 1, with exactly the same gravelly, charismatic voice, is the wisecracking hero of a comedy video game. Everything is going wrong for him: he is out of breath, getting hurt, reloading in a hurry, in comic panic, and he still cracks jokes about it. After each line there is one full second of silence. Very close microphone, completely dry studio recording: no echo, no reverb, no music, no background noise. The lines, in this order: "Hold that thought!" ... "Commercial break!" ... "Refill, please!" ... "Who designed this thing?" ... "Empty! Can I throw it?" ... "Click? Click is bad!" ... "Ow! My favorite kidney!" ... "It's fine! I've got more blood at home!" ... "Medic! Oh, right. That's me." ... "I'm leaking! Is red bad?" ... "Hey! I just paid that off!" ... "Found the floor!" ... "Stairs are for cowards! Ow."

**d**

> The man in @Audio 1, with exactly the same gravelly, charismatic voice, is the wisecracking hero of a comedy video game. Nobody is around, so he talks to himself while he rummages through old junk: relaxed, dry, deadpan, amused, clear and close to the microphone, not shouting. After each line there is one full second of silence. Completely dry studio recording: no echo, no reverb, no music, no background noise. The lines, in this order: "Good as used." ... "Mmm. Expired." ... "Junk. Beautiful junk." ... "This goes with nothing I own. Perfect." ... "Is it a sandwich? It's not a sandwich." ... "Grandma's gonna love this." ... "My bag says no. My heart says more." ... "Has anybody seen my sandwich?" ... "I'm not lost. I'm exploring. Loudly." ... "Nice place. Needs curtains. And fewer murder robots." ... "If I were a toaster, where would I hide?" ... "Note to self: bring snacks." ... "Did I leave the stove on? Do I have a stove?" ... "Ooh. Free soap."

**e**

> The man in @Audio 1, with exactly the same loud, gravelly, charismatic voice, is the wisecracking hero of a comedy video game about scavengers and clumsy robots. He walks in like he owns the place, and he takes his bow on the way out: warm, funny, very sure of himself. After each line there is one full second of silence. Very close microphone, completely dry studio recording: no echo, no reverb, no music, no background noise. The lines, in this order: "Morning, robots! Did you miss me?" ... "Nobody touch anything! That's my job!" ... "Empty bag, big dreams!" ... "In, grab everything, out. What could go wrong?" ... "Cold! Cold! My eyebrows are crunchy!" ... "I'd like to thank my backpack." ... "Same time tomorrow?" ... "Tell my sandwich I loved it." ... "I regret nothing! Okay, one thing." ... "I'd like to speak to the manager!"

**f**

> The man in @Audio 1, with exactly the same gravelly, charismatic voice, is the wisecracking hero of a comedy video game about scavengers and clumsy robots. He is cheeky, warm and quick, a likeable rascal who calls out to people. After each line there is one full second of silence. Very close microphone, completely dry studio recording: no echo, no reverb, no music, no background noise. The lines, in this order: "Easy! I'm not here to fight!" ... "Stay close. We go together." ... "Don't shoot! I'm allergic!" ... "Let's be friends. You carry the heavy stuff." ... "Taxi!" ... "Knock knock!" ... "You're coming home with me!" ... "That's rent! No. That's half of rent." ... "Is breakfast included?" ... "Room service!"

**g**

> The man in @Audio 1, with exactly the same loud, gravelly, charismatic voice, is the wisecracking hero of a comedy video game about scavengers and clumsy robots. Silly things keep happening to him and he loves every one of them. After each line there is one full second of silence. Very close microphone, completely dry studio recording: no echo, no reverb, no music, no background noise. The lines, in this order: "I can't feel my toes. Are they still here?" ... "I should charge admission!" ... "You break it, you wear it!" ... "Tea's ready!" ... "Thanks, birdie!" ... "Beep. Boop. Fellow robot." ... "My hair! My beautiful hair!" ... "My back hurts. Worth it." ... "I brought nothing! But I brought it home!"

**h**

> The man in @Audio 1, with exactly the same gravelly, charismatic voice, is the wisecracking hero of a comedy video game about scavengers and clumsy robots. He strolls through an abandoned grand hotel as if he had booked the best room: cheeky, amused, enjoying himself. After each line there is one full second of silence. Very close microphone, completely dry studio recording: no echo, no reverb, no music, no background noise. The lines, in this order: "Do I smell a sandwich?" ... "Table for one!" ... "May I have this dance?" ... "I'll have what the robot's having." ... "Shh! It's a library!" ... "Great view. Terrible neighbors." ... "Fancy! Should I wipe my boots? Nah." ... "Who left the toaster on?" ... "Nobody told me they allow pets." ... "Finally! A room my size!"

**i**

> The man in @Audio 1, with exactly the same gravelly, charismatic voice, is the wisecracking hero of a comedy video game about scavengers and clumsy robots. He finds treasures in an abandoned grand hotel and is delighted with every one of them: greedy, playful, very pleased with himself. After each line there is one full second of silence. Very close microphone, completely dry studio recording: no echo, no reverb, no music, no background noise. The lines, in this order: "I'm all in! Wait. What are the rules?" ... "Ding ding! Anybody home?" ... "Shh. The safe is telling me its secrets." ... "Heavy. Shiny. Mine." ... "Bubbles! For my wounds." ... "Ooh, a bathrobe! Now it's a party." ... "Dear guest book: loved it. Shot everything." ... "Smoking is bad for robots." ... "Hello! I'm here about the job. I quit." ... "Somebody's been camping in here. Amateurs."

**j**

> The man in @Audio 1, with exactly the same loud, gravelly, charismatic voice, is the wisecracking hero of a comedy video game. In the middle of a wild fight against clumsy robots he throws out very short jokes, quick, gleeful and cocky, with a huge grin in his voice. After each line there is one full second of silence. Very close microphone, completely dry studio recording: no echo, no reverb, no music, no background noise. The lines, in this order: "Next!" ... "Boop!" ... "Nap time!" ... "Factory reset!" ... "I turned it off. You're welcome!" ... "Unplugged!" ... "Too slow!" ... "Hey! I was sneaking!" ... "Don't mind me! Just robbing you!" ... "Nothing to see here! Except me!" ... "That's coming out of your deposit!" ... "Ha! Missed!" ... "Who's the toaster now?" ... "Pop goes the robot!" ... "Ta-daaa! Thank you, thank you!" ... "Honk, honk! Coming through!" ... "I see scrap in your future!" ... "Cheers!"

**k**

> The man in @Audio 1, with exactly the same gravelly, charismatic voice, is the wisecracking hero of a comedy video game about scavengers and clumsy robots. He is in a good mood between two trips, tinkers with his gear and talks to himself: dry, warm, amused, clear and close to the microphone, not shouting. After each line there is one full second of silence. Completely dry studio recording: no echo, no reverb, no music, no background noise. The lines, in this order: "Treat yourself." ... "Ooh! New toy!" ... "How do I look? Don't answer." ... "Fashion is pain. Mostly theirs." ... "Duct tape. It fixes everything." ... "Junk out. Money in." ... "One more trip. What's the worst that could happen?" ... "Level up! I feel taller." ... "Grandma! I'm home!" ... "Is there a discount for heroes?" ... "Careful with that. It's mostly a bomb." ... "Echo! Hm. Nothing. Rude." ... "My horoscope said no robots today." ... "I should have packed two sandwiches."

**l**

> The man in @Audio 1, with exactly the same loud, gravelly, charismatic voice, is the wisecracking hero of a comedy video game. In the middle of a wild fight against clumsy robots he jokes about his own ridiculous gadgets, gleeful and cocky, with a huge grin in his voice. After each line there is one full second of silence. Very close microphone, completely dry studio recording: no echo, no reverb, no music, no background noise, no sound effects. The lines, in this order: "Ka-ching!" ... "Thank you for your donation!" ... "One step closer to a boat!" ... "How many was that? Ask the fish!" ... "Wait. Who are we shooting?" ... "Good fish! Keep forgetting!" ... "Quiet, bird! Oh. Behind me?" ... "Bird! It's not even morning!" ... "Cock-a-doodle who?" ... "Break a leg! Oh. You did." ... "Bravo! What a death scene!" ... "I laughed. I cried. I reloaded." ... "Sorry! Garlic!" ... "Morning breath!" ... "Is it my breath? Be honest!"

**m**

> The man in @Audio 1, with exactly the same loud, gravelly, charismatic voice, is the wisecracking hero of a comedy video game. In the middle of a wild fight against clumsy robots he shows off with silly weapons, charming and very pleased with himself, with a huge grin in his voice. After each line there is one full second of silence. Very close microphone, completely dry studio recording: no echo, no reverb, no music, no background noise, no sound effects. The lines, in this order: "Make a wish!" ... "I lit candles! Now fall for me!" ... "This is going great! Second date?" ... "Personal space, please!" ... "Any requests?" ... "I hate clowns. I love this one!" ... "I saw that coming! You didn't!" ... "Let it breathe!" ... "Wheee! Again!" ... "Still not empty!" ... "Long distance call!" ... "Hey! Can't you read the sign?" ... "Trust me! I'm dressed as a doctor!"

**n**

> The man in @Audio 1, with exactly the same loud, gravelly, charismatic voice, is the wisecracking hero of a comedy video game. In the middle of a wild fight against clumsy robots he fires absurd home-made weapons: a giant office stapler, a barbecue that spits flames and a lighthouse. Wild, gleeful and cocky, with a huge grin in his voice. After each line there is one full second of silence. Very close microphone, completely dry studio recording: no echo, no reverb, no music, no background noise, no sound effects. The lines, in this order: "I'd like to file a complaint!" ... "And another thing!" ... "Wait for it..." ... "That could have been an email!" ... "Meeting adjourned!" ... "Riveting, isn't it?" ... "Kiss the cook!" ... "Rare? Medium? Well done!" ... "Is it hot in here, or are you on fire?" ... "Stop, drop and roll! No? Okay." ... "I just toasted a toaster!" ... "My marshmallow! You monsters!" ... "Look into the light!" ... "Aye aye, Captain!" ... "Lights out!" ... "Thanks for lining up!" ... "Was that wall important?"

**o**

> The man in @Audio 1, with exactly the same gravelly voice, is the wisecracking hero of a comedy video game. He hides in the dark right behind a robot and whispers: very quiet, very close to the microphone, sly and amused, trying hard not to laugh. Every line is whispered, never spoken aloud. After each line there is one full second of silence. Completely dry studio recording: no echo, no reverb, no music, no background noise, no sound effects. The lines, in this order: "Shh. Grandma says hi." ... "Nobody heard that. Not even me." ... "Knit one. Drop one." ... "Hush, little robot, don't say a word." ... "Some people get carried away." ... "Bye-bye. Send a postcard." ... "Excuse me. That's my umbrella." ... "Grandma must never know." ... "Silent but deadly. Mostly the sock."

**p**

> The man in @Audio 1, with exactly the same loud, gravelly, charismatic voice, is the wisecracking hero of a comedy video game. In the middle of a gunfight he eats a big ham sandwich and talks with his mouth full: he chews and smacks, the words are muffled by the food, but every word can still be understood. Happy, greedy and in a hurry. After each line there is one full second of silence. Very close microphone, completely dry studio recording: no echo, no reverb, no music, no background noise. The lines, in this order: "Cover me! I'm eating!" ... "Mmm. Needs mustard." ... "Lunch break! It's in my contract!" ... "Mmm! Crispy outside, gooey inside!"

**q**

> The man in @Audio 1, with exactly the same gravelly, charismatic voice, is the wisecracking hero of a comedy video game about scavengers and clumsy robots. At home at his workbench he picks up one ridiculous new gadget after the other and makes a remark about each of them: dry, warm, amused, clear and close to the microphone, not shouting. After each line there is one full second of silence. Completely dry studio recording: no echo, no reverb, no music, no background noise, no sound effects. The lines, in this order: "This little piggy went to war." ... "My sandwich! You were here all along!" ... "Nobody tap the glass." ... "Why is it looking at me?" ... "The early bird gets the robot." ... "Front row seats! Who brought popcorn?" ... "It says I'll be rich. Or dead. It's blurry." ... "I can see Grandma from here. Hi, Grandma!" ... "Finally! Somebody louder than me!" ... "Anybody got a mint?" ... "I never took lessons. You'll notice." ... "Red or white?" ... "Mood lighting. For a bad mood."

**r**

> The man in @Audio 1, with exactly the same gravelly, charismatic voice, is the wisecracking hero of a comedy video game about scavengers and clumsy robots. At home in front of his gun rack he takes one absurd home-made gun after the other into his hands and makes a remark about each of them: dry, warm, amused, clear and close to the microphone, not shouting. After each line there is one full second of silence. Completely dry studio recording: no echo, no reverb, no music, no background noise, no sound effects. The lines, in this order: "Old Faithful. Mostly old." ... "Small, loud and angry. I can relate." ... "One size fits all." ... "I'm shy. This helps." ... "Bye, shoulder. It was nice." ... "Ding dong! Guess who!" ... "Eight, nine, ten fingers. Let's keep it that way." ... "Today's forecast: loud." ... "Don't lick it. Okay, once." ... "A hundred and twenty bullets. It's a start." ... "Look, Grandma! I got an office job!" ... "It's always barbecue season." ... "That's not a gun. That's oceanfront property."

**s**

> The man in @Audio 1, with exactly the same gravelly, charismatic voice, is the wisecracking hero of a comedy video game about scavengers and clumsy robots. At home in front of the mirror he tries on one ridiculous helmet, vest and backpack after the other and makes a remark about each of them: dry, warm, amused, clear and close to the microphone, not shouting. After each line there is one full second of silence. Completely dry studio recording: no echo, no reverb, no music, no background noise, no sound effects. The lines, in this order: "Gravity. We need to talk." ... "I can't see a thing. Perfect." ... "I can hear everything. Even the snacks." ... "Blub. Blub blub." ... "It's not stolen. It's borrowed. Forever." ... "Gerald, you're hired." ... "Combat pajamas!" ... "It's a sign!" ... "I'm wearing a bathroom. And I look great." ... "That's not a belly. That's cast iron." ... "And a one, and a two..." ... "Nobody touch me. Seriously." ... "If I break, duck!" ... "I'm not crying. It's the onions." ... "Light bag. Fast legs. Bad plan." ... "Hello? Yes, this is robbery." ... "Everything. And the kitchen sink." ... "For a rainy day. So, today." ... "Stand back. I'm about to whistle."

### Sounds

Model `mirelo_text_to_sfx_2`, with "music, speech, voice-over, melody" to keep out (for `kill`, `jackpot`, `lift-horn` and `cheer`
only "speech, voice-over"). Names are the files in `tools/audio/takes`; the number is the length in seconds.

| Name | | Prompt |
| :--- | ---: | :--- |
| `gun-carbine` | 0.9 | One single shot from a heavy assault rifle, recorded very close: a sharp dry crack, a fat punchy low-end thump and a short metallic ring. Loud, dry, huge, action movie style. |
| `gun-smg` | 0.6 | One single shot from a snappy submachine gun, recorded very close: crisp crack with a tight punchy thump and a tiny mechanical clack. Dry, loud, action movie style. |
| `gun-rifle` | 2.0 | One single shot from a monstrous sniper rifle in a mountain valley: an enormous crack, a chest-thumping deep boom and a long rolling echo between the hills. Action movie style. |
| `gun-pump` | 1.3 | One single blast from a pump-action shotgun, recorded very close: dirty, enormous, crunchy boom with a heavy low end. No reload. Action movie style. |
| `gun-double` | 1.6 | Both barrels of a sawed-off double-barrelled shotgun fired at once: an absurdly huge, dirty, booming blast like a small cannon, with a short echo. |
| `gun-lever` | 1.4 | One single shot from a big old western lever-action rifle: a round, heavy bang with a twangy ricochet echo. Cinematic western style. |
| `bell` | 2.2 | A huge church bell struck very hard by a bullet: one loud, bright, comical DONG with a long shimmering ring. |
| `saw-shot` | 1.0 | A circular saw blade is launched from a powerful spring gun: a metallic twang and clank, then the blade whirrs away through the air. |
| `saw-bounce` | 0.8 | A fast spinning steel saw blade ricochets off concrete: a bright screeching metal scrape with a ringing zing. |
| `lob` | 0.8 | A grenade launcher fires one round: a fat, hollow, pneumatic THOONK with a bouncy tail. |
| `zap-gun` | 1.2 | A lightning gun fires: a violent ripping electric arc, thick crackling high voltage, deep humming transformer punch. Science fiction, very loud. |
| `gun-mini` | 0.5 | One single round from a heavy rotary machine gun: a fat, dry, hammering thud with a metallic clank. |
| `boom-huge` | 3.6 | A gigantic over-the-top movie explosion: a split second of air being sucked in, a crunchy distorted blast with a massive deep sub-bass boom, then metal debris, bolts and gears raining down on concrete. |
| `boom-mid` | 2.0 | A big punchy movie explosion, very close: a hard crack, a deep thump and a short crumbling tail. |
| `firework` | 2.0 | One big firework bursts high in the sky: a deep pop, then sparkling crackles raining down. |
| `skitter-chirp` | 0.8 | A tiny angry robot spider chatters: quick metallic clicks and squeaky servo chirps. Funny and nasty. |
| `skitter-leap` | 0.8 | A small robot spider jumps at you: a short rising metallic screech with a spring twang. |
| `small-break` | 1.2 | A small robot bursts apart: an electric zap, a crunch of thin metal, one spring going boing and screws scattering on the floor. |
| `hornet` | 1.2 | An angry robot hornet drone screams before it attacks: distorted electric buzz rising in pitch. |
| `ball-rev` | 1.6 | A huge iron wrecking-ball robot revs up like a monster truck engine and starts to roll, rattling chains. |
| `panther` | 1.6 | A big robot panther roars: a savage animal snarl mixed with shrieking metal and a deep mechanical growl. |
| `giant-horn` | 2.8 | A gigantic walking robot roars: a ship's foghorn mixed with a growling lion and grinding steel, absurdly loud, terrifying, with a deep rumble. |
| `big-die` | 2.6 | A giant robot dies: its motors whine down in pitch, electricity sputters, then tons of metal collapse onto the ground with a heavy crash. |
| `stomp` | 1.4 | One gigantic metal foot slams onto the ground: an earth-shaking deep impact with rattling metal and falling pebbles. |
| `rocket` | 1.3 | A small rocket launches right next to you: a hard ignition pop and a fierce whoosh flying away. |
| `klaxon` | 1.0 | A robot spots an intruder: a short, rude, comical two-tone electronic klaxon, bwaap bwaap. |
| `kill` | 0.8 | Arcade game reward sound for a knockout: a deep punchy thump with a bright cash register ka-ching on top. |
| `crit` | 0.4 | A crisp, crunchy metallic critical-hit ding, very short. |
| `jackpot` | 2.0 | Slot machine jackpot: a sparkling rising chime and a burst of coins pouring out, joyful. |
| `grab` | 0.5 | Quickly grabbing a handful of metal scrap and stuffing it into a backpack: short, satisfying rattle and thump. |
| `shield-break` | 1.2 | An energy shield shatters: thick glass exploding into pieces with an electric zap and a falling synth tone. |
| `thunder` | 3.6 | An enormous crack of thunder right overhead, ripping and exploding, then a long deep rolling rumble. |
| `lift-horn` | 2.8 | The horn of a big mountain cable car: a loud, brassy, triumphant double blast echoing through a valley. |
| `cheer` | 3.2 | A small crowd of friends cheers wildly, whistles and claps after a victory. Joyful, no words. |
| `rooster` | 2.2 | A rooster crows once, very close to the microphone: loud, cocky, a little hoarse, comical cock-a-doodle-doo. Dry, no other sounds. |
| `pig` | 1.0 | A pig on a farm oinks: two short nasal snorts, oink oink, very close to the microphone, dry. |
| `stapler` | 0.8 | One single shot of an absurdly huge office stapler: a heavy springy metal ka-chunk as it punches a thick staple into a steel plate, very close to the microphone, punchy, dry, no other sounds. |
| `alarm-clock` | 1.8 | An old wind-up alarm clock with two metal bells on top rings wildly: shrill, metallic, the little hammer rattles between the bells, very close to the microphone, dry, no other sounds. |
| `flare` | 1.3 | A charcoal barbecue flares up: one powerful burst of roaring flames, whoosh, with the sizzle of fat on hot coals, very close to the microphone, dry. |
| `foghorn` | 2.4 | Ship horn: one long, steady, enormous foghorn blast, very deep and loud, held for two seconds, HOOOONK, brassy and rattling. |
| `gull` | 1.4 | One angry seagull screeches at somebody: a short run of loud, shrill, laughing gull cries, kyow kyow kyow, very close to the microphone, dry, no sea and no wind. |
| `umbrella` | 0.8 | An automatic umbrella springs open: a quick metal click and one soft whoomp of taut cloth, very close to the microphone, dry. |
| `slide-whistle` | 1.6 | A slide whistle glides upwards once, long and comical, as in an old cartoon when somebody floats away into the sky. Dry, no other sounds. |
