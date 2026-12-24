import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { assets } from '../assets/loader';
import { WeaponBuild, WeaponPlatformId } from '../types/game';
import { EntityLight, entityShading } from '../world/materials';

type V3 = [number, number, number];

interface SocketData {
  barrel: V3;
  lengths: Record<string, number>;
  mag: V3;
  optic: V3;
  eject: V3;
  left: V3;
  right: V3;
  stock: V3;
  /** How far the bolt travels. */
  bolt: number;
  pump?: boolean;
}

export interface GunSockets {
  left: THREE.Vector3;
  right: THREE.Vector3;
  stock: THREE.Vector3;
  mag: THREE.Vector3;
  eject: THREE.Vector3;
  sight: THREE.Vector3;
}

/** One finished gun. The muzzle points along -Z; the origin is where the grip meets the receiver. */
export class Gun {
  public readonly group = new THREE.Group();
  public readonly muzzle = new THREE.Vector3();
  private kick = 0;

  constructor(
    public readonly build: WeaponBuild,
    public readonly sockets: GunSockets,
    public readonly body: THREE.Mesh,
    public readonly bolt: THREE.Mesh,
    public readonly mag: THREE.Mesh,
    private travel: number,
    muzzle: THREE.Vector3
  ) {
    this.muzzle.copy(muzzle);
    this.group.add(body, bolt, mag);
    this.group.traverse((o) => {
      o.castShadow = true;
      o.receiveShadow = true;
    });
  }

  public fired(): void {
    this.kick = 1;
  }

  /** The bolt flies back with every shot. */
  public update(dt: number): void {
    this.kick = Math.max(0, this.kick - dt * 14);
    this.bolt.position.z = Math.sin(Math.min(1, this.kick) * Math.PI) * this.travel;
  }
}

/** Moves a part out of its packed form into plain metres. */
export function plainGeometry(m: THREE.Mesh, offset?: THREE.Vector3): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const src = m.geometry.getAttribute('position');
  const p = new Float32Array(src.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < src.count; i++) {
    v.fromBufferAttribute(src, i).applyMatrix4(m.matrixWorld);
    if (offset) v.add(offset);
    v.toArray(p, i * 3);
  }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const n = m.geometry.getAttribute('normal');
  const u = m.geometry.getAttribute('uv');
  const nn = new Float32Array(n.count * 3);
  const q = new THREE.Matrix3().getNormalMatrix(m.matrixWorld);
  for (let i = 0; i < n.count; i++) v.fromBufferAttribute(n, i).applyMatrix3(q).normalize().toArray(nn, i * 3);
  g.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
  const uu = new Float32Array(u.count * 2);
  for (let i = 0; i < u.count; i++) {
    uu[i * 2] = u.getX(i);
    uu[i * 2 + 1] = u.getY(i);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uu, 2));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(m.geometry.getIndex()!.array), 1));
  return g;
}

/** Puts guns together from their parts, the way the player built them. */
export class GunRack {
  private parts = new Map<string, THREE.Mesh>();
  private bodies = new Map<string, { geometry: THREE.BufferGeometry; tip: number }>();
  private singles = new Map<string, THREE.BufferGeometry>();
  private base!: THREE.MeshStandardMaterial;

  private constructor(private sockets: Record<WeaponPlatformId, SocketData>) {}

  public static async load(): Promise<GunRack> {
    const [gltf, sockets] = await Promise.all([assets.model('guns/guns.glb'), assets.json<Record<WeaponPlatformId, SocketData>>('guns/sockets.json')]);
    const r = new GunRack(sockets);
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      r.parts.set(m.name || m.parent!.name, m);
      r.base = m.material as THREE.MeshStandardMaterial;
    });
    return r;
  }

  public material(light: EntityLight): THREE.MeshStandardMaterial {
    const m = this.base.clone();
    m.name = 'gun';
    m.envMapIntensity = 1;
    m.onBeforeCompile = (s) => entityShading(s, light);
    m.customProgramCacheKey = () => 'entity-gun';
    return m;
  }

  private single(name: string): THREE.BufferGeometry {
    let g = this.singles.get(name);
    if (!g) {
      g = plainGeometry(this.parts.get(name)!);
      this.singles.set(name, g);
    }
    return g;
  }

  public assemble(b: WeaponBuild, light: EntityLight): Gun {
    const s = this.sockets[b.platform];
    const v = (a: V3) => new THREE.Vector3(...a);
    const key = `${b.platform}/${b.barrel}/${b.optic}/${b.muzzle}`;
    let body = this.bodies.get(key);
    const end = v(s.barrel).add(new THREE.Vector3(0, 0, -s.lengths[b.barrel]));
    if (!body) {
      const muzzle = plainGeometry(this.parts.get(`muzzle_${b.muzzle}`)!, end);
      muzzle.computeBoundingBox();
      const geometry = mergeGeometries([
        plainGeometry(this.parts.get(`${b.platform}_body`)!),
        plainGeometry(this.parts.get(`${b.platform}_barrel_${b.barrel}`)!),
        plainGeometry(this.parts.get(`optic_${b.optic}`)!, v(s.optic)),
        muzzle
      ])!;
      body = { geometry, tip: muzzle.boundingBox!.min.z };
      this.bodies.set(key, body);
    }
    const mat = this.material(light);
    const sight = v(s.optic).add(new THREE.Vector3(0, b.optic === 'scope4x' ? 0.043 : 0.034, 0));
    return new Gun(
      { ...b },
      { left: v(s.left), right: v(s.right), stock: v(s.stock), mag: v(s.mag), eject: v(s.eject), sight },
      new THREE.Mesh(body.geometry, mat),
      new THREE.Mesh(this.single(`${b.platform}_bolt`), mat),
      new THREE.Mesh(this.single(`${b.platform}_${b.mag}`), mat),
      s.bolt,
      new THREE.Vector3(end.x, end.y, body.tip)
    );
  }
}
