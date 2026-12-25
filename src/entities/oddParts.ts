import * as THREE from 'three';

const to = new THREE.Vector3();
const q = new THREE.Quaternion();
const share = (x: number, a: number, b: number): number => Math.min(1, Math.max(0, (x - a) / (b - a)));

/** A piece that moves, and where it is at home. */
interface Piece {
  o: THREE.Object3D;
  home: THREE.Vector3;
}

/** Metres that the slide of the trombone goes out. */
const SLIDE = 0.068;
/** Metres that the one in the box jumps. */
const JUMP = 0.068;

/**
 * What moves on the odd parts of one gun: a cock that turns to somebody, a jaw, a slide, a screw, candles, a fish, a
 * crank and the one in the box. Whoever carries the gun says what is going on; left alone, everything idles.
 */
export class OddMoves {
  /** Whom the cock looks at, in the world. Nobody: it goes with the wind. */
  public prey: THREE.Vector3 | null = null;
  /** 0..1: how far out the slide is. */
  public tone = 0;
  /** Seconds since the last shot, since the one in the box jumped, since the pig was paid, since somebody had a bite. */
  private since = 9;
  private out = 9;
  private fed = 9;
  private clock = Math.random() * 40;
  private yaw = 0;
  private swing = 0;
  private slide = 0;
  private bore = 0;
  private stir = 0;
  private notes = 0;
  private crank = 0;
  private pieces = new Map<string, Piece>();

  constructor(parts: Iterable<[string, THREE.Object3D]>) {
    for (const [name, o] of parts) this.pieces.set(name, { o, home: o.position.clone() });
  }

  public has(name: string): boolean {
    return this.pieces.has(name);
  }

  /** The gun's shot shakes everything. */
  public fired(): void {
    this.since = 0;
    this.notes++;
    this.bore = Math.min(70, this.bore + 26);
    this.stir = 1;
    this.swing += (Math.random() - 0.5) * 16;
  }

  /** Out of the box! */
  public pop(): void {
    this.out = 0;
  }

  /** The magazine is pleased: a coin has gone in. */
  public feed(): void {
    this.fed = 0;
  }

  /** Runs after the hands have put the gun and its magazine where they want them. */
  public update(dt: number): void {
    const t = (this.clock += dt);
    this.since += dt;
    this.out += dt;
    this.fed += dt;
    const near = (rate: number): number => 1 - Math.exp(-rate * dt);
    /** 1 right at the shot, soon gone. */
    const shot = Math.exp(-11 * this.since);
    /** The same, but it wobbles. */
    const ring = Math.exp(-8 * this.since) * Math.cos(34 * this.since);
    this.pieces.forEach(({ o, home }, name) => {
      switch (name) {
        case 'optic_weathercock_move': {
          let goal = Math.sin(t * 0.37) * 0.7 + Math.sin(t * 1.21) * 0.25;
          if (this.prey) {
            o.parent!.getWorldQuaternion(q).invert();
            to.copy(this.prey).sub(o.getWorldPosition(new THREE.Vector3())).applyQuaternion(q);
            goal = Math.atan2(-to.x, -to.z);
          }
          // On a spring: it overshoots, like the real one.
          const off = Math.atan2(Math.sin(goal - this.yaw), Math.cos(goal - this.yaw));
          this.swing += (off * (this.prey ? 90 : 14) - this.swing * (this.prey ? 8 : 3)) * Math.min(dt, 0.04);
          this.yaw += this.swing * dt;
          o.rotation.y = this.yaw;
          break;
        }
        case 'optic_orb_move':
          this.stir *= Math.exp(-1.6 * dt);
          o.rotation.y += (0.5 + 7 * this.stir) * dt;
          o.rotation.x = 0.3 * Math.sin(t * 0.6);
          break;
        case 'muzzle_loud':
          o.scale.set(1 + 0.24 * ring, 1 + 0.24 * ring, 1 - 0.16 * ring);
          break;
        case 'muzzle_cosy':
          o.scale.set(1 + 0.16 * ring, 1 + 0.16 * ring, 1 - 0.22 * ring);
          break;
        case 'muzzle_breath_move':
          o.rotation.x = -0.05 - 0.04 * Math.sin(t * 2.2) - 0.4 * Math.exp(-5 * this.since);
          break;
        case 'barrel_trombone_move':
          this.slide += (this.tone - this.slide) * near(22);
          o.position.z = home.z - SLIDE * this.slide;
          break;
        case 'barrel_corkscrew_move':
          this.bore *= Math.exp(-3.2 * dt);
          o.rotation.z += (0.4 + this.bore) * dt;
          break;
        case 'barrel_candles_move': {
          // The shot blows them flat; then they stand up again and dance.
          const up = 1 - 0.75 * shot;
          o.scale.set(1, up * (1 + 0.13 * Math.sin(t * 13) + 0.09 * Math.sin(t * 31 + 1)), 1);
          o.rotation.x = 0.7 * shot + 0.12 * Math.sin(t * 5.3) + 0.06 * Math.sin(t * 17);
          break;
        }
        case 'mag_bowl_move':
          // Round and round. A shot is news to him every time.
          this.stir *= Math.exp(-1.3 * dt);
          o.rotation.y += (0.9 + 9 * this.stir) * dt;
          o.position.y = home.y + 0.0035 * Math.sin(t * 2.3) - 0.004 * this.stir;
          break;
        case 'mag_pig':
        case 'mag_lunch': {
          const k = Math.exp(-6 * this.fed) * Math.cos(26 * this.fed);
          o.scale.set(1 + 0.16 * k, 1 - 0.12 * k, 1 + 0.16 * k);
          break;
        }
        case 'mag_jack_move':
          this.crank += (this.notes * 0.9 - this.crank) * near(24);
          o.rotation.x = this.crank;
          break;
        case 'mag_jack_pop': {
          // At home he is squeezed flat and looks out of his hole.
          const jump = this.out < 1.5 ? 1 - Math.exp(-7 * this.out) * Math.cos(21 * this.out) : 0;
          const k = jump * (1 - share(this.out, 1.15, 1.5));
          o.position.z = home.z - 0.029 - JUMP * k;
          o.scale.z = 0.35 + 0.65 * Math.min(1.25, k);
          o.rotation.z = 0.5 * k * Math.sin(this.out * 19) * Math.exp(-1.6 * this.out);
          break;
        }
      }
    });
  }
}
