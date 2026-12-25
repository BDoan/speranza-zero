import * as THREE from 'three';
import { poof } from '../ai/pastime';
import sheet from '../config/neighbors.json';
import { ownGun } from '../config/ownguns';
import { filesOf, GunRack } from '../entities/guns';
import { Around, HOBBIES, Hobby } from '../entities/hobby';
import { lookOf } from '../entities/look';
import { Outfit, Person, under } from '../entities/people';
import { cutAhead } from '../entities/wardrobe';
import { Sprite, Sprites } from '../fx/sprites';
import type { WeaponBuild } from '../types/game';
import type { Valley } from '../world/valley';

/** What the player knows about somebody: that there is somebody, the face, or what they do when nobody is looking. */
export type Known = 'dark' | 'half' | 'full';

/** Which side of them one sees best at what they do, and how much room that takes to the left, to the right and upwards: `tools/art/neighbors.mjs`. */
const SEEN = sheet.who as Record<string, { turn: number; room: number[] }>;
/** The same for somebody who only stands there. */
const STANDS = [-0.62, 0.62, 1.86];

/** Milliseconds of every picture that may go into dressing them. */
const DRESSING = 5;
/** Seconds they stare before they throw up their arms, and until they begin again after the last word. */
const STARE = 0.55;
const AGAIN = 2.2;

/** Those the player has never met. */
const SHADOW = '#050709';

const v0 = new THREE.Vector3();

/** Little clouds at home, where nothing else flies through the air. */
class Clouds {
  private sprites = new Sprites();
  constructor(group: THREE.Group) {
    group.add(this.sprites.mesh);
  }
  public share(): number {
    return 1;
  }
  public put(at: THREE.Vector3, v: THREE.Vector3 | null, s: Sprite): void {
    this.sprites.add(at.x, at.y, at.z, v?.x ?? 0, v?.y ?? 0, v?.z ?? 0, s);
  }
  public update(dt: number): void {
    this.sprites.update(dt);
  }
}

/** Somebody on the way. */
interface Coming {
  name: string;
  known: Known;
  plan: Outfit;
  gun: WeaponBuild | null;
  person: Person | null;
}

/** Somebody who is there. */
interface Visitor {
  name: string;
  known: Known;
  person: Person;
  hobby: Hobby | null;
  /** Seconds since they were caught at it, or -1, and until they begin again. */
  caught: number;
  rest: number;
  /** How often they were poked while they stood there. */
  pokes: number;
  /** They still have to say hello. */
  shy: boolean;
}

/**
 * Whoever is tapped in Grandma's album: they come out of a little cloud in front of the station and show what the player
 * knows about them. Somebody who was only met stands there and says hello, and of the others there is but a shadow.
 */
export class Guest {
  /** They want to say something: a line of theirs, by its name. */
  public onSay: (who: string, line: string) => void = () => {};
  /** Does somebody talk already? Nobody says hello into that. */
  public busy: () => boolean = () => false;
  public onSound: (id: string, vol: number, rate: number) => void = () => {};
  /** The lifter stands there instead. */
  public away = false;
  private clouds: Clouds;
  private next: Coming | null = null;
  private now: Visitor | null = null;
  /** The album is open. */
  private open = false;
  private eye = new THREE.Vector3();
  private around: Around;

  constructor(
    private valley: Valley,
    private group: THREE.Group,
    private rack: GunRack,
    /** Where they stand. */
    private place: THREE.Vector3
  ) {
    this.clouds = new Clouds(group);
    this.around = {
      sound: (id, _at, vol, rate) => this.onSound(id, vol * 0.7, rate),
      puff: (at, size) => poof(this.clouds, at, size),
      floor: () => place.y,
      eye: this.eye
    };
  }

  /** Whoever is there, but not a mere shadow: the camera shows what they say. */
  public get person(): [string, Person] | null {
    return this.now && this.now.known !== 'dark' ? [this.now.name, this.now.person] : null;
  }

  /** Metres to the left, to the right and upwards that they need. */
  public get room(): number[] {
    const v = this.next ?? this.now;
    return v?.known === 'full' ? SEEN[v.name].room : STANDS;
  }

  /** Calls somebody. `armed`: they still have the gun that is theirs alone. Whoever is there already is startled. */
  public call(name: string, known: Known, armed: boolean): void {
    const v = this.next ?? this.now;
    if (v?.name === name && v.known === known) return this.poke();
    this.next?.person?.dispose();
    const own = ownGun(name);
    this.next = {
      name,
      known,
      plan: lookOf(name, 0, '#38c070'),
      gun: armed && own ? { platform: own.gun, own: own.id, optic: 'iron', muzzle: 'flash', barrel: 'standard', mag: 'mag20', ammo: 'fmj' } : null,
      person: null
    };
  }

  /** The album is opened or closed. */
  public show(on: boolean): void {
    if (on === this.open) return;
    this.open = on;
    if (on) return;
    this.away = false;
    this.next?.person?.dispose();
    this.next = null;
    if (this.now) this.puff(0.8);
    this.leave();
  }

  /** The lifter has their clothes on, and shows them. Whoever has nothing to wear does not come out. */
  public makeRoom(): void {
    this.next?.person?.dispose();
    this.next = null;
    if (this.open) this.puff(0.9);
    this.leave();
    this.away = true;
  }

  /** The player taps them. */
  public poke(): void {
    const v = this.now;
    if (!v || v.known === 'dark') return;
    if (v.hobby?.on) {
      if (v.caught >= 0) return;
      v.caught = 0;
      v.hobby.stop(v0.set(this.eye.x, this.place.y, this.eye.z).clone());
      this.onSay(v.name, 'caught');
      return;
    }
    v.rest = AGAIN;
    v.shy = false;
    this.onSay(v.name, `chat${v.pokes++ % 2}`);
  }

  /** Somebody says something for so many seconds. */
  public talk(who: string, seconds: number): void {
    const v = this.now;
    if (v?.name !== who) return;
    v.person.talk(seconds);
    v.rest = Math.max(v.rest, seconds + AGAIN);
  }

  /** Somebody comes or goes there. */
  public puff(size: number, at = this.place): void {
    this.around.puff(at, size);
    this.onSound('pop', 0.4, 1.1);
  }

  private leave(): void {
    this.now?.hobby?.dispose();
    this.now?.person.dispose();
    this.now = null;
  }

  /** Dresses whoever is on the way, a little in every picture. */
  private dress(): void {
    const n = this.next;
    if (!n) return;
    if (!n.person) {
      if (cutAhead(under(n.plan), DRESSING)) n.person = new Person(n.plan, true, true);
    } else if (n.person.fit()) {
      this.next = null;
      this.leave();
      this.come(n, n.person);
    }
  }

  private come({ name, known, gun }: Coming, person: Person): void {
    this.away = false;
    const v: Visitor = (this.now = { name, known, person, hobby: null, caught: -1, rest: 0, pokes: 0, shy: known === 'half' });
    person.root.position.copy(this.place);
    this.group.add(person.root);
    this.valley.lightOn(this.place, person.light);
    if (known === 'dark') {
      // Nothing but a shadow with its arms crossed.
      for (const m of [person.mesh, person.gear]) {
        (m.material as THREE.Material).dispose();
        m.material = new THREE.MeshBasicMaterial({ color: SHADOW });
      }
      person.stowed = true;
      person.habit('arms', true);
    } else if (gun) void this.rack.need(filesOf(gun)).then(() => this.now === v && person.hold(this.rack.assemble(gun, person.light)));
    if (known === 'full') this.begin(v);
    else this.puff(0.7);
  }

  private begin(v: Visitor): void {
    v.caught = -1;
    v.hobby = new Hobby(v.person, HOBBIES[v.name], this.around);
    v.hobby.begin();
  }

  /** `yaw`: which way they look when they look at the camera, with what the player's finger adds to it. */
  public update(dt: number, camera: THREE.PerspectiveCamera, yaw: number): void {
    this.clouds.update(dt);
    if (!this.open) return;
    this.eye.copy(camera.position);
    this.dress();
    const v = this.now;
    if (!v) return;
    const { person: p, hobby: h } = v;
    p.speed = p.crouch = 0;
    if (v.shy && !this.busy()) {
      v.shy = false;
      this.onSay(v.name, 'meet');
    }
    if (h && v.caught >= 0) {
      v.caught += dt;
      if (h.on && v.caught > STARE) h.drop(true);
      // Everything is put away, and it begins again.
      if (h.over && (v.rest -= dt) <= 0) {
        this.puff(0.8);
        h.dispose();
        this.begin(v);
      }
    }
    const now = v.hobby;
    if (now?.on) now.ground.rotation.y = yaw + SEEN[v.name].turn;
    if (now && !now.over) now.before(dt, this.place, yaw);
    else p.root.rotation.set(0, yaw, 0);
    p.update(dt);
    now?.after(dt);
  }
}
