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
  spawnBastionActor,
  spawnCometActor,
  spawnFireflyActor,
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
  CommsCommand,
  ComputedWeaponStats,
  LOOT_TEMPLATES,
  LootItem,
  MedPouch,
  RaiderLoadout,
  RaidEventMetrics,
  RaidMode,
  RaidResultSummary,
  ShieldState,
  WeaponBuild,
  WeatherCondition
} from '../types/game';

interface TracerVisual {
  line: THREE.Line;
  life: number;
}

interface ParticleBurst {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  spin?: number;
  floorBounce?: boolean;
}

interface SkyFlare {
  mesh: THREE.Mesh;
  light: THREE.PointLight;
  pos: THREE.Vector3;
  velY: number;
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
  incendiary?: boolean;
  life: number;
}

export interface ExtractionBearingInfo {
  id: string;
  shortName: string;
  distM: number;
  cardinal: string;
}

export interface BossHudInfo {
  name: string;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  turretsLeft?: number;
}

export interface HudTelemetry {
  inRaid: boolean;
  mode: RaidMode;
  weather: WeatherCondition;
  frostbite: number; // 0..100
  sheltered: boolean;
  shelterName: string | null;
  windGust: number; // 0..1
  activeBoss: BossHudInfo | null;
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
  onOpenCommsWheel?: () => void;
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
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private muzzleLight!: THREE.PointLight;
  private fxLight!: THREE.PointLight;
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
  private raidWeather: WeatherCondition = 'clear';
  private frostbite = 0;
  private sheltered = false;
  private shelterName: string | null = null;
  private windGust = 0;
  private lightningTimer = 9;
  private lightningFlash = 0;
  private thunderPending = -1;
  private cameraShake = 0;
  private barrelHeat = 0;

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
  private flares: SkyFlare[] = [];
  private scorchDecals: THREE.Mesh[] = [];
  private scorchGeo = new THREE.CircleGeometry(1.0, 18);
  private scorchMat = new THREE.MeshBasicMaterial({
    color: '#1b1613',
    transparent: true,
    opacity: 0.68,
    depthWrite: false
  });
  private raycaster = new THREE.Raycaster();

  private raidElapsed = 0;
  private raidDuration = 720;
  private metrics: RaidEventMetrics = {
    arcKills: 0,
    waspRotorsBroken: 0,
    leaperKilled: false,
    bastionKilled: false,
    bastionTurretsBroken: 0,
    rivalKills: 0,
    suppressedKills: 0,
    trucesFormed: 0,
    cratesSearched: 0,
    weather: 'clear'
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
    this.hemiLight = new THREE.HemisphereLight('#96bee0', '#a67d57', 0.96);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#ffe5bc', 2.45);
    this.sunLight.position.set(78, 48, -108);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 250;
    const d = 88;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00045;
    this.scene.add(this.sunLight);

    // Pooled dynamic combat point lights (muzzle flashes & explosions!)
    this.muzzleLight = new THREE.PointLight('#ffaa44', 0, 14);
    this.scene.add(this.muzzleLight);
    this.fxLight = new THREE.PointLight('#ff6a18', 0, 26);
    this.scene.add(this.fxLight);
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
    this.showcaseRig.barrelMat.emissiveIntensity = Math.min(1.8, this.showcaseRig.barrelMat.emissiveIntensity + 0.45);
  }

  public enterHideoutMode(build: WeaponBuild): void {
    this.inRaid = false;
    this.input.setActive(false);
    this.clearRaidScene();
    this.audio.setWeatherAmbience('clear', true);
    this.scene.background = new THREE.Color('#12161b');
    this.scene.fog = new THREE.FogExp2('#12161b', 0.095);
    this.sunLight.color.set('#ffe5bc');
    this.sunLight.intensity = 2.2;
    this.hemiLight.color.set('#96bee0');
    this.hemiLight.groundColor.set('#a67d57');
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
    this.flares.forEach((f) => {
      this.scene.remove(f.mesh);
      this.scene.remove(f.light);
    });
    this.flares = [];
    this.scorchDecals.forEach((d) => this.scene.remove(d));
    this.scorchDecals = [];
    this.muzzleLight.intensity = 0;
    this.fxLight.intensity = 0;
    this.channelAction = null;
    this.extractZoneId = null;
    this.extractTimer = 0;
  }

  public startRaid(
    loadout: RaiderLoadout,
    initialSecurePouch: LootItem[],
    mode: RaidMode,
    weather: WeatherCondition = 'clear'
  ): void {
    this.audio.unlock();
    this.clearRaidScene();
    this.showcaseGroup.visible = false;
    this.scene.background = null;

    this.raidMode = mode;
    this.raidWeather = weather;
    this.frostbite = 0;
    this.sheltered = false;
    this.shelterName = null;
    this.windGust = 0;
    this.lightningTimer = 6 + Math.random() * 6;
    this.lightningFlash = 0;
    this.thunderPending = -1;
    this.cameraShake = 0;
    this.barrelHeat = 0;

    // Weather-adaptive atmosphere, sun color & fog
    if (weather === 'cold_snap') {
      this.scene.fog = new THREE.FogExp2('#bed2e0', 0.0088);
      this.sunLight.color.set('#dceeff');
      this.sunLight.intensity = 1.95;
      this.hemiLight.color.set('#b2d4ec');
      this.hemiLight.groundColor.set('#7c91a3');
    } else if (weather === 'hurricane') {
      this.scene.fog = new THREE.FogExp2('#4b5a68', 0.0145);
      this.sunLight.color.set('#96adc2');
      this.sunLight.intensity = 1.25;
      this.hemiLight.color.set('#556a80');
      this.hemiLight.groundColor.set('#3d3f3c');
    } else {
      this.scene.fog = new THREE.FogExp2('#d5b795', 0.0056);
      this.sunLight.color.set('#ffe5bc');
      this.sunLight.intensity = 2.45;
      this.hemiLight.color.set('#96bee0');
      this.hemiLight.groundColor.set('#a67d57');
    }
    this.audio.setWeatherAmbience(weather, false);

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
      bastionKilled: false,
      bastionTurretsBroken: 0,
      rivalKills: 0,
      suppressedKills: 0,
      trucesFormed: 0,
      cratesSearched: 0,
      weather
    };

    this.world = buildDamOverlookWorld(this.mats, weather);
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
    this.world.spawnPoints.fireflies.forEach((p, i) => {
      const sp = p.clone();
      sp.y = this.world!.getHeightAt(sp.x, sp.z) + 5.2;
      const e = spawnFireflyActor(`firefly_${i}`, sp, this.mats);
      this.enemies.push(e);
      this.scene.add(e.root);
    });
    this.world.spawnPoints.comets.forEach((p, i) => {
      const sp = p.clone();
      sp.y = this.world!.getHeightAt(sp.x, sp.z);
      const e = spawnCometActor(`comet_${i}`, sp, this.mats);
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

    const bastionPos = this.world.spawnPoints.bastion.clone();
    bastionPos.y = this.world.getHeightAt(bastionPos.x, bastionPos.z);
    const bastion = spawnBastionActor('bastion_boss', bastionPos, this.mats);
    bastion.root.userData.turretHp = [125, 125];
    this.enemies.push(bastion);
    this.scene.add(bastion.root);

    const rivalNames = ['STRIDER-04', 'VALKYRIE-7', 'KESTREL-09'];
    this.world.spawnPoints.rivals.forEach((p, i) => {
      const rp = p.clone();
      rp.y = this.world!.getHeightAt(rp.x, rp.z);
      const rival = spawnRivalRaiderActor(`rival_${i}`, rivalNames[i] || `RAIDER-${i}`, rp, mode === 'ceasefire');
      this.enemies.push(rival);
      this.scene.add(rival.root);
    });

    this.inRaid = true;
    this.input.setActive(true);
    const weatherTag =
      weather === 'cold_snap'
        ? 'COLD SNAP (+35% LOOT — USE HEATED SHELTERS!)'
        : weather === 'hurricane'
          ? 'SHROUDED SKY HURRICANE (+50% LOOT — HIGH WIND!)'
          : 'CLEAR GOLDEN SKY';
    this.callbacks.onToast(
      mode === 'ceasefire'
        ? `CEASEFIRE PvE · ${weatherTag}`
        : `DEPLOYED TOPSIDE: ${weatherTag}`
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
    this.triggerCommsCommand('truce');
  }

  public triggerCommsCommand(cmd: CommsCommand): void {
    if (!this.inRaid || !this.world) return;

    if (cmd === 'truce') {
      this.audio.playUiCue('truce');
      this.spawnSkyFlare(this.playerPos.clone().add(new THREE.Vector3(0, 1.8, 0)), 0x4ade80);
      let formed = 0;
      const bossAlive = this.enemies.some((x) => x.alive && (x.kind === 'bastion' || x.kind === 'leaper'));
      for (const e of this.enemies) {
        if (e.alive && e.kind === 'rival' && !e.friendly) {
          const dist = e.position.distanceTo(this.playerPos);
          if (dist < (bossAlive || this.raidWeather !== 'clear' ? 52 : 42)) {
            e.friendly = true;
            this.metrics.trucesFormed += 1;
            formed += 1;
            if (e.statusLight) {
              (e.statusLight.material as THREE.MeshBasicMaterial).color.set('#4ade80');
            }
          }
        }
      }
      if (formed > 0) {
        this.callbacks.onToast(`GREEN FLARE UP — ${formed} RIVAL RAIDER${formed > 1 ? 'S' : ''} ACCEPTED TRUCE!`);
      } else {
        this.callbacks.onToast('BROADCAST: "HOLD FIRE! FRIENDLY RAIDER!" (No hostile Rival in range)');
      }
    } else if (cmd === 'rally_boss') {
      this.audio.playUiCue('truce');
      this.spawnSkyFlare(this.playerPos.clone().add(new THREE.Vector3(0, 1.8, 0)), 0x38bdf8);
      const boss =
        this.enemies.find((x) => x.alive && x.kind === 'bastion') ||
        this.enemies.find((x) => x.alive && x.kind === 'leaper');
      if (!boss) {
        this.callbacks.onToast('RALLY FLARE SENT — No active Bastion/Leaper boss remaining!');
      } else {
        let rallied = 0;
        for (const e of this.enemies) {
          if (e.alive && e.kind === 'rival') {
            if (!e.friendly && e.position.distanceTo(this.playerPos) < 38) {
              e.friendly = true;
              this.metrics.trucesFormed += 1;
              if (e.statusLight) (e.statusLight.material as THREE.MeshBasicMaterial).color.set('#4ade80');
            }
            if (e.friendly) {
              e.patrolAnchor.copy(boss.position);
              rallied += 1;
            }
          }
        }
        this.callbacks.onToast(
          rallied > 0
            ? `BOSS RALLY: ${rallied} Allied Raider${rallied > 1 ? 's' : ''} converging on ${boss.name}!`
            : `BOSS RALLY FLARE LAUNCHED — Form a Truce with a Rival to coordinate!`
        );
      }
    } else if (cmd === 'trade_med') {
      const ally = this.enemies.find(
        (e) => e.alive && e.kind === 'rival' && e.friendly && !e.tradedWithPlayer && e.position.distanceTo(this.playerPos) < 26
      );
      if (!ally) {
        this.callbacks.onToast('TRADE: Move within 26m of an allied Rival Raider who has not traded yet.');
      } else if (this.meds.bandage <= 0 && this.meds.shieldCell <= 0) {
        this.callbacks.onToast('TRADE FAILED: Need at least 1 Bandage or Shield Cell to offer.');
      } else {
        if (this.meds.bandage > 0) this.meds.bandage -= 1;
        else this.meds.shieldCell -= 1;
        ally.tradedWithPlayer = true;
        this.audio.playUiCue('shieldUp');
        const gift = LOOT_TEMPLATES[Math.random() > 0.45 ? 2 : 0];
        this.dropLootCrateAt(
          ally.position.clone().lerp(this.playerPos, 0.5),
          `${ally.name} Trade Cache`,
          [{ ...gift, id: `trade_${Date.now()}` }],
          '#4ade80'
        );
        this.callbacks.onToast(`${ally.name}: "Appreciate the meds — dropped salvage at your feet!"`);
      }
    } else if (cmd === 'warn_arc') {
      this.audio.playUiCue('magCheck');
      this.spawnSkyFlare(this.playerPos.clone().add(new THREE.Vector3(0, 1.8, 0)), 0xf59e0b);
      let alerted = 0;
      for (const e of this.enemies) {
        if (e.alive && e.kind === 'rival' && e.friendly) {
          e.fireCooldown = Math.min(e.fireCooldown, 0.2);
          e.patrolAnchor.copy(this.playerPos);
          alerted += 1;
        }
      }
      this.callbacks.onToast(
        alerted > 0
          ? `AMBER WARNING FLARE — ${alerted} Allied Raider${alerted > 1 ? 's' : ''} moving to cover your flank!`
          : 'AMBER WARNING FLARE LAUNCHED — Scanning sector for ARC threats!'
      );
    }

    this.emitHud();
  }

  private spawnSkyFlare(origin: THREE.Vector3, colorHex: number): void {
    this.audio.playFlareLaunch(origin);
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 10, 8),
      new THREE.MeshBasicMaterial({ color: colorHex })
    );
    mesh.position.copy(origin);
    this.scene.add(mesh);

    const light = new THREE.PointLight(colorHex, 24, 34);
    light.position.copy(origin);
    this.scene.add(light);

    this.flares.push({
      mesh,
      light,
      pos: origin.clone(),
      velY: 16.5,
      life: 6.2
    });
  }

  private dropLootCrateAt(pos: THREE.Vector3, label: string, items: LootItem[], beaconColor: string): void {
    if (!this.world) return;
    const gy = this.world.getHeightAt(pos.x, pos.z);
    const dropPos = new THREE.Vector3(pos.x, gy + 0.35, pos.z);
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 0.9), this.mats.crateMilitary);
    box.position.copy(dropPos);
    this.world.group.add(box);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.1, 0.92), this.mats.crateMilitary);
    lid.position.set(dropPos.x, gy + 0.68, dropPos.z);
    this.world.group.add(lid);
    const beacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18, 0),
      new THREE.MeshBasicMaterial({ color: beaconColor })
    );
    beacon.position.set(dropPos.x, gy + 1.4, dropPos.z);
    this.world.group.add(beacon);

    this.world.containers.push({
      id: `drop_${Date.now()}_${Math.floor(Math.random() * 9999)}`,
      label,
      position: dropPos,
      opened: false,
      lidMesh: lid,
      beaconMesh: beacon,
      items
    });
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
        this.spawnSkyFlare(this.playerPos.clone().add(new THREE.Vector3(0, 2, 0)), 0xff7b29);
        this.callbacks.onToast('ASCENDER TUBE SUMMONED! HOLD PAD FOR 12s — ARCs ALERTED!');
        this.enemies.forEach((e) => {
          if (e.alive && e.kind !== 'rival' && e.position.distanceTo(this.playerPos) < 62) {
            e.patrolAnchor.copy(this.playerPos);
          }
        });
      }
    } else if (nearby.kind === 'truce') {
      if (this.callbacks.onOpenCommsWheel) this.callbacks.onOpenCommsWheel();
      else this.triggerTruceSignal();
    }
  }

  public abortToHideout(): void {
    if (!this.inRaid) return;
    this.finishRaid('KIA', 'Abandoned Topside Sector');
  }

  private findNearbyInteractable(): HudTelemetry['nearbyPrompt'] {
    if (!this.world) return null;
    for (const ext of this.world.extractions) {
      const horizDist = Math.hypot(ext.position.x - this.playerPos.x, ext.position.z - this.playerPos.z);
      if (horizDist <= ext.radius + 1.6) {
        return {
          kind: 'extract',
          id: ext.id,
          label: this.extractZoneId === ext.id ? `HOLDING ${ext.name}...` : `SUMMON ${ext.name}`
        };
      }
    }
    let bestCrate: LootContainer | null = null;
    let bestDist = 4.6;
    for (const c of this.world.containers) {
      const d = Math.hypot(c.position.x - this.playerPos.x, c.position.z - this.playerPos.z);
      if (d < bestDist && (c.items.length > 0 || !c.opened)) {
        bestDist = d;
        bestCrate = c;
      }
    }
    if (bestCrate) {
      return { kind: 'crate', id: bestCrate.id, label: `OPEN ${bestCrate.label}` };
    }
    for (const e of this.enemies) {
      if (e.alive && e.kind === 'rival' && !e.friendly && e.position.distanceTo(this.playerPos) < 28) {
        return { kind: 'truce', id: e.id, label: `COMMS / TRUCE (${e.name})` };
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
      this.showcaseRig.barrelMat.emissiveIntensity = Math.max(
        0,
        this.showcaseRig.barrelMat.emissiveIntensity - dt * 0.65
      );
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

    // Shelter Zone Detection (Substation, Relay Outpost, Thermal Drop-Pod Crater)
    let activeShelter: string | null = null;
    for (const s of this.world.shelterZones) {
      if (
        this.playerPos.x >= s.minX &&
        this.playerPos.x <= s.maxX &&
        this.playerPos.z >= s.minZ &&
        this.playerPos.z <= s.maxZ
      ) {
        activeShelter = s.name;
        break;
      }
    }
    const nextSheltered = activeShelter !== null;
    if (nextSheltered !== this.sheltered) {
      this.sheltered = nextSheltered;
      this.shelterName = activeShelter;
      this.audio.setWeatherAmbience(this.raidWeather, this.sheltered);
      if (this.raidWeather === 'cold_snap' && this.sheltered) {
        this.callbacks.onToast(`WARMING SHELTER: ${activeShelter}`);
      }
    }

    // Dynamic Weather Simulation: Cold Snap Frostbite vs Shrouded Sky Hurricane Gusts & Lightning
    if (this.raidWeather === 'cold_snap') {
      if (this.sheltered) {
        this.frostbite = Math.max(0, this.frostbite - 17 * dt);
      } else {
        this.frostbite = Math.min(100, this.frostbite + 4.2 * dt);
        if (this.frostbite >= 75) {
          this.health.zones.thorax = Math.max(0, this.health.zones.thorax - 2.4 * dt);
          if (this.health.zones.thorax <= 0) {
            this.finishRaid('KIA', 'Hypothermia — Frozen during Cold Snap');
            return;
          }
        }
      }
    } else if (this.raidWeather === 'hurricane') {
      this.windGust = 0.5 + 0.5 * Math.sin(now * 0.00055);
      if (!this.sheltered && this.windGust > 0.72 && this.shield.current > 0) {
        this.shield.current = Math.max(0, this.shield.current - 2.6 * dt);
        this.shield.timeSinceHit = Math.min(this.shield.timeSinceHit, 2.5);
      }
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 7.5 + Math.random() * 7.5;
        this.lightningFlash = 1.0;
        this.thunderPending = 0.25 + Math.random() * 0.35;
      }
      if (this.lightningFlash > 0) {
        this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.6);
        this.world.skyUniforms.uLightning.value = this.lightningFlash;
        this.sunLight.intensity = 1.25 + this.lightningFlash * 4.2;
      } else {
        this.world.skyUniforms.uLightning.value = 0;
        this.sunLight.intensity = 1.25;
      }
      if (this.thunderPending > 0) {
        this.thunderPending -= dt;
        if (this.thunderPending <= 0) {
          this.audio.playThunder();
          this.cameraShake = Math.max(this.cameraShake, 0.09);
        }
      }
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
    this.cameraShake = Math.max(0, this.cameraShake - dt * 1.4);
    this.barrelHeat = Math.max(0, this.barrelHeat - dt * 0.45);
    this.playerRig.weaponRig.barrelMat.emissiveIntensity = this.barrelHeat * 1.65;

    if (st.interactPressed) this.triggerInteract();
    if (st.medPressed) this.triggerQuickMed();
    if (st.magCheckPressed) this.triggerMagCheck();
    if (st.cycleAmmoPressed) this.cycleAmmo();
    if (st.trucePressed) {
      if (this.callbacks.onOpenCommsWheel) this.callbacks.onOpenCommsWheel();
      else this.triggerTruceSignal();
    }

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
      if (this.frostbite > 70) speed *= 0.85;

      moveVec.addScaledVector(forward, st.moveZ).addScaledVector(right, st.moveX);
      const stamRegenMult = this.frostbite > 60 ? 0.5 : 1.0;
      if (moveVec.lengthSq() > 0.001) {
        moveVec.normalize().multiplyScalar(speed * dt);
        if (canSprint) this.stamina = Math.max(0, this.stamina - 18 * dt);
      } else {
        this.stamina = Math.min(100, this.stamina + 20 * stamRegenMult * dt);
      }
      if (!canSprint) this.stamina = Math.min(100, this.stamina + 14 * stamRegenMult * dt);
    }

    // Hurricane crosswind push when outdoors
    if (this.raidWeather === 'hurricane' && !this.sheltered && this.dodgeTimer <= 0) {
      moveVec.x += this.windGust * 1.65 * dt;
      moveVec.z += this.windGust * 0.65 * dt;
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
      moveSpeedNorm * 0.38 + (this.raidWeather === 'hurricane' && !this.sheltered ? 0.42 : 0) + Math.sin(now * 0.013) * 0.055,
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
    const shakeOff =
      this.cameraShake > 0.005
        ? new THREE.Vector3(
            (Math.random() - 0.5) * this.cameraShake,
            (Math.random() - 0.5) * this.cameraShake,
            (Math.random() - 0.5) * this.cameraShake
          )
        : new THREE.Vector3();

    if (st.ads) {
      this.playerRig.root.visible = false;
      this.camera.position.set(this.playerPos.x, this.playerPos.y + eyeH, this.playerPos.z).add(shakeOff);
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
      this.camera.position.add(shakeOff);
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
      if (this.flashTimer <= 0) {
        this.playerRig.weaponRig.flashMesh.visible = false;
        this.muzzleLight.intensity = 0;
      }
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
      const extDist = ext ? Math.hypot(ext.position.x - this.playerPos.x, ext.position.z - this.playerPos.z) : 999;
      if (ext && extDist <= ext.radius + 1.6) {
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
    this.barrelHeat = Math.min(1.0, this.barrelHeat + (this.weaponStats.pellets > 1 ? 0.24 : 0.085));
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

    // Dynamic Muzzle Flash Point Light illuminating surrounding walls & cover!
    this.muzzleLight.position.copy(startPos);
    this.muzzleLight.color.setHex(this.loadout.weapon.ammo === 'emp_ion' ? 0x38bdf8 : 0xffaa44);
    this.muzzleLight.intensity = this.weaponStats.suppressed ? 4.5 : 14;

    // Eject spinning brass / 12-gauge shell casing out the right ejection port!
    if (!ads) {
      const ejectWorld = new THREE.Vector3();
      this.playerRig.weaponRig.ejectPoint.getWorldPosition(ejectWorld);
      this.spawnShellCasing(ejectWorld, this.loadout.weapon.platform === 'kestrel12');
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
          this.spawnSparkBurst(hit.point, 0xd8c9b0, 4);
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
      dmg *= target.kind === 'firefly' ? 2.6 : 2.45;
      marker = 'crit';
      if (playAudio) this.audio.playImpact('crit', point);
      this.spawnSparkBurst(point, 0xf97316, 8);
    } else if (meta.hitZone === 'turret' && target.turretsIntact && target.turretMeshes && meta.partIndex !== undefined) {
      dmg *= 1.45 * st.arcArmorMult;
      marker = 'crit';
      if (target.turretsIntact[meta.partIndex]) {
        const thp = (target.root.userData.turretHp as number[] | undefined) || [125, 125];
        thp[meta.partIndex] -= dmg;
        target.root.userData.turretHp = thp;
        if (playAudio) this.audio.playImpact('crit', point);
        this.spawnSparkBurst(point, 0xffaa33, 6);
        if (thp[meta.partIndex] <= 0) {
          target.turretsIntact[meta.partIndex] = false;
          target.turretMeshes[meta.partIndex].visible = false;
          target.staggerTimer = 1.6;
          this.metrics.bastionTurretsBroken += 1;
          this.audio.playArcChirp('explode', point);
          this.triggerExplosionFx(point, 0xff7a1a, 18, 1.5);
          this.callbacks.onToast('BASTION SHOULDER GATLING TURRET DESTROYED — FIREPOWER REDUCED!');
        }
      }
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
    } else if (meta.hitZone === 'leg' && (target.kind === 'leaper' || target.kind === 'bastion') && target.legsIntact && meta.partIndex !== undefined) {
      dmg *= 1.2 * st.arcArmorMult;
      if (target.legsIntact[meta.partIndex] && Math.random() < 0.35) {
        target.legsIntact[meta.partIndex] = false;
        target.staggerTimer = 1.1;
        this.audio.playImpact('partBreak', point);
        this.callbacks.onToast(`${target.name} LEG CRIPPLED — MOVEMENT IMPAIRED!`);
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
      target.staggerTimer = Math.max(target.staggerTimer, target.kind === 'bastion' ? 0.55 : 0.9);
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
    const blastScale = target.kind === 'bastion' ? 3.8 : target.kind === 'leaper' || target.kind === 'firefly' ? 2.6 : 1.6;
    this.triggerExplosionFx(
      target.position.clone().add(new THREE.Vector3(0, target.kind === 'bastion' ? 2.5 : 1.1, 0)),
      target.kind === 'firefly' ? 0xff4514 : 0xf97316,
      target.kind === 'bastion' ? 34 : 22,
      blastScale
    );

    if (byPlayer && this.weaponStats.suppressed) {
      this.metrics.suppressedKills += 1;
    }

    if (target.kind === 'rival') {
      this.metrics.rivalKills += 1;
      this.callbacks.onToast(`ELIMINATED RIVAL ${target.name} — SALVAGE DROPPED`);
    } else {
      this.metrics.arcKills += 1;
      if (target.kind === 'leaper') this.metrics.leaperKilled = true;
      if (target.kind === 'bastion') this.metrics.bastionKilled = true;
      this.callbacks.onToast(`DESTROYED ${target.name} (+${target.creditBounty.toLocaleString()} CR SALVAGE)`);
    }

    if (this.world) {
      const bonusMult = this.raidWeather === 'hurricane' ? 1.5 : this.raidWeather === 'cold_snap' ? 1.35 : 1.0;
      const scaleVal = (tpl: Omit<LootItem, 'id'>, suffix: string): LootItem => ({
        ...tpl,
        value: Math.round(tpl.value * bonusMult),
        id: `drop_${Date.now()}_${suffix}`
      });
      const bastionCore = LOOT_TEMPLATES.find((t) => t.templateId === 'bastion_reactor') || LOOT_TEMPLATES[1];
      const fireflyCell = LOOT_TEMPLATES.find((t) => t.templateId === 'firefly_fuel_cell') || LOOT_TEMPLATES[7];

      const lootItems: LootItem[] =
        target.kind === 'bastion'
          ? [scaleVal(bastionCore, 'b1'), scaleVal(LOOT_TEMPLATES[5], 'b2'), scaleVal(LOOT_TEMPLATES[4], 'b3')]
          : target.kind === 'leaper'
            ? [scaleVal(LOOT_TEMPLATES[1], 'l1'), scaleVal(LOOT_TEMPLATES[5], 'l2')]
            : target.kind === 'firefly'
              ? [scaleVal(fireflyCell, 'f1'), scaleVal(LOOT_TEMPLATES[0], 'f2')]
              : target.kind === 'comet'
                ? [scaleVal(LOOT_TEMPLATES[7], 'c1'), scaleVal(LOOT_TEMPLATES[0], 'c2')]
                : target.kind === 'rival'
                  ? [scaleVal(LOOT_TEMPLATES[2], 'r1'), scaleVal(LOOT_TEMPLATES[8], 'r2')]
                  : [scaleVal(LOOT_TEMPLATES[0], 'a1')];

      this.dropLootCrateAt(
        target.position,
        `${target.name} Salvage`,
        lootItems,
        target.kind === 'bastion' || target.kind === 'leaper' ? '#ff6a18' : '#38bdf8'
      );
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
        e.root.rotation.z = Math.sin(now * 0.04) * 0.28;
        continue;
      }

      let targetPos: THREE.Vector3 | null = null;
      let targetActor: EnemyActor | 'player' | null = null;
      let bestDist = e.kind === 'bastion' ? 62 : 52;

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
            // Friendly rallied raiders prioritize Bastion/Leaper!
            const priorityDist = e.friendly && (other.kind === 'bastion' || other.kind === 'leaper') ? d * 0.55 : d;
            if (priorityDist < bestDist) {
              bestDist = priorityDist;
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
      } else if (e.kind === 'firefly') {
        const groundY = this.world.getHeightAt(e.position.x, e.position.z);
        const hoverY = groundY + 4.3 + Math.sin(e.stateTimer * 3.1) * 0.45;
        e.position.y = THREE.MathUtils.lerp(e.position.y, hoverY, dt * 3.5);
        e.root.rotation.z = Math.sin(e.stateTimer * 2.5) * 0.14;

        if (targetPos) {
          const horiz = new THREE.Vector3(targetPos.x - e.position.x, 0, targetPos.z - e.position.z);
          const dist = horiz.length();
          e.yaw = Math.atan2(-horiz.x, -horiz.z);
          const dir = dist > 13 ? horiz.normalize() : new THREE.Vector3(-horiz.z, 0, horiz.x).normalize();
          e.position.addScaledVector(dir, 6.2 * dt);

          if (e.fireCooldown <= 0 && dist < 24) {
            e.fireCooldown = 1.45;
            this.audio.playBossWeapon('flame', e.position);
            for (let f = 0; f < 3; f++) {
              this.spawnEnemyProjectile(
                e,
                targetPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.4, 0.9, (Math.random() - 0.5) * 1.4)),
                15,
                28,
                1.25,
                false,
                true
              );
            }
          }
        } else {
          const ox = e.patrolAnchor.x + Math.sin(e.stateTimer * 0.6) * 12;
          const oz = e.patrolAnchor.z + Math.cos(e.stateTimer * 0.6) * 12;
          e.position.x = THREE.MathUtils.lerp(e.position.x, ox, dt * 1.1);
          e.position.z = THREE.MathUtils.lerp(e.position.z, oz, dt * 1.1);
          e.yaw = Math.atan2(-(ox - e.position.x), -(oz - e.position.z));
        }
      } else if (e.kind === 'comet') {
        if (e.chargeTimer && e.chargeTimer > 0) {
          e.chargeTimer -= dt;
          if (e.chargeRing) {
            e.chargeRing.visible = true;
            const prog = 1 - Math.max(0, e.chargeTimer) / 1.35;
            e.chargeRing.scale.setScalar(1 + prog * 5.6);
          }
          if (e.chargeTimer <= 0) {
            if (e.chargeRing) e.chargeRing.visible = false;
            e.fireCooldown = 3.2;
            this.audio.playBossWeapon('seismic', e.position);
            this.triggerExplosionFx(e.position.clone().add(new THREE.Vector3(0, 0.8, 0)), 0xff5a18, 22, 3.2);
            const distToPlayer = Math.hypot(this.playerPos.x - e.position.x, this.playerPos.z - e.position.z);
            if (distToPlayer < 7.6 && this.dodgeTimer <= 0.12) {
              this.damagePlayer(34, 34, 1.45, 'ARC COMET SEISMIC BLAST');
            }
          }
        } else if (targetPos) {
          const horiz = new THREE.Vector3(targetPos.x - e.position.x, 0, targetPos.z - e.position.z);
          const dist = horiz.length();
          e.yaw = Math.atan2(-horiz.x, -horiz.z);
          if (dist > 6.5) {
            const spd = 7.4;
            e.position.addScaledVector(horiz.normalize(), spd * dt);
            if (e.rollMesh) e.rollMesh.rotation.x -= spd * dt * 1.15;
          } else if (e.fireCooldown <= 0) {
            e.chargeTimer = 1.35;
            this.audio.playArcChirp('lock', e.position);
          }
        }
        resolveCircleWorldCollision(e.position, 0.98, this.world.colliders, this.world.bounds);
        e.position.y = this.world.getHeightAt(e.position.x, e.position.z);
      } else if (e.kind === 'bastion') {
        const turretsAlive = (e.turretsIntact?.[0] ? 1 : 0) + (e.turretsIntact?.[1] ? 1 : 0);
        const brokenLegs = e.legsIntact ? e.legsIntact.filter((x) => !x).length : 0;
        const speed = Math.max(1.1, 2.4 - brokenLegs * 0.25);

        e.legGroups?.forEach((lg, idx) => {
          const intact = e.legsIntact?.[idx] ?? true;
          lg.rotation.x = intact ? Math.sin(now * 0.006 + idx * 1.05) * 0.28 : 0.65;
        });
        e.barrelMeshes?.forEach((bm, idx) => {
          if (e.turretsIntact?.[idx]) {
            bm.rotation.z += dt * ((e.burstRemaining || 0) > 0 ? 22 : 4.5);
          }
        });
        e.root.rotation.z = brokenLegs > 0 ? 0.06 * brokenLegs : 0;

        if (targetPos) {
          const horiz = new THREE.Vector3(targetPos.x - e.position.x, 0, targetPos.z - e.position.z);
          const dist = horiz.length();
          e.yaw = Math.atan2(-horiz.x, -horiz.z);
          if (dist > 20) {
            e.position.addScaledVector(horiz.normalize(), speed * dt);
          }
          if (e.fireCooldown <= 0 && dist < 56) {
            if ((e.burstRemaining || 0) > 0) {
              e.burstRemaining = (e.burstRemaining || 1) - 1;
              e.fireCooldown = e.burstRemaining > 0 ? 0.16 : turretsAlive === 2 ? 2.1 : turretsAlive === 1 ? 3.2 : 4.2;
              this.audio.playBossWeapon('gatling', e.position);
              this.spawnEnemyProjectile(
                e,
                targetPos.clone().add(new THREE.Vector3(0, 1.15, 0)),
                turretsAlive > 0 ? 17 : 22,
                42,
                1.2,
                false
              );
            } else {
              e.burstRemaining = turretsAlive === 2 ? 4 : turretsAlive === 1 ? 2 : 1;
              this.audio.playArcChirp('lock', e.position);
              e.fireCooldown = 0.25;
            }
          }
        }
        resolveCircleWorldCollision(e.position, 2.3, this.world.colliders, this.world.bounds);
        e.position.y = this.world.getHeightAt(e.position.x, e.position.z);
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
        e.flareCooldown = Math.max(0, (e.flareCooldown ?? 10) - dt);

        if (targetPos && targetActor) {
          const horiz = new THREE.Vector3(targetPos.x - e.position.x, 0, targetPos.z - e.position.z);
          const dist = horiz.length();
          e.yaw = Math.atan2(-horiz.x, -horiz.z);
          const strafe = new THREE.Vector3(-horiz.z, 0, horiz.x).normalize();
          const moveDir = dist > 24 ? horiz.normalize() : strafe.multiplyScalar(Math.sin(e.stateTimer * 1.4));
          e.position.addScaledVector(moveDir, 4.4 * dt);

          // Autonomous emergent combat sky flares!
          if ((e.flareCooldown ?? 1) <= 0 && dist < 42) {
            e.flareCooldown = 26 + Math.random() * 14;
            this.spawnSkyFlare(e.position.clone().add(new THREE.Vector3(0, 2, 0)), e.friendly ? 0x4ade80 : 0xff3b30);
          }

          if (e.fireCooldown <= 0 && dist < 48) {
            e.fireCooldown = 0.72 + Math.random() * 0.45;
            this.audio.playGunshot({ suppressed: false, caliberWeight: 1.0, worldPos: e.position });
            const aimY =
              targetActor === 'player'
                ? 1.15
                : targetActor.kind === 'wasp' || targetActor.kind === 'firefly'
                  ? 0
                  : targetActor.kind === 'bastion'
                    ? 3.1
                    : 1.2;
            this.spawnEnemyProjectile(
              e,
              targetPos.clone().add(new THREE.Vector3(0, aimY, 0)),
              21,
              34,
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
    fromFriendly: boolean,
    incendiary = false
  ): void {
    const startY =
      shooter.kind === 'bastion'
        ? 3.7
        : shooter.kind === 'leaper'
          ? 2.6
          : shooter.kind === 'wasp' || shooter.kind === 'firefly'
            ? 0
            : 1.35;
    const start = shooter.position.clone().add(new THREE.Vector3(0, startY, 0));
    const dir = aimPoint.clone().sub(start).normalize();
    dir.x += (Math.random() - 0.5) * 0.075;
    dir.y += (Math.random() - 0.5) * 0.045;
    dir.z += (Math.random() - 0.5) * 0.075;
    dir.normalize();

    const color = incendiary
      ? 0xff5a14
      : fromFriendly
        ? 0x4ade80
        : shooter.kind === 'bastion'
          ? 0xff922b
          : shooter.kind === 'rival'
            ? 0xffd166
            : 0xff4d4d;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(incendiary ? 0.24 : shooter.kind === 'leaper' || shooter.kind === 'bastion' ? 0.2 : 0.11, 6, 6),
      new THREE.MeshBasicMaterial({ color })
    );
    mesh.position.copy(start);
    this.scene.add(mesh);

    this.projectiles.push({
      mesh,
      pos: start,
      vel: dir.multiplyScalar(incendiary ? 26 : shooter.kind === 'rival' ? 46 : shooter.kind === 'bastion' ? 42 : 34),
      damage,
      pen,
      shieldMult,
      sourceName: shooter.name,
      fromFriendly,
      incendiary,
      life: incendiary ? 1.15 : 2.4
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
          this.spawnSparkBurst(next, p.incendiary ? 0xff5514 : 0xfbbf24, p.incendiary ? 8 : 4);
          if (p.incendiary) this.stampScorchDecal(next.x, next.z, 1.3);
          break;
        }
      }

      if (hitWall || p.life <= 0) {
        if (p.incendiary && p.life <= 0) {
          this.stampScorchDecal(next.x, next.z, 1.4);
          this.spawnSparkBurst(next, 0xff5514, 6);
        }
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      if (!p.fromFriendly && this.dodgeTimer <= 0.12) {
        const playerCenter = this.playerPos.clone().add(new THREE.Vector3(0, 1.05, 0));
        if (next.distanceTo(playerCenter) < (p.incendiary ? 1.05 : 0.78)) {
          this.damagePlayer(p.damage, p.pen, p.shieldMult, p.sourceName);
          if (p.incendiary) this.spawnSparkBurst(next, 0xff5514, 8);
          this.scene.remove(p.mesh);
          this.projectiles.splice(i, 1);
          continue;
        }
      }

      if (p.fromFriendly) {
        let hitArc = false;
        for (const e of this.enemies) {
          if (e.alive && e.kind !== 'rival') {
            const cy = e.kind === 'bastion' ? 3.0 : e.kind === 'leaper' ? 2.4 : e.kind === 'wasp' || e.kind === 'firefly' ? 0 : 0.7;
            const rad = e.kind === 'bastion' ? 2.4 : e.kind === 'leaper' ? 1.8 : 1.05;
            const center = e.position.clone().add(new THREE.Vector3(0, cy, 0));
            if (next.distanceTo(center) < rad) {
              if (e.shield > 0) {
                e.shield = Math.max(0, e.shield - p.damage);
                if (e.shield <= 0 && e.shieldRing) e.shieldRing.visible = false;
              } else {
                e.hp -= p.damage;
              }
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
    this.cameraShake = Math.max(this.cameraShake, res.absorbedByShield ? 0.06 : 0.14);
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

  private spawnShellCasing(pos: THREE.Vector3, isShotgunShell: boolean): void {
    const geo = new THREE.CylinderGeometry(0.012, 0.012, isShotgunShell ? 0.068 : 0.044, 5);
    const mat = new THREE.MeshStandardMaterial({
      color: isShotgunShell ? '#b91c1c' : '#d4a648',
      roughness: 0.3,
      metalness: isShotgunShell ? 0.25 : 0.88
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(pos);
    this.scene.add(m);
    const right = new THREE.Vector3(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw));
    const vel = right
      .multiplyScalar(1.8 + Math.random() * 0.9)
      .add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 1.5 + Math.random() * 0.6, (Math.random() - 0.5) * 0.6));
    this.particles.push({
      mesh: m,
      vel,
      life: 1.1,
      spin: 18,
      floorBounce: true
    });
  }

  private triggerExplosionFx(pos: THREE.Vector3, color: number, sparks: number, scorchRadius: number): void {
    this.spawnSparkBurst(pos, color, sparks);
    this.fxLight.position.copy(pos);
    this.fxLight.color.setHex(color);
    this.fxLight.intensity = 38;
    this.stampScorchDecal(pos.x, pos.z, scorchRadius);
    const dist = pos.distanceTo(this.playerPos);
    if (dist < 38) {
      this.cameraShake = Math.max(this.cameraShake, Math.min(0.28, (1 - dist / 38) * 0.28));
    }
  }

  private stampScorchDecal(x: number, z: number, radius: number): void {
    if (!this.world) return;
    const gy = this.world.getHeightAt(x, z);
    const decal = new THREE.Mesh(this.scorchGeo, this.scorchMat);
    decal.rotation.x = -Math.PI / 2;
    decal.position.set(x, gy + 0.08, z);
    decal.scale.setScalar(radius);
    this.scene.add(decal);
    this.scorchDecals.push(decal);
    if (this.scorchDecals.length > 28) {
      const oldest = this.scorchDecals.shift();
      if (oldest) this.scene.remove(oldest);
    }
  }

  private updateEffects(dt: number, now: number): void {
    this.fxLight.intensity = Math.max(0, this.fxLight.intensity - dt * 95);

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
      if (p.spin) {
        p.mesh.rotation.x += p.spin * dt;
        p.mesh.rotation.z += p.spin * 0.7 * dt;
      }
      if (p.floorBounce && this.world) {
        const floorY = this.world.getHeightAt(p.mesh.position.x, p.mesh.position.z) + 0.05;
        if (p.mesh.position.y < floorY) {
          p.mesh.position.y = floorY;
          p.vel.y = Math.abs(p.vel.y) * 0.35;
          p.vel.x *= 0.55;
          p.vel.z *= 0.55;
        }
      }
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      }
    }

    // Rising glowing sky flares
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const f = this.flares[i];
      f.life -= dt;
      f.velY = Math.max(-1.2, f.velY - 4.2 * dt);
      f.pos.y += f.velY * dt;
      f.mesh.position.copy(f.pos);
      f.light.position.copy(f.pos);
      f.light.intensity = Math.max(0, Math.min(24, f.life * 8));
      if (f.life <= 0) {
        this.scene.remove(f.mesh);
        this.scene.remove(f.light);
        this.flares.splice(i, 1);
      }
    }

    if (this.world) {
      const tSec = now * 0.001;
      this.world.skyUniforms.uTime.value = tSec;
      this.world.grassUniforms.uTime.value = tSec * (this.raidWeather === 'hurricane' ? 2.6 : 1.0);
      this.world.dustPoints.rotation.y += dt * 0.012;

      // Animate Cold Snap snow & Hurricane driving rain/debris around the player!
      if (this.world.weatherPoints) {
        const attr = this.world.weatherPoints.geometry.attributes.position as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        const isHurricane = this.raidWeather === 'hurricane';
        const fallSpeed = isHurricane ? 26 : 4.2;
        const driftX = isHurricane ? 18 : 2.1;
        const driftZ = isHurricane ? 7 : 1.1;
        for (let i = 0; i < arr.length; i += 3) {
          arr[i] += driftX * dt;
          arr[i + 1] -= fallSpeed * dt;
          arr[i + 2] += driftZ * dt;
          if (arr[i + 1] < -2) {
            arr[i] = this.playerPos.x + (Math.random() - 0.5) * 95;
            arr[i + 1] = 24 + Math.random() * 6;
            arr[i + 2] = this.playerPos.z + (Math.random() - 0.5) * 95;
          }
        }
        attr.needsUpdate = true;
      }

      // Flicker shelter warming fire-barrel lights
      this.world.brazierLights.forEach((bl, idx) => {
        const base = this.raidWeather === 'cold_snap' ? 20 : 12;
        bl.intensity = base + Math.sin(tSec * 11 + idx * 2.1) * 3.5;
      });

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
    const weatherXpMult = this.raidWeather === 'hurricane' ? 1.4 : this.raidWeather === 'cold_snap' ? 1.25 : 1.0;
    const xpEarned = Math.round(
      ((outcome === 'EXTRACTED' ? 650 : 180) +
        this.metrics.arcKills * 220 +
        (this.metrics.bastionKilled ? 950 : 0) +
        this.metrics.rivalKills * 350 +
        this.metrics.trucesFormed * 280) *
        weatherXpMult
    );
    const insurancePayout = outcome === 'KIA' && this.loadout.insured ? 3200 : 0;

    const summary: RaidResultSummary = {
      outcome,
      mapId: 'dam_overlook',
      mode: this.raidMode,
      weather: this.raidWeather,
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

    // Detect nearest active Apex Boss (Bastion or Leaper) within 56m for live Boss Bar!
    let activeBoss: BossHudInfo | null = null;
    let bestBossDist = 56;
    for (const e of this.enemies) {
      if (e.alive && (e.kind === 'bastion' || e.kind === 'leaper')) {
        const d = e.position.distanceTo(this.playerPos);
        if (d < bestBossDist) {
          bestBossDist = d;
          activeBoss = {
            name: e.name,
            hp: Math.max(0, Math.round(e.hp)),
            maxHp: e.maxHp,
            shield: Math.max(0, Math.round(e.shield)),
            maxShield: e.maxShield,
            turretsLeft:
              e.kind === 'bastion' && e.turretsIntact
                ? (e.turretsIntact[0] ? 1 : 0) + (e.turretsIntact[1] ? 1 : 0)
                : undefined
          };
        }
      }
    }

    this.callbacks.onHudUpdate({
      inRaid: this.inRaid,
      mode: this.raidMode,
      weather: this.raidWeather,
      frostbite: Math.round(this.frostbite),
      sheltered: this.sheltered,
      shelterName: this.shelterName,
      windGust: this.windGust,
      activeBoss,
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
