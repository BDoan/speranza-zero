import * as THREE from 'three';
import { rnd } from '../ai/foe';
import { Rival } from '../ai/rival';
import type { Loop } from '../audio/sound';
import type { Target } from '../combat/targets';
import { Film } from '../fx/sheet';
import { Tile } from '../fx/sprites';
import { Crush, Epitaphs } from './crush';
import type { House } from './house';
import { LootBox } from './loot';
import { Surface } from './solids';
import type { Offer, Yard } from './works';

/** The wheel stands on its edge and rolls along x: its radius, and half as thick as it is. */
const R = 1.2;
const HALF = 0.48;
/** Its way: from the top of the ramp to its foot, over the street to the quay, and in the air over the stream into the mill's wheel. */
const TOP = -41;
const FOOT = -16;
const QUAY = 49.8;
const MILL = 54.8;
const END = MILL - R;
const STREET = -6;
/** The mill's front, on the other side of the stream. */
const WALL = 60.92;
const FALL = -STREET / (FOOT - TOP);
const COS = 1 / Math.hypot(1, FALL);
const SIN = FALL * COS;
/** Round the foot of the stairs, over a parked car and through between the houses: from here to there it moves over to this z. */
const BENDS = [[-14.5, -5, 86.9], [13, 24, 86.2]] as const;
/** What the blow does to the mill's wheel, and how fast that goes on turning afterwards: radians per second. */
const SPIN = 5.2;
const GRINDS = 0.55;
/** Metres per second: how it starts, and what it reaches at the foot of the ramp. */
const START = 0.35;
const FAST = 12.9;
/** What the way does to it, metres per second each second: on the edge, on the ramp, in the street. */
const PULL = { edge: 1.1, ramp: 3.2, street: -0.35 };
const WEIGHT = 13;
/** One ton of cheese. */
const HARM = 3200;
/** The kerb before the quay. It jumps over the railing. */
const KERB = 45.2;

const SAYS: Epitaphs = {
  robot: ['Pressed, aged and flattened.', 'Extra mature now.', 'Goes well with bread.', 'That robot is a cracker now.', 'With notes of motor oil.'],
  person: ['{} has met the big cheese.', '{} came second in the cheese rolling.', '{}: lactose intolerant after all.', '{} is a topping now.']
};
const YELLOW = ['#f2c24a', '#ffd76a', '#e8ad2e'];

const v0 = new THREE.Vector3();
const v1 = new THREE.Vector3();
const line = new THREE.Line3();

/** How high its middle is wherever it rolls. */
function track(x: number): number {
  if (x < TOP) return R;
  if (x > QUAY) return STREET;
  const ramp = x < TOP + SIN * R ? Math.sqrt(R * R - (x - TOP) ** 2) : COS * R - FALL * (x - SIN * R - TOP);
  return Math.max(STREET + R, ramp);
}

/**
 * The first prize of the cheese rolling: one ton of it, at the top of a ramp, held by a wedge of wood. The race was to
 * start at three o'clock. Whoever takes the wedge away starts it now, and those who stand below should be able to read.
 */
export class CheeseRoll {
  private stage: 'waits' | 'rolls' | 'gone' = 'waits';
  private readonly home: THREE.Vector3;
  private readonly wedge: THREE.Vector3;
  private readonly at = new THREE.Vector3();
  private speed = START;
  private rise = 0;
  private air = false;
  private turn = 0;
  private time = 0;
  private flat = 0;
  /** How it rocks while it still stands. */
  private rock = 0;
  private by: Target | null = null;
  private hinted = false;
  private crumb = 0;
  private noise: Loop | null = null;
  private readonly crush: Crush;
  private readonly block: number;
  /** The car in its way: its row, where that is, and its boxes. */
  private readonly car: { row: number; at: THREE.Vector3; boxes: number[] } | null = null;
  private readonly chip = { at: new THREE.Vector3(), v: new THREE.Vector3(), turn: 0, on: false };
  /** The mill's wheel has stood still for years. */
  private readonly mill = { turn: 0, speed: 0, creak: 0 };

  constructor(
    private raid: Yard,
    private town: House
  ) {
    const S = raid.solids;
    const { rows, pieces, loose = {} } = town.data;
    const place = (name: string): THREE.Vector3 => {
      const [, x, y, z] = rows[loose[name]];
      return new THREE.Vector3(x, y, z);
    };
    this.home = place('prize');
    this.wedge = place('wedge');
    this.crush = new Crush(raid, -8, 'one ton of cheese', SAYS);
    this.block = S.addBox(this.home.x, this.home.y, this.home.z, R * 0.92, R, HALF, 0, Surface.Wood, 3);
    this.shut(true);
    const row = rows.findIndex(([k, x, , z]) => pieces[k].startsWith('small_car') && x > FOOT && x < QUAY && Math.abs(z - this.beside(x)) < 1.4);
    if (row >= 0) {
      const at = new THREE.Vector3(rows[row][1], rows[row][2], rows[row][3]);
      this.car = { row, at, boxes: S.boxesAt(at.x, at.z, 0.6) };
    }
    raid.fx.watchers.push(this);
    this.reset();
  }

  /** Where the wheel is on the street: north or south, for each place along it. */
  private beside(x: number): number {
    return BENDS.reduce((z, [from, to, next]) => z + (next - z) * THREE.MathUtils.smoothstep(x, from, to), this.home.z);
  }

  private shut(on: boolean): void {
    const { x, z } = this.home;
    this.raid.nav.close({ x0: x - R - 0.4, z0: z - HALF - 0.4, x1: x + R + 0.6, z1: z + HALF + 0.4, y: 0 }, on);
  }

  public offers(offer: Offer): void {
    if (this.stage !== 'waits') return;
    offer(this.wedge, 2.4, 'power', 'KICK THE WEDGE AWAY', () => {
      const p = this.raid.player;
      p.start('ONE, TWO …', 0.7, () => this.free(p), 1.2);
      p.person.gesture('use', 0.7);
    }, this.wedge.clone().setY(this.wedge.y + 0.7));
  }

  /** Every shot in the raid, from here to there: at the wheel, or at what holds it? */
  public shot(from: THREE.Vector3, to: THREE.Vector3): void {
    if (this.stage !== 'waits') return;
    line.set(from, to);
    const { fx, player, sound } = this.raid;
    const mine = from.distanceTo(player.pos) < 4 || v1.subVectors(this.wedge, fx.eye).normalize().dot(fx.front) > 0.99;
    line.closestPointToPoint(v1.copy(this.wedge).setY(this.wedge.y + 0.15), true, v0);
    if (v0.distanceToSquared(v1) < 0.2) return this.free(mine ? player : null);
    line.closestPointToPoint(this.home, true, v0);
    if (v0.distanceToSquared(this.home) > R * R) return;
    this.rock += 0.05;
    this.crumbs(v0, v1.subVectors(from, to).normalize(), 5);
    sound.play('stone', v0, 0.7, 0.6);
    if (this.hinted || !mine) return;
    this.hinted = true;
    this.raid.tell('One ton of cheese. One small wedge.', 'info');
  }

  public blast(at: THREE.Vector3, size: number): void {
    if (this.stage === 'waits' && at.distanceTo(this.home) < 2 + 2.6 * size) this.free(this.raid.player);
  }

  /** The race is on. */
  private free(by: Target | null): void {
    if (this.stage !== 'waits') return;
    const { raid, chip, wedge } = this;
    this.stage = 'rolls';
    this.by = by;
    this.time = 0;
    this.speed = START;
    raid.solids.setBox(this.block, 0);
    this.shut(false);
    // The wedge goes the other way.
    const side = Math.sign(wedge.z - raid.player.pos.z) || 1;
    chip.at.copy(wedge);
    chip.v.set(1.5, 4.5, side * 1.2);
    chip.on = true;
    raid.sound.play('land-wood', wedge, 1, 0.8);
    raid.sound.play('door-creaks', this.home, 1, 0.6);
    raid.tell('THE CHEESE IS LOOSE.', by ? 'good' : 'bad');
    if (by) raid.earn(80, 'And they are off');
    raid.noise(this.home, 70, raid.player, 'thing');
    this.noise ??= raid.sound.loop('wheel-rolls', 0);
  }

  public update(dt: number): void {
    this.crush.update();
    this.fling(dt);
    this.grind(dt);
    if (this.stage === 'waits') {
      if (this.rock > 0.001) {
        this.rock *= Math.exp(-2.5 * dt);
        this.pose();
      }
      return;
    }
    if (this.stage !== 'rolls') return;
    this.time += dt;
    for (let left = Math.min(dt, 0.1); left > 0.001 && this.stage === 'rolls'; left -= 0.02) this.roll(Math.min(left, 0.02));
    this.pose();
  }

  private roll(dt: number): void {
    const { at } = this;
    const { fx, sound, player } = this.raid;
    const from = at.x;
    if (!this.air) this.speed += (from < TOP ? PULL.edge : from < FOOT ? PULL.ramp : PULL.street) * dt;
    at.x += this.speed * dt;
    at.z = this.beside(at.x);
    this.turn -= (this.speed * dt) / R;
    const floor = track(at.x);
    const past = (x: number): boolean => from < x && at.x >= x;
    if (this.air) {
      this.rise -= WEIGHT * dt;
      at.y += this.rise * dt;
      if (at.y <= floor) this.lands(floor);
    } else if (floor < at.y - 0.12) this.air = true;
    else {
      this.rise = (floor - at.y) / dt;
      at.y = floor;
    }
    if (past(FOOT + 0.4)) this.hop(1.9, 0.8);
    if (past(KERB)) this.hop(5.9, 0.7);
    if (this.car && past(this.car.at.x - 1.6 - R * 0.8)) this.press();
    const { self } = this.crush;
    self.pos.set(at.x, at.y - R, at.z);
    self.vel.set(this.speed, 0, 0);
    this.meet(from);
    const far = Math.max(0, 1 - player.pos.distanceTo(at) / 30);
    const k = this.speed / FAST;
    if (!this.air) fx.shake = Math.max(fx.shake, 0.4 * k * far);
    // So heavy that one hears it from the other end of the street.
    this.noise?.set(v0.copy(at).sub(player.pos).multiplyScalar(0.35).add(player.pos), this.air ? 0.15 : Math.min(1.2, 0.35 + k), 0.7 + 0.5 * k);
    if ((this.crumb -= dt) < 0 && !this.air) {
      this.crumb = 0.045;
      v0.copy(at).setY(at.y - R + 0.06);
      this.crumbs(v0, v1.set(-0.5, 0.8, rnd(-0.6, 0.6)), 1);
      if (k > 0.35) fx.dust(v0, 0.7, 2, '#cdb58a');
    }
    if (at.x >= END) this.splat();
    else if (this.time > 30) this.reset('gone');
    else if (past(FOOT + 9) && this.by) sound.play('applause', null, 0.5);
  }

  /** Something has kicked it up: metres per second. */
  private hop(up: number, loud: number): void {
    const { sound, fx, player } = this.raid;
    this.air = true;
    this.rise = up;
    sound.play('slam', this.at, loud, 0.8);
    fx.dust(v0.copy(this.at).setY(this.at.y - R), 1.6, 6, '#cdb58a');
    fx.shake += 0.35 * Math.max(0, 1 - player.pos.distanceTo(this.at) / 40);
  }

  private lands(floor: number): void {
    const hit = -this.rise;
    this.at.y = floor;
    this.air = false;
    this.rise = 0;
    if (hit > 2.4) this.hop(hit * 0.24, Math.min(1, hit / 7));
  }

  /** It does not go round a parked car. */
  private press(): void {
    const { raid, car, town } = this;
    if (!car) return;
    const { fx, sound, solids } = raid;
    this.hop(3.5, 1);
    for (const b of car.boxes) solids.setBox(b, 0);
    solids.addFloor([car.at.x, car.at.z, 1.7, 0.75, 0, car.at.y + 0.32, car.at.y + 0.32]);
    const from = raid.time;
    const sink = (): void => {
      const k = Math.min(1, (raid.time - from) / 0.16);
      town.press(car.row, 1 - 0.7 * k);
      if (k < 1) raid.later(0.016, sink);
    };
    sink();
    v0.copy(car.at).setY(car.at.y + 0.8);
    sound.play('crash', v0, 1, 0.8);
    sound.play('land-glass', v0, 1, 0.9);
    sound.play('bus', v0, 0.8, 1.35);
    fx.sparks(v0, v1.set(1, 0.4, 0), 40, 3, 12, 1.2, '#ffc060', 9, 0.03, 0.9);
    for (let i = 0; i < 46; i++) {
      v1.set(rnd(-2, 7), rnd(1, 6), rnd(-6, 6));
      if (i % 4) fx.chip(v0, v1, 0.05, 0.008, 0.04, '#cfe6ea', rnd(2, 4), 0);
      else fx.chip(v0, v1, rnd(0.1, 0.3), 0.02, rnd(0.08, 0.2), '#5f7a58', rnd(4, 7), 0);
    }
    raid.tell('That car had been looking for a parking space for years.', 'info');
  }

  private meet(from: number): void {
    const { raid, crush, at } = this;
    const { player } = raid;
    const k = this.speed / FAST;
    const under = at.y - R;
    const near = (p: THREE.Vector3, wide: number, tall: number): boolean =>
      Math.abs(p.z - at.z) < HALF + wide && p.y + tall > under + 0.1 && p.y < at.y + R && p.x > from && p.x < at.x + R * 0.9;
    for (const f of raid.foes) {
      if (crush.spares(f)) continue;
      if (near(f.pos, f.spec.radius * 0.85, f.spec.tall)) this.over(f, k);
      else if (f.alive && f instanceof Rival && k > 0.4 && Math.abs(f.pos.z - at.z) < 1.3 && f.pos.x > at.x && f.pos.x < at.x + 13) crush.aside(f, Math.sign(f.pos.z - at.z), 0.45);
    }
    if (!player.alive || player.car || crush.spares(player) || !near(player.pos, 0.3, 1.7)) return;
    const side = Math.sign(player.pos.z - at.z) || -1;
    if (k < 0.3) crush.shove(player, side, at.z + side * (HALF + 0.4), true);
    else crush.strike(side, k, 130);
  }

  private over(f: Yard['foes'][number], k: number): void {
    const side = Math.sign(f.pos.z - this.at.z);
    if (k < 0.12) return this.crush.shove(f, side, this.at.z + (side || 1) * (HALF + f.spec.radius + 0.05), true);
    const was = f.alive;
    if (this.crush.hit(f, side, Math.max(k, 0.5), HARM, this.by)) {
      this.flat++;
      if (this.by) this.raid.earn(60, f.maxHp > 1500 ? 'Rolled a very big one flat' : 'Rolled flat');
    }
    // The big ones cost it something.
    if (was && f.maxHp > 1500) this.speed *= 0.82;
  }

  private crumbs(at: THREE.Vector3, dir: THREE.Vector3, n: number): void {
    const { fx } = this.raid;
    for (let i = 0; i < n; i++) {
      v1.copy(dir).multiplyScalar(rnd(1, 3)).add(v0.clone().set(rnd(-1, 1), rnd(0, 2), rnd(-1, 1)));
      const s = rnd(0.02, 0.06);
      fx.chip(at.clone(), v1, s, s * 0.8, s, YELLOW[Math.floor(rnd(0, 3))], rnd(3, 7), 0);
    }
  }

  /** Now there is something to grind. */
  private grind(dt: number): void {
    const { mill } = this;
    if (!mill.speed) return;
    mill.speed = GRINDS + (mill.speed - GRINDS) * Math.exp(-0.45 * dt);
    mill.turn += mill.speed * dt;
    const wheel = this.town.loose.get('mill');
    if (wheel) {
      wheel.castShadow = true;
      wheel.rotation.x = mill.turn;
    }
    if ((mill.creak -= dt) > 0) return;
    mill.creak = rnd(1.6, 3);
    this.raid.sound.play('door-creaks', v0.set(MILL, STREET + 2, this.at.z), 0.5, rnd(0.6, 0.8));
  }

  /** The mill's wheel, and that was that. */
  private splat(): void {
    const { raid, at, flat } = this;
    const { fx, sound, player } = raid;
    at.x = END;
    const near = Math.max(0, 1 - player.pos.distanceTo(at) / 60);
    sound.play('boom', at, 0.8, 0.7);
    sound.play('squash', v0.copy(at).sub(player.pos).multiplyScalar(0.35).add(player.pos), 1, 0.8);
    fx.shake += 1.2 * near;
    fx.wave(at.clone(), 9, 0.8, 0.5);
    fx.dust(at, 3.2, 10, '#e8d29a');
    this.mill.speed = SPIN;
    this.mill.creak = 0.3;
    sound.play('on-wood', at, 1, 0.6);
    for (let i = 0; i < 40; i++) {
      // Fondue on the wall of the mill: it runs down slowly.
      const a = rnd(0, 6.283);
      const r = 3 * Math.sqrt(Math.random());
      v0.set(WALL, Math.max(STREET + 0.2, at.y + 0.8 + Math.sin(a) * r), at.z + Math.cos(a) * r);
      fx.put(v0, v1.set(0, -rnd(0.02, 0.12), 0), { life: rnd(9, 16), size: rnd(0.35, 1.1), color: YELLOW[i % 3], alpha: 0.95, tile: Tile.Lump, turn: rnd(0, 6), floor: STREET });
    }
    for (let i = 0; i < 80; i++) {
      const s = rnd(0.05, 0.24);
      const back = i % 3 ? -rnd(1, 11) : rnd(1, 6);
      fx.chip(v0.set(MILL - 0.2, at.y + rnd(-0.8, 0.8), at.z + rnd(-0.5, 0.5)), v1.set(back, rnd(0, 9), rnd(-7, 7)), s, s * rnd(0.5, 1), s, i % 5 ? YELLOW[i % 3] : '#b8352b', rnd(6, 14), 0);
    }
    for (let i = 0; i < 8; i++) fx.put(v0.set(MILL - 0.4, at.y, at.z), v1.set(-rnd(1, 5), rnd(1, 5), rnd(-4, 4)), { life: rnd(0.9, 1.6), size: rnd(0.8, 1.6), grow: 1.4, color: '#f0d592', alpha: 0.6, film: Film.Puff, from: 0.05, drag: 2, fadeIn: 0.05 });
    // What the winner gets.
    const p = v0.set(END - 0.6, STREET, at.z);
    p.y = raid.solids.height(p.x, p.z, STREET);
    raid.boxes.push(new LootBox('bag', 'FIRST PRIZE', p.clone(), rnd(0, 6), raid, 2.6, null, 'town'));
    raid.later(1.1, () => {
      const said = flat ? `${flat} flattened. ${flat > 5 ? 'The jury has left the building.' : flat > 2 ? 'The jury is speechless.' : flat > 1 ? 'The jury stands up.' : 'The jury nods.'}` : 'Nobody was hurt. Except the cheese.';
      raid.tell(said, flat ? 'good' : 'info');
      if (flat > 2 && this.by) raid.earn(50 * flat, 'Champion of the cheese rolling');
      raid.tell('First prize lies in the stream. The mill has something to grind again.', 'info');
    });
    this.reset('gone');
  }

  /** The wedge flies off. */
  private fling(dt: number): void {
    const c = this.chip;
    if (!c.on) return;
    c.v.y -= 15 * dt;
    c.at.addScaledVector(c.v, dt);
    c.turn += 9 * dt;
    const floor = this.raid.solids.height(c.at.x, c.at.z, c.at.y + 0.5) + 0.05;
    if (c.at.y < floor) {
      c.at.y = floor;
      if (Math.abs(c.v.y) < 1.2) c.on = false;
      else this.raid.sound.play('wood', c.at, 0.5, 1.3);
      c.v.set(c.v.x * 0.5, -c.v.y * 0.35, c.v.z * 0.5);
    }
    this.pose();
  }

  private pose(): void {
    const { town, at, chip } = this;
    const wheel = town.loose.get('prize');
    if (wheel) {
      wheel.visible = this.stage !== 'gone';
      wheel.castShadow = true;
      wheel.position.copy(at);
      const rocks = this.stage === 'waits' ? this.rock * Math.sin(this.raid.time * 11) : 0;
      wheel.rotation.set(0.025 * Math.min(1, this.speed / 5) * Math.sin(this.time * 9), 0, this.turn + rocks);
    }
    const wedge = town.loose.get('wedge');
    if (!wedge) return;
    wedge.position.copy(chip.at);
    wedge.rotation.set(chip.turn * 0.6, chip.turn, 0);
  }

  /** Back to the top of the ramp, or out of the picture. */
  private reset(stage: 'waits' | 'gone' = 'waits'): void {
    this.stage = stage;
    this.noise?.stop();
    this.noise = null;
    if (stage === 'waits') {
      this.at.copy(this.home);
      this.chip.at.copy(this.wedge);
      this.chip.turn = this.turn = this.speed = 0;
    }
    this.pose();
  }

  public dispose(): void {
    if (this.stage === 'waits') this.shut(false);
    for (const b of this.car?.boxes ?? []) this.raid.solids.setBox(b, 3);
    this.mill.speed = this.mill.turn = 0;
    this.town.loose.get('mill')?.rotation.set(0, 0, 0);
    this.reset();
  }
}
