# Studio Handoff Ledger — SPERANZA ZERO

This document tracks every development checkpoint, live URL, architectural milestone, verification evidence, and exact handoff state for future continuation.

---

## Handoff #000 — Project Genesis & Infrastructure Lock
- **Date:** 2026-12-23
- **Milestone:** M0 — Studio Bootstrap
- **Completed:**
  - Completed verified Dec 2026 research into *Escape from Tarkov* (1.0, Steam, Unity 6, 4 Terminal endings, Seasons) and *ARC Raiders* (17M+ copies, UE5, ML locomotion, *Frozen Trail 2.0*, *Ceasefire* PvE, Game Pass).
  - Profiled target hardware: **Samsung Galaxy Z Fold 7** (8.0" `2184×1968` `1.11:1` 120Hz inner display, 6.5" `2520×1080` `21:9` cover screen, Snapdragon 8 Elite / Adreno 830, no S Pen).
  - Locked creative pillars via user interview: Procedural 3D Third-Person OTS + First-Person Tarkov ADS; Fold 7 Dual-Thumb + Gyro + Gamepad API + Cover-Screen Hideout; All 4 Tarkov×ARC pillars fused; 100% pure code.
  - Created GitHub repository: `https://github.com/BDoan/speranza-zero` (public).
  - Provisioned Google Cloud Starter Tier project `quick-filament-64flp` (`us-east1`) + named Firestore Enterprise database `speranza-zero-db`.
  - Authored `README.md`, `docs/RESEARCH.md`, `docs/GAME_DEV_BIBLE.md`, `docs/DECISIONS.md`, `docs/ROADMAP.md`, `docs/HANDOFFS.md`, and `firebase-blueprint.json`.
- **Next Immediate Checkpoint:** Complete **Milestone 1 (Playable 3D Topside Combat & Extraction Vertical Slice)**, audit & deploy `firestore.rules`, deploy live on Google Cloud Run, verify gameplay, and append Handoff #001 + update `README.md`.

---

## Handoff #001 — Milestone 1 Live Playable Checkpoint Shipped
- **Date:** 2026-12-23
- **Milestone:** M1 — Topside Combat & Extraction Vertical Slice
- **Live Playable URL:** `https://speranza-zero-152217429270.us-east1.run.app`
- **Alternate Run URL:** `https://speranza-zero-ecmtymvwlq-ue.a.run.app`
- **GitHub Repository:** `https://github.com/BDoan/speranza-zero`
- **Cloud Infrastructure:**
  - GCP Project: `quick-filament-64flp` (Starter Tier, `us-east1`)
  - Cloud Run Service: `speranza-zero` (revision `speranza-zero-00001-qzc`, `Ready: True`)
  - Firestore Enterprise DB: `speranza-zero-db` (`--free-tier-limited`, `us-east1`)
  - Security Rules Audit: **5/5 PASS** (zero findings; ESLint clean; released to `cloud.firestore/speranza-zero-db`)
  - Firebase Auth: Google Sign-In enabled & authorized for both Cloud Run URLs + `http://localhost`
- **Implemented Systems (100% Pure Code):**
  - Procedural 3D Mediterranean-Brutalist *Dam Overlook* sector (`src/world/damOverlook.ts`) + runtime Canvas2D PBR textures (`src/engine/textures.ts`)
  - Live Procedural 3D Modular Gunsmith (`src/entities/weapons3d.ts`): 3 weapon platforms, 3 optics (Iron, Reflex Holo, 4× Tactical Scope), 3 muzzles (Flash, Brake, Titan Suppressor), 3 barrels, 3 magazines, and 4 Tarkov ammo calibers (HP Flesh, FMJ, AP-M, EMP-Ion)
  - Layered ARC Energy Shield + Tarkov 7-Zone Localized Limb Health & Field Meds (`src/combat/ballistics.ts`)
  - Procedural Articulated Enemies (`src/entities/actors.ts`): *Ticks*, *Wasps* (destructible rotors!), apex *Leaper* (destructible legs + 2.5× rear core weakpoint!), and autonomous *Rival AI Raiders* (*Strider-04* & *Valkyrie-7*) with dynamic ARC combat, **Truce Signal**, betrayal handling, and **Ceasefire PvE** raid toggle
  - Pure-Code Web Audio HRTF Spatial Sound Engine (`src/audio/synth.ts`)
  - Galaxy Z Fold 7 Controls (`src/controls/inputManager.ts`): Dual-thumb touch + drag-to-aim Fire button + Gyroscope fine-aim + Gamepad API + Desktop Pointer-Lock KBM
  - Speranza Hideout Hub, Grid Stash, 2×2 Death-Proof Secure Pouch, Caravan Expedition progress, and Cloud Vault Sync (`src/ui/appUi.ts`, `src/cloud/firebase.ts`)
- **Verification Passed:**
  - `tsc --noEmit && vite build` zero errors (266 kB gzipped client bundle)
  - `node --check server.js` passed
  - `npx eslint firestore.rules` zero errors + independent security auditor score **5/5**
  - Cloud Run `Ready: True`, `RoutesReady: True`
- **Next Milestone Entry Checklist (M2 — Deep Tarkov Fusion):**
  1. Collect Fold 7 playtest feedback on M1 touch ergonomics, camera sensitivity, frame pacing, and gunfeel.
  2. Build visual drag-and-drop 2D physical Grid Stash Tetris (`10×12`) with rotate-on-tap.
  3. Add Speranza Hideout Workbench crafting (forging AP-M/EMP ammo, suppressors, and Shield Mk.III from ARC cores) & 3 Traders with multi-stage contracts.
  4. Add pinch/drag 3D orbital Gunsmith weapon inspection viewer.
