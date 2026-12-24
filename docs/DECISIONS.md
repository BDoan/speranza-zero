# Architecture Decision Records (ADRs) — SPERANZA ZERO

All major technical and game-design choices are logged here with rationale and trade-offs.

---

## ADR-001: 100% Pure-Code Procedural WebGL2 Engine (Three.js + TypeScript + Vite)
- **Status:** Accepted (Dec 2026)
- **Context:** The user requires a zero-external-asset ("create the game with only code") browser 3D extraction shooter running smoothly on a Samsung Galaxy Z Fold 7 (Snapdragon 8 Elite / Adreno 830).
- **Decision:** Build on **TypeScript + Vite + Three.js (WebGL2)** with custom procedural geometry builders, runtime Canvas2D PBR textures (diffuse, roughness, bump maps for Mediterranean concrete, rust, tarmac, ceramic ARC plating), custom sky/atmosphere shaders, and pure Web Audio synthesis.
- **Consequences:** Tiny bundle size (< 1 MB), instantaneous loading on mobile browsers, infinite procedural mod/enemy visual combinatorics, zero licensing or broken-asset issues. Requires disciplined instancing and draw-call budgeting (`< 150` draw calls, DPR capped at `2.0`).

## ADR-002: Third-Person Over-the-Shoulder + First-Person Tarkov ADS Optic Toggle
- **Status:** Accepted (Dec 2026)
- **Context:** *ARC Raiders* thrives on third-person movement readability and dodge rolls, while *Tarkov*'s iconic gunfeel centers on looking down modular optics.
- **Decision:** Default to a smooth spring-arm third-person camera with collision pullback; engaging ADS seamlessly shifts the camera to a first-person optic sightline with optic-specific zoom (`1.25×` Iron, `1.5×` Reflex Holo, `3.5×` 4× Tactical Scope) and procedural reticle overlay.
- **Consequences:** Delivers the best of both worlds—kinetic spatial awareness while moving and precision weakpoint sniping while aiming.

## ADR-003: Samsung Galaxy Z Fold 7 Dual-Form-Factor Ergonomics
- **Status:** Accepted (Dec 2026)
- **Context:** Galaxy Z Fold 7 features two radically different 120Hz displays: an unfolded 8.0" `1.11:1` (`2184×1968`) main screen and a folded 6.5" `21:9` (`2520×1080`) cover screen, with no S Pen support.
- **Decision:** Implement dynamic viewport/aspect-ratio layout switching (`unfolded-combat`, `cover-companion`, `desktop-kbm`), multi-touch pointer-ID tracking (`touch-action: none`), optional `DeviceOrientationEvent` gyroscope fine-aim during ADS, haptic `navigator.vibrate()` feedback, and automatic Web **Gamepad API** controller support.
- **Consequences:** Feels genuinely native whether played unfolded with thumbs, clipped into a Backbone/Xbox controller, folded one-handed in Hideout, or tested on desktop.

## ADR-004: Layered Energy Shield + 7-Zone Tarkov Limb Health & Ballistics
- **Status:** Accepted (Dec 2026)
- **Context:** Tarkov's instant one-taps punish mobile touch aiming unfairly, whereas pure HP bars lack Tarkov's gripping medical tension.
- **Decision:** Pair an *ARC Raiders* rechargeable Capacitor Shield (no 1-shots while Shield > 0) with a true Tarkov 7-zone body model (Head, Thorax, Stomach, 2 Arms, 2 Legs), bleed/fracture afflictions, and ammo-vs-armor penetration math (*Flesh, FMJ, AP, EMP-Ion*).
- **Consequences:** Mobile gunfights feel fair and tactical while preserving visceral field-medicine drama (limping to cover to splint a fractured leg while stopping a heavy bleed).

## ADR-005: Pure-Code Spatial Web Audio Engine
- **Status:** Accepted (Dec 2026)
- **Context:** Audio is central to both games' identity, yet we use zero `.mp3`/`.wav` assets.
- **Decision:** Build a dedicated `AudioSynth` engine using Web Audio API `AudioContext`, `PannerNode` (HRTF), filtered noise bursts, FM oscillators, and suppressor-aware gun curves. Audio unlocks cleanly on the user's first tap/click per mobile browser autoplay rules.
- **Consequences:** Zero audio bandwidth overhead, dynamic suppressor/distance/indoor-outdoor sound shaping, and crisp directional awareness.

## ADR-006: Autonomous Rival AI Raiders + Ceasefire PvE Toggle
- **Status:** Accepted (Dec 2026)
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
- **Status:** Accepted (Dec 2026 — Milestone 2)
- **Context:** Classic desktop drag-and-drop Tarkov inventory Tetris is finicky on mobile touchscreens where accidental drags scroll the page. Meanwhile, Milestone 2 adds Trader reputation, 8 active Contracts, Hideout station levels, Gear Insurance, and 2D item coordinates (`gx`, `gy`, `rotated`) on top of existing Milestone 1 Firestore cloud saves.
- **Decision:** Implement a **Fold 7 touch-first Tap-to-Select + Highlight Valid Cells + Rotate 90° + Auto-Sort** 2D occupancy grid engine (`src/systems/stashGrid.ts`), and serialize all new Milestone 2 state inside the existing schema-validated `loadoutJson`, `stashJson`, and `hideoutJson` strings of `raiders/{raiderId}` with automatic legacy M1 migration via `normalizeGridItems` and `DEFAULT_HIDEOUT`.
- **Consequences:** Zero friction on 8.0" unfolded and 6.5" cover screens, zero breaking changes for M1 players' cloud saves, and the existing 5/5 audited `firestore.rules` remain airtight without schema churn.

## ADR-010: Pure-Code PBR Normal Maps, PMREM Sky Reflections & Selective HDR UnrealBloom Pipeline
- **Status:** Accepted (Dec 2026 — Milestone 2.5)
- **Context:** Early vertical-slice geometry relied on flat box primitives and bump maps without environment reflections or post-processing. The user asked whether visuals would evolve closer to *ARC Raiders*' sunlit cassette-futurist Rust Belt aesthetic while maintaining our 100% pure-code constraint and Galaxy Z Fold 7 frame pacing.
- **Decision:** Upgrade the procedural material pipeline to generate Sobel tangent-space PBR normal maps from 512×512 height canvases, synthesize a golden-hour Mediterranean `PMREMGenerator` environment map for metallic/ceramic reflections, sculpt a vertex-displaced heightfield with curved `ExtrudeGeometry` arches, `LatheGeometry` aerospace ARCs, and single-draw-call GPU-instanced swaying grass, and render through Three.js `EffectComposer` + `UnrealBloomPass` + `ACESFilmic` `OutputPass` with a 1-tap `ULTRA` vs `FAST (120Hz)` toggle (`localStorage` persisted).
- **Consequences:** Dramatic leap toward *ARC Raiders*' atmospheric look-and-feel at < 300 kB gzipped total bundle size with zero external textures/models, while letting Fold 7 users choose between cinematic HDR Bloom (`DPR ≤ 2.0`) and ultra-fluid 120Hz battery mode (`DPR ≤ 1.5`, direct forward pass).

## ADR-011: Responsive Percentage-Anchored Movable & Resizable Touch HUD Architecture
- **Status:** Accepted (Dec 2026 — Milestone 2.5)
- **Context:** The Galaxy Z Fold 7's near-square `1.11:1` unfolded inner display and tall `21:9` cover display suit wildly different thumb reaches and grip styles (dual-thumb vs. 4-finger claw). The user requested the ability to move and resize HUD buttons.
- **Decision:** Decouple all 9 combat and quick-action touch buttons from static CSS grids into free-positioned viewport-percentage coordinates (`xPct`, `yPct`, `scale` `0.65–1.75`, `opacity` `0.35–1.0`) persisted per form factor (`fold-unfolded`, `fold-cover`, `desktop`) in `src/systems/hudLayout.ts`. Provide a unified drag-and-resize **HUD Layout Editor** accessible both from Hideout `Controls` and mid-raid (`HUD` button, pausing combat input safely), complete with 1-tap `Default`, `4-Finger Claw`, and `Big Thumbs` presets and automatic profile switching when the Fold 7 folds or unfolds.
- **Consequences:** Controls adapt effortlessly across fullscreen transitions, orientation changes, and fold states with zero accidental combat inputs while editing.

## ADR-012: Multi-Touch Pointerdown Interaction, Dynamic Weather Survival Loops & Rival Comms Wheel
- **Status:** Accepted (Dec 2026 — Milestone 3)
- **Context:** Live Galaxy Z Fold 7 playtesting revealed that players could not reliably open loot chests on Android Chrome due to four compounding mobile web traps: (1) missing explicit text color on the `<button>` interact prompt causing black-on-dark invisibility, (2) relying on `click` events which Android Chrome suppresses while a second finger holds the virtual thumbstick (`touch-action: none`) or when HUD ticks mutate `textContent` mid-tap, (3) `.center-prompts` sitting at `z-index: 15` beneath `.hud-movable-btn` (`z-index: 16`), and (4) 3D Euclidean distance checks shortened by terrain elevation offsets. Simultaneously, Milestone 3 introduced apex bosses (*Bastion, Firefly, Comet*), dynamic weather survival (*Cold Snap, Hurricane*), and multi-raider diplomacy.
- **Decision:**
  1. Standardize in-raid interactive touch triggers (`#hud-interact-btn` and quick-action pills) on **`pointerdown` with `e.preventDefault(); e.stopPropagation();`**, guard button DOM text/display mutations with dirty checks, raise `.center-prompts` to `z-index: 23` with high-contrast safety-orange styling, use generous `4.6m` 2D horizontal interaction checks, pause/resume `InputManager` cleanly around raid modals, and add a 1-tap **Take All** button.
  2. Drive **Cold Snap** and **Hurricane** conditions purely through runtime procedural parameters (GLSL sky `uLightning` uniform, terrain vertex-color adaptation, pooled 780-particle precipitation, Web Audio bandpass wind/thunder filters, warming fire-barrel shelter volumes, and physical crosswind vectors) with zero external weather assets and clear `+35% / +50%` loot risk-reward multipliers.
  3. Upgrade single-button Truce into a 4-option **Rival Comms Diplomacy Wheel** (*Truce, Focus ARC Boss, Trade Med for Salvage, Warning: ARC Inbound*) backed by visible vertical sky flares and 3 autonomous Rival Raiders while keeping the existing HUD button ID (`truce`) 100% backward-compatible with players' saved custom HUD layouts.
- **Consequences:** Chest looting and quick actions respond instantaneously on Galaxy Z Fold 7 even during simultaneous thumbstick movement, weather raids fundamentally reshape positioning around shelters without hurting 120Hz frame pacing, and Rival AI alliances create emergent boss-raid teamwork.


