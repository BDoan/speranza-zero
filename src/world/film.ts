import * as THREE from 'three';
import { INK, paper, REELS, Reel } from './reels';

/** The screen, in the game's axes: the line it hangs on, its middle and its size. From tools/art/cinema_plan.py. */
const SCREEN = { x: -51.9, y: -2.2, z: 142, wide: 11.2, high: 5.9 };
/** Where the light of the film comes from. */
export const LENS = new THREE.Vector3(-37.6, 0.62, 142);
/** Metres from the lens to the screen. */
const THROW = LENS.x - SCREEN.x;
/** Its left and lower edge as the audience sees it. */
const LEFT = SCREEN.z + SCREEN.wide / 2;
const FOOT = SCREEN.y - SCREEN.high / 2;

/** Pixels of the picture and of the shadows on it. Films of that time had no more. */
const PICTURE = { w: 342, h: 180 };
const SHADE = { w: 228, h: 120 };
/** Pictures a second. */
const PACE = 12;

const VERTEX = /* glsl */ `
varying vec2 vUv;
varying vec3 vW;
void main() { vUv = uv; vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const NOISE = /* glsl */ `float hash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * .1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }`;

/** Where the light through a place meets the screen: 0 to 1 from the left and from below. Null when it does not come through there. */
export function shadowOf(p: { x: number; y: number; z: number }): [number, number] | null {
  const d = (LENS.x - p.x) / THROW;
  if (d < 0.03 || d > 0.99) return null;
  const u = (LEFT - (LENS.z + (p.z - LENS.z) / d)) / SCREEN.wide;
  const v = (LENS.y + (p.y - LENS.y) / d - FOOT) / SCREEN.high;
  return u > 0 && u < 1 && v > 0 && v < 1 ? [u, v] : null;
}

/**
 * A silent film on the screen of the cinema. The pictures are drawn as they are needed. Whoever stands in the light of
 * the projector throws a true shadow: they are drawn once more, all black, as the lens sees them.
 */
export class Film {
  public readonly group = new THREE.Group();
  public reel: Reel | null = null;
  /** Seconds since its first picture, and how bright the last one was: 0 to 1. */
  public time = 0;
  public glow = 0;
  /** Those who may be in the light. */
  public cast: THREE.Object3D[] = [];
  private readonly g: CanvasRenderingContext2D;
  private readonly picture: THREE.CanvasTexture;
  private readonly shade = new THREE.WebGLRenderTarget(SHADE.w, SHADE.h, { depthBuffer: true });
  private readonly uniforms: Record<string, { value: unknown }>;
  private readonly lens = new THREE.PerspectiveCamera();
  private readonly dark = new THREE.Scene();
  private readonly beam: THREE.Mesh;
  private shown = -1;
  private due = false;
  /** Is there still somebody's shadow in the picture? */
  private stained = true;

  constructor() {
    const c = document.createElement('canvas');
    c.width = PICTURE.w;
    c.height = PICTURE.h;
    this.g = c.getContext('2d')!;
    this.picture = new THREE.CanvasTexture(c);
    this.picture.colorSpace = THREE.SRGBColorSpace;
    this.picture.generateMipmaps = false;
    this.picture.minFilter = THREE.LinearFilter;
    this.uniforms = { uPicture: { value: this.picture }, uShade: { value: this.shade.texture }, uOn: { value: 0 }, uHall: { value: 0 }, uFrame: { value: 0 }, uTint: { value: new THREE.Color() } };
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.wide, SCREEN.high), this.cloth());
    screen.position.set(SCREEN.x, SCREEN.y, SCREEN.z);
    screen.rotation.y = Math.PI / 2;
    screen.name = 'screen';
    screen.onBeforeRender = (renderer) => this.shadows(renderer);
    this.beam = new THREE.Mesh(this.cone(), this.light());
    this.beam.renderOrder = 6;
    this.group.add(screen, this.beam);
    this.aim();
  }

  /** The picture with its scratches, or the bare cloth in the light of the hall. From behind one sees it the wrong way round. */
  private cloth(): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      name: 'film',
      side: THREE.DoubleSide,
      uniforms: this.uniforms,
      vertexShader: VERTEX,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform sampler2D uPicture, uShade; uniform float uOn, uHall, uFrame; uniform vec3 uTint;
        ${NOISE}
        void main() {
          // It never hangs quite still in the gate.
          vec2 at = vUv + vec2( hash( vec2( uFrame, 1.0 ) ) - .5, hash( vec2( uFrame, 2.0 ) ) - .5 ) * vec2( .003, .006 );
          vec3 c = texture2D( uPicture, at ).rgb;
          float grain = hash( floor( vUv * vec2( ${PICTURE.w}.0, ${PICTURE.h}.0 ) ) + uFrame * 7.0 );
          c *= .86 + .28 * grain;
          // A scratch that wanders, and dust.
          float line = hash( vec2( floor( uFrame / 9.0 ), 5.0 ) );
          c = mix( c, vec3( .9 ), .35 * step( .4, line ) * smoothstep( .0022, .0, abs( vUv.x - line + .004 * sin( vUv.y * 9.0 + uFrame ) ) ) );
          vec2 cell = floor( vUv * vec2( 30.0, 16.0 ) );
          float speck = hash( cell + uFrame * 3.0 );
          c *= 1.0 - .8 * step( .9965, speck ) * smoothstep( .3, .1, length( fract( vUv * vec2( 30.0, 16.0 ) ) - .5 ) );
          vec2 q = ( vUv - .5 ) * 2.0;
          c *= ( 1.0 - .38 * dot( q * q, q * q ) ) * ( .94 + .06 * hash( vec2( uFrame, 3.0 ) ) );
          float shade = 1.0 - texture2D( uShade, vUv ).r;
          c = c * uTint * ( 1.0 - .97 * shade ) * uOn * 2.1 + vec3( .50, .47, .42 ) * ( .016 + .30 * uHall );
          gl_FragColor = vec4( gl_FrontFacing ? c : c * .4, 1.0 );
        }`
    });
  }

  /** Dust in the light: its walls glow with the edges of the picture. */
  private light(): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      name: 'beam',
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: this.uniforms,
      vertexShader: VERTEX,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying vec3 vW; uniform sampler2D uPicture; uniform float uOn, uFrame; uniform vec3 uTint;
        void main() {
          float far = clamp( ( ${LENS.x.toFixed(2)} - vW.x ) / ${THROW.toFixed(2)}, 0.0, 1.0 );
          vec2 at = vUv / max( far, .02 );
          vec3 c = texture2D( uPicture, clamp( at, .04, .96 ) ).rgb + .10;
          float dust = .75 + .25 * sin( vW.x * 1.7 + vW.z * 2.3 + uFrame * .05 ) * sin( vW.y * 3.1 - uFrame * .04 );
          gl_FragColor = vec4( c * uTint * uOn * dust * .105 * ( 1.0 - far * .72 ) * smoothstep( .0, .05, far ), 1.0 );
        }`
    });
  }

  /** From the lens to the four corners of the screen. Its uv grows with the distance, so that it stays straight in the picture. */
  private cone(): THREE.BufferGeometry {
    const corners = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const at: number[] = [];
    const uv: number[] = [];
    corners.forEach(([u, v], i) => {
      const [u1, v1] = corners[(i + 1) % 4];
      at.push(LENS.x, LENS.y, LENS.z);
      uv.push(0, 0);
      for (const [a, b] of [[u, v], [u1, v1]]) {
        at.push(SCREEN.x + 0.03, FOOT + b * SCREEN.high, LEFT - a * SCREEN.wide);
        uv.push(a, b);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return g;
  }

  /** What the lens sees is exactly the screen. */
  private aim(): void {
    const c = this.lens;
    const near = 0.3;
    const k = near / THROW;
    c.position.copy(LENS);
    c.rotation.y = Math.PI / 2;
    c.updateMatrixWorld();
    c.matrixWorldInverse.copy(c.matrixWorld).invert();
    c.projectionMatrix.makePerspective((-SCREEN.wide / 2) * k, (SCREEN.wide / 2) * k, (FOOT + SCREEN.high - LENS.y) * k, (FOOT - LENS.y) * k, near, THROW - 0.05);
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    this.dark.background = new THREE.Color(1, 1, 1);
    this.dark.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0, side: THREE.DoubleSide, fog: false });
    this.dark.matrixWorldAutoUpdate = false;
  }

  public show(reel: Reel | null): void {
    this.reel = reel;
    this.time = 0;
    this.shown = -1;
    (this.uniforms.uOn as { value: number }).value = reel ? 1 : 0;
    if (reel) (this.uniforms.uTint.value as THREE.Color).set(REELS[reel].tint);
    else this.glow = 0;
    this.beam.visible = !!reel;
  }

  /** `hall`: how bright the lamps of the hall burn. `near`: is somebody there to see it? */
  public update(dt: number, hall: number, near: boolean): void {
    this.uniforms.uHall.value = hall;
    this.group.visible = near;
    if (!this.reel) return;
    const { long, draw } = REELS[this.reel];
    this.time = (this.time + dt) % long;
    const frame = Math.floor(this.time * PACE);
    if (!near || frame === this.shown) return;
    this.shown = frame;
    this.uniforms.uFrame.value = frame;
    const { g } = this;
    g.setTransform(1, 0, 0, 1, 0, 0);
    paper(g, INK.black);
    this.glow = draw(g, frame / PACE);
    this.picture.needsUpdate = true;
    this.due = true;
  }

  /** Only when there is a new picture, and somebody to throw a shadow on it. */
  private shadows(renderer: THREE.WebGLRenderer): void {
    if (!this.due) return;
    this.due = false;
    if (!this.cast.length && !this.stained) return;
    this.stained = this.cast.length > 0;
    const before = renderer.getRenderTarget();
    const live = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    // Lent, not moved: they stay where they are in the raid.
    this.dark.children = this.cast;
    renderer.setRenderTarget(this.shade);
    renderer.clear();
    renderer.render(this.dark, this.lens);
    this.dark.children = [];
    renderer.shadowMap.autoUpdate = live;
    renderer.setRenderTarget(before);
  }

  public dispose(): void {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    });
    (this.dark.overrideMaterial as THREE.Material).dispose();
    this.picture.dispose();
    this.shade.dispose();
  }
}
