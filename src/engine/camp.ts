import * as THREE from 'three';
import { Hound, Trick } from '../ai/hound';
import type { Beat } from '../audio/score';
import type { Sound } from '../audio/sound';
import type { Pet } from '../config/dogs';
import { TOWNSFOLK } from '../config/lines';
import { Dog } from '../entities/dog';
import { angleDiff, Habit, Person } from '../entities/people';
import { Film } from '../fx/sheet';
import { Sprites, Tile } from '../fx/sprites';
import { errands } from '../systems/errands';
import type { LifterProfile, TraderId } from '../types/game';
import { levelOf } from '../systems/works';
import type { Base, Part } from '../world/base';
import type { Valley } from '../world/valley';
import { frame, FreeArea, Shot } from './glide';
import type { Figure, LobbyView, Neighbor } from './lobby';
import type { Controls } from './player';
import { Stroll } from './stroll';
import { Act, Dancer, face, Fixer, Ground, Meal, Porter, Snack } from './troupe';

/** Somewhere the lifter can do something. */
export type Doable = 'shani' | 'vittore' | 'dottore' | 'bench' | 'line' | 'dog' | 'scope' | 'stash' | 'album' | 'clothes' | 'lift' | 'bed' | 'kitchen' | 'board' | 'ask' | 'pet' | 'ball' | 'talk';

/** What a button offers when the lifter stands in front of something or somebody. */
export interface Offer {
  act: Doable;
  /** What it says, and who or what it is about. */
  label: string;
  about: string;
  icon: string;
  /** For `talk`: with whom. */
  who?: string;
}

interface Spot extends Offer {
  at: THREE.Vector3;
  /** From how far away. */
  near: number;
}

/** What the camera shows here, apart from the lifter on a walk. */
const VIEWS = new Set<LobbyView>(['base', 'dog', 'scope', 'shani', 'vittore', 'dottore', 'bench', 'line', 'stash', 'plans', 'med', 'kennel', 'kitchen', 'radio', 'grandma', 'lupe', 'henk', 'kit']);

/** How the camera looks at a corner of the house: at what (on the map, and how high above the floor), from where, and how tall and wide a piece of it. */
interface Sight {
  look: [number, number, number];
  from: [number, number, number];
  tall: number;
  wide: number;
}

const SIGHTS: Partial<Record<LobbyView, Sight>> = {
  plans: { look: [-126.5, 1.3, 32], from: [-120.6, 2.9, 22.5], tall: 4.2, wide: 5.4 },
  bench: { look: [-132.4, 1.15, 28], from: [-129.6, 1.75, 28.8], tall: 1.7, wide: 2.4 },
  med: { look: [-127.9, 1.15, 40.4], from: [-127.4, 1.75, 36.2], tall: 1.9, wide: 2.6 },
  kennel: { look: [-115.8, 0.6, 25.6], from: [-113.2, 1.5, 28.8], tall: 1.7, wide: 2.3 },
  kitchen: { look: [-120.7, 1.15, 40.2], from: [-123, 1.9, 35.2], tall: 2.2, wide: 3.8 },
  radio: { look: [-119.9, 1.3, 36.9], from: [-123.2, 1.8, 34.4], tall: 1.9, wide: 2.6 }
};

/** Whom the camera can visit. */
const VISITS: Partial<Record<LobbyView, string>> = { ...TOWNSFOLK, grandma: 'Grandma', lupe: 'Lupe', henk: 'Henk', kit: 'Kit' } satisfies Record<TraderId | Neighbor, string>;

/** Who stands where, and what they do there. The others: `ACTS`. */
const STAY: Record<string, { spot: string; habit: Habit }> = {
  [TOWNSFOLK.shani]: { spot: 'shani', habit: 'phone' },
  [TOWNSFOLK.vittore]: { spot: 'vittore', habit: 'arms' },
  [TOWNSFOLK.dottore]: { spot: 'dottore', habit: 'talk' },
  Grandma: { spot: 'Grandma', habit: 'sit' }
};
/** Grandma sits behind her place, by the fire. */
const CHAIR = { back: 0.62, turn: 0 };

const PARTS: Part[] = ['stash', 'bench', 'med', 'kennel', 'kitchen', 'radio'];

/** Seconds from one picture to the next when the camera goes somewhere else, and of a hand on a dog's head. */
const GLIDE = 0.75;
const PET = 3.4;
/** The telescope: how far it magnifies, and where it looks at first. */
const SCOPE = { fov: 13, yaw: -0.823, tilt: -0.249 };
/** People get this much more light than there is, so that faces can be read. */
const FACES = 1.35;

const v0 = new THREE.Vector3();
const v1 = new THREE.Vector3();
const { lerp } = THREE.MathUtils;
const ease = (k: number): number => k * k * (3 - 2 * k);

/** Life in the base: the lifter walks about, everybody has a corner of their own, and a dog is happy about all of it. */
export class Camp {
  public open = false;
  public readonly group = new THREE.Group();
  private you: Person | null = null;
  private folk = new Map<string, Person>();
  private acts = new Map<string, Act>();
  private meal = new Meal();
  private stroll: Stroll;
  private hound: Hound | null = null;
  private pet: Pet | null = null;
  private spots: Spot[] = [];
  /** Who wants something. */
  private wants = new Set<string>();
  private view: LobbyView = 'base';
  private camera: THREE.PerspectiveCamera | null = null;
  /** The picture now, the one that is wanted, and the one the camera comes from. */
  private shot: Shot = { at: new THREE.Vector3(), yaw: 0, tilt: 0, fov: 60, sx: 0, sy: 0 };
  private want: Shot = { ...this.shot, at: new THREE.Vector3() };
  private from: Shot = { ...this.shot, at: new THREE.Vector3() };
  private way = 1;
  private time = 0;
  private scope = { yaw: SCOPE.yaw, tilt: SCOPE.tilt };
  /** Seconds that the lifter still kneels with the dog. */
  private petting = 0;
  /** Has been here since the last raid. */
  private home = false;
  private sprites = new Sprites();
  /** Where the dog is at home: in its basket, or in a house of its own. */
  private den = 'basket';
  private speaker = '';
  private speaks = 0;
  private heads = new Map<string, number>();
  private crackle: ReturnType<Sound['loop']>;
  private ground: Ground;

  constructor(
    private valley: Valley,
    private base: Base,
    root: THREE.Scene,
    private sound: Sound
  ) {
    this.ground = { solids: base.solids, lightOn: (at, light) => valley.lightOn(at, light) };
    this.stroll = new Stroll(base.solids);
    this.group.visible = false;
    this.group.add(this.sprites.mesh, this.meal.thing.mesh);
    root.add(this.group);
    this.crackle = sound.loop('fire');
    const { ground, meal } = this;
    const at = (name: string): THREE.Vector3 => base.spot(name);
    const acts: [string, Act][] = [
      ['Lupe', new Dancer(ground, at('Lupe'), base.turn('Lupe'), 'dance')],
      ['Henk', new Snack(ground, at('Henk'), base.turn('Henk'), meal)],
      ['Arvid', new Porter(ground, at('Arvid'), 1.6)],
      ['Kit', new Fixer(ground, at('Kit'), base.turn('Kit'))]
    ];
    for (const [name, act] of acts) {
      this.acts.set(name, act);
      this.group.add(act.things);
      if (name !== 'Arvid') base.solids.addCylinder(at(name).x, base.floor, at(name).z, 0.34, 1.7, 2);
    }
    for (const name of ['shani', 'vittore', 'dottore']) base.solids.addCylinder(at(name).x, base.floor, at(name).z, 0.3, 1.8, 2);
    this.lay();
  }

  /** Everything the lifter can walk up to. */
  private lay(): void {
    const put = (spot: string, near: number, act: Doable, label: string, about: string, icon: string, who?: string): void => void this.spots.push({ at: this.base.spot(spot), near, act, label, about, icon, who });
    put('shani', 1.9, 'shani', 'TALK', 'ODILE', 'chat');
    put('vittore', 2.9, 'vittore', 'TALK', 'BRAM', 'chat');
    put('dottore', 1.9, 'dottore', 'TALK', 'DR. SEVA', 'chat');
    put('kitchen', 1.5, 'kitchen', 'EAT', 'KITCHEN', 'fork');
    put('jobs', 1.1, 'board', 'READ', 'THE BOARD', 'paper');
    put('bench', 1.3, 'bench', 'WORK', 'WORKBENCH', 'bench');
    put('stash', 1.7, 'stash', 'OPEN', 'STASH', 'stash');
    put('album', 1.0, 'album', 'LOOK', "GRANDMA'S ALBUM", 'album');
    put('grandma', 1.3, 'talk', 'TALK', 'GRANDMA', 'chat', 'Grandma');
    put('wardrobe', 1.4, 'clothes', 'DRESS', 'WARDROBE', 'clothes');
    put('bed', 1.4, 'bed', 'LIE DOWN', 'YOUR BED', 'bed');
    put('telescope', 1.3, 'scope', 'LOOK', 'TELESCOPE', 'zoom');
    put('cabin', 1.6, 'lift', 'GO DOWN', 'THE LIFT', 'lift');
    put('lift', 1.4, 'line', 'LOOK', 'THE NEW LINE', 'part');
    put('kennel', 1.2, 'dog', 'OPEN', 'DOG THINGS', 'dog');
    put('basket', 1.1, 'dog', 'OPEN', 'DOG THINGS', 'dog');
    for (const name of ['Lupe', 'Henk', 'Kit']) put(name, 1.7, 'talk', 'TALK', name.toUpperCase(), 'chat', name);
  }

  public shows(v: LobbyView): boolean {
    return VIEWS.has(v);
  }

  /** The lifter walks about, with the camera behind. */
  public get walking(): boolean {
    return this.open && this.view === 'base';
  }

  public get strolls(): boolean {
    return this.walking && this.stroll.speed > 1.5;
  }

  /** Builds what the player has paid for, and brings the dog they have picked. */
  public furnish(p: LifterProfile): void {
    for (const part of PARTS) this.base.build(part, levelOf(p, part));
    this.wants = new Set(errands(p).map((e) => e.who));
    this.den = levelOf(p, 'kennel') ? 'kennel' : 'basket';
    const h = p.hideout;
    if (h.dog && (h.dog.breed !== this.pet?.breed || h.dog.name !== this.pet.name)) void this.bring({ ...h.dog });
  }

  private async bring(pet: Pet): Promise<void> {
    const old = this.pet;
    this.pet = pet;
    if (old?.breed === pet.breed && this.hound) return;
    const dog = await Dog.load(pet.breed);
    if (this.pet !== pet) return dog.dispose();
    const { hound } = this;
    this.hound = new Hound(dog, this.base.solids, (id, at, vol, rate) => this.open && this.sound.play(id, at, vol, rate));
    this.group.add(dog.root, this.hound.ball);
    if (hound) {
      this.hound.place(hound.at, hound.turn);
      hound.dispose();
      this.hound.trick('sit');
    } else this.hound.place(this.base.spot('basket'), this.base.turn('basket'));
    this.hound.lay(v0.copy(this.base.spot('basket')).add(v1.set(0.7, 0, 0.3)));
    if (this.open) this.hound.speak(1);
  }

  /** Everybody is here. */
  public enter(cast: { you: Person; folk: Map<string, Person> }, view: LobbyView): void {
    this.open = true;
    this.group.visible = this.base.group.visible = true;
    this.you = cast.you;
    this.folk = cast.folk;
    cast.you.habit('idle', true);
    cast.you.fist(0.25);
    for (const [name, p] of cast.folk) {
      p.gaze.left = p.gaze.up = p.speed = 0;
      const act = this.acts.get(name);
      if (act) act.begin(p);
      else this.settle(p, STAY[name]);
    }
    if (!this.home) {
      // Fresh out of the cabin, and somebody has heard it.
      this.home = true;
      this.stroll.place(this.base.spot('start'), this.base.turn('start'));
      this.hound?.greet();
    }
    this.view = 'title';
    this.show(view);
    this.way = 1;
    this.sound.around(5.5);
  }

  /** The player goes to the menus on the road, or down into the valley. */
  public leave(): void {
    this.open = false;
    this.group.visible = this.base.group.visible = false;
    this.petting = 0;
    this.crackle.set(null, 0);
    this.sound.around(null);
  }

  /** The next time, the lifter comes out of the cabin again. */
  public arrive(): void {
    this.home = false;
  }

  private settle(p: Person, { spot, habit }: { spot: string; habit: Habit }): void {
    this.base.spot(spot, p.root.position);
    p.root.rotation.set(0, this.base.turn(spot), 0);
    if (habit === 'sit') {
      p.root.position.z -= CHAIR.back;
      p.root.rotation.y = CHAIR.turn;
    }
    p.habit(habit, true);
    this.valley.lightOn(p.root.position, p.light);
    p.light.uAmb.value.multiplyScalar(FACES);
  }

  /** Something has just been built: hammering, drilling, a cloud of dust, and a dog who helped. */
  public hammer(part: Part): void {
    const { look, wide } = SIGHTS[part] ?? { look: this.base.spot(part, v0).toArray(), wide: 2 };
    const y = this.base.floor;
    const [x, , z] = look;
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * wide * 0.5;
      const far = 0.3 + Math.random() * 0.5;
      this.sprites.add(x + Math.cos(a) * r, y + 0.1 + Math.random() * 1.2, z + Math.sin(a) * r, Math.cos(a) * far, 0.25 + Math.random() * 0.3, Math.sin(a) * far, { life: 1.1 + Math.random() * 0.9, wait: Math.random() * 0.25, size: 0.7, grow: 1.6, color: '#d8c6a4', alpha: 0.75, film: Film.Puff, drag: 1.6, light: 0 });
    }
    const at = new THREE.Vector3(x, y + 1, z);
    ['nail', 'drill', 'nail', 'nail'].forEach((id, n) => setTimeout(() => this.open && this.sound.play(id, at, 0.8, 0.92 + 0.08 * n), n * 260));
    setTimeout(() => this.open && this.hound?.speak(2), 1300);
  }

  /** Turns to something else. Says whether it is something new. */
  public show(view: LobbyView): boolean {
    if (view === this.view) return false;
    this.move();
    if (view === 'dog') {
      // In front of the basket: the smaller ones would vanish in it.
      const turn = this.base.turn(this.den) - 0.1;
      this.hound?.place(this.base.spot(this.den, v0).add(v1.set(Math.sin(turn) * 0.95, 0, Math.cos(turn) * 0.95)), turn);
      this.hound?.trick('sit');
    }
    if (view === 'scope') Object.assign(this.scope, { yaw: SCOPE.yaw, tilt: SCOPE.tilt });
    // Whoever is visited from afar has the lifter with them afterwards.
    const guest = VISITS[view];
    const spot = guest ? (view in TOWNSFOLK ? view : guest) : view === 'bench' || view === 'stash' ? view : view === 'line' ? 'lift' : view === 'dog' ? this.den : view === 'plans' ? 'jobs' : view === 'kitchen' ? view : view === 'scope' ? 'telescope' : null;
    if (spot && this.stroll.at.distanceTo(this.base.spot(spot, v0)) > 3) {
      const turn = this.base.turn(spot);
      const person = !!guest;
      // Beside the basket, not in it.
      if (view === 'dog') v0.add(v1.set(Math.sin(turn - 1.9) * 1.15, 0, Math.cos(turn - 1.9) * 1.15));
      if (person) v0.add(v1.set(Math.sin(turn) * 1.7, 0, Math.cos(turn) * 1.7));
      v0.y = this.base.solids.height(v0.x, v0.z, v0.y);
      this.stroll.place(v0, person ? turn + Math.PI : turn);
    }
    this.view = view;
    return true;
  }

  /** The player looks about: with the mouse on a walk, or through the telescope. */
  public look(x: number, y: number): void {
    if (this.view === 'scope') {
      const k = SCOPE.fov / 60;
      this.scope.yaw -= x * k;
      this.scope.tilt = THREE.MathUtils.clamp(this.scope.tilt + y * k, -0.7, 0.35);
    } else if (this.walking) this.stroll.look(x, y);
  }

  /** What can be done here: the closest thing in front of the lifter, and something with the dog. */
  public offers(): Offer[] {
    if (!this.walking || this.petting > 0) return [];
    const { at, body } = this.stroll;
    let best: Spot | null = null;
    let least = Infinity;
    for (const s of this.spots) {
      const x = s.at.x - at.x;
      const z = s.at.z - at.z;
      const d = Math.hypot(x, z);
      if (d > s.near || Math.abs(s.at.y - at.y) > 1) continue;
      // What lies behind the back counts as farther away.
      const w = d + (d > 0.5 && (x * Math.sin(body) + z * Math.cos(body)) / d < -0.3 ? 0.9 : 0);
      if (w < least) [best, least] = [s, w];
    }
    const out: Offer[] = best ? [best] : [];
    // Whoever wants something says so first.
    const who = best && (best.who ?? VISITS[best.act as LobbyView]);
    if (who && this.wants.has(who)) out.push({ act: 'ask', label: 'HELP', about: who.toUpperCase(), icon: 'handshake', who });
    const { hound, pet } = this;
    if (hound && pet && hound.at.distanceTo(at) < 1.7) {
      const name = pet.name.toUpperCase();
      out.push({ act: 'pet', label: 'PET', about: name, icon: 'dog' });
      if (hound.playful && !best) out.push({ act: 'ball', label: 'THROW', about: 'THE BALL', icon: 'tennis' });
    }
    return out.slice(0, 2);
  }

  /** The lifter kneels down to the dog. */
  public stroke(): void {
    const { hound, stroll } = this;
    if (!hound || this.petting > 0) return;
    this.petting = PET;
    const turn = Math.atan2(hound.at.x - stroll.at.x, hound.at.z - stroll.at.z);
    stroll.body = turn;
    hound.turn = turn + Math.PI - 0.5;
    hound.pet(PET);
    this.you!.habit('kneel');
    this.move();
  }

  /** From here the camera glides to wherever it wants to be next. */
  private move(): void {
    Object.assign(this.from, this.shot, { at: this.from.at.copy(this.shot.at) });
    this.way = 0;
  }

  public throwBall(): void {
    const { stroll, hound, you } = this;
    if (!hound || !you) return;
    stroll.body = stroll.yaw + Math.PI;
    you.gesture('throw', 0.7);
    hound.fetch(v0.copy(stroll.at).add(v1.set(Math.sin(stroll.body) * 0.4, 1.6, Math.cos(stroll.body) * 0.4)), stroll.body);
  }

  public trick(what: Trick): void {
    this.hound?.trick(what);
  }

  /** Somebody says something for so many seconds. */
  public talk(who: string, seconds: number): void {
    this.folk.get(who)?.talk(seconds);
    this.speaker = who;
    this.speaks = seconds;
    if (seconds) this.acts.get(who)?.cue(seconds);
  }

  // ------------------------------------------------------------------ for the bubbles

  /** Nobody is thrown into the air here, and nobody stands in front. */
  public readonly where = null;

  public get lifter(): Figure | null {
    return this.walking && this.you?.root.visible ? this.figure(this.you) : null;
  }

  public figures(): Map<string, Figure> {
    const out = new Map<string, Figure>();
    if (!this.open || !this.camera || (this.view !== 'base' && this.view !== 'dog')) return out;
    for (const [name, p] of this.folk) {
      if (!this.acts.has(name) && name !== 'Grandma') continue;
      // Not through walls, and not from the other end of the house.
      const eye = this.camera.position;
      if (p.root.position.distanceTo(eye) > 11) continue;
      p.bone('Head', v0);
      if (!this.base.solids.clear(eye.x, eye.y, eye.z, v0.x, v0.y + 0.1, v0.z)) continue;
      const f = this.figure(p);
      if (f) out.set(name, f);
    }
    return out;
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

  // ------------------------------------------------------------------ every frame

  /** `controls`: what the player wants to do on a walk. */
  public update(dt: number, camera: THREE.PerspectiveCamera, controls: Controls | null, free: FreeArea, beat: Beat | null): void {
    const you = this.you!;
    this.camera = camera;
    this.time += dt;
    this.speaks = Math.max(0, this.speaks - dt);
    const { stroll, hound, valley } = this;

    // ---- the lifter
    if (this.petting > 0 && (this.petting -= dt) <= 0) {
      you.habit('idle');
      you.reach.r.w = 0;
      this.move();
    }
    const walks = this.walking && this.petting <= 0;
    stroll.update(dt, walks ? controls : null, you, (kind, vol) => this.sound.foot(kind, vol));
    you.root.visible = (this.view === 'base' || this.view === 'dog') && (this.petting > 0 || !stroll.tight);
    valley.lightOn(stroll.at, you.light);
    you.light.uAmb.value.multiplyScalar(FACES);
    if (this.petting > 0 && hound) this.hand(you, hound);
    you.update(dt);

    // ---- the dog
    if (hound) {
      // On its own page it looks at the player.
      if (this.view === 'dog') {
        v0.copy(camera.position);
        hound.wait();
      } else you.head(v0);
      hound.update(dt, { at: stroll.at, head: v0, turn: stroll.body });
      valley.lightOn(hound.at, hound.dog.light);
      hound.dog.light.uAmb.value.multiplyScalar(FACES);
      valley.lightOn(hound.ball.position, hound.light);
      hound.dog.detail(hound.at.distanceTo(camera.position));
    }

    // ---- everybody else
    for (const [name, p] of this.folk) this.live(name, p, dt, beat);

    // ---- the picture
    const W = window.innerWidth;
    const H = window.innerHeight;
    const s = this.aim(dt, W, H, free);
    const now = this.shot;
    this.way = Math.min(1, this.way + dt / GLIDE);
    const k = ease(this.way);
    const { from } = this;
    now.at.lerpVectors(from.at, s.at, k);
    now.yaw = from.yaw + angleDiff(from.yaw, s.yaw) * k;
    for (const n of ['tilt', 'fov', 'sx', 'sy'] as const) now[n] = lerp(from[n], s[n], k);
    camera.position.copy(now.at);
    camera.rotation.set(now.tilt, now.yaw, 0, 'YXZ');
    camera.fov = now.fov;
    camera.aspect = W / H;
    camera.setViewOffset(W, H, now.sx, now.sy, W, H);
    camera.updateMatrixWorld();

    this.burn(dt);
    this.base.update(dt, camera);
    this.sound.listener(camera.position, camera.getWorldDirection(v0));
    valley.update(dt, this.view === 'base' ? stroll.at : v1.copy(camera.position).addScaledVector(v0, 2), camera, 0.12);
  }

  private live(name: string, p: Person, dt: number, beat: Beat | null): void {
    const act = this.acts.get(name);
    p.beat = beat?.at ?? null;
    const eye = this.view === 'base' ? this.you!.head(v1).clone() : this.camera!.position;
    const near = p.root.position.distanceTo(this.stroll.at);
    // Whoever hides a sandwich feels it when somebody comes close.
    act?.step(p, dt, name === 'Henk' && near < 2.6 && this.walking ? 1 : 0);
    const says = this.speaks > 0 && this.speaker === name;
    const visited = !this.walking && VISITS[this.view] === name;
    const k = (this.heads.get(name) ?? 0) + ((says || visited || (!act && near < 3.2) ? 1 : 0) - (this.heads.get(name) ?? 0)) * (1 - Math.exp(-5 * dt));
    this.heads.set(name, k);
    if (!act) p.gaze.left = p.gaze.up = 0;
    if (k > 0.01) face(p, eye, k);
    const far = p.root.position.distanceTo(this.camera!.position);
    p.detail(far > 9 ? 1 : 0);
    p.update(dt);
  }

  /** The right hand strokes the head of the dog, back and forth. */
  private hand(p: Person, h: Hound): void {
    const k = Math.min(1, (PET - this.petting) * 2.5, this.petting * 2.5);
    h.dog.at('head', v0);
    v0.y += h.dog.tall * 0.16 + 0.015 * Math.sin(this.time * 9);
    v0.addScaledVector(v1.set(Math.sin(h.turn), 0, Math.cos(h.turn)), -0.05 + 0.07 * Math.sin(this.time * 5));
    const { r } = p.reach;
    r.at.copy(v0).sub(p.root.position).applyAxisAngle(v1.set(0, 1, 0), -p.root.rotation.y);
    r.fingers.set(0.1, -0.15, 1);
    r.palm.set(0, -1, -0.1);
    r.w = k;
    face(p, v0, k);
  }

  /** The hearth. */
  private burn(dt: number): void {
    const [x, y, z, size] = this.base.house.data.fires[0];
    const s = this.sprites;
    const { time: t } = this;
    const flame = (fx: number, fy: number, fz: number, big: number, phase: number): void => {
      s.show(fx, fy, fz, 0, 0, 0, { life: 1, size: big, color: '#ffb46a', bright: 7, alpha: 0.95, film: Film.Flame, from: phase, till: 1.05, turn: 1 });
      s.show(fx, fy, fz, 0, 0, 0, { life: 1, size: big * 0.8, color: '#ffb46a', bright: 7, alpha: 0.95, film: Film.Flame, from: phase + 0.45, till: 1.25, turn: -1 });
    };
    flame(x, y, z, 1.3 * size, 0);
    for (let i = 0; i < 3; i++) flame(x + Math.sin(i * 2.1) * 0.5 * size, y - 0.08, z + Math.cos(i * 2.1) * 0.5 * size, (0.75 - 0.12 * i) * size, i * 0.29);
    s.show(x, y + 0.5, z, 0, 0, 0, { life: 1, size: size * 4.6, color: '#ff8a30', bright: 0.16 + 0.04 * Math.sin(t * 17) * Math.sin(t * 11), light: 1, tile: Tile.Dot, turn: 0 });
    if (Math.random() < dt * 4) s.add(x, y + 0.3, z, (Math.random() - 0.5) * 0.4, 1 + Math.random(), (Math.random() - 0.5) * 0.4, { life: 0.8 + Math.random(), size: 0.014 + Math.random() * 0.014, color: '#ff9a40', bright: 9, light: 1, tile: Tile.Dot, gravity: -0.8, drag: 0.8, drift: 1.4 });
    s.update(dt);
    this.crackle.set(v0.set(x, y, z), 1);
  }

  /** Where the camera wants to be. */
  private aim(dt: number, W: number, H: number, free: FreeArea): Shot {
    const s = this.want;
    const { base, view, stroll } = this;
    const { floor } = base;
    const sway = Math.sin(this.time * 0.31) * 0.05;
    const look = v0;
    if (view === 'scope') {
      base.spot('telescope', s.at).y = floor + 1.75;
      s.at.x += 1.6;
      s.yaw = this.scope.yaw + sway * 0.05;
      s.tilt = this.scope.tilt + Math.sin(this.time * 0.47) * 0.0015;
      s.fov = SCOPE.fov;
      s.sx = s.sy = 0;
      return s;
    }
    if (view === 'base') {
      if (this.petting <= 0 || !this.hound) return stroll.shot(dt, s, W / H);
      // From the side, with both of them in the picture.
      const { at } = this.hound;
      look.lerpVectors(stroll.at, at, 0.55).y += 0.62;
      const side = stroll.body + Math.PI / 2;
      s.at.copy(look).add(v1.set(Math.sin(side) * 2.3, 0.35, Math.cos(side) * 2.3));
      const far = s.at.distanceTo(look);
      v1.subVectors(s.at, look).divideScalar(far);
      const wall = base.solids.ray(look.x, look.y, look.z, v1.x, v1.y, v1.z, far + 0.2);
      if (wall) s.at.copy(look).addScaledVector(v1, Math.max(0.8, wall.dist - 0.2));
      return frame(s, look, 1.7, 1.7, W, H, free);
    }
    const guest = VISITS[view];
    if (guest) {
      // From the hips up: this is a talk.
      const { root } = this.folk.get(guest)!;
      look.copy(root.position).y += guest === 'Grandma' ? 0.95 : 1.27;
      const turn = root.rotation.y + 0.16;
      s.at.set(look.x + Math.sin(turn) * 2.45 + sway, floor + 1.5, look.z + Math.cos(turn) * 2.45);
      return frame(s, look, 1.34, 0.74, W, H, free);
    }
    if (view === 'dog') {
      if (this.hound) look.copy(this.hound.at).y += this.hound.dog.tall * 0.55;
      else base.spot(this.den, look);
      const turn = base.turn(this.den) - 0.1;
      s.at.set(look.x + Math.sin(turn) * 2.5 + sway, floor + 0.85, look.z + Math.cos(turn) * 2.5);
      const big = THREE.MathUtils.clamp((this.hound?.dog.tall ?? 0.6) * 2, 0.72, 1.3);
      return frame(s, look, big, big, W, H, free);
    }
    const sight = SIGHTS[view];
    if (sight) {
      s.at.set(sight.from[0] + sway, floor + sight.from[1], sight.from[2]);
      return frame(s, look.set(sight.look[0], floor + sight.look[1], sight.look[2]), sight.tall, sight.wide, W, H, free);
    }
    if (view === 'stash') {
      base.spot('stash', look);
      s.at.set(look.x + 3.4, floor + 1.7, look.z + 0.9 + sway);
      look.set(look.x - 1.4, floor + 1.15, look.z - 0.6);
      return frame(s, look, 2.4, 3.4, W, H, free);
    }
    // The great wheel, and the rope that goes out over the valley.
    base.spot('start', look);
    s.at.set(base.spot('lift', v1).x - 3.6, floor + 2.1, v1.z + 1.4 + sway);
    look.set(v1.x + 3.6, floor + 2.5, v1.z - 0.8);
    return frame(s, look, 3, 3, W, H, free, W < H * 0.75 ? 70 : 58);
  }
}
