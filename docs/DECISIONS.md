# Decisions

Every large technical or design choice, with its reasons. The newest are at the end. ADR-001 to ADR-012 belong to the
first version of the game, "Speranza Zero"; the ones marked below no longer hold.

---

## ADR-001: 100% Pure-Code Procedural WebGL2 Engine (Three.js + TypeScript + Vite)
- **Status:** Replaced by ADR-013 (24 December 2026)
- **Context:** The user requires a zero-external-asset ("create the game with only code") browser 3D extraction shooter running smoothly on a Samsung Galaxy Z Fold 7 (Snapdragon 8 Elite / Adreno 830).
- **Decision:** Build on **TypeScript + Vite + Three.js (WebGL2)** with custom procedural geometry builders, runtime Canvas2D PBR textures (diffuse, roughness, bump maps for Mediterranean concrete, rust, tarmac, ceramic ARC plating), custom sky/atmosphere shaders, and pure Web Audio synthesis.
- **Consequences:** Tiny bundle size (< 1 MB), instantaneous loading on mobile browsers, infinite procedural mod/enemy visual combinatorics, zero licensing or broken-asset issues. Requires disciplined instancing and draw-call budgeting (`< 150` draw calls, DPR capped at `2.0`).

## ADR-002: Third-Person Over-the-Shoulder + First-Person Tarkov ADS Optic Toggle
- **Status:** Partly replaced by ADR-015: aiming stays over the shoulder, only the long scope looks through the glass
- **Context:** *ARC Raiders* thrives on third-person movement readability and dodge rolls, while *Tarkov*'s iconic gunfeel centers on looking down modular optics.
- **Decision:** Default to a smooth spring-arm third-person camera with collision pullback; engaging ADS seamlessly shifts the camera to a first-person optic sightline with optic-specific zoom (`1.25×` Iron, `1.5×` Reflex Holo, `3.5×` 4× Tactical Scope) and procedural reticle overlay.
- **Consequences:** Delivers the best of both worlds—kinetic spatial awareness while moving and precision weakpoint sniping while aiming.

## ADR-003: Samsung Galaxy Z Fold 7 Dual-Form-Factor Ergonomics
- **Status:** Accepted (Dec 2026)
- **Context:** Galaxy Z Fold 7 features two radically different 120Hz displays: an unfolded 8.0" `1.11:1` (`2184×1968`) main screen and a folded 6.5" `21:9` (`2520×1080`) cover screen, with no S Pen support.
- **Decision:** Implement dynamic viewport/aspect-ratio layout switching (`unfolded-combat`, `cover-companion`, `desktop-kbm`), multi-touch pointer-ID tracking (`touch-action: none`), optional `DeviceOrientationEvent` gyroscope fine-aim during ADS, haptic `navigator.vibrate()` feedback, and automatic Web **Gamepad API** controller support.
- **Consequences:** Feels genuinely native whether played unfolded with thumbs, clipped into a Backbone/Xbox controller, folded one-handed in Hideout, or tested on desktop.

## ADR-004: Layered Energy Shield + 7-Zone Tarkov Limb Health & Ballistics
- **Status:** Replaced by ADR-015: one health bar with shield, vest and three injuries
- **Context:** Tarkov's instant one-taps punish mobile touch aiming unfairly, whereas pure HP bars lack Tarkov's gripping medical tension.
- **Decision:** Pair an *ARC Raiders* rechargeable Capacitor Shield (no 1-shots while Shield > 0) with a true Tarkov 7-zone body model (Head, Thorax, Stomach, 2 Arms, 2 Legs), bleed/fracture afflictions, and ammo-vs-armor penetration math (*Flesh, FMJ, AP, EMP-Ion*).
- **Consequences:** Mobile gunfights feel fair and tactical while preserving visceral field-medicine drama (limping to cover to splint a fractured leg while stopping a heavy bleed).

## ADR-005: Pure-Code Spatial Web Audio Engine
- **Status:** Partly replaced by ADR-026: the music and the loud sounds are recordings now, the quiet ones are still computed
- **Context:** Audio is central to both games' identity, yet we use zero `.mp3`/`.wav` assets.
- **Decision:** Build a dedicated `AudioSynth` engine using Web Audio API `AudioContext`, `PannerNode` (HRTF), filtered noise bursts, FM oscillators, and suppressor-aware gun curves. Audio unlocks cleanly on the user's first tap/click per mobile browser autoplay rules.
- **Consequences:** Zero audio bandwidth overhead, dynamic suppressor/distance/indoor-outdoor sound shaping, and crisp directional awareness.

## ADR-006: Autonomous Rival AI Raiders + Ceasefire PvE Toggle
- **Status:** Replaced by ADR-014
- **Context:** Single-player mobile sessions still need the unpredictable third-party tension of PvPvE without dead matchmaking queues, alongside *ARC Raiders*' Dec 2026 *Ceasefire* PvE option.
- **Decision:** Build a finite-state-machine AI Raider system that genuinely loots containers, engages ARC machines, heals behind cover, extracts, and responds to player "Hold Fire / Truce" pings—with a raid-launch toggle for **Standard PvPvE** vs. **Ceasefire PvE** (friendly scavengers + elevated ARC density).
- **Consequences:** Every raid feels alive immediately on launch with zero matchmaking wait times.

## ADR-007: Google Cloud Run + Firebase Auth (Google Sign-In) + Named Firestore Enterprise DB
- **Status:** Accepted (Dec 2026)
- **Context:** User requested live HTTPS access for Galaxy Z Fold 7 with cloud-synced Speranza Stash saves on Google Cloud Starter Tier (`quick-filament-64flp`, `us-east1`).
- **Decision:** Serve the built Vite frontend + lightweight Express runtime on **Google Cloud Run** (`us-east1`, Starter Tier), authenticate players via **Firebase Auth (Google Sign-In, `signInWithPopup`)** on save/cloud sync (never gating initial play behind a login wall), and persist Raider profiles, modular gunsmith loadouts, grid stash, and raid logs in named Firestore Enterprise database **`speranza-zero-db`** protected by audited `firestore.rules`.
- **Consequences:** Instant playable HTTPS URL on Fold 7, cross-device save sync, zero-cost Starter Tier operation, and production-grade security rules.

## ADR-008: Living GitHub Repository & Checkpoint Handoff Protocol
- **Status:** Accepted (Dec 2026)
- **Context:** User requested saving everything—code, README, research, decisions, roadmap, Game Dev Bible, and handoffs—on GitHub and receiving notifications at every playable milestone.
- **Decision:** Every milestone commits directly to `BDoan/speranza-zero`, updates `README.md` with the latest live URL and milestone status, appends an entry to `docs/HANDOFFS.md`, and verifies live gameplay before notifying the user.

## ADR-009: Tap-to-Place 2D Grid Stash Tetris & Backward-Compatible Cloud Serialization
- **Status:** Partly replaced: bags sort themselves, one tap moves a thing
- **Context:** Classic desktop drag-and-drop Tarkov inventory Tetris is finicky on mobile touchscreens where accidental drags scroll the page. Meanwhile, Milestone 2 adds Trader reputation, 8 active Contracts, Hideout station levels, Gear Insurance, and 2D item coordinates (`gx`, `gy`, `rotated`) on top of existing Milestone 1 Firestore cloud saves.
- **Decision:** Implement a **Fold 7 touch-first Tap-to-Select + Highlight Valid Cells + Rotate 90° + Auto-Sort** 2D occupancy grid engine (`src/systems/stashGrid.ts`), and serialize all new Milestone 2 state inside the existing schema-validated `loadoutJson`, `stashJson`, and `hideoutJson` strings of `raiders/{raiderId}` with automatic legacy M1 migration via `normalizeGridItems` and `DEFAULT_HIDEOUT`.
- **Consequences:** Zero friction on 8.0" unfolded and 6.5" cover screens, zero breaking changes for M1 players' cloud saves, and the existing 5/5 audited `firestore.rules` remain airtight without schema churn.

## ADR-010: Pure-Code PBR Normal Maps, PMREM Sky Reflections & Selective HDR UnrealBloom Pipeline
- **Status:** Replaced by ADR-013
- **Context:** Early vertical-slice geometry relied on flat box primitives and bump maps without environment reflections or post-processing. The user asked whether visuals would evolve closer to *ARC Raiders*' sunlit cassette-futurist Rust Belt aesthetic while maintaining our 100% pure-code constraint and Galaxy Z Fold 7 frame pacing.
- **Decision:** Upgrade the procedural material pipeline to generate Sobel tangent-space PBR normal maps from 512×512 height canvases, synthesize a golden-hour Mediterranean `PMREMGenerator` environment map for metallic/ceramic reflections, sculpt a vertex-displaced heightfield with curved `ExtrudeGeometry` arches, `LatheGeometry` aerospace ARCs, and single-draw-call GPU-instanced swaying grass, and render through Three.js `EffectComposer` + `UnrealBloomPass` + `ACESFilmic` `OutputPass` with a 1-tap `ULTRA` vs `FAST (120Hz)` toggle (`localStorage` persisted).
- **Consequences:** Dramatic leap toward *ARC Raiders*' atmospheric look-and-feel at < 300 kB gzipped total bundle size with zero external textures/models, while letting Fold 7 users choose between cinematic HDR Bloom (`DPR ≤ 2.0`) and ultra-fluid 120Hz battery mode (`DPR ≤ 1.5`, direct forward pass).

## ADR-011: Responsive Percentage-Anchored Movable & Resizable Touch HUD Architecture
- **Status:** Still holds for moving and resizing buttons; layouts are kept in `src/ui/layout.ts`
- **Context:** The Galaxy Z Fold 7's near-square `1.11:1` unfolded inner display and tall `21:9` cover display suit wildly different thumb reaches and grip styles (dual-thumb vs. 4-finger claw). The user requested the ability to move and resize HUD buttons.
- **Decision:** Decouple all 9 combat and quick-action touch buttons from static CSS grids into free-positioned viewport-percentage coordinates (`xPct`, `yPct`, `scale` `0.65–1.75`, `opacity` `0.35–1.0`) persisted per form factor (`fold-unfolded`, `fold-cover`, `desktop`) in `src/systems/hudLayout.ts`. Provide a unified drag-and-resize **HUD Layout Editor** accessible both from Hideout `Controls` and mid-raid (`HUD` button, pausing combat input safely), complete with 1-tap `Default`, `4-Finger Claw`, and `Big Thumbs` presets and automatic profile switching when the Fold 7 folds or unfolds.
- **Consequences:** Controls adapt effortlessly across fullscreen transitions, orientation changes, and fold states with zero accidental combat inputs while editing.

## ADR-012: Multi-Touch Pointerdown Interaction, Dynamic Weather Survival Loops & Rival Comms Wheel
- **Status:** Partly replaced: weather and truces stay, the wheel became one TALK button (ADR-015)
- **Context:** Live Galaxy Z Fold 7 playtesting revealed that players could not reliably open loot chests on Android Chrome due to four compounding mobile web traps: (1) missing explicit text color on the `<button>` interact prompt causing black-on-dark invisibility, (2) relying on `click` events which Android Chrome suppresses while a second finger holds the virtual thumbstick (`touch-action: none`) or when HUD ticks mutate `textContent` mid-tap, (3) `.center-prompts` sitting at `z-index: 15` beneath `.hud-movable-btn` (`z-index: 16`), and (4) 3D Euclidean distance checks shortened by terrain elevation offsets. Simultaneously, Milestone 3 introduced apex bosses (*Bastion, Firefly, Comet*), dynamic weather survival (*Cold Snap, Hurricane*), and multi-raider diplomacy.
- **Decision:**
  1. Standardize in-raid interactive touch triggers (`#hud-interact-btn` and quick-action pills) on **`pointerdown` with `e.preventDefault(); e.stopPropagation();`**, guard button DOM text/display mutations with dirty checks, raise `.center-prompts` to `z-index: 23` with high-contrast safety-orange styling, use generous `4.6m` 2D horizontal interaction checks, pause/resume `InputManager` cleanly around raid modals, and add a 1-tap **Take All** button.
  2. Drive **Cold Snap** and **Hurricane** conditions purely through runtime procedural parameters (GLSL sky `uLightning` uniform, terrain vertex-color adaptation, pooled 780-particle precipitation, Web Audio bandpass wind/thunder filters, warming fire-barrel shelter volumes, and physical crosswind vectors) with zero external weather assets and clear `+35% / +50%` loot risk-reward multipliers.
  3. Upgrade single-button Truce into a 4-option **Rival Comms Diplomacy Wheel** (*Truce, Focus ARC Boss, Trade Med for Salvage, Warning: ARC Inbound*) backed by visible vertical sky flares and 3 autonomous Rival Raiders while keeping the existing HUD button ID (`truce`) 100% backward-compatible with players' saved custom HUD layouts.
- **Consequences:** Chest looting and quick actions respond instantaneously on Galaxy Z Fold 7 even during simultaneous thumbstick movement, weather raids fundamentally reshape positioning around shelters without hurting 120Hz frame pacing, and Rival AI alliances create emergent boss-raid teamwork.

## ADR-013: Real models and stored light instead of code only
- **Status:** Accepted (24 December 2026). Replaces ADR-001 and ADR-010.
- **Context:** The owner was unhappy with how the game looked and allowed art files. Free art only; the repository is public.
- **Decision:** Models and pictures are built by scripts in `tools/art` from CC0 sources and from our own shapes, and stored
  as compressed glTF and WebP. The valley's light is computed once with path tracing. Sounds and music stay code.
- **Consequences:** About 20 MB to download, kept by the browser afterwards. Far better light for less work on the phone.
  A change to the valley means running the tools again (some minutes). The web server must send a real 404 for missing files.

## ADR-014: Enemies that sense, warn and disagree with each other
- **Status:** Accepted (24 December 2026). Replaces ADR-006.
- **Context:** Before, enemies knew the player's distance and nothing else, rivals and machines could not hurt each other,
  and standing still for 30 minutes cost one hit.
- **Decision:** Sight with cones and walls, hearing with loudness and walls, four states of mind, a grid for finding ways and
  cover, attacks that are announced, a director that spaces fights out, and one damage system for everybody.
- **Consequences:** Hiding, luring and waiting work. Fights can be balanced by a bot (`dev/bot.ts`) without a phone.

## ADR-015: Fewer buttons and one kind of health
- **Status:** Accepted (24 December 2026). Replaces ADR-004, parts of ADR-002 and ADR-012.
- **Context:** Nine buttons and seven body zones are too much for two thumbs.
- **Decision:** Five fixed buttons, the rest appear when needed. Shield, vest, one health bar; bleeding, leg and arm injuries
  are healed by one HEAL button that picks the right thing. Strong aim help and optional auto-fire.
- **Consequences:** Easier to learn. The depth moves to position, noise, gear and when to leave.

## ADR-016: Own gear is lost, a free kit is not
- **Status:** Accepted (24 December 2026, chosen by the owner).
- **Context:** Before, death cost nothing, so nothing was at stake.
- **Decision:** Gear is owned in pieces and lost on death. The free kit cannot be lost. Insurance and "same kit again" soften
  the blow. The inner pocket always comes home.
- **Consequences:** The stash and the traders have a purpose. A run of bad luck never blocks the player.

## ADR-017: Saved on the device first
- **Status:** Accepted (24 December 2026).
- **Context:** Without signing in, progress was gone after closing the page.
- **Decision:** Everything is saved in the browser at once. Signing in with Google adds a copy in the same Firestore documents
  as before. If the phone and the cloud hold two different games, the player is asked.
- **Consequences:** No database change. Old cloud saves load, and what was worn before counts as owned.

## ADR-018: One player
- **Status:** Accepted (24 December 2026, decided by the owner).
- **Consequences:** No servers for matches, no waiting, no cheating. Rivals stay computer-controlled.

## ADR-019: New name, own names
- **Status:** Accepted (24 December 2026, chosen by the owner).
- **Decision:** The game is called "Last Lift Out". Robots, places, people, guns and things have names of their own, all in
  `src/config/names.ts` and the item lists. The website address, the repository, the database and ids in saves keep the first name.

## ADR-020: Quality that adjusts itself
- **Status:** Accepted (24 December 2026).
- **Decision:** 60 pictures a second by default (120 can be chosen). When they come late, the picture first gets fewer dots,
  then less grass and shadow; after a while of smooth running it tries again and is slower to try if that failed.
  A report with speed numbers can be copied from the settings.

## ADR-021: Unusual guns have rules of their own
- **Status:** Accepted (25 December 2026; the owner asked for more unique weapons).
- **Context:** The four guns differed in numbers only: speed, damage, distance.
- **Decision:** Each new gun has one thing no other gun does, and that thing changes where you stand and what you wait for.
  Everything about a gun that can be a number is one line in `GUNS` (`src/combat/ballistics.ts`), what it does besides
  is in `src/combat/arsenal.ts` and `src/combat/shots.ts`. It takes only parts that make a difference to it. Rivals use the
  same guns, slower and with warnings. Each one is a file of its own that is loaded when somebody carries it; the two kinds
  that rivals bring next time are fetched while the player is at home.
- **Consequences:** More guns cost no loading time. A gun that is not there yet is shown a moment later instead of stopping
  the game, and the ride down waits up to seven seconds for it.

## ADR-022: Menus are places in the valley
- **Status:** Accepted (25 December 2026; the owner asked for menus that feel like those of similar games, an animated title
  screen and movement between menus).
- **Context:** The menus were flat plates over one fixed view. The games they are compared with let the player stand in a
  place, move the camera, and keep one strong colour for what comes next.
- **Decision:** Title, home, gear, town, settings and the page after a raid are camera places in the same valley the raid
  happens in, so nothing extra is loaded for them. The words are plain HTML over the picture: what is chosen is a cream card,
  what you do next is orange, nothing is blurred behind glass. Pages slide in the direction the camera goes. Between home
  and raid the doors of the cabin shut, and everything slow happens behind them. The look is our own (cable railway, double
  stripe), not that of another game.
- **Consequences:** 0.4 MB more to download. A new kind of gear, a new gun or a new trader shows up in the menus by itself.
  Whoever changes the station or the road in front of it has to look at the camera places in `src/engine/lobby.ts`.

## ADR-023: One wardrobe, everybody cut to measure
- **Status:** Accepted (25 December 2026; the owner asked for people that each look unique).
- **Context:** Rivals, traders and the player wore the same figure in other colours. A finished model for each of 50 people
  would be a download of 100 MB or more, and random mixing makes crowds that look alike again.
- **Decision:** One file with bodies, heads, hair and clothes in grey, all made on the same body. The game puts one person
  together from it when they are needed: shape of body and face from a few dozen amounts, pieces, dyes, prints, paint. The
  result is one mesh and one material, as cheap to draw as before. The cast is written by hand, one line for each person, so
  that everybody has one thing to be known by from afar, and Mara always looks like Mara.
- **Consequences:** 1.6 MB for the whole wardrobe, however many people there are. The old figure left the gear file, which
  got 1.6 MB smaller, so the download hardly grew. Making a person takes some 20 milliseconds, too long for one picture, so
  the next rivals are dressed bit by bit before anybody meets them (`dressAhead()` in `src/ai/rival.ts`).
  Clothes from elsewhere have to be fitted to the common body in `tools/art/folk_clothes.py` before they can be used.

## ADR-024: The raid screen leaves the middle free
- **Status:** Accepted (25 December 2026; the owner asked for a HUD that feels like that of similar games).
- **Context:** Health was a small bar in a corner, the lifts were only marked in the valley, a pick-up was a line of text, and a
  case opened a list that did not show the bag. On a phone the corners are under the thumbs.
- **Decision:** As in other extraction shooters: a compass with the ways out on top, the clock below it, cards for what is
  picked up. Unlike on a big screen, shield and health are at the bottom in the middle, the one place between the thumbs, or
  at the top when the phone is held upright. Case and bag lie side by side; the case is on the side of the thumb that opened it.
  Enemies have no bars over their heads, only the one that is being shot at has one at the top.
- **Consequences:** Whatever is added to the screen has to say where it goes on three shapes. Thin lines and signs are drawn on
  one canvas, words are HTML; nothing is blurred, so the phone keeps its strength for the valley.

## ADR-025: Gear changes what you do, not only how long you last
- **Status:** Accepted (25 December 2026; the owner asked for more unique gear, and to see on the character what is worn).
- **Context:** There was one row of vests, each better and dearer than the last, and helmets came with them. Whoever had the
  money wore the best one; whoever had not was simply worse off.
- **Decision:** Helmet, vest and backpack are three places. Four plain vests still trade money for protection. Every other piece
  does one thing no other piece does, and pays for it with weight, room or thinner armor. No piece needs a button of its own:
  what it does happens by itself or through something the player does anyway, such as rolling, healing, calling the lift. Shapes come from
  things everybody knows (a bathtub duck, a stove, a phone, a sink), so that a piece is known at a glance on a small screen.
  Numbers are data (`perks.ts`), behaviour is one class (`kit.ts`), looks are one table (`worn.ts`).
- **Consequences:** All pieces together, near and far, are 3.6 MB; the file they replace was 2 MB. A set is drawn as one mesh with
  one material, so it costs no more to draw than the old vest. The best kit is now a matter of plan and taste, which makes the
  balance harder to judge by numbers alone.

## ADR-026: A band, a hero who cracks jokes, and recorded sounds
- **Status:** Accepted (25 December 2026; the owner asked for fun music and outrageous sounds, and picked the music from five
  tests). Replaces parts of ADR-005.
- **Context:** Music that is computed stays ambient. A gun or an explosion made of noise and sine waves never sounds big, least
  of all from the speaker of a phone.
- **Decision:** Music, voice and the 44 loudest sounds (in 79 takes) are recordings, nearly all made for this game, and mixed by a
  script. The music is cut on its bar lines, so the raid can steer it without anybody hearing a seam. Everything small and
  everything that runs on stays computed. Music and voice are fetched after the start. Where it all comes from: [SOUND.md](SOUND.md).
  The voice began as an announcer like in a sports game, with the echo of a hall. The owner took it for the character, and likes
  games whose heroes crack jokes. So it is the character's now, dry and close, with 154 lines of our own.
- **Consequences:** 4 MB more to download, 3.5 MB of it in the background. About 65 MB of memory for music at the most; of the
  voice only the line that is being said is unpacked. The recordings belong to this game: whoever takes the code for something
  else has to replace them.

## ADR-027: Effects are written once and drawn by the graphics chip
- **Status:** Accepted (25 December 2026; the owner asked for outrageous effects, on a phone).
- **Context:** Moving a few hundred sparks one by one with the processor was the limit for how much could fly about.
- **Decision:** All fire, smoke, sparks, lightning and light is one list of 4,096 places and one draw call (`src/fx/sprites.ts`).
  A spark is written into it once, with its start, speed and length of life; the graphics chip works out where it is. Fire and
  smoke are simulated beforehand and played like short films. A blast also bends the picture, blows it out for a moment and
  pulls its colours apart at the edges, in the pass that grades the picture anyway.
- **Consequences:** A blast costs the processor less than a millisecond, once, and next to nothing afterwards (measured on a
  computer; the end of a giant 2.5), and no draw calls of its own. What limits effects now is how much of the screen they
  cover: few big ones are better than many. Weaker phones get fewer sprites (`Effects.much`).

## ADR-028: Rivals have personalities, and say so
- **Status:** Accepted (25 December 2026; the owner wants people who each look unique, loves games with humor, and laughed out
  loud about the first jokes).
- **Context:** 48 rivals looked different and all said the same nine sentences, as text. A look from 30 metres away in the
  middle of a fight does not show who somebody is.
- **Decision:** Everybody gets one trait that explains all they do, 19 lines written for it, a voice, and a card with their
  living face at the first meeting, like a character in a comic. The voices come from a free speech model that runs without a graphics
  card (Kokoro-82M, Apache 2.0); pitch, age, masks, radios and roughness are added by our own script. That costs nothing,
  needs no actor's voice, and a changed word is recorded again in seconds. The card shows the real person at this moment, from a
  second small camera, instead of 48 stored pictures.
- **Consequences:** 3.7 MB more files, but only about 75 KB for each person who turns up. The card draws one person once more for three
  or four seconds. The voices are good, but not actors: they do not shout or cry. Texts and recordings belong together, so
  whoever changes `lines.ts` has to run the script.

## ADR-029: Odd attachments are household things with one trick
- **Status:** Accepted (25 December 2026; the owner asked for more unique weapons and gear, loves wild ideas, and names games with
  humor as favorites).
- **Context:** Sights, muzzles, barrels and magazines were small steps in the same few numbers. Nobody stops in front of a shop
  window for eight percent less kick.
- **Decision:** 13 attachments that everybody knows from home, from a weathercock to a goldfish bowl. Each does one thing that one
  sees and hears happen, and each is also a joke: the look, the name, the line in the armory, the sound, often a word of the player's
  lifter. The trick follows from the thing: opera glasses put people on a stage, a jack-in-the-box ends its tune with a pop. They pay for it with
  handling, noise, force or price. Rivals get the ones that others can see and hear (horn and fire), and all others with their
  numbers only. Unusual guns take an odd part only where it makes sense.
- **Consequences:** All 13 are one file of 1.3 MB that is loaded when somebody carries one or opens the armory. An odd part costs
  up to 4 draw calls and 8,000 triangles, its shadow included, and a gun with four of them 14 and 20,000. What they do is one class (`src/combat/oddities.ts`), their numbers are in `ballistics.ts` like those
  of plain parts. Tunes that everybody knows have to be old enough to belong to nobody.

## ADR-030: A computer gets keys and a larger picture, not a second interface
- **Status:** Accepted (25 December 2026; the owner asked whether mouse and keyboard work, and wants to show the game to
  friends, some of them probably at a computer. The phone stays the main device).
- **Context:** Keys and mouse were half there. With a real mouse the gun fired once and never again, there were touch buttons in the
  way, keys could not be changed, and at 1920 × 1080 everything was as small as on a phone held at arm's length.
- **Decision:** One interface for all. Its layer has its own pixels and is drawn larger as a whole on big windows, instead of a
  second set of sizes. What the player used last decides about signs and settings, not what kind of device the browser reports:
  tablets have keyboards and laptops have touch screens. All that differs is in one style sheet and hangs on one class, so the
  phone cannot be changed by accident. The mouse is held by the browser during a raid; where that is not allowed the arrow
  stays free. A mouse gets a third of the bending of shots and no other help, thumbs keep all of it.
- **Consequences:** Styles must not use the size of the window (`vw`, `vh`), and code has to ask `src/ui/scale.ts` where things
  are. Text is drawn at its real size, so growing costs no sharpness. Full screen and the mouse need a click, so a raid that starts
  without one shows CLICK TO GO ON and waits.

## ADR-031: Hand-made places, packed with big buildings
- **Status:** Accepted (25 December 2026; the owner asked for huge buildings and big maps, and chose maps packed with big
  buildings over wide open country).
- **Context:** A map can be made by hand or by a program that makes a new one each time. Places made by a program all feel the
  same after a while, and nobody learns them. On a phone, distance is also the most expensive thing to draw.
- **Decision:** Places are made by hand and stay the same. Loot, enemies, goals and weather change each raid. Maps grow upwards
  and inwards before they grow wide: first the Grand Hotel with seven floors, then the hall inside the dam, then a larger valley.
  A building is a floor plan painted on a grid of metres; a script turns it into walls, doors, stairs and the simple solids for
  feet, bullets and eyes (`tools/art/rooms.py`). Furniture is a kit: each piece is stored once and copied when the game loads.
  Every floor has its own story, its own light and its own company, and the higher, the worse (`src/ai/tenants.ts`).
- **Consequences:** All surfaces of the world, 23 of them, are one stack of pictures, so a floor with its furniture is one draw call.
  Each building brings its own pictures of stored light, about 3 to 4 MB with everything. Enemies, noises and the search for ways
  had to learn about storeys: somebody one floor up is far away, even when they stand right above.

## ADR-032: What is indoors only exists when somebody is near
- **Status:** Accepted (25 December 2026).
- **Context:** The hotel has 824 pieces of furniture and up to 25 inhabitants. All of it at once is too much for the phone, and nobody
  can see more than two floors at a time.
- **Decision:** Furniture is drawn by part of the building and by floor, only when the camera is near. Inhabitants come in one at a
  time while the player walks towards them, always out of sight, and are neither drawn nor moved while walls hide them and
  nothing concerns them. The eyes get used to the dark: the picture gets brighter indoors, as in life.
- **Consequences:** A full house costs little more than the open valley. Whoever adds a floor has to say which part of the building
  its furniture belongs to (`zone`), and who lives there.

## ADR-033: The phone makes its own simple shapes
- **Status:** Accepted (25 December 2026).
- **Context:** With the hotel a big fight reached 1.5 million triangles, half of them for the picture of the shadows. People alone
  are 8,000 to 15,000 each, and most of them stand far away or behind walls. Simple versions made by the tools would be one more
  thing that every thread has to make for every piece, and more to download.
- **Decision:** The game makes them itself while it loads (`src/engine/detail.ts`, with the simplifier of meshoptimizer). A step is only
  another list of triangles on the same corners, so it needs no picture, no bones and hardly any memory of its own. Where two
  pieces of paint meet, the corners stay, or stripes and letters tear. The shadow of a person, a machine, a gun or a building comes
  from a rough shape that nobody ever sees. Who has nothing in sight, checked along nine lines, is not drawn at all.
- **Consequences:** Between 430,000 and 770,000 triangles instead of up to 1.5 million, with 41 enemies in the valley. New models
  get all of it without anybody doing anything. It takes about 6 thousandths of a second for a person and half a second for all
  furniture, once. Whoever adds something that shows people through walls has to make them visible again, as `Curtains` does.

## ADR-034: What exists is recorded, what does not is computed
- **Status:** Accepted (25 December 2026).
- **Context:** All small sounds were computed from noise and ringing metal when the game loads. That costs no download, but a sound
  recogniser took the footsteps for a drum machine, the wind for the sea, a shot into metal for music and silenced guns for breaking
  glass, and there is no reason to believe that people hear anything else. They are the sounds one hears all the time.
- **Decision:** Steps, doors, hands on a gun, falls, hits, motors and weather are real recordings that belong to everybody (CC0), layered
  by the same tool as the guns and as loud to the ear as the sounds before them. Computed stays what exists nowhere: signals,
  shields, zaps, buttons. Each new sound had to be recognised better than the old one, or the old one stayed (the river, an
  empty gun).
- **Consequences:** Half a megabyte more to download and 17 MB more memory, but 52 clips fewer to compute at every start. So far only
  a machine has judged them, and no person. Whoever adds a sound looks for a recording first.

## ADR-035: Four guns are about what comes after the shot
- **Status:** Accepted (25 December 2026; the owner asked for more unique weapons and gear, and loves the wild ones).
- **Context:** The first six unusual guns differ in how they shoot. More of those would only have been variations, and the file that
  holds their rules was already 550 lines long.
- **Decision:** Each of the four new guns asks for a decision after or before the shot: fetch the umbrella back, stop shooting so that
  the clock rings, let go while the marshmallow is golden, hold until the lamp is bright. They are made of things from the household, as
  the odd attachments are, because one understands a stapler or a barbecue without being told. Each one is a class of its own with one small
  interface (`src/combat/trick.ts`), and the same class serves the rivals, who give more warning: a line of light before the beam, a
  fuse on every rivet. Whoever is beaten in silence leaves by air, so that the quietest gun has the loudest joke.
- **Consequences:** One more such gun is one more file, besides the lists that every gun is in. They cost 0.5 to 0.6 MB each and are
  loaded only when somebody carries them. The bot walks up to everything and never waits for the golden marshmallow, so it comes home
  from fewer raids with the Stoker than a person should: what flies out of its reach and what shoots from afar hurts it most. Whoever
  makes the Stoker stronger on the bot's word may make it too strong.

## ADR-036: Furniture answers, but does not break
- **Status:** Partly replaced by ADR-047: it still answers, and now it breaks, too (25 December 2026; the owner asked for outrageous effects,
  and laughs about household things).
- **Context:** The hotel has 824 pieces of furniture, and a shot left the same hole in all of them. To save the phone work, every room is joined
  into a few large shapes, so a single piece cannot be moved, broken or taken away without taking a room apart.
- **Decision:** The pieces stay as they are, and what they are full of flies out: feathers, letters, water, fruit, socks. Nothing about it is
  serious, everything is recognised in half a second, and it has a sound of its own. All of it is decided by the name of a piece, in one
  table, without anything in the models. Only what the player can see and hear is made, and the more is in the air, the less comes with it.
- **Consequences:** No picture needs more than three draw calls for it. A bathtub that was shot is whole again when the fountain dries up, and a
  vase stays standing among its own pieces. Things that vanish or fall need two small functions in `House` first.

## ADR-037: The first raid is led by one line, not by a lesson
- **Status:** Accepted (25 December 2026).
- **Context:** The owner wants to show the game to friends. Somebody new sees a valley, twelve minutes on a clock, and nothing that says
  what to do. Similar games put a lesson in front, with pages to tap away, or let people fail until they look it up. A lesson has to be
  kept in step with a game that changes every day, and it makes everybody wait who only wants to look around.
- **Decision:** The first raid is a real one, with the free kit. A single sentence on the raid screen names the next thing to do, and
  changes when it is done: open a case, call a lift. A yellow sign hangs on the nearest case. From the call on, the lift's own card
  says the rest, as in every raid. On a computer the menu explains beforehand in three steps what a raid is about. Nothing stops the
  game and nothing has to be confirmed.
- **Consequences:** It cannot go out of date on its own, because it only reads what the raid knows anyway. It teaches the way home and
  not how to fight: that remains to be found out. It returns after every death until somebody has come home once.

## ADR-038: The storm brings jokes, not dangers
- **Status:** Accepted (25 December 2026; the owner asked for outrageous effects, picked the circus beat with a laugh, and laughs about the
  lost sandwich).
- **Context:** Storms had rain, lightning and the circus beat, but nothing one would tell somebody about. A stranded circus lives round
  the station. Similar games use a storm to make everything harder: ours already takes shields away in the gusts.
- **Decision:** What the wind carries is there to be looked at and to be shot at. It hurts nobody, blocks nothing and gives no loot, so
  that it can come at any moment, even in the middle of a fight. Everything starts upwind of what the player looks at and crosses the
  picture: no phone screen is large enough to look for it. The common things come every few seconds at first and half as often after two
  minutes, the great ones every three or four minutes. The sandwich comes once.
- **Consequences:** It costs next to nothing, because every kind of thing is one draw call and lives on the same small engine as the
  furniture's feathers. The other two kinds of weather have nothing like it yet: birds and snowballs would fit into the same place.

## ADR-039: What one throws makes enemies silly, not dead
- **Status:** Accepted (25 December 2026; the owner asked for more unique weapons and gear, loves the wild ones and games with humour).
- **Context:** Similar games have grenades: one more blast, bought by the piece, counted in the bag. Ours has blasts enough, from the
  Cloudburst, the Riveter and most machines. What was missing is something to do when there are too many of them.
- **Decision:** There is one place on the belt, as there is one for a helmet: one kind, a fixed number for each raid, filled up again at home
  for nothing, and lost with the kit. Each kind takes enemies out of the fight for some seconds and hurts them little by itself. It is a thing
  from every home, so that everybody knows what will happen before it does. Giants shiver, stumble and dance too, but not for long, or they would
  not be giants. The peel does not care whose side somebody is on, the lifter's own included, but it takes him for less than a second.
- **Consequences:** Nothing to buy again, nothing to sort, and one button. Rivals only have the duck and the peel: to stand in the snow for
  five seconds, or to dance while somebody shoots, is funny only when it happens to others. The bot kills most of what it throws at before the
  thing lands, so it cannot say how strong they are.

## ADR-040: The map is drawn from the level, and shows only what the player knows
- **Status:** Accepted (25 December 2026; the owner wants the raid screen to feel like those of similar games).
- **Context:** Every game of this kind has a map. The valley changes nearly every day, and the hotel alone has seven floors: a painted
  map would be out of date before it is merged, and a picture taken from above shows roofs and no rooms. Similar games also differ in
  how much a map gives away.
- **Decision:** The map is worked out from the lists that the game itself uses for walls, floors and heights, once, while the cabin doors are
  shut on the way down. What is solid decides how it is drawn: what hides a head is a wall, what one can look over is furniture. It is drawn
  as shapes, so it stays sharp at every size, and nothing has to be downloaded. It shows ground, buildings and lifts from the start, but
  cases only after they have been seen, and enemies never. It does not stop the raid.
- **Consequences:** Whatever is built in the valley is on the map the next day without anybody drawing it. A second house with floors needs
  one line (`Land.build()`). A thing that is drawn but not solid is missing on the map. Looking at it costs time in a raid, on purpose.

## ADR-041: A building can have a story, and the player starts it
- **Status:** Accepted (25 December 2026; the owner wants huge buildings, and humor like in Duke Nukem and Borderlands).
- **Context:** The hotel tells a story on every floor, but nothing changes in it. A second building full of rooms with loot and enemies would
  have been more of the same. And whoever knows a place needs a reason to come back.
- **Decision:** The machine hall has one switch. Before it, the hall is dark and nearly peaceful: the machines hang in their cradles, the strong
  room is shut, the freight lift and the lift on top of the dam are dead. After it, everything is lit and open, and everything is awake.
  The player decides when, or whether at all. Over all this walks a giant who is no enemy: The Foreman minds the rules, not the player.
  Wear a hard hat, and he will wish you a good shift. Every rule can be broken, and he says so before he acts: 11 seconds for a bare head, and a
  few stray shots are forgiven. Only the strong room has no second chance.
- **Consequences:** Enemies can be switched off, a giant can be nobody's enemy, lifts can be without power, and lamps have a switch. All of that is
  there for the next building. A peaceful giant needs care everywhere: aim help, auto-fire, rivals and other machines all had to learn to
  leave him alone.

## ADR-042: What the title does not need comes later, and a house is seen through its doors
- **Status:** Accepted (25 December 2026).
- **Context:** The hall brings 2.6 MB. Every building before the title makes everybody wait, also those who will not go there. And in a hall
  72 m long the way the hotel does it (draw what is near) draws far too much: the cellar, the strong room and the crew's rooms are all near, and
  none of them can be seen.
- **Decision:** The game starts without the hall. It comes while one looks around at home, and the cabin doors stay shut on the way down
  until it is there, for 20 seconds at most; after that the raid starts, and the hall appears when it has arrived. Its walls, solids and
  ways are part of the valley from the start, so nobody can fall into something that is not there yet. Inside, the hall is cut into nine
  parts. What is drawn is found by looking from the eye through one opening into the next part, and through its openings further on.
- **Consequences:** The next building costs nothing before the title. In the great hall with 32 enemies around it takes 160 draw calls and
  420,000 triangles, less than the open valley. Whoever adds a door has to add its opening, or the room behind it stays empty.

## ADR-043: A search for a way knows the far corners
- **Status:** Accepted (25 December 2026).
- **Context:** The way from the arrival into the cellar of the hall is 150 m long and first leads away from it. A search that only knows the
  distance as the crow flies looks at nearly the whole valley, and gave up: enemies and bots stood at the dam's wall, right above where they
  wanted to be.
- **Decision:** While the game loads, the real distances from twelve places at the edges of the valley to everywhere are measured once. The
  difference between two of these numbers is a much better guess for the distance between two places, also through walls and floors. The
  guess counts 15 percent more than it says, so that the search runs ahead instead of looking everywhere; ways get 1.5 percent longer by it.
- **Consequences:** Half the steps for a usual way, and 1 of 1,500 random pairs without a way instead of 17 of 600. It costs a third of a second
  while loading. A map of 300 or 400 m will need more: rough ways between buildings first, and fine ones only near by.

## ADR-044: The game paints the guns that belong to somebody
- **Status:** Accepted (25 December 2026; the owner asked for more unique weapons, likes them wild, and loves Borderlands).
- **Context:** Fifty people should each carry a gun nobody else has. A picture for each would be about 10 MB, and painting them outside the game would
  mean a new export for every idea. Pictures out of an AI service do not know where on a gun the stock ends, and cannot write.
- **Decision:** A gun's paint is a strip of 1.28 m by 32 cm for each side, painted by the game with a brush of its own out of a few lines of code per
  design, and laid round the gun in the shader like paper round a parcel. The models stay as they are. Small pictures come from the icon set
  we have, letters from 14 free fonts that are cut down to what is written.
- **Consequences:** All fifty together are 80 KB, and each one is sharp from close by. A design costs ten lines and no tools. What is on a gun already
  (seams, rivets, scratches) shows through the paint, because it only changes colours. Things on the side of a gun look right, things on top
  are folded in from there: nothing that has to be read belongs on top.

## ADR-045: Rivals have a life of their own, and one can walk in on it
- **Status:** Accepted (25 December 2026; the owner wants people who are each unique, and humor like in Duke Nukem and Borderlands).
- **Context:** Everybody had a look, a voice and jokes. But a player meets a rival from 40 m away, in a fight, and there all of them did the same.
  Their personality was heard, and hardly ever seen. And sneaking up on somebody had no reward but the first shot.
- **Decision:** As long as nobody is looking, each of the 48 does one thing that only they would do. It can be watched from behind a wall,
  and ends the moment they notice: they freeze, stare, throw up their arms and drop everything. That moment is the joke. So it has a time of
  its own, half a second, in which nobody shoots. While they are at it they see and hear less: whoever is careful gets to see the show, or
  the first shot. Everything is made of simple shapes in code, all in one material, because 48 sets of models and textures would have cost
  more than all the people together. It begins sooner when the player could see it, and never closer than 7 m.
- **Consequences:** Nothing to download but the new lines (0.9 MB, a few KB for each person met). Sneaking pays, and so does waiting. A rival who
  is caught is easier to beat for a second or two, which is what they deserve. Whoever adds a person has to think of what they love to do.

## ADR-046: Finds are photographed beforehand, gear by the game itself
- **Status:** Accepted (25 December 2026; the owner wants menus and raid screen to look and feel like those of similar games).
- **Context:** In games like this the bag is the reward: one looks at things, compares them and is glad about them. Ours showed the same few thin
  line signs for everything, and the best find of a raid was a line in a list. The game can photograph gear itself, because it has models of it.
  Finds never lie around as models, so there was nothing to photograph.
- **Decision:** Every find gets a small model, made by a script like all our art, and is photographed beforehand with real light, glass and metal: better
  than the phone could do it, and with nothing to do for it. All pictures are on one sheet of 256 pixels for each cell of the bag, so that a big thing
  has a big picture. Gear is still photographed by the game: there is more of it, it changes, and one wears it. A picture shows the thing alone; how
  rare it is stays the business of the tile. Labels and papers carry jokes, for those who look closely.
- **Consequences:** One download of about 860 KB that nobody waits for. A new find costs a model of some thirty lines; until it has one it shows its sign.
  The models could lie in the cases of the valley one day, but they are made for a picture and would have to become lighter first.

## ADR-047: Furniture falls apart into its own parts, where it is
- **Status:** Accepted (25 December 2026; the owner asked for outrageous effects, and laughs about household things).
- **Context:** Whatever is shot has to show it, and a chair that has lost its stuffing three times and still stands there is funny only once. Games
  usually keep a second, broken model for each piece, or cut it up with a tool beforehand, and draw every splinter by itself. We have 86 kinds, no
  room for more downloads, and rooms that are drawn as a few joined shapes so that the phone can keep up.
- **Decision:** Our models are put together from legs, boards, cushions and bottles anyway. So a piece breaks into just these: the corners of each part are moved
  inside the joined shape of the room, by a small computation of our own for falling, tumbling and coming to rest. What lies there stays until the
  next raid. How a piece ends is decided by its name, in one table, and each kind should end the way one secretly hopes it would. The hotel writes a
  bill for it that nobody has to pay, because breaking things is fun and must never cost the player anything.
- **Consequences:** No new models, no new draw calls, and rubble costs nothing once it lies still. A piece can only break where its model has a seam: a door
  or a bench only topples over. Rubble cannot be stood on and hides nobody, so cover can be shot away. Parts do not
  push each other, they only come to rest on large ones; in a heap one can see some of them go through others.

## ADR-048: There is only one, and it can be lost
- **Status:** Accepted (25 December 2026; the owner asked for more unique weapons and loves Borderlands).
- **Context:** Every rival carries a painted gun that nobody else has. One wants to have it as soon as one sees it. In games like this such things
  are drops: they come with luck, again and again, until nobody looks at them any more. Ours belong to somebody whom the player has met,
  heard and laughed about.
- **Decision:** Each of them exists once. It is with its owner or with the player, never with both, and nobody sells it. Beating its owner is
  the whole price: it always lies in the pack, without luck. It is a bit better than the same gun out of the shop, so that it is worth wearing and
  not only worth hanging up, and it is lost like everything else one dies with. Then its owner has it back and can be asked again. To make it
  matter at once, any gun one finds can be shot with on the spot, and the gun from home goes on the back. It stays with the player, so nobody
  loses anything by trying.
- **Consequences:** Who somebody is matters now for what one gets from them, and a page with fifty shadows is a reason to go down again. A gun that
  nobody can lose for good needs no protection against bad luck. Whoever has all fifty meets fifty people with plain guns. Everything that
  remembers the gun of the player must cope with another one in the middle of a raid.

## ADR-049: The album pays once, and tells where to look
- **Status:** Accepted (25 December 2026; the owner wants a full game with menus that feel like similar games, and loves jokes).
- **Context:** Whatever one carried home was sold a minute later and forgotten, with its picture and its joke. After a few raids only the price counted, and a tin of
  seeds stayed in its case. Extraction games make people come back with tasks and lists. A plain list of what is missing feels like work.
- **Decision:** An album that belongs to somebody: Grandma. It fills by itself with everything that comes home once, and nobody has to give anything
  away or keep it for that. What is missing shows its outline and a hint in her words about where to look, so that a hole on a page is a
  plan for the next raid. A first time gives a little experience, a full page pays once and gives a name to wear. During a raid the word NEW
  stands on everything that is not in it yet. One can look at everything from close up, because the jokes are on the labels.
- **Consequences:** Common things matter for a while, and that is all they have to do. Prizes are small beside what a good raid brings (28,500 tokens for
  all five pages together), so nobody has to care about it. Every new thing in the game needs a place, a hint and a large picture. The hints have to be kept true when
  somebody moves things about in `src/world/loot.ts`.

## ADR-050: Every one of them has one trick, and says so
- **Status:** Accepted (25 December 2026; the owner asked for more unique weapons, says "I do like wild!" and loves Borderlands).
- **Context:** The fifty guns there is only one of had paint, a joke and 15 % more damage. Whoever took a second one had seen everything that a third could
  bring. In a game on a phone nobody reads a table of numbers in the middle of a fight, so a gun that is special in numbers only is not special.
- **Decision:** Each gun does one thing that no other does, and it fits its owner: Tove's trips people who never trained their legs, Emil's gives grades,
  Jin's has a bad connection. The trick is over or beside whoever is hit, written like in a comic and heard, at the moment when it happens. It works
  only in the hands of the player: rivals stay readable, and a gun begins to live when one takes it. About a quarter stronger than the plain gun is the aim,
  and some are only funnier. All of them are small pieces of code with the same few hooks, without anything to download.
- **Consequences:** Which gun one takes from whom is a real question. Words in the world have to share the place over a head with what people say, with
  the compass and with the buttons, which costs more care than the tricks themselves. Fights can become louder and fuller than before, so a trick may say something
  only now and then (`may`). Balance is the test bot's opinion until people have played it.

## ADR-051: The people of the album come to the door
- **Status:** Accepted (25 December 2026; the owner wants people who each look unique, loves the wild ones, and loves jokes).
- **Context:** There are 48 rivals with their own look, voice and hobby, and in a raid one sees four or five of them, often from far away and for seconds. Who one
  has met was forgotten with the raid. A list with small portraits would have shown that there are many, not who they are.
- **Decision:** They get a page in Grandma's album, and the page shows them alive: whoever is tapped comes and stands in front of the station, does what
  they do, and can be startled again and again. How much one sees depends on how well one knows them. The hobby is only shown to those who sneaked up
  on them in the valley, and only that fills the place. Meeting them shows the face, with a question mark. Grandma comments on it, because she knows
  everybody's secrets. The small pictures are photographs, taken by a tool from the game itself: 48 living people would be too much for a phone.
- **Consequences:** There is a reason to creep up on somebody instead of shooting, and it takes many raids to fill the page. New clothes need new
  photographs, or the page and the person beside it do not match. Whoever is new in the game needs a hint, a hobby, a line for being caught and a remark by Grandma.

## ADR-052: What stands outdoors is looked up by its size, and says something before it explodes
- **Status:** Accepted (25 December 2026; the owner asked for outrageous effects and sounds, laughed out loud at the humour, and loves Borderlands and Duke Nukem).
- **Context:** Indoors everything that is shot answers and breaks. Outdoors, where a raid begins and ends, a car was a rock in the shape of a car. The valley is one
  model in a few large pieces, built by the thread that makes the world, which changes it often. Nothing in it says which triangles are a car.
- **Decision:** The game finds them itself. Every car, crate, barrel, lamp post and panel comes from the same few functions in `tools/art/build.py`, so each has a
  solid box of a size of its own. `Yard` looks for those boxes when the first raid begins, and takes whatever hangs together inside the bounds of such a thing. It stays part
  of the valley, and costs nothing, until the first bullet; only then does it get a shape of its own. From there on it is a piece of furniture like all others.
  A vehicle is a small character: it calls for help, warns, and has a last word. Its alarm lures enemies, so that shooting a car is a plan and not only a noise, and
  between the fire and the bang there are three to five seconds in which one can run, or chase somebody there.
- **Consequences:** Whoever moves cars about in the level, or adds one, has nothing to do for it. Whoever changes the size of a car's box in `build.py` has to change it in
  `SORTS` in `src/fx/yard.ts` as well, or the car is a rock again. The search takes about a tenth of a second, once. The shadows and the light that were painted into the
  valley beforehand stay on the ground when a car is gone. Machines that talk have voices of their own; the player's lifter keeps his.

## ADR-053: The bill is a joke, and it stays one
- **Status:** Accepted (25 December 2026; the owner wants a full game, and loves the humour of Borderlands and Duke Nukem. The bill itself was our own idea).
- **Context:** Hundreds of things can be broken in a raid, and the game has added up what they cost since ADR-047, but nobody saw it. A bill that takes tokens
  would teach people to walk round the furniture. A line with a number on the page after a raid would be read once.
- **Decision:** It comes as post. Whoever owns what was broken writes a letter: the hotel, the power company, the town. A house without a letterhead of its own
  belongs to the town, so nothing is ever left out. The debt is added up for ever and kept with the save, and the letters know how many there were before: twelve headings
  for the hotel, nine for the power company, seven for the town, and after that they are numbered. One can do one thing with a letter, and that is tearing it up, copies
  included. No token is ever taken, no trader minds, and nothing gets harder. The dearest thing gets a remark by hand, so that two bills are seldom the same.
- **Consequences:** Whoever adds a thing that can be broken gives it a price in `src/fx/bill.ts` and can give it a remark in `src/config/mail.ts`; without one it gets a general
  one. The sum is a score for those who like to break things, and stands in the open for a joke that somebody may want to make with it later (a certificate for the first million).
  Two numbers for each sender is all that is saved, because a save in the cloud has room for 8,000 characters.

## ADR-054: Borrowed clothes fool everybody, once
- **Status:** Accepted (25 December 2026; the owner wants people who each look unique, loves the wild ones, and loves the humour of Borderlands and Duke Nukem. Wearing their clothes was our own idea).
- **Context:** There are 48 outfits in the game, from a bathrobe to a villain's coat, and the player, who is seen in every menu and on every ride, always wore the same jacket.
  Whoever was caught at their hobby filled a place in an album, and that was all. A shop for clothes would have been one more list with prices.
- **Decision:** Whoever is caught leaves the player their clothes, for nothing and for good; they are not lost with the gear. Body, face, hair and voice stay, so that it is always the
  same person who has something silly on. Clothes protect nobody. They do one thing in the valley: rivals who mean harm take the player for the one they know. That is a joke with
  a use. It gets one past them, or near enough to begin the fight, and it is over as soon as somebody has said hello and looks twice. It works once with every squad.
- **Consequences:** Sneaking up on people pays twice, with a picture and with something to wear. Hearing 48 people fall for it needed 192 more lines. Armor and backpacks have to fit
  over robes, capes and blankets, on a body they were not made for. A helmet takes the place of the hat, and heavy armor hides much of the shirt; in the closet one sees that before
  one goes down. Whoever writes a new rival writes these four moments and one line about their clothes as well.

## ADR-055: The town continues the valley, and is a house without a roof
- **Status:** Accepted (25 December 2026; the owner wants big maps, and agreed to have them packed with big buildings first).
- **Context:** After the hotel and the hall, the valley was full. It could grow to the sides, to the north behind the dam, or to the south, behind the station where every raid
  begins. A second map would need a choice before each raid, a second ride, and twice the download.
- **Decision:** South. The ride crosses it, so that the first thing one sees of a raid is what there is to explore. It lies six metres lower, behind a wall: from the valley one sees
  roofs, from the town one sees the dam, and neither has to be drawn in full from the other. The ground stays one piece, with one set of ways and one map. Everything built there is
  a model of its own with its own furniture, made with the same tools as the hotel, only that it stands under the sky and takes its light from there. It can be built, lit and packed
  without touching the valley.
- **Consequences:** The download grows by about 5 MB, which is why the furniture of hotel, hall and town now loads after the title, while one looks around at home. Changing the ground means
  computing the valley's light again (20 minutes); changing the town does not. Things that belong to the valley as a whole (trees, lifts, roofs one can shelter under) come from lists of
  both places. The big buildings are shells until each gets a house of its own; then the town's light has to be computed once more, because their doors open.

## ADR-056: Those who live in town have something better to do
- **Status:** Accepted (25 December 2026; the owner laughs at Borderlands and Duke Nukem, and wants a lot of life in a big place).
- **Context:** Thirty more enemies who all look for the player would make the town a wall of bullets, and too much for a phone. An empty town would be a stage set.
- **Decision:** Everybody there is busy. A queue waits for a shop that has not opened for years, and minds nobody who stands in line behind it. Fans look at a stage. A Wrecker waits on platform 1. A giant sleeps
  next to the fondue. They only turn on the player who disturbs them, and one can see what would disturb them before doing it. For whoever wants a fight there are four large toys, and each one
  does the same to everybody: what flattens machines flattens the player too, a little less. None of them needs a key or a menu, only curiosity.
- **Consequences:** Machines can watch something (`watch()` in `wardens.ts`), and `Company` is shared by hotel, hall and town. Whoever lives far from the player is not there yet, and comes in out of sight.
  Whatever rolls uses one class for hitting people (`Crush`). Jokes about the festival are the town's thread through all signs, and none of them is needed to play.

## ADR-057: A trick may bring a bus, and tidies up after itself
- **Status:** Accepted (25 December 2026; the owner wants more unique weapons, says "I do like wild!", and loves Borderlands and Duke Nukem. What the 22 do was our own idea).
- **Context:** The first 28 tricks (ADR-050) count, pay, heal and push, and get by with words. For the other 22 the jokes need things and people of their own: a bus nobody
  waits for, a gavel as high as a house, a squad of garden gnomes. And they change others: their size, their colour, their voice, the way they walk.
- **Decision:** They may. All models lie in one extra file, which is only fetched when somebody carries one of the eight guns that need it. A trick reaches into others only through a few
  switches with a plain meaning (how fast, how strong, how large, how high the voice, where to go first), and whatever it turns it turns back itself. Tricks work in the player's hands
  only: a rival with the same gun shoots with it like anybody. A trick is worth about a quarter more damage, and some are worth none at all: a rival who dances has already helped.
- **Consequences:** Whoever writes a new trick needs a model only if a word will not do. Whoever changes how people move, how they are drawn or how they speak has to keep those
  switches working. The numbers come from a bot that plays without humour and without fear, so a person should have the last word about them.

## ADR-058: Home is a place one walks about in, and the menus stay
- **Status:** Accepted (26 December 2026; the owner asked for "a base of operations that has people to interact" and loves dogs. Place, dogs and telescope were our own idea).
- **Context:** Between raids there were pages with a picture behind. A base that one has to cross for every purchase would be nice twice and tiresome after that, most of all with thumbs on glass.
- **Decision:** Both. The base is one house of its own, high above the valley, and everybody and everything has a place in it. All pages can be reached on foot and by one tap on a
  plate, and they are the same pages. The camera glides from the lifter's back to the page and back. The dog has no use that one could lose: it is there to be liked.
- **Consequences:** Whatever is built later needs a spot in the house as well as a page. The base has a floor and solid things of its own (`HouseData.alone`), so nothing in it can
  change a raid. Two places that are far apart cannot be seen in one flight of the camera, so it gets dark between the station's road and the base.

## ADR-059: Finds are for building and making, and a star says for what
- **Status:** Accepted (26 December 2026; the owner asked for "a use for the items collected in raids other than selling them. Use them for upgrades, tasks, recipes to make weapons and gear" and for
  "storage that can be expanded". The six parts, the meals, the stars and Henk's broom were our own idea).
- **Context:** Everything carried home was sold. A list of materials can make that worse: one has to remember what is needed for what, and sells the wrong thing.
- **Decision:** Named finds, not abstract materials: a kennel needs a bathrobe and a tin of barley, and the line under each says where such a thing lies. The player stars up to four plans, and the game does the
  remembering: it marks what is missing in the valley and keeps back what is put by. Making a thing costs about two thirds of buying it. Nothing that is built adds damage or health; it saves money and time, or
  tells more. Meals are the exception, and last for one raid.
- **Consequences:** Shelves have to be able to be full. What does not fit is never lost without a word: it lies on the floor of the stash, the page after the raid, the stash and the page RAID say so, and only the
  next ride down turns it into money, at half its price. Whoever adds a find should ask what it is good for; whoever adds a recipe checks its price against the shop.

## ADR-060: People ask for things again and again, and always for named ones
- **Status:** Accepted (26 December 2026; the owner asked for "tasks" as a use for what comes home. The board, the present and the dog's notes were our own idea).
- **Context:** The jobs of the traders are eleven, about shooting, and over some day. A list of errands that a machine makes up ("bring 5 parts") never ends, and nobody remembers one of them.
- **Decision:** 42 requests written by hand, picked at random, three or four at a time and one per person. Each wants one or two named finds, so that it is also a hint where to go. None has a deadline, and NOT NOW
  sends one away for free. They pay about 1.6 times what the things are worth, or half of that and a piece of gear.
- **Consequences:** A find is worth keeping even when nobody asks for it today. After sixteen others a request can come back, so a new one is always welcome: a line in `src/config/errands.ts` is enough.

## ADR-061: Cheap guns are different, not worse
- **Status:** Accepted (26 December 2026; the owner asked for "more generic guns that are easier to find and cheaper to make and buy").
- **Context:** Whoever lost a gun went back to the free carbine, because the next one cost 3,200 tokens. Weaker copies of the dear guns for less money would be thrown away the moment they are found.
- **Decision:** Six plain guns for 350 to 2,400 tokens. All are about as strong as the carbine over a whole magazine, and each has one thing it does better than anything else at its price, with a weakness to match.
  They share one file, one picture and the recordings of the four old guns, played higher or deeper.
- **Consequences:** Losing one costs what one good find brings. 2.1 MB more to download, after the title. The dear plain guns keep their numbers. Real recordings for the six can come later without a change of the code's shape.

## ADR-062: Rounds are tricks, like those of the guns there is only one of
- **Status:** Accepted (26 December 2026; the owner asked for "different ammo types").
- **Context:** The four kinds there were differ by numbers that nobody sees in a fight. The guns that belong to somebody already have a small interface for tricks (`Knack`): hit, wall, killed, every picture.
- **Decision:** A kind of rounds is such a trick as well, and `Knacks` lets the gun's and the rounds' work side by side. Each new kind has to be understood without reading: fire, bounce, bees, popcorn. They hit weaker by themselves
  and make up for it with what comes after. Only the player's rounds do this, as with the tricks of the guns.
- **Consequences:** Every gun that takes rounds times 8 kinds, and all one-of-a-kind guns, mix without a line of code for any pair. A new kind is a numbers line, a recipe, a drawing and one function in `src/combat/loads.ts`.

## ADR-063: Whoever steps off the lift gets time, and never knows where
- **Status:** Accepted (26 December 2026; the owner: being swarmed at the first step off the lift "feels bad", and "could there be random insertion points?").
- **Context:** When the town was built, its robots moved in right behind the station where every raid began. All raids began with the same 20 seconds, and many ended there.
- **Decision:** Each raid begins at one of four lifts, drawn by lot, never the same twice running; all others take one home, so there is always a way to walk. Four things keep the arrival fair: nobody is placed within 44 m of the station; for 25 seconds
  nobody notices the player, unless they walk 15 m away or shoot; only a few come at the same time, more with the level, with the minutes and when a lift is called; and hits begin at half their strength and grow to the full one in 100 seconds.
  The very first raid keeps lift 3, because the guide and the title show the way from there.
- **Consequences:** No new stations were needed: all of them had lever, siren and doors already. Places in the valley have to work from every side now. Lift 4 on the dam is left out, because it has no power at the start. Standing still by the lift is
  safe for a while and earns nothing.

## ADR-064: The films are drawn by the game, and the light in the cinema is mixed
- **Status:** Accepted (26 December 2026).
- **Context:** A cinema needs films. Videos would cost megabytes, and a phone has only a few decoders. The joke with one's own shadow on the screen needs the real beam.
- **Decision:** Three films are drawn with a few shapes on a small canvas. The hall's light is baked three times, and the game adds up daylight, lamps and film. Shadows on the screen are drawn from where people stand between lens and screen.
- **Consequences:** 1.6 MB for a whole building, no video, no moving light to work out. A new film is one function in `src/world/reels.ts`.

## ADR-065: Black Friday is a fight one has to order
- **Status:** Accepted (26 December 2026).
- **Context:** The queue before the department store has been waiting for its sale since the town was built. A building of three floors full of awake machines would be one more place to shoot one's way through.
- **Decision:** At first the store is dark and nearly peaceful: its machines sleep in the beds that are for sale. Whoever pulls the switch in the office on the top floor gets the lamps, the moving stairs, the great door, and everybody at once, but they all want
  the same microwave and care for nothing else. One can stand among them. Whoever takes it has all of them for enemies. It is worth 4,600 tokens, and it is always there.
- **Consequences:** The player picks the moment, the way out, and whether it happens at all. The queue outside takes part, so it is gone afterwards. The microwave is no longer found anywhere else in the town.

## ADR-066: Nobody stands there with an empty gun
- **Status:** Accepted (26 December 2026).
- **Context:** The owner: running out of ammo feels bad. Spare rounds only came out of machines, and whoever had none left could neither fight nor get any.
- **Decision:** Three things together. Something to hit with that never runs out, on a button of its own, and on FIRE as soon as there is nothing left to shoot, so that the thumb does not have to learn anything in the
  worst moment. A leap at the target, because on a phone nobody can walk the last metre and aim at once. And crates that fill up every gun, in other places each raid, with a sign when one runs low.
- **Consequences:** Rounds are no longer what ends a raid; health and time are. A blow is worth about two shots of the carbine and needs somebody to stand next to a machine, so guns stay the better choice as long as there are rounds. The places of the
  crates are a list in `src/world/ammo.ts` and need a look when walls move.

## ADR-067: Three guns from home, and one of them never runs dry
- **Status:** Accepted (26 December 2026).
- **Context:** The second half of the same wish: the owner asked for a sidearm and a second rifle too. There was one gun from home and room for one that was found.
- **Decision:** A place for a second main gun, which may stay empty, and one for a small gun, which never is: whoever has nothing else carries the Pea Shooter, free and with peas without end. One button goes through all
  guns that still have something in them, because the thumb has no room for more, and FIRE changes guns by itself when the one in hand is empty. Whoever wants a certain one takes it on the bag page, which nobody has to do in a fight.
  Each gun has parts of its own, and rounds that were bought once feed all of them, so that a second gun costs one price and not two.
- **Consequences:** FIRE as a blow only happens to those who chose a small gun with an end to its rounds. A full kit is worth more, so it hurts more to lose; the second place is empty at first and the free kit has the pea shooter as well.
  Peas are weak on purpose: a main gun does two to three times as much in the same time.
