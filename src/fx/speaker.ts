import * as THREE from 'three';
import type { HitResult, Target } from '../combat/targets';
import type { Shape } from '../entities/robots';

/** A thing that has something to say: just enough of a person for a speech bubble. Nobody aims at it, and nothing hurts it. */
export class Speaker implements Target {
  public readonly id = -1;
  public readonly team = 'neutral';
  public readonly alive = false;
  public readonly vel = new THREE.Vector3();
  public readonly reach = 0;

  /** `pos`: its foot, now and later on. */
  constructor(public readonly name: string, public readonly pos: THREE.Vector3, private high: number) {}

  public center(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.pos).setY(this.pos.y + this.high / 2);
  }

  public aimAt(out: THREE.Vector3): THREE.Vector3 {
    return this.center(out);
  }

  public shapes(): Shape[] {
    return [];
  }

  public hurt(): HitResult {
    return { dealt: 0, feel: 'none', killed: false };
  }
}
