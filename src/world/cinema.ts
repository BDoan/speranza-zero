import * as THREE from 'three';
import type { Foe } from '../ai/foe';
import { Moviegoers } from '../ai/moviegoers';
import { Rival } from '../ai/rival';
import type { Warden } from '../ai/wardens';
import type { Loop } from '../audio/sound';
import { INK } from '../fx/comic';
import { kernel, popcorn } from '../fx/rounds';
import { Film, LENS, shadowOf } from './film';
import type { House } from './house';
import { weatherUniforms } from './materials';
import { Reel, REELS } from './reels';
import type { Offer, Yard } from './works';

/** The hall, among the parts of the building (tools/art/cinema_plan.py). */
const HALL = 2;
/** Its loudspeaker hangs behind the screen. */
const SPEAKER = new THREE.Vector3(-51.6, -3, 142);
/** The booth: its projector, and where the three reels lie. */
const PROJECTOR = new THREE.Vector3(-37.05, -0.8, 142);
const SHELF: [Reel, THREE.Vector3][] = [
  ['magnet', new THREE.Vector3(-34.6, -0.8, 141.65)],
  ['love', new THREE.Vector3(-36, -0.8, 140.65)],
  ['slides', new THREE.Vector3(-37.1, -0.8, 143.9)]
];
const MUSIC: Record<Reel, string> = { love: 'film-love', magnet: 'film-horror', slides: 'film-slides' };
/** The popcorn machine on the counter of the lobby: where one stands to reach it, and its kettle. */
const CORN = new THREE.Vector3(-34.6, -5.9, 142);
const KETTLE = new THREE.Vector3(-34.95, -4.35, 142);
/** Seconds in each film: the kiss, the end, the monster, and a new slide every four. */
const KISS = 22.6;
const FIN = 26.5;
const BITES = 12;
const SLIDE = 4;
/** Seconds until the lamps of the hall have gone down or up. */
const DIMS = 1.3;
/** Seconds somebody may stand in the light, and until the audience does something about it. */
const EXCUSED = 1.3;
const ENOUGH = 6.5;
/** From the switch of the popcorn machine to its lid going through the roof. Machines this near sit down: metres, seconds. */
const LID = 0.42;
const NEAR = 4.5;
const STUNS = 3.2;
/** How strongly the screen lights up the hall. */
const GLOW = 1.5;
/** Most shadows on the screen at a time. */
const ACTORS = 8;

/** This far from the middle of the picture somebody is still in it: a cosine. Words for nobody hang above the middle: metres. */
const IN_VIEW = 0.85;
const ASIDE = new THREE.Vector3(0, 1.1, 0);

const v0 = new THREE.Vector3();
const HUSH = 'DOWN IN|FRONT!';
const WORDS: [string, { top: string; low: string; star?: string }][] = [[HUSH, INK.boom], ['SIT!', INK.red], ['BOO!', INK.violet]];

/**
 * The cinema LUX. Its film has run without a break since that morning, and the robots of the town have found it. As
 * long as it runs they see nothing else. In the booth lie three reels, and each does something else to the audience.
 */
export class Cinema {
  private readonly film = new Film();
  private readonly crowd: Moviegoers;
  private music: Loop | null = null;
  private hum: Loop | null = null;
  private pops: Loop | null = null;
  /** How bright the lamps of the hall burn. */
  private hall = 0;
  private readonly seen = new Set<Reel>();
  /** Seconds somebody has been standing in the light. */
  private rude = 0;
  private told = 0;
  private shaded = false;
  /** Seconds since somebody has switched off the popcorn machine. */
  private burst = -1;
  private corn = 0;
  private entered = false;

  constructor(
    private readonly raid: Yard,
    private readonly house: House,
    rank: number
  ) {
    this.crowd = new Moviegoers(raid, house.bounds, rank);
    raid.scene.add(this.film.group);
    this.film.show('love');
    this.film.time = Math.random() * 12;
    raid.knacks.comic.learn(WORDS);
    this.heap(1);
    this.shine(0);
  }

  private heap(size: number): void {
    this.house.loose.get('heap')?.scale.setScalar(size);
  }

  /** The light of the hall and of the film, for walls, furniture and everybody in it. */
  private shine(flicker: number): void {
    weatherUniforms.uHall.value = this.hall;
    const { reel, glow } = this.film;
    weatherUniforms.uFilm.value.set(reel ? REELS[reel].tint : '#000000').multiplyScalar(GLOW * glow * (1 - 0.12 * flicker));
  }

  // ------------------------------------------------------------------ what hands can do here

  public offers(offer: Offer): void {
    const { reel } = this.film;
    if (reel) offer(PROJECTOR, 1.7, 'power', 'STOP THE FILM', () => this.stop(), LENS);
    for (const [r, at] of SHELF)
      if (r !== reel) offer(at, 1.6, 'reel', `SHOW “${REELS[r].name}”`, () => this.change(r, at), at.clone().setY(at.y + 1.2));
    if (this.burst < 0) offer(CORN, 1.9, 'power', 'TURN IT OFF', () => this.off(), KETTLE);
  }

  private stop(): void {
    const { raid } = this;
    const p = raid.player;
    p.start('STOPPING THE FILM', 0.9, () => {
      this.film.show(null);
      this.quiet();
      raid.sound.play('film-tears', LENS, 1);
      const those = this.crowd.rapt.length;
      this.crowd.stop();
      if (those) {
        raid.sound.play('crowd-boo', v0.set(-45, -4.5, 142), 1);
        raid.knacks.comic.pop('BOO!', v0.set(-45, -3.4, 142), 0.08, 1.4);
        raid.tell('You stopped it before the end. Now they all want a word with you.', 'bad');
      } else raid.tell('The film is over. Nobody claps.', 'info');
    }, 1);
    p.person.gesture('use', 0.9);
  }

  private change(reel: Reel, at: THREE.Vector3): void {
    const { raid } = this;
    const p = raid.player;
    p.start(`THREADING “${REELS[reel].name}”`, 1.8, () => {
      this.quiet();
      this.film.show(reel);
      this.crowd.show(reel);
      raid.sound.play('latch', at, 0.8, 0.8);
      const first = !this.seen.has(reel);
      this.seen.add(reel);
      if (first) raid.earn(60, `Now showing: ${REELS[reel].name}`);
      if (reel === 'magnet') raid.tell('Not a film for metal people. Give it twelve seconds.', 'info');
      if (reel === 'slides') raid.tell('312 slides. Nobody has ever stayed awake for the cheese.', 'info');
    }, 1);
    p.person.gesture('use', 1.8);
  }

  private off(): void {
    const { raid } = this;
    const p = raid.player;
    p.start('TURNING IT OFF', 0.8, () => {
      this.burst = 0;
      this.pops?.stop();
      this.pops = null;
      raid.sound.play('popcorn-bursts', KETTLE, 1);
    }, 1);
    p.person.gesture('use', 0.8);
  }

  /** Its lid goes. */
  private lid(): void {
    const { raid } = this;
    popcorn(raid.fx, KETTLE, 1);
    raid.later(0.12, () => popcorn(raid.fx, KETTLE, 1));
    raid.fx.shake += 0.5;
    this.heap(1.6);
    raid.earn(40, 'Extra large');
    raid.tell('So that is why nobody ever turned it off.', 'good');
    for (const f of raid.foes) if (f.alive && f.pos.distanceTo(CORN) < NEAR) f.daze(STUNS);
    raid.noise(CORN, 22, raid.player, 'thing');
  }

  // ------------------------------------------------------------------ every frame

  public update(dt: number): void {
    const { film, raid, crowd } = this;
    crowd.update(dt);
    const p = raid.player.pos;
    const near = this.house.bounds.distanceToPoint(p) < 40;
    const { sight } = this.house;
    const before = film.time;
    this.hall = THREE.MathUtils.clamp(this.hall + (film.reel ? -dt : dt) / DIMS, 0, 1);
    this.actors(near);
    film.update(dt, this.hall, near && sight!.shows(HALL));
    this.shine(Math.random());
    if (film.reel) this.scenes(film.reel, before, film.time);
    this.noises(near);
    this.reels(dt);
    this.kettle(dt, p);
    this.manners(dt);
    if (this.entered || sight!.part(p) === 0) return;
    this.entered = true;
    raid.earn(40, 'Got a seat at the Lux');
    raid.later(1, () => film.reel === 'love' && raid.tell('Now showing: HEARTS OF TIN. As long as it runs, they see nothing else.', 'info'));
  }

  /** Whoever may throw a shadow: those in the light, and only them. */
  private actors(near: boolean): void {
    const { film, raid } = this;
    film.cast.length = 0;
    if (!near || !film.reel) return;
    const add = (root: THREE.Object3D, at: THREE.Vector3): void => {
      if (film.cast.length < ACTORS && root.visible && at.x < LENS.x && this.house.sight!.part(v0.copy(at).setY(at.y + 0.5)) === HALL) film.cast.push(root);
    };
    add(raid.player.person.root, raid.player.pos);
    for (const f of raid.foes) add(f instanceof Rival ? f.person.root : (f as Warden).machine.root, f.pos);
  }

  /** What happens in the film happens in the hall as well. */
  private scenes(reel: Reel, before: number, now: number): void {
    const { raid, crowd } = this;
    const at = (t: number): boolean => (before < t && now >= t) || (now < before && now >= t);
    const crowded = crowd.rapt.length > 0;
    const say = (id: string, loud = 0.8): void => void (crowded && raid.sound.play(id, v0.set(-45, -4.5, 142), loud));
    if (reel === 'love') {
      if (at(KISS)) say('crowd-aww');
      if (at(FIN)) say('crowd-claps', 0.7);
    } else if (reel === 'magnet') {
      if (!at(BITES)) return;
      say('crowd-scream', 1);
      const n = crowd.flee();
      if (n < 2) return;
      raid.fx.shake += 0.25;
      raid.earn(20 * n, 'Cleared the house');
    } else if (Math.floor(before / SLIDE) !== Math.floor(now / SLIDE)) {
      const awake = crowd.rapt.some((f) => !f.dozes);
      crowd.nod(0.4);
      if (awake) raid.later(2.2, () => crowd.rapt.length > 1 && crowd.rapt.every((f) => f.dozes) && raid.earn(80, 'Bored them to sleep'));
    }
    // Pictures and music begin again together.
    if (now < before) this.quiet();
  }

  private quiet(): void {
    this.music?.stop();
    this.music = null;
  }

  private noises(near: boolean): void {
    const { sound } = this.raid;
    const { reel, time } = this.film;
    if (!near || !reel) {
      this.quiet();
      this.hum?.stop();
      this.hum = null;
    } else {
      this.music ??= sound.loop(MUSIC[reel], time / REELS[reel].long);
      this.music.set(SPEAKER, 0.8);
      this.hum ??= sound.loop('projector');
      this.hum.set(LENS, 0.7);
    }
    if (near && this.burst < 0) {
      this.pops ??= sound.loop('popcorn');
      this.pops.set(KETTLE, 0.8);
    } else {
      this.pops?.stop();
      this.pops = null;
    }
  }

  private reels(dt: number): void {
    if (!this.film.reel) return;
    this.house.loose.get('reel0')?.rotateZ(-dt * 2.2);
    this.house.loose.get('reel1')?.rotateZ(-dt * 3.4);
  }

  /** It does not stop. When it has to, it stops for good. */
  private kettle(dt: number, p: THREE.Vector3): void {
    if (this.burst >= 0) {
      const before = this.burst;
      this.burst += dt;
      if (before < LID && this.burst >= LID) this.lid();
      return;
    }
    if ((this.corn -= dt) > 0 || p.distanceTo(CORN) > 16) return;
    this.corn = 0.08 + 0.22 * Math.random();
    kernel(this.raid.fx, KETTLE, 0.16);
  }

  /** Whoever stands in the light has a large audience, for a short while. */
  private manners(dt: number): void {
    const { raid, film, crowd } = this;
    const p = raid.player;
    const inIt = !!film.reel && p.alive && [1.74, 1.3].some((h) => shadowOf(v0.copy(p.pos).setY(p.pos.y + h)));
    const angry = inIt && crowd.rapt.length > 0;
    this.rude = Math.max(0, this.rude + (angry ? dt : -dt * 1.5));
    if (inIt && !this.shaded) {
      this.shaded = true;
      raid.earn(30, 'A shadow of yourself');
      raid.knacks.comic.learn(WORDS);
    }
    if (!angry) {
      if (!this.rude) this.told = 0;
      return;
    }
    if (this.told === 0 && this.rude > EXCUSED) {
      this.told = 1;
      this.call(HUSH, 0.07);
      raid.sound.play('crowd-boo', v0.set(-45, -4.5, 142), 0.8);
    } else if (this.told === 1 && this.rude > (EXCUSED + ENOUGH) / 2) {
      this.told = 2;
      this.call('SIT!', 0.09);
    } else if (this.told === 2 && this.rude > ENOUGH) {
      this.told = 0;
      this.rude = 0;
      raid.tell('You are standing in front of the kiss. That was too much for them.', 'bad');
      raid.sound.play('crowd-boo', v0.set(-45, -4.5, 142), 1);
      crowd.blame();
    }
  }

  /** One of them says it for all: the nearest in the picture. Behind the player's back it is heard all the same, and stands before the eyes. */
  private call(words: string, size: number): void {
    const { raid, crowd } = this;
    const { eye, front } = raid.fx;
    const off = (f: Foe): number => f.pos.distanceTo(raid.player.pos);
    const inView = (f: Foe): boolean => f.center(v0).sub(eye).normalize().dot(front) > IN_VIEW;
    const [who] = crowd.rapt.filter(inView).sort((a, b) => off(a) - off(b));
    if (who) who.center(v0).setY(who.pos.y + who.spec.tall + 0.5);
    else v0.copy(eye).addScaledVector(front, 5).add(ASIDE);
    raid.knacks.comic.pop(words, v0, size, 1.5);
  }

  public dispose(): void {
    this.quiet();
    this.hum?.stop();
    this.pops?.stop();
    this.film.dispose();
    this.heap(1);
    this.hall = 1;
    this.shine(0);
  }
}
