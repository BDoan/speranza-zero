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
| `sounds.ogg`, `sounds.json` | 44 recorded sounds in 79 takes, one after another, and where each begins | 588 KB |
| `voice.ogg` | 17 wisecracks of the player's lifter | 134 KB |

| `public/assets/voices`: one file per person, `voices.json` | What 48 rivals and three townspeople say: 951 lines, 29 minutes | 3.7 MB, 55 to 98 KB each |

The other sounds, about 65 (steps, quiet guns, hits on walls, buttons, motors, wind), are still computed when the game starts
(`src/audio/clips.ts`, `arsenalClips.ts`).

- **`src/audio/score.ts`** plays the music. Every piece is cut on its bar lines, so any piece can follow any other: a change
  waits for the next bar (after at most 2.4 seconds), loops go round without a gap, and the drums before a lift start so that
  they end when its doors open. The raid only says how heated it is (`Raid.music()`): `tension`, `wild`, `doors`, `faint`.
- **`src/audio/quips.ts`** is the player's lifter, who has something to say about everything: his words, the moments he
  opens his mouth, which of them matters more, and how long he keeps quiet about the same thing. His voice is dry and close.
  Never put an echo on it: with one, nobody can tell who is talking.
- **`src/audio/voices.ts`** (`sound.cast`) speaks the lines of everybody else. Somebody's file is fetched when they are about to
  turn up, stays packed, and gives out one line at a time. Voices have a curve of their own over distance, because words have to be
  understood: half as loud after 28 metres.
- **`src/audio/sound.ts`** plays everything else, with direction, distance and echo. Walls make it duller, a blast close by
  makes the ears ring, and the music steps back for the loudest things (`DUCK`).
- Music and voice are fetched after the game has started. Without them it plays on in silence.
- Unpacked music takes 23 MB for each minute, so only what the moment needs is kept unpacked (`Score.need()`), about 65 MB at
  most.

## Changing it

- **A sound that is recorded:** `python tools/audio/mix.py` mixes all of them anew from `tools/audio/takes` and
  `tools/audio/free` and brings each to its loudness. A phone's speaker plays next to nothing below 180 Hz, so basses get
  overtones and loudness is measured above that line. Several places for one name in `sounds.json` are takes of the same
  sound; the game never plays the same one twice in a row.
- **A new sound:** one entry in `mix.py`, then `sound.play('name', place)`. How far it carries: `REACH` in `sound.ts`.
- **A new wisecrack:** a take in `tools/audio/takes`, where it begins and ends in `LINES` of `mix.py`, its words in `LINES` and its
  moment in `MOMENTS` of `quips.ts`. Our own jokes only, none from other games.
- **What a rival says:** the words are in `src/config/lines.ts`, how somebody sounds in `WHO` of `tools/audio/voices.py`, how a
  moment is said in `HOW`. After a change `python tools/audio/voices.py <work> public/assets/voices [names]` records what is
  new and packs those people again. It needs no graphics card and about two seconds for each line.
- **New music:** 100 beats a minute in E minor (the circus: 140, D minor), cut on bar lines with 0.25 seconds before the first
  one, an entry in `PIECES`.
- **Listening without a phone:** `await test.listen(60)` in `/dev/raid.html` plays a raid with the bot and gives back a WAV
  file, faster than real time.

## Whose it is

| What | From | Licence |
| :--- | :--- | :--- |
| Music | made for this game with ElevenLabs Music v2.5 through Higgsfield, cut and levelled by us | for this game; not free to reuse, and not for music libraries |
| Voice of the player's lifter | made for this game with Seed Audio through Higgsfield | for this game |
| Recorded sounds (`tools/audio/takes`) | made for this game with Mirelo Text to SFX 2 through Higgsfield, mixed by `mix.py` | for this game |
| Cash register, springs (`cash-1`, `spring-1`, `spring-5`) | npm `game-sound-effects` 0.2.5 (Kenney, OpenGameArt, Freesound) | CC0 1.0 |
| Coins, fireworks | npm `sfx-brain-kit` 1.0.1 | CC0 1.0 |
| Record that is spun back | samples of Sonic Pi (`vinyl_backspin`) | CC0 1.0 |
| Sad trombone (`trombone-*`) | VSCO 2 Community Edition, Sam Gossner and Versilian Studios | CC0 1.0 |
| Voices of rivals and townspeople (`public/assets/voices`) | made for this game with Kokoro-82M, a free speech model that runs on any computer (weights: npm `kokoro-fp32a-shards`, `-b-`, `-c-` 1.0.0; speakers: npm `kokoro-js` 1.2.1), then changed by `tools/audio/voices.py` | model Apache 2.0; the recordings: as this repository |
| Everything computed in `src/audio` | made for this game | as this repository |

Rules for more: CC0 or made for this game. Sound libraries that are licensed for videos only (such as the Epidemic Sound tool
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

Model `seed_audio`:

> One man, a loud, gravelly, charismatic party rapper and hype man with a huge grin in his voice, shouts short lines for a comedy video game like an over-excited wrestling announcer. Every line is shouted with maximum energy, swagger and humour. After each line there is one full second of silence. Dry studio recording, no music, no background noise, no audience. The lines, in this order: "Let's go shopping!" ... "Double scrap!" ... "Triple toaster!" ... "Scrap party!" ... "Somebody call a mechanic!" ... "Warranty void!" ... "Timberrr!" ... "Uh oh. Big one!" ... "Ooh, shiny!" ... "Finders keepers!" ... "Jackpot!" ... "You're leaking, buddy!" ... "Here comes the weather!" ... "Last lift out! Move it, move it!" ... "Going up!" ... "And that's how you rob a dam!" ... "Well. That happened."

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
