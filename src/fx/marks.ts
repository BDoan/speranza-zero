import * as THREE from 'three';
import { atlas, Tile } from './sprites';

const MAX = 160;

const mat = new THREE.Matrix4();
const quat = new THREE.Quaternion();
const turn = new THREE.Quaternion();
const front = new THREE.Vector3(0, 0, 1);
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
      attribute vec4 iLook;
      uniform float uNow;
      varying vec2 vUv;
      varying float vHeat, vAway;
      void main() {
        vec2 tile = vec2( mod( iLook.x, 4.0 ), floor( iLook.x / 4.0 ) );
        vUv = ( tile + vec2( uv.x, 1.0 - uv.y ) * .97 + .015 ) * .25;
        float t = max( 0.0, uNow - iLook.y );
        vHeat = iLook.z * exp( -3.0 * t / iLook.w );
        vec4 p = modelViewMatrix * instanceMatrix * vec4( position, 1.0 );
        vAway = length( p.xyz );
        gl_Position = projectionMatrix * p;
        // Big ones reach through the bumps of the ground.
        float pull = .16 * length( instanceMatrix[0].xyz );
        if ( pull > .1 && p.z < -.5 ) {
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
  private next = 0;
  private now = 0;

  constructor() {
    const g = new THREE.PlaneGeometry(1, 1);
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
    const i = this.next;
    this.next = (i + 1) % MAX;
    this.mesh.count = Math.max(this.mesh.count, i + 1);
    quat.setFromUnitVectors(front, normal).multiply(turn.setFromAxisAngle(front, Math.random() * 6.283));
    // Each lies a hair above the one before, so that they do not flicker through each other.
    mat.compose(at.copy(p).addScaledVector(normal, 0.01 + (i % 8) * 0.0012), quat, box.set(size, size, size));
    this.mesh.setMatrixAt(i, mat);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.look.setXYZW(i, tile, this.now, heat, cool);
    this.look.needsUpdate = true;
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
