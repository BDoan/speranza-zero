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
