import * as THREE from 'three';
import { atlas, Tile } from './sprites';

const MAX = 160;
/** Corners along each side of a mark: with so many it can lie over bumps. */
const SIDE = 4;
const CORNERS = SIDE * SIDE;

const mat = new THREE.Matrix4();
const quat = new THREE.Quaternion();
const turn = new THREE.Quaternion();
const front = new THREE.Vector3(0, 0, 1);
const up = new THREE.Vector3(0, 1, 0);
const at = new THREE.Vector3();
const box = new THREE.Vector3();

/** Kept between raids, see sprites.ts. */
let material: THREE.ShaderMaterial | null = null;

function markMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'marks',
    transparent: true,
    depthWrite: false,
    fog: true,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: {
      fogColor: { value: new THREE.Color() },
      fogDensity: { value: 0 },
      fogNear: { value: 1 },
      fogFar: { value: 1000 },
      uMap: { value: atlas() },
      uNow: { value: 0 }
    },
    vertexShader: /* glsl */ `
      attribute vec4 iLook, aColumn, iRow0, iRow1, iRow2, iRow3;
      uniform float uNow;
      varying vec2 vUv;
      varying float vHeat, vAway;
      void main() {
        vec2 tile = vec2( mod( iLook.x, 4.0 ), floor( iLook.x / 4.0 ) );
        vUv = ( tile + vec2( uv.x, 1.0 - uv.y ) * .97 + .015 ) * .25;
        float t = max( 0.0, uNow - iLook.y );
        vHeat = iLook.z * exp( -3.0 * t / iLook.w );
        vec4 row = uv.y > .8 ? iRow0 : uv.y > .5 ? iRow1 : uv.y > .2 ? iRow2 : iRow3;
        vec4 p = modelViewMatrix * instanceMatrix * vec4( position.xy, dot( row, aColumn ), 1.0 );
        vAway = length( p.xyz );
        gl_Position = projectionMatrix * p;
        // Big ones reach through the smallest bumps, but not over anybody's feet.
        float pull = .035 * length( instanceMatrix[0].xyz );
        if ( pull > .03 && p.z < -.5 ) {
          vec4 f = projectionMatrix * vec4( p.xyz * ( 1.0 - min( .5, pull / - p.z ) ), 1.0 );
          gl_Position.z = f.z / f.w * gl_Position.w;
        }
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying vec2 vUv;
      varying float vHeat, vAway;
      #ifdef USE_FOG
        uniform vec3 fogColor;
        uniform float fogDensity;
      #endif
      void main() {
        float a = texture2D( uMap, vUv ).a;
        vec3 c = vec3( .0086, .0065, .0052 );
        float mist = 0.0;
        #ifdef USE_FOG
          mist = 1.0 - exp( - vAway * fogDensity * .8 );
          c = mix( c, fogColor, mist );
        #endif
        // The thinnest places cool down first.
        float h = clamp( vHeat * a * a, 0.0, 1.2 );
        vec3 glow = pow( vec3( h ), vec3( 1.5, 3.0, 4.8 ) ) * vec3( 7.0, 5.2, 3.0 ) * ( 1.0 - mist );
        gl_FragColor = vec4( ( c + glow ) * a * .88, a * .88 );
      }`
  });
}

/** Bullet holes, scorched ground and cracks that glow until they have cooled down. One draw call. */
export class Marks {
  public readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private look: THREE.InstancedBufferAttribute;
  /** How high each corner of each mark lies above its middle, in sizes of the mark. */
  private bumps = new Float32Array(MAX * CORNERS);
  private lie: THREE.InstancedInterleavedBuffer;
  private next = 0;
  private now = 0;

  constructor() {
    const g = new THREE.PlaneGeometry(1, 1, SIDE - 1, SIDE - 1);
    const column = new Float32Array(CORNERS * SIDE);
    for (let k = 0; k < CORNERS; k++) column[k * SIDE + (k % SIDE)] = 1;
    g.setAttribute('aColumn', new THREE.BufferAttribute(column, SIDE));
    this.lie = new THREE.InstancedInterleavedBuffer(this.bumps, CORNERS, 1);
    for (let r = 0; r < SIDE; r++) g.setAttribute(`iRow${r}`, new THREE.InterleavedBufferAttribute(this.lie, SIDE, r * SIDE));
    // Picture, when it was made, how hot it was, how long that lasts.
    this.look = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
    g.setAttribute('iLook', this.look);
    this.mesh = new THREE.InstancedMesh(g, (material ??= markMaterial()), MAX);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.name = 'marks';
  }

  /** `heat` 0..1.2: how brightly it glows at first; `cool`: seconds until that is over. */
  public add(p: THREE.Vector3, normal: THREE.Vector3, size: number, tile: Tile, heat = 0, cool = 1): void {
    this.bumps.fill(0, this.next * CORNERS, (this.next + 1) * CORNERS);
    this.put(p, normal, size, tile, heat, cool);
  }

  /** Lays a big one over the bumps of the ground, like a cloth. `height`: how high the ground is there. */
  public drape(p: THREE.Vector3, size: number, tile: Tile, heat: number, cool: number, height: (x: number, z: number) => number): void {
    const from = this.next * CORNERS;
    this.put(p, up, size, tile, heat, cool);
    for (let k = 0; k < CORNERS; k++) {
      at.set((k % SIDE) / (SIDE - 1) - 0.5, 0.5 - Math.floor(k / SIDE) / (SIDE - 1), 0).applyMatrix4(mat);
      this.bumps[from + k] = (height(at.x, at.z) - p.y) / size;
    }
  }

  private put(p: THREE.Vector3, normal: THREE.Vector3, size: number, tile: Tile, heat: number, cool: number): void {
    const i = this.next;
    this.next = (i + 1) % MAX;
    this.mesh.count = Math.max(this.mesh.count, i + 1);
    quat.setFromUnitVectors(front, normal).multiply(turn.setFromAxisAngle(front, Math.random() * 6.283));
    // Each lies a hair above the one before, so that they do not flicker through each other.
    mat.compose(at.copy(p).addScaledVector(normal, 0.01 + (i % 8) * 0.0012), quat, box.set(size, size, size));
    this.mesh.setMatrixAt(i, mat);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.look.setXYZW(i, tile, this.now, heat, cool);
    this.look.needsUpdate = this.lie.needsUpdate = true;
  }

  /** Takes away the marks round a place, unless they are on the floor. */
  public wipe(p: THREE.Vector3, reach: number): void {
    for (let i = 0; i < this.mesh.count; i++) {
      this.mesh.getMatrixAt(i, mat);
      const e = mat.elements;
      if (at.set(e[12], e[13], e[14]).distanceToSquared(p) > reach * reach || Math.abs(e[9]) > 0.7 * box.set(e[8], e[9], e[10]).length()) continue;
      this.mesh.setMatrixAt(i, mat.makeScale(0, 0, 0));
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  public update(dt: number): void {
    this.now += dt;
    this.mesh.material.uniforms.uNow.value = this.now;
  }

  public clear(): void {
    this.next = 0;
    this.mesh.count = 0;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }
}
