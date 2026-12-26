import * as THREE from 'three';
import { rnd } from '../ai/foe';
import type { Area } from '../ai/nav';
import { Bed, Shoppers, STREET_FLOOR } from '../ai/shoppers';
import type { Townsfolk } from '../ai/townsfolk';
import type { Loop } from '../audio/sound';
import { INK } from '../fx/comic';
import { Dummies } from './dummies';
import { Escalator } from './escalator';
import type { House } from './house';
import { Lisl } from './lisl';
import { LootBox } from './loot';
import { weatherUniforms } from './materials';
import type { Valley } from './valley';
import type { Offer, Yard } from './works';

/** Seconds after the switch: the horn, the lamps of each floor from the top one down, the moving stairs, and the doors. */
const HORN = 0.5;
const LAMPS = [1.1, 2, 2.9];
const RUNS = 3.4;
const DOORS = 4.8;
/** The lamps burn from this height upwards: beds, home and toys, everything. */
const LIT = [3.7, -1.2, -99];
/** Up to where the glass over the bargain is lifted, and how fast: metres, metres per second. */
const LIFTS = 2.6;
const HOIST = 1.3;
/** The great door: where one stands before it, inside. */
const DOOR = new THREE.Vector3(-9.6, STREET_FLOOR, 106);
/** Nobody walks through it while it is shut. */
const SILL: Area = { x0: -9.8, z0: 102.8, x1: -7.4, z1: 109.2, y: STREET_FLOOR };
/** The mattresses under the well: their middle, and so far round it one comes down on something soft. */
const HEAP = new THREE.Vector3(-26.8, STREET_FLOOR, 106);
const SOFT = 3.6;
/** Faster than this the mattresses throw one up again, by this share of it: metres per second. */
const BOUNCES = 6;
const SPRINGS = 0.5;
/** The moving stairs (UPWARD in tools/art/store_plan.py): x and height of their upper ends. */
const TOPS: [number, number][] = [[-27.2, -1], [-20.8, 3.9]];
/** The middle of the hall, for music that comes from everywhere in it. */
const MIDDLE = new THREE.Vector3(-24, -2, 106);
/** Seconds between two announcements. */
const SPEAKS = [32, 55] as const;
const BEFORE = [
  'Dear customers: the sale begins in a moment. It has been a moment since that morning.',
  'Dear customers: please do not wake the beds.',
  'Dear customers: the mannequins are not for sale. They are staff.',
  'Would the owner of a small husband please come to the ground floor.'
];
const AFTER = [
  'Dear customers: everything must go. So must you.',
  'Dear customers: one per household. There is only one.',
  'Dear customers: 90 percent off. The other 10 percent is glue.'
];
const WORDS: [string, { top: string; low: string; star?: string }][] = [['HELLO.', INK.violet], ['BOING!', INK.boom], ['MINE!', INK.red]];

const v0 = new THREE.Vector3();

/** Where a piece of furniture stands and which way it is turned. */
function stand([, x, y, z, , qy, , qw]: House['data']['rows'][number], up: number): Bed {
  return [new THREE.Vector3(x, y + up, z), 2 * Math.atan2(qy, qw)];
}

/**
 * The department store GALERIE STILLWATER. Its sale should have begun on that morning. The doors are shut, the robots of
 * the town sleep in its beds, and in the office on the top floor there is still the switch: BLACK FRIDAY.
 */
export class Store {
  private readonly house: House;
  private readonly crowd: Shoppers;
  private readonly dummies: Dummies;
  private readonly lisl: Lisl;
  private readonly stairs: Escalator[];
  private readonly switch: THREE.Vector3;
  /** What it is all about, and the glass over it. */
  private readonly bargain: THREE.Vector3;
  private box: LootBox | null = null;
  /** Seconds since the sale has begun. Below zero it has not. */
  private since = -1;
  private flicker = 0;
  private taken = false;
  private entered = false;
  private met = false;
  private jumps = 0;
  private speaks = rnd(18, 30);
  private said = 0;
  private music: Loop | null = null;
  private snore = 2;

  constructor(
    private readonly raid: Yard,
    private readonly valley: Valley,
    private readonly folk: Townsfolk,
    rank: number
  ) {
    const h = (this.house = valley.store);
    const { rows, pieces, loose, swaps } = h.data;
    const place = (row: number): THREE.Vector3 => new THREE.Vector3(rows[row][1], rows[row][2], rows[row][3]);
    const all = (name: string, up: number): Bed[] => rows.filter(([k]) => pieces[k] === name).map((r) => stand(r, up));
    this.bargain = place(loose!.microwave);
    this.switch = place(swaps!.sale[0]);
    this.crowd = new Shoppers(raid, h.bounds, all('bed_low', 0.46), all('emperor', 0.6)[0], rank);
    this.dummies = new Dummies(raid, h);
    this.lisl = new Lisl(raid, h);
    this.stairs = TOPS.map((top, i) => new Escalator(place(loose![`steps${i}`]), top, raid.sound, () => h.loose.get(`steps${i}`)));
    this.doors(false);
    this.lamps(99, 0);
    this.stage(0);
    raid.knacks.comic.learn(WORDS);
    raid.player.onLanded = (speed) => this.landed(speed);
  }

  /** So many metres from the lowest lamps that burn to the top, and how bright they are. */
  private lamps(from: number, power: number): void {
    weatherUniforms.uSale.value.set(from, power);
  }

  private doors(open: boolean): void {
    const { raid, valley } = this;
    valley.town.turn('galerie', open);
    const { shut } = this.house.sight!;
    if (open) shut.delete('front');
    else shut.add('front');
    raid.solids.setBox(valley.gates.galerie, open ? 0 : 3);
    raid.nav.bar(SILL, !open);
  }

  /** The pedestal under the dome: how far the glass has been lifted, and whether there is still something under it. */
  private stage(up: number): void {
    const { loose, data } = this.house;
    const jar = loose.get('jar');
    if (jar) jar.position.y = data.rows[data.loose!.jar][2] + up;
    const m = loose.get('microwave');
    if (m) m.visible = !this.taken;
  }

  // ------------------------------------------------------------------ what hands can do here

  public offers(offer: Offer): void {
    if (this.since >= 0) return;
    const { bargain, raid } = this;
    // It is reached for from in front of the wall, so that it comes before the case beside it.
    offer(v0.copy(this.switch).setZ(this.switch.z - 0.7).clone(), 1.7, 'power', 'START BLACK FRIDAY', () => this.begin(), this.switch.clone().setY(this.switch.y + 1.5));
    const no = (text: string) => (): void => {
      raid.sound.play('deny', null, 0.6);
      raid.tell(text, 'info');
    };
    offer(v0.copy(bargain).setY(STREET_FLOOR).clone(), 2.1, 'case', 'LIFT THE GLASS', no('It is locked until the sale begins. The switch is in the manager’s office, on the top floor.'), bargain.clone().setY(bargain.y + 0.4));
    offer(DOOR, 2, 'power', 'OPEN THE DOORS', no('They open when the sale begins. Not a moment sooner. Signed, the manager.'), DOOR.clone().setY(DOOR.y + 1.4));
  }

  private begin(): void {
    const { raid } = this;
    const p = raid.player;
    p.start('STARTING BLACK FRIDAY', 1.5, () => {
      const at = this.switch.clone().setY(this.switch.y + 1.5);
      this.since = 0;
      this.house.turn('sale', true);
      raid.sound.play('main-switch', at, 0.9, 1.15);
      raid.fx.sparks(at, v0.set(0, 0.4, -1), 22, 2, 6, 0.7, '#ffd27a', 5);
      raid.fx.shake += 0.3;
      raid.earn(150, 'Black Friday');
    }, 1.2);
    p.person.gesture('use', 1.5);
  }

  /** Something has been opened. Only one thing matters. */
  public opened(box: LootBox): void {
    const { raid } = this;
    if (box.label === 'SELF-CHECKOUT' && this.house.place(box.pos) !== null) {
      for (let i = 0; i < 3; i++) raid.later(0.3 + i * 0.35, () => raid.sound.play('beep', box.pos, 0.8, i === 2 ? 0.6 : 1));
      raid.later(1.1, () => raid.tell('Unexpected item in the bagging area.', 'info'));
      return;
    }
    if (box !== this.box) return;
    this.taken = true;
    this.stage(LIFTS);
    raid.sound.play('till', this.bargain, 1);
    raid.earn(150, 'The one and only');
    const those = this.crowd.robbed();
    if (!those) return void raid.tell('It was the only one, and nobody is left to be angry.', 'good');
    raid.sound.play('crowd-aww', this.bargain, 1);
    raid.later(1.5, () => {
      raid.sound.play('crowd-boo', this.bargain, 1, 1.15);
      raid.knacks.comic.pop('MINE!', v0.copy(this.bargain).setY(this.bargain.y + 1.6), 0.09, 1.5);
      raid.tell('It was the only one. They all saw who took it.', 'bad');
    });
  }

  /** Down from the upper floors into the mattresses. */
  private landed(speed: number): boolean {
    const { raid } = this;
    const p = raid.player;
    if (Math.hypot(p.pos.x - HEAP.x, p.pos.z - HEAP.z) > SOFT || Math.abs(p.pos.y - HEAP.y) > 1.8) return false;
    if (speed < BOUNCES) return true;
    raid.sound.play('boing', p.pos, 0.9, rnd(0.8, 1));
    raid.fx.dust(p.pos, 1.4, 8);
    raid.knacks.comic.pop('BOING!', v0.copy(p.pos).setY(p.pos.y + 0.6), 0.06);
    // Still in the middle of coming down.
    raid.later(0, () => p.toss(speed * SPRINGS));
    if (speed > 15) raid.earn(this.jumps++ ? 10 : 60, 'Tested the mattress');
    return true;
  }

  // ------------------------------------------------------------------ every frame

  /** Call before the player moves: the moving stairs carry whoever stands on them. */
  public update(dt: number): void {
    const { raid, house } = this;
    const p = raid.player.pos;
    const near = house.bounds.distanceToPoint(p) < 34;
    const inside = house.sight!.part(v0.copy(p).setY(p.y + 0.5)) > 0;
    this.crowd.update(dt);
    if (this.since >= 0) this.sale(dt);
    for (const s of this.stairs) s.update(dt, this.since > RUNS, [raid.player, ...raid.foes], p);
    this.lisl.update(dt);
    if (inside) this.greet(this.dummies.update(dt, this.taken || !this.box ? p : this.bargain, !!this.box && !this.taken));
    this.noises(dt, near, inside);
    if (!inside || this.entered) return;
    this.entered = true;
    raid.earn(40, 'Just looking, thanks');
    if (this.since < 0) raid.later(1, () => this.since < 0 && raid.tell('The sale never began. Somewhere upstairs there must be a switch for it.', 'info'));
  }

  private greet(those: THREE.Vector3[]): void {
    if (this.met || !those.length) return;
    this.met = true;
    const { raid } = this;
    raid.knacks.comic.pop('HELLO.', v0.copy(those[0]).setY(those[0].y + 2), 0.05, 1.6);
    raid.sound.play('squeak', those[0], 0.8, 0.6);
    raid.earn(30, 'Personal service');
    raid.later(1.2, () => raid.tell('That one was not standing there before.', 'info'));
  }

  /** One thing after the other. */
  private sale(dt: number): void {
    const { raid } = this;
    const before = this.since;
    this.since += dt;
    const now = (second: number): boolean => before < second && this.since >= second;
    if (now(HORN)) raid.sound.play('shift-horn', MIDDLE, 0.8, 1.35);
    LAMPS.forEach((t, i) => {
      if (!now(t)) return;
      raid.sound.play('lamps-on', v0.copy(MIDDLE).setY(LIT[i] > -9 ? LIT[i] + 3 : -3), 1, 0.96 + 0.06 * i);
      this.flicker = 1;
    });
    this.flicker = Math.max(0, this.flicker - dt * 2.6);
    const lit = LAMPS.filter((t) => this.since >= t).length;
    this.lamps(lit ? LIT[lit - 1] : 99, 1 - 0.6 * this.flicker * Math.random());
    this.stage(THREE.MathUtils.clamp((this.since - DOORS) * HOIST, 0, LIFTS));
    if (now(DOORS)) this.open();
  }

  private open(): void {
    const { raid, bargain } = this;
    this.doors(true);
    raid.sound.play('doors', DOOR, 1);
    raid.sound.play('crowd-claps', DOOR, 1, 1.1);
    raid.tell('BLACK FRIDAY! Everybody wants the same thing. There is one.', 'good');
    const floor = v0.copy(bargain).setY(STREET_FLOOR).clone();
    this.box = new LootBox('microwave', 'THE MICROWAVE', floor, 0, raid, 1, { front: bargain.clone().setY(bargain.y + 0.35), open: () => undefined }, 'store');
    raid.boxes.push(this.box);
    this.crowd.rush(floor, this.folk.scatter());
    const paper = ['#c9302c', '#e0b03a', '#ece3cd', '#3f7f6b'];
    for (let i = 0; i < 40 * raid.fx.much; i++)
      raid.fx.chip(v0.set(MIDDLE.x + rnd(-5, 5), rnd(5, 9), MIDDLE.z + rnd(-5, 5)), new THREE.Vector3(rnd(-1, 1), rnd(0, 2), rnd(-1, 1)), 0.09, 0.012, 0.06, paper[i % 4], 5);
    raid.fx.pillar(bargain, '#ffd27a', 14, 4, 1);
  }

  private noises(dt: number, near: boolean, inside: boolean): void {
    const { raid } = this;
    if (near && this.since > RUNS) {
      this.music ??= raid.sound.loop('muzak');
      this.music.set(v0.copy(MIDDLE).setY(raid.player.pos.y + 2), 0.8, 1.12);
    } else {
      this.music?.stop();
      this.music = null;
    }
    if (!inside) return;
    if ((this.snore -= dt) < 0) {
      this.snore = 3.3;
      const all = this.crowd.asleep.filter((f) => f.pos.distanceTo(raid.player.pos) < 24);
      const one = all[Math.floor(Math.random() * all.length)];
      if (one) raid.sound.play('snore', one.pos, 0.6, 0.55 + 0.6 / (1 + one.spec.radius));
    }
    if ((this.speaks -= dt) > 0) return;
    this.speaks = rnd(...SPEAKS);
    if (this.since >= 0 && this.since < 12) return;
    const lines = this.since < 0 ? BEFORE : AFTER;
    raid.sound.play('on-bell', MIDDLE, 0.7, 0.8);
    raid.tell(lines[this.said++ % lines.length], 'info');
  }

  public dispose(): void {
    this.music?.stop();
    this.stairs.forEach((s) => s.dispose());
    this.dummies.dispose();
    this.lisl.dispose();
    this.raid.player.onLanded = null;
    this.since = -1;
    this.taken = false;
    this.stage(0);
    this.lamps(99, 0);
  }
}
