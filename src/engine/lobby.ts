import * as THREE from 'three';
import type { Beat } from '../audio/score';
import { gunsOf } from '../systems/armory';
import { stow } from '../entities/stow';
import { GADGETS, gadgetOf } from '../combat/gadgets';
import { TOWNSFOLK } from '../config/lines';
import { lookOf, yourLook } from '../entities/look';
import { Habit, Outfit, Person } from '../entities/people';
import { filesOf, Gun, GunRack } from '../entities/guns';
import { wornOf } from '../entities/worn';
import { LifterLoadout, TraderId, WeatherCondition } from '../types/game';
import { newEntityLight } from '../world/materials';
import { ROPE, SILL } from '../world/lift';
import { Prop, PropKind } from '../world/props';
import { Valley } from '../world/valley';
import { FreeArea, Glide, frame, Shot } from './glide';
import { Guest } from './guest';
import { Stage } from './stage';
import { GUILTY, Troupe, Where } from './troupe';
import type { Part } from '../world/base';

/**
 * Places the camera can be at between raids: the ride on the rope behind the title, the lifter with the valley
 * behind, the gun on its case, the people under the station roof, coming home, and whoever the album shows. The first three
 * are only in the base (`camp.ts`), which also has a place of its own for most of the others.
 */
/** Who has a picture besides the traders, for the notes on the board. */
const SITTERS = ['Grandma', 'Lupe', 'Henk', 'Arvid', 'Kit'];
/** People of the base besides the traders whom one can visit. */
export type Neighbor = 'grandma' | 'lupe' | 'henk' | 'kit';

export type LobbyView = 'base' | 'dog' | 'scope' | 'title' | 'person' | 'helmet' | 'vest' | 'pack' | 'belt' | 'gun' | 'stash' | 'valley' | TraderId | 'bench' | 'line' | 'plans' | Part | Neighbor | 'alive' | 'lost' | 'guest';

/** Where the camera sees somebody, in CSS pixels: the middle of the face, and how much there is of them from the hair to the feet. */
export interface Figure {
  x: number;
  y: number;
  tall: number;
}

/** A closer look at one thing the lifter wears: height of the middle, metres that have to fit, how far the lifter turns round. */
const CLOSE = { helmet: [1.6, 0.98, 0.82, 0.1], vest: [1.2, 1.36, 0.96, 0], pack: [1.25, 1.5, 1.06, 2.5], belt: [0.94, 0.86, 0.7, -0.95] } as const;
const closeUp = (v: LobbyView): (typeof CLOSE)[keyof typeof CLOSE] | undefined => (CLOSE as Partial<Record<LobbyView, (typeof CLOSE)[keyof typeof CLOSE]>>)[v];

const STAND = new THREE.Vector3(-0.6, 0, 56.5);
const CASE = new THREE.Vector3(0.82, 0, 56.0);
/** Whoever comes out of the album has room for everything here. The camera is so many metres away, and never looks at much more than this where it is narrow. */
const GUEST = { at: new THREE.Vector3(1.6, 0, 54.6), far: 5.4, wide: 2.2 };
/** Which way the camera looks from in front of the lifter: 0 = straight down into the valley. */
const FRONT = 0.283;
/** The same for the lifter, who likes to be seen from a little to the side. */
const ASIDE = 0.28;
/** Whoever has changed clothes shows them all round: how fast, in 1/s. */
const TWIRL = 6;
/** How far a gun with nothing odd on it reaches down as it lies on the case. */
const FLAT = 0.045;

/** Who stands there, what they do all day, and what they do when somebody comes home alive. Their looks: `src/entities/look.ts`. */
const FOLK: Record<TraderId, { habit: Habit; cheer: Habit }> = {
  shani: { habit: 'phone', cheer: 'dance' },
  vittore: { habit: 'arms', cheer: 'call' },
  dottore: { habit: 'talk', cheer: 'dance' }
};

/** Where they stand under the station roof, and which way they look (0 = away from the valley). */
const PLACE: Record<TraderId, [number, number, number]> = { shani: [-2.05, 65.3, Math.PI + 0.3], vittore: [0.55, 67.2, Math.PI - 0.1], dottore: [2.1, 65.0, Math.PI - 0.42] };

/** Under the roof there is little light. Things and people get this much more of it, so that clothes and faces can be seen. */
const ROOF = 1.5;
const FACES = 2.2;

/** Where they wait when somebody comes home. */
const WELCOME: Record<TraderId, [number, number, number]> = { shani: [-0.3, 68.35, Math.PI], vittore: [0.98, 67.9, Math.PI + 0.2], dottore: [-1.05, 68.0, Math.PI - 0.15] };
/** The workbench by the wall of the station, and which way it looks. */
const BENCH = new THREE.Vector3(-3.95, 0, 68.35);

const TOWN = new Set<LobbyView>(['shani', 'vittore', 'dottore', 'bench', 'line', 'alive']);
/** Where the troupe can be talked to. */
const TALKS = new Set<LobbyView>(['person', 'alive', 'lost']);

/** Where on the rope the title picture begins and ends, in metres, and how fast the cabin glides. */
const RIDE = { from: 100, to: 62, speed: 1.15 };
/** Seconds from the tap on the title until the camera stands in front of the lifter. */
const FLIGHT = 2.7;

const v0 = new THREE.Vector3();
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();

const ease = (k: number): number => k * k * (3 - 2 * k);

/** Everything the camera sees between raids. */
export class Lobby {
  /** 0..1: the title picture goes dark for a moment before it begins again. */
  public dip = 0;
  private group = new THREE.Group();
  private person: Person;
  /** The same lifter once more: in the cabin on the title, in front of it after a raid. */
  private rider: Person;
  private folk = new Map<TraderId, Person>();
  private cabin = new Prop('cabin');
  private box = new Prop('case');
  /** Chests by the station wall with an open case and a gun on them. */
  private bench = new THREE.Group();
  private gun: Gun | null = null;
  private gunLight = newEntityLight();
  /** The middle of the gun, seen from its grip, its length, and how far it reaches down when it lies on its side. */
  private gunMid = new THREE.Vector3();
  private gunLong = 1;
  private gunDeep = 0;
  private view: LobbyView = 'person';
  private camera: THREE.PerspectiveCamera | null = null;
  private since = 0;
  private rope: THREE.CurvePath<THREE.Vector3> = new THREE.CurvePath();
  private ropeLong: number;
  private ride = RIDE.from;
  private flight: { t: number; way: THREE.CatmullRomCurve3; from: Shot; done: () => void; told: boolean } | null = null;
  private glide = { x: new Glide(), y: new Glide(), z: new Glide(), yaw: new Glide(), tilt: new Glide(), fov: new Glide(), sx: new Glide(), sy: new Glide() };
  private want: Shot = { at: new THREE.Vector3(), yaw: 0, tilt: 0, fov: 36, sx: 0, sy: 0 };
  private fresh = true;
  private turn = 0;
  private spin = 0;
  private spinSpeed = 0;
  private drop = 0;
  private time = 0;
  private kit: LifterLoadout | null = null;
  /** The circus people round the station, and where the camera sees them. */
  private troupe: Troupe;
  public where: Where = null;
  /** Whoever the album shows. */
  public readonly guest: Guest;
  private worn = '';
  private riderWorn = '';
  /** Whose clothes the lifter wears, if not their own. */
  private clothes?: string;
  /** What is left of a turn all round. */
  private twirl = 0;
  private ground: number;
  private floor: number;
  /** Everybody is somewhere else. */
  private lent = false;

  constructor(
    private valley: Valley,
    private rack: GunRack,
    private root: THREE.Scene,
    private stage: Stage
  ) {
    this.ground = valley.solids.height(STAND.x, STAND.z);
    this.person = new Person(yourLook(2), true);
    this.person.root.position.set(STAND.x, this.ground, STAND.z);
    valley.lightAt(STAND, this.person.light.uAmb.value);
    this.rider = new Person(yourLook(2), true);
    this.box.root.position.set(CASE.x, valley.solids.height(CASE.x, CASE.z), CASE.z);
    this.box.root.rotation.y = 0.18;
    valley.lightAt(CASE, this.box.light.uAmb.value);
    this.gunLight.uAmb.value.copy(this.box.light.uAmb.value);
    const home = valley.data.lifts[2].path;
    for (let i = 1; i < home.length; i++) this.rope.add(new THREE.LineCurve3(new THREE.Vector3(...home[i - 1]), new THREE.Vector3(...home[i])));
    this.ropeLong = this.rope.getLength();
    this.floor = valley.data.stations[2].dock[1];
    this.group.add(this.person.root, this.rider.root, this.box.root, this.cabin.root);
    root.add(this.group);
    this.troupe = new Troupe(valley, this.group, this.floor, STAND);
    this.guest = new Guest(valley, this.group, rack, GUEST.at.clone().setY(valley.solids.height(GUEST.at.x, GUEST.at.z)));
    this.hang(0);
  }

  private along(u: number, out: THREE.Vector3): THREE.Vector3 {
    return this.rope.getPointAt(THREE.MathUtils.clamp(u / this.ropeLong, 0, 1), out) as THREE.Vector3;
  }

  /** Hangs the cabin at this place on the rope, or in the station when there is none. */
  private hang(u: number): void {
    const c = this.cabin.root;
    const dock = this.valley.data.stations[2].dock;
    if (u > 0) {
      this.along(u, v0);
      this.along(u + 2.5, v1).sub(this.along(u - 2.5, v2));
      c.rotation.set(Math.sin(this.time * 1.5) * 0.012, Math.atan2(-v1.x, -v1.z), Math.sin(this.time * 1.1 + 1) * 0.017, 'YXZ');
      // It swings round the wheels on the rope.
      v1.set(0, ROPE, 0).applyEuler(c.rotation);
      c.position.copy(v0).sub(v1);
      this.cabin.light.uAmb.value.setRGB(1, 1, 1);
    } else {
      c.rotation.set(0, 0, 0);
      c.position.set(dock[0], dock[1] + SILL, dock[2]);
      c.rotation.y = Math.PI;
      this.valley.lightAt(c.position, this.cabin.light.uAmb.value);
    }
    const o = this.view === 'alive' ? 1 : 0;
    this.cabin.parts.get('door0')!.position.x = -0.57 * o;
    this.cabin.parts.get('door1')!.position.x = 0.57 * o;
  }

  /** The people of the town; made when they are first needed. */
  private who(id: TraderId): Person {
    let p = this.folk.get(id);
    if (!p) {
      p = new Person(lookOf(TOWNSFOLK[id]), true);
      this.stand(p, PLACE[id]);
      p.habit(FOLK[id].habit);
      this.group.add(p.root);
      this.folk.set(id, p);
    }
    return p;
  }

  private stand(p: Person, [x, z, turn]: [number, number, number]): void {
    p.root.position.set(x, this.floor, z);
    p.root.rotation.y = turn;
    this.valley.lightAt(p.root.position, p.light.uAmb.value).multiplyScalar(FACES);
  }

  /** Makes everybody ready, so that nothing stutters when they are first seen. */
  public prepare(): void {
    (Object.keys(FOLK) as TraderId[]).forEach((id) => this.who(id));
    this.furnish();
  }

  /** Puts the workbench together from things that are in the game anyway. */
  private furnish(): void {
    const b = this.bench;
    const at = BENCH.clone().setY(this.floor);
    const put = (kind: PropKind, x: number, y: number, z: number, turn: number, lid = 0): void => {
      const p = new Prop(kind);
      p.root.position.set(x, y, z);
      p.root.rotation.y = turn;
      const l = p.parts.get('lid');
      if (l) l.rotation.x = -lid;
      this.valley.lightAt(at, p.light.uAmb.value).multiplyScalar(ROOF);
      b.add(p.root);
    };
    put('crate', -0.58, 0, 0, 0.03);
    put('crate', 0.56, 0, 0.02, -0.05);
    put('case', -0.6, 0.58, -0.02, 0.09, 1.75);
    put('bag', 0.98, 0.58, 0.08, -0.6);
    const light = newEntityLight();
    this.valley.lightAt(at, light.uAmb.value).multiplyScalar(ROOF);
    const gun = this.rack.assemble({ platform: 'vesper9', barrel: 'compact', optic: 'holo', muzzle: 'suppressor', mag: 'mag30', ammo: 'fmj' }, light);
    gun.group.rotation.set(0, 1.45, Math.PI / 2, 'YXZ');
    gun.group.position.set(0.42, 0.62, 0.16);
    b.add(gun.group);
    b.position.copy(at);
    b.rotation.y = Math.PI / 2;
    b.visible = false;
    this.group.add(b);
  }

  /** Shows this kit on the figure, over somebody else's clothes if need be, and its gun on the case. A gun that is not loaded yet comes a moment later. */
  public dress(l: LifterLoadout, clothes?: string): void {
    this.kit = l;
    this.clothes = clothes;
    if (this.lent) return;
    const guns = gunsOf(l);
    if (guns.every((g) => this.rack.complete(g))) this.put(l);
    else void this.rack.need(guns.flatMap(filesOf)).then(() => this.kit === l && this.put(l));
  }

  private put(l: LifterLoadout): void {
    const { clothes } = this;
    const key = JSON.stringify([l.weapon, l.armorClass, l.helmet, l.vest, l.pack, l.gadget, clothes, l.second, l.side]);
    if (key === this.worn) return;
    const gunKey = JSON.stringify(l.weapon);
    if (this.worn && !this.worn.startsWith(`[${gunKey}`)) this.drop = 1;
    if (this.worn && this.person.outfit.as !== clothes) {
      this.twirl = -2 * Math.PI;
      if (this.person.root.visible) this.guest.puff(0.8, this.person.root.position);
    }
    this.worn = key;
    this.person = this.clad(this.person, { ...yourLook(l.armorClass, clothes), worn: wornOf(l) });
    this.person.hold(this.rack.assemble(l.weapon, this.person.light, true));
    stow(this.person, gunsOf(l).slice(1).map((g) => this.rack.assemble(g, this.person.light)));
    this.belt(this.person, l);
    this.gun?.group.removeFromParent();
    this.gun = this.rack.assemble(l.weapon, this.gunLight, true);
    const size = new THREE.Box3().setFromObject(this.gun.group);
    size.getCenter(this.gunMid).setX(0);
    this.gunLong = size.max.z - size.min.z;
    this.gunDeep = -size.min.x;
    this.group.add(this.gun.group);
  }

  /** Other clothes are another figure: the shoes, the dirt and the paint on the face come with them. */
  private clad(p: Person, look: Outfit): Person {
    if (p.outfit.as === look.as) {
      p.wear(look);
      return p;
    }
    const n = new Person(look, true);
    n.root.position.copy(p.root.position);
    n.root.rotation.copy(p.root.rotation);
    n.root.visible = p.root.visible;
    n.light.uAmb.value.copy(p.light.uAmb.value);
    this.group.add(n.root);
    p.dispose();
    return n;
  }

  /** What there is to throw hangs at the hip. */
  private belt(p: Person, l: LifterLoadout): void {
    p.hip.clear();
    const id = gadgetOf(l);
    const m = this.rack.gadget(id, p.light);
    if (!m) return;
    const { belt, half } = GADGETS[id];
    m.scale.setScalar(belt);
    m.position.y = -half * belt;
    p.hip.add(m);
  }

  /** Turns to something else. Says whether it is something new. */
  public show(view: LobbyView): boolean {
    if (view === this.view) return false;
    // The lifter turns to where the thing in question is.
    if (closeUp(view) || closeUp(this.view)) this.spin = closeUp(view)?.[3] ?? 0;
    if (view === 'guest' || this.view === 'guest') this.spin = this.turn = 0;
    if (view === 'guest' || this.view === 'guest') {
      // The lifter makes room, or tries something on over there.
      const { root, light } = this.person;
      if (root.visible) this.guest.puff(0.8, root.position);
      const { x, z } = view === 'guest' ? GUEST.at : STAND;
      root.position.set(x, this.valley.solids.height(x, z), z);
      this.valley.lightAt(root.position, light.uAmb.value);
    }
    this.guest.show(view === 'guest');
    this.view = view;
    this.since = 0;
    if (TOWN.has(view))
      for (const [id, p] of this.folk) {
        this.stand(p, (view === 'alive' ? WELCOME : PLACE)[id]);
        p.habit(view === 'alive' ? FOLK[id].cheer : FOLK[id].habit);
      }
    if (view === 'alive') this.troupe.hurry();
    if (view === 'title') {
      this.ride = RIDE.from;
      this.fresh = true;
    } else if (!this.flight) this.hang(0);
    return true;
  }

  /** Somebody says something for so many seconds. */
  public talk(who: string, seconds: number): void {
    for (const [id, p] of this.folk) if (TOWNSFOLK[id] === who) return p.talk(seconds);
    this.guest.talk(who, seconds);
    this.troupe.talk(who, seconds);
  }

  /** Is the lifter ready to go down, with the troupe behind him? */
  public get ready(): boolean {
    return this.where === 'road' && this.view === 'person' && !this.flight;
  }

  /** The lifter looks straight at somebody with a sandwich. */
  public get caught(): boolean {
    return this.troupe.watched > GUILTY;
  }

  /** Gets told when the troupe is about to throw the lifter: big or not, and in how many seconds. */
  public set onThrow(f: (big: boolean, seconds: number) => void) {
    this.troupe.onThrow = f;
  }

  /** The troupe as the camera sees it, in pictures where there is room to talk to them. */
  public figures(): Map<string, Figure> {
    const out = new Map<string, Figure>();
    if (this.flight || !this.camera) return out;
    const { person } = this.guest;
    for (const [name, p] of this.view === 'guest' ? (person ? [person] : []) : TALKS.has(this.view) ? this.troupe.people : []) {
      const f = this.figure(p);
      if (f) out.set(name, f);
    }
    return out;
  }

  /** The lifter, who stands in front of them or flies over their heads. */
  public get lifter(): Figure | null {
    const p = this.where === 'station' ? this.rider : this.person;
    return this.camera && p.root.visible ? this.figure(p) : null;
  }

  private figure(p: Person): Figure | null {
    const c = this.camera!;
    p.bone('Head', v0).y += 0.07;
    const tall = Math.max(1, v0.y + 0.15 - p.root.position.y);
    const far = v1.copy(v0).applyMatrix4(c.matrixWorldInverse).z;
    v0.project(c);
    if (far > -0.5 || Math.abs(v0.x) > 1.1 || Math.abs(v0.y) > 1.1) return null;
    const px = window.innerHeight / 2;
    return { x: ((v0.x + 1) / 2) * window.innerWidth, y: (1 - v0.y) * px, tall: ((tall * c.projectionMatrix.elements[5]) / -far) * px };
  }

  public enter(w: WeatherCondition): void {
    this.group.visible = true;
    this.fresh = true;
    this.weather(w);
  }

  public weather(w: WeatherCondition): void {
    this.valley.setWeather(w, this.root);
  }

  /** Everybody goes home to this place: the lifter without gun and backpack, the people of the town, and the troupe. */
  public lend(to: THREE.Object3D): { you: Person; folk: Map<string, Person> } {
    this.lent = true;
    const { person: you } = this;
    const folk = new Map(this.troupe.lend());
    for (const id of Object.keys(FOLK) as TraderId[]) folk.set(TOWNSFOLK[id], this.who(id));
    for (const p of [you, ...folk.values()]) {
      to.add(p.root);
      p.root.visible = true;
    }
    if (this.kit) you.wear({ ...yourLook(this.kit.armorClass, this.clothes), worn: { ...wornOf(this.kit), pack: undefined } });
    you.hold(null);
    you.hip.clear();
    stow(you, []);
    return { you, folk };
  }

  /** And back again. */
  public gather(): void {
    const { person: you } = this;
    for (const p of [you, ...this.folk.values(), ...this.troupe.all]) this.group.add(p.root);
    const { x, z } = this.view === 'guest' ? GUEST.at : STAND;
    you.speed = you.crouch = you.gaze.left = you.gaze.up = you.reach.l.w = you.reach.r.w = 0;
    you.sprinting = false;
    you.habit(null, true);
    you.root.position.set(x, this.valley.solids.height(x, z), z);
    this.valley.lightOn(you.root.position, you.light);
    for (const [id, p] of this.folk) {
      p.habit(FOLK[id].habit, true);
      p.gaze.left = p.gaze.up = 0;
      p.light.uGlow.value.setRGB(0, 0, 0);
      this.stand(p, PLACE[id]);
    }
    this.lent = false;
    this.worn = '';
    if (this.kit) this.dress(this.kit, this.clothes);
  }

  public leave(camera: THREE.PerspectiveCamera): void {
    this.group.visible = false;
    camera.clearViewOffset();
  }

  /** The player turns the figure or the gun with a finger. */
  public drag(dx: number): void {
    this.spin += dx * 0.011;
    this.spinSpeed = dx * 0.4;
  }

  /** From the title: past the cabin, down the rope and through the station to the lifter. `near` is told when it is almost there. */
  public fly(camera: THREE.PerspectiveCamera, near: () => void): void {
    const u = this.ride;
    const p = (at: number, x: number, y: number): THREE.Vector3 => this.along(at, new THREE.Vector3()).add(v0.set(x, y, 0));
    const side = Math.sign(camera.position.x - this.along(u, v1).x) || -1;
    const from = camera.position.clone();
    const way = new THREE.CatmullRomCurve3(
      [
        from,
        // Beside the cabin first, then under the rope.
        p(u - 6, side * 2.6, -3.1),
        p(Math.max(34, u - 26), side * 1.1, -2.8),
        p(26, 0.3, -2.6),
        new THREE.Vector3(0.7, this.floor + 2.3, 71),
        new THREE.Vector3(0.6, this.floor + 1.5, 64),
        this.spot(new THREE.Vector3())
      ],
      false,
      'centripetal'
    );
    const g = this.glide;
    this.flight = { t: 0, way, from: { at: from, yaw: g.yaw.v, tilt: g.tilt.v, fov: g.fov.v, sx: g.sx.v, sy: g.sy.v }, done: near, told: false };
    this.view = 'person';
    this.since = 0;
  }

  public get flying(): boolean {
    return !!this.flight;
  }

  /** Where the camera stands in front of the lifter. */
  private spot(out: THREE.Vector3, far = 1): THREE.Vector3 {
    return out.set(STAND.x + 1.02 * far, this.ground + 1.38, STAND.z + 3.5 * far);
  }

  /** Where the camera wants to be for what is shown now. */
  private aim(W: number, H: number, free: FreeArea): Shot {
    const s = this.want;
    const g = this.ground;
    const f = this.floor;
    const sway = Math.sin(this.time * 0.31) * 0.05;
    const look = v0;
    let tall = 2.24;
    let wide = 1.25;
    let fov = 0;
    /** Which way round the camera turns: people under the roof are to the right of the valley. */
    let round = 0;
    const view = this.view;
    if (view === 'title') {
      const c = this.cabin.root.position;
      // A computer, the phone on its side, upright, and unfolded. `index.html` has a still of each.
      const [dx, dy, dz, tx, ty, w] =
        W >= H * 1.5 && H > 520 ? [-3.4, 0.8, 9.2, -8, 14.5, 52] : W > H * 1.6 ? [-4.1, 1.5, 8.6, -8, 12, 38] : W < H * 0.75 ? [-0.9, 2.1, 12.4, -2, 4, 70] : [-2.7, 0.7, 9.6, -3, 14, 60];
      s.at.set(c.x + dx, c.y + dy + sway, c.z + dz);
      look.set(tx, ty, -66);
      fov = w;
      free = { x: 0, y: 0, w: W, h: H };
    } else if (view === 'gun') {
      s.at.set(CASE.x - 0.02 + sway * 0.4, g + 1.72, CASE.z + 0.78);
      look.set(CASE.x, g + 0.62, CASE.z);
      // The case, or a longer gun, fills the width of the free area.
      wide = Math.max(1.2, this.gunLong * 1.18);
      tall = 0.8;
    } else if (view === 'shani' || view === 'vittore' || view === 'dottore') {
      // From the hips up: this is a talk.
      const [x, z] = PLACE[view];
      s.at.set(x * 0.82 + sway, f + 1.5, z - 2.7);
      look.set(x, f + 1.27, z);
      tall = 1.34;
      wide = 0.74;
      round = -1;
    } else if (view === 'bench') {
      s.at.set(BENCH.x + 2.15, f + 1.62 + sway * 0.5, BENCH.z - 0.85);
      look.set(BENCH.x, f + 0.72, BENCH.z);
      wide = 2.0;
      tall = 1.3;
      round = -1;
    } else if (view === 'stash') {
      s.at.set(CASE.x + 1.3 + sway, g + 1.35, CASE.z + 1.2);
      look.set(CASE.x, g + 0.5, CASE.z);
      wide = 1.7;
      tall = 1.4;
    } else if (view === 'line') {
      // The rope up the mountain, over the roof of the cabin.
      s.at.set(3.0 + sway, f + 1.5, 68.8);
      look.set(-1.2, f + (W < H * 0.75 ? 6 : 4.2), 82);
      fov = W < H * 0.75 ? 72 : 58;
      round = -1;
    } else if (view === 'alive') {
      // Room over their heads for a lifter who flies.
      s.at.set(-0.85 + sway, f + 1.5, 61.3);
      look.set(-0.05, f + 1.94, 66.6);
      tall = 4.2;
      wide = 2.9;
      round = -1;
    } else if (view === 'valley') {
      s.at.set(1.6 + sway, g + 2.1, 57.5);
      look.set(-6, g + 4.5, 0);
      fov = 52;
    } else if (view === 'guest') {
      const [left, right, up] = this.guest.room;
      const { at, far } = GUEST;
      const [sin, cos] = [Math.sin(FRONT), Math.cos(FRONT)];
      wide = right - left + 0.3;
      // Over their heads is room for their words, unless there is little of it.
      tall = Math.max(1.86, up) + (free.h > H * 0.55 ? 0.55 : 0.24);
      // Where there is little room it is better to see them large than to see everything.
      let mid = (left + right) / 2;
      const most = Math.max(GUEST.wide, (tall * free.w) / free.h);
      if (wide > most) {
        mid *= most / wide;
        wide = most;
      }
      look.set(at.x + mid * cos, g + tall / 2 - 0.1, at.z - mid * sin);
      s.at.set(look.x + sin * far + sway, g + 1.42, look.z + cos * far);
    } else {
      const far = view === 'lost' ? 1.4 : 1;
      this.spot(s.at, far).x += sway * far;
      look.set(STAND.x + 0.05, g + 1.02, STAND.z);
      const close = closeUp(view);
      if (close) {
        look.y = g + close[0];
        [, tall, wide] = close;
      }
    }
    frame(s, look, tall, wide, W, H, free, fov);
    if (round < 0 && s.yaw > 0.6) s.yaw -= Math.PI * 2;
    return s;
  }

  /** What the camera sees of the troupe. They change places while it looks neither here nor there. */
  private seen(): Where {
    if (this.view === 'title') return null;
    if (this.flight || Math.cos(this.glide.yaw.v) > 0) return 'road';
    return this.view === 'alive' || (this.where === 'station' && this.since < 1.6) ? 'station' : null;
  }

  private folks(dt: number, camera: THREE.PerspectiveCamera, beat: Beat | null): void {
    const v = this.view;
    const town = TOWN.has(v);
    this.where = this.seen();
    // Whoever was just looked at stays until the camera has turned away.
    const near = this.since > 1.6;
    const p = this.person;
    this.twirl *= Math.exp(-TWIRL * dt);
    p.root.visible = v !== 'lost' && v !== 'title' && (v !== 'guest' || this.guest.away) && !(town && near);
    if (p.root.visible) {
      p.root.rotation.y = (v === 'guest' ? FRONT : ASIDE) + this.turn + this.twirl;
      p.update(dt);
    }
    let r = this.rider;
    // Thrown into the air by the whole station.
    const flies = this.where === 'station';
    r.root.visible = v === 'title' || flies || (!!this.flight && this.flight.t < FLIGHT * 0.4);
    if (r.root.visible) {
      const outfit = `${this.worn}${flies}`;
      if (this.kit && this.riderWorn !== outfit) {
        this.riderWorn = outfit;
        // Nobody throws a full backpack.
        r = this.rider = this.clad(r, { ...yourLook(this.kit.armorClass, this.clothes), worn: flies ? { ...wornOf(this.kit), pack: undefined } : wornOf(this.kit) });
        r.hold(flies ? null : this.rack.assemble(this.kit.weapon, r.light));
        this.belt(r, this.kit);
        r.habit(flies ? 'fall' : null, true);
        r.reach.l.w = r.reach.r.w = r.gaze.up = r.gaze.left = 0;
      }
      if (flies) this.valley.lightAt(r.root.position, r.light.uAmb.value).multiplyScalar(FACES);
      else {
        const c = this.cabin.root;
        r.root.position.set(-0.35, 0.02, 0.15).applyEuler(c.rotation).add(c.position);
        r.root.rotation.set(c.rotation.x, c.rotation.y + 0.25, c.rotation.z);
        r.light.uAmb.value.setRGB(0.8, 0.8, 0.8);
      }
    }
    this.troupe.update(dt, this.where, camera, flies ? this.turn : ASIDE + this.turn, r, beat);
    if (r.root.visible) r.update(dt);
    for (const [, f] of this.folk) {
      f.root.visible = town || !near;
      if (!f.root.visible) continue;
      f.beat = beat?.at ?? null;
      this.troupe.look(f);
      f.update(dt);
    }
    this.guest.update(dt, camera, FRONT + this.turn);
    this.box.root.visible = !(town && near) && v !== 'guest';
    this.bench.visible = town;
    if (this.gun) {
      this.gun.group.visible = this.box.root.visible && v !== 'title';
      // The fish swims and the candles burn while they lie there.
      if (this.gun.group.visible) this.gun.update(dt);
      this.drop = Math.max(0, this.drop - dt * 3.4);
      const k = this.drop * this.drop;
      const g = this.gun.group;
      g.rotation.set(0, 4.5 + (v === 'gun' ? this.spin * 0.35 : 0), Math.PI / 2 - k * 0.5, 'YXZ');
      v0.copy(this.gunMid).applyEuler(g.rotation);
      // It rests on whatever sticks out the most.
      g.position.set(CASE.x - v0.x, this.box.root.position.y + 0.655 + Math.max(0, this.gunDeep - FLAT) + k * 0.5, CASE.z - v0.z);
    }
  }

  public update(dt: number, camera: THREE.PerspectiveCamera, free: FreeArea, beat: Beat | null = null): void {
    this.camera = camera;
    this.time += dt;
    this.since += dt;
    this.spin += this.spinSpeed * dt;
    this.spinSpeed *= Math.exp(-4 * dt);
    if (this.view !== 'gun') this.turn += (this.spin - this.turn) * (1 - Math.exp(-(closeUp(this.view) && this.since < 1 ? 5 : 14) * dt));
    if (this.view === 'title') {
      this.ride -= RIDE.speed * dt;
      if (this.ride < RIDE.to) {
        this.ride = RIDE.from;
        this.fresh = true;
      }
      this.dip = Math.max(0, 1 - (this.ride - RIDE.to) / 0.8, this.since > 5 ? 1 - (RIDE.from - this.ride) / 0.8 : 0);
      this.hang(this.ride);
    } else this.dip = 0;
    const W = window.innerWidth;
    const H = window.innerHeight;
    const s = this.aim(W, H, free);
    const g = this.glide;
    const f = this.flight;
    if (f) {
      f.t += dt;
      const k = Math.min(1, f.t / FLIGHT);
      // Off slowly, very fast in the middle, and a long soft end.
      const w = 1 - Math.pow(1 - ease(Math.min(1, k * 1.12)), 1.25);
      f.way.points[f.way.points.length - 1].copy(s.at);
      f.way.getPointAt(w, v1);
      const mid = Math.sin(Math.PI * w);
      f.way.getTangentAt(Math.min(0.999, w), v2);
      const yaw = Math.atan2(-v2.x, -v2.z);
      const tilt = Math.atan2(v2.y, Math.hypot(v2.x, v2.z));
      const turn = ease(w);
      g.x.set(v1.x);
      g.y.set(v1.y);
      g.z.set(v1.z);
      g.yaw.set(THREE.MathUtils.lerp(THREE.MathUtils.lerp(f.from.yaw, s.yaw, turn), yaw, mid * 0.7));
      g.tilt.set(THREE.MathUtils.lerp(THREE.MathUtils.lerp(f.from.tilt, s.tilt, turn), tilt, mid * 0.7));
      g.fov.set(Math.min(96, THREE.MathUtils.lerp(f.from.fov, s.fov, turn) + 34 * mid * mid));
      g.sx.set(THREE.MathUtils.lerp(f.from.sx, s.sx, turn));
      g.sy.set(THREE.MathUtils.lerp(f.from.sy, s.sy, turn));
      if (!f.told && k > 0.56) {
        f.told = true;
        f.done();
      }
      // The cabin comes home while nobody looks.
      if (k >= 1) {
        this.flight = null;
        this.hang(0);
      }
    } else {
      // A long way takes a little longer.
      const rate = Math.abs(s.yaw - g.yaw.v) > 0.9 ? 5 : 7;
      const go = (a: Glide, to: number): void => (this.fresh ? a.set(to) : a.to(to, rate, dt));
      go(g.x, s.at.x);
      go(g.y, s.at.y);
      go(g.z, s.at.z);
      go(g.yaw, s.yaw);
      go(g.tilt, s.tilt);
      go(g.fov, s.fov);
      go(g.sx, s.sx);
      go(g.sy, s.sy);
      if (this.view === 'title') {
        // The camera hangs on the same rope as the cabin.
        g.x.set(s.at.x);
        g.y.set(s.at.y);
        g.z.set(s.at.z);
      }
      this.fresh = false;
    }
    this.troupe.dress();
    camera.position.set(g.x.v, g.y.v, g.z.v);
    camera.rotation.set(g.tilt.v, g.yaw.v, 0, 'YXZ');
    camera.fov = g.fov.v;
    camera.aspect = W / H;
    camera.setViewOffset(W, H, g.sx.v, g.sy.v, W, H);
    camera.updateMatrixWorld();
    this.folks(dt, camera, beat);
    const v = this.view;
    const focus = v === 'title' || f ? camera.position : v === 'shani' || v === 'vittore' || v === 'dottore' ? this.who(v).root.position : TOWN.has(v) ? this.cabin.root.position : v === 'guest' ? GUEST.at : this.person.root.position;
    this.valley.update(dt, focus, camera, 0.12);
  }

  /** Jumps to the wanted place at once, as when the screen is folded. */
  public settle(): void {
    this.fresh = true;
  }

  /** Small pictures of the people in town, taken with the game's own camera: the traders by their id, everybody else by name. */
  public portraits(size = 200): Record<string, string> {
    // The shorter side of the screen shows 46 cm, whatever its shape.
    const wide = window.innerWidth / window.innerHeight;
    const cam = new THREE.PerspectiveCamera(THREE.MathUtils.radToDeg(2 * Math.atan((0.23 / 2.62) * Math.max(1, 1 / wide))), wide, 0.05, 900);
    const out: Record<string, string> = {};
    this.group.visible = false;
    const g = document.createElement('canvas');
    g.width = g.height = size;
    const ctx = g.getContext('2d')!;
    const src = this.stage.renderer.domElement;
    let i = 0;
    for (const [id, name] of [...Object.entries(TOWNSFOLK), ...SITTERS.map((n) => [n, n])]) {
      const who = new Person(lookOf(name), true);
      const at = v0.set(STAND.x + (i % 3) * 0.4, this.ground, STAND.z).clone();
      who.root.position.copy(at);
      who.root.rotation.y = 0.45 - (i % 3) * 0.32;
      // More light than there is, so that a face can be read at the size of a thumbnail.
      this.valley.lightAt(at, who.light.uAmb.value).multiplyScalar(2.1);
      this.root.add(who.root);
      for (let n = 0; n < 12; n++) who.update(1 / 20);
      who.root.updateMatrixWorld(true);
      // Tall or small: the face is in the middle.
      who.bone('Head', v1);
      cam.position.set(v1.x + 0.35, v1.y + 0.11, v1.z + 2.6);
      cam.lookAt(v1.x, v1.y + 0.05, v1.z);
      cam.updateMatrixWorld();
      this.valley.update(0, at, cam, 0);
      this.stage.render(this.root, cam, 1);
      this.valley.afterRender();
      const s = Math.min(src.width, src.height) * 0.86;
      ctx.drawImage(src, (src.width - s) / 2, (src.height - s) / 2, s, s, 0, 0, size, size);
      out[id] = g.toDataURL('image/jpeg', 0.86);
      who.dispose();
      i++;
    }
    this.group.visible = true;
    return out;
  }
}
