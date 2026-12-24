import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { createMediterraneanEnvMap, createProceduralMaterials, ProceduralMaterials } from './textures';
import { SpatialAudioSynth } from '../audio/synth';
import {
  AMMO_SPECS,
  applyIncomingRaiderHit,
  computeWeaponStats,
  createFreshBodyHealth,
  createFreshShield,
  getTotalBodyHp,
  PLATFORMS
} from '../combat/ballistics';
import { buildDamOverlookWorld, DamOverlookWorld, LootContainer, resolveCircleWorldCollision } from '../world/damOverlook';
import {
  createPlayerAvatar,
  EnemyActor,
  HitMetadata,
  PlayerAvatarRig,
  spawnLeaperActor,
  spawnRivalRaiderActor,
  spawnTickActor,
  spawnWaspActor
} from '../entities/actors';
import { buildProceduralWeapon, ProceduralWeaponRig } from '../entities/weapons3d';
import { InputManager } from '../controls/inputManager';
import { findFreePlacement, POUCH_COLS, POUCH_ROWS } from '../systems/stashGrid';
import {
  AmmoId,
  BodyHealthState,
  ComputedWeaponStats,
  LOOT_TEMPLATES,
  LootItem,
  MedPouch,
  RaiderLoadout,
  RaidEventMetrics,
  RaidMode,
  RaidResultSummary,
  ShieldState,
  WeaponBuild
} from '../types/game';

interface TracerVisual {
  line: THREE.Line;
  life: number;
}

interface ParticleBurst {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
}

interface EnemyProjectile {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  damage: number;
  pen: number;
  shieldMult: number;
  sourceName: string;
  fromFriendly: boolean;
  life: number;
}

export interface ExtractionBearingInfo {
  id: string;
  shortName: string;
  distM: number;
  cardinal: string;
}

export interface HudTelemetry {
  inRaid: boolean;
  mode: RaidMode;
  timeRemainingSec: number;
  compassDeg: number;
  extractionsInfo: ExtractionBearingInfo[];
  magAmmo: number;
  magCap: number;
  reserveAmmo: number;
  reloading: boolean;
  adsActive: boolean;
  opticId: WeaponBuild['optic'];
  ammoId: AmmoId;
  weaponName: string;
  suppressed: boolean;
  shield: ShieldState;
  health: BodyHealthState;
  meds: MedPouch;
  stamina: number;
  raidBackpack: LootItem[];
  securePouch: LootItem[];
  arcKills: number;
  rivalKills: number;
  trucesFormed: number;
  nearbyPrompt: { kind: 'crate' | 'extract' | 'truce'; label: string; id: string } | null;
  extractProgress: number;
  extractActiveName: string | null;
  channelingLabel: string | null;
  channelingProgress: number;
  fps: number;
}

export interface RaidCallbacks {
  onHudUpdate: (hud: HudTelemetry) => void;
  onToast: (msg: string) => void;
  onHitMarker: (kind: 'normal' | 'crit' | 'shield') => void;
  onDamageFlash: (color: string) => void;
  onOpenLootContainer: (container: LootContainer) => void;
  onRaidFinished: (summary: RaidResultSummary) => void;
}

const AMMO_CYCLE: AmmoId[] = ['fmj', 'ap_m', 'emp_ion', 'hp_flesh'];

function bearingCardinal(dx: number, dz: number): string {
  // North is -Z, East is +X
  const deg = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}

export class SperanzaEngine {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private envMap: THREE.Texture;
  private mats: ProceduralMaterials;
  public ultraGraphics = true;
  public audio: SpatialAudioSynth;
  public input: InputManager;
  private callbacks: RaidCallbacks;

  // Hideout 3D Orbital Gunsmith Showcase stage
  private showcaseGroup = new THREE.Group();
  private showcaseRig: ProceduralWeaponRig | null = null;
  private showcaseBuild: WeaponBuild | null = null;
  private showcaseYaw = 0.48;
  private showcasePitch = 0.08;
  private showcaseZoom = 2.55;
  private showcaseAutoSpin = true;
  private showcaseKick = 0;
  private showcaseFlashTimer = 0;

  // Active Raid state
  private inRaid = false;
  private raidMode: RaidMode = 'pvpve';
  private world: DamOverlookWorld | null = null;
  private playerRig: PlayerAvatarRig | null = null;
  private playerPos = new THREE.Vector3();
  private playerYaw = 0;
  private playerPitch = -0.06;
  private stamina = 100;
  private dodgeTimer = 0;
  private dodgeDir = new THREE.Vector3();
  private dodgeCooldown = 0;

  private loadout!: RaiderLoadout;
  private weaponStats!: ComputedWeaponStats;
  private magAmmo = 30;
  private reserveAmmo = 180;
  private fireCooldown = 0;
  private reloadTimer = 0;
  private flashTimer = 0;
  private recoilOffset = 0;

  private health: BodyHealthState = createFreshBodyHealth();
  private shield: ShieldState = createFreshShield(2);
  private meds: MedPouch = { shieldCell: 3, bandage: 3, tourniquet: 2, splint: 2, medkit: 2 };
  private raidBackpack: LootItem[] = [];
  private securePouch: LootItem[] = [];

  private enemies: EnemyActor[] = [];
  private tracers: TracerVisual[] = [];
  private particles: ParticleBurst[] = [];
  private projectiles: EnemyProjectile[] = [];
  private raycaster = new THREE.Raycaster();

  private raidElapsed = 0;
  private raidDuration = 720;
  private metrics: RaidEventMetrics = {
    arcKills: 0,
    waspRotorsBroken: 0,
    leaperKilled: false,
    rivalKills: 0,
    suppressedKills: 0,
    trucesFormed: 0,
    cratesSearched: 0
  };
  private extractZoneId: string | null = null;
  private extractTimer = 0;
  private extractDuration = 12;

  private channelAction: { label: string; duration: number; elapsed: number; onComplete: () => void } | null = null;
  private lastHudEmit = 0;
  private lastFrameTime = performance.now();
  private fpsAccum = 60;
  private animId = 0;

  constructor(canvas: HTMLCanvasElement, callbacks: RaidCallbacks) {
    this.callbacks = callbacks;
    this.audio = new SpatialAudioSynth();
    this.input = new InputManager(canvas);

    try {
      const savedGfx = window.localStorage.getItem('sz_gfx_ultra');
      if (savedGfx === '0') this.ultraGraphics = false;
    } catch {
      // Ignore storage errors in restricted contexts
    }

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.ultraGraphics ? 2.0 : 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#d5b795', 0.0056);

    this.envMap = createMediterraneanEnvMap(this.renderer);
    this.scene.environment = this.envMap;

    this.camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.1, 340);
    this.mats = createProceduralMaterials();

    // HDR Selective UnrealBloom Pipeline (ULTRA mode) with ACES Filmic OutputPass
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.38,
      0.52,
      0.84
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
    this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.ultraGraphics ? 2.0 : 1.5));

    this.setupLighting();
    this.setupShowcaseStage();

    window.addEventListener('resize', this.handleResize);
    this.loop(performance.now());
  }

  public toggleGraphicsQuality(): boolean {
    this.ultraGraphics = !this.ultraGraphics;
    const dpr = Math.min(window.devicePixelRatio || 1, this.ultraGraphics ? 2.0 : 1.5);
    this.renderer.setPixelRatio(dpr);
    this.composer.setPixelRatio(dpr);
    this.handleResize();
    try {
      window.localStorage.setItem('sz_gfx_ultra', this.ultraGraphics ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
    return this.ultraGraphics;
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight('#96bee0', '#a67d57', 0.96);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#ffe5bc', 2.45);
    sun.position.set(78, 48, -108);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 250;
    const d = 88;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.00045;
    this.scene.add(sun);
  }

  private setupShowcaseStage(): void {
    this.showcaseGroup.visible = true;

    // Brushed Steel Armory Worktable Pedestal
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.22, 1.46, 0.24, 28),
      this.mats.arcDarkFrame
    );
    pedestal.position.set(0, -0.58, 0);
    pedestal.receiveShadow = true;
    this.showcaseGroup.add(pedestal);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(1.23, 0.022, 8, 36),
      new THREE.MeshBasicMaterial({ color: '#ff7029' })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, -0.46, 0);
    this.showcaseGroup.add(rim);

    // Speranza Subterranean Bunker Armory Backdrop Wall & Industrial Silhouettes
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 5.4), this.mats.bunkerWall);
    backWall.position.set(0, 0.65, -2.55);
    backWall.receiveShadow = true;
    this.showcaseGroup.add(backWall);

    const floorGrate = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 8.5), this.mats.rustSteel);
    floorGrate.rotation.x = -Math.PI / 2;
    floorGrate.position.set(0, -0.7, 0);
    floorGrate.receiveShadow = true;
    this.showcaseGroup.add(floorGrate);

    [-2.4, 2.4].forEach((px) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.8, 0.36), this.mats.arcDarkFrame);
      pillar.position.set(px, 0.8, -2.35);
      this.showcaseGroup.add(pillar);
    });

    // Overhead Bunker Conduit Pipe + Glowing Amber CRT Diagnostic Oscilloscope
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 8.2, 10), this.mats.rustSteel);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(0, 1.95, -2.25);
    this.showcaseGroup.add(pipe);

    const monitorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.56, 0.24), this.mats.arcDarkFrame);
    monitorHousing.position.set(1.42, 0.68, -2.38);
    this.showcaseGroup.add(monitorHousing);

    const monitorCrt = new THREE.Mesh(
      new THREE.PlaneGeometry(0.76, 0.4),
      new THREE.MeshBasicMaterial({ color: '#f59e0b' })
    );
    monitorCrt.position.set(1.42, 0.68, -2.25);
    this.showcaseGroup.add(monitorCrt);

    // Warm Tungsten Armory Overhead Key + Cyan Diagnostic Rim Light
    const key = new THREE.PointLight('#ffd2a1', 9.0, 13);
    key.position.set(1.7, 2.1, 2.2);
    this.showcaseGroup.add(key);

    const rimLight = new THREE.PointLight('#38bdf8', 5.8, 12);
    rimLight.position.set(-2.3, 1.35, -1.35);
    this.showcaseGroup.add(rimLight);

    this.scene.add(this.showcaseGroup);
  }

  public updateShowcaseWeapon(build: WeaponBuild): void {
    if (this.showcaseRig) {
      this.showcaseGroup.remove(this.showcaseRig.root);
    }
    this.showcaseBuild = { ...build };
    const built = buildProceduralWeapon(build);
    built.root.scale.setScalar(2.45);
    built.root.position.set(0, 0.05, 0);
    this.showcaseRig = built;
    this.showcaseGroup.add(built.root);
  }

  public orbitShowcase(dx: number, dy: number): void {
    this.showcaseAutoSpin = false;
    this.showcaseYaw += dx * 0.011;
    this.showcasePitch = Math.max(-0.55, Math.min(0.65, this.showcasePitch + dy * 0.008));
  }

  public setShowcaseZoom(zoomDist: number): void {
    this.showcaseZoom = Math.max(1.55, Math.min(3.4, zoomDist));
  }

  public resetShowcaseOrbit(): void {
    this.showcaseAutoSpin = true;
    this.showcasePitch = 0.08;
    this.showcaseZoom = 2.55;
  }

  public testFireShowcase(): void {
    if (!this.showcaseBuild || !this.showcaseRig) return;
    this.audio.unlock();
    const stats = computeWeaponStats(this.showcaseBuild);
    const weight = PLATFORMS[this.showcaseBuild.platform].weight;
    this.audio.playGunshot({ suppressed: stats.suppressed, caliberWeight: weight });
    navigator.vibrate?.(12);
    this.showcaseKick = 0.14;
    this.showcaseFlashTimer = 0.075;
    this.showcaseRig.flashMesh.visible = true;
  }

  public enterHideoutMode(build: WeaponBuild): void {
    this.inRaid = false;
    this.input.setActive(false);
    this.clearRaidScene();
    this.scene.background = new THREE.Color('#12161b');
    this.scene.fog = new THREE.FogExp2('#12161b', 0.095);
    this.showcaseGroup.visible = true;
    this.updateShowcaseWeapon(build);
  }

  private clearRaidScene(): void {
    if (this.world) {
      this.scene.remove(this.world.group);
      this.world = null;
    }
    if (this.playerRig) {
      this.scene.remove(this.playerRig.root);
      this.playerRig = null;
    }
    this.enemies.forEach((e) => this.scene.remove(e.root));
    this.enemies = [];
    this.tracers.forEach((t) => this.scene.remove(t.line));
    this.tracers = [];
    this.particles.forEach((p) => this.scene.remove(p.mesh));
    this.particles = [];
    this.projectiles.forEach((p) => this.scene.remove(p.mesh));
    this.projectiles = [];
    this.channelAction = null;
    this.extractZoneId = null;
    this.extractTimer = 0;
  }

  public startRaid(loadout: RaiderLoadout, initialSecurePouch: LootItem[], mode: RaidMode): void {
    this.audio.unlock();
    this.clearRaidScene();
    this.showcaseGroup.visible = false;
    this.scene.background = null;
    this.scene.fog = new THREE.FogExp2('#d5b795', 0.0056);

    this.raidMode = mode;
    this.loadout = JSON.parse(JSON.stringify(loadout));
    this.weaponStats = computeWeaponStats(this.loadout.weapon);
    this.magAmmo = this.weaponStats.magCapacity;
    this.reserveAmmo = this.weaponStats.magCapacity * 5;
    this.fireCooldown = 0;
    this.reloadTimer = 0;
    this.recoilOffset = 0;

    this.health = createFreshBodyHealth();
    this.shield = createFreshShield(this.loadout.shieldTier);
    this.meds = { ...this.loadout.meds };
    this.stamina = 100;
    this.dodgeTimer = 0;
    this.dodgeCooldown = 0;
    this.raidBackpack = [];
    this.securePouch = initialSecurePouch.map((i) => ({ ...i, inSecurePouch: true }));
    this.raidElapsed = 0;
    this.metrics = {
      arcKills: 0,
      waspRotorsBroken: 0,
      leaperKilled: false,
      rivalKills: 0,
      suppressedKills: 0,
      trucesFormed: 0,
      cratesSearched: 0
    };

    this.world = buildDamOverlookWorld(this.mats);
    this.scene.add(this.world.group);

    this.playerRig = createPlayerAvatar(this.loadout.weapon);
    this.playerPos.copy(this.world.spawnPoints.player);
    this.playerPos.y = this.world.getHeightAt(this.playerPos.x, this.playerPos.z);
    this.playerYaw = 0;
    this.playerPitch = -0.06;
    this.playerRig.root.position.copy(this.playerPos);
    this.scene.add(this.playerRig.root);

    this.world.spawnPoints.ticks.forEach((p, i) => {
      const sp = p.clone();
      sp.y = this.world!.getHeightAt(sp.x, sp.z);
      const e = spawnTickActor(`tick_${i}`, sp, this.mats);
      this.enemies.push(e);
      this.scene.add(e.root);
    });
    this.world.spawnPoints.wasps.forEach((p, i) => {
      const sp = p.clone();
      sp.y = this.world!.getHeightAt(sp.x, sp.z) + 6.8;
      const e = spawnWaspActor(`wasp_${i}`, sp, this.mats);
      this.enemies.push(e);
      this.scene.add(e.root);
    });
    if (mode === 'ceasefire') {
      const bonusWasp = spawnWaspActor(
        'wasp_ceasefire',
        new THREE.Vector3(-4, this.world.getHeightAt(-4, 4) + 7.5, 4),
        this.mats
      );
      this.enemies.push(bonusWasp);
      this.scene.add(bonusWasp.root);
    }

    const leaperPos = this.world.spawnPoints.leaper.clone();
    leaperPos.y = this.world.getHeightAt(leaperPos.x, leaperPos.z);
    const leaper = spawnLeaperActor('leaper_apex', leaperPos, this.mats);
    this.enemies.push(leaper);
    this.scene.add(leaper.root);

    const rivalNames = ['STRIDER-04', 'VALKYRIE-7'];
    this.world.spawnPoints.rivals.forEach((p, i) => {
      const rp = p.clone();
      rp.y = this.world!.getHeightAt(rp.x, rp.z);
      const rival = spawnRivalRaiderActor(`rival_${i}`, rivalNames[i] || `RAIDER-${i}`, rp, mode === 'ceasefire');
      this.enemies.push(rival);
      this.scene.add(rival.root);
    });

    this.inRaid = true;
    this.input.setActive(true);
    this.callbacks.onToast(
      mode === 'ceasefire'
        ? 'CEASEFIRE PvE ACTIVE — Rival Raiders allied. Elevated ARC presence!'
        : `DEPLOYED TOPSIDE: DAM OVERLOOK${this.loadout.insured ? ' (VITTORE INSURED)' : ''}`
    );
    this.emitHud();
  }

  public grabItemFromContainer(containerId: string, itemId: string, toSecurePouch: boolean): boolean {
    if (!this.world) return false;
    const c = this.world.containers.find((x) => x.id === containerId);
    if (!c) return false;
    const idx = c.items.findIndex((i) => i.id === itemId);
    if (idx === -1) return false;
    const item = c.items[idx];

    if (toSecurePouch) {
      const slot = findFreePlacement(this.securePouch, POUCH_COLS, POUCH_ROWS, item.w, item.h);
      if (!slot) {
        this.callbacks.onToast('SECURE POUCH FULL (2×2 GRID)');
        return false;
      }
      c.items.splice(idx, 1);
      this.securePouch.push({ ...item, gx: slot.gx, gy: slot.gy, rotated: slot.rotated, inSecurePouch: true });
      this.audio.playUiCue('magCheck');
      this.callbacks.onToast(`SECURED IN POUCH: ${item.name}`);
      this.emitHud();
      return true;
    }

    const bagSlots = this.raidBackpack.reduce((s, it) => s + it.w * it.h, 0);
    if (bagSlots + item.w * item.h > 20) {
      this.callbacks.onToast('BACKPACK FULL (20 SLOTS MAX)');
      return false;
    }
    c.items.splice(idx, 1);
    this.raidBackpack.push(item);
    this.audio.playUiCue('magCheck');
    this.callbacks.onToast(`LOOTED: ${item.name} (${item.value} CR)`);
    this.emitHud();
    return true;
  }

  public moveRaidBagToPouch(itemId: string): boolean {
    const idx = this.raidBackpack.findIndex((i) => i.id === itemId);
    if (idx === -1) return false;
    const item = this.raidBackpack[idx];
    const slot = findFreePlacement(this.securePouch, POUCH_COLS, POUCH_ROWS, item.w, item.h);
    if (!slot) {
      this.callbacks.onToast('2×2 SECURE POUCH FULL — SWAP AN ITEM OUT FIRST');
      return false;
    }
    this.raidBackpack.splice(idx, 1);
    this.securePouch.push({ ...item, gx: slot.gx, gy: slot.gy, rotated: slot.rotated, inSecurePouch: true });
    this.audio.playUiCue('magCheck');
    this.callbacks.onToast(`LOCKED IN SECURE POUCH: ${item.name}`);
    this.emitHud();
    return true;
  }

  public moveRaidPouchToBag(itemId: string): boolean {
    const idx = this.securePouch.findIndex((i) => i.id === itemId);
    if (idx === -1) return false;
    const item = this.securePouch[idx];
    const bagSlots = this.raidBackpack.reduce((s, it) => s + it.w * it.h, 0);
    if (bagSlots + item.w * item.h > 20) {
      this.callbacks.onToast('BACKPACK FULL');
      return false;
    }
    this.securePouch.splice(idx, 1);
    this.raidBackpack.push({ ...item, inSecurePouch: false });
    this.audio.playUiCue('magCheck');
    this.emitHud();
    return true;
  }

  public triggerQuickMed(specific?: keyof MedPouch): void {
    if (!this.inRaid || this.channelAction) return;
    let chosen: keyof MedPouch | null = specific ?? null;
    if (!chosen) {
      if (this.health.heavyBleed && this.meds.tourniquet > 0) chosen = 'tourniquet';
      else if (this.health.lightBleed && this.meds.bandage > 0) chosen = 'bandage';
      else if ((this.health.fractureLeg || this.health.fractureArm) && this.meds.splint > 0) chosen = 'splint';
      else if (this.shield.current < this.shield.max * 0.65 && this.meds.shieldCell > 0) chosen = 'shieldCell';
      else if (getTotalBodyHp(this.health) < 400 && this.meds.medkit > 0) chosen = 'medkit';
      else if (this.shield.current < this.shield.max && this.meds.shieldCell > 0) chosen = 'shieldCell';
    }

    if (!chosen || this.meds[chosen] <= 0) {
      this.callbacks.onToast('NO APPLICABLE MEDS AVAILABLE');
      return;
    }

    const durations: Record<keyof MedPouch, number> = {
      tourniquet: 2.0,
      bandage: 1.8,
      splint: 2.2,
      shieldCell: 2.0,
      medkit: 2.6
    };
    const labels: Record<keyof MedPouch, string> = {
      tourniquet: 'APPLYING TOURNIQUET',
      bandage: 'BANDAGING BLEED',
      splint: 'SPLINTING FRACTURE',
      shieldCell: 'CHARGING SHIELD CELL',
      medkit: 'FIELD MEDKIT SURGERY'
    };

    this.audio.playUiCue('med');
    const medKey = chosen;
    this.channelAction = {
      label: labels[medKey],
      duration: durations[medKey],
      elapsed: 0,
      onComplete: () => {
        this.meds[medKey] = Math.max(0, this.meds[medKey] - 1);
        if (medKey === 'tourniquet') {
          this.health.heavyBleed = false;
          this.callbacks.onToast('HEAVY BLEED STOPPED');
        } else if (medKey === 'bandage') {
          this.health.lightBleed = false;
          this.callbacks.onToast('LIGHT BLEED STOPPED');
        } else if (medKey === 'splint') {
          this.health.fractureLeg = false;
          this.health.fractureArm = false;
          this.callbacks.onToast('FRACTURES SPLINTED — MOBILITY RESTORED');
        } else if (medKey === 'shieldCell') {
          this.shield.current = Math.min(this.shield.max, this.shield.current + 55);
          this.audio.playUiCue('shieldUp');
          this.callbacks.onToast('SHIELD CAPACITOR RECHARGED');
        } else if (medKey === 'medkit') {
          this.health.lightBleed = false;
          (Object.keys(this.health.zones) as Array<keyof typeof this.health.zones>).forEach((z) => {
            this.health.zones[z] = Math.min(this.health.maxZones[z], this.health.zones[z] + 45);
          });
          this.callbacks.onToast('LIMB HEALTH RESTORED');
        }
        this.emitHud();
      }
    };
  }

  public triggerMagCheck(): void {
    if (!this.inRaid) return;
    this.audio.playUiCue('magCheck');
    const ratio = this.magAmmo / Math.max(1, this.weaponStats.magCapacity);
    const feel =
      ratio >= 0.9 ? 'FULL' : ratio >= 0.65 ? 'MORE THAN HALF' : ratio >= 0.35 ? '~HALF FULL' : ratio > 0 ? 'ALMOST EMPTY' : 'EMPTY';
    this.callbacks.onToast(`MAG CHECK: ${feel} (${this.magAmmo}/${this.weaponStats.magCapacity} ${AMMO_SPECS[this.loadout.weapon.ammo].short})`);
  }

  public cycleAmmo(): void {
    if (!this.inRaid) return;
    const idx = AMMO_CYCLE.indexOf(this.loadout.weapon.ammo);
    const next = AMMO_CYCLE[(idx + 1) % AMMO_CYCLE.length];
    this.loadout.weapon.ammo = next;
    this.weaponStats = computeWeaponStats(this.loadout.weapon);
    this.audio.playUiCue('reload');
    this.callbacks.onToast(`LOADED AMMO: ${AMMO_SPECS[next].label} (PEN ${AMMO_SPECS[next].penPower})`);
    this.emitHud();
  }

  public triggerTruceSignal(): void {
    if (!this.inRaid) return;
    this.audio.playUiCue('truce');
    let formed = false;
    for (const e of this.enemies) {
      if (e.alive && e.kind === 'rival' && !e.friendly) {
        const dist = e.position.distanceTo(this.playerPos);
        if (dist < 38) {
          e.friendly = true;
          this.metrics.trucesFormed += 1;
          formed = true;
          if (e.statusLight) {
            (e.statusLight.material as THREE.MeshBasicMaterial).color.set('#4ade80');
          }
          this.callbacks.onToast(`TRUCE ACCEPTED BY ${e.name}! Fighting ARCs together.`);
        }
      }
    }
    if (!formed) {
      this.callbacks.onToast('BROADCAST: "HOLD FIRE! FRIENDLY RAIDER!" (No hostile Rival in range)');
    }
    this.emitHud();
  }

  public triggerInteract(): void {
    if (!this.inRaid || !this.world) return;
    const nearby = this.findNearbyInteractable();
    if (!nearby) return;
    if (nearby.kind === 'crate') {
      const c = this.world.containers.find((x) => x.id === nearby.id);
      if (c) {
        if (!c.opened) {
          c.opened = true;
          this.metrics.cratesSearched += 1;
          c.lidMesh.rotation.x = -1.2;
          c.lidMesh.position.y += 0.25;
          c.lidMesh.position.z -= 0.3;
          c.beaconMesh.visible = false;
        }
        this.audio.playUiCue('magCheck');
        this.callbacks.onOpenLootContainer(c);
      }
    } else if (nearby.kind === 'extract') {
      if (!this.extractZoneId) {
        this.extractZoneId = nearby.id;
        this.extractTimer = 0;
        this.audio.playUiCue('extractHorn');
        this.callbacks.onToast('ASCENDER TUBE SUMMONED! HOLD PAD FOR 12s — ARCs ALERTED!');
        this.enemies.forEach((e) => {
          if (e.alive && e.kind !== 'rival' && e.position.distanceTo(this.playerPos) < 62) {
            e.patrolAnchor.copy(this.playerPos);
          }
        });
      }
    } else if (nearby.kind === 'truce') {
      this.triggerTruceSignal();
    }
  }

  public abortToHideout(): void {
    if (!this.inRaid) return;
    this.finishRaid('KIA', 'Abandoned Topside Sector');
  }

  private findNearbyInteractable(): HudTelemetry['nearbyPrompt'] {
    if (!this.world) return null;
    for (const ext of this.world.extractions) {
      if (ext.position.distanceTo(this.playerPos) <= ext.radius + 1.4) {
        return {
          kind: 'extract',
          id: ext.id,
          label: this.extractZoneId === ext.id ? `HOLDING ${ext.name}...` : `SUMMON ${ext.name}`
        };
      }
    }
    let bestCrate: LootContainer | null = null;
    let bestDist = 3.4;
    for (const c of this.world.containers) {
      const d = c.position.distanceTo(this.playerPos);
      if (d < bestDist && (c.items.length > 0 || !c.opened)) {
        bestDist = d;
        bestCrate = c;
      }
    }
    if (bestCrate) {
      return { kind: 'crate', id: bestCrate.id, label: `SEARCH ${bestCrate.label}` };
    }
    for (const e of this.enemies) {
      if (e.alive && e.kind === 'rival' && !e.friendly && e.position.distanceTo(this.playerPos) < 28) {
        return { kind: 'truce', id: e.id, label: `SIGNAL TRUCE TO ${e.name}` };
      }
    }
    return null;
  }

  private handleResize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
  };

  private loop = (now: number): void => {
    this.animId = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;
    this.fpsAccum = this.fpsAccum * 0.92 + (1 / dt) * 0.08;

    if (!this.inRaid) {
      this.updateShowcase(dt);
    } else {
      this.updateRaid(dt, now);
    }

    if (this.ultraGraphics) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  };

  private updateShowcase(dt: number): void {
    if (this.showcaseAutoSpin) {
      this.showcaseYaw += dt * 0.36;
    }
    this.showcaseKick = THREE.MathUtils.lerp(this.showcaseKick, 0, Math.min(1, dt * 14));
    if (this.showcaseFlashTimer > 0) {
      this.showcaseFlashTimer -= dt;
      if (this.showcaseFlashTimer <= 0 && this.showcaseRig) {
        this.showcaseRig.flashMesh.visible = false;
      }
    }
    if (this.showcaseRig) {
      this.showcaseRig.root.rotation.y = this.showcaseYaw;
      this.showcaseRig.root.rotation.x = this.showcasePitch + this.showcaseKick * 0.65;
      this.showcaseRig.root.position.y = 0.08 + Math.sin(this.showcaseYaw * 2) * 0.03;
      this.showcaseRig.root.position.z = this.showcaseKick;
    }
    this.camera.fov = 46;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(-0.52, 0.44, this.showcaseZoom);
    this.camera.lookAt(-0.34, 0.02, 0);
  }

  private updateRaid(dt: number, now: number): void {
    if (!this.world || !this.playerRig) return;

    this.input.pollFrame(dt);
    const st = this.input.state;

    this.raidElapsed += dt;
    if (this.raidElapsed >= this.raidDuration) {
      this.finishRaid('KIA', 'MIA — Raid Timer Expired');
      return;
    }

    if (this.health.lightBleed || this.health.heavyBleed) {
      const rate = (this.health.heavyBleed ? 3.8 : 0) + (this.health.lightBleed ? 1.4 : 0);
      this.health.zones.thorax = Math.max(0, this.health.zones.thorax - rate * dt);
      if (this.health.zones.thorax <= 0) {
        this.finishRaid('KIA', 'Bled out Topside');
        return;
      }
    }

    this.shield.timeSinceHit += dt;
    if (this.shield.timeSinceHit > 5.5 && this.shield.current < this.shield.max) {
      this.shield.current = Math.min(this.shield.max, this.shield.current + 14 * dt);
    }

    if (this.channelAction) {
      this.channelAction.elapsed += dt;
      if (this.channelAction.elapsed >= this.channelAction.duration) {
        const done = this.channelAction.onComplete;
        this.channelAction = null;
        done();
      }
    }

    this.playerYaw -= st.lookDeltaX;
    this.playerPitch = Math.max(-0.85, Math.min(0.88, this.playerPitch - st.lookDeltaY));
    this.recoilOffset = THREE.MathUtils.lerp(this.recoilOffset, 0, Math.min(1, dt * 11));

    if (st.interactPressed) this.triggerInteract();
    if (st.medPressed) this.triggerQuickMed();
    if (st.magCheckPressed) this.triggerMagCheck();
    if (st.cycleAmmoPressed) this.cycleAmmo();
    if (st.trucePressed) this.triggerTruceSignal();

    if (st.reloadPressed && this.reloadTimer <= 0 && this.magAmmo < this.weaponStats.magCapacity && this.reserveAmmo > 0) {
      this.reloadTimer = this.weaponStats.reloadSec * (this.health.fractureArm ? 1.35 : 1.0);
      this.audio.playUiCue('reload');
      this.callbacks.onToast('RELOADING...');
    }

    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    if (st.dodgePressed && this.dodgeTimer <= 0 && this.dodgeCooldown <= 0 && this.stamina >= 22 && !this.health.fractureLeg) {
      this.stamina -= 22;
      this.dodgeTimer = 0.42;
      this.dodgeCooldown = 0.95;
      this.channelAction = null;
      const forward = new THREE.Vector3(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
      const right = new THREE.Vector3(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw));
      this.dodgeDir.set(0, 0, 0);
      if (Math.hypot(st.moveX, st.moveZ) > 0.1) {
        this.dodgeDir.addScaledVector(forward, st.moveZ).addScaledVector(right, st.moveX).normalize();
      } else {
        this.dodgeDir.copy(forward);
      }
      this.audio.playUiCue('dodge');
      navigator.vibrate?.(18);
    }

    const forward = new THREE.Vector3(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
    const right = new THREE.Vector3(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw));
    const moveVec = new THREE.Vector3();

    if (this.dodgeTimer > 0) {
      this.dodgeTimer -= dt;
      moveVec.copy(this.dodgeDir).multiplyScalar(13.5 * dt);
      this.playerRig.bodyPivot.rotation.x = -(1 - this.dodgeTimer / 0.42) * Math.PI * 2;
    } else {
      this.playerRig.bodyPivot.rotation.x = 0;
      const canSprint = st.sprint && !st.ads && !st.crouch && !this.health.fractureLeg && this.stamina > 4 && !this.channelAction;
      let speed = canSprint ? 9.4 : st.crouch ? 3.5 : st.ads ? 4.1 : 6.1;
      if (this.health.fractureLeg) speed *= 0.55;
      if (this.channelAction) speed *= 0.48;

      moveVec.addScaledVector(forward, st.moveZ).addScaledVector(right, st.moveX);
      if (moveVec.lengthSq() > 0.001) {
        moveVec.normalize().multiplyScalar(speed * dt);
        if (canSprint) this.stamina = Math.max(0, this.stamina - 18 * dt);
      } else {
        this.stamina = Math.min(100, this.stamina + 20 * dt);
      }
      if (!canSprint) this.stamina = Math.min(100, this.stamina + 14 * dt);
    }

    this.playerPos.add(moveVec);
    resolveCircleWorldCollision(this.playerPos, 0.65, this.world.colliders, this.world.bounds);
    this.playerPos.y = this.world.getHeightAt(this.playerPos.x, this.playerPos.z);

    this.playerRig.root.position.copy(this.playerPos);
    this.playerRig.root.rotation.y = this.playerYaw;
    const moveSpeedNorm = Math.min(1, moveVec.length() / Math.max(0.001, dt * 8));
    const stride = moveVec.length() > 0.01 && this.dodgeTimer <= 0 ? Math.sin(now * 0.012) * 0.55 : 0;
    this.playerRig.leftLeg.rotation.x = stride;
    this.playerRig.rightLeg.rotation.x = -stride;
    this.playerRig.bodyPivot.position.y = st.crouch ? -0.35 : 0;
    this.playerRig.antenna.rotation.x = THREE.MathUtils.lerp(
      this.playerRig.antenna.rotation.x,
      moveSpeedNorm * 0.38 + Math.sin(now * 0.013) * 0.055,
      Math.min(1, dt * 10)
    );

    const shPct = this.shield.current / this.shield.max;
    const shMat = this.playerRig.shieldRing.material as THREE.MeshBasicMaterial;
    shMat.color.set(shPct > 0.45 ? '#38bdf8' : shPct > 0 ? '#f59e0b' : '#4b5563');

    const targetFov = st.ads ? 64 / this.weaponStats.adsZoom : 64;
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 14));
    this.camera.updateProjectionMatrix();

    const eyeH = st.crouch ? 1.15 : 1.56;
    const pitch = this.playerPitch + this.recoilOffset;
    const lookDir = new THREE.Vector3(
      -Math.sin(this.playerYaw) * Math.cos(pitch),
      Math.sin(pitch),
      -Math.cos(this.playerYaw) * Math.cos(pitch)
    ).normalize();

    if (st.ads) {
      this.playerRig.root.visible = false;
      this.camera.position.set(this.playerPos.x, this.playerPos.y + eyeH, this.playerPos.z);
      this.camera.lookAt(this.camera.position.clone().add(lookDir.clone().multiplyScalar(20)));
    } else {
      this.playerRig.root.visible = true;
      const shoulderOffset = right.clone().multiplyScalar(0.72);
      const pivot = new THREE.Vector3(this.playerPos.x, this.playerPos.y + eyeH + 0.14, this.playerPos.z).add(shoulderOffset);
      const camBack = lookDir.clone().multiplyScalar(-3.8);
      const desiredCam = pivot.clone().add(camBack);
      const camGroundY = this.world.getHeightAt(desiredCam.x, desiredCam.z);
      desiredCam.y = Math.max(camGroundY + 0.65, desiredCam.y);

      this.raycaster.set(pivot, camBack.clone().normalize());
      this.raycaster.far = 3.85;
      const camHits = this.raycaster.intersectObjects(this.world.obstacleMeshes, false);
      if (camHits.length > 0) {
        desiredCam.copy(pivot).addScaledVector(camBack.clone().normalize(), Math.max(0.6, camHits[0].distance - 0.35));
      }
      this.camera.position.lerp(desiredCam, Math.min(1, dt * 18));
      this.camera.lookAt(pivot.clone().add(lookDir.clone().multiplyScalar(32)));
    }

    this.audio.updateListener(this.camera.position, lookDir, new THREE.Vector3(0, 1, 0));

    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        const needed = this.weaponStats.magCapacity - this.magAmmo;
        const load = Math.min(needed, this.reserveAmmo);
        this.magAmmo += load;
        this.reserveAmmo -= load;
        this.audio.playUiCue('magCheck');
        this.callbacks.onToast(`MAGAZINE LOADED (${this.magAmmo})`);
      }
    }

    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      if (this.flashTimer <= 0) this.playerRig.weaponRig.flashMesh.visible = false;
    }

    if (st.firing && this.fireCooldown <= 0 && this.reloadTimer <= 0 && this.dodgeTimer <= 0) {
      if (this.magAmmo > 0) {
        this.channelAction = null;
        this.firePlayerWeapon(st.ads);
      } else {
        this.fireCooldown = 0.35;
        this.audio.playUiCue('magCheck');
        this.callbacks.onToast('CLICK — EMPTY MAG! TAP RELOAD');
      }
    }

    this.updateEnemies(dt, now);
    this.updateProjectiles(dt);
    this.updateEffects(dt, now);

    if (this.extractZoneId) {
      const ext = this.world.extractions.find((x) => x.id === this.extractZoneId);
      if (ext && ext.position.distanceTo(this.playerPos) <= ext.radius + 1.2) {
        this.extractTimer += dt;
        (ext.beamMesh.material as THREE.MeshBasicMaterial).opacity = 0.28 + Math.sin(now * 0.015) * 0.12;
        if (this.extractTimer >= this.extractDuration) {
          this.finishRaid('EXTRACTED');
          return;
        }
      } else {
        this.extractZoneId = null;
        this.extractTimer = 0;
        this.callbacks.onToast('LEFT EXTRACTION PAD — SIGNAL RESET');
      }
    }

    this.input.consumeOneShots();
    if (now - this.lastHudEmit > 55) {
      this.lastHudEmit = now;
      this.emitHud();
    }
  }

  private firePlayerWeapon(ads: boolean): void {
    if (!this.world || !this.playerRig) return;

    this.magAmmo -= 1;
    this.fireCooldown = this.weaponStats.fireInterval;
    this.recoilOffset += this.weaponStats.recoilKick * (ads ? 0.024 : 0.036) * (this.health.fractureArm ? 1.45 : 1.0);
    this.flashTimer = 0.045;
    this.playerRig.weaponRig.flashMesh.visible = true;

    const caliberWeight = PLATFORMS[this.loadout.weapon.platform].weight;
    this.audio.playGunshot({ suppressed: this.weaponStats.suppressed, caliberWeight });
    navigator.vibrate?.(this.weaponStats.pellets > 1 ? 18 : 10);

    this.enemies.forEach((e) => {
      if (e.alive && !e.friendly && e.position.distanceTo(this.playerPos) <= this.weaponStats.noiseRadius) {
        e.patrolAnchor.copy(this.playerPos);
      }
    });

    const spread = (ads ? this.weaponStats.spreadAds : this.weaponStats.spreadHip) * (this.health.fractureArm ? 1.5 : 1.0);
    const targets: THREE.Object3D[] = [...this.world.obstacleMeshes];
    this.enemies.forEach((e) => {
      if (e.alive) targets.push(...e.hitMeshes);
    });

    const startPos = new THREE.Vector3();
    if (ads) {
      startPos.copy(this.camera.position).add(new THREE.Vector3(0, -0.14, 0));
    } else {
      this.playerRig.weaponRig.muzzlePoint.getWorldPosition(startPos);
    }

    const pelletCount = Math.max(1, this.weaponStats.pellets);
    for (let p = 0; p < pelletCount; p++) {
      const sx = (Math.random() - 0.5) * spread * 2;
      const sy = (Math.random() - 0.5) * spread * 2;
      this.raycaster.setFromCamera(new THREE.Vector2(sx, sy), this.camera);
      this.raycaster.far = pelletCount > 1 ? 75 : 160;

      const hits = this.raycaster.intersectObjects(targets, false);
      let endPos = this.raycaster.ray.origin.clone().addScaledVector(this.raycaster.ray.direction, pelletCount > 1 ? 65 : 130);

      if (hits.length > 0) {
        const hit = hits[0];
        endPos = hit.point.clone();
        const meta = hit.object.userData.hitMeta as HitMetadata | undefined;
        if (meta) {
          this.resolvePlayerHitOnActor(meta, hit.point, p === 0);
        } else if (p < 3) {
          this.spawnSparkBurst(hit.point, 0xd8c9b0, 3);
        }
      }

      if (p < 4 || pelletCount === 1) {
        this.spawnTracer(startPos, endPos, this.weaponStats.tracerColor);
      }
    }
  }

  private resolvePlayerHitOnActor(meta: HitMetadata, point: THREE.Vector3, playAudio: boolean): void {
    const target = this.enemies.find((e) => e.id === meta.entityId);
    if (!target || !target.alive) return;

    if (target.friendly) {
      target.friendly = false;
      if (target.statusLight) (target.statusLight.material as THREE.MeshBasicMaterial).color.set('#ef4444');
      this.callbacks.onToast(`TRUCE BETRAYED! ${target.name} IS NOW HOSTILE!`);
    }

    const st = this.weaponStats;
    let dmg = st.fleshDamage;
    let marker: 'normal' | 'crit' | 'shield' = 'normal';

    if (target.shield > 0) {
      const shDmg = dmg * st.shieldMult;
      target.shield = Math.max(0, target.shield - shDmg);
      marker = 'shield';
      if (playAudio) this.audio.playImpact('shield', point);
      this.spawnSparkBurst(point, 0x38bdf8, 5);
      this.callbacks.onHitMarker('shield');
      if (target.shield <= 0 && target.shieldRing) {
        target.shieldRing.visible = false;
        this.callbacks.onToast(`${target.name} SHIELD BROKEN!`);
      }
      return;
    }

    if (meta.hitZone === 'core' || meta.hitZone === 'head') {
      dmg *= 2.45;
      marker = 'crit';
      if (playAudio) this.audio.playImpact('crit', point);
      this.spawnSparkBurst(point, 0xf97316, 8);
    } else if (meta.hitZone === 'rotor' && target.rotorsIntact && target.rotorMeshes && meta.partIndex !== undefined) {
      dmg *= 1.55 * st.arcArmorMult;
      marker = 'crit';
      if (target.rotorsIntact[meta.partIndex]) {
        target.rotorsIntact[meta.partIndex] = false;
        target.rotorMeshes[meta.partIndex].visible = false;
        target.staggerTimer = 1.4;
        this.metrics.waspRotorsBroken += 1;
        this.audio.playImpact('partBreak', point);
        this.spawnSparkBurst(point, 0xffaa33, 12);
        this.callbacks.onToast(`${target.name} ROTOR DESTROYED — FLIGHT UNSTABLE!`);
      }
    } else if (meta.hitZone === 'leg' && target.kind === 'leaper' && target.legsIntact && meta.partIndex !== undefined) {
      dmg *= 1.2 * st.arcArmorMult;
      if (target.legsIntact[meta.partIndex] && Math.random() < 0.35) {
        target.legsIntact[meta.partIndex] = false;
        target.staggerTimer = 1.1;
        this.audio.playImpact('partBreak', point);
        this.callbacks.onToast(`LEAPER LEG CRIPPLED — MOVEMENT IMPAIRED!`);
      }
    } else {
      const threshold = target.armorClass * 10;
      if (st.penPower < threshold) {
        dmg *= Math.max(0.28, (st.penPower / threshold) * st.arcArmorMult);
        if (playAudio) this.audio.playImpact('ricochet', point);
        this.spawnSparkBurst(point, 0xfef08a, 4);
      } else {
        dmg *= target.kind === 'rival' ? 1.0 : st.arcArmorMult;
        if (playAudio) this.audio.playImpact('flesh', point);
        this.spawnSparkBurst(point, 0xe8622a, 5);
      }
    }

    if (this.loadout.weapon.ammo === 'emp_ion' && target.kind !== 'rival') {
      target.staggerTimer = Math.max(target.staggerTimer, 0.9);
    }

    target.hp -= dmg;
    this.callbacks.onHitMarker(marker);

    if (target.hp <= 0) {
      this.killEnemy(target, true);
    }
  }

  private killEnemy(target: EnemyActor, byPlayer: boolean): void {
    target.alive = false;
    this.scene.remove(target.root);
    this.audio.playArcChirp('explode', target.position);
    this.spawnSparkBurst(target.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xf97316, 20);

    if (byPlayer && this.weaponStats.suppressed) {
      this.metrics.suppressedKills += 1;
    }

    if (target.kind === 'rival') {
      this.metrics.rivalKills += 1;
      this.callbacks.onToast(`ELIMINATED RIVAL ${target.name} — SALVAGE DROPPED`);
    } else {
      this.metrics.arcKills += 1;
      if (target.kind === 'leaper') this.metrics.leaperKilled = true;
      this.callbacks.onToast(`DESTROYED ${target.name} (+${target.creditBounty} CR SALVAGE)`);
    }

    if (this.world) {
      const gy = this.world.getHeightAt(target.position.x, target.position.z);
      const dropPos = new THREE.Vector3(target.position.x, gy + 0.35, target.position.z);
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 0.9), this.mats.crateMilitary);
      box.position.copy(dropPos);
      this.world.group.add(box);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.1, 0.92), this.mats.crateMilitary);
      lid.position.set(dropPos.x, gy + 0.68, dropPos.z);
      this.world.group.add(lid);
      const beacon = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18, 0),
        new THREE.MeshBasicMaterial({ color: target.kind === 'leaper' ? '#f97316' : '#38bdf8' })
      );
      beacon.position.set(dropPos.x, gy + 1.4, dropPos.z);
      this.world.group.add(beacon);

      const lootItems: LootItem[] =
        target.kind === 'leaper'
          ? [
              { ...LOOT_TEMPLATES[1], id: `drop_${Date.now()}_a` },
              { ...LOOT_TEMPLATES[5], id: `drop_${Date.now()}_b` }
            ]
          : target.kind === 'rival'
            ? [
                { ...LOOT_TEMPLATES[2], id: `drop_${Date.now()}_c` },
                { ...LOOT_TEMPLATES[8], id: `drop_${Date.now()}_d` }
              ]
            : [{ ...LOOT_TEMPLATES[0], id: `drop_${Date.now()}_e` }];

      this.world.containers.push({
        id: `wreck_${target.id}_${Date.now()}`,
        label: `${target.name} Salvage`,
        position: dropPos,
        opened: false,
        lidMesh: lid,
        beaconMesh: beacon,
        items: lootItems
      });
    }
  }

  private updateEnemies(dt: number, now: number): void {
    if (!this.world) return;

    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.stateTimer += dt;
      e.fireCooldown = Math.max(0, e.fireCooldown - dt);

      if (e.staggerTimer > 0) {
        e.staggerTimer -= dt;
        e.root.rotation.z = Math.sin(now * 0.04) * 0.32;
        continue;
      }

      let targetPos: THREE.Vector3 | null = null;
      let targetActor: EnemyActor | 'player' | null = null;
      let bestDist = 52;

      if (e.kind === 'rival') {
        if (!e.friendly) {
          const pd = e.position.distanceTo(this.playerPos);
          if (pd < bestDist) {
            bestDist = pd;
            targetPos = this.playerPos;
            targetActor = 'player';
          }
        }
        for (const other of this.enemies) {
          if (other.alive && other.kind !== 'rival') {
            const d = e.position.distanceTo(other.position);
            if (d < bestDist) {
              bestDist = d;
              targetPos = other.position;
              targetActor = other;
            }
          }
        }
      } else {
        const pd = e.position.distanceTo(this.playerPos);
        if (pd < bestDist) {
          bestDist = pd;
          targetPos = this.playerPos;
          targetActor = 'player';
        }
        for (const other of this.enemies) {
          if (other.alive && other.kind === 'rival') {
            const d = e.position.distanceTo(other.position);
            if (d < bestDist - 4) {
              bestDist = d;
              targetPos = other.position;
              targetActor = other;
            }
          }
        }
      }

      if (e.kind === 'wasp') {
        const brokenRotors = (e.rotorsIntact?.[0] ? 0 : 1) + (e.rotorsIntact?.[1] ? 0 : 1);
        const groundY = this.world.getHeightAt(e.position.x, e.position.z);
        const hoverY =
          groundY + (brokenRotors === 2 ? 2.2 : brokenRotors === 1 ? 4.4 : 6.4 + Math.sin(e.stateTimer * 2.2) * 0.55);
        e.position.y = THREE.MathUtils.lerp(e.position.y, hoverY, dt * 3);
        e.root.rotation.z = brokenRotors > 0 ? Math.sin(now * 0.025) * 0.45 : 0;
        e.rotorMeshes?.forEach((r) => {
          r.rotation.y += dt * 18;
        });
        if (brokenRotors > 0 && Math.random() < dt * 9) {
          this.spawnSparkBurst(e.position.clone(), Math.random() > 0.35 ? 0xff7a22 : 0x3a3633, 1);
        }

        if (targetPos) {
          const toTarget = targetPos.clone().sub(e.position);
          const horiz = new THREE.Vector3(toTarget.x, 0, toTarget.z);
          const dist = horiz.length();
          e.yaw = Math.atan2(-horiz.x, -horiz.z);
          const dir = dist > 19 ? horiz.normalize() : new THREE.Vector3(-horiz.z, 0, horiz.x).normalize();
          e.position.addScaledVector(dir, (brokenRotors > 0 ? 2.8 : 5.4) * dt);

          if (e.fireCooldown <= 0 && dist < 44) {
            e.fireCooldown = brokenRotors > 0 ? 2.1 : 1.25;
            this.audio.playArcChirp('lock', e.position);
            this.spawnEnemyProjectile(e, targetPos.clone().add(new THREE.Vector3(0, 1.15, 0)), 18, 26, 1.1, false);
          }
        } else {
          const orbitX = e.patrolAnchor.x + Math.cos(e.stateTimer * 0.45) * 14;
          const orbitZ = e.patrolAnchor.z + Math.sin(e.stateTimer * 0.45) * 14;
          e.position.x = THREE.MathUtils.lerp(e.position.x, orbitX, dt * 0.9);
          e.position.z = THREE.MathUtils.lerp(e.position.z, orbitZ, dt * 0.9);
          e.yaw = Math.atan2(-(orbitX - e.position.x), -(orbitZ - e.position.z));
        }
      } else if (e.kind === 'tick') {
        e.legGroups?.forEach((lg, idx) => {
          lg.rotation.x = Math.sin(now * 0.022 + idx * 1.6) * 0.45;
        });
        if (targetPos) {
          const horiz = new THREE.Vector3(targetPos.x - e.position.x, 0, targetPos.z - e.position.z);
          const dist = horiz.length();
          e.yaw = Math.atan2(-horiz.x, -horiz.z);
          if (dist > 2.2) {
            e.position.addScaledVector(horiz.normalize(), 6.8 * dt);
          } else if (e.fireCooldown <= 0 && targetActor === 'player') {
            e.fireCooldown = 1.15;
            this.audio.playArcChirp('lock', e.position);
            this.damagePlayer(16, 18, 1.0, 'ARC TICK');
          }
        }
        resolveCircleWorldCollision(e.position, 0.55, this.world.colliders, this.world.bounds);
        e.position.y = this.world.getHeightAt(e.position.x, e.position.z);
      } else if (e.kind === 'leaper') {
        const brokenLegs = e.legsIntact ? e.legsIntact.filter((x) => !x).length : 0;
        const speed = Math.max(1.8, 5.1 - brokenLegs * 0.95);
        e.legGroups?.forEach((lg, idx) => {
          const intact = e.legsIntact?.[idx] ?? true;
          lg.rotation.x = intact ? Math.sin(now * 0.009 + idx * Math.PI * 0.5) * 0.35 : 0.75;
        });
        e.root.rotation.z = brokenLegs > 0 ? 0.14 * brokenLegs : 0;

        if (targetPos) {
          const horiz = new THREE.Vector3(targetPos.x - e.position.x, 0, targetPos.z - e.position.z);
          const dist = horiz.length();
          e.yaw = Math.atan2(-horiz.x, -horiz.z);
          if (dist > 14) {
            e.position.addScaledVector(horiz.normalize(), speed * dt);
          }
          if (e.fireCooldown <= 0 && dist < 48) {
            e.fireCooldown = 1.65;
            this.audio.playArcChirp('lock', e.position);
            this.spawnEnemyProjectile(e, targetPos.clone().add(new THREE.Vector3(0, 1.1, 0)), 28, 38, 1.35, false);
          }
        }
        resolveCircleWorldCollision(e.position, 1.65, this.world.colliders, this.world.bounds);
        e.position.y = this.world.getHeightAt(e.position.x, e.position.z);
      } else if (e.kind === 'rival') {
        if (e.shield < e.maxShield && e.fireCooldown > 0.5) {
          e.shield = Math.min(e.maxShield, e.shield + 4 * dt);
          if (e.shieldRing) e.shieldRing.visible = e.shield > 0;
        }
        if (targetPos && targetActor) {
          const horiz = new THREE.Vector3(targetPos.x - e.position.x, 0, targetPos.z - e.position.z);
          const dist = horiz.length();
          e.yaw = Math.atan2(-horiz.x, -horiz.z);
          const strafe = new THREE.Vector3(-horiz.z, 0, horiz.x).normalize();
          const moveDir = dist > 24 ? horiz.normalize() : strafe.multiplyScalar(Math.sin(e.stateTimer * 1.4));
          e.position.addScaledVector(moveDir, 4.4 * dt);

          if (e.fireCooldown <= 0 && dist < 46) {
            e.fireCooldown = 0.72 + Math.random() * 0.45;
            this.audio.playGunshot({ suppressed: false, caliberWeight: 1.0, worldPos: e.position });
            const aimY = targetActor === 'player' ? 1.15 : targetActor.kind === 'wasp' ? 0 : 1.2;
            this.spawnEnemyProjectile(
              e,
              targetPos.clone().add(new THREE.Vector3(0, aimY, 0)),
              19,
              32,
              1.05,
              Boolean(e.friendly)
            );
          }
        } else {
          const tx = e.patrolAnchor.x + Math.sin(e.stateTimer * 0.5) * 8;
          const tz = e.patrolAnchor.z + Math.cos(e.stateTimer * 0.5) * 8;
          e.position.x = THREE.MathUtils.lerp(e.position.x, tx, dt * 0.5);
          e.position.z = THREE.MathUtils.lerp(e.position.z, tz, dt * 0.5);
        }
        resolveCircleWorldCollision(e.position, 0.65, this.world.colliders, this.world.bounds);
        e.position.y = this.world.getHeightAt(e.position.x, e.position.z);
      }

      e.root.position.copy(e.position);
      e.root.rotation.y = e.yaw;
    }
  }

  private spawnEnemyProjectile(
    shooter: EnemyActor,
    aimPoint: THREE.Vector3,
    damage: number,
    pen: number,
    shieldMult: number,
    fromFriendly: boolean
  ): void {
    const start = shooter.position.clone().add(new THREE.Vector3(0, shooter.kind === 'leaper' ? 2.6 : shooter.kind === 'wasp' ? 0 : 1.35, 0));
    const dir = aimPoint.clone().sub(start).normalize();
    dir.x += (Math.random() - 0.5) * 0.075;
    dir.y += (Math.random() - 0.5) * 0.045;
    dir.z += (Math.random() - 0.5) * 0.075;
    dir.normalize();

    const color = fromFriendly ? 0x4ade80 : shooter.kind === 'rival' ? 0xffd166 : 0xff4d4d;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(shooter.kind === 'leaper' ? 0.2 : 0.11, 6, 6),
      new THREE.MeshBasicMaterial({ color })
    );
    mesh.position.copy(start);
    this.scene.add(mesh);

    this.projectiles.push({
      mesh,
      pos: start,
      vel: dir.multiplyScalar(shooter.kind === 'rival' ? 46 : 34),
      damage,
      pen,
      shieldMult,
      sourceName: shooter.name,
      fromFriendly,
      life: 2.4
    });
  }

  private updateProjectiles(dt: number): void {
    if (!this.world) return;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      const step = p.vel.clone().multiplyScalar(dt);
      const next = p.pos.clone().add(step);

      let hitWall = false;
      for (const b of this.world.colliders) {
        if (
          next.x >= b.minX && next.x <= b.maxX &&
          next.y >= b.minY && next.y <= b.maxY &&
          next.z >= b.minZ && next.z <= b.maxZ
        ) {
          hitWall = true;
          this.spawnSparkBurst(next, 0xfbbf24, 4);
          break;
        }
      }

      if (hitWall || p.life <= 0) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      if (!p.fromFriendly && this.dodgeTimer <= 0.12) {
        const playerCenter = this.playerPos.clone().add(new THREE.Vector3(0, 1.05, 0));
        if (next.distanceTo(playerCenter) < 0.78) {
          this.damagePlayer(p.damage, p.pen, p.shieldMult, p.sourceName);
          this.scene.remove(p.mesh);
          this.projectiles.splice(i, 1);
          continue;
        }
      }

      if (p.fromFriendly) {
        let hitArc = false;
        for (const e of this.enemies) {
          if (e.alive && e.kind !== 'rival') {
            const center = e.position.clone().add(new THREE.Vector3(0, e.kind === 'leaper' ? 2.4 : e.kind === 'wasp' ? 0 : 0.6, 0));
            if (next.distanceTo(center) < (e.kind === 'leaper' ? 1.8 : 1.05)) {
              e.hp -= p.damage;
              this.spawnSparkBurst(next, 0x4ade80, 5);
              if (e.hp <= 0) this.killEnemy(e, false);
              hitArc = true;
              break;
            }
          }
        }
        if (hitArc) {
          this.scene.remove(p.mesh);
          this.projectiles.splice(i, 1);
          continue;
        }
      }

      p.pos.copy(next);
      p.mesh.position.copy(next);
    }
  }

  private damagePlayer(rawDmg: number, pen: number, shieldMult: number, source: string): void {
    const res = applyIncomingRaiderHit(this.shield, this.health, this.loadout.armorClass, rawDmg, pen, shieldMult);
    if (res.absorbedByShield) {
      this.audio.playImpact('shield');
      this.callbacks.onDamageFlash('rgba(56, 189, 248, 0.34)');
      navigator.vibrate?.(16);
    } else {
      this.audio.playImpact(res.penetratedArmor ? 'flesh' : 'ricochet');
      this.callbacks.onDamageFlash('rgba(214, 69, 61, 0.42)');
      navigator.vibrate?.([22, 18, 28]);
      if (res.causedStatus) {
        this.callbacks.onToast(`${res.causedStatus} (${res.zone.toUpperCase()}) — USE MEDS!`);
      }
    }
    this.emitHud();
    if (res.killed) {
      this.finishRaid('KIA', `Eliminated by ${source} (${res.zone.toUpperCase()})`);
    }
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3, color: number): void {
    const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.075 });
  }

  private spawnSparkBurst(pos: THREE.Vector3, color: number, count: number): void {
    const geo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(pos);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3((Math.random() - 0.5) * 9, 2 + Math.random() * 6, (Math.random() - 0.5) * 9),
        life: 0.25 + Math.random() * 0.25
      });
    }
  }

  private updateEffects(dt: number, now: number): void {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      this.tracers[i].life -= dt;
      if (this.tracers[i].life <= 0) {
        this.scene.remove(this.tracers[i].line);
        this.tracers[i].line.geometry.dispose();
        this.tracers.splice(i, 1);
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vel.y -= 18 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      }
    }
    if (this.world) {
      const tSec = now * 0.001;
      this.world.skyUniforms.uTime.value = tSec;
      this.world.grassUniforms.uTime.value = tSec;
      this.world.dustPoints.rotation.y += dt * 0.012;

      const podBaseY = this.world.getHeightAt(10, -30) + 1.8;
      this.world.smokePuffs.forEach((puff, idx) => {
        const offset = (puff.userData.smokeOffset as number) || idx * 0.9;
        const phase = (tSec * 0.14 + offset * 0.125) % 1;
        puff.position.y = podBaseY + phase * 13.5;
        puff.position.x = 10 + Math.sin(tSec * 0.8 + idx) * (0.6 + phase * 2.1);
        puff.position.z = -30 + Math.cos(tSec * 0.7 + idx) * (0.6 + phase * 1.7);
        puff.scale.setScalar(0.65 + phase * 1.65);
      });
      this.world.dropPodStrobe.intensity = 10 + Math.abs(Math.sin(tSec * 4.5)) * 18;

      this.world.containers.forEach((c) => {
        if (!c.opened) {
          c.beaconMesh.rotation.y += dt * 2.2;
          c.beaconMesh.position.y = c.position.y + 1.05 + Math.sin(now * 0.004 + c.position.x) * 0.12;
        }
      });
    }
  }

  private finishRaid(outcome: 'EXTRACTED' | 'KIA', causeOfDeath?: string): void {
    this.inRaid = false;
    this.input.setActive(false);

    const extractedLoot = outcome === 'EXTRACTED' ? [...this.raidBackpack] : [];
    const securedLoot = [...this.securePouch];
    const lootValue =
      extractedLoot.reduce((s, i) => s + i.value, 0) +
      securedLoot.reduce((s, i) => s + i.value, 0);
    const xpEarned =
      (outcome === 'EXTRACTED' ? 650 : 180) +
      this.metrics.arcKills * 220 +
      this.metrics.rivalKills * 350 +
      this.metrics.trucesFormed * 280;
    const insurancePayout = outcome === 'KIA' && this.loadout.insured ? 3200 : 0;

    const summary: RaidResultSummary = {
      outcome,
      mapId: 'dam_overlook',
      mode: this.raidMode,
      durationSec: Math.round(this.raidElapsed),
      extractedLoot,
      securedLoot,
      lootValue,
      arcKills: this.metrics.arcKills,
      rivalKills: this.metrics.rivalKills,
      trucesFormed: this.metrics.trucesFormed,
      xpEarned,
      insurancePayout,
      metrics: { ...this.metrics },
      causeOfDeath
    };

    this.callbacks.onRaidFinished(summary);
  }

  private emitHud(): void {
    const rawDeg = ((-this.playerYaw * 180) / Math.PI) % 360;
    const compassDeg = Math.round((rawDeg + 360) % 360);
    const extObj = this.world?.extractions.find((x) => x.id === this.extractZoneId);
    const extractionsInfo: ExtractionBearingInfo[] = (this.world?.extractions ?? []).map((ext) => ({
      id: ext.id,
      shortName: ext.id === 'ext_nw' ? 'ALPHA' : 'BRAVO',
      distM: Math.round(ext.position.distanceTo(this.playerPos)),
      cardinal: bearingCardinal(ext.position.x - this.playerPos.x, ext.position.z - this.playerPos.z)
    }));

    this.callbacks.onHudUpdate({
      inRaid: this.inRaid,
      mode: this.raidMode,
      timeRemainingSec: Math.max(0, Math.round(this.raidDuration - this.raidElapsed)),
      compassDeg,
      extractionsInfo,
      magAmmo: this.magAmmo,
      magCap: this.weaponStats.magCapacity,
      reserveAmmo: this.reserveAmmo,
      reloading: this.reloadTimer > 0,
      adsActive: this.input.state.ads,
      opticId: this.loadout.weapon.optic,
      ammoId: this.loadout.weapon.ammo,
      weaponName: this.weaponStats.name,
      suppressed: this.weaponStats.suppressed,
      shield: { ...this.shield },
      health: {
        ...this.health,
        zones: { ...this.health.zones },
        maxZones: { ...this.health.maxZones }
      },
      meds: { ...this.meds },
      stamina: Math.round(this.stamina),
      raidBackpack: [...this.raidBackpack],
      securePouch: [...this.securePouch],
      arcKills: this.metrics.arcKills,
      rivalKills: this.metrics.rivalKills,
      trucesFormed: this.metrics.trucesFormed,
      nearbyPrompt: this.findNearbyInteractable(),
      extractProgress: this.extractZoneId ? Math.min(1, this.extractTimer / this.extractDuration) : 0,
      extractActiveName: extObj ? extObj.name : null,
      channelingLabel: this.channelAction ? this.channelAction.label : null,
      channelingProgress: this.channelAction ? Math.min(1, this.channelAction.elapsed / this.channelAction.duration) : 0,
      fps: Math.round(this.fpsAccum)
    });
  }

  public dispose(): void {
    cancelAnimationFrame(this.animId);
    window.removeEventListener('resize', this.handleResize);
    this.composer.dispose();
    this.envMap.dispose();
    this.renderer.dispose();
  }
}
