import * as THREE from 'three';
import { Arena } from '../ai/arena';
import { Feet, PULL } from '../world/fall';
import { findVault, onVault, Vault } from './vault';
import { SUN_DIR, weatherUniforms } from '../world/materials';
import { angleBetween, Foe, rnd, turnTo } from '../ai/foe';
import { AMMO_SPECS, computeWeaponStats, fits, GUNS, GunSpec } from '../combat/ballistics';
import { AimAssist } from '../combat/aimAssist';
import { Arms } from '../combat/arms';
import { Perks, perksOf } from '../combat/perks';
import { Damage, HitResult, Target, Team } from '../combat/targets';
import { buzz, options, T } from '../config/tuning';
import { Gun, GunRack } from '../entities/guns';
import { yourLook } from '../entities/look';
import { Person } from '../entities/people';
import { Shape } from '../entities/robots';
import { wornOf } from '../entities/worn';
import { jet, vent } from '../fx/arsenal';
import { toot } from '../fx/oddities';
import { AmmoId, ComputedWeaponStats, MedPouch, LifterLoadout, WeaponBuild } from '../types/game';
import { BLOCKS_EYES } from '../world/solids';

/** What the thumbs ask for in one frame. */
export interface Controls {
  /** -1..1, right and forward. */
  moveX: number;
  moveY: number;
  /** Radians, right and up. */
  lookX: number;
  lookY: number;
  fire: boolean;
  aim: boolean;
  sprint: boolean;
  /** Going straight ahead for a moment is enough to sprint. */
  eager: boolean;
  /** Down or up again. */
  crouch: boolean;
  /** Down for as long as this is true; null when `crouch` says it. */
  low: boolean | null;
  roll: boolean;
  reload: boolean;
  heal: boolean;
  /** A medicine that was asked for by name. */
  med: MedId | null;
  use: boolean;
  talk: boolean;
  /** The other gun. */
  swap: boolean;
  /**
   * Something to throw: true while it is held ready, at least for one step; false when it is let go and flies.
   * Null puts it away again: the bag is open, or the game has lost the player.
   */
  toss: boolean | null;
  /** Hits with what hangs at the belt, again and again while it is held. */
  hit: boolean;
  /** A mouse looks about: it needs less help than thumbs. */
  mouse: boolean;
}

export const noControls = (): Controls => ({
  moveX: 0,
  moveY: 0,
  lookX: 0,
  lookY: 0,
  fire: false,
  aim: false,
  sprint: false,
  eager: false,
  crouch: false,
  low: null,
  roll: false,
  reload: false,
  heal: false,
  med: null,
  use: false,
  talk: false,
  swap: false,
  hit: false,
  toss: false,
  mouse: false
});

/** Something that takes a moment and shows a bar: healing, pulling a lever. */
export interface Task {
  label: string;
  left: number;
  long: number;
  done: () => void;
  /** Moving further than this ends it. */
  leash?: number;
  from: THREE.Vector3;
}

export type MedId = keyof MedPouch;
export const MED_INFO: Record<MedId, { label: string; long: number }> = {
  tourniquet: { label: 'Tourniquet', long: 1.5 },
  bandage: { label: 'Bandage', long: 1.4 },
  splint: { label: 'Splint', long: 1.8 },
  shieldCell: { label: 'Shield cell', long: 1.6 },
  medkit: { label: 'Medkit', long: 2.3 }
};

const SHIELD = { 1: 60, 2: 90, 3: 125 } as const;

const ROLL = 0.62;
/** Slipping on something: seconds until he is up again, how much of that he slides, and how fast that begins. */
const SLIP = { long: 0.95, slides: 0.62, speed: 8.5 };
/** The strongest zoom that still shows the player's own shoulder. */
const OVER = 2;
/** Radians between two shots that leave side by side. */
const FAN = 0.0225;
/** A landing faster than this hurts: about three and a half metres down. */
const HARD = 12.4;
/** Metres down from which that happens. */
const SHEER = HARD ** 2 / (2 * PULL);

/** How much more light eyes let in between high walls that keep the sun out. */
const SHADED = 0.55;

const v0 = new THREE.Vector3();
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const eye = new THREE.Vector3();
const fwd = new THREE.Vector3();
const right = new THREE.Vector3();
const nudge = new THREE.Vector2();
const nozzle = new THREE.Vector3();

/** The player: moves, looks, shoots, gets hurt. The camera belongs to it too. */
export class Player implements Target {
  public readonly id = 1;
  public readonly team: Team = 'player';
  public readonly name = 'You';
  public alive = true;
  public readonly pos = new THREE.Vector3();
  public readonly vel = new THREE.Vector3();
  public readonly reach = 1.25;
  public readonly person: Person;
  public stats: ComputedWeaponStats;
  public readonly assist: AimAssist;

  public hp = 100;
  public readonly maxHp = 100;
  public shield: number;
  public readonly maxShield: number;
  /** 0 none, 1 light, 2 heavy. */
  public bleed = 0;
  private bleedFor = 0;
  public leg = false;
  public burn = 0;
  public meds: MedPouch;
  public stamina = 100;
  public mag: number;
  public reserve: number;
  /** 0..1: how fast the barrels turn, on a gun that has to spin up. */
  public spun = 0;

  public yaw = 0;
  public pitch = -0.04;
  /** 0 = from the hip, 1 = aiming. */
  public aimK = 0;
  /** How much nearer things look now than without aiming. */
  private zoom = 1;
  public crouched = false;
  public task: Task | null = null;
  /** Makes it harder to see: smaller is better hidden. */
  public cover = 1;
  public hidden = false;
  /** Has only just arrived: nobody sees or hears it yet. */
  public unnoticed = false;
  /** Seconds since the last hit, the last shot. */
  public calm = 99;
  public quiet = 99;
  /** Nothing can hurt for this many seconds. */
  public safe = 0;
  /** Stands at an edge and does not go over it. */
  public brink = false;
  /** Machines take the player for one of theirs. */
  public masked = false;
  public deadFor = 0;
  public killer = '';
  public spread = 0;
  public scoped = false;
  public frozen = false;
  /** The hands are busy with something that is thrown: no shooting, no sights, no running. */
  public armful = false;
  /** One gun goes on the back and the other one comes off it: no shooting, no sights. */
  public changing = false;
  /** Set while standing in the lift: the cabin carries the player. */
  public car: THREE.Object3D | null = null;
  public readonly carAt = new THREE.Vector3(0, 0, 0.55);
  /** And from where one looks: in a cabin from the bench, over the shoulder, through the door. */
  public readonly carEye = new THREE.Vector3(-0.62, 1.78, -1.02);
  /** Where hits came from: angle on the screen and age. */
  public hits: { from: THREE.Vector3; age: number; hard: number }[] = [];

  /** Told by the raid. */
  public onShot: ((dir: THREE.Vector3, from: THREE.Vector3, muzzle: THREE.Vector3) => void) | null = null;
  /** After everything of one shot has left the gun. */
  public onFired: ((dir: THREE.Vector3, muzzle: THREE.Vector3) => void) | null = null;
  public onHurt: ((d: Damage, dealt: number, shield: boolean) => void) | null = null;
  public onDeath: ((by: Target | null, how: string) => void) | null = null;
  public onEmpty: (() => void) | null = null;
  /** True when a shot costs no ammunition. */
  public onSpend: (() => boolean) | null = null;
  /** The hands begin to load the gun; and so many rounds have gone in. */
  public onLoading: (() => void) | null = null;
  public onLoaded: ((n: number) => void) | null = null;
  /** There is another gun in the hands. */
  public onArm: (() => void) | null = null;
  /** The shield has gone out. */
  public onBroke: (() => void) | null = null;
  /** Came down at this many metres per second. True when it was something soft: that does not hurt. */
  public onLanded: ((speed: number) => boolean) | null = null;
  /** This would be the end. True when something has kept it from happening. */
  public onDoom: (() => boolean) | null = null;

  private body = 0;
  private crouch = 0;
  private roll = 0;
  private rollDir = new THREE.Vector3();
  private rollWait = 0;
  private breath = 0;
  private fireWait = 0;
  private bloom = 0;
  private wasAim = false;
  private aimedFor = 0;
  private reloading = 0;
  private reloadStep = 0;
  private kick = new THREE.Vector2();
  private kickSpeed = new THREE.Vector2();
  private climb = 0;
  private back = 2.7;
  private side = 0.6;
  private eyeY = 0;
  private steps = 0;
  private shakeTime = 0;
  private heart = 0;
  private fast = 0;
  private flash = 0;
  private lightWait = 0;
  /** How far the eyes have got used to the dark: 1 in the sun, more in a narrow street, most in a dark room. */
  public eyes = 1;
  /** In one of the great houses. */
  public indoors = false;
  private eyesGoal = 1;
  private triggered = false;
  private emptyFor = 0;
  /** Seconds that the kettle goes on blowing. */
  private steam = 0;
  /** What kind of gun it is, before parts. */
  private gun: GunSpec;
  /** All the guns that are along. */
  public readonly arms: Arms;
  /** What helmet, vest and backpack do. */
  public perks: Perks;

  constructor(
    public readonly arena: Arena,
    rack: GunRack,
    public readonly loadout: LifterLoadout,
    /** Whose clothes these are. */
    outfit?: string,
    /** What the lifter has eaten, and who watches over them from home. */
    public readonly boons: Partial<Perks>[] = []
  ) {
    this.perks = perksOf(loadout, boons);
    this.person = new Person({ ...yourLook(loadout.armorClass, outfit), worn: wornOf(loadout) }, true);
    this.stats = this.weigh();
    this.gun = GUNS[loadout.weapon.platform];
    this.person.hold(rack.assemble(loadout.weapon, this.person.light));
    this.maxShield = this.shield = SHIELD[loadout.shieldTier];
    this.meds = { ...loadout.meds };
    this.mag = this.stats.magCapacity;
    this.reserve = this.stats.spare;
    this.assist = new AimAssist(arena);
    this.assist.picky = loadout.weapon.platform === 'bellringer';
    this.arms = new Arms(this, rack);
    arena.scene.add(this.person.root);
  }

  // ------------------------------------------------------------------ being a target

  public center(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.pos).setY(this.pos.y + 1.1 - 0.42 * this.crouch - (this.roll > 0 ? 0.4 : 0));
  }

  public aimAt(out: THREE.Vector3): THREE.Vector3 {
    return this.center(out);
  }

  public shapes(): Shape[] {
    return this.person.shapes();
  }

  /** Enemies push forward while this is true. */
  public get busy(): boolean {
    return this.reloading > 0 || this.task !== null;
  }

  public get rolling(): boolean {
    return this.roll > 0;
  }

  public get isReloading(): boolean {
    return this.reloading > 0;
  }

  public get reloadShare(): number {
    return this.reloading > 0 ? 1 - this.reloading / this.stats.reloadSec : 0;
  }

  /** The valley hits harder the better known you are. */
  public threat = 1;
  /** How well one is seen behind whatever one is hiding in: 1 = there is nothing. */
  public screen = 1;

  public hurt(d: Damage): HitResult {
    const P = this.perks;
    let a = d.amount * this.threat * ((d.from as Partial<Foe> | null)?.might ?? 1) * P.hit * (d.kind === 'blast' ? P.blast : d.kind === 'fire' ? P.fire : 1);
    if (!this.alive || this.car || this.frozen || this.safe > 0 || a <= 0) return { dealt: 0, feel: 'none', killed: false };
    if (this.roll > 0) {
      const t = 1 - this.roll / ROLL;
      if (t > 0.08 && t < 0.7) a *= 0.2;
    }
    this.calm = 0;
    let dealt = 0;
    let feel: HitResult['feel'] = 'flesh';
    if (this.shield > 0 && d.kind !== 'fire') {
      const s = Math.min(this.shield, a * d.shield);
      this.shield -= s;
      dealt += s;
      a -= s / d.shield;
      feel = 'shield';
      if (this.shield <= 0) {
        this.arena.sound.play('shieldbreak', null, 0.9);
        this.arena.fx.shatter(this.center(v0), 0.8);
        buzz([30, 30, 60]);
        this.onBroke?.();
        // The shield still softens the hit that breaks it.
        a *= 0.3;
      } else this.arena.sound.play('shieldhurt', null, 0.55);
    }
    if (a > 0.05) {
      const plate = P.plate * (d.pen >= 45 ? 0.5 : 1);
      a *= 1 - plate;
      const before = this.hp;
      this.hp -= a;
      // One hit alone never kills somebody in good health.
      if (this.hp <= 0 && before > 45) this.hp = 4;
      dealt += a;
      feel = 'flesh';
      if (d.kind === 'fire') this.burn = Math.max(this.burn, 1.6);
      else {
        this.arena.sound.play('hurt', null, Math.min(1, 0.4 + a * 0.02));
        if (a > 7 && Math.random() < 0.17) this.bleed = Math.max(this.bleed, a > 24 && Math.random() < 0.4 ? 2 : 1);
        if ((d.zone === 'leg' && a > 9 && Math.random() < 0.3) || (a > 26 && Math.random() < 0.22)) this.leg = true;
      }
    }
    this.person.hit(d.dir, Math.min(1.1, 0.25 + dealt * 0.018));
    if (d.kind !== 'fire') {
      const push = Math.min(1, dealt / 30);
      this.kickSpeed.x += rnd(-1, 1) * push * 1.6;
      this.kickSpeed.y += push * 1.3;
      this.hits.push({ from: d.from ? d.from.pos.clone() : d.point.clone().sub(d.dir), age: 0, hard: Math.min(1, 0.35 + dealt / 40) });
      if (this.hits.length > 6) this.hits.shift();
      buzz(Math.round(18 + 40 * push));
    }
    // Pain breaks off what the hands are doing, a scratch does not.
    if (this.task && dealt > 14) this.stopTask();
    this.onHurt?.(d, dealt, feel === 'shield');
    if (this.hp <= 0 && !this.onDoom?.()) {
      this.die(d.from, d.from?.name ?? 'the valley');
      return { dealt, feel, killed: true };
    }
    return { dealt, feel, killed: false };
  }

  public die(by: Target | null, how: string): void {
    if (!this.alive) return;
    this.alive = false;
    this.hp = 0;
    this.killer = how;
    this.stopTask();
    this.reloading = 0;
    this.person.reload = -1;
    this.person.act_('death', undefined, true);
    this.person.aiming = false;
    buzz([80, 40, 160]);
    this.onDeath?.(by, how);
  }

  // ------------------------------------------------------------------ medicine

  /** What would help most right now. */
  public nextMed(): MedId | null {
    const m = this.meds;
    if (this.bleed === 2 && m.tourniquet) return 'tourniquet';
    if (this.bleed && m.bandage) return 'bandage';
    if (this.hp < 50 && m.medkit) return 'medkit';
    if (this.shield < this.maxShield * 0.4 && m.shieldCell) return 'shieldCell';
    if (this.leg && m.splint) return 'splint';
    if (this.bleed && m.tourniquet) return 'tourniquet';
    if ((this.bleed || this.hp < 72) && m.medkit) return 'medkit';
    if (this.hp < 82 && m.bandage) return 'bandage';
    if (this.shield < this.maxShield - 25 && m.shieldCell) return 'shieldCell';
    return null;
  }

  private heal(): void {
    if (this.task) {
      this.stopTask();
      return;
    }
    const id = this.nextMed();
    if (id) this.use(id);
  }

  /** Is there anything this would mend? */
  public helps(id: MedId): boolean {
    if (id === 'shieldCell') return this.shield < this.maxShield;
    if (id === 'splint') return this.leg;
    if (id === 'tourniquet') return this.bleed > 0;
    return this.bleed > 0 || this.hp < this.maxHp;
  }

  public use(id: MedId): void {
    if (this.task || this.changing || !this.meds[id]) return;
    const info = MED_INFO[id];
    const long = info.long * this.perks.treat;
    const good = this.perks.cure;
    this.cancelReload();
    this.arena.sound.play('heal', null, 0.7);
    this.start(info.label, long, () => {
      this.meds[id]--;
      if (id === 'tourniquet') this.bleed = 0;
      else if (id === 'bandage') {
        this.bleed = this.bleed === 2 ? 1 : 0;
        this.hp = Math.min(this.maxHp, this.hp + 14 * good);
      } else if (id === 'splint') this.leg = false;
      else if (id === 'shieldCell') this.shield = Math.min(this.maxShield, this.shield + 60 * good);
      else {
        this.hp = Math.min(this.maxHp, this.hp + 60 * good);
        this.bleed = 0;
      }
      this.arena.sound.play(id === 'shieldCell' ? 'shieldup' : 'healed', null, 0.8);
      buzz(20);
    });
    this.person.gesture('heal', long);
  }

  public start(label: string, long: number, done: () => void, leash?: number): void {
    this.task = { label, left: long, long, done, leash, from: this.pos.clone() };
  }

  public stopTask(): void {
    if (!this.task) return;
    this.task = null;
    this.person.endGesture();
  }

  // ------------------------------------------------------------------ gun

  /** Has this gun in the hands from now on, with so many rounds in it and beside it. */
  public arm(g: Gun, mag: number, reserve: number): void {
    this.cancelReload();
    this.loadout.weapon = g.build;
    this.gun = GUNS[g.build.platform];
    this.stats = this.weigh();
    this.person.hold(g);
    this.mag = mag;
    this.reserve = reserve;
    this.spun = this.bloom = this.emptyFor = this.fireWait = 0;
    this.assist.picky = g.build.platform === 'bellringer';
    this.onArm?.();
  }

  public reload(): void {
    if (this.changing || this.reloading > 0 || this.reserve <= 0 || this.mag >= this.stats.magCapacity || !this.alive || this.roll > 0) return;
    this.stopTask();
    this.reloading = this.stats.reloadSec;
    this.reloadStep = 0;
    this.onLoading?.();
  }

  public cancelReload(): void {
    this.reloading = 0;
    this.person.reload = -1;
  }

  public setAmmo(id: AmmoId): void {
    if (!fits(this.loadout.weapon.platform, 'ammo')) return;
    this.loadout.weapon.ammo = id;
    this.stats = this.weigh();
  }

  /** A gun's numbers in these hands, with this vest. */
  public weigh(build: WeaponBuild = this.loadout.weapon): ComputedWeaponStats {
    const st = computeWeaponStats(build);
    return { ...st, spare: Math.round(st.spare * this.perks.spare), reloadSec: st.reloadSec * this.perks.reload };
  }

  private tickReload(dt: number): void {
    if (this.reloading <= 0) return;
    const S = this.arena.sound;
    this.reloading -= dt;
    const t = 1 - this.reloading / this.stats.reloadSec;
    this.person.reload = t;
    if (this.reloadStep === 0 && t > 0.14) {
      this.reloadStep = 1;
      S.play('magout', null, 0.6);
    } else if (this.reloadStep === 1 && t > 0.55) {
      this.reloadStep = 2;
      S.play('magin', null, 0.7);
      buzz(12);
    } else if (this.reloadStep === 2 && t > 0.84) {
      this.reloadStep = 3;
      S.play('rack', null, 0.65);
    }
    if (this.reloading <= 0) {
      const need = Math.min(this.stats.magCapacity - this.mag, this.reserve);
      this.mag += need;
      this.reserve -= need;
      this.cancelReload();
      this.onLoaded?.(need);
    }
  }

  private shoot(dt: number, c: Controls): boolean {
    this.fireWait -= dt;
    this.bloom = Math.max(0, this.bloom - dt * (1.6 + this.bloom * 2.4));
    const g = this.gun;
    const near = this.assist.focus && this.assist.focus.pos.distanceTo(this.pos) < g.auto * (this.stats.adsZoom > 3 ? 2 : 1);
    const auto = options.autoFire && !!near && this.assist.auto();
    const free = !this.task && !this.armful && !this.changing && this.roll <= 0;
    const want = (c.fire || auto) && free;
    if (g.spinUp) {
      // Aiming keeps the barrels turning, so that they are ready. A lamp only glows until the trigger is pulled.
      const turn = (want || (c.aim && free)) && this.mag > 0 && this.reloading <= 0;
      if (turn && this.spun <= 0 && g.up) this.arena.sound.play(g.up, null, 0.6);
      const goal = !turn ? 0 : g.fires === 'beam' && !want ? 0.5 : 1;
      this.spun = this.spun < goal ? Math.min(goal, this.spun + dt / g.spinUp) : Math.max(goal, this.spun - dt / 0.8);
    }
    if (this.mag <= 0 && this.reserve > 0 && this.reloading <= 0 && free) {
      // The hands know what to do with an empty gun.
      this.emptyFor += dt;
      if (this.emptyFor > 0.22) this.reload();
    } else this.emptyFor = 0;
    if (!want) {
      this.triggered = false;
      if (this.fireWait < 0) this.fireWait = 0;
      return false;
    }
    if (this.reloading > 0) return false;
    if (this.mag <= 0) {
      if (!this.triggered) {
        this.triggered = true;
        this.arena.sound.play('empty', null, 0.8);
        if (this.reserve <= 0) this.onEmpty?.();
      }
      return false;
    }
    // Raise the gun first when the body looks elsewhere.
    this.quiet = 0;
    if (Math.abs(angleBetween(this.body, this.yaw + Math.PI)) > 0.7) return true;
    if (g.spinUp && this.spun < 1) {
      this.fireWait = Math.max(0, this.fireWait);
      return true;
    }
    const st = this.stats;
    let shots = 0;
    while (this.fireWait <= 0 && this.mag > 0 && shots < 3) {
      this.fireWait += st.fireInterval;
      shots++;
      const both = Math.min(g.volley ?? 1, this.mag);
      if (!this.onSpend?.()) this.mag -= both;
      this.oneShot(both / (g.volley ?? 1));
      if (g.fires === 'beam') this.spun = 0;
    }
    this.triggered = true;
    return true;
  }

  /** `share` is less than 1 when not every barrel is loaded. */
  private oneShot(share: number): void {
    const A = this.arena;
    const st = this.stats;
    this.person.muzzle(v2);
    this.aimRay(eye, fwd);
    const pellets = Math.max(1, Math.round(st.pellets * share));
    // Some barrels make several shots of one, side by side.
    const split = st.pellets / (this.gun.pellets * (this.gun.volley ?? 1));
    for (let i = 0; i < pellets; i++) {
      v1.copy(fwd);
      const s = this.spread;
      const r = s * Math.sqrt(Math.random());
      const a = Math.random() * 6.283;
      right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      v0.crossVectors(right, fwd);
      if (this.gun.pellets === 1 || this.assist.bends) this.assist.bend(eye, v1, this.aimK > 0.5);
      v1.addScaledVector(right, Math.cos(a) * r + ((i % split) - (split - 1) / 2) * FAN).addScaledVector(v0, Math.sin(a) * r).normalize();
      this.onShot?.(v1, eye, v2);
    }
    this.onFired?.(v0.copy(fwd), v2);
    const k = st.recoilKick * T.recoil.v * (this.crouched ? 0.82 : 1);
    this.kickSpeed.y += k * (2.1 - 0.5 * this.aimK);
    this.kickSpeed.x += rnd(-1, 1) * k * 0.75;
    this.climb = Math.min(0.09, this.climb + k * 0.0042);
    this.pitch = Math.min(1.35, this.pitch + k * 0.0042);
    this.yaw += rnd(-1, 1) * k * 0.0016;
    this.bloom = Math.min(1.6, this.bloom + 0.2 * Math.sqrt(k));
    this.flash = this.gun.soft ? 0 : { bullet: 1, blade: 1, canister: 1, arc: 0.3, dart: 0, flame: 0.25, beam: 1 }[this.gun.fires];
    this.person.recoil(0.6 + 0.4 * k);
    // What is not a bullet looks different: see Arsenal.fired.
    if (this.gun.soft) A.fx.put(v2, null, { life: 0.18, size: 0.07, grow: 0.9, color: '#dfffb0', alpha: 0.4 });
    else if (this.gun.fires === 'bullet') {
      const power = st.suppressed ? 0.6 : 0.85 + Math.min(2.2, st.recoilKick) * 0.2;
      // Over the sights the flash is close to the eye: smaller, so that it does not hide the target.
      A.fx.muzzle(v2, fwd, power, st.suppressed, power * (1 - 0.45 * this.aimK));
    }
    if (this.gun.fires === 'bullet' && !this.gun.volley && !this.gun.caseless) A.fx.shell(this.person.ejector(v0), v1.set(Math.cos(this.yaw) * rnd(1.8, 2.6) + this.vel.x, rnd(1.4, 2.2), -Math.sin(this.yaw) * rnd(1.8, 2.6) + this.vel.z), this.gun.pellets > 1);
    // Flames are one long sound: see Stoker.
    if (this.gun.fires !== 'flame') A.sound.shot(this.loadout.weapon.platform, st.suppressed);
    A.noise(this.pos, st.noiseRadius, this, st.suppressed ? 'quiet' : 'shot');
    buzz(st.fireInterval < 0.12 ? 7 : 16);
  }

  /** Where shots start and go: from the camera through the middle of the screen, past the player's own back. */
  public aimRay(from: THREE.Vector3, dir: THREE.Vector3): void {
    const cp = Math.cos(this.pitch);
    dir.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
    from.copy(this.camAt);
    this.person.head(v3);
    const ahead = Math.max(0, v3.sub(from).dot(dir));
    from.addScaledVector(dir, ahead);
  }
  private camAt = new THREE.Vector3();

  // ------------------------------------------------------------------ every frame

  public update(dt: number, c: Controls, camera: THREE.PerspectiveCamera): void {
    const p = this.person;
    this.calm += dt;
    this.quiet += dt;
    this.safe = Math.max(0, this.safe - dt);
    this.flash = Math.max(0, this.flash - dt * 18);
    // Only a hint: the light of the shot itself comes from Effects.blink. More of this makes a pale ghost of the player.
    p.light.uFlash.value.setRGB(1, 0.66, 0.34).multiplyScalar(this.flash * (this.stats.suppressed ? 0.02 : 0.07));
    for (const h of this.hits) h.age += dt;
    this.hits = this.hits.filter((h) => h.age < 1.4);
    this.arms.update(dt);
    if (this.alive && !this.car && !this.frozen) this.live(dt, c);
    else if (!this.alive) {
      this.deadFor += dt;
      this.vel.multiplyScalar(Math.exp(-6 * dt));
      this.aimK += (0 - this.aimK) * (1 - Math.exp(-10 * dt));
      p.speed = 0;
      p.aiming = false;
    } else {
      this.vel.set(0, 0, 0);
      p.speed = 0;
      this.aimK = Math.max(0, this.aimK - dt * 5);
      p.aiming = false;
      this.quiet = Math.max(this.quiet, 2);
      if (c.lookX || c.lookY) {
        const speed = c.mouse ? 1 : T.look.v;
        this.yaw -= c.lookX * speed;
        this.pitch = THREE.MathUtils.clamp(this.pitch + c.lookY * speed, -0.9, 0.7);
      }
    }
    if (this.car) {
      this.car.updateWorldMatrix(true, false);
      this.pos.copy(this.carAt).applyMatrix4(this.car.matrixWorld);
      this.body = turnTo(this.body, this.yaw + Math.PI, 5 * dt);
    }
    // The figure.
    p.root.position.copy(this.pos);
    p.root.rotation.y = this.body;
    p.crouch = this.crouch;
    p.pitch = this.pitch + this.kick.y * 0.5;
    if (p.gun) p.gun.spin = this.gun.spinUp ? this.spun : this.gun.fires === 'arc' && this.quiet < 0.25 ? 1 : 0.6 * this.aimK;
    if (p.gun?.quirk) p.gun.quirk.loaded = this.mag > 0;
    p.update(dt);
    if ((this.steam -= dt) > 0) this.blow();
    this.lightWait -= dt;
    if (this.lightWait <= 0) {
      this.lightWait = 0.1;
      const all = this.arena.light(this.pos, p.light);
      const sky = p.light.uAmb.value.g;
      const lamps = all - sky;
      const roof = !!this.arena.solids.ray(this.pos.x, this.pos.y + 1.7, this.pos.z, 0, 1, 0, 7);
      this.dark = roof && sky + lamps * 3 < (this.dark ? 0.52 : 0.42);
      this.eyesGoal = 1 + 0.8 * (1 - THREE.MathUtils.smoothstep(sky + Math.min(0.8, lamps) * 0.4, 0.14, 0.5));
      if (!this.indoors) this.eyesGoal = Math.max(this.eyesGoal, 1 + SHADED * THREE.MathUtils.smoothstep(this.shade(), 0.2, 1));
    }
    // Eyes get used to the dark slowly and to daylight fast.
    this.eyes += (this.eyesGoal - this.eyes) * (1 - Math.exp((this.eyesGoal > this.eyes ? -1.3 : -3) * dt));
    this.strapLamp(dt);
    this.camera(dt, camera);
  }

  /** How much of the ground between here and the wall one looks at lies in the shade, 0..1. */
  private shade(): number {
    const s = this.arena.solids;
    const [x, y, z] = [this.pos.x, this.pos.y + 1.6, this.pos.z];
    const [dx, dz] = [-Math.sin(this.yaw), -Math.cos(this.yaw)];
    const far = (s.ray(x, y, z, dx, 0, dz, 24, BLOCKS_EYES)?.dist ?? 24) - 0.4;
    let dark = 0;
    for (let i = 0; i <= 4; i++) {
      const d = Math.max(0, (far * i) / 4);
      if (s.ray(x + dx * d, y, z + dz * d, SUN_DIR.x, SUN_DIR.y, SUN_DIR.z, 70, BLOCKS_EYES)) dark++;
    }
    return dark / 5;
  }

  /** The lamp on the strap comes on by itself in dark rooms. */
  private strapLamp(dt: number): void {
    this.lamp += ((this.dark && this.alive && !this.car ? 1 : 0) - this.lamp) * (1 - Math.exp(-5 * dt));
    const u = weatherUniforms;
    u.uLampCol.value.setRGB(1, 0.84, 0.62).multiplyScalar(this.lamp < 0.02 ? 0 : (9 * this.lamp) / this.eyes);
    if (this.lamp < 0.02) return;
    const cp = Math.cos(this.pitch);
    u.uLampDir.value.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch) - 0.08, -Math.cos(this.yaw) * cp).normalize();
    // Beside the shoulder, so that the player's own back is not lit.
    u.uLampAt.value.set(this.pos.x + Math.cos(this.yaw) * 0.16 - Math.sin(this.yaw) * 0.34, this.pos.y + (this.crouched ? 0.95 : 1.42), this.pos.z - Math.sin(this.yaw) * 0.16 - Math.cos(this.yaw) * 0.34);
  }
  private dark = false;
  private lamp = 0;

  private live(dt: number, c: Controls): void {
    const A = this.arena;
    const st = this.stats;
    // ---- hands
    if (c.heal) this.heal();
    if (c.med && this.helps(c.med)) this.use(c.med);
    if (c.reload) this.reload();
    if (c.swap) this.arms.swap();
    if (c.crouch) this.crouched = !this.crouched;
    if (c.low !== null) this.crouched = c.low;
    if (this.task) {
      const t = this.task;
      t.left -= dt;
      if (t.leash !== undefined && this.pos.distanceTo(t.from) > t.leash) this.stopTask();
      else if (t.left <= 0) {
        this.task = null;
        t.done();
      }
    }
    this.tickReload(dt);

    // ---- looking
    const range = st.adsZoom > 3 ? 120 : 62;
    const wantAim = c.aim && this.roll <= 0 && !this.task && !this.armful && !this.changing;
    this.assist.mouse = c.mouse ? options.mouseHelp : null;
    const slow = this.assist.slow(range);
    // A mouse moves the picture equally fast through every sight.
    const speed = c.mouse
      ? THREE.MathUtils.lerp(1, options.mouseAim, this.aimK) / this.zoom
      : T.look.v * THREE.MathUtils.lerp(1, T.lookAim.v * (this.scoped ? 0.55 : Math.min(1, 1.6 / st.adsZoom)), this.aimK);
    this.yaw -= c.lookX * speed * slow;
    this.pitch = THREE.MathUtils.clamp(this.pitch + c.lookY * speed * slow, -1.25, 1.3);
    this.assist.update(dt, this.camAt, this.yaw, this.pitch, range);
    if (wantAim && !this.wasAim) this.assist.startAim(this.yaw, this.pitch);
    this.wasAim = wantAim;
    const moving = Math.hypot(c.moveX, c.moveY) > 0.15;
    const active = moving || c.lookX !== 0 || c.lookY !== 0 || c.fire || this.quiet < 0.25;
    this.assist.pull(dt, this.yaw, this.pitch, active, this.aimK > 0.4, c.fire || this.quiet < 0.2, c.lookX, range, nudge);
    this.yaw += nudge.x;
    this.pitch = THREE.MathUtils.clamp(this.pitch + nudge.y, -1.25, 1.3);
    // Most of the climb comes back by itself.
    if (this.quiet > 0.12 && this.climb > 0) {
      const b = Math.min(this.climb, this.climb * 9 * dt + 0.0006);
      this.climb -= b;
      this.pitch -= b * 0.75;
    }
    const quickAim = 7 + st.ergonomics * 0.075;
    this.aimK += ((wantAim ? 1 : 0) - this.aimK) * (1 - Math.exp(-quickAim * dt));
    if (wantAim) this.aimedFor += dt;
    else this.aimedFor = 0;
    this.scoped = this.stats.adsZoom > 3 && this.aimK > 0.86;

    // ---- legs
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    const rx = -fz;
    const rz = fx;
    let mx = rx * c.moveX + fx * c.moveY;
    let mz = rz * c.moveX + fz * c.moveY;
    const push = Math.min(1, Math.hypot(mx, mz));
    if (push > 0.01) {
      const n = Math.hypot(mx, mz);
      mx /= n;
      mz /= n;
    }
    const firing = this.quiet < 0.35;
    const wantSprint = (c.sprint || (c.eager && c.moveY > 0.9)) && push > 0.85 && c.moveY > 0.25;
    this.fast = wantSprint && !wantAim && !firing && !this.task && !this.armful && !this.leg && this.stamina > 4 ? this.fast + dt : 0;
    const sprint = this.fast > (c.sprint ? 0 : 0.35);
    if (sprint && this.crouched) this.crouched = false;
    this.crouch += ((this.crouched ? 1 : 0) - this.crouch) * (1 - Math.exp(-11 * dt));
    let top = this.crouched ? T.crouch.v : wantAim ? T.aimWalk.v : sprint ? T.sprint.v * this.perks.sprint : T.jog.v * Math.min(1, this.perks.sprint) * (firing ? 0.86 : 1);
    if (this.gun.light) top *= this.gun.light;
    if (this.gun.walk && (this.spun > 0.15 || firing)) top *= wantAim || this.crouched ? 0.85 : this.gun.walk;
    if (this.leg) top *= 0.66;
    if (this.task) top *= 0.55;
    if (this.reloading > 0 && !sprint) top *= 0.9;
    // Slower to the back.
    if (!sprint && c.moveY < 0) top *= 1 + c.moveY * 0.18;
    // A little stick is a slow walk.
    const share = push < 0.12 ? 0 : push > 0.8 ? 1 : 0.3 + (push - 0.12) * 1.03;
    const toX = push > 0.15 ? mx : fx;
    const toZ = push > 0.15 ? mz : fz;
    if ((this.peek -= dt) <= 0) {
      this.peek = 0.15;
      this.climbs = !!this.wayOver(toX, toZ, SHEER);
    }
    if (c.roll && this.rollWait <= 0 && this.getOver(toX, toZ, SHEER)) {
      // Something low was in the way: over it instead of against it.
    } else if (c.roll && this.rollWait <= 0 && this.stamina >= 18 && !this.leg) {
      this.roll = ROLL;
      this.rollWait = ROLL + 0.12;
      this.burn = 0;
      this.stamina -= 24 * this.perks.effort;
      this.breath = 0.7;
      this.stopTask();
      this.cancelReload();
      this.rollDir.set(toX, 0, toZ);
      this.person.act_('roll', ROLL + 0.08);
      A.sound.play('roll', null, 0.6);
      A.noise(this.pos, 7, this, 'steps');
      A.fx.dust(this.pos, 0.7, 4);
      buzz(14);
      if (this.perks.leap && !this.feet.falling) this.leap();
    }
    this.rollWait -= dt;
    const over = this.over;
    if (over) {
      this.roll -= dt;
      const k = over.to.distanceTo(over.from) / over.secs;
      this.vel.set(this.rollDir.x * k, 0, this.rollDir.z * k);
    } else if (this.roll > 0 && this.slips) {
      this.roll -= dt;
      const t = 1 - this.roll / SLIP.long;
      const v = SLIP.speed * Math.max(0, 1 - t / SLIP.slides);
      this.vel.set(this.rollDir.x * v, 0, this.rollDir.z * v);
      if (t > 0.45 && !this.rises) {
        this.rises = true;
        this.person.act_('getup', SLIP.long * 0.6, false, 0.3);
      }
      if (this.roll <= 0) this.slips = false;
    } else if (this.roll > 0) {
      this.roll -= dt;
      const t = 1 - Math.max(0, this.roll) / ROLL;
      const v = (T.rollDist.v / ROLL) * 1.6 * (1 - 0.75 * t);
      this.vel.set(this.rollDir.x * v, 0, this.rollDir.z * v);
      if (this.roll <= 0 && this.gun.rolls) this.load();
    } else if (this.leaps.left > 0) {
      const { way, turn } = this.leaps;
      this.leaps.left -= dt;
      this.vel.set(way.x, 0, way.z);
      if (turn) this.yaw = turnTo(this.yaw, Math.atan2(-way.x, -way.z), 5 * dt);
    } else {
      const want = top * share;
      // In the air there is not much to push against.
      const k = 1 - Math.exp(-T.accel.v * (this.feet.falling ? 0.14 : push > 0.12 ? 1 : 1.15) * dt);
      this.vel.x += (mx * want - this.vel.x) * k;
      this.vel.z += (mz * want - this.vel.z) * k;
    }
    const s = A.solids;
    const wasX = this.pos.x;
    const wasZ = this.pos.z;
    if (over) {
      onVault(over, Math.min(1, 1 - Math.max(0, this.roll) / over.secs), this.pos);
      this.feet.stop();
      if (this.roll <= 0) this.over = null;
    } else {
      this.pos.x += this.vel.x * dt;
      this.pos.z += this.vel.z * dt;
      s.push(this.pos, 0.34, this.crouched || this.roll > 0 ? 1.1 : 1.75);
      // Running straight against something for a moment takes him over it.
      const went = (this.pos.x - wasX) * mx + (this.pos.z - wasZ) * mz;
      this.against = sprint && !this.feet.falling && went < T.jog.v * 0.35 * dt ? this.against + dt : 0;
      if (this.against > 0.1 && this.against < 0.3) this.getOver(mx, mz, 1.3);
    }
    if (!this.over) for (const o of A.targets) {
      if (o === this || !o.alive) continue;
      const r = ((o as { spec?: { radius: number } }).spec?.radius ?? 0.36) + 0.34;
      const dx = this.pos.x - o.pos.x;
      const dz = this.pos.z - o.pos.z;
      const q = dx * dx + dz * dz;
      if (q > r * r || q < 1e-6 || Math.abs(o.pos.y - this.pos.y) > 1.9) continue;
      const d = Math.sqrt(q);
      this.pos.x += (dx / d) * (r - d) * 0.5;
      this.pos.z += (dz / d) * (r - d) * 0.5;
    }
    this.brink = !over && !sprint && (this.roll <= 0 || this.slips) && !this.feet.falling && this.holdBack(wasX, wasZ);
    const hit = this.over ? 0 : this.feet.step(this.pos, s.height(this.pos.x, this.pos.z, this.pos.y), dt, 18);
    if (hit) this.landed(hit);

    // ---- breath
    this.breath -= dt;
    if (sprint) {
      this.stamina = Math.max(0, this.stamina - 9.5 * this.perks.effort * dt);
      this.breath = 0.6;
    } else if (this.breath <= 0) this.stamina = Math.min(100, this.stamina + 24 * dt);

    // ---- gun
    const shooting = this.shoot(dt, c);
    const wide = THREE.MathUtils.lerp(st.spreadHip, st.spreadAds, this.aimK);
    const v = Math.hypot(this.vel.x, this.vel.z);
    this.spread = wide * (1 + this.bloom * 0.9) * (1 + Math.min(1, v / 5.4) * (this.aimK > 0.5 ? 0.25 : 0.45)) * (this.crouched ? 0.8 : 1);

    // ---- which way the body looks
    const ready = wantAim || shooting || this.armful || this.quiet < 1.1;
    const p = this.person;
    if (this.roll > 0) this.body = turnTo(this.body, Math.atan2(this.rollDir.x, this.rollDir.z), 22 * dt);
    else if (ready) this.body = turnTo(this.body, this.yaw + Math.PI, 17 * dt);
    else if (v > 0.5) this.body = turnTo(this.body, Math.atan2(this.vel.x, this.vel.z), 9 * dt);
    else if (Math.abs(angleBetween(this.body, this.yaw + Math.PI)) > 1.25) this.body = turnTo(this.body, this.yaw + Math.PI, 6 * dt);
    p.speed = v;
    p.moveAngle = v > 0.2 ? angleBetween(this.body, Math.atan2(this.vel.x, this.vel.z)) : 0;
    p.aiming = (wantAim || this.quiet < 0.7) && this.reloading <= 0 && !this.armful && !this.changing;
    p.sprinting = sprint;

    // ---- footsteps
    if (v > 0.8 && this.roll <= 0 && !this.feet.falling) {
      this.steps -= v * dt;
      if (this.steps <= 0) {
        this.steps = this.crouched ? 0.85 : sprint ? 2.1 : v > 3 ? 1.55 : 0.95;
        A.sound.foot(s.underfoot(this.pos.x, this.pos.z, this.pos.y), this.crouched ? 0.07 : sprint ? 0.34 : 0.2);
        A.noise(this.pos, this.crouched ? 1.6 : sprint ? 15 : v > 3.4 ? 9 : 5, this, 'steps');
        if (sprint) A.fx.dust(this.pos, 0.35, 1);
      }
    }
    this.cover = this.screen * (this.crouched ? 0.58 : sprint ? 1.2 : 1) * (this.hidden ? 0.42 : 1) * (this.quiet < 1.5 && !st.suppressed ? 1.5 : 1);

    // ---- wounds
    if (this.bleed) {
      // Weakens, but only a deep wound that nobody looks after can kill.
      this.bleedFor += dt;
      if (this.bleed === 2 || this.hp > 18) this.wound((this.bleed === 2 ? 2.2 : 0.9) * dt, 'blood loss');
      if (this.bleedFor > 16) {
        this.bleed--;
        this.bleedFor = 0;
      }
    } else this.bleedFor = 0;
    if (this.burn > 0) {
      this.burn -= dt;
      this.wound(5 * this.perks.fire * dt, 'the fire');
    }
    if (this.calm > this.perks.recharge && this.shield < this.maxShield) this.shield = Math.min(this.maxShield, this.shield + this.perks.charge * dt);
    // The last bit of strength comes back alone, so that one can always limp on.
    if (this.calm > 8 && !this.bleed && this.hp < 30) this.hp = Math.min(30, this.hp + 2 * dt);
    if (this.hp < 32 && this.alive) {
      this.heart -= dt;
      if (this.heart <= 0) {
        this.heart = 0.7 + this.hp * 0.012;
        A.sound.play('heart', null, 0.7 - this.hp * 0.012);
      }
    }
  }

  /** The feet fly up: he slides on along `dir` on his back, and gets up again. */
  public slip(dir: THREE.Vector3): void {
    if (!this.alive || this.car || this.frozen) return;
    const A = this.arena;
    this.stopTask();
    this.cancelReload();
    this.over = null;
    this.slips = true;
    this.rises = false;
    this.roll = SLIP.long;
    this.rollWait = SLIP.long + 0.1;
    this.rollDir.copy(dir).setY(0).normalize();
    this.person.act_('knockback', 0.5, true, 0.08);
    this.kickSpeed.y += 2.6;
    A.fx.shake += 0.35;
    buzz([20, 60, 70]);
  }
  /** On the back, and about to get up. */
  private slips = false;
  private rises = false;

  /** The way over something low right ahead that ends no more than `drop` metres farther down. */
  private wayOver(dx: number, dz: number, drop: number): Vault | null {
    if (this.over || this.roll > 0 || this.feet.falling || this.leg) return null;
    return findVault(this.arena.solids, this.arena.nav, this.pos, dx, dz, drop);
  }

  /** Gets over something low right ahead, if there is a way. */
  private getOver(dx: number, dz: number, drop: number): boolean {
    const A = this.arena;
    const v = this.wayOver(dx, dz, drop);
    if (!v) return false;
    this.over = v;
    this.against = 0;
    this.roll = v.secs;
    this.rollWait = v.secs + 0.1;
    this.rollDir.set(dx, 0, dz);
    this.stamina = Math.max(0, this.stamina - 8 * this.perks.effort);
    this.breath = 0.5;
    this.stopTask();
    this.person.act_('roll', v.secs + 0.1);
    A.sound.play('dive', null, 0.5);
    A.noise(this.pos, 7, this, 'steps');
    buzz(10);
    return true;
  }
  /** On the way over something, and for how many seconds he has been running against it. */
  private over: Vault | null = null;
  private against = 0;
  /** True while a roll would lead over something. Looked up a few times a second. */
  public climbs = false;
  private peek = 0;

  /**
   * Nobody walks over an edge by accident when the fall would hurt: he stops there, or goes along it.
   * Running and rolling take him over. Says if there was such an edge between the place before and this one.
   */
  private holdBack(x0: number, z0: number): boolean {
    const { x, y, z } = this.pos;
    const s = this.arena.solids;
    const d = Math.hypot(x - x0, z - z0);
    if (d < 1e-5) return false;
    // The same a step further on, so that a gap between two boards is no edge.
    const deep = (ax: number, az: number, ux: number, uz: number): boolean =>
      y - s.height(ax, az, y) > SHEER && y - s.height(ax + ux * 0.3, az + uz * 0.3, y) > SHEER;
    if (!deep(x, z, (x - x0) / d, (z - z0) / d)) return false;
    if (!deep(x, z0, Math.sign(x - x0), 0)) this.pos.z = z0;
    else if (!deep(x0, z, 0, Math.sign(z - z0))) this.pos.x = x0;
    else {
      this.pos.x = x0;
      this.pos.z = z0;
    }
    return true;
  }

  /** Came down on a floor, at this many metres per second. */
  private landed(speed: number): void {
    const A = this.arena;
    const k = Math.min(1, speed / 16);
    A.sound.play('land', null, 0.25 + 0.6 * k);
    A.fx.dust(this.pos, 0.4 + 0.6 * k, 5);
    A.noise(this.pos, 5 + 13 * k, this, 'steps');
    this.kickSpeed.y -= 3.2 * k;
    this.crouch = Math.max(this.crouch, 0.75 * k);
    this.vel.multiplyScalar(1 - 0.45 * k);
    if (this.onLanded?.(speed)) return;
    // Rolling off takes half of it.
    const harm = (speed - HARD) * 9.5 * (this.roll > 0 ? 0.5 : 1) * this.perks.fall;
    if (harm <= 0) return;
    if (harm > 24) this.leg = true;
    A.sound.play('hurt', null, Math.min(1, 0.4 + harm * 0.02));
    A.fx.shake += Math.min(0.7, harm * 0.015);
    buzz(Math.round(30 + Math.min(60, harm)));
    this.calm = 0;
    this.stopTask();
    this.wound(harm, 'the fall');
    A.sound.quips.say('fell', 0.4);
  }
  private readonly feet = new Feet();

  /** A quick step that way, so many metres per second for so many seconds. `turn`: the picture turns along. */
  public leapTo(dir: THREE.Vector3, speed: number, seconds: number, turn: boolean): void {
    this.leaps.way.copy(dir).multiplyScalar(speed);
    this.leaps.left = seconds;
    this.leaps.turn = turn;
  }
  private leaps = { way: new THREE.Vector3(), left: 0, turn: false };

  /** The picture jumps a little. */
  public jolt(strong: number): void {
    this.kickSpeed.x += rnd(-1, 1) * strong * 2;
    this.kickSpeed.y += strong * 1.4;
  }

  /** Thrown into the air, as far as the ceiling allows. */
  public toss(up: number): void {
    const roof = this.arena.solids.ray(this.pos.x, this.pos.y + 1.2, this.pos.z, 0, 1, 0, 5);
    const room = roof ? Math.max(0, roof.dist - 0.7) : 5;
    if (this.alive && up > 1.5) this.feet.toss(Math.min(up, Math.sqrt(2 * PULL * room)));
  }

  /** The kettle on the back lets go, or something else does. */
  private leap(): void {
    const A = this.arena;
    this.toss(this.perks.leap);
    if (this.loadout.pack === 'kettle') {
      this.steam = 0.4;
      vent(A.fx, this.person.bone('spine_01', nozzle), this.pos);
      A.sound.play('kettle', null, 0.8, rnd(0.95, 1.08));
      A.sound.quips.say('kettle', 0.3);
    } else {
      // Grandma's beans.
      const back = this.person.root.rotation.y + Math.PI;
      toot(A.fx, this.person.bone('pelvis', nozzle), v0.set(Math.sin(back) * 0.6, -0.8, Math.cos(back) * 0.6), 0.5);
      A.sound.play('toot', null, 0.75, rnd(0.8, 1.25));
    }
    A.noise(this.pos, 16, this, 'steps');
    buzz(30);
  }

  /** Steam from its two nozzles, which turn over with the back that carries them. */
  private blow(): void {
    const p = this.person;
    p.bone('spine_01', v0);
    const up = p.bone('spine_03', v1).sub(v0).normalize();
    const left = p.bone('clavicle_l', v2).sub(p.bone('clavicle_r', v3)).normalize();
    v0.addScaledVector(v3.crossVectors(up, left), 0.3);
    up.negate();
    for (const x of [-0.16, 0.16]) jet(this.arena.fx, nozzle.copy(v0).addScaledVector(left, x), up);
  }

  /** The gun is full again at once, without a hand on it. */
  public load(): void {
    const n = Math.min(this.stats.magCapacity - this.mag, this.reserve);
    if (n <= 0) return;
    this.cancelReload();
    this.mag += n;
    this.reserve -= n;
    this.arena.sound.play('magin', null, 0.8, 1.3);
    this.arena.sound.play('rack', null, 0.7, 1.2);
    buzz(12);
  }

  /** Damage that comes from inside: blood, fire, cold. */
  public wound(n: number, how: string): void {
    if (!this.alive || this.safe > 0) return;
    this.hp -= n;
    if (this.hp <= 0 && !this.onDoom?.()) this.die(null, how);
  }

  // ------------------------------------------------------------------ camera

  private camera(dt: number, cam: THREE.PerspectiveCamera): void {
    const s = this.arena.solids;
    // Kick and shake sit on top of where the player looks.
    this.kickSpeed.x += (-this.kick.x * 260 - this.kickSpeed.x * 24) * dt;
    this.kickSpeed.y += (-this.kick.y * 260 - this.kickSpeed.y * 24) * dt;
    this.kick.x += this.kickSpeed.x * dt;
    this.kick.y += this.kickSpeed.y * dt;
    const fx = this.arena.fx;
    fx.shake = Math.max(0, Math.min(1.3, fx.shake) - dt * 1.7);
    this.shakeTime += dt;
    const q = options.shakeOff ? 0 : fx.shake * fx.shake * 0.05 * T.shake.v;
    const t = this.shakeTime;
    const sx = q * (Math.sin(t * 47) + Math.sin(t * 71 + 1)) * 0.6;
    const sy = q * (Math.sin(t * 53 + 2) + Math.sin(t * 83)) * 0.6;
    const k = options.shakeOff ? 0.35 : 1;
    const yaw = this.yaw + this.kick.x * 0.05 * k + sx;
    let pitch = this.pitch + this.kick.y * 0.05 * k + sy;
    const roll = options.shakeOff ? 0 : this.kick.x * 0.02 + sx * 0.5;

    if (this.car) {
      v0.copy(this.carEye).applyMatrix4(this.car.matrixWorld);
      this.camAt.copy(v0);
      cam.position.copy(v0);
      cam.rotation.set(pitch, yaw, roll, 'YXZ');
      this.lens(cam, 1, dt);
      this.person.root.visible = true;
      this.eyeY = this.pos.y;
      return;
    }

    const a = this.aimK;
    const cp = Math.cos(pitch);
    fwd.set(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
    right.set(Math.cos(yaw), 0, -Math.sin(yaw));
    const dead = this.alive ? 0 : Math.min(1, this.deadFor / 1.6);
    // Steps and slopes reach the camera softened.
    this.eyeY += (this.pos.y - this.eyeY) * (1 - Math.exp(-(this.feet.falling ? 34 : 12) * dt));
    if (Math.abs(this.eyeY - this.pos.y) > 1.5) this.eyeY = this.pos.y;
    const low = 0.52 * this.crouch + (this.roll > 0 ? (this.slips ? 0.6 * Math.sin((1 - this.roll / SLIP.long) * Math.PI) : 0.35 * Math.sin((1 - this.roll / ROLL) * Math.PI)) : 0);
    const up = T.camUp.v - low * 0.85 + 0.02 * a - dead * 0.7;
    v0.set(this.pos.x, this.eyeY + up, this.pos.z);
    const sprint = this.person.sprinting ? 1 : 0;
    const wantSide = THREE.MathUtils.lerp(T.camSide.v, 0.46, a) * (1 - dead);
    let side = wantSide;
    const hs = s.ray(v0.x, v0.y, v0.z, right.x, 0, right.z, wantSide + 0.25, BLOCKS_EYES);
    if (hs) side = Math.max(0.05, hs.dist - 0.25);
    this.side += (side - this.side) * (1 - Math.exp(-(side < this.side ? 30 : 8) * dt));
    // It glides, but never into a wall.
    if (hs) this.side = Math.min(this.side, Math.max(0.05, hs.dist - 0.1));
    v1.copy(v0).addScaledVector(right, this.side);
    const wantBack = THREE.MathUtils.lerp(T.camBack.v + 0.35 * sprint, T.aimBack.v, a) + dead * 1.6;
    let back = wantBack;
    let most = Infinity;
    for (const [ox, oy] of [[0, 0], [0.16, 0.1], [-0.16, 0.1], [0, -0.16]]) {
      v2.copy(v1).addScaledVector(right, ox);
      v2.y += oy;
      const h = s.ray(v2.x, v2.y, v2.z, -fwd.x, -fwd.y, -fwd.z, wantBack + 0.2, BLOCKS_EYES);
      if (!h) continue;
      back = Math.min(back, Math.max(0.3, h.dist - 0.2));
      most = Math.min(most, Math.max(0.15, h.dist - 0.1));
    }
    this.back = Math.min(most, this.back + (back - this.back) * (1 - Math.exp(-(back < this.back ? 40 : 7) * dt)));
    if (this.scoped) {
      // Eye to the glass.
      this.person.head(v2);
      v1.copy(v2);
      this.back = 0.05;
    }
    if (dead > 0) pitch = THREE.MathUtils.lerp(pitch, -0.55, dead);
    this.camAt.copy(v1).addScaledVector(fwd, -this.back);
    if (dead > 0) this.camAt.y += dead * 1.4;
    cam.position.copy(this.camAt);
    cam.rotation.set(pitch, yaw, roll, 'YXZ');
    // Too close to the camera, the figure would fill the screen.
    this.person.root.visible = !this.scoped && this.back > 0.42;
    this.lens(cam, THREE.MathUtils.lerp(1, this.scoped ? this.stats.adsZoom : Math.min(OVER, this.stats.adsZoom), a) / (1 + 0.06 * sprint), dt);
  }

  /** Width of view: kept between narrow and wide on every screen shape. */
  private lens(cam: THREE.PerspectiveCamera, zoom: number, dt: number): void {
    const tan = Math.tan(THREE.MathUtils.degToRad(T.fov.v) / 2);
    // On long screens the sides may not run away.
    const base = Math.min(tan, 0.95 / Math.max(0.6, cam.aspect) + 0.12 * tan);
    const f = THREE.MathUtils.radToDeg(2 * Math.atan(base / zoom));
    const next = cam.fov + (f - cam.fov) * (1 - Math.exp(-16 * dt));
    this.zoom = Math.max(1, base / Math.tan(THREE.MathUtils.degToRad(next) / 2));
    if (Math.abs(next - cam.fov) > 0.001) {
      cam.fov = next;
      cam.updateProjectionMatrix();
    }
  }

  /** Puts the player somewhere, looking along `yaw`. */
  public place(p: THREE.Vector3, yaw: number): void {
    this.pos.copy(p);
    this.vel.set(0, 0, 0);
    this.feet.stop();
    this.yaw = yaw;
    this.body = yaw + Math.PI;
    this.eyeY = p.y;
    this.pitch = -0.04;
  }

  public ammoInfo(): (typeof AMMO_SPECS)[AmmoId] {
    return AMMO_SPECS[this.loadout.weapon.ammo];
  }

  public dispose(): void {
    this.arms.dispose();
    this.person.dispose();
  }
}
