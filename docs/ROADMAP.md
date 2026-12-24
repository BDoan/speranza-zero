# SPERANZA ZERO — Development Roadmap & Playable Checkpoints

> Every milestone culminates in a **verified, live-deployed playable checkpoint** on Google Cloud Run and a synchronized commit + `README.md` + `docs/HANDOFFS.md` update on `BDoan/speranza-zero`.

---

## Milestone 0 — Studio Bootstrap & Infrastructure
- **Status:** ✅ Complete (Dec 23, 2026)
- **Deliverables:**
  - Deep comparative research dossier (*Escape from Tarkov* & *ARC Raiders* through Dec 2026 + Galaxy Z Fold 7 hardware profile)
  - GitHub repository `BDoan/speranza-zero` initialized with `README.md`, `docs/RESEARCH.md`, `docs/GAME_DEV_BIBLE.md`, `docs/DECISIONS.md`, `docs/ROADMAP.md`, and `docs/HANDOFFS.md`
  - Google Cloud Starter Tier project (`quick-filament-64flp`, `us-east1`), Firebase Web App, Google Sign-In provider, and named Firestore Enterprise DB (`speranza-zero-db`)

---

## Milestone 1 — First Playable Vertical Slice: *Topside Combat & Extraction*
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

## Milestone 2 — Deep Tarkov Fusion: *Grid Stash Tetris, Hideout Workbench & Traders*
- **Status:** ✅ Complete & Live (Dec 23, 2026) — `https://speranza-zero-152217429270.us-east1.run.app`
- **Deliverables:**
  - True physical 2D **Grid Stash Tetris** (`8×6` Stash + `2×2` Death-Proof Secure Pouch) with tap-to-place collision highlights, 90° rotation, Auto-Sort Tetris packer, and mid-raid `BAG [TAB]` Secure Pouch transfer (`src/systems/stashGrid.ts`)
  - **Speranza Hideout Workbench & Med Station:** Multi-tier station upgrades (Lv 1 → Lv 3) and 6 salvage crafting recipes (*EMP Ion Charge Kit*, *Class 4 Ceramic*, *Class 5 Titan + Shield Mk.III*, *Caravan Bulkhead*, *Trauma Bundle*, *Med-Isotope Synthesis*) (`src/systems/hideoutData.ts`)
  - **3 Speranza Traders & Multi-Stage Contracts:** *Shani* (ARC Recon), *Vittore* (Armorer & Gear Insurance), and *Dottore* (MedTech) with Reputation tiers, category payout bonuses (+20–25%), and 8 auto-tracked Contracts
  - **Procedural Gunsmith 2.0:** 360° touch/mouse **Orbital 3D Weapon Inspection Viewer**, zoom slider, live **Test-Fire SFX** dry-audition, and the 4th platform: ***KESTREL-12*** 8-pellet combat shotgun
  - **Tactical HUD Upgrade:** Live compass distance & cardinal bearings to Ascender ALPHA & BRAVO extraction pads

---

## Milestone 2.5 — Rust Belt Visual Overhaul & Custom HUD Layout
- **Status:** ✅ Complete & Live (Dec 24, 2026) — `https://speranza-zero-152217429270.us-east1.run.app`
- **Deliverables:**
  - **Pure-Code PBR Normal Maps & PMREM Sky Reflections (`src/engine/textures.ts`):** Runtime 512×512 Sobel tangent-space normal maps across terrain, poured concrete, peeling terracotta brick, ribbed corrugated rust-steel, cracked tarmac, and beveled ARC ceramic armor + golden-hour Mediterranean `PMREMGenerator` environment reflections
  - **Sculpted 3D Terrain, GLSL Sky & Iconic Landmarks (`src/world/damOverlook.ts`):** Analytic vertex-displaced heightfield with biome vertex colors and Apennine mountain rim, GLSL Rayleigh/Mie sky shader with drifting FBM clouds + distant shattered Orbital Ring, curved `ExtrudeGeometry` Roman-industrial aqueduct arches, angled dam spillway + reflective runoff pool, crashed smoking ARC Drop-Pod, solar arrays, umbrella Stone Pines, and **650 GPU-instanced wind-swaying grass tufts**
  - **Sculpted Cassette-Futurist Actors & Bunker Armory (`src/entities/actors.ts`, `src/engine/raidEngine.ts`):** Layered-poncho Raiders with rounded visor helmets, bedroll packs, and flexing whip antennas; curved `LatheGeometry` ARC Wasps with ducted-fan rings (trailing smoke/sparks when damaged), curved-carapace ARC Leapers with hydraulic legs & HDR Fusion Core, plus a moody **Speranza Subterranean Bunker Armory Bay** behind the 3D Gunsmith
  - **Selective HDR UnrealBloom & `ULTRA / 120Hz` Toggle:** `EffectComposer` + `UnrealBloomPass` + `ACESFilmic` `OutputPass` with a 1-tap `ULTRA` vs `FAST (120Hz)` graphics toggle in Hideout and mid-raid
  - **Movable & Resizable Touch HUD Editor (`src/systems/hudLayout.ts`, `src/ui/appUi.ts`):** Drag any of the 9 touch HUD buttons anywhere on screen, resize each button (`65%–175%`), tune opacity (`35%–100%`), apply `Default` / `4-Finger Claw` / `Big Thumbs` presets, and auto-save separate layouts for Galaxy Z Fold 7 Unfolded 8.0" vs Cover 6.5" screens—accessible from Hideout Controls or live mid-raid (`HUD` button)

---

## Milestone 3 — Living Rust Belt: *Bosses, Dynamic Weather & Diplomacy*
- **Status:** 📋 Planned
- **Deliverables:**
  - **New Apex ARCs:** *Bastion* (heavy siege hex-walker boss with destructible turrets), *Firefly* (flamethrower drone), and *Comet* (seismic patrol sphere)
  - **Dynamic Map Conditions & Phase 2 Weather Shaders:** *Cold Snap* (frostbite bar + heated shelter zones + snow/frost shader), *Shrouded Sky Hurricane* (wind drag, reduced visibility, shield-degrading debris, lightning flashes), and rotating *Ceasefire* PvE bonus loot events
  - **Enhanced Rival Raider Squads:** Multi-raider duos/trios, dynamic flares, proximity-wheel diplomacy (*Hold Fire / Team Up on Boss / Trade / Betray*), and reputation memory

---

## Milestone 4 — Endgame, Multi-Map & 120Hz Fold 7 Mastery
- **Status:** 📋 Planned
- **Deliverables:**
  - **3 Distinct Procedural Biomes:** *Dam Overlook*, *Buried Plaza* (tight vertical urban ruins), and *Pendola Pass* (alpine snowfields + Frigate wreck)
  - **Caravan Expedition Prestige:** Optional *ARC Raiders*-style voluntary reset building a Caravan for permanent carry-over buffs & cosmetics
  - **4 Irreversible Story Endings (*Terminal* Arc):** *Savior, Survivor, Debtor, and Fallen* finale raid sequences
  - **Fold 7 Finishing Polish:** Dedicated 6.5" Cover-Screen Hideout Companion polish, 120Hz adaptive resolution scaler, and PWA manifest ("Add to Home Screen" full-screen app experience on Galaxy Z Fold 7)
