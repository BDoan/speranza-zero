import * as THREE from 'three';
import type { Foe } from '../ai/foe';
import { Warden } from '../ai/wardens';
import { isShade } from '../engine/detail';
import { personOf } from './trick';

/** What a colour does to somebody: what it makes of their own colours, and what lies on top of those. */
export interface Tint {
  paint: THREE.Color;
  shine: THREE.Color;
}

const tone = new THREE.Color();
/** What somebody was painted with before. */
const before = new WeakMap<THREE.Material, THREE.Color>();

/** Paints over somebody, gun and all: `k` 0..1 of a colour. */
export function dye(f: Foe, { paint, shine }: Tint, k: number): void {
  f.body.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (!m?.isMeshStandardMaterial || isShade(o)) return;
    let was = before.get(m);
    if (!was) before.set(m, (was = m.color.clone()));
    m.color.copy(was).lerp(tone.copy(was).multiply(paint), k);
  });
  const light = personOf(f)?.light ?? (f instanceof Warden ? f.machine.light : null);
  light?.uFlash.value.copy(shine).multiplyScalar(k);
}
