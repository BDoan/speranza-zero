# Research

Sections 1 to 3 were written on 23 December 2026 for the first version of the game ("Speranza Zero"). Section 4 is newer.

---

## 1. Executive Synthesis: The Two Poles of Extraction Design

Within 16 days in autumn 2025, two releases crystallized the twin extremes of the extraction shooter genre:
- ***ARC Raiders*** (Embark Studios / Nexon, launched **Oct 30, 2025**) proved extraction shooters can reach mega-blockbuster mainstream scale: **17M+ copies sold** by Nov 2026, **960,000 all-platform peak CCU** (**481,966 Steam CCU**), **86 Metacritic / 87 OpenCritic / 81% Steam Positive**, winner of **Best Multiplayer** at The Game Awards 2025, D.I.C.E. Online GOTY, BAFTA Best Multiplayer, Nordic Game of the Year 2026, a **Chernin Entertainment** film/TV deal, and **Xbox Game Pass** launch on **Dec 3, 2026**.
- ***Escape from Tarkov 1.0*** (Battlestate Games, exited 8-year Closed Beta & launched on Steam **Nov 15, 2025**) proved the cult mil-sim formula retains unmatched mechanical depth: **2M+ Steam copies sold** in year one (excluding 8 years of BSG direct launcher sales), **47,800 Steam CCU peak**, **Unity 6** engine upgrade (Patch 1.3.5.0, Nov 2026), and a branching story culminating on **Terminal** with **4 irreversible endings** (*Savior, Survivor, Debtor, Fallen*)—yet sat at **52% Mixed** on Steam due to re-buy friction, technical/audio quirks, RMT cheating, and monetization scars (notably April 2024's \$250 *Unheard Edition* controversy).

### The Two Major 2026 Genre Convergences
1. **End of Mandatory Global Wipes:**
   - *Tarkov 1.0* made main PvP and PvE characters permanent, introducing opt-in **Seasonal Characters** (*Season 1: Kord Breach* Aug–Dec 7, 2026; *Season 2: UNTAR Control* late Dec 2026 with 6 global + 22 personal modifiers).
   - *ARC Raiders* launched with no forced wipes, instead offering the voluntary **Expedition Project** (build a Caravan, depart during an Expedition window for carry-over buffs, cosmetics, and prestige).
2. **Permanent PvE Acceptance:**
   - *Tarkov* offers a dedicated persistent **PvE Mode** (separate progression/economy).
   - *ARC Raiders* removed PvP-forcing Raider Deck Feats in *Shrouded Sky* (Feb 24, 2026) and added **Ceasefire** in Live Update 2.9.0 (**Dec 8, 2026**)—a permanent rotating PvE-only map condition always active on at least one map.

---

## 2. What Each Game Does Best (Fusion Extraction Table)

### What We Inherit Directly from *ARC Raiders*
1. **Third-Person Retro-Futurist Movement & Readability:** Agile crouch, vault, and **Dodge Roll** (no prone stance to prevent frustrating bush-camping); vivid post-apocalyptic coastal Italy aesthetic (*Dam Battlegrounds, Buried City, Spaceport, Blue Gate, Stella Montis, Pendola Pass*).
2. **Shield-Gated High TTK:** Energy shields prevent instant ambush one-taps while full, transforming encounters into tactical mid-range dances of cover, positioning, and gadgets.
3. **Apex Predator Mechanical PvE Ecosystem:** Multi-legged and rotor-driven ARC machines (*Ticks, Pops, Wasps, Hornets, Leapers, Rocketeers, Bastions, Queens, Firefly, Comet*) with procedural physics/damage reactions (shoot off a rotor or leg and they visibly adapt/limp).
4. **Naturalistic Spatial Audio:** Field-recorded/physicalized directional acoustics that let players read distance, elevation, and mechanical threats by ear instead of cluttered UI arrows.
5. **Respect for Player Time:** Tight raid timers (max 30 min), fair matchmaking, voluntary Caravan Expeditions, and rotating *Ceasefire* PvE runs.

### What We Harvest from *Escape from Tarkov* (Where Tarkov Still Wins)
1. **Modular Gunsmithing:** Swapping barrels, suppressors, optics (Iron / Reflex Holo / 4x Scope), foregrips, and magazine sizes visibly alters both the 3D weapon silhouette and its handling/recoil/ergonomics/sound signature.
2. **Ammo > Gun Ballistics:** Calibers and round types (*Flesh/Hollow-Point*, *Armor-Piercing*, *EMP/Ion*) drive penetration vs. armor classes and mechanical ARC weakpoints.
3. **7-Zone Localized Limb Health & Field Medicine:** Once shields break, hits damage specific zones (Head, Thorax, Stomach, Left/Right Arms, Left/Right Legs) causing light/heavy bleeds, fractures (limping / aim sway), requiring tactical tourniquets, splints, bandages, and field surgery.
4. **Physical Grid Stash Tetris & Hideout Mastery:** Spatial item footprints (`1×1`, `1×2`, `2×2`, `2×3`), a small death-proof **Secure Pouch**, Hideout workbench crafting, and trader progression.
5. **Diegetic Immersion & High-Stakes Story Endings:** Minimal HUD, magazine round-count checking, and irreversible multi-ending campaign choices (*Terminal*-style finale).

---

## 3. Target Hardware Profile: Samsung Galaxy Z Fold 7

| Hardware Specification | Galaxy Z Fold 7 (SM-F966) Verified Spec | Engineering Implication for *SPERANZA ZERO* |
| :--- | :--- | :--- |
| **Main Unfolded Display** | **8.0" Dynamic LTPO AMOLED 2X**, 120Hz, **2184 × 1968** (**1.11:1** near-square), 2600 nits | Huge vertical sightlines! Place translucent floating thumb controls in lower-left/lower-right ergonomic arcs while keeping center 65% crystal-clear for 3D combat. |
| **Cover Display** | **6.5" Dynamic AMOLED 2X**, 120Hz, **2520 × 1080** (**21:9** tall) | Auto-detect narrow/tall aspect ratio (`aspect < 0.65`) to activate compact one-handed **Speranza Hideout / Gunsmith / Stash** companion layout (and playable cover mode). |
| **SoC & GPU** | **Snapdragon 8 Elite for Galaxy** (2×4.47GHz + 6×3.53GHz Oryon V2) + **Adreno 830 GPU** | Easily sustains **60–120fps** procedural WebGL2 3D with instanced geometry, dynamic directional shadows, PBR-style procedural canvas textures, and bloom/fog atmosphere—keep draw calls < 150 and cap `devicePixelRatio` at `min(dpr, 2.0)` for thermal stability. |
| **Memory & OS** | 12–16 GB LPDDR5X RAM · Android 16 / 17 (One UI 8 / 9) | Chrome & Samsung Internet support WebGL2, Web Audio API, `DeviceOrientationEvent` (gyro fine-aim), Vibration API (tactile shot/hit haptics), Fullscreen API, and **Gamepad API**. |
| **Input Constraints** | **No S Pen support** on Z Fold 7; **Flex Mode** hinge supported | Prioritize multi-touch dual-thumb ergonomics (`touch-action: none`, pointer ID tracking), optional gyro fine-aim toggle, Bluetooth/USB-C controller auto-switch, and clean portrait/landscape resize handling across fold/unfold transitions. |

---

## 4. Second round (24 December 2026): what the new version is built on

Notes from looking at the first version in an emulated Fold 7 and from reading how others solve the same problems.

**What was missing in the first version**
- Enemies measured only distance. A player who stood still for 30 simulated minutes was hit once.
- Machines and rivals could not hurt each other, so the valley felt empty.
- Dying cost nothing, coming home changed little.
- Up to 575 draw calls for simple shapes. Drawing fewer, richer things is cheaper and looks better.

**What makes a fight good on a phone**
- Enemies must be read from their pose and their sound before they shoot. Thumbs react slower than a mouse, so warnings
  are longer and shots are avoided by moving, not by aiming first.
- Aim help is normal on touch screens. It should act on the thumb (slower over a target), not take over the view.
- Five or six fixed buttons are the most two thumbs can find without looking. Targets of at least 44 by 44 points.
- Extraction works when the way out is a decision: loud, slow, and visible to others.

**The Fold 7 in Chrome** (CSS pixels, pixel ratio 3 before our own limit of 2)

| Screen | Full screen | With Chrome's bars |
| :--- | :--- | :--- |
| Inner, opened | 728 × 656 or 656 × 728 | about 728 × 536 / 656 × 608 |
| Cover, upright | 360 to 384 wide | about 384 × 780 |
| Cover, wide | about 840 × 384 | about 840 × 330 |

**Browser limits that shaped the code**
- Sound may only start after a touch; full screen too.
- Chrome drops `click` while another finger is down, so everything listens to `pointerdown`.
- A tab in the background can be thrown away at any time, so the game saves after every change.
- 120 Hz screens call the page 120 times a second. Drawing every second time keeps the phone cool.
