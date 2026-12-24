# SPERANZA ZERO

> **A 100% pure-code procedural 3D browser extraction shooter fusing *ARC Raiders*' kinetic retro-futurist survival with *Escape from Tarkov*'s lethal gunsmithing, ballistics, limb medicine, and grid-stash mastery—engineered natively for the Samsung Galaxy Z Fold 7.**

![Status](https://img.shields.io/badge/Milestone-M3%20Living%20Rust%20Belt%20Live-16a34a)
![Engine](https://img.shields.io/badge/Engine-Procedural%20WebGL2%20%2F%20PBR%20%2F%20Bloom-0284c7)
![Assets](https://img.shields.io/badge/Assets-100%25%20Pure%20Code-16a34a)
![Target](https://img.shields.io/badge/Target-Galaxy%20Z%20Fold%207%20(120Hz)-ea580c)

---

## Live Playable Checkpoint

> **Play Milestone 3 (*Living Rust Belt*) Right Now on Galaxy Z Fold 7 or Desktop:**
> **https://speranza-zero-152217429270.us-east1.run.app**

| Milestone | Status | Playable URL | What's Playable |
| :--- | :--- | :--- | :--- |
| **M0 — Studio Bootstrap** | ✅ Complete | — | Repo, Research Dossier, Game Dev Bible, ADRs, Roadmap, Handoff Ledger, GCP/Firebase Infra |
| **M1 — Topside Combat Vertical Slice** | ✅ Complete | [Play Live](https://speranza-zero-152217429270.us-east1.run.app) | Procedural 3D Italian Ruin (*Dam Overlook*), 3rd-Person OTS + 1st-Person Tarkov ADS Optic Toggle, Modular 3D Gunsmith, AP/Flesh/EMP Ballistics, Shield + 7-Zone Limb Meds, Procedural IK *Tick*, *Wasp* (breakable rotors), & *Leaper* (breakable legs + rear weakpoint) ARCs, Autonomous Rival AI Raiders (with Truce diplomacy + *Ceasefire* PvE mode), 10 Loot Crates, 2 Ascender Extraction Pads, Web Audio Spatial Soundscape, Fold 7 Controls, Cloud Vault |
| **M2 — Deep Tarkov Fusion** | ✅ Complete | [Play Live](https://speranza-zero-152217429270.us-east1.run.app) | True 2D Physical **8×6 Grid Stash Tetris** + **2×2 Secure Pouch** (tap-to-place, 90° rotate, auto-sort, mid-raid Bag-to-Pouch swap), **3 Speranza Traders** (*Shani, Vittore, Dottore*) with Rep & 8 live multi-stage Contracts, **Hideout Workbench & Med Station** upgrades + crafting, **KESTREL-12** 8-pellet combat shotgun, **360° Orbital 3D Gunsmith** drag-inspect + Test-Fire SFX, **Vittore Gear Insurance**, and live **ALPHA/BRAVO Extraction Distance Bearings** |
| **M2.5 — Rust Belt Visual Overhaul & Custom HUD** | ✅ Complete | [Play Live](https://speranza-zero-152217429270.us-east1.run.app) | **100% Pure-Code PBR Visual Overhaul:** 512×512 Sobel tangent-space PBR normal maps, golden-hour Mediterranean `PMREM` sky reflections, sculpted 3D vertex-displaced terrain & Apennine rim, GLSL cloud sky + distant shattered Orbital Ring, curved `ExtrudeGeometry` aqueduct arches, crashed smoking ARC Drop-Pod, 650 GPU-instanced wind-swaying grass tufts, sculpted layered-poncho Raiders & curved `LatheGeometry` ARCs, moody **Speranza Bunker Armory Bay**, selective **HDR UnrealBloom** + **`ULTRA / 120Hz`** toggle, AND a full **Movable & Resizable Touch HUD Layout Editor** (`Default`, `4-Finger Claw`, `Big Thumbs`, saved separately for Fold 7 Unfolded & Cover screens!) |
| **M3 — Living Rust Belt** | ✅ **Live Playable** | [Play M3 Live](https://speranza-zero-152217429270.us-east1.run.app) | **New Apex ARCs:** 6-legged ***ARC Bastion*** siege walker boss (destructible shoulder Gatling turrets, live Boss Health Bar, mythic *Bastion Reactor Matrix*), incendiary ***ARC Firefly*** drone (volatile fuel tank weakpoint), and seismic rolling ***ARC Comet*** sphere (dodge-roll shockwave i-frames). **Dynamic Weather Survival:** ***Cold Snap*** (`+35% Loot`, snow particles, frostbite vignette & heated fire-barrel shelters) and ***Shrouded Sky Hurricane*** (`+50% Loot`, crosswind drag, rain streaks, sheet lightning + Web Audio thunder, shield debris). **Rival Squads & 4-Option Comms Wheel** (`COMMS [G]`): Truce, Boss Rally Flare, Med-for-Salvage Trade & Flank Cover across 3 Rival Raiders. **Phase 2 Combat FX:** Ejecting shell casings, glowing overheated gun barrels, persistent scorch decals, dynamic muzzle/blast lighting, overhead cables & abandoned utility rover + **3 new Trader Contracts** + **Fold 7 multi-touch chest-looting fix (`pointerdown` + 1-tap Take All)**! |
| **M4 — Endgame & 120Hz Polish** | 📋 Next Up | — | 3 Full Procedural Maps (*Dam Overlook, Buried Plaza, Pendola Pass*), Caravan Expeditions Prestige, 4 Irreversible Story Endings (*Savior, Survivor, Debtor, Fallen*), Fold 7 Cover-Screen Companion & PWA |

---

## Design Philosophy: *The Ascetic* Meets *The Alchemist*

| From *ARC Raiders* | From *Escape from Tarkov* |
| :--- | :--- |
| Third-person retro-futurist kinetic combat (sprint, crouch, dodge roll, no prone) | First-person ADS optic zoom (Iron, Reflex Holo, 4x Tactical Scope) |
| Rechargeable Energy Shields (blocks cheap 1-taps while shields hold) | 7-Zone Localized Limb Health (Head, Thorax, Stomach, Arms, Legs), Bleeds, Fractures, Splints & Tourniquets |
| Procedural IK-inspired autonomous ARC machines with breakable components | Modular Procedural Gunsmith (Barrels, Suppressors, Optics, Extended Mags) & Ammo-vs-Armor Penetration Math (*Flesh / AP / EMP-Ion*) |
| 30-minute tight raid pacing, dynamic weather, voluntary Caravan Expeditions, & *Ceasefire* PvE mode | Physical Grid Stash Tetris, Secure Pouch, Trader Quests, and 4 Branching Story Endings |
| Naturalistic spatial audio, Rival diplomacy flares & emergent multi-faction chaos | Zero-clutter immersion, magazine weight/round checks, and ruthless extraction gear fear |

---

## Engineered for Samsung Galaxy Z Fold 7

- **8.0" Unfolded Combat Mode (`2184 × 1968`, `1.11:1`, 120Hz, Snapdragon 8 Elite / Adreno 830):** Ergonomic floating left movement thumbstick, right touch-look pad, **multi-touch `pointerdown` chest looting & quick-action pills** (tap the high-contrast orange `OPEN` banner even while moving + 1-tap `Take All`), **fully movable & resizable HUD buttons** (drag anywhere, scale `65%–175%`, tune opacity, or pick `4-Finger Claw` / `Big Thumbs` presets from Hideout Controls or live mid-raid via the `HUD` button), 1-tap **`ULTRA (HDR Bloom)` / `FAST (120Hz)`** graphics toggle, optional **Gyroscope Fine-Aim**, and automatic **Bluetooth / USB-C Gamepad API** detection (Xbox, PS5, Backbone, GameSir).
- **6.5" Cover Screen Hideout Mode (`2520 × 1080`, `21:9`):** Responsive vertical layout designed for one-handed Gunsmithing, Stash Tetris, Trader shopping, and Raid Prep on the go—with its own separate saved touch HUD layout.
- **Desktop Browser Support:** Full Mouse + Keyboard (`WASD`, Mouse Look / Pointer Lock, `Shift` Sprint, `Space` Dodge Roll, `Right-Click` ADS, `R` Reload, `H` Quick Med, `G` Rival Comms Wheel, `Tab` Tactical Rig / Secure Pouch, `F` Interact / Extract) for testing and cross-play.

---

## Documentation Hub

- [**Game Development Bible**](docs/GAME_DEV_BIBLE.md) — Complete world lore, combat math, gunsmithing, 7-zone medical model, ARC bosses & weather survival, Fold 7 Custom HUD UX spec, and **Section 8: Pure-Code Visual Overhaul & PBR Art Direction Spec**.
- [**Comparative Research Archive**](docs/RESEARCH.md) — Verified December 2026 research on *Escape from Tarkov*, *ARC Raiders*, and Samsung Galaxy Z Fold 7 hardware.
- [**Architecture Decision Records (ADRs)**](docs/DECISIONS.md) — Every technical and design decision with rationale and trade-offs (ADR-001 through ADR-012).
- [**Milestone Roadmap**](docs/ROADMAP.md) — M0 through M4 deliverables, verification gates, and changelog.
- [**Studio Handoff Ledger**](docs/HANDOFFS.md) — Live session handoffs, deployment URLs, verification proof, and next-step prompts.

---

## Pure-Code Architecture

Zero external `.glb`, `.png`, `.jpg`, or `.mp3` files. Every 3D mesh, Sobel PBR normal map, PMREM reflection probe, volumetric GLSL sky shader, instanced grass blade, particle burst, and spatial gunshot/robot sound effect is synthesized in TypeScript & WebGL2 at runtime:

```text
speranza-zero/
├── docs/                   # Research, Game Dev Bible, ADRs, Roadmap, Handoffs
├── src/
│   ├── engine/             # Procedural WebGL2/Three.js renderer, PBR normal maps, PMREM, HDR Bloom
│   ├── audio/              # Pure-code Web Audio spatial soundscape & weapon synth
│   ├── combat/             # Ballistics, armor/ARC plating penetration, 7-zone medical sim
│   ├── entities/           # Sculpted Raider rig, modular 3D weapons, curved ARC machines & Rival AI
│   ├── world/              # Sculpted 3D Mediterranean heightfield, curved arches, swaying foliage
│   ├── systems/            # 2D Grid Stash Tetris, Traders/Contracts/Workbench, Custom HUD Layout persistence
│   ├── controls/           # Fold 7 touch + gyro + Gamepad API + Desktop KBM manager
│   ├── cloud/              # Firebase Auth (Google Sign-In) & Firestore Stash sync
│   └── ui/                 # Minimalist tactile HUD, Move/Resize HUD Editor, ADS scopes, Speranza Hideout
├── server.js               # Production Express server (Cloud Run ready)
├── firestore.rules         # Audited Firestore security rules
└── firebase-blueprint.json # Canonical Firestore data schema
```

---

## Local Development

```bash
npm install
npm run dev      # Vite dev server
npm run build    # TypeScript + Vite production build
npm start        # Production Express server on $PORT (default 8080)
```
