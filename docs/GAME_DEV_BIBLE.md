# SPERANZA ZERO — Master Game Development Bible

> **Version:** 3.0 (Milestone 3 — Living Rust Belt) | **Genre:** Procedural 3D Third-Person / ADS Extraction Shooter | **Constraint:** 100% Pure Code (Zero External Art/Audio Assets)

---

## 1. World, Tone & Setting

### The Rust Belt & Speranza
In the aftermath of the **Orbital Collapse**, autonomous industrial-military machines known as the **ARC** descended across southern Europe. Humanity retreated into subterranean civic bunkers beneath the flooded aqueducts and terracotta ruins of coastal Italy. Your bunker—**Speranza**—survives only because **Raiders** ride pressurized ascender tubes **Topside** to scavenge alloy cores, old-world optics, ballistic polymers, and medical isotopes before returning underground.

### Visual Direction (Pure-Code Cassette-Futurist Italy)
Unlike sterile cyberpunk neon or muddy grey realism, *SPERANZA ZERO* blends:
- **Sun-Bleached Mediterranean Concrete & Terracotta:** Procedural warm limestone (`#c9b79c`), weathered rust-oxide steel (`#8c4a2f`), sun-faded olive cypress/scrub, and cobalt coastal haze (`#4f759b` → `#d9b99b` horizon gradient).
- **Industrial Brutalist Megastructures:** Cracked hydroelectric dam spillways, tilted satellite dishes, corrugated field shelters, and bright safety-orange (`#f97316`) extraction beacons that slice through atmospheric dust.
- **Clinical Orbital ARC Silhouettes:** Stark matte-white ceramic armor plates over dark gunmetal carbon-fiber frames, pulsing crimson/amber optical scanners (`#ef4444` / `#f59e0b`), and electric-cyan plasma arcs (`#38bdf8`).

---

## 2. Core Gameplay Loop

```text
[SPERANZA HIDEOUT]
  ├── Configure Modular Weapon (Gunsmith) & Loadout (Ammo Type, Armor Plate, Meds)
  ├── Organize Grid Stash + Death-Proof Secure Pouch (2×2)
  ├── Choose Contract & Map Condition (Standard PvPvE vs. Ceasefire PvE / Weather)
  └── Deploy Topside via Ascender Tube
            │
            ▼
[TOPSIDE EXTRACTION RAID — 12:00 / 30:00 Timer]
  ├── Scavenge Supply Crates, ARC Salvage Cores & High-Tier Weapon Parts
  ├── Fight or Evade Procedural ARC Machines (break rotors/legs/plates!)
  ├── Encounter Autonomous AI Rival Raiders (Shoot, Ambush, or Signal Truce!)
  ├── Manage Energy Shield + 7-Zone Limb Health (Bleeds, Fractures, Mag Checks)
  └── Activate Extraction Beacon → Hold Perimeter → Ride Tube Home
            │
     ┌──────┴──────┐
     ▼             ▼
 [EXTRACTED]     [KIA]
Keep all loot    Lose unequipped raid gear
Sync to Cloud    Keep Secure Pouch items
Upgrade Hideout  Retain XP & Quest Knowledge
```

---

## 3. Combat, Ballistics & Medical Simulation (The Tarkov × ARC Fusion)

### 3.1 Dual Camera System
- **Over-the-Shoulder Third-Person (Default):** Responsive spring-arm camera slightly right-offset over the Raider's shoulder. Enables spatial awareness, dodge-roll readability, and shoulder-swap.
- **First-Person Tarkov ADS Optic Zoom:** Tapping/holding **ADS** smoothly transitions into the equipped optic's true sight picture:
  - *Iron Sights* (`1.25×` zoom, crisp sight post)
  - *Kobra Reflex Holo* (`1.5×` zoom, clean holographic reticle, +ergonomics)
  - *Valday 4× Tactical Scope* (`3.5×` zoom, mil-dot glass vignette + subtle sway, lethal on ARC weakpoints)

### 3.2 Energy Shield + 7-Zone Limb Health Model
Inspired by *ARC Raiders*' anti-frustration shields layered over *Escape from Tarkov*'s surgical trauma system:
1. **Outer Layer — Capacitor Energy Shield (0–100 pts, tiered Light/Medium/Heavy):**
   - Absorbs incoming kinetic damage first and **guarantees no instant one-shot death** while Shield > 0.
   - Recharges after 6s out of combat or instantaneously via a **Shield Cell** (2.5s channeled animation + audible hum).
   - **EMP / Ion Rounds** deal `1.8×` damage to shields and briefly stun ARC optics.
2. **Inner Layer — 7-Zone Localized Body Health (Total 440 HP, Tarkov-faithful ratios):**
   - **Head (35 HP)** — Zeroing Head = instant KIA (protected by Helmet Class).
   - **Thorax (85 HP)** — Zeroing Thorax = instant KIA (protected by Chest Plate Class).
   - **Stomach (70 HP)** — Blacked stomach drains stamina faster.
   - **Left/Right Arms (60 HP each)** — Blacked arm increases weapon sway & reload time (`+35%`).
   - **Left/Right Legs (65 HP each)** — Blacked/fractured leg disables sprint & halves movement speed until **Splinted**.
3. **Trauma Conditions & Field Meds:**
   - **Light Bleed:** `-1.5 HP/s` across zones → cured by **Bandage** (2s).
   - **Heavy Bleed:** `-4.0 HP/s` + crimson audio heartbeat → cured by **Tourniquet** (2.5s).
   - **Fracture:** Limping / aim tremor → cured by **Alu-Splint** (3s).
   - **Field Medkit (IFAK / Grizzly):** Restores zone HP + stops light bleeds.

### 3.3 Ammo-vs-Armor Penetration Formula
Every bullet carries `(fleshDamage, penPower, shieldMult, arcArmorMult, velocity, tracerColor)`:
- **Hollow-Point / Flesh (HP):** High flesh damage (`68`), low pen (`14`). Shreds unarmored limbs & exposed ARC cores; bounces off Class 4+ plates.
- **Standard FMJ:** Balanced (`50` dmg, `28` pen). Reliable all-rounder.
- **Armor-Piercing (AP-M / M855A1):** Moderate flesh (`42`), high pen (`48`). Slices through Class 4–5 Raider plates and ARC ceramic chassis.
- **EMP / Ion Core:** Moderate flesh (`34`), `1.9×` Shield & ARC Weakpoint bonus, triggers `1.2s` micro-stagger on flying drones.

Penetration probability against Armor Class $C \in [1..6]$ (armor threshold $T = C \times 10$):
- If $\text{pen} \ge T$: clean penetration (`85–100%` damage passes through, armor durability chipped).
- If $\text{pen} < T$: blunt damage (`15–30%`) + armor absorption + metallic spark ricochet VFX/SFX.

---

## 4. Modular Procedural Gunsmith

Weapons are assembled in real time from modular procedural 3D sub-meshes (receiver, barrel, muzzle, optic, magazine, stock) with live stat recalculation:

| Slot | Options (M1 → M2) | Mechanical + Visual Impact |
| :--- | :--- | :--- |
| **Platform** | *Carbine-74M* (5.45 balanced), *Vesper-9* (high-RPM SMG), *Ferro-308* (hard-hitting DMR), ***Kestrel-12*** (12-Gauge 8-pellet semi-auto combat shotgun) | Base fire rate, pellet cloud, recoil curve, silhouette |
| **Optic** | Iron Sights · Reflex Holo · 4× Tactical Scope | Changes ADS zoom, reticle overlay, and ergonomics |
| **Muzzle** | Standard Flash Hider · Compensator (-24% recoil) · Tactical Suppressor (-65% AI hearing radius + muffled synth audio) | Directly alters Web Audio gunshot synthesis & AI aggro distance! |
| **Barrel** | Compact CQB (+ADS speed) · Standard · Long Precision (+velocity & tighter spread) | Alters procedural barrel mesh length & ballistics |
| **Magazine** | 20-rd Light (+ergo) · 30-rd Standard · 45-rd Drum (-ergo, sustained fire) | Alters mag mesh, reload speed, and ammo capacity |

### 4.1 Speranza Economy: Grid Stash Tetris, Traders & Workbench (M2)
- **Physical 2D Grid Stash (`8×6`) & Death-Proof Secure Pouch (`2×2`):** Items occupy spatial cells (`1×1`, `1×2`, `2×1`, `2×2`), rotate 90° on tap, auto-pack via Tetris sorting, and can be transferred mid-raid via the Tactical Rig (`BAG` / `Tab`) overlay.
- **3 Speranza Traders:** **Shani** (+20% ARC Cores/Intel, aerial/apex hunting contracts), **Vittore** (+20% Weapon Parts/Valuables, Class 4/5 armor supply, **1,500 CR Gear Insurance** returning 3,200 CR on KIA), and **Dottore** (+25% Medical Isotopes, Truce & survival contracts).
- **Hideout Workbench & Med Station (Lv 1–3):** Upgrade stations to forge EMP-Ion kits, Class 4/5 Titan rigs, Shield Mk.III capacitors, Caravan Expedition modules, and Med-Isotope vials directly from Topside salvage.

---

## 5. Procedural ARC Machine Ecosystem & Autonomous Rival Raiders

### ARC Machines (Procedural Articulated 3D + Component Breakage)
1. **TICK (Swarm Crawler):** Fast 4-legged spider bot; leaps toward Raiders; fragile chassis (`45 HP`), dangerous in packs, triggers sound alarms.
2. **WASP (Recon / Assault Drone):** Quad-rotor hovering hunter with sweeping crimson scanner cone. **Breakable Rotors:** Shooting a rotor tilts its flight physics into an erratic wobble and drops altitude!
3. **LEAPER (Apex Quadruped Hunter):** Towering 4-legged procedural IK walker with armored head plate and glowing **Rear Power Core** weakpoint (`2.5×` crit). Shooting off a leg forces it to limp/hop aggressively; leaps onto cover to flush out campers.
4. **BASTION (Heavy Siege Boss — Shipped in M3):** 6-legged hex-walker boss (`1,150 HP + 220 Shield`, Armor Class 5) firing 4-round rotary Gatling barrages with **2 destructible shoulder turrets**, a dorsal HDR reactor weakpoint (`2.5×` crit), live top-of-screen Boss Health Bar, and mythic **Bastion Reactor Matrix** (`11,500 CR`) drops.
5. **FIREFLY & COMET (Escalation — Shipped in M3):** Incendiary flamethrower hunter-drone with volatile underbelly fuel tank (`2.4×` crit, drops *Volatile Incendiary Cell*) and rolling geodesic patrol sphere charging an expanding ground seismic shockwave ring (cleared via dodge-roll i-frames).

### Autonomous Rival AI Raiders (Simulated PvPvE)
In Standard PvPvE raids, 3 autonomous AI Raiders spawn across the map with real gear, shields, sky flares, and finite goals:
- **State Machine:** `LOOT → PATROL → ENGAGE_ARC → ENGAGE_RAIDER → HEAL_COVER → EXTRACT`.
- **Emergent Third-Party Chaos:** Rival Raiders dynamically fight ARC machines (launching vertical combat sky flares and drawing noise/loot!).
- **4-Option Rival Comms Diplomacy Wheel (Shipped in M3):** Triggering **COMMS (`G` / `COMMS` pill)** opens a 4-command radial wheel: **Don't Shoot! (Truce)** (green flare ceasefire), **Focus ARC Boss!** (cyan rally flare directing allied & nearby Rivals onto the Bastion/Leaper), **Trade Med for Salvage** (swap 1 Bandage/Shield Cell with an allied Rival within 26m for a rare salvage drop cache), and **Warning: ARC Inbound** (amber flare pulling allied Rivals to cover your flank).
- **Ceasefire Mode Toggle:** Switches Rival Raiders to allied/friendly scavengers while ramping up ARC density for pure PvE looting runs.

---

## 6. Pure-Code Spatial Audio Architecture (Web Audio API)

Zero audio files—100% real-time procedural synthesis:
- **Gunshot Synth:** Layered white-noise transient snap + sub-bass punch oscillator + band-pass mechanical bolt clack + optional suppressor low-pass damper + distance-attenuated outdoor slapback reverb.
- **ARC Soundscape:** Metallic rotor whine (modulated sawtooth/bandpass), scanner chirp sweeps (FM sine pings that rise in pitch on target lock), hydraulic servo thumps for *Leaper* footsteps, and electrical crackle when a rotor or shield breaks.
- **Tarkov Tension Foley:** Heartbeat sub-pulse on heavy bleed, metallic mag-check click, shield recharge hum, and whistling wind/dust bed.
- **True 3D Spatialization:** `PannerNode` (HRTF) synchronized to camera forward/up vectors so players on Fold 7 stereo speakers or earbuds can pinpoint drones and gunfire by ear.

---

## 7. Samsung Galaxy Z Fold 7 Control & Layout Spec

- **Unfolded 8.0" (`2184 × 1968`, `1.11:1`)**:
  - Bottom-left: Dynamic floating virtual thumbstick (outer ring = sprint lock).
  - Right screen zone: Direct 1:1 touch-drag camera look (with optional **Gyroscope Fine-Aim** when ADS is active!).
  - Bottom-right thumb arc: Large Fire trigger (drag-to-aim capable), ADS toggle/hold, Dodge Roll, Reload / Hold for Mag Check, Quick Med, Crouch.
  - Top bar: Ultra-minimal compass bearing, live ALPHA/BRAVO extraction distances, Raid Timer, Shield/Health silhouette (7-zone mini diagram), `BAG [TAB]`, `HUD` layout editor, `ULTRA / 120Hz` graphics toggle, Gyro, SFX, and Fullscreen.
- **Movable & Resizable Custom Touch HUD Editor (Shipped in M2.5):**
  - Accessible both from **Hideout → Controls → Customize HUD Buttons** and **mid-raid via the `HUD` button** (automatically pauses gameplay input while editing).
  - Every combat button (`FIRE`, `ADS`, `ROLL`, `RLD`, `CRCH`) and quick-action pill (`MED`, `AMMO`, `TRUCE`, `MAG CHK`) is independently **drag-to-move** across an alignment grid using responsive viewport-percentage coordinates (`xPct`, `yPct`), **resizable** from `65%` to `175%` scale, and **opacity-tunable** from `35%` to `100%`.
  - Includes 1-tap ergonomic presets (**Default Dual-Thumb**, **4-Finger Claw**, and **Big Thumbs**) and **automatic per-form-factor profile persistence** (`fold-unfolded`, `fold-cover`, `desktop`), automatically swapping layouts whenever the Galaxy Z Fold 7 is folded or unfolded.
- **Folded Cover 6.5" (`2520 × 1080`, `21:9`)**:
  - Automatically enters streamlined **Speranza Companion Layout** in Hideout (big touch cards for Gunsmith, Stash Tetris, Cloud Sync) while keeping compact combat controls—and its own separate saved HUD button layout—available if deployed folded.
- **Gamepad API (Full Support):** Standard mapping (Left Stick move, Right Stick look, RT Fire, LT ADS, B/Circle Dodge Roll, X/Square Reload/Interact, Y/Triangle Switch Ammo/Weapon, D-Pad Meds/Truce).

---

## 8. Pure-Code Visual Overhaul & PBR Art Direction Spec (M2.5 → M4)

*SPERANZA ZERO* stays **100% pure code** (zero external `.glb`/`.png`/`.jpg` assets), yet targets a crisp, sun-drenched **ARC Raiders "Rust Belt" cassette-futurist visual identity** through layered procedural PBR, custom GLSL shaders, sculpted silhouettes, and selective HDR post-processing:

### Phase 1 — Rust Belt Visual Overhaul (Shipped in M2.5)
1. **Sobel-Filtered PBR Normal Maps (`src/engine/textures.ts`):** Runtime 512×512 Canvas2D generators synthesize paired albedo + grayscale height maps and pass them through a real **Sobel tangent-space normal filter** for sun-baked Mediterranean soil, poured formwork concrete (with tie-holes & vertical rust drips), peeling Roman terracotta brick & ochre stucco, deeply ribbed corrugated rust-steel, cracked tarmac, and beveled aerospace white ARC ceramic plates.
2. **Procedural Golden-Hour PMREM Sky Reflections:** `createMediterraneanEnvMap(renderer)` generates an equirectangular coastal golden-hour environment texture processed via `THREE.PMREMGenerator`, giving gunmetal weapons, reflective dam runoff water, photovoltaic solar arrays, Raider visors, and white ARC ceramics authentic cobalt-sky reflections above and warm terracotta ground bounce below.
3. **Sculpted 3D Terrain & Atmospheric GLSL Sky (`src/world/damOverlook.ts`):**
   - Vertex-displaced analytic heightfield (`sampleDamTerrainHeight`) with biome vertex-color blending (sand, olive scrub, alpine limestone, crater scorch), rolling hills, graded roadways, scorched ARC drop-pod crater, and surrounding Apennine mountain rim—with all players, enemies, salvage crates, and cameras terrain-aligned.
   - Custom GLSL Rayleigh/Mie atmospheric sky shader featuring an HDR sun disc, moving layered FBM clouds, and a colossal shattered **Orbital Ring & Spaceport spire** silhouetted on the northern horizon.
4. **Curved Retro-Futurist Architecture & Living Foliage:**
   - True curved `ExtrudeGeometry` Italian aqueduct colonnades and central overpass arch, angled brutalist dam spillway buttresses over a reflective runoff pool, crashed smoking ARC Drop-Pod with pulsing strobe light, tilted solar panels, protruding rebar, and glowing amber CRT terminals.
   - Tiered umbrella Mediterranean Stone Pines (*Pinus pinea*), Tuscan cypresses, and **650 GPU-instanced wind-swaying dry grass tufts** rendered in a single draw call via a vertex-shader wind hook.
5. **Sculpted Cassette-Futurist Silhouettes (`src/entities/actors.ts`):**
   - Layered-poncho Raiders with rounded visor helmets, comms earcups, canvas bedroll packs, twin shield canisters, articulated knee-pad legs, and dynamically flexing whip radio antennas.
   - Curved `LatheGeometry` aerospace **ARC Wasps** with dual circular ducted-fan shroud rings (emitting sparks & dark smoke when rotors break), curved-carapace **ARC Leapers** with articulated hydraulic piston legs & caged HDR Fusion Core, and curved ceramic **ARC Ticks**.
6. **Selective HDR Bloom & Fold 7 Performance Scaling (`src/engine/raidEngine.ts`):**
   - `EffectComposer` + `UnrealBloomPass` + `ACESFilmic` `OutputPass` makes extraction beams, ARC optics, Leaper cores, CRT terminals, and muzzle flashes glow cleanly without washing out daytime concrete.
   - Subterranean **Speranza Bunker Armory Bay** backdrop behind the 360° Orbital 3D Gunsmith (concrete walls, floor grates, overhead conduit pipes, tungsten key light, amber diagnostic CRT).
   - 1-tap **`ULTRA (HDR Bloom)` / `FAST (120Hz Battery)`** toggle in Hideout and mid-raid to tune pixel ratio (`2.0` vs `1.5`) and post-processing for Galaxy Z Fold 7's 120Hz display.

### Phase 2 — Weather, Decals & Combat Readability (Shipped in M3)
- **Dynamic Weather Shaders & Survival Loops (Shipped in M3):**
  - *Cold Snap (`+35% Loot`):* Procedural snow-dusted terrain palette, 780 falling snow particles, frostbite edge vignette, hypothermia attrition, and 3 flickering fire-barrel **Warming Shelters**.
  - *Shrouded Sky Hurricane (`+50% Loot`):* Darkened storm GLSL sky shader with sheet lightning uniform (`uLightning`) + rolling Web Audio thunder, 780 angled rain streaks, physical crosswind drag, and peak-gust shield debris interference outside shelters.
- **Tactical Combat Readability & Environmental Props (Shipped in M3):** Persistent pooled ground blast scorch decals (up to 28), bouncing brass/12-gauge shell-casing ejections, dynamic pooled muzzle & explosion point lights, sustained-fire glowing overheating gun barrels, camera recoil/blast shake, strung overhead utility power cables (`CatmullRomCurve3` + `TubeGeometry`), and an abandoned rusted utility rover.

### Phase 3 — Multi-Biome Palette Suites (Planned for M4)
- Distinct procedural material & sky-shader suites for **Buried Plaza** (dense vertical sun-baked terracotta courtyard ruins) and **Pendola Pass** (high-altitude alpine snowfields & crashed Orbital Frigate hull).


