import * as THREE from 'three';
import type { Loose } from '../entities/guns';
import type { Effects } from './effects';
import { Film } from './sheet';
import { Tile } from './sprites';

/** The last bus: out of service for years, and still on time. */

/** How much larger than its model it is on the road; then it is so long, half as wide, and so high, in metres. */
export const BUS = { size: 20, long: 7.5, half: 1.25, tall: 3.1 };
/** Its light. */
const LAMP = '#c9ffe4';
const MIST = ['#9fe8c8', '#c4f4de', '#7fd0b4'];

const VERTEX = /* glsl */ `
  varying vec2 vUv; varying vec3 vN, vP;
  void main() {
    vUv = uv;
    vN = normalMatrix * normal;
    vec4 p = modelViewMatrix * vec4( position, 1.0 );
    vP = p.xyz;
    gl_Position = projectionMatrix * p;
  }`;
const FRAGMENT = /* glsl */ `
  varying vec2 vUv; varying vec3 vN, vP; uniform sampler2D uMap, uLamp; uniform float uK, uTime;
  void main() {
    // Of its paint only light and dark are left. The lamps still burn.
    float grey = pow( dot( texture2D( uMap, vUv ).rgb, vec3( .3, .55, .15 ) ), .75 );
    vec3 lamp = texture2D( uLamp, vUv ).rgb;
    float rim = pow( 1.0 - abs( dot( normalize( vN ), normalize( vP ) ) ), 1.7 );
    float bad = .93 + .07 * sin( uTime * 41.0 ) * sin( uTime * 13.0 );
    vec3 c = mix( vec3( .015, .07, .06 ), vec3( .30, .92, .68 ), grey ) * .72 + rim * vec3( .28, 1.25, .92 ) + lamp * vec3( 2.6, 3.4, 2.5 ) * bad;
    float a = clamp( .4 + .34 * grey + .45 * rim + lamp.g, 0.0, .96 );
    // Whoever stands in the middle of it sees nothing of it.
    float k = uK * smoothstep( .6, 3.2, -vP.z );
    gl_FragColor = vec4( c * a, a ) * k;
  }`;

const a0 = new THREE.Vector3();
const b0 = new THREE.Vector3();
const side = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

export class Ghost {
  private group = new THREE.Group();
  private paint: THREE.ShaderMaterial;
  /** Only its depth, first: one is not to see its seats through its side. */
  private veil = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true });
  private shape: THREE.BufferGeometry;
  private blink = 0;

  constructor(
    private scene: THREE.Object3D,
    private bus: Loose | null
  ) {
    const { map = null, emissiveMap = null } = bus?.paint ?? {};
    this.shape = bus?.shape ?? new THREE.PlaneGeometry(0.1, 0.1);
    this.paint = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: map }, uLamp: { value: emissiveMap }, uK: { value: 0 }, uTime: { value: 0 } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      depthFunc: THREE.LessEqualDepth
    });
    [this.veil, this.paint].forEach((m, i) => {
      const mesh = new THREE.Mesh(this.shape, m);
      mesh.renderOrder = 8 + i;
      mesh.frustumCulled = false;
      this.group.add(mesh);
    });
    this.group.visible = false;
    this.group.scale.setScalar(BUS.size);
    scene.add(this.group);
  }

  /** It is here now, on its way along `way`. `k` 0..1: how much of it. */
  public show(fx: Effects, at: THREE.Vector3, way: THREE.Vector3, k: number, time: number, dt: number): void {
    const { group } = this;
    group.visible = k > 0.01;
    if (!group.visible) return;
    group.position.copy(at).setY(at.y + 0.05 + 0.05 * Math.sin(time * 19));
    group.rotation.set(0.012 * Math.sin(time * 23), Math.atan2(way.x, way.z), 0.02 * Math.sin(time * 15), 'YXZ');
    this.paint.uniforms.uK.value = k;
    this.paint.uniforms.uTime.value = time % 100;
    side.crossVectors(UP, way).normalize();
    for (const s of [-1, 1]) {
      a0.copy(at).addScaledVector(way, BUS.long / 2 + 0.1).addScaledVector(side, s * 0.95).setY(at.y + 0.85);
      fx.put(a0, null, { life: 0, size: 1.9, color: LAMP, bright: 3.4 * k, light: 1, tile: Tile.Dot });
      fx.line(a0, b0.copy(a0).addScaledVector(way, 9).setY(at.y + 0.1), LAMP, 1.5, 0.42 * k, 0.4, 0);
    }
    if ((this.blink -= dt) <= 0) {
      this.blink = 0.07;
      fx.blink(a0.copy(at).setY(at.y + 1.5), '#7dffc8', 11 * k, 0.24);
    }
    // Fog comes along, and stays behind.
    const n = 95 * k * fx.much * dt;
    for (let i = n > Math.random() ? Math.max(1, Math.round(n)) : 0; i > 0; i--) {
      a0.copy(at).addScaledVector(way, rnd(-0.6, 0.45) * BUS.long).addScaledVector(side, rnd(-1.4, 1.4)).setY(at.y + rnd(0.1, 0.6));
      b0.copy(way).multiplyScalar(rnd(1, 7)).addScaledVector(side, rnd(-1.2, 1.2)).setY(rnd(0.1, 0.9));
      fx.put(a0, b0, { life: rnd(0.8, 1.7), size: rnd(1, 2), grow: 1.4, color: MIST[i % 3], bright: 0.8, light: 0.55, alpha: 0.3, film: Film.Puff, from: 0.08, drag: 1.4, fadeIn: 0.1 });
    }
    for (let i = 0; i < 2; i++) {
      a0.copy(at).addScaledVector(way, rnd(-0.5, 0.5) * BUS.long).addScaledVector(side, rnd(-1.5, 1.5)).setY(at.y + rnd(0.2, BUS.tall));
      fx.put(a0, b0.copy(way).multiplyScalar(rnd(6, 16)), { life: rnd(0.2, 0.4), size: 0.05, color: '#b8ffe0', bright: 2.4 * k, light: 1, tile: Tile.Streak, streak: 0.07, drag: 1 });
    }
  }

  public hide(): void {
    this.group.visible = false;
  }

  public sample(at: THREE.Vector3): void {
    this.group.position.copy(at);
    this.group.visible = true;
  }

  public dispose(): void {
    this.scene.remove(this.group);
    // Its shape belongs to the gun rack.
    if (!this.bus) this.shape.dispose();
    else this.bus.paint.dispose();
    this.paint.dispose();
    this.veil.dispose();
  }
}
