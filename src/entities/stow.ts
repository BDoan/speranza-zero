import * as THREE from 'three';
import { GUNS } from '../combat/ballistics';
import type { Gun } from './guns';
import type { Person } from './people';

/** Two long guns make a cross on the back. */
const ACROSS = new THREE.Vector3(1, 0, 0);
const CROSS = 1.25;
const size = new THREE.Vector3();

/** Puts the guns away that somebody does not hold: long ones onto the back, a small one into the holster at the hip. */
export function stow({ strap, holster, behind }: Person, guns: Gun[]): void {
  strap.clear();
  holster.clear();
  strap.position.set(0.02, 0.02, -behind);
  const small = (g: Gun): boolean => !!GUNS[g.build.platform].small;
  guns.filter((g) => !small(g)).forEach((gun, i) => {
    gun.body.geometry.computeBoundingBox();
    const box = gun.body.geometry.boundingBox!;
    const { position, quaternion } = gun.group;
    // Its left side lies on the back, its middle where the strap is. What sticks out far there sinks in.
    box.getCenter(position).negate();
    position.x += Math.min(0.085, box.getSize(size).x / 2);
    quaternion.identity();
    if (i) {
      // The next one lies across it, a little further out.
      quaternion.setFromAxisAngle(ACROSS, CROSS * i);
      position.applyQuaternion(quaternion);
      position.x += 0.05 * i;
    }
    strap.add(gun.group);
  });
  // There is one holster. A second small gun is somewhere in a pocket.
  const hip = guns.find(small);
  if (!hip) return;
  hip.group.position.set(0, 0, 0);
  hip.group.quaternion.identity();
  holster.add(hip.group);
}
