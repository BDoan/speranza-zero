import * as THREE from 'three';
import { fitted, PartKind } from '../combat/ballistics';
import { club } from '../entities/clubs';
import { filesOf, GunFile, GunRack } from '../entities/guns';
import { yourLook } from '../entities/look';
import { Person } from '../entities/people';
import { WORN, WornId, wornOf } from '../entities/worn';
import { freeKit, put } from '../systems/armory';
import { AmmoId, GadgetId, MeleeId, WeaponBuild, WeaponPlatformId } from '../types/game';
import { cartridges } from '../ui/cartridges';
import { newEntityLight } from '../world/materials';
import { isShade } from './detail';
import { FILM, Stage } from './stage';

/** The size of a gun's picture, and of one of a single piece. */
const W = 512;
const H = 176;
/** The cards of the armory show this many lines in the middle of a gun's picture. */
const CARD = 150;
const SMALL = { w: 208, h: 168 };
/** Only what is on this layer gets into the picture. */
const LAYER = 5;
/** Where the camera stands for a piece: sights, muzzles and magazines from the front and the side, barrels more from the side. */
const FROM: Partial<Record<PartKind | 'helmet' | 'vest' | 'pack' | 'gadget' | 'melee', [number, number, number]>> = {
  optic: [2, 0.8, -1.7],
  muzzle: [2, 0.7, -1.7],
  barrel: [3, 0.9, -1.2],
  mag: [2.2, 0.7, -1.5],
  helmet: [0.9, 0.35, 2],
  vest: [0.75, 0.3, 2.2],
  pack: [-1, 0.5, -2],
  gadget: [1.1, 0.75, 2],
  melee: [0.9, 0.35, 2]
};

const at = new THREE.Vector3();

/**
 * Small pictures of guns and gear for the menus, with a clear background. The game takes them itself with its own
 * light, so every new gun and every part shows without anybody drawing it.
 */
export class Pictures {
  private seen = new Map<string, string>();
  private light = newEntityLight();
  private shot = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, samples: 4 });
  private flat = new THREE.WebGLRenderTarget(W, H, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false });
  private cam = new THREE.OrthographicCamera();
  private quad: THREE.Mesh;
  private quadScene = new THREE.Scene();
  private canvas = document.createElement('canvas');

  constructor(
    private stage: Stage,
    private root: THREE.Scene,
    private rack: GunRack,
    /** The files of what is seen in the valley; the others leave the graphics card again. */
    private keep: () => GunFile[]
  ) {
    this.light.uAmb.value.setRGB(1.25, 1.25, 1.25);
    this.cam.layers.set(LAYER);
    this.quad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        blending: THREE.NoBlending,
        uniforms: { uMap: { value: this.shot.texture }, uPart: { value: new THREE.Vector2(1, 1) } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
        fragmentShader: /* glsl */ `
          varying vec2 vUv; uniform sampler2D uMap; uniform vec2 uPart;
          ${FILM}
          void main() {
            vec4 c = texture2D( uMap, vUv * uPart );
            vec3 o = film( c.rgb / max( c.a, .001 ) * 1.75 );
            gl_FragColor = vec4( pow( o, vec3( 1.0 / 2.2 ) ), c.a );
          }`
      })
    );
    this.quad.frustumCulled = false;
    this.quad.layers.set(LAYER);
    this.quadScene.add(this.quad);
  }

  /** The gun from its side, muzzle to the right, as an address for an <img>. A gun that is not loaded comes later. */
  public gun(build: WeaponBuild): string | Promise<string> {
    const b = fitted(build);
    const key = `${b.platform}/${b.barrel}/${b.optic}/${b.muzzle}/${b.mag}/${b.own ?? ''}`;
    const url = this.seen.get(key);
    if (url) return url;
    // Without its file it is a plainer gun: shown, but not kept.
    if (!this.rack.complete(b)) return this.rack.need(filesOf(b)).then(() => (this.rack.complete(b) ? this.gun(b) : this.take(b)));
    const shot = this.take(b);
    this.seen.set(key, shot);
    this.rack.show(this.keep(), this.stage.renderer);
    return shot;
  }

  /** A piece of gear by its key in the armory, as in "optic:holo". Empty for what has no shape of its own. */
  public gear(key: string, gun: WeaponPlatformId): string | Promise<string> {
    const [kind, id] = key.split(':');
    if (kind === 'optic' || kind === 'muzzle' || kind === 'barrel' || kind === 'mag') return this.part(kind, id, gun);
    if (kind === 'ammo') return cartridges(id as AmmoId);
    if (kind === 'gadget') return this.loose(key, FROM.gadget!, ['gadgets'], () => this.rack.gadget(id as GadgetId, this.light));
    if (kind === 'melee') return this.loose(key, FROM.melee!, [], () => club(id as MeleeId, this.light));
    if (kind !== 'helmet' && kind !== 'armor' && kind !== 'pack') return '';
    const l = freeKit();
    put(l, key);
    const what = wornOf(l)[kind === 'armor' ? 'vest' : kind];
    return what ? this.worn(what) : '';
  }

  /** A sight, a muzzle, a barrel or a magazine by itself, the way it looks on this gun. */
  private part(kind: PartKind, id: string, gun: WeaponPlatformId): string | Promise<string> {
    const key = `${kind}/${id}${kind === 'barrel' || kind === 'mag' ? `/${gun}` : ''}`;
    return this.loose(key, FROM[kind]!, this.rack.filesFor(kind, id, gun), () => this.rack.part(kind, id, gun, this.light));
  }

  /** A thing by itself as soon as its files are here, seen from `from`. It is only made for its picture. */
  private loose(key: string, from: [number, number, number], files: GunFile[], make: () => THREE.Mesh | null): string | Promise<string> {
    const url = this.seen.get(key);
    if (url !== undefined) return url;
    const take = (): string => {
      const part = make();
      if (!part) return '';
      const shot = this.piece(part, from);
      this.seen.set(key, shot);
      if (files.length) this.rack.show(this.keep(), this.stage.renderer);
      part.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      });
      return shot;
    };
    return files.every((f) => this.rack.has(f)) ? take() : this.rack.need(files).then(take);
  }

  /** A helmet, a vest or a backpack by itself, in the colours of the player. */
  private worn(id: WornId): string {
    const url = this.seen.get(id);
    if (url) return url;
    const { slot } = WORN[id];
    // Somebody puts it on, and only what they wear is photographed.
    const who = new Person({ ...yourLook(2), worn: { [slot]: id } }, true);
    who.update(0.05);
    who.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.visible = (m.material as THREE.Material).name === 'person';
    });
    who.light.uAmb.value.copy(this.light.uAmb.value);
    // A vest is shown without what comes with it for the wrist and the knees.
    const wrist = slot === 'vest' && who.root.getObjectByName('lowerarm_l');
    if (wrist) {
      wrist.position.setScalar(0);
      wrist.scale.setScalar(1e-3);
    }
    const shot = this.piece(who.root, FROM[slot]!, slot === 'vest' ? 0.9 : 0);
    who.dispose();
    this.seen.set(id, shot);
    return shot;
  }

  /** Everything of this that can be seen, or what is higher than `low`, as large as the small picture allows. */
  private piece(o: THREE.Object3D, from: [number, number, number], low = -1): string {
    o.position.set(0, 400, 0);
    o.updateMatrixWorld(true);
    this.cam.position.copy(o.position).add(at.fromArray(from).setLength(4));
    this.cam.lookAt(o.position);
    this.cam.updateMatrixWorld();
    const box = new THREE.Box3();
    o.traverseVisible((x) => {
      const m = x as THREE.Mesh;
      const n = m.isMesh ? (m.geometry.getAttribute('position')?.count ?? 0) : 0;
      for (let i = 0; i < n; i++) if (m.getVertexPosition(i, at).applyMatrix4(m.matrixWorld).y > 400 + low) box.expandByPoint(at.applyMatrix4(this.cam.matrixWorldInverse));
    });
    const { w, h } = SMALL;
    const mid = box.getCenter(new THREE.Vector3());
    const half = Math.max(box.max.x - box.min.x, ((box.max.y - box.min.y) * w) / h) * 0.52;
    Object.assign(this.cam, { left: mid.x - half, right: mid.x + half, top: mid.y + (half * h) / w, bottom: mid.y - (half * h) / w, near: 0.1, far: 9 });
    this.cam.updateProjectionMatrix();
    return this.expose(o, w, h);
  }

  private take(b: WeaponBuild): string {
    const gun = this.rack.assemble(b, this.light);
    const g = gun.group;
    // High above the valley, where nothing throws a shadow.
    g.position.set(0, 400, 0);
    g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(g);
    const mid = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    // A short gun looks shorter than a long one, but not lost.
    const half = Math.max((size.z * 0.68 + 1.02 * 0.32) / 2, (size.y * W) / CARD / 2) * 1.04;
    this.cam.left = -half;
    this.cam.right = half;
    this.cam.top = (half * H) / W;
    this.cam.bottom = -this.cam.top;
    this.cam.near = 0.1;
    this.cam.far = 8;
    this.cam.position.copy(mid).add(new THREE.Vector3(3, 0.5, -0.36));
    this.cam.lookAt(mid);
    this.cam.updateProjectionMatrix();
    this.cam.updateMatrixWorld();
    const shot = this.expose(g, W, H);
    (gun.body.material as THREE.Material).dispose();
    return shot;
  }

  /** Takes the picture of this thing alone with the camera as it stands. */
  private expose(g: THREE.Object3D, w: number, h: number): string {
    const r = this.stage.renderer;
    // Without the rough white shapes that throw the shadows.
    g.traverse((o) => void (isShade(o) || o.layers.set(LAYER)));
    this.root.traverse((o) => {
      if ((o as THREE.Light).isLight) o.layers.enable(LAYER);
    });
    for (const t of [this.shot, this.flat]) t.viewport.set(0, 0, w, h);
    ((this.quad.material as THREE.ShaderMaterial).uniforms.uPart.value as THREE.Vector2).set(w / W, h / H);
    this.root.add(g);
    const shadows = r.shadowMap.autoUpdate;
    const clear = r.getClearColor(new THREE.Color());
    const alpha = r.getClearAlpha();
    r.shadowMap.autoUpdate = false;
    r.setClearColor(0x000000, 0);
    r.setRenderTarget(this.shot);
    r.clear();
    r.render(this.root, this.cam);
    this.root.remove(g);
    r.setRenderTarget(this.flat);
    r.render(this.quadScene, this.cam);
    r.shadowMap.autoUpdate = shadows;
    r.setClearColor(clear, alpha);
    const px = new Uint8Array(w * h * 4);
    r.readRenderTargetPixels(this.flat, 0, 0, w, h, px);
    r.setRenderTarget(null);
    this.canvas.width = w;
    this.canvas.height = h;
    const ctx = this.canvas.getContext('2d')!;
    const im = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    ctx.putImageData(im, 0, 0);
    return this.canvas.toDataURL('image/webp', 0.86);
  }
}
