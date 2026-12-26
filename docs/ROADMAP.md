# Roadmap

Every step ends with something to play. The newest state is in [HANDOFFS.md](HANDOFFS.md).

## Done: one really good fight (first checkpoint of Last Lift Out)
- **Status:** the owner played it, liked it, and it is on the live site since 24 December 2026.
- New look: real models, the valley with stored light, weather, effects. One map: Stillwater Dam.
- Enemies that see, hear, warn, flank, take cover and fight each other. Six Wardens, computer-run rivals.
- New gun feel: the gun in view while aiming, recoil, hits that show, aim help, optional auto-fire.
- The whole loop: ride down, search, fight, call the lift, ride home, sell, buy, go again. Free kit, own gear, insurance.
- New menus, five buttons, progress saved on the device, a picture that adjusts itself to the phone.

## Now: a base of one's own
The owner wants a base with people, storage that grows and workbenches, a use for what one brings home, plain cheap guns and kinds of ammunition, and loves dogs.
1. **A house to walk about in**: done. People, the known pages in their own corners, six dogs, a telescope.
2. **Things to build and make**: done. Six parts of the house grow with finds, 80 recipes, eight dishes, stars on what is still needed.
3. **Tasks**: done. 42 requests by the people of the base and the dog, on a board, with a present for every fifth.
4. **Plain guns**: done. Six for 350 to 2,400 tokens, common in the valley, with a recipe each from the first workbench on.
5. **Kinds of ammunition**: done. Rubber, honey, popcorn and hot rounds beside the four that were there.
6. **Never helpless without a round** (the owner: running out of ammo feels bad): something to hit with and ammo crates are done; next a place for a
   sidearm and one for a second gun.

## After that: a valley full of big buildings
The owner wants a full game: huge buildings, more of everything, and a lot of fun. Maps get packed with big buildings before they
get wide (ADR-031).
1. **The Grand Hotel**: done. Seven floors, each with its own company, see the [game bible](GAME_DEV_BIBLE.md).
2. **The machine hall inside the dam**: done. A main switch that lights it and wakes it up, The Foreman, a generator that
   can be shot off its crane, and a fourth lift on the dam. Ideas for it: lamps that swing, a secret drain that leads out.
3. **A larger valley**: done from outside, 160 by 320 m. The town of Stillwater with its streets, a canal, a railway, 27 houses and four large toys: a rolling cheese, a
   church bell, a cow band and a night train.
4. **The big buildings of the town, one after the other**: the cinema LUX, where machines watch a film, and the department store, where Black Friday can be
   switched on, are done; next the cheese works; the railway station; the church.
5. **Goals that change each raid**, so that there is always a reason to go somewhere else: bring back the power, rob the strong room, find
   somebody.
6. **New maps**, about 400 by 400 m, each packed with big buildings: the pass in the snow first.

## Next to it: everything else a full game needs
1. What the owner finds: feel (TUNE), speed (speed report), anything that breaks.
2. Gear: ten unusual guns, helmets, vests and backpacks to pick one by one, 13 attachments with a trick each and four things to throw are
   in the game, and so are fifty guns that belong to somebody, can be taken away from them, and have a trick each. Next comes number 51, a
   present from Grandma for a full album. After that more to throw (a whoopee cushion, a garden gnome whom everybody shoots at, a vacuum
   cleaner).
3. Menus, title and raid screen are new, on the phone and on a computer, somebody new is led through the first raid, there is a map with
   every floor, an album of everything one has ever carried home, the fifteen things of the town below the station included, and post from
   everybody who had something broken. Next come photographs of what one wears, and a look back at the way one took.
4. Music, voices, sounds and effects are new, rooms sound like rooms, furniture answers when it is shot and falls apart when it has had
   enough, so do the cars, lamp posts and solar panels of the valley, and a storm carries the circus through it. Next come the crashed supply pod,
   which takes off once more, a dam that leaks where it is shot, and 103 more jokes that wait for their recordings.
5. Everybody has a look, a personality and a voice, and the town talks back. So do The Concierge and the Bellhop. A stranded
   circus lives round the station, talks to whoever taps it, and throws whoever comes home alive into the air, on the beat. The
   Foreman of the machine hall has his voice, too. When nobody is looking, all 48 rivals do what they love best, and can be caught at it.
   A page in the album remembers whom one has met and caught, and brings them to the door. Whoever was caught leaves the player their clothes,
   and rivals are fooled by them, once. Next could come people for the town below the station, and a word from the circus about what one wears.

## Then: more art
- A second look for each Warden.
- Wind in trees and cloth, water in the basin, better snow and rain on surfaces.

## Then: reasons to go down again
- Spawns, cases and weather that change more from raid to raid; events in the valley.
- Jobs with a story: Odile, Bram and Dr. Seva want different things.
- Wardens that grow with the player, one big hunt per week.

---

# History: the first version, "Speranza Zero"

### Milestone 0 — Studio Bootstrap & Infrastructure
- **Status:** ✅ Complete (Dec 23, 2026)
- **Deliverables:**
  - Deep comparative research dossier (*Escape from Tarkov* & *ARC Raiders* through Dec 2026 + Galaxy Z Fold 7 hardware profile)
  - GitHub repository `BDoan/speranza-zero` initialized with `README.md`, `docs/RESEARCH.md`, `docs/GAME_DEV_BIBLE.md`, `docs/DECISIONS.md`, `docs/ROADMAP.md`, and `docs/HANDOFFS.md`
  - Google Cloud Starter Tier project (`quick-filament-64flp`, `us-east1`), Firebase Web App, Google Sign-In provider, and named Firestore Enterprise DB (`speranza-zero-db`)

---

### Milestone 1 — First Playable Vertical Slice: *Topside Combat & Extraction*
- **Status:** ✅ Complete & Live (Dec 23, 2026) — `https://speranza-zero-152217429270.us-east1.run.app`
- **Goal:** A genuinely thrilling, playable 3D extraction raid loop running smoothly in Chrome/Samsung Internet on Galaxy Z Fold 7 and desktop browsers, with cloud-synced Speranza Stash persistence.
- **Playable Features:**
  - **Procedural 3D World (*Dam Overlook*):** Multi-elevation retro-futurist Italian concrete ruins, aqueduct arches, supply bunkers, cover walls, dust motes, sunlit horizon sky shader, and orange extraction beacon pad.
  - **Dual Camera & Controls:** Third-person OTS with dodge roll + seamless **First-Person Tarkov ADS Optic Zoom** (Iron, Reflex Holo, 4× Scope); Fold 7 dual-thumb virtual controls, optional Gyro fine-aim, Gamepad API, and full Desktop KBM support.
  - **Tarkov Gunsmith & Ballistics:** Live procedural 3D weapon builder (*Carbine-74, Vesper-9, Ferro-308*; Optics, Suppressor/Compensator, Barrels, Mags) + real-time **Ammo vs. Armor/ARC math** (*Flesh, FMJ, AP, EMP-Ion*).
  - **Shield + 7-Zone Medical Simulation:** Rechargeable energy shield blocking 1-taps + localized Head/Thorax/Stomach/Limbs damage, Bleeds, Fractures, Bandage/Tourniquet/Splint/Shield Cell wheel, and Mag Check.
  - **Procedural ARC Enemies + Autonomous Rival AI Raider:** Articulated *Ticks*, hover-tilting *Wasps* (shootable rotors!), IK-walking *Leaper* mini-boss (glowing rear weakpoint!), plus an autonomous AI Rival Raider who loots, fights ARCs, and responds to **Truce** pings—plus a **Ceasefire PvE** raid toggle!
  - **Pure-Code Web Audio Spatial Soundscape:** Synthesized unsuppressed/suppressed gunshots, shell casings, ARC rotor whines & scanner chirps, hits/ricochets, bleed heartbeat, and extraction siren.
  - **Speranza Hideout + Cloud Sync:** Physical grid loot haul, Secure Pouch (2×2), sell/equip loop, and Firebase Auth (Google Sign-In) + Firestore (`speranza-zero-db`) cloud save sync.
- **Exit Gate:** TypeScript + Vite build green, audited `firestore.rules` (score ≥ 4/5) deployed, live Cloud Run HTTPS URL verified, GitHub repo + README + Handoff Ledger updated.

---

### Milestone 2 — Deep Tarkov Fusion: *Grid Stash Tetris, Hideout Workbench & Traders*
- **Status:** ✅ Complete & Live (Dec 23, 2026) — `https://speranza-zero-152217429270.us-east1.run.app`
- **Deliverables:**
  - True physical 2D **Grid Stash Tetris** (`8×6` Stash + `2×2` Death-Proof Secure Pouch) with tap-to-place collision highlights, 90° rotation, Auto-Sort Tetris packer, and mid-raid `BAG [TAB]` Secure Pouch transfer (`src/systems/stashGrid.ts`)
  - **Speranza Hideout Workbench & Med Station:** Multi-tier station upgrades (Lv 1 → Lv 3) and 6 salvage crafting recipes (*EMP Ion Charge Kit*, *Class 4 Ceramic*, *Class 5 Titan + Shield Mk.III*, *Caravan Bulkhead*, *Trauma Bundle*, *Med-Isotope Synthesis*) (`src/systems/hideoutData.ts`)
  - **3 Speranza Traders & Multi-Stage Contracts:** *Shani* (ARC Recon), *Vittore* (Armorer & Gear Insurance), and *Dottore* (MedTech) with Reputation tiers, category payout bonuses (+20–25%), and 8 auto-tracked Contracts
  - **Procedural Gunsmith 2.0:** 360° touch/mouse **Orbital 3D Weapon Inspection Viewer**, zoom slider, live **Test-Fire SFX** dry-audition, and the 4th platform: ***KESTREL-12*** 8-pellet combat shotgun
  - **Tactical HUD Upgrade:** Live compass distance & cardinal bearings to Ascender ALPHA & BRAVO extraction pads

---

### Milestone 2.5 — Rust Belt Visual Overhaul & Custom HUD Layout
- **Status:** ✅ Complete & Live (Dec 24, 2026) — `https://speranza-zero-152217429270.us-east1.run.app`
- **Deliverables:**
  - **Pure-Code PBR Normal Maps & PMREM Sky Reflections (`src/engine/textures.ts`):** Runtime 512×512 Sobel tangent-space normal maps across terrain, poured concrete, peeling terracotta brick, ribbed corrugated rust-steel, cracked tarmac, and beveled ARC ceramic armor + golden-hour Mediterranean `PMREMGenerator` environment reflections
  - **Sculpted 3D Terrain, GLSL Sky & Iconic Landmarks (`src/world/damOverlook.ts`):** Analytic vertex-displaced heightfield with biome vertex colors and Apennine mountain rim, GLSL Rayleigh/Mie sky shader with drifting FBM clouds + distant shattered Orbital Ring, curved `ExtrudeGeometry` Roman-industrial aqueduct arches, angled dam spillway + reflective runoff pool, crashed smoking ARC Drop-Pod, solar arrays, umbrella Stone Pines, and **650 GPU-instanced wind-swaying grass tufts**
  - **Sculpted Cassette-Futurist Actors & Bunker Armory (`src/entities/actors.ts`, `src/engine/raidEngine.ts`):** Layered-poncho Raiders with rounded visor helmets, bedroll packs, and flexing whip antennas; curved `LatheGeometry` ARC Wasps with ducted-fan rings (trailing smoke/sparks when damaged), curved-carapace ARC Leapers with hydraulic legs & HDR Fusion Core, plus a moody **Speranza Subterranean Bunker Armory Bay** behind the 3D Gunsmith
  - **Selective HDR UnrealBloom & `ULTRA / 120Hz` Toggle:** `EffectComposer` + `UnrealBloomPass` + `ACESFilmic` `OutputPass` with a 1-tap `ULTRA` vs `FAST (120Hz)` graphics toggle in Hideout and mid-raid
  - **Movable & Resizable Touch HUD Editor (`src/systems/hudLayout.ts`, `src/ui/appUi.ts`):** Drag any of the 9 touch HUD buttons anywhere on screen, resize each button (`65%–175%`), tune opacity (`35%–100%`), apply `Default` / `4-Finger Claw` / `Big Thumbs` presets, and auto-save separate layouts for Galaxy Z Fold 7 Unfolded 8.0" vs Cover 6.5" screens—accessible from Hideout Controls or live mid-raid (`HUD` button)

---

### Milestone 3 — Living Rust Belt: *Bosses, Dynamic Weather & Diplomacy*
- **Status:** ✅ Complete & Live (Dec 24, 2026) — `https://speranza-zero-152217429270.us-east1.run.app`
- **Deliverables:**
  - **New Apex ARCs (`src/entities/actors.ts`, `src/engine/raidEngine.ts`):**
    - ***ARC Bastion*** — Heavy 6-legged siege hex-walker boss (`1,150 HP + 220 Shield`, Armor Class 5) with 4-round rotary Gatling barrages, **2 destructible shoulder turrets** (breaking both neuters its primary DPS), HDR dorsal reactor core (`2.5×` crit), live top-of-screen Boss Health Bar, and mythic **Bastion Reactor Matrix** (`11,500 CR`) drop
    - ***ARC Firefly*** — Incendiary flamethrower hunter-drone with volatile glowing underbelly fuel tank weakpoint (`2.4×` crit) dropping **Volatile Incendiary Cell** (`3,900 CR`)
    - ***ARC Comet*** — Rolling geodesic patrol sphere that charges an expanding ground seismic shockwave ring (dodge-roll i-frames clear the blast!)
  - **Dynamic Map Conditions & Phase 2 Weather Shaders (`src/world/damOverlook.ts`, `src/audio/synth.ts`):**
    - ***Cold Snap* (`+35% Loot`):** Snow-dusted terrain palette, 780 falling snow particles, procedural frostbite edge vignette & hypothermia damage, plus 3 marked heated **Warming Shelters** with flickering fire-barrel braziers
    - ***Shrouded Sky Hurricane* (`+50% Loot`):** Darkened storm GLSL sky shader with sheet lightning flashes + rolling Web Audio thunder, 780 angled rain streaks, physical crosswind drag, and peak-gust shield debris interference outside shelters
  - **Rival Raider Squads & 4-Option Diplomacy Comms Wheel (`src/ui/appUi.ts`, `src/engine/raidEngine.ts`):**
    - 3 autonomous Rival Raiders launching dynamic colored sky flares + 4-option **Rival Comms Wheel** (`COMMS [G]`): *Don't Shoot (Truce)*, *Focus ARC Boss (Cyan Rally Flare)*, *Trade Med for Salvage*, and *Warning: ARC Inbound (Amber Flank Cover)*
  - **Phase 2 Visual FX & Environmental Storytelling (`src/entities/weapons3d.ts`, `src/world/damOverlook.ts`):**
    - Ejected bouncing brass/12-gauge shell casings, sustained-fire glowing overheating gun barrels, pooled dynamic muzzle & explosion point lights, persistent ground blast scorch decals, camera recoil/explosion shake, strung overhead utility power cables, and a rusted abandoned utility rover
  - **3 New M3 Trader Contracts (`src/systems/hideoutData.ts`):** *Siege Breaker* (Shani), *Titan Slayer* (Vittore), and *Storm Runner* (Dottore)
  - **Galaxy Z Fold 7 Multi-Touch Chest-Opening Fix:** High-contrast orange `OPEN` prompt raised to `z-index: 23`, dirty-checked DOM updates, instant `pointerdown` handling across interact & quick pills (eliminating Android Chrome multi-touch click suppression while holding the thumbstick), `4.6m` 2D horizontal crate reach, modal combat-input lock/resume, and 1-tap **Take All** looting
