import * as THREE from 'three';
import { assets } from '../assets/loader';
import { EntityLight, entityShading, newEntityLight } from './materials';

export type PropKind = 'cabin' | 'case' | 'crate' | 'bag';

/** Where lids turn: at the back edge. */
const HINGE: Partial<Record<PropKind, THREE.Vector3>> = {
  case: new THREE.Vector3(0, 0.46, -0.3),
  crate: new THREE.Vector3(0, 0.4, -0.3)
};

const ready = new Map<PropKind, THREE.Object3D>();

export async function loadProps(): Promise<void> {
  const kinds: PropKind[] = ['cabin', 'case', 'crate', 'bag'];
  await Promise.all(
    kinds.map(async (k) => {
      const g = await assets.model(`props/${k}.glb`);
      g.scene.updateMatrixWorld(true);
      ready.set(k, g.scene);
    })
  );
}

/** A copy of a loose thing with its own light. Moving parts can be found by name. */
export class Prop {
  public readonly root = new THREE.Group();
  public readonly light: EntityLight = newEntityLight();
  public readonly parts = new Map<string, THREE.Object3D>();

  constructor(public readonly kind: PropKind) {
    const src = ready.get(kind)!;
    let material: THREE.MeshStandardMaterial | null = null;
    src.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      if (!material) {
        material = (m.material as THREE.MeshStandardMaterial).clone();
        material.name = 'prop';
        // The strip lamp in the cabin hangs right over the camera: soft and warm, not a white hole.
        if (kind === 'cabin') material.emissive.multiply(new THREE.Color(0.42, 0.33, 0.22));
        material.onBeforeCompile = (s) => entityShading(s, this.light);
        material.customProgramCacheKey = () => 'entity-prop';
      }
      const name = m.name || m.parent?.name || '';
      const copy = new THREE.Mesh(m.geometry, material);
      copy.applyMatrix4(m.matrixWorld);
      copy.castShadow = true;
      copy.receiveShadow = true;
      const part = new THREE.Group();
      part.name = name;
      const hinge = name.startsWith('lid') ? HINGE[kind] : undefined;
      if (hinge) {
        part.position.copy(hinge);
        copy.position.sub(hinge);
      }
      part.add(copy);
      this.parts.set(name, part);
      this.root.add(part);
    });
  }

  public dispose(): void {
    this.root.removeFromParent();
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) (m.material as THREE.Material).dispose();
    });
  }
}
