import * as THREE from 'three';
import type { Person } from '../entities/people';
import type { Machine } from '../entities/robots';
import type { Gauge } from './arsenal';
import type { Target } from './targets';

/**
 * What a gun out of the household does after its trigger has been pulled, in the player's hands and in those of
 * rivals. One of each for every raid; `Arsenal` keeps them.
 */
export interface Trick {
  /** What the ring round the aim shows while the player holds this gun. */
  readonly gauge?: Gauge | null;
  /** The player has fired, along `dir` from `eye`; it leaves the gun at `muzzle`. */
  fire?(dir: THREE.Vector3, eye: THREE.Vector3, muzzle: THREE.Vector3): void;
  /** A rival has fired at `at`. */
  rival?(who: Target, muzzle: THREE.Vector3, at: THREE.Vector3, dir: THREE.Vector3, target: Target): void;
  update(dt: number): void;
  dispose(): void;
}

const AHEAD = new THREE.Vector3(0, 0, -1);
const world = new THREE.Matrix4();
const one = new THREE.Vector3(1, 1, 1);
const p0 = new THREE.Vector3();
const q0 = new THREE.Quaternion();
const s0 = new THREE.Vector3();

/** The person inside a target, if there is one. */
export const personOf = (t: Target | null): Person | undefined => (t as { person?: Person } | null)?.person;

/** What of somebody things can stick in. */
const LIMBS = ['pelvis', 'spine_02', 'spine_03', 'Head', ...['l', 'r'].flatMap((s) => ['upperarm', 'lowerarm', 'thigh', 'calf'].map((n) => `${n}_${s}`))];

/** What sticks in somebody goes along, whatever they do. What sticks in a wall stays. */
export class Grip {
  /** The nearest part of a machine, or the nearest bone of a person. */
  private part: THREE.Object3D | null = null;
  private limb = '';
  private readonly person?: Person;
  private readonly at = new THREE.Matrix4();

  /** Something that flew along `dir` has stopped at `point`. */
  constructor(
    public readonly on: Target | null,
    point: THREE.Vector3,
    dir: THREE.Vector3
  ) {
    this.at.compose(point, q0.setFromUnitVectors(AHEAD, dir), one);
    this.person = personOf(on);
    let near = Infinity;
    if (this.person)
      for (const n of LIMBS) {
        const d = this.person.bone(n, p0).distanceToSquared(point);
        if (d >= near) continue;
        near = d;
        this.limb = n;
      }
    else
      (on as { machine?: Machine } | null)?.machine?.root.traverse((o) => {
        if (!(o as THREE.Bone).isBone) return;
        const d = o.getWorldPosition(p0).distanceToSquared(point);
        if (d >= near) return;
        near = d;
        this.part = o;
      });
    if (this.held()) this.at.premultiply(world.invert());
  }

  /** Where that is now. */
  private held(): boolean {
    if (this.person) this.person.frame(this.limb, world).premultiply(this.person.root.matrixWorld);
    else if (this.part) world.copy(this.part.matrixWorld);
    else return false;
    return true;
  }

  /** Where it is now, and how it is turned. */
  public place(at: THREE.Vector3, turn: THREE.Quaternion): void {
    (this.held() ? world.multiply(this.at) : world.copy(this.at)).decompose(at, turn, s0);
  }
}
