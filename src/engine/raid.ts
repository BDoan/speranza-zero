import * as THREE from 'three';
import { Arena, NoiseKind, Tokens } from '../ai/arena';
import { Chatter, Talker, talks } from '../ai/chatter';
import { Director, type Landing } from '../ai/director';
import { Foe, rnd } from '../ai/foe';
import { Nav } from '../ai/nav';
import { dressAhead, Rival, Somebody, Squad } from '../ai/rival';
import { apart } from '../ai/senses';
import { isGiant, makeWarden, Warden } from '../ai/wardens';
import { Banter } from '../audio/banter';
import { LINES } from '../audio/quips';
import { Loop, Sound } from '../audio/sound';
import { Arsenal } from '../combat/arsenal';
import { GUNS, suits } from '../combat/ballistics';
import { Gadgets } from '../combat/gadgets';
import { Melee } from '../combat/melee';
import { Kit } from '../combat/kit';
import { Knacks } from '../combat/knacks';
import { Oddities } from '../combat/oddities';
import type { Perks } from '../combat/perks';
import { Shots, ShotSpec } from '../combat/shots';
import { Damage, enemies, firstTarget, HitResult, Target } from '../combat/targets';
import { Line, VOICES } from '../config/lines';
import { GAME, WARDEN } from '../config/names';
import { ownGun } from '../config/ownguns';
import { options, T } from '../config/tuning';
import { GunRack } from '../entities/guns';
import { MachineKind } from '../entities/robots';
import { Worn } from '../entities/worn';
import { CHEERS, Effects } from '../fx/effects';
import { Furniture, Room } from '../fx/furniture';
import { Gale } from '../fx/gale';
import { Yard } from '../fx/yard';
import { gear, gearItem, gearKey, isGear, isGun, keyOf } from '../systems/armory';
import { cells, pack } from '../systems/stashGrid';
import { GadgetId, LootItem, LootRarity, LifterLoadout, RaidEventMetrics, RaidMode, RaidResultSummary, WeaponBuild, WeatherCondition } from '../types/game';
import { AmmoCrates } from '../world/ammo';
import { Lift, LIFT_SHUT, LIFT_STAY, Ride, Station } from '../world/lift';
import { heartOf, LootBox, makeItem, Scrap, searchable } from '../world/loot';
import { EntityLight } from '../world/materials';
import { Mark, Solids, Surface } from '../world/solids';
import { Town } from '../world/town';
import { Valley } from '../world/valley';
import { Works } from '../world/works';
import { HudState } from './hud';
import { Controls, MED_INFO, Player } from './player';
import { Portrait } from './portrait';
import { Stage } from './stage';

export const RAID_SECONDS = 720;
/** Seconds of the ride down at the start. */
const RIDE_IN = 8.2;
/** Seconds nobody notices the player after the doors have opened, as long as the player stays this close to the station: metres. */
const UNNOTICED = 25;
const DOORSTEP = 15;
/** Seconds until those who live next to the station come home. */
const BACK_TO_NORMAL = 100;
/** Metres: whoever is this close does not wait for the others. */
const TOO_CLOSE = 9;
/** Metres: this close somebody who is lost in a film still hears a friend call. */
const BESIDE = 4;
/** Metres above the sea: the floor of the valley. */
export const VALLEY = 1480;

export interface RaidSetup {
  loadout: LifterLoadout;
  pouch: LootItem[];
  weather: WeatherCondition;
  mode: RaidMode;
  /** The player's level decides who is waiting. */
  rank: number;
  /** Brought nothing of value: nothing to lose. */
  free: boolean;
  /** Whose clothes the player wears. */
  outfit?: string;
  /** What comes along from home: dinner, and help over the radio. */
  boons?: Partial<Perks>[];
  /** The rivals whose faces are not new to the player. */
  known?: readonly string[];
  /** Has never come home before, and is shown the way. */
  first?: boolean;
  /** The sign of the lift that brings the player, if it is not to be left to chance. */
  from?: string;
}

export interface RaidEvents {
  onOpen(box: LootBox): void;
  onFeed(text: string, kind: 'info' | 'good' | 'bad'): void;
  onHit(kind: 'hit' | 'weak' | 'shield' | 'plate' | 'kill'): void;
  /** Somebody has been met for the first time ever. Returns how many that makes. */
  onMeet(name: string): number;
  /** Somebody was seen at what they do when they think that nobody is looking. Returns how many that makes, or 0 when it is not the first time. */
  onCaught(name: string): number;
  /** The player has other guns than before, or has them the other way round. */
  onArm(): void;
  onFinished(s: RaidResultSummary): void;
}

/** How far each kind of noise carries, against the radius it is made with. */
const NOISE: Record<NoiseKind, number> = { shot: 0.55, quiet: 0.7, steps: 1, blast: 0.6, lift: 0.7, thing: 1 };
const XP: Record<MachineKind, number> = { skitter: 35, shrike: 120, cinder: 160, wrecker: 140, mauler: 520, bulwark: 1300 };

const v0 = new THREE.Vector3();
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const n0 = new THREE.Vector3();
const blowing = new THREE.Vector2();
/** How near a fire of this size one gets burnt. */
const burns = (size: number): number => 0.3 + size * 0.55;
/** Those who take up less of the picture than this (half their size against half its height) are drawn with fewer triangles. */
const NEAR = [0.2, 0.065];
/** Where on a body to look for something in sight: across and up, in halves of its size. */
const SPOTS = [[0, 0], [0, 1], [-1, 0], [1, 0], [0, -1], [-1, 1], [1, 1], [-1, -1], [1, -1]] as const;
/** The light over what is worth a walk. */
const GLEAM: Partial<Record<LootRarity, string>> = { epic: '#c07cff', mythic: '#ffb13d' };
const finest = (items: LootItem[]): LootRarity => (['mythic', 'epic', 'rare'] as const).find((r) => items.some((i) => i.rarity === r)) ?? 'common';

/** One trip into the valley, from the lift down to the lift up. */
export class Raid implements Arena {
  public readonly scene = new THREE.Group();
  public readonly solids: Solids;
  public readonly fx: Effects;
  public readonly tokens = new Tokens({ melee: 2, ranged: 2, grenade: 1 });
  public readonly player: Player;
  public readonly foes: Foe[] = [];
  /** Everyone awake and alive, the player first. */
  public targets: Target[] = [];
  public time = 0;
  public sight = 1;
  public readonly skill: number;
  public readonly boxes: LootBox[] = [];
  public readonly lifts: Lift[] = [];
  public bag: LootItem[] = [];
  public pouch: LootItem[];
  /** For the map: cases that the player has seen, the way so far, and the mark they have set. */
  public readonly found = new Set<LootBox>();
  public readonly trail: THREE.Vector3[] = [];
  public mark: THREE.Vector3 | null = null;
  public scrap = 0;
  public left = RAID_SECONDS;
  public readonly hud = new HudState();
  public over = false;
  /** 0..1: the picture going dark at the end. */
  public fade = 0;
  public xp = 0;
  private entry!: Lift;
  /** With which lift the last raid began. */
  private static before = '';
  /** How hard hits are at this rank. */
  private danger = 1;
  /** Seconds since the doors have opened, or -1. */
  private landed = -1;
  private shots = new Shots(this, (gun, light) => this.rack.thrown(gun, light));
  public readonly arsenal: Arsenal;
  public readonly kit: Kit;
  public readonly oddities: Oddities;
  public readonly gadgets: Gadgets;
  public readonly melee: Melee;
  public readonly knacks: Knacks;
  private dropped = new Scrap(this);
  private director: Director;
  /** The machine hall in the dam, and its main switch. */
  public readonly works: Works;
  /** Crates with rounds. */
  public readonly ammo: AmmoCrates;
  /** What runs through the town. */
  public readonly town: Town;
  private squads: Squad[] = [];
  private readonly chatter: Chatter;
  private readonly portrait: Portrait;
  private paths = 0;
  private stop = 0;
  private slow = 1;
  private frame = 0;
  /** Half the picture's height, one metre away. */
  private wide = 0.6;
  /** Which way the camera looks, and how far to the side (radians) something may be to count as in the picture. */
  private look = new THREE.Vector3();
  private cone = Math.PI;
  private ride: { by: Ride; up: boolean } | null = null;
  private kills = { arc: 0, rival: 0 };
  private metrics: RaidEventMetrics;
  private solidMark: Mark;
  private frost = 0;
  private gust = 0;
  private gustGoal = 0;
  private lookUp = 0;
  private covered = true;
  private storm = 9;
  private thunder = -1;
  /** The name of the place the player is in, and whether it keeps the weather off. */
  private shelter: string | null = null;
  private dry = false;
  private shelterWait = 0;
  private wind: Loop;
  private rain: Loop | null = null;
  public readonly fires: { p: THREE.Vector3; size: number }[] = [];
  /** The two fires that can be heard: the closest ones. */
  private crackle: Loop[] = [];
  private river: Loop;
  private lastHit: { t: Target; age: number } | null = null;
  private began = false;
  private last = false;
  /** Seconds until the fire one stands in bites again. */
  private singe = 0;
  /** Seconds at an edge that is too high to walk over. After a moment there it says once how to get down. */
  private atEdge = 0;
  private pending: { at: number; fn: () => void }[] = [];
  private closing = 0;
  private banter: Banter;
  /** The giants who have seen the player, and until when the circus plays for the last one. */
  private met = new Set<Foe>();
  private circus = 0;
  /** Rockets let off on the way home, and whether the view turns by itself. */
  private cheers = 0;
  private turns = true;

  constructor(
    private valley: Valley,
    public readonly nav: Nav,
    private rack: GunRack,
    public readonly sound: Sound,
    private stage: Stage,
    root: THREE.Scene,
    public readonly setup: RaidSetup,
    private events: RaidEvents
  ) {
    this.solids = valley.solids;
    this.solidMark = this.solids.mark();
    this.fx = new Effects((x, z, y) => this.solids.height(x, z, y));
    this.fx.sight = (p, d, max) => this.solids.ray(p.x, p.y, p.z, d.x, d.y, d.z, max)?.dist ?? max;
    this.scene.add(this.fx.group);
    const { boxes, cyls: posts } = valley.data;
    const room: Room = {
      boxes,
      posts,
      ground: (x, z, y) => this.solids.height(x, z, y),
      light: (at, amb, glow) => void valley.lightAt(at, amb, glow),
      solid: (i, on) => this.solids.setBox(i, on ? (boxes[i][8] ?? 3) : 0),
      post: (i, on) => this.solids.moveCylinder(i, posts[i][1] - (on ? 0 : 99)),
      hurt: (at, radius, damage, mine, bare, note) => {
        const had = this.kills.arc + this.kills.rival;
        this.blast(at, radius, damage, mine ? this.player : null, 5, false, bare);
        if (this.kills.arc + this.kills.rival > had) this.earn(50, note);
      },
      note: (text) => this.earn(10, text),
      lure: (at, reach, mine) => this.noise(at, reach, mine ? this.player : null, 'thing'),
      near: (at, radius) => this.targets.some((t) => t.alive && t.center(v0).distanceTo(at) < radius + 0.5),
      speak: (who, id, text) => {
        if (who.pos.distanceTo(this.player.pos) < 36) this.hud.caption(who, text);
        return sound.play(id, who.pos);
      }
    };
    const play = (id: string, at: THREE.Vector3, volume: number, rate: number): (() => void) | null => sound.play(id, at, volume, rate);
    this.fx.furniture = new Furniture(this.fx, [...valley.houses, Yard.of(valley)], room, play);
    if (setup.weather === 'hurricane') this.fx.gale = new Gale(this.fx, room, play, (about) => sound.quips.say(about), () => void (this.storm = 0));
    root.add(this.scene);
    this.pouch = setup.pouch.map((i) => ({ ...i }));
    this.skill = Math.min(1.45, 1 + 0.06 * (setup.rank - 1));
    this.player = new Player(this, rack, setup.loadout, setup.outfit, setup.boons);
    this.danger = Math.min(1.6, 0.92 + 0.09 * (setup.rank - 1));
    this.metrics = { arcKills: 0, waspRotorsBroken: 0, leaperKilled: false, bastionKilled: false, bastionTurretsBroken: 0, rivalKills: 0, suppressedKills: 0, trucesFormed: 0, cratesSearched: 0, weather: setup.weather };
    this.arsenal = new Arsenal(this, {
      seen: (d, t, r) => this.seenHit(d, t, r),
      tell: (text) => this.events.onFeed(text, 'info'),
      loose: (gun, part, light) => this.rack.loose(gun, part, light)
    });
    this.kit = new Kit(this, (text, kind) => this.events.onFeed(text, kind));
    this.oddities = new Oddities(this, {
      seen: (d, t, r) => this.seenHit(d, t, r),
      pay: (n) => this.paid(n),
      tell: (text) => this.events.onFeed(text, 'info'),
      land: (...hit) => this.land(...hit),
      blow: (from, dir, far, wide) => this.shots.blow(this.player, from, dir, far, wide)
    });
    this.gadgets = new Gadgets(this, this.arsenal, { loose: (name, light) => this.rack.gadgets(name, light), tell: (text) => this.events.onFeed(text, 'info') });
    this.knacks = new Knacks(this, {
      seen: (d, t, r) => this.seenHit(d, t, r),
      pay: (n) => this.paid(n),
      tell: (text) => this.events.onFeed(text, 'info'),
      packed: () => cells(this.bag) / (this.bagSize[0] * this.bagSize[1]),
      wide: () => this.wide,
      talks: (t) => this.hud.captions.some((x) => x.who === t),
      loose: (name, light) => this.rack.tricks(name, light),
      fetch: () => void this.rack.bring('tricks', stage.renderer),
      photo: (camera, film) => stage.photograph(root, camera, film),
      sun: () => v0.subVectors(valley.sun.position, valley.sun.target.position).normalize(),
      helper: (kind, at) => this.addWarden(kind, at)
    });
    this.melee = new Melee(this.knacks);
    this.chatter = new Chatter(sound, this.hud, this.solids, this.player.pos, {
      known: new Set(setup.known),
      onMeet: (name) => events.onMeet(name),
      owes: (name) => this.owes(name),
      onMine: (who, long) => this.later(long, () => who instanceof Rival && setup.mode !== 'ceasefire' && who.claim()),
      clothes: this.guise
    });
    this.portrait = new Portrait(valley.sun);
    this.wirePlayer();
    this.banter = new Banter(this);
    sound.quips.onSay = (text, long) => this.hud.caption(this.player, text, long);
    this.shots.onBurst = (s, at) => this.arsenal.burst(s, at);
    this.shots.onStick = (s, at, dir, on) => this.arsenal.stuck(s, at, dir, on);
    this.shots.onWhizz = (p) => {
      sound.play('whizz', p, 0.8, rnd(0.85, 1.2));
      sound.quips.say('missed', 0.3);
    };
    this.shots.onHit = (d, t, r) => this.seenHit(d, t, r);
    this.dropped.onTake = (kind, p) => this.takeScrap(kind, p);

    const from = setup.from ?? this.draw();
    valley.data.stations.forEach((s) => {
      const path = valley.data.lifts.find((l) => l.sign === s.sign)!.path;
      const l = new Lift(s, path, this);
      if (s.sign === from) this.entry = l;
      else this.lifts.push(l);
    });
    const rich = setup.weather === 'cold_snap' ? 1.35 : setup.weather === 'hurricane' ? 1.5 : 1;
    valley.data.crates.forEach((c, i) => {
      const pod = c[4] === 'pod';
      const box = new LootBox(pod ? 'pod' : 'case', pod ? 'SUPPLY POD' : ['TRAVEL CASE', 'TOOL CASE', 'FIELD CASE'][i % 3], v0.set(c[0], c[1], c[2]), c[3], this, rich);
      if (!pod && Math.random() < 0.12) box.loot();
      this.boxes.push(box);
    });
    for (const h of valley.houses) this.boxes.push(...searchable(h, this, rich));
    this.weather(root);
    this.wind = sound.loop('wind');
    this.river = sound.loop('water');
    for (const b of valley.data.braziers) this.fires.push({ p: new THREE.Vector3(...b), size: 0 });
    for (const h of valley.houses) for (const [x, y, z, size] of h.data.fires) this.fires.push({ p: new THREE.Vector3(x, y, z), size });
    for (const f of this.fires) if (f.size) nav.shun(f.p, burns(f.size) + 0.1);
    this.crackle = [sound.loop('fire'), sound.loop('fire')];
    sound.blocked = (p) => !this.solids.clear(this.player.pos.x, this.player.pos.y + 1.6, this.player.pos.z, p.x, p.y + 0.8, p.z);

    this.ammo = new AmmoCrates(this, this.lifts.map((l) => l.center));
    this.works = new Works(this, valley, this.lifts.find((l) => l.dock.y > 10)!, setup.rank);
    this.town = new Town(this, valley, setup.rank);
    this.director = new Director(this, valley.house.bounds, setup.rank);
    this.director.begin();
    this.startRide();
  }

  /** Which lift brings the player: any that has power, but not the same one twice in a row. The first ever is always the same. */
  private draw(): string {
    const { stations } = this.valley.data;
    if (this.setup.first) return stations.find((s) => !s.exit)!.sign;
    const all = stations.filter((s) => s.dock[1] < 10 && s.sign !== Raid.before).map((s) => s.sign);
    return (Raid.before = all[Math.floor(Math.random() * all.length)]);
  }

  /** The lift that has brought the player has done enough for today. */
  private spent(): void {
    this.sound.play('deny', null, 0.6);
    this.tell('It has done one trip today and wants a lie-down. Take any other lift.', 'info');
  }

  /** Beside this lift nobody waits for the first while. */
  public get landing(): Landing {
    return { at: this.entry.center, quiet: this.landed < BACK_TO_NORMAL };
  }

  /** At first only a few dare to come. The longer it takes, the more they are, and all the more when somebody calls a lift. */
  public crowded(by: Target, grudge: number): boolean {
    const p = this.player;
    if (grudge > 1 || by.pos.distanceTo(p.pos) < TOO_CLOSE) return false;
    const most = 3 + Math.floor(this.setup.rank / 3) + Math.min(3, Math.floor(Math.max(0, this.landed) / 80)) + (this.lifts.some((l) => l.state !== 'away') ? 2 : 0);
    let n = 0;
    for (const f of this.foes) if (f.alive && f !== by && f.mode === 'fight' && f.track?.target === p) n++;
    return n >= most;
  }

  /** Nobody expects somebody new, until that somebody walks off, shoots, or stands about for too long. */
  private arriving(dt: number): void {
    const p = this.player;
    if (this.landed >= 0) this.landed += dt;
    p.unnoticed = this.landed < UNNOTICED && (this.landed < 0 || (p.quiet > this.landed && p.pos.distanceTo(this.entry.center) < DOORSTEP));
    if (!p.unnoticed && this.landed < UNNOTICED) this.landed = UNNOTICED;
    // The first hits hurt less.
    p.threat = this.danger * (0.5 + 0.5 * Math.min(1, Math.max(0, this.landed) / BACK_TO_NORMAL));
  }

  private weather(root: THREE.Scene): void {
    const w = this.setup.weather;
    this.valley.setWeather(w, root);
    this.sight = w === 'hurricane' ? 0.6 : w === 'cold_snap' ? 0.75 : 1;
    this.fx.ambient = w === 'hurricane' ? 0.5 : w === 'cold_snap' ? 0.9 : 1;
    if (w === 'hurricane') this.rain = this.sound.loop('rain');
    this.sound.snow = w === 'cold_snap';
  }

  // ------------------------------------------------------------------ start and end

  /** Metres above the sea while the cabin hangs on the rope, or nothing. */
  public get height(): number | null {
    const up = this.ride?.by.climbed ?? null;
    return up === null ? null : VALLEY + up;
  }

  private startRide(): void {
    const l = this.entry;
    l.arrive(RIDE_IN);
    this.ride = { by: l, up: false };
    const p = this.player;
    p.car = l.car;
    p.carAt.set(0.1, 0, 0.62);
    l.update(0);
    l.car.updateMatrixWorld();
    // Looking out over the valley, the way the cabin goes.
    p.place(l.car.position, l.car.rotation.y + Math.PI);
    p.pitch = -0.16;
    this.hud.title = { name: GAME.map, sub: `LIFT ${l.name.slice(1)} · ${{ clear: 'A CLEAR MORNING', cold_snap: 'HARD FROST · STAY WARM', hurricane: 'STORM · THUNDER HIDES YOUR STEPS' }[this.setup.weather]}`, age: 0 };
  }

  private endRideIn(): void {
    const p = this.player;
    const l = this.entry;
    l.car.updateMatrixWorld(true);
    v0.copy(p.carAt).applyMatrix4(l.car.matrixWorld);
    v0.y = this.solids.height(v0.x, v0.z, v0.y);
    p.car = null;
    const yaw = p.yaw;
    const pitch = p.pitch;
    p.place(v0, yaw);
    p.pitch = pitch;
    this.ride = null;
    this.began = true;
    this.landed = 0;
    if (!this.setup.first) this.events.onFeed('Take what you can. Any other lift takes you home.', 'info');
    const robbed = this.foes.find((x) => x instanceof Rival && this.owes(x.call));
    if (robbed) this.events.onFeed(`${robbed.name} is down here, and wants ${ownGun(robbed.name)!.name.toUpperCase()} back.`, 'bad');
    // The cabin goes back up without you.
    const up = (): void => {
      if (l.inside(p.pos)) this.later(3, up);
      else if (l.state === 'open') l.leave(false);
    };
    this.later(26, up);
  }

  public later(seconds: number, fn: () => void): void {
    this.pending.push({ at: this.time + seconds, fn });
  }

  private finish(outcome: 'EXTRACTED' | 'KIA'): void {
    if (this.over) return;
    this.over = true;
    const won = outcome === 'EXTRACTED';
    const { loot: gun } = this.player.arms;
    const all = [...this.bag, ...(gun ? [gun] : [])];
    const loot = won ? all : [];
    const value = loot.reduce((a, i) => a + i.value, 0) + (won ? this.scrap : 0);
    this.xp += won ? 220 + Math.round(value * 0.03) : 40;
    this.events.onFinished({
      outcome,
      mapId: 'stillwater_dam',
      mode: this.setup.mode,
      weather: this.setup.weather,
      durationSec: Math.round(this.time),
      extractedLoot: loot,
      securedLoot: this.pouch,
      lootValue: value,
      arcKills: this.kills.arc,
      rivalKills: this.kills.rival,
      trucesFormed: this.metrics.trucesFormed,
      xpEarned: Math.round(this.xp),
      insurancePayout: 0,
      metrics: this.metrics,
      causeOfDeath: won ? undefined : this.player.killer,
      scrap: won ? this.scrap : 0,
      found: won && this.works.hat ? ['helmet:hard'] : undefined,
      slipped: won ? undefined : all.filter((i) => isGear(i) && gear(gearKey(i))?.own).map(gearKey),
      freeKit: this.setup.free,
      medsLeft: { ...this.player.meds },
      bill: this.fx.furniture?.bill
    });
  }

  /** Gives up from the menu. */
  public abort(): void {
    if (this.over || !this.player.alive) return;
    this.player.die(null, 'giving up');
  }

  // ------------------------------------------------------------------ what enemies need (Arena)

  public light(p: THREE.Vector3, out: EntityLight): number {
    return this.valley.lightOn(p, out);
  }

  public mayPath(): boolean {
    return this.paths-- > 0;
  }

  public noise(p: THREE.Vector3, radius: number, from: Target | null, kind: NoiseKind): void {
    // Rain and wind swallow sound; fights between others carry less far.
    const loud = radius * (this.setup.weather === 'hurricane' ? 0.62 : 1) * (from === this.player ? 1 : 0.6) * NOISE[kind];
    const who = this.foes.filter((f) => f.alive && f !== from && f.pos.distanceToSquared(this.player.pos) < 76 * 76 && f.senses.hears(p, loud, from));
    if (!who.length) return;
    // Only the closest few come and look, the rest listen.
    who.sort((a, b) => apart(a.pos, p) - apart(b.pos, p));
    let busy = 0;
    for (const f of who) if (f.mode === 'fight' || f.mode === 'search') busy++;
    who.forEach((f, i) => {
      const curious = f.mode === 'fight' || f.mode === 'search' || i + busy < 4;
      f.senses.hear(p, loud, from, curious);
      if (kind === 'shot' && from && curious && apart(f.pos, p) < 15) f.senses.know(from, p);
    });
  }

  public shoot(s: ShotSpec): void {
    this.shots.add(s);
  }

  public blast(p: THREE.Vector3, radius: number, damage: number, from: Target | null, push = 5, hop = false, bare = false): void {
    if (!bare) {
      this.fx.explosion(p, radius / 5);
      this.sound.play(radius > 7 ? 'bigboom' : radius > 4 ? 'boom' : 'pop', p, 1, rnd(0.93, 1.05));
    }
    const pd = this.player.pos.distanceTo(p);
    this.fx.shake += Math.max(0, 1.1 - pd / (radius * 3.2));
    if (pd < radius * 1.1 && this.player.alive) this.sound.stun(0.9);
    if (from === this.player && radius > 4 && pd < 30) this.sound.quips.say('subtle', 1.4);
    for (const t of [...this.targets]) {
      if (!t.alive) continue;
      const own = t === from;
      if (from && !own && !enemies(from.team, t.team)) continue;
      if (own && t !== this.player) continue;
      t.center(v0);
      const d = Math.max(0, v0.distanceTo(p) - t.reach * 0.4);
      if (d > radius) continue;
      const open = this.solids.clear(p.x, p.y + 0.35, p.z, v0.x, v0.y, v0.z);
      const near = (1 - (d / radius) ** 1.5) * (open ? 1 : 0.22);
      const k = near * (own ? (hop ? 0.1 : 0.4) : 1);
      if (near <= 0.03) continue;
      v1.subVectors(v0, p);
      if (v1.lengthSq() < 1e-4) v1.set(0, 1, 0);
      v1.normalize();
      const dmg: Damage = { amount: damage * k, dir: v1.clone(), point: v0.clone(), zone: 'body', from, kind: 'blast', pen: 45, shield: 1, armor: 1 };
      const r = t.hurt(dmg);
      this.seenHit(dmg, t, r);
      if (t instanceof Foe) t.toss(v1, push * 1.5 * near, 10 * near);
      else t.vel.addScaledVector(v1, push * near);
      if (own && hop) this.player.toss(9.5 * near);
    }
    this.noise(p, 70, from, 'blast');
  }

  public alarm(from: Target, about: Target, at: THREE.Vector3, radius: number): void {
    for (const f of this.foes) {
      if (!f.alive || f === from || f.team !== from.team) continue;
      if (from instanceof Rival && !(f instanceof Rival && f.squad === from.squad)) continue;
      const d = apart(f.pos, from.pos);
      if (d > (f instanceof Warden && f.rapt ? BESIDE : radius)) continue;
      const place = at.clone();
      this.later(0.25 + d * 0.02 + Math.random() * 0.4, () => f.alive && f.senses.know(about, place));
    }
  }

  public say(who: Talker, line: Line): void {
    this.chatter.say(who, line);
  }

  public owes(name: string): boolean {
    const id = ownGun(name)?.id;
    const { arms } = this.player;
    return !!id && arms.all.some((g) => g.build.own === id);
  }

  public get guise(): string | null {
    return this.setup.outfit ?? null;
  }

  public mistaken(from: 'far' | 'near' | null): void {
    if (from) this.earn(30, 'Good disguise');
    // Close by they say hello at once, and that explains it.
    if (from !== 'near') this.events.onFeed(from ? 'They take you for somebody else. Act natural.' : 'They have looked twice.', from ? 'good' : 'bad');
  }

  public busted(who: Talker): void {
    const n = this.events.onCaught(who.call);
    this.earn(n ? 120 : 40, `Caught ${who.call}`);
    if (n) this.events.onFeed(`Grandma's album: ${n} of ${Object.keys(VOICES).length}`, 'good');
    this.events.onFeed(`${who.call}, ${VOICES[who.call].deed}`, 'good');
  }

  public killed(who: Target, by: Target | null): void {
    const mine = by === this.player;
    if (who instanceof Warden) {
      if (mine) {
        this.kills.arc++;
        this.metrics.arcKills++;
        const { fame } = who;
        this.earn(XP[who.kind] + (fame?.xp ?? 0), fame?.text ?? `${WARDEN[who.kind]} destroyed`);
        if (who.kind === 'mauler') this.metrics.leaperKilled = true;
        if (who.kind === 'bulwark') this.metrics.bastionKilled = true;
        if (this.player.stats.suppressed) this.metrics.suppressedKills++;
        const heart = heartOf(who.kind);
        this.leave([...(fame?.drops ?? []).map(makeItem), ...(heart ? [heart] : [])], who.pos);
      }
    } else if (who instanceof Rival) {
      if (mine) {
        this.kills.rival++;
        this.metrics.rivalKills++;
        this.earn(who.who ? 180 + Math.round(who.maxHp / 2) : 180, who.who ? `${who.name} has checked out` : `${who.name} is down`);
        if (this.player.stats.suppressed) this.metrics.suppressedKills++;
      }
    }
    if (mine) {
      const giant = isGiant(who);
      this.stop = Math.max(this.stop, T.hitStop.v * (giant ? 3 : 1));
      this.sound.play('kill', null, 0.7);
      this.events.onHit('kill');
      this.oddities.killed(who);
      this.knacks.killed(who);
      if (giant) this.sound.score.triumph();
      this.banter.beat(who);
      this.later(0.3, () => this.banter.cheer(who));
    }
  }

  public earn(n: number, text: string): void {
    this.xp += n;
    this.hud.tell({ kind: 'xp', n, text });
  }

  public tell(text: string, kind: 'info' | 'good' | 'bad'): void {
    this.events.onFeed(text, kind);
  }

  /** Lies in the wreck: walk there to take it. */
  private leave(items: LootItem[], p: THREE.Vector3): void {
    if (!items.length) return;
    const box = new LootBox('bag', 'MACHINE CORE', this.nav.snap(p.clone(), 0.5), Math.random() * 6, this, 1);
    box.items = items;
    this.boxes.push(box);
    this.shine(box);
  }

  public salvage(p: THREE.Vector3, n: number, kind: string): void {
    this.dropped.drop(p, n, kind);
  }

  public bagAt(p: THREE.Vector3, owner: string, gun: WeaponBuild, worn: Worn = {}, also: string[] = [], gadget: GadgetId | null = null): void {
    const box = new LootBox('bag', `${owner.toUpperCase()}'S PACK`, p, Math.random() * 6, this, 1);
    // What they carried is there to be taken: the gun, or a part of it. A gun of their own is always there, and lies on top.
    const on = (['optic', 'muzzle', 'barrel', 'mag'] as const).filter((k) => suits(gun.platform, k, gun[k])).map((k) => `${k}:${gun[k]}`);
    const parts = [`gun:${gun.platform}`, ...on].filter((k) => gear(k)!.price > 0);
    if (!gun.own && gear(parts[0])?.kind === 'gun' && Math.random() < 0.5) box.items.unshift(gearItem(parts[0]));
    else if (!gun.own && parts.length && Math.random() < 0.8) box.items.unshift(gearItem(parts[Math.floor(Math.random() * parts.length)]));
    // Now and then something they wore as well.
    const clothes = Object.values(worn).map(keyOf).filter((k) => gear(k)?.price);
    if (clothes.length && Math.random() < 0.3) box.items.unshift(gearItem(clothes[Math.floor(Math.random() * clothes.length)]));
    if (gadget && gear(`gadget:${gadget}`)?.price) box.items.unshift(gearItem(`gadget:${gadget}`));
    box.items.unshift(...also.map(makeItem));
    if (gun.own) box.items.unshift(gearItem(`gun:${gun.own}`));
    this.boxes.push(box);
    this.fx.scatter(v0.copy(p).setY(p.y + 1));
    if (also.length || gun.own) this.shine(box);
  }

  /** A light stands over it until somebody has taken what is in it. */
  private shine(box: LootBox): void {
    const best = finest(box.items);
    const again = (): void => {
      if (!box.items.length) return;
      this.fx.pillar(v0.copy(box.pos), GLEAM[best] ?? '#8fd0ff', 26, 5, 1);
      this.later(4.2, again);
    };
    this.later(2.2, again);
  }

  // ------------------------------------------------------------------ who is here

  public add(f: Foe): void {
    this.foes.push(f);
  }

  public addWarden(kind: MachineKind, at: THREE.Vector3): Foe | null {
    const f = makeWarden(kind, this);
    f.place(this.nav.snap(at.clone(), f.spec.wide), Math.random() * 6.28);
    this.add(f);
    return f;
  }

  public addSquad(team: 'hostile' | 'neutral', n: number, at: THREE.Vector3): Rival[] {
    const sq = this.squad(team);
    for (let i = 0; i < n; i++) this.addRival(sq, v0.set(at.x + rnd(-1.6, 1.6), at.y, at.z + rnd(-1.6, 1.6)));
    return sq.members;
  }

  public squad(team: 'hostile' | 'neutral'): Squad {
    const sq = new Squad(this.setup.mode === 'ceasefire' ? 'neutral' : team);
    this.squads.push(sq);
    return sq;
  }

  public addRival(squad: Squad, at: THREE.Vector3, who?: Somebody): Rival {
    const r = new Rival(this, this.rack, squad, who);
    r.place(this.nav.snap(at.clone(), 0.7));
    this.add(r);
    return r;
  }

  public notify(text: string): void {
    this.events.onFeed(text, 'info');
  }

  // ------------------------------------------------------------------ the player's gun and pain

  private wirePlayer(): void {
    const p = this.player;
    p.onShot = (dir, from, muzzle) => (GUNS[p.loadout.weapon.platform].fires === 'bullet' ? this.bullet(dir, from, muzzle) : this.arsenal.fire(dir, from, muzzle));
    p.onFired = (dir, muzzle) => {
      this.arsenal.fired(dir, muzzle);
      this.oddities.fired(dir, muzzle);
      this.knacks.fired();
      this.banter.fired(dir);
    };
    p.onSpend = () => this.oddities.forgets() || this.knacks.free();
    p.onLoading = () => this.oddities.loading();
    p.onLoaded = (n) => {
      this.oddities.loaded(n);
      this.knacks.loaded(n);
    };
    p.onArm = () => {
      this.oddities.refit();
      this.knacks.refit();
      this.events.onArm();
    };
    p.onHurt = (d, dealt, shield) => {
      this.stage.hurt = Math.min(0.85, this.stage.hurt + (shield ? 0.12 : 0.28) + dealt * 0.006);
      if (d.kind !== 'fire') this.fx.shake += Math.min(0.35, dealt * 0.012);
    };
    p.onDeath = (by, how) => {
      this.slow = 0.35;
      this.sound.stun(1);
      this.sound.play('fallen', null, 0.7);
      this.sound.play('backspin', null, 0.7);
      this.later(0.4, () => this.sound.play('lose', null, 0.8));
      if (talks(by) && by.alive) this.later(0.2, () => this.say(by, 'won'));
      this.events.onFeed(by ? `Taken down by ${by.name}` : `Lost to ${how}`, 'bad');
      this.hud.closeAll = true;
    };
    p.onEmpty = () => {
      if (p.arms.backLeft) {
        p.arms.swap();
        return;
      }
      this.events.onFeed('No rounds left. FIRE hits people now. AMMO crates have more: follow the sign.', 'bad');
      this.sound.quips.say('dry', 0.2);
    };
  }

  /** One bullet of the player: who does it meet first? */
  private bullet(dir: THREE.Vector3, from: THREE.Vector3, muzzle: THREE.Vector3): void {
    const S = this.solids;
    const p = this.player;
    const st = p.stats;
    const max = 170;
    let wall = S.ray(from.x, from.y, from.z, dir.x, dir.y, dir.z, max);
    let far = wall ? wall.dist : max;
    let kind = wall ? wall.kind : Surface.Ground;
    if (wall) n0.set(wall.nx, wall.ny, wall.nz);
    // What is on the player's side ducks.
    let hit = firstTarget(this.targets, from, dir, far, (t) => t.team === 'player', 0.035);
    v0.copy(from).addScaledVector(dir, hit ? hit.dist : far);
    // Something right in front of the barrel stops the bullet, although the eye sees past it.
    v1.subVectors(v0, muzzle);
    const d = v1.length();
    v1.divideScalar(d || 1);
    if (d > 1) {
      const near = S.ray(muzzle.x, muzzle.y, muzzle.z, v1.x, v1.y, v1.z, Math.min(d - 0.3, 1.6));
      if (near) {
        wall = near;
        far = near.dist;
        kind = near.kind;
        n0.set(near.nx, near.ny, near.nz);
        hit = null;
        v0.copy(muzzle).addScaledVector(v1, near.dist);
      }
    }
    const at = v0.clone();
    this.fx.shot(muzzle, at, 2, THREE.MathUtils.clamp(st.fleshDamage / 28, 0.35, 4));
    this.gadgets.shot(muzzle, at);
    if (hit) this.land(at, dir, hit.target, hit.zone, hit.dist, 1);
    else {
      this.arsenal.missed(wall && at, dir);
      this.oddities.missed(at);
      this.knacks.missed(at);
      if (wall) {
        this.fx.impact(v0, n0, kind, st.pellets > 1 ? 0.55 : 1);
        this.sound.impact(v0, kind);
        this.knacks.wall(at, dir, n0);
        // Bullets that strike close make enemies duck and look.
        for (const f of this.foes) if (f.alive && f.pos.distanceToSquared(at) < 9) f.senses.hear(p.pos, 90, p);
      }
    }
    if (hit || wall) this.oddities.drill(at, dir, hit?.target ?? null, kind, hit?.dist ?? far);
    if ((!st.suppressed || Math.random() < 0.6) && !this.oddities.trace(muzzle, at)) this.fx.tracer(muzzle, at, st.tracerColor, 4.2);
  }

  /** A bullet meets somebody after `far` metres. `force`: what is left of it. */
  private land(point: THREE.Vector3, dir: THREE.Vector3, target: Target, zone: string, far: number, force: number): void {
    const p = this.player;
    const st = p.stats;
    const reach = GUNS[p.loadout.weapon.platform].reach;
    const fall = Math.max(0.42, 1 - Math.max(0, far - reach) / (reach * 2.6));
    const dmg: Damage = {
      amount: st.fleshDamage * T.damage.v * fall * force * this.arsenal.boost * this.oddities.boost(target),
      dir: dir.clone(),
      point: point.clone(),
      zone,
      from: p,
      kind: 'bullet',
      gun: true,
      pen: st.penPower,
      shield: st.shieldMult,
      armor: st.arcArmorMult
    };
    this.knacks.aim(dmg, target);
    const r = target.hurt(dmg);
    this.seenHit(dmg, target, r);
    this.arsenal.hit(dmg, target, r, far);
    this.oddities.hit(point);
  }

  /** Shows a hit: sparks, sounds, the marks round the reticle. */
  private seenHit(d: Damage, t: Target, r: HitResult): void {
    if (r.feel === 'none') return;
    const mine = d.from === this.player;
    if (t instanceof Warden) {
      if (d.kind === 'bullet') this.fx.clang(d.point, d.dir, r.feel === 'weak');
      if (d.kind === 'bullet' && !mine && t.pos.distanceTo(this.player.pos) < 24) this.sound.play('plate', d.point, 0.5, rnd(0.8, 1.2));
    } else if (d.kind === 'bullet') this.fx.thud(d.point, d.dir, r.feel === 'shield');
    if (r.broke && mine) {
      if (r.broke.startsWith('rotor')) this.metrics.waspRotorsBroken++;
      if (r.broke.startsWith('pod')) this.metrics.bastionTurretsBroken++;
    }
    if (!mine || t === this.player) return;
    if (d.gun) this.knacks.hit(d, t, r);
    this.lastHit = { t, age: 0 };
    if (r.killed) return;
    const kind = r.feel === 'weak' ? 'weak' : r.feel === 'shield' ? 'shield' : r.feel === 'plate' ? 'plate' : 'hit';
    this.sound.play(kind === 'shield' ? 'shieldhit' : kind, null, kind === 'weak' ? 0.6 : 0.42, rnd(0.95, 1.05));
    if (kind === 'weak' && t instanceof Warden) this.sound.quips.say('weak', 0.15);
    this.events.onHit(kind);
  }

  // ------------------------------------------------------------------ loot

  /** Places across and down: the backpack decides. */
  public get bagSize(): readonly [number, number] {
    return this.player.perks.bag;
  }

  public get pocketSize(): readonly [number, number] {
    return this.player.perks.pocket;
  }

  private takeScrap(kind: string, p: THREE.Vector3): void {
    const worth = { skitter: 25, shrike: 45, cinder: 55, wrecker: 45, mauler: 80, bulwark: 130 }[kind as MachineKind] ?? 25;
    this.paid(worth);
    this.xp += 2;
    this.player.arms.refill(0.068);
    this.sound.play('scrap', null, 0.5, rnd(0.9, 1.15));
    void p;
  }

  private paid(worth: number): void {
    this.scrap += worth;
    this.hud.tell({ kind: 'scrap', worth });
  }

  public take(boxId: string, itemId: string, toPouch = false): boolean {
    const b = this.boxes.find((x) => x.id === boxId);
    const i = b?.items.findIndex((x) => x.id === itemId) ?? -1;
    if (!b || i < 0) return false;
    if (!this.stow(b.items[i], toPouch)) return false;
    const [item] = b.items.splice(i, 1);
    this.sound.play('take', null, 0.6);
    this.taken(item);
    return true;
  }

  /** Something out of a case or a pack is the player's now. */
  private taken(item: LootItem): void {
    // There is only one of it: whoever lies there does not hold it any longer.
    if (isGear(item)) for (const f of this.foes) if (f instanceof Rival && !f.alive && f.own && gearKey(item) === `gun:${f.own.id}`) f.disarm();
    this.banter.took(item);
    this.xp += 6;
    this.hud.tell({ kind: 'item', item });
  }

  /** Takes a gun into the hands at once, out of a pack or out of the player's own bag. The one it takes the place of goes where it was. */
  public wield(itemId: string, boxId?: string): boolean {
    const from = boxId ? this.boxes.find((x) => x.id === boxId)?.items : [this.bag, this.pouch].find((x) => x.some((i) => i.id === itemId));
    const i = from?.findIndex((x) => x.id === itemId) ?? -1;
    const item = from?.[i];
    if (!from || !item || !isGun(item) || !this.player.alive || this.player.armful) return false;
    const old = this.player.arms.use(item);
    // All guns take up the same room.
    from.splice(i, 1, ...(old ? [{ ...old, gx: item.gx, gy: item.gy, rotated: item.rotated }] : []));
    if (boxId) this.taken(item);
    return true;
  }

  /** Finds room for something in the bag or in the inner pocket. */
  private stow(item: LootItem, toPouch: boolean): boolean {
    const full = toPouch ? pack([...this.pouch, item], ...this.pocketSize) : pack([...this.bag, item], ...this.bagSize);
    if (!full) {
      this.sound.play('deny', null, 0.6);
      this.sound.quips.say('full', 0.2);
      return false;
    }
    if (toPouch) this.pouch = full;
    else this.bag = full;
    return true;
  }

  /** Between the bag and the inner pocket. What is in the pocket comes home even if the player does not. */
  public shift(itemId: string): boolean {
    const inBag = this.bag.some((x) => x.id === itemId);
    const from = inBag ? this.bag : this.pouch;
    const item = from.find((x) => x.id === itemId);
    if (!item || !this.stow(item, inBag)) return false;
    if (inBag) this.bag = this.bag.filter((x) => x.id !== itemId);
    else this.pouch = this.pouch.filter((x) => x.id !== itemId);
    this.sound.play('take', null, 0.5);
    return true;
  }

  /** Leaves something on the ground. */
  public drop(itemId: string): void {
    const item = [...this.bag, ...this.pouch].find((x) => x.id === itemId);
    if (!item) return;
    this.bag = this.bag.filter((x) => x.id !== itemId);
    this.pouch = this.pouch.filter((x) => x.id !== itemId);
    const p = this.player.pos;
    let box = this.boxes.find((b) => b.label === 'LEFT BEHIND' && b.pos.distanceTo(p) < 2.5);
    if (!box) {
      box = new LootBox('bag', 'LEFT BEHIND', this.nav.snap(p.clone(), 0.5), Math.random() * 6, this, 1);
      box.items = [];
      box.opened = true;
      this.boxes.push(box);
    }
    box.items.push(item);
    this.sound.play('land', null, 0.3);
  }

  public worth(): number {
    return this.bag.reduce((a, i) => a + i.value, 0) + (this.player.arms.loot?.value ?? 0) + this.scrap;
  }

  // ------------------------------------------------------------------ talking

  private talk(): void {
    const p = this.player;
    let best: Rival | null = null;
    let near = 30;
    for (const f of this.foes) {
      if (!(f instanceof Rival) || !f.alive) continue;
      const d = f.pos.distanceTo(p.pos);
      if (d < near) {
        near = d;
        best = f;
      }
    }
    if (!best) return;
    const b = best;
    b.hail();
    const words = this.sound.quips.say(b.squad.truce ? 'together' : 'ask');
    // Without the voice the words are at least on the screen.
    if (!words) this.hud.caption(p, b.squad.truce ? LINES.close : LINES.easy);
    // They make up their minds at once, but they let the player finish.
    const answer = (line: Line): void => this.later(Math.max(0, words - 0.8), () => b.alive && this.say(b, line));
    this.later(0.9, () => {
      const q = b.squad;
      if (!b.alive || q.truce) return;
      // With somebody's gun in one's hands there is nothing to talk about.
      const owed = q.alive().some((m) => this.owes(m.call));
      // Clothes are one thing, a voice is another.
      if (q.mixup.on && (owed || Math.random() < 0.4)) {
        q.mixup.end(this);
        return;
      }
      if (q.team === 'neutral' && !owed) {
        q.truce = true;
        this.metrics.trucesFormed++;
        this.earn(90, 'Truce');
        answer('yes');
        this.events.onFeed('TRUCE: they fight beside you', 'good');
      } else if (!owed && !q.betrayed && Math.random() < (b.hp < b.maxHp * 0.6 ? 0.6 : 0.34)) {
        q.turn('neutral');
        q.truce = true;
        this.metrics.trucesFormed++;
        this.earn(90, 'Truce');
        answer('yes');
        this.events.onFeed('TRUCE: they let you go', 'good');
      } else answer('no');
      q.betrayed = q.betrayed || q.team === 'hostile';
    });
  }

  private talker(): Rival | null {
    for (const f of this.foes) if (f instanceof Rival && f.alive && !f.squad.truce && !f.squad.betrayed && apart(f.pos, this.player.pos) < 26) return f;
    return null;
  }

  // ------------------------------------------------------------------ every frame

  public update(real: number, c: Controls, camera: THREE.PerspectiveCamera): void {
    this.frame++;
    this.paths = 2;
    const step = Math.min(0.05, real);
    this.stop -= step;
    const dt = step * (this.stop > 0 ? 0.06 : this.slow);
    this.time += dt;
    const p = this.player;
    for (let i = this.pending.length - 1; i >= 0; i--) {
      if (this.time < this.pending[i].at) continue;
      const [x] = this.pending.splice(i, 1);
      x.fn();
    }
    this.rideOn(dt, c, camera);
    // The hands decide first: a throw is called off by whatever else they are asked for.
    this.gadgets.hands(dt, c);
    this.melee.hands(dt, c);
    if (this.began && p.alive && !this.ride) this.interact(dt, c);
    if (c.talk && p.alive) this.talk();

    this.arriving(dt);

    // Who is awake.
    this.targets = [p];
    for (const f of this.foes) if (f.alive && f.pos.distanceToSquared(p.pos) < 74 * 74) this.targets.push(f);

    // The cabin moves first: whoever stands in it, and the camera, goes with it.
    this.entry.update(dt);
    for (const l of this.lifts) l.update(dt);
    this.works.update(dt);
    this.town.update(dt);
    p.car?.updateMatrixWorld();
    p.update(dt, c, camera);
    this.melee.update();
    camera.updateMatrixWorld();
    if (p.brink && this.atEdge < 0.5 && (this.atEdge += dt) >= 0.5) this.events.onFeed('That is a long way down. Run or roll to jump.', 'info');
    this.enemies(dt);
    this.town.after(dt);
    this.shots.update(dt);
    this.arsenal.update(dt);
    this.kit.update(dt);
    this.oddities.update(dt);
    this.gadgets.update(dt);
    this.knacks.update(dt);
    this.dropped.update(dt, p.pos, p.alive);
    for (const b of this.boxes) b.update(dt, p.pos);
    this.ammo.update(dt, p.pos);
    if (this.began && p.alive) this.director.update(dt);
    dressAhead(this.rack);
    this.sky(dt, camera);
    this.effects(dt, camera);

    if (!p.alive) {
      this.slow = Math.min(1, this.slow + real * 0.12);
      if (p.deadFor > 1.7) this.fade = Math.min(1, (p.deadFor - 1.7) / 1.1);
      if (p.deadFor > 2.9) this.finish('KIA');
    }
    this.stage.hurt = Math.max(0, this.stage.hurt - real * 1.5);
    this.stage.faint = p.alive ? Math.max(0, 1 - p.hp / 38) : 1;
    this.stage.frost = Math.min(1, this.frost / 90);
    this.stage.eyes = p.eyes;
    this.sound.listener(camera.position, camera.getWorldDirection(v0));
    this.chatter.update(Math.min(0.25, real), this.foes, this.squads, camera, this.began && p.alive && !this.ride);
    this.stage.inset = this.portrait.show(p.alive && !this.ride ? this.hud.meeting : null) ? this.portrait : null;
    this.music();
    this.report(real, camera);
    this.banter.update(dt);
  }

  private effects(dt: number, camera: THREE.PerspectiveCamera): void {
    const { fx, stage } = this;
    fx.eye.copy(camera.position);
    camera.getWorldDirection(fx.front);
    this.wide = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    this.cone = Math.atan(this.wide * Math.hypot(1, camera.aspect)) + 0.17;
    camera.getWorldDirection(this.look);
    fx.much = { low: 0.45, medium: 0.75, high: 1 }[stage.detail];
    fx.update(dt);
    const k = options.shakeOff ? 0.25 : 1;
    stage.flash = fx.flash * k;
    stage.punch = fx.punch * k;
    stage.waves = fx.waves;
  }

  /** Tells the band what is going on. */
  private music(): void {
    // The rehearsal behind the loading picture is over by then.
    if (this.time < 0.15) return;
    const m = this.sound.score;
    const p = this.player;
    let x = 0.05;
    for (const f of this.foes) {
      if (!f.alive) continue;
      const n = f.notice();
      const d = f.pos.distanceTo(p.pos);
      if (d > 62) continue;
      if (f.mode === 'fight' && f.track?.target === p) {
        x = Math.max(x, d < 45 ? 1 : 0.7);
        if (isGiant(f)) this.meet(f);
      } else if (n > 0.3) x = Math.max(x, 0.5);
      else if (f.mode === 'fight') x = Math.max(x, 0.4);
    }
    if (this.town.train.goal || this.lifts.some((l) => l.state !== 'away')) x = Math.max(x, 0.75);
    m.enter(!p.alive ? 'lost' : !this.ride ? 'raid' : this.ride.up ? 'up' : 'ride');
    m.tension = x;
    m.wild = this.setup.weather === 'hurricane' || this.time < this.circus;
    const doors = Math.min(this.town.train.eta, ...this.lifts.map((l) => (l.state === 'coming' ? l.eta() : l.state === 'open' || l.state === 'closing' ? 0 : Infinity)));
    m.doors = doors < Infinity ? doors : -1;
    m.faint = Math.max(0, 1 - p.hp / 38) * 0.5;
  }

  /** One of the giants has it in for the player: send in the clowns. */
  private meet(f: Foe): void {
    this.circus = this.time + 8;
    if (this.met.has(f)) return;
    this.met.add(f);
    this.sound.quips.say(isGiant(f) && f.kind === 'bulwark' ? 'bulwark' : 'giant', 1.6);
  }

  /** Is there anything of them in sight? Looks first at what was in sight the last time, and last at where all will be in a moment. */
  private sees(f: Foe, at: THREE.Vector3): boolean {
    const e = this.fx.eye;
    const man = f instanceof Rival;
    const half = (man ? (f.alive ? 0.3 : 0.7) : f.reach * 0.85) / Math.max(0.1, Math.hypot(at.x - e.x, at.z - e.z));
    const tall = man ? (f.alive ? 0.6 : 0.2) : f.reach * 0.6;
    const x = (at.z - e.z) * half;
    const z = (e.x - at.x) * half;
    // Not into the ground, unless they fly.
    const low = at.y > f.pos.y ? f.pos.y + 0.15 : -99;
    const clear = ([i, j]: readonly [number, number]) => this.solids.clear(e.x, e.y, e.z, at.x + x * i, Math.max(low, at.y + tall * j), at.z + z * i);
    if (clear(SPOTS[f.inSight])) return true;
    const spot = SPOTS.findIndex(clear);
    if (spot >= 0) f.inSight = spot;
    const v = this.player.vel;
    return spot >= 0 || this.solids.clear(e.x + v.x * 0.2, e.y, e.z + v.z * 0.2, at.x + f.vel.x * 0.25, at.y, at.z + f.vel.z * 0.25);
  }

  /** Draws only what can be seen of somebody, and few triangles from far away. Returns whether walls hide them. */
  private show(f: Foe): boolean {
    f.center(v0);
    const far = Math.max(0.5, v0.distanceTo(this.fx.eye));
    // Whoever comes into the picture is looked for at once, the others now and then.
    const watched = v1.copy(v0).sub(this.fx.eye).angleTo(this.look) < this.cone + f.reach / far;
    if ((watched && !f.watched) || (this.frame + f.id) % (watched ? 3 : 8) === 0) if (this.sees(f, v0)) f.glimpsed = this.time;
    f.watched = watched;
    const lost = this.time - f.glimpsed > 0.5;
    // In the sun one can see the shadow of somebody round the corner.
    f.body.visible = !lost || (far < 26 && !this.valley.inside(f.pos));
    const size = f.reach / (far * this.wide);
    if (f.step < NEAR.length && size < NEAR[f.step] * 0.92) f.step++;
    else if (f.step > 0 && size > NEAR[f.step - 1] * 1.08) f.step--;
    f.detail(f.step, lost);
    return lost;
  }

  private enemies(dt: number): void {
    const p = this.player.pos;
    let bodies = 0;
    for (let i = this.foes.length - 1; i >= 0; i--) {
      const f = this.foes[i];
      const d = f.pos.distanceTo(p);
      if (!f.alive) {
        bodies++;
        if (f.deadFor > 60 || (bodies > 7 && d > 18) || (f.deadFor > 20 && d > 60)) {
          f.dispose();
          this.foes.splice(i, 1);
          continue;
        }
      } else if (d > 76) {
        // Far away nobody moves until somebody is near enough to notice.
        f.draw(0);
        this.show(f);
        continue;
      }
      const lost = this.show(f);
      if (lost && f.alive && f.post && f.mode === 'patrol' && !f.sent && !(f instanceof Warden && f.late) && apart(f.pos, p) > 24) continue;
      // Far ones think half as often.
      if (d > 48) {
        if ((this.frame + f.id) % 2) f.update(dt * 2);
      } else f.update(dt);
    }
  }

  private rideOn(dt: number, c: Controls, camera: THREE.PerspectiveCamera): void {
    const r = this.ride;
    if (!r) return;
    const p = this.player;
    if (!r.up) {
      if (this.entry.state === 'open' && this.entry.doors > 0.55) this.endRideIn();
      return;
    }
    const t = r.by.time;
    // Home alive: a last look back over the valley through the doors, unless the player looks somewhere else, and somebody has rockets left.
    if (t > 0.9) {
      if (c.lookX || c.lookY) this.turns = false;
      if (this.turns) {
        const k = 1 - Math.exp(-2.8 * dt);
        const off = r.by.back - p.yaw;
        p.yaw += Math.atan2(Math.sin(off), Math.cos(off)) * k;
        p.pitch += (-0.06 - p.pitch) * k;
      }
    }
    if (t > 1.5 + this.cheers * 0.36 && this.cheers < 10) {
      // As high as one can see out of the windows.
      const at = this.fx.beyond(v0.copy(camera.position).addScaledVector(camera.getWorldDirection(v1), 14), -0.06, 0.12);
      this.fx.firework(at, CHEERS[this.cheers++ % CHEERS.length], rnd(0.9, 1.3));
      if (this.cheers % 2) this.sound.play('firework', at, 0.9);
    }
    if (t > r.by.long - 1.2) this.fade = Math.min(1, this.fade + dt * 0.9);
    if (t > r.by.long) {
      p.frozen = true;
      this.finish('EXTRACTED');
    }
  }

  /** Off home, in this seat, with the eyes there: both as the thing one rides in measures. */
  public board(ride: Ride, seat: THREE.Vector3, eye?: THREE.Vector3): void {
    const p = this.player;
    this.ride = { by: ride, up: true };
    p.carAt.copy(seat);
    if (eye) p.carEye.copy(eye);
    p.car = ride.car;
    p.stopTask();
    this.sound.play('win', null, 0.8);
    this.shots.clear();
    this.gadgets.clear();
  }

  /** Everybody has heard that somebody wants to leave from here. */
  public besiege(at: Station, waves?: number): void {
    this.director.onLift(at, waves);
  }

  private interact(dt: number, c: Controls): void {
    const p = this.player;
    this.hud.prompt = null;
    // The lift: walk in and wait for the doors.
    let inCar: Lift | null = null;
    for (const l of this.lifts) {
      if ((l.state === 'open' || l.state === 'closing') && l.inside(p.pos)) inCar = l;
      if (l.state === 'open' && !inCar && l.time > LIFT_STAY && !this.last) l.leave(false);
    }
    if (inCar) {
      if (inCar.state === 'open') {
        inCar.state = 'closing';
        inCar.time = 0;
        this.closing = LIFT_SHUT;
        this.sound.play('beep', null, 0.7);
      }
      const before = Math.ceil(this.closing);
      this.closing -= dt;
      if (Math.ceil(this.closing) < before && this.closing > 0) this.sound.play('beep', null, 0.6);
      if (this.closing <= 0) {
        inCar.leave(true);
        inCar.car.updateMatrixWorld(true);
        inCar.car.worldToLocal(v0.copy(p.pos));
        this.board(inCar, v0.set(THREE.MathUtils.clamp(v0.x, -0.3, 0.5), 0, 0.5));
        return;
      }
    } else {
      for (const l of this.lifts) {
        if (l.state === 'closing') {
          l.state = 'open';
          l.time = Math.min(l.time, LIFT_STAY - 12);
        }
      }
      this.closing = 0;
    }

    // Things within reach: the closest one in front.
    let best: { label: string; kind: string; sign: THREE.Vector3; act: () => void } | null = null;
    let top = Infinity;
    const fx = -Math.sin(p.yaw);
    const fz = -Math.cos(p.yaw);
    const offer = (at: THREE.Vector3, reach: number, kind: string, label: string, act: () => void, sign = at): void => {
      const dx = at.x - p.pos.x;
      const dz = at.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > reach || Math.abs(at.y - p.pos.y) > 2) return;
      const s = d - (dx * fx + dz * fz) / (d + 0.3);
      if (s < top) {
        top = s;
        best = { label, kind, sign, act };
      }
    };
    for (const b of this.boxes) {
      if (b.empty) continue;
      offer(b.pos, 2.1, b.kind === 'bag' ? 'bag' : 'case', b.opened ? 'LOOK INSIDE' : b.kind === 'safe' ? 'CRACK IT' : b.kind === 'light_bulb' ? 'UNSCREW IT' : b.kind === 'microwave' ? 'GRAB IT' : 'OPEN', () => this.open(b), b.sign);
    }
    for (const l of this.lifts) if (l.canCall()) offer(l.lever, 2.2, 'lift', 'CALL THE LIFT', () => this.callLift(l));
    if (this.began && !this.entry.passenger && this.entry.state === 'away') offer(this.entry.lever, 2.2, 'lift', 'OUT OF ORDER', () => this.spent());
    this.ammo.offers(offer);
    this.works.offers(offer);
    this.town.offers(offer);
    const pick = best as { label: string; kind: string; sign: THREE.Vector3; act: () => void } | null;
    if (pick && !p.task) {
      this.hud.prompt = { label: pick.label, kind: pick.kind, at: pick.sign.clone() };
      if (c.use) pick.act();
    }
  }

  private open(b: LootBox): void {
    const p = this.player;
    this.found.add(b);
    if (b.opened) {
      this.events.onOpen(b);
      return;
    }
    const safe = b.kind === 'safe';
    const long = safe ? 4.4 : b.kind === 'bag' ? 0.7 : 1.1;
    this.sound.play('latch', b.pos, 0.8);
    p.start(safe ? 'CRACKING THE SAFE' : 'OPENING', long, () => {
      b.opened = true;
      this.metrics.cratesSearched++;
      this.earn(safe ? 80 : 20, safe ? 'Safe cracked' : 'Searched');
      if (b.kind !== 'bag') this.sound.play('lid', b.pos, 0.9, safe ? 0.6 : 1);
      const light = GLEAM[finest(b.items)];
      if (light) {
        this.fx.pillar(v0.copy(b.pos), light, 18, 3, 0.9);
        this.sound.play('rare', null, 0.6);
      }
      this.events.onOpen(b);
      this.works.opened(b);
      this.town.opened(b);
      this.noise(b.pos, 9, p, 'thing');
    }, 1.2);
    p.person.gesture('use', long);
    // A safe wants to be talked to. Everybody on the floor hears it.
    const task = p.task;
    if (safe) for (let t = 0.5; t < long; t += 0.55) this.later(t, () => p.task === task && this.crank(b));
  }

  private crank(b: LootBox): void {
    this.sound.play('latch', b.pos, 0.55, rnd(0.7, 1.5));
    this.noise(b.pos, 13, this.player, 'thing');
  }

  private callLift(l: Lift): void {
    const p = this.player;
    p.start('CALLING THE LIFT', 1.3, () => {
      l.call(p.perks.lift);
      this.kit.called();
      this.noise(l.beacon, 78, p, 'lift');
      this.besiege(l);
    }, 1.3);
    p.person.gesture('use', 1.3);
  }

  /** Weather, wind, light and the clock. */
  private sky(dt: number, camera: THREE.PerspectiveCamera): void {
    const p = this.player;
    const w = this.setup.weather;
    if (this.began && !this.ride && p.alive) this.left -= dt;
    this.shelterWait -= dt;
    if (this.shelterWait <= 0) {
      this.shelterWait = 0.3;
      const { data } = this.valley;
      const home = this.valley.inside(p.pos);
      p.indoors = !!home;
      const room = home?.place(p.pos) ?? null;
      const hut = data.shelters.find((q) => Math.abs(p.pos.x - q[0]) < q[2] && Math.abs(p.pos.z - q[1]) < q[3]);
      const lift = data.stations.find((q) => Math.hypot(p.pos.x - q.center[0], p.pos.z - q.center[2]) < 6);
      this.shelter = room ?? (lift ? `LIFT ${lift.sign}` : hut ? hut[4] : null);
      // The roof garden has a name but no roof.
      this.dry = room ? home!.roofed(p.pos.y) : !!this.shelter;
      this.sound.around(this.dry && !this.ride ? this.walls(p.pos) : null);
      p.hidden = false;
      if (p.crouched) for (const b of this.valley.data.bushes) if (Math.hypot(p.pos.x - b[0], p.pos.z - b[2]) < 0.95 * b[3] + 0.35) p.hidden = true;
    }
    if (Math.random() < dt * 0.4) this.gustGoal = Math.random();
    this.gust += (this.gustGoal - this.gust) * (1 - Math.exp(-0.7 * dt));
    if (this.began && !this.ride && p.alive && !p.perks.dry) {
      if (w === 'cold_snap') {
        const warm = this.dry || this.fires.some((f) => f.p.distanceTo(p.pos) < 5.5);
        this.frost = THREE.MathUtils.clamp(this.frost + (warm ? -15 : 1.9) * dt, 0, 100);
        if (this.frost > 78) p.wound(1.6 * dt, 'the cold');
      }
      if (w === 'hurricane' && this.gust > 0.72 && !this.dry) p.shield = Math.max(0, p.shield - 1.6 * dt);
    }
    if (w === 'hurricane') {
      this.storm -= dt;
      if (this.storm <= 0) {
        this.storm = rnd(7, 15);
        this.valley.lightning(1);
        this.bolt(camera);
        this.later(0.09, () => this.valley.lightning(0.25));
        this.later(0.16, () => this.valley.lightning(0.9));
        this.later(0.3, () => this.valley.lightning(0));
      }
      if (this.thunder > 0) {
        this.thunder -= dt;
        if (this.thunder <= 0) this.sound.play('thunder', null, rnd(0.6, 0.9), rnd(0.8, 1.1));
      }
    }
    const indoors = this.dry && !this.ride;
    const blow = w === 'hurricane' ? 0.5 + 0.4 * this.gust : w === 'cold_snap' ? 0.34 + 0.2 * this.gust : 0.16 + 0.1 * this.gust;
    this.wind.set(null, blow * (indoors ? 0.45 : 1) * (this.ride ? 1.25 : 1), w === 'hurricane' ? 1.25 : 1);
    this.rain?.set(null, indoors ? 0.2 : 0.42, indoors ? 0.8 : 1);
    this.river.set(v0.set(THREE.MathUtils.clamp(p.pos.x, -24, 24), 0, -62), 0.5);
    this.burn(dt);
    if (w !== 'clear') {
      this.lookUp -= dt;
      if (this.lookUp <= 0) {
        // Roofs, the bridge and the cabin keep the weather off.
        this.lookUp = 0.12;
        const at = camera.position;
        this.covered = !!this.ride || !!p.car || this.dry || !!this.solids.ray(at.x, at.y, at.z, 0, 1, 0, 14, undefined, false);
      }
      this.fx.weather(w === 'hurricane' ? 'rain' : 'snow', camera.position, blowing.set(0.13 + this.gust * 0.4, 0.09 + this.gust * 0.22), dt, this.covered);
      this.fx.gale?.update(dt, this.gust, this.covered);
    }
    this.valley.update(dt, p.pos, camera, w === 'hurricane' ? 0.5 + this.gust : w === 'cold_snap' ? 0.3 : this.gust * 0.12);

    // The last lift.
    if (this.began && p.alive && !this.ride) {
      if (!this.last && this.left < 75) {
        this.last = true;
        const lifts = this.lifts.filter((l) => !l.dead);
        this.events.onFeed(`LAST CALL: ${{ 2: 'both', 3: 'all three' }[lifts.length] ?? 'all four'} lifts come down one more time`, 'bad');
        for (const l of lifts) {
          if (l.state === 'away' || l.state === 'leaving') {
            l.state = 'away';
            l.rest = 0;
            l.call();
          }
        }
        this.noise(p.pos, 90, p, 'lift');
      }
      if (this.left <= 0) {
        this.left = 0;
        for (const l of this.lifts) if (l.state === 'open') l.leave(false);
        p.die(null, 'missing the last lift');
      }
    }
  }

  /** How far the walls around a place are, in metres, over the furniture and the doors. A long corridor does not count as a hall. */
  private walls(p: THREE.Vector3): number {
    let sum = 0;
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      sum += this.solids.ray(p.x, p.y + 2.3, p.z, Math.sin(a), 0, Math.cos(a), 12)?.dist ?? 12;
    }
    return sum / 6;
  }

  /** Braziers, and what still burns in the hotel: `size` tells how much of a room. */
  private burn(dt: number): void {
    const p = this.player;
    const near: [number, THREE.Vector3][] = [];
    this.fires.forEach((f, i) => {
      const d = f.p.distanceTo(p.pos);
      // Through ceilings nobody hears them, or sees them.
      if (d < 16 && Math.abs(f.p.y - p.pos.y) < 3) near.push([d, f.p]);
      if (d > 80 || (f.size && d > 14 && Math.abs(f.p.y - p.pos.y) > 6)) return;
      this.fx.fire(f.p, f.size ? 1.3 * f.size : 0.8, i * 0.37, dt);
      if (!f.size) return;
      for (let k = 0; k < 3; k++) {
        const a = i * 1.7 + k * 2.1;
        this.fx.fire(v0.set(f.p.x + Math.sin(a) * 0.5 * f.size, f.p.y - 0.08, f.p.z + Math.cos(a) * 0.5 * f.size), (0.75 - 0.12 * k) * f.size, i * 0.37 + k * 0.29, dt * 0.3);
      }
      // Hot.
      if (p.alive && !this.ride && Math.abs(p.pos.y - f.p.y) < 1 && Math.hypot(p.pos.x - f.p.x, p.pos.z - f.p.z) < burns(f.size)) this.scorch(dt);
    });
    near.sort((a, b) => a[0] - b[0]);
    this.crackle.forEach((l, i) => l.set(near[i]?.[1] ?? null, near[i] ? 1 : 0));
  }

  /** Standing in a fire. */
  private scorch(dt: number): void {
    const p = this.player;
    this.singe -= dt;
    if (this.singe > 0) return;
    this.singe = 0.25;
    p.hurt({ amount: 3.2, dir: v1.set(0, 1, 0).clone(), point: p.center(v0).clone(), zone: 'body', from: null, kind: 'fire', pen: 0, shield: 1, armor: 1 });
  }

  /** Lightning, somewhere ahead: most of it far off, now and then close enough to make one jump. */
  private bolt(camera: THREE.PerspectiveCamera): void {
    const a = Math.atan2(camera.getWorldDirection(v0).x, v0.z) + rnd(-0.55, 0.55);
    const near = Math.random() < 0.3;
    const far = near ? rnd(24, 46) : rnd(120, 260);
    const { x, z } = camera.position;
    const to = new THREE.Vector3(x + Math.sin(a) * far, 0, z + Math.cos(a) * far);
    to.y = this.solids.height(to.x, to.z);
    const from = new THREE.Vector3(to.x + rnd(-0.25, 0.25) * far, to.y + (near ? 60 : 130), to.z + rnd(-0.25, 0.25) * far);
    if (near && !this.targets.some((t) => t.pos.distanceTo(to) < 7)) {
      this.fx.skyBolt(from, to);
      this.fx.explosion(to, 0.7, '#a8ccff');
      this.fx.shake += 0.4;
      this.thunder = 0.08;
      this.sound.quips.say('bolt', 0.9);
    } else {
      this.fx.skyBolt(from, to);
      this.thunder = rnd(0.4, 1.4);
    }
  }

  // ------------------------------------------------------------------ the screen

  private report(real: number, camera: THREE.PerspectiveCamera): void {
    const h = this.hud;
    const p = this.player;
    h.tick(real);
    if (this.lastHit) {
      this.lastHit.age += real;
      if (this.lastHit.age > 2.6) this.lastHit = null;
    }
    h.phase = !p.alive ? 'dead' : this.ride ? (this.ride.up ? 'up' : 'down') : 'raid';
    h.height = this.height;
    h.hp = p.hp / p.maxHp;
    h.shield = p.shield / p.maxShield;
    h.cells = Math.max(3, Math.min(6, Math.round(p.maxShield / 24)));
    h.bleed = p.bleed;
    h.leg = p.leg;
    h.stamina = p.stamina / 100;
    h.mag = p.mag;
    h.magCap = p.stats.magCapacity;
    h.other = p.arms.backLeft > 0;
    h.reserve = p.reserve;
    h.reload = p.reloadShare;
    h.weapon = p.stats.name;
    h.second = p.arms.backName;
    h.aim = p.aimK;
    h.scoped = p.scoped;
    h.on = p.assist.on;
    h.gauge = this.arsenal.gauge ?? this.oddities.gauge ?? this.knacks.gauge;
    h.signs = [...this.kit.signs, ...this.oddities.signs, ...this.knacks.signs];
    h.spread = Math.tan(p.spread) / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    h.left = this.left;
    h.yaw = p.yaw;
    h.crouched = p.crouched;
    h.climb = p.climbs && p.alive;
    h.hidden = p.hidden;
    const med = p.nextMed();
    h.med = med ? { id: med, label: MED_INFO[med].label, n: p.meds[med], urgent: p.bleed > 0 || p.hp < 45 } : null;
    h.task = p.task ? { label: p.task.label, share: 1 - p.task.left / p.task.long } : this.closing > 0 ? { label: 'DOORS CLOSING', share: 1 - this.closing / LIFT_SHUT } : null;
    h.gadget = this.gadgets.button;
    h.melee.key = this.melee.key;
    h.melee.dry = this.melee.dry;
    h.bag = { n: cells(this.bag), cap: this.bagSize[0] * this.bagSize[1], worth: this.worth() };
    h.talk = this.began && p.alive && !!this.talker();
    h.frost = this.frost;
    h.shelter = this.shelter;
    h.hits = p.hits.map((x) => ({ angle: this.toward(x.from), age: x.age, hard: x.hard }));
    h.grenades = [...this.shots.threats(), ...this.gadgets.threats()]
      .filter((g) => enemies(g.from.team, 'player') && g.p.distanceTo(p.pos) < g.r * 1.7)
      .map((g) => ({ angle: this.toward(g.p), left: g.left }));
    // Who is about to notice you.
    h.notices.length = 0;
    for (const f of this.foes) {
      if (!f.alive || !enemies(f.team, 'player')) continue;
      const n = f.notice();
      const d = f.pos.distanceTo(p.pos);
      if (n < 0.06 || d > 60) continue;
      h.notices.push({ angle: this.toward(f.pos), level: n, fight: f.mode === 'fight' && f.track?.target === p });
    }
    h.notices.sort((a, b) => b.level - a.level);
    h.notices.length = Math.min(5, h.notices.length);
    // The enemy in question.
    const t = (this.lastHit?.t as Foe | undefined) ?? (p.assist.focus as Foe | null);
    h.target = null;
    if (t && t.alive && t instanceof Foe && (this.lastHit || p.aimK > 0.5)) {
      h.target = { name: t.name, hp: Math.max(0, t.hp / t.maxHp), shield: t.maxShield > 0 ? t.shield / t.maxShield : 0, team: t.team };
    }
    // Lifts, the pod, packs.
    h.markers.length = 0;
    for (const l of this.lifts) {
      const d = l.center.distanceTo(p.pos);
      const here = l.state === 'open' || l.state === 'closing';
      const gone = l.dead || l.state === 'leaving' || l.state === 'gone' || (l.state === 'away' && l.rest > 0);
      const text = l.dead ? 'NO POWER' : l.state === 'coming' ? `${Math.ceil(l.eta())} s` : here ? 'HERE' : gone ? 'GONE' : '';
      h.markers.push({ kind: here ? 'liftopen' : l.state === 'coming' ? 'liftcoming' : gone ? 'liftgone' : 'lift', name: l.name, text, dist: d, angle: this.toward(l.center), up: l.center.y - p.pos.y, at: v2.copy(l.center).setY(l.center.y + 3.4).clone() });
    }
    const { train } = this.town;
    const { sign } = train;
    if (sign) h.markers.push({ kind: sign.open ? 'liftopen' : 'liftcoming', name: train.name, text: sign.text, dist: sign.at.distanceTo(p.pos), angle: this.toward(sign.at), up: sign.at.y - p.pos.y, at: sign.at.clone().setY(sign.at.y + 3.4) });
    const pod = this.boxes.find((b) => b.kind === 'pod' && !b.empty);
    if (pod && pod.pos.distanceTo(p.pos) < 60) {
      h.markers.push({ kind: 'pod', name: 'POD', text: '', dist: pod.pos.distanceTo(p.pos), angle: this.toward(pod.pos), up: pod.pos.y - p.pos.y, at: v2.copy(pod.pos).setY(pod.pos.y + 1.3).clone() });
      this.found.add(pod);
    }
    // Somebody who runs dry is told where the next rounds are.
    const crate = p.arms.low && !this.ride ? this.ammo.closest(p.pos) : null;
    if (crate && crate.pos.distanceTo(p.pos) > 3) h.markers.push({ kind: 'ammo', name: 'AMMO', text: '', dist: crate.pos.distanceTo(p.pos), angle: this.toward(crate.pos), up: crate.pos.y - p.pos.y, at: v2.copy(crate.sign).setY(crate.sign.y + 0.6).clone() });
    // Cases in the same room or just ahead that are still shut.
    h.things.length = 0;
    for (const b of this.boxes) {
      const d = b.pos.distanceTo(p.pos);
      if ((b.opened && this.found.has(b)) || d > 9 || d < 0.4 || Math.abs(b.pos.y - p.pos.y) > 2.5) continue;
      if (!this.solids.clear(camera.position.x, camera.position.y, camera.position.z, b.sign.x, b.sign.y + 0.25, b.sign.z)) continue;
      this.found.add(b);
      if (!b.opened) h.things.push({ at: b.sign.clone(), dist: d });
    }
    this.chart();
    // The lift that matters now: first the one that shuts, then one that waits, then one that comes; the closer first.
    const rank = { closing: 0, open: 100, coming: 200 } as Partial<Record<Lift['state'], number>>;
    let busy: Lift | null = null;
    let least = Infinity;
    for (const l of this.lifts) {
      const k = this.ride ? Infinity : (rank[l.state] ?? Infinity) + l.center.distanceTo(p.pos) * 0.1;
      if (k < least) {
        least = k;
        busy = l;
      }
    }
    h.goal = busy ? this.due(busy) : this.ride ? null : this.town.train.goal;
    h.lead = !this.setup.first || this.ride || h.goal ? null : this.bag.length ? 'lift' : 'case';
    if (h.lead === 'case') this.wayToCase();
    h.project(camera, this.player);
  }

  /** Keeps up what the map shows: the player's mark until they are there, and where they have been. */
  private chart(): void {
    const { pos, alive } = this.player;
    if (this.mark && this.mark.distanceTo(pos) < 2.5) this.mark = null;
    if (this.mark) this.hud.markers.push({ kind: 'mark', name: 'MARK', text: '', dist: this.mark.distanceTo(pos), angle: this.toward(this.mark), up: this.mark.y - pos.y, at: this.mark.clone().setY(this.mark.y + 1.6) });
    const last = this.trail[this.trail.length - 1];
    if (this.began && !this.ride && alive && (!last || last.distanceToSquared(pos) > 2.25)) this.trail.push(pos.clone());
  }

  /** A sign on the closest case that is still shut. Stairs count more than steps. */
  private wayToCase(): void {
    const p = this.player.pos;
    let next: LootBox | null = null;
    let least = Infinity;
    for (const b of this.boxes) {
      if (b.opened || b.empty || b.kind === 'pod') continue;
      const far = b.pos.distanceTo(p) + Math.abs(b.pos.y - p.y) * 4;
      if (far >= least) continue;
      least = far;
      next = b;
    }
    // Close by, the case has a sign of its own.
    if (next && next.pos.distanceTo(p) > 4) this.hud.markers.push({ kind: 'pod', name: 'CASE', text: '', dist: next.pos.distanceTo(p), angle: this.toward(next.pos), up: next.pos.y - p.y, at: v2.copy(next.sign).setY(next.sign.y + 0.6).clone() });
  }

  /** How long until the lift is there, leaves, or has shut its doors. */
  private due(l: Lift): HudState['goal'] {
    if (l.state === 'coming') return { state: 'coming', lift: l.name, left: l.eta(), share: 1 - l.eta() / l.wait };
    if (l.state === 'closing') return { state: 'closing', lift: l.name, left: this.closing, share: 1 - this.closing / LIFT_SHUT };
    const left = this.last ? this.left : Math.max(0, LIFT_STAY - l.time);
    return { state: 'open', lift: l.name, left, share: Math.min(1, left / LIFT_STAY) };
  }

  /** Angle on the compass between where the player looks and a place: 0 = ahead, positive = right. */
  private toward(q: THREE.Vector3): number {
    const p = this.player;
    const a = Math.atan2(-(q.x - p.pos.x), -(q.z - p.pos.z));
    let d = (p.yaw - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  public dispose(): void {
    this.foes.forEach((f) => f.dispose());
    this.foes.length = 0;
    this.boxes.forEach((b) => b.dispose());
    this.lifts.forEach((l) => l.dispose());
    this.entry.dispose();
    this.ammo.dispose();
    this.works.dispose();
    this.town.dispose();
    this.dropped.dispose();
    this.shots.dispose();
    this.arsenal.dispose();
    this.kit.dispose();
    this.oddities.dispose();
    this.gadgets.dispose();
    this.melee.dispose();
    this.knacks.dispose();
    this.player.dispose();
    this.chatter.dispose();
    this.portrait.dispose();
    this.stage.inset = null;
    this.fx.dispose();
    this.wind.stop();
    this.rain?.stop();
    this.river.stop();
    this.crackle.forEach((l) => l.stop());
    this.scene.removeFromParent();
    this.solids.release(this.solidMark);
    this.stage.hurt = this.stage.faint = this.stage.frost = this.stage.flash = this.stage.punch = 0;
    this.stage.waves = [];
    this.stage.eyes = 1;
    this.sound.blocked = null;
    this.sound.around(null);
    this.sound.quips.onSay = null;
    this.sound.score.enter('home');
  }
}
