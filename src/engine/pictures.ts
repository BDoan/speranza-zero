import * as THREE from 'three';
import { fitted } from '../combat/ballistics';
import { GunRack } from '../entities/guns';
import { WeaponBuild, WeaponPlatformId } from '../types/game';
import { newEntityLight } from '../world/materials';
import { FILM, Stage } from './stage';

const W = 512;
const H = 176;
/** Only what is on this layer gets into the picture. */
const LAYER = 5;

/**
 * Small pictures of guns for the menus, with a clear background. The game takes them itself with its own light, so
 * every new gun and every part shows without anybody drawing it.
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
    /** The guns that are seen in the valley; the others leave the graphics card again. */
    private keep: () => WeaponPlatformId[]
  ) {
    this.light.uAmb.value.setRGB(1.25, 1.25, 1.25);
    this.cam.layers.set(LAYER);
    this.canvas.width = W;
    this.canvas.height = H;
    this.quad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        blending: THREE.NoBlending,
        uniforms: { uMap: { value: this.shot.texture } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
        fragmentShader: /* glsl */ `
          varying vec2 vUv; uniform sampler2D uMap;
          ${FILM}
          void main() {
            vec4 c = texture2D( uMap, vUv );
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
    const key = `${b.platform}/${b.barrel}/${b.optic}/${b.muzzle}/${b.mag}`;
    const url = this.seen.get(key);
    if (url) return url;
    // Without its file it is a plainer gun: shown, but not kept.
    if (!this.rack.has(b.platform)) return this.rack.need([b.platform]).then(() => (this.rack.has(b.platform) ? this.gun(b) : this.take(b)));
    const shot = this.take(b);
    this.seen.set(key, shot);
    this.rack.show(this.keep(), this.stage.renderer);
    return shot;
  }

  private take(b: WeaponBuild): string {
    const r = this.stage.renderer;
    const gun = this.rack.assemble(b, this.light);
    const g = gun.group;
    // High above the valley, where nothing throws a shadow.
    g.position.set(0, 400, 0);
    g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(g);
    const mid = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    // A short gun looks shorter than a long one, but not lost.
    const half = Math.max((size.z * 0.68 + 1.02 * 0.32) / 2, (size.y * W) / H / 2) * 1.04;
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
    g.traverse((o) => o.layers.set(LAYER));
    this.root.traverse((o) => {
      if ((o as THREE.Light).isLight) o.layers.enable(LAYER);
    });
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
    const px = new Uint8Array(W * H * 4);
    r.readRenderTargetPixels(this.flat, 0, 0, W, H, px);
    r.setRenderTarget(null);
    const ctx = this.canvas.getContext('2d')!;
    const im = ctx.createImageData(W, H);
    for (let y = 0; y < H; y++) im.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    ctx.putImageData(im, 0, 0);
    (gun.body.material as THREE.Material).dispose();
    return this.canvas.toDataURL('image/webp', 0.86);
  }
}
