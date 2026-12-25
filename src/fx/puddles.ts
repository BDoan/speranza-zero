import * as THREE from 'three';
import type { EntityLight } from '../world/materials';

/** Water on the floor: dark, with the sky in it, and never quite still. All of it is drawn in one go. */

/** Rings and corners of the net that lies over the ground. */
const RINGS = 5;
const ROUND = 26;
const EACH = RINGS * ROUND + 1;
/** It lies so far above the ground, in metres. */
const LIFT = 0.018;

const VERTEX = /* glsl */ `
  attribute vec2 local; attribute vec4 state; attribute vec3 tint;
  varying vec2 vL; varying vec4 vS; varying vec3 vW, vT;
  void main() {
    vL = local; vS = state; vT = tint;
    vec4 w = modelMatrix * vec4( position, 1.0 );
    vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const FRAGMENT = /* glsl */ `
  varying vec2 vL; varying vec4 vS; varying vec3 vW, vT; uniform float uTime; uniform vec3 uSun;
  void main() {
    // state: how much of it is there, its own shape, how sunny it is here, how hard somebody has just stepped in it.
    float r = length( vL );
    float a = atan( vL.y, vL.x );
    float edge = .80 + .11 * sin( a * 2.0 + vS.y ) + .06 * sin( a * 3.0 + vS.y * 2.3 ) + .04 * sin( a * 5.0 - vS.y );
    float d = edge * vS.x - r;
    if ( d < 0.0 ) discard;
    float deep = smoothstep( 0.0, .13, d );
    vec2 p = vW.xz;
    float w1 = p.x * 9.0 + p.y * 5.0 + uTime * 2.3;
    float w2 = p.x * -6.0 + p.y * 11.0 - uTime * 1.9;
    float ring = sin( r * 26.0 - uTime * 15.0 ) * vS.w;
    vec3 n = vec3( .035 * cos( w1 ) - .03 * cos( w2 ), 1.0, .025 * cos( w1 ) + .04 * cos( w2 ) );
    // Water bulges at its edge.
    n.xz += vL / max( r, .001 ) * ( ( 1.0 - deep ) * .55 + ring * .25 );
    n = normalize( n );
    vec3 v = normalize( vW - cameraPosition );
    float f = .05 + .95 * pow( 1.0 - max( 0.0, dot( -v, n ) ), 4.0 );
    vec3 s = reflect( v, n );
    vec3 sky = mix( vec3( .62, .78, .88 ), vec3( .16, .38, .72 ), smoothstep( .05, .75, s.y ) );
    vec3 c = sky * vT * ( f * 1.25 + .05 ) + vec3( 1.0, .93, .8 ) * 26.0 * vS.z * pow( max( 0.0, dot( s, uSun ) ), 420.0 );
    // A light line where it ends.
    c += vT * .22 * ( 1.0 - deep ) * smoothstep( 0.0, .035, d );
    float dark = .52 * smoothstep( 0.0, .05, d );
    gl_FragColor = vec4( c * smoothstep( 0.0, .03, d ), dark );
  }`;

export class Puddles {
  private mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private at: THREE.BufferAttribute;
  private state: THREE.BufferAttribute;
  private tint: THREE.BufferAttribute;

  constructor(
    private scene: THREE.Object3D,
    private most = 6
  ) {
    const n = most * EACH;
    const g = new THREE.BufferGeometry();
    const local = new Float32Array(n * 2);
    const faces: number[] = [];
    for (let k = 0; k < most; k++) {
      const o = k * EACH;
      const at = (ring: number, i: number): number => (ring ? o + 1 + (ring - 1) * ROUND + (i % ROUND) : o);
      for (let ring = 1; ring <= RINGS; ring++)
        for (let i = 0; i < ROUND; i++) {
          const a = (i / ROUND) * Math.PI * 2;
          local.set([(Math.sin(a) * ring) / RINGS, (Math.cos(a) * ring) / RINGS], at(ring, i) * 2);
          faces.push(at(ring - 1, i), at(ring, i), at(ring, i + 1));
          if (ring > 1) faces.push(at(ring - 1, i), at(ring, i + 1), at(ring - 1, i + 1));
        }
    }
    g.setAttribute('local', new THREE.BufferAttribute(local, 2));
    g.setAttribute('position', (this.at = new THREE.BufferAttribute(new Float32Array(n * 3), 3)));
    g.setAttribute('state', (this.state = new THREE.BufferAttribute(new Float32Array(n * 4), 4)));
    g.setAttribute('tint', (this.tint = new THREE.BufferAttribute(new Float32Array(n * 3), 3)));
    g.setIndex(faces);
    const paint = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0.4, 0.6, 0.4).normalize() } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    this.mesh = new THREE.Mesh(g, paint);
    this.mesh.name = 'puddles';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** Number `k` lies here from now on, over whatever the ground does. */
  public lay(k: number, at: THREE.Vector3, r: number, floor: (x: number, z: number, y: number) => number, light: EntityLight): void {
    const local = this.mesh.geometry.getAttribute('local');
    const seed = Math.random() * 9;
    const { r: red, g, b } = light.uAmb.value;
    for (let i = k * EACH; i < (k + 1) * EACH; i++) {
      const x = at.x + local.getX(i) * r;
      const z = at.z + local.getY(i) * r;
      const y = floor(x, z, at.y);
      // It does not climb a wall, and does not hang over an edge.
      this.at.setXYZ(i, x, (Math.abs(y - at.y) < 0.35 ? y : at.y) + LIFT, z);
      this.state.setXYZW(i, 0, seed, light.uSunHere.value, 0);
      this.tint.setXYZ(i, Math.max(0.12, red), Math.max(0.12, g), Math.max(0.13, b));
    }
    this.at.needsUpdate = this.tint.needsUpdate = true;
  }

  /** How much of number `k` is there, 0..1, and how hard somebody has just stepped in it. */
  public set(k: number, much: number, step: number): void {
    for (let i = k * EACH; i < (k + 1) * EACH; i++) {
      this.state.setX(i, much);
      this.state.setW(i, step);
    }
  }

  /** `sun`: the way to it. */
  public update(time: number, any: boolean, sun?: THREE.Vector3): void {
    this.mesh.visible = any;
    if (!any) return;
    this.state.needsUpdate = true;
    this.mesh.material.uniforms.uTime.value = time % 1000;
    if (sun) this.mesh.material.uniforms.uSun.value.copy(sun);
  }

  public sample(at: THREE.Vector3): void {
    for (let i = 0; i < EACH; i++) this.at.setXYZ(i, at.x + (i % 3) * 0.1, at.y, at.z + (i % 2) * 0.1);
    this.set(0, 1, 0);
    this.update(0, true);
  }

  public dispose(): void {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

export const PUDDLES = 6;
