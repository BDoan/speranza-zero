import * as THREE from 'three';
import { again, box, glow, join, letters, METAL, rod, SATIN, Shape, ball, GLOSS, thing, thingPaint } from '../entities/things';
import { EntityLight, newEntityLight } from './materials';
import type { Offer, Yard } from './works';

/**
 * Where a crate can stand: x, height of the floor, z, and which way it looks. All of them have a wall behind them and
 * room for a player in front, and they are about thirty metres apart. When walls move, look for new ones.
 */
const SPOTS: [number, number, number, number][] = [
  [16.45, -6, -102.73, 0], [-12.32, 0, -102.73, 0], [-35.73, 5.2, -90.49, 1.571], [-32.34, 24.35, -83.02, 0],
  [-20.53, -6, -79.27, 3.142], [6.01, 5.2, -79.27, 3.142], [36.28, 24.35, -78.88, 3.142], [2.71, 24.35, -78.88, 3.142],
  [-61.93, 0.01, -69.61, 1.571], [-67.63, 14.05, -43.42, 1.571], [-44.24, 0.2, -38.91, -2.723], [42.17, 0.43, -35.11, -0.524],
  [-4.03, 0.03, -26.91, -1.152], [-70.73, 3.85, -26.65, 1.571], [-51.27, 20.85, -24.76, -1.571], [-36.48, 0.12, -7.55, 1.571],
  [27.16, 0.03, -3.69, 0.139], [64.73, 0.03, -1.24, 2.898], [-5.26, 0.02, 4.44, 0.07], [39.21, 0, 28.19, -3.037],
  [-55.79, 2, 35.27, 1.431], [1.71, 0.03, 37.94, -0.087], [63.81, 0.32, 56.68, 3.142], [-68.82, -6, 79.67, 0],
  [-32.89, -6, 85.67, 0], [60.73, -5.9, 100.35, -1.571], [13.77, -5.9, 102.57, 0], [-9.27, 3.9, 101.46, -1.571],
  [-36.27, -1, 105.2, 1.571], [27.34, 4.4, 120.38, 3.142], [-64.44, -6, 123.11, -1.484], [-13.77, -6.01, 138.68, 1.553],
  [27.83, -6, 141.33, -1.571], [70.31, -5.9, 146.06, -1.571], [-39.36, -0.8, 153.33, 3.142], [42.27, -6, 177.23, 1.571],
  [-68.35, -6.01, 182.97, 0.105], [-31.09, -6, 184.73, 3.142], [18.62, -5.05, 215.35, 0], [-67.27, -6.01, 217.05, -1.571],
  [66.48, -6, 223.14, -2.003], [-35.31, -6, 230.7, -2.719]
];
/** So many of them have a crate in a raid. */
const CRATES = 18;
/** Each station that works has one of them this close: metres. */
const NEAR_LIFT = 45;
/** Somebody fills them up again after so many seconds. Nobody has ever seen who. */
const REFILL = 150;
/** Seconds that it takes to help oneself. */
const TAKES = 0.8;
/** They are seen from so far away: metres. */
const SEEN = 75;

/** Below the word AMMO, and inside the lid. */
const NOTES: [string, string][] = [
  ['NOT FOOD', 'AIM THIS TIME'],
  ['THIS SIDE BANG', 'SAVE SOME'],
  ['MAY CONTAIN NUTS', 'OR DO NOT'],
  ['SHAKE WELL', 'BAD IDEA'],
  ['PROPERTY OF NOBODY', 'HI NOBODY'],
  ['FREE REFILLS', 'NO REFUNDS'],
  ['KEEP AWAY FROM FIRE', 'OPEN FIRE']
];

const GREEN = '#5d6b3f';
const DARK = '#3b4529';
const ORANGE = '#e8842a';
const WHITE = '#f1ead8';
/** Width, height and depth without the lid; the lid is `LID` high. */
const W = 0.72;
const H = 0.32;
const D = 0.42;
const LID = 0.09;

const body = (note: string): Shape =>
  join(
    // Hollow: a floor and four walls.
    box(DARK, [0, 0.04, 0], [W - 0.02, 0.03, D - 0.02]),
    ...[1, -1].flatMap((s) => [
      box(GREEN, [0, H / 2 + 0.02, s * (D / 2 - 0.012)], [W, H - 0.04, 0.024], { finish: SATIN }),
      box(GREEN, [s * (W / 2 - 0.012), H / 2 + 0.02, 0], [0.024, H - 0.04, D], { finish: SATIN }),
      box(DARK, [s * (W / 2 - 0.09), 0.02, 0], [0.07, 0.04, D - 0.03]),
      box(ORANGE, [s * (W / 2 - 0.05), H / 2 + 0.02, D / 2 + 0.002], [0.05, H - 0.038, 0.012], { finish: SATIN, round: 0.003 }),
      // Handles of rope.
      rod('#c9b183', [s * (W / 2 + 0.03), H * 0.62, -0.08], [s * (W / 2 + 0.03), H * 0.62, 0.08], 0.013),
      rod('#c9b183', [s * (W / 2), H * 0.72, -0.08], [s * (W / 2 + 0.032), H * 0.61, -0.08], 0.013),
      rod('#c9b183', [s * (W / 2), H * 0.72, 0.08], [s * (W / 2 + 0.032), H * 0.61, 0.08], 0.013)
    ]),
    letters(WHITE, 'AMMO', [0, 0.215, D / 2 + 0.004], 0.115, { thick: 0.2, deep: 0.008 }),
    letters(ORANGE, note, [0, 0.105, D / 2 + 0.004], 0.036, { thick: 0.19, deep: 0.008 })
  );

/** Hangs on its back edge, which is where its own middle is. */
const lid = (note: string): Shape =>
  join(
    box(GREEN, [0, LID / 2 + 0.01, D / 2], [W + 0.015, LID, D + 0.02], { finish: SATIN }),
    ...[1, -1].map((s) => box(ORANGE, [s * (W / 2 - 0.05), LID / 2 + 0.012, D / 2], [0.052, LID + 0.004, D + 0.03], { finish: SATIN, round: 0.004 })),
    ...[1, -1].map((s) => box('#b9b4a6', [s * 0.16, LID * 0.4, D + 0.012], [0.05, 0.07, 0.016], { finish: METAL, round: 0.004 })),
    // Read when it stands open: the letters look down as long as it is shut.
    letters(WHITE, note, [0, 0.006, D * 0.5], 0.062, { thick: 0.18, deep: 0.008, turn: [Math.PI / 2, 0, 0] })
  );

const ROUND = join(rod('#d9a43a', [0, 0.06, 0], [0, 0.25, 0], 0.03, { finish: METAL, sides: 10 }), rod('#c46a3c', [0, 0.25, 0], [0, 0.33, 0], 0.028, { end: 0.006, finish: METAL, sides: 10 }));
const rounds = (): Shape => join(...[-3, -2, -1, 0, 1, 2, 3].flatMap((i) => [-1, 0, 1].map((j) => again(ROUND, [i * 0.088, 0, j * 0.115 + (i % 2 ? 0.02 : -0.02)], [0, 0, 0], [1, 0.96 + 0.05 * Math.sin(i * 7 + j * 3), 1]))));

/** What lies on the bottom of an empty one. */
const duck = (): Shape =>
  join(
    ball('#ffd21f', [0, 0.11, 0], 0.07, { size: [1.25, 0.8, 1], finish: GLOSS }),
    ball('#ffd21f', [0.055, 0.2, 0], 0.046, { finish: GLOSS }),
    box('#ff7a1a', [0.108, 0.193, 0], [0.04, 0.014, 0.036], { finish: GLOSS, round: 0.004 }),
    rod('#ffd21f', [-0.06, 0.13, 0], [-0.115, 0.175, 0], 0.03, { end: 0.004, finish: GLOSS }),
    ...[1, -1].map((s) => ball('#15120f', [0.083, 0.215, s * 0.027], 0.008, { finish: GLOSS }))
  );

/** Green while there is something in it. */
const lamp = (on: boolean): Shape => ball(on ? glow('#58ff7a', 5) : '#40221c', [W / 2 - 0.05, H - 0.02, D / 2 + 0.014], 0.017);

/** One crate with rounds for every gun. */
export class AmmoCrate {
  public readonly pos = new THREE.Vector3();
  /** Where its sign hangs on the screen. */
  public readonly sign = new THREE.Vector3();
  /** Seconds until it is full again; 0: it is. */
  public wait = 0;
  private readonly root = new THREE.Group();
  private readonly light: EntityLight = newEntityLight();
  private readonly paint = thingPaint(this.light);
  private readonly lid: THREE.Mesh;
  private readonly full: THREE.Mesh;
  private readonly bare: THREE.Mesh;
  private open = 0;
  private lit = false;
  private twinkle = Math.random();

  constructor(
    private readonly yard: Yard,
    [x, y, z, yaw]: (typeof SPOTS)[number],
    [front, inside]: [string, string]
  ) {
    this.pos.set(x, y, z);
    this.sign.set(x, y + 0.5, z);
    this.lid = thing([lid(inside)], this.paint);
    this.lid.position.set(0, H, -D / 2);
    this.full = thing([rounds(), lamp(true)], this.paint);
    this.bare = thing([again(duck(), [0.02, -0.02, 0.02], [0, -0.9, 0], 1.5), lamp(false)], this.paint);
    this.root.add(thing([body(front)], this.paint), this.lid, this.full, this.bare);
    this.root.position.copy(this.pos);
    this.root.rotation.y = yaw;
    yard.scene.add(this.root);
  }

  public get ready(): boolean {
    return this.wait <= 0;
  }

  /** Everybody helps themselves; then there is only a duck. */
  public empty(): void {
    this.wait = REFILL;
  }

  public update(dt: number, eye: THREE.Vector3): void {
    const { yard } = this;
    const d = this.pos.distanceTo(eye);
    if (this.wait > 0) {
      this.wait -= dt;
      if (this.wait <= 0 && d < 30) yard.sound.play('lid', this.pos, 0.6, 1.2);
    }
    this.root.visible = d < SEEN;
    if (!this.root.visible) return;
    if (!this.lit) {
      this.lit = true;
      yard.light(this.sign, this.light);
    }
    this.open = THREE.MathUtils.clamp(this.open + (this.ready ? -dt * 2.6 : dt * 3.4), 0, 1);
    // It overshoots a little, as lids do. Much further, and it would be in the wall behind it.
    const k = this.open;
    this.lid.rotation.x = -1.64 * (k * k * (3 - 2 * k) + 0.09 * Math.sin(k * Math.PI));
    // The new rounds come once the lid is almost shut.
    this.full.visible = this.ready && this.open < 0.35;
    this.bare.visible = !this.full.visible;
    if (!this.ready || d > 30 || Math.abs(this.pos.y - eye.y) > 2.8) return;
    this.twinkle -= dt;
    if (this.twinkle > 0) return;
    this.twinkle = 1.4;
    yard.fx.star(at.copy(this.pos).setY(this.pos.y + 0.55), 0.5, '#8dff9a', 0.42);
  }

  public dispose(): void {
    this.root.removeFromParent();
    this.root.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.paint.dispose();
  }
}

const at = new THREE.Vector3();

/** All crates of a raid. They stand somewhere else each time. */
export class AmmoCrates {
  public readonly all: AmmoCrate[] = [];

  /** `stations`: where the lifts are that somebody can take. */
  constructor(
    private readonly yard: Yard,
    stations: THREE.Vector3[]
  ) {
    const left = [...SPOTS].sort(() => Math.random() - 0.5);
    const take = (fits: (p: THREE.Vector3) => boolean): void => {
      const i = left.findIndex(([x, y, z]) => fits(at.set(x, y, z)));
      if (i < 0) return;
      this.all.push(new AmmoCrate(yard, left.splice(i, 1)[0], NOTES[this.all.length % NOTES.length]));
    };
    for (const s of stations) if (!this.all.some((c) => c.pos.distanceTo(s) < NEAR_LIFT)) take((p) => p.distanceTo(s) < NEAR_LIFT);
    while (this.all.length < CRATES && left.length) take(() => true);
  }

  public offers(offer: Offer): void {
    for (const c of this.all) if (c.ready) offer(c.pos, 2.1, 'ammo', 'GRAB AMMO', () => this.grab(c), c.sign);
  }

  private grab(c: AmmoCrate): void {
    const { yard } = this;
    const { player: p } = yard;
    if (p.arms.full) {
      yard.sound.play('deny', null, 0.6);
      yard.tell('Your pockets are full of rounds. Go and use some.', 'info');
      return;
    }
    yard.sound.play('latch', c.pos, 0.8);
    p.start('GRABBING AMMO', TAKES, () => {
      c.empty();
      p.arms.refill(1);
      p.arms.better();
      yard.sound.play('lid', c.pos, 0.9, 1.1);
      yard.knacks.play('on-ammo', 0.9);
      yard.knacks.gun('FULL UP!', 0.042, 1.1);
      yard.fx.ring(at.copy(c.pos).setY(c.pos.y + 0.4), 1.6, '#8dff9a', 0.4);
      yard.noise(c.pos, 9, p, 'thing');
    });
    p.person.gesture('use', TAKES);
  }

  /** The closest one with something in it. Stairs count more than steps. */
  public closest(p: THREE.Vector3): AmmoCrate | null {
    let best: AmmoCrate | null = null;
    let least = Infinity;
    for (const c of this.all) {
      const far = c.pos.distanceTo(p) + Math.abs(c.pos.y - p.y) * 4;
      if (!c.ready || far >= least) continue;
      least = far;
      best = c;
    }
    return best;
  }

  public update(dt: number, eye: THREE.Vector3): void {
    for (const c of this.all) c.update(dt, eye);
  }

  public dispose(): void {
    for (const c of this.all) c.dispose();
  }
}
