import * as THREE from 'three';
import { weatherUniforms } from '../world/materials';
import { Surface } from '../world/solids';
import { Rain } from './rain';

const enum Tile {
  Dot = 0,
  Streak = 1,
  Puff = 2,
  Puff2 = 3,
  Flash = 4,
  Ring = 5,
  Flame = 6,
  Hole = 7,
  Scorch = 8,
  Star = 9,
  Beam = 10
}

const MAX = 900;
const HOLES = 120;
const BITS = 90;

interface Spec {
  life: number;
  size: number;
  grow?: number;
  color: THREE.ColorRepresentation;
  bright?: number;
  alpha?: number;
  /** 1 = pure light, 0 = something solid like smoke. */
  light?: number;
  tile: Tile;
  drag?: number;
  gravity?: number;
  /** Length along the flight compared to the width; 0 = always faces the camera. */
  stretch?: number;
  spin?: number;
  fadeIn?: number;
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const colour = new THREE.Color();
const t0 = new THREE.Vector3();
const t1 = new THREE.Vector3();
const t2 = new THREE.Vector3();
const mat = new THREE.Matrix4();
const quat = new THREE.Quaternion();

function atlas(): THREE.CanvasTexture {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = c.height = S * 4;
  const g = c.getContext('2d')!;
  const seed = (n: number) => {
    let s = n * 7919 + 13;
    return () => ((s = (s * 16807) % 2147483647) / 2147483647);
  };
  const at = (t: number, draw: () => void) => {
    g.save();
    g.beginPath();
    g.rect((t % 4) * S, Math.floor(t / 4) * S, S, S);
    g.clip();
    g.translate((t % 4) * S + S / 2, Math.floor(t / 4) * S + S / 2);
    draw();
    g.restore();
  };
  const blob = (x: number, y: number, r: number, a: number, hard = 0) => {
    const q = g.createRadialGradient(x, y, r * hard, x, y, r);
    q.addColorStop(0, `rgba(255,255,255,${a})`);
    q.addColorStop(0.5, `rgba(255,255,255,${a * 0.42})`);
    q.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = q;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  };
  at(Tile.Dot, () => blob(0, 0, 60, 1));
  at(Tile.Streak, () => {
    g.scale(0.16, 1);
    blob(0, 0, 60, 1, 0.2);
    blob(0, -20, 34, 1);
  });
  for (const t of [Tile.Puff, Tile.Puff2]) {
    at(t, () => {
      const r = seed(t + 3);
      for (let i = 0; i < 46; i++) {
        const a = r() * 7;
        const d = r() * r() * 34;
        blob(Math.cos(a) * d, Math.sin(a) * d, 14 + r() * 14, 0.2);
      }
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 16; i++) {
        const a = r() * 7;
        const d = 18 + r() * 26;
        blob(Math.cos(a) * d, Math.sin(a) * d, 7 + r() * 9, 0.22);
      }
    });
  }
  at(Tile.Flash, () => {
    const r = seed(4);
    blob(0, 0, 34, 1, 0.3);
    for (let i = 0; i < 9; i++) {
      g.save();
      g.rotate((i / 9) * 6.28 + r() * 0.5);
      g.scale(0.16 + r() * 0.08, 0.7 + r() * 0.35);
      blob(0, 24, 46, 0.95);
      g.restore();
    }
  });
  at(Tile.Ring, () => {
    const q = g.createRadialGradient(0, 0, 36, 0, 0, 62);
    q.addColorStop(0, 'rgba(255,255,255,0)');
    q.addColorStop(0.7, 'rgba(255,255,255,.9)');
    q.addColorStop(0.82, 'rgba(255,255,255,.5)');
    q.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = q;
    g.fillRect(-64, -64, 128, 128);
  });
  at(Tile.Flame, () => {
    const r = seed(6);
    for (let i = 0; i < 26; i++) {
      const a = r() * 7;
      const d = r() * 26;
      blob(Math.cos(a) * d, Math.sin(a) * d, 12 + r() * 18, 0.3);
    }
  });
  at(Tile.Hole, () => {
    const r = seed(7);
    g.fillStyle = 'rgba(255,255,255,.95)';
    g.beginPath();
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * 6.283;
      const d = 13 + r() * 7;
      g.lineTo(Math.cos(a) * d, Math.sin(a) * d);
    }
    g.fill();
    blob(0, 0, 46, 0.62);
    for (let i = 0; i < 9; i++) blob(Math.cos(i * 2.4) * (18 + r() * 24), Math.sin(i * 2.4) * (18 + r() * 24), 4 + r() * 5, 0.6);
  });
  at(Tile.Scorch, () => {
    const r = seed(8);
    blob(0, 0, 62, 0.95);
    for (let i = 0; i < 26; i++) {
      g.save();
      g.rotate((i / 26) * 6.283 + r() * 0.2);
      g.scale(0.12, 1);
      blob(0, 28, 34, 0.5);
      g.restore();
    }
  });
  at(Tile.Star, () => {
    for (let i = 0; i < 2; i++) {
      g.save();
      g.rotate((i * Math.PI) / 2);
      g.scale(0.05, 1);
      blob(0, 0, 62, 1, 0.1);
      g.restore();
    }
    blob(0, 0, 22, 1);
  });
  const t = new THREE.CanvasTexture(c);
  // The shaders count the tiles from the top, as they were drawn.
  t.flipY = false;
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 2;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

/** Circles on the ground that show where a blow will land, filling up until it does. */
class Warnings {
  public readonly group = new THREE.Group();
  private pool: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; t: number; long: number }[] = [];

  constructor(private ground: (x: number, z: number, y?: number) => number) {
    const rings = 5;
    const seg = 40;
    for (let i = 0; i < 9; i++) {
      const g = new THREE.BufferGeometry();
      const n = rings * (seg + 1);
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      const r = new Float32Array(n);
      const idx: number[] = [];
      for (let a = 0; a < rings; a++) {
        for (let b = 0; b <= seg; b++) {
          r[a * (seg + 1) + b] = a / (rings - 1);
          if (a < rings - 1 && b < seg) {
            const o = a * (seg + 1) + b;
            idx.push(o, o + 1, o + seg + 1, o + 1, o + seg + 2, o + seg + 1);
          }
        }
      }
      g.setAttribute('r', new THREE.BufferAttribute(r, 1));
      g.setIndex(idx);
      const m = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
        uniforms: { uT: { value: 0 }, uColor: { value: new THREE.Color('#ff4a22') } },
        vertexShader: 'attribute float r; varying float vR; void main() { vR = r; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
        fragmentShader: `varying float vR; uniform float uT; uniform vec3 uColor;
          void main() {
            float edge = smoothstep( .90, .955, vR ) * ( 1.0 - smoothstep( .985, 1.0, vR ) );
            float fill = ( 1.0 - smoothstep( uT - .03, uT, vR ) ) * ( .10 + .20 * vR );
            float a = edge * ( .8 + .6 * step( .5, fract( uT * 7.0 ) ) ) + fill;
            gl_FragColor = vec4( uColor * a * 1.6, 1.0 );
          }`
      });
      const mesh = new THREE.Mesh(g, m);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 4;
      this.pool.push({ mesh, t: 1, long: 1 });
      this.group.add(mesh);
    }
  }

  public show(at: THREE.Vector3, radius: number, seconds: number, color = '#ff4a22'): void {
    const w = this.pool.reduce((a, b) => (b.t / b.long > a.t / a.long ? b : a));
    const p = w.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const seg = 40;
    for (let a = 0; a < 5; a++) {
      for (let b = 0; b <= seg; b++) {
        const r = (a / 4) * radius;
        const x = at.x + Math.sin((b / seg) * 6.28319) * r;
        const z = at.z + Math.cos((b / seg) * 6.28319) * r;
        p.setXYZ(a * (seg + 1) + b, x, this.ground(x, z, at.y) + 0.05, z);
      }
    }
    p.needsUpdate = true;
    w.mesh.material.uniforms.uColor.value.set(color);
    w.t = 0;
    w.long = seconds;
    w.mesh.visible = true;
  }

  public update(dt: number): void {
    for (const w of this.pool) {
      if (!w.mesh.visible) continue;
      w.t += dt;
      w.mesh.material.uniforms.uT.value = Math.min(1, w.t / w.long);
      if (w.t >= w.long) w.mesh.visible = false;
    }
  }

  public clear(): void {
    for (const w of this.pool) {
      w.mesh.visible = false;
      w.t = w.long = 1;
    }
  }
}

const DUST: Record<number, string> = {
  [Surface.Concrete]: '#b9b0a0',
  [Surface.Metal]: '#8d8a84',
  [Surface.Wood]: '#a58763',
  [Surface.Stone]: '#b3a68f',
  [Surface.Ground]: '#a08a68'
};

/** Sparks, smoke, flashes, bullet holes and flying bits. Three draw calls for all of it. */
export class Effects {
  public readonly group = new THREE.Group();
  /** Brightness of smoke and dust, set by the weather. */
  public ambient = 1;
  /** Camera shake asked for this frame; the camera reads and clears it. */
  public shake = 0;
  private n = 0;
  private p = new Float32Array(MAX * 3);
  private v = new Float32Array(MAX * 3);
  private life = new Float32Array(MAX);
  private max = new Float32Array(MAX);
  private size = new Float32Array(MAX * 2);
  private rgb = new Float32Array(MAX * 3);
  private look = new Float32Array(MAX * 4); // alpha, light, tile, fade in
  private move = new Float32Array(MAX * 4); // drag, gravity, stretch, spin
  private rot = new Float32Array(MAX);
  private aPos: THREE.InstancedBufferAttribute;
  private aVel: THREE.InstancedBufferAttribute;
  private aBox: THREE.InstancedBufferAttribute;
  private aCol: THREE.InstancedBufferAttribute;
  private sprites: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private marks: THREE.InstancedMesh;
  private mark = 0;
  private bits: THREE.InstancedMesh;
  private bit: { p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; w: THREE.Vector3; s: THREE.Vector3; t: number; ping: boolean }[] = [];
  private nextBit = 0;
  private warnings: Warnings;

  constructor(private ground: (x: number, z: number, y?: number) => number) {
    const map = atlas();
    this.warnings = new Warnings(ground);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const attr = (name: string, k: number) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * k), k);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    };
    this.aPos = attr('iPos', 4);
    this.aVel = attr('iVel', 4);
    this.aBox = attr('iBox', 4);
    this.aCol = attr('iCol', 4);
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uMap: { value: map }, uTall: { value: 700 } },
      vertexShader: /* glsl */ `
        attribute vec4 iPos, iVel, iBox, iCol;
        uniform float uTall;
        varying vec2 vUv; varying vec4 vCol; varying float vLight; varying vec3 vLine;
        void main() {
          vec4 c = viewMatrix * vec4( iPos.xyz, 1.0 );
          vec2 q = position.xy * iBox.xy;
          // Smoke right in front of the lens would fill the picture.
          float near = smoothstep( .35, 1.3, -c.z );
          vLine = vec3( 0.0 );
          if ( iVel.w > .5 ) {
            // Long sparks and lines lie along their flight, in depth too. Seen from behind they keep the size of a dot.
            vec3 d = ( viewMatrix * vec4( iVel.xyz, 0.0 ) ).xyz;
            d = dot( d, d ) > 1e-12 ? normalize( d ) : vec3( 0.0, 1.0, 0.0 );
            vec3 across = cross( normalize( c.xyz ), d );
            float l = length( across );
            across = l > 1e-3 ? across / l : vec3( 1.0, 0.0, 0.0 );
            vec2 along = d.xy - c.xy / min( c.z, -.1 ) * d.z;
            float m = length( along );
            c.xyz += d * q.y;
            float wide = iBox.x;
            if ( iBox.z > 9.5 ) {
              // Lines of light are drawn, not taken from the picture, and never get thinner than a pixel or so.
              vLine = vec3( position.x * 2.0, position.y + .5, 1.0 );
              wide = max( wide, 2.6 * max( -c.z, .3 ) / ( projectionMatrix[1][1] * uTall ) );
            }
            c.xyz += across * position.x * wide;
            c.xy += ( m > 1e-3 ? along / m : vec2( -across.y, across.x ) ) * position.y * iBox.x;
          } else {
            float s = sin( iPos.w ), k = cos( iPos.w );
            c.xy += vec2( q.x * k - q.y * s, q.x * s + q.y * k );
          }
          gl_Position = projectionMatrix * c;
          vec2 t = vec2( mod( iBox.z, 4.0 ), floor( iBox.z / 4.0 ) );
          vUv = ( t + vec2( position.x + .5, .5 - position.y ) * .97 + .015 ) * .25;
          vCol = iCol * near;
          vLight = iBox.w;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying vec4 vCol; varying float vLight; varying vec3 vLine; uniform sampler2D uMap;
        void main() {
          float a = vLine.z < .5 ? texture2D( uMap, vUv ).a
            : ( 1.0 - vLine.x * vLine.x ) * ( .25 + .75 * vLine.y );
          a *= vCol.a;
          gl_FragColor = vec4( vCol.rgb * a, a * ( 1.0 - vLight ) );
        }`
    });
    this.sprites = new THREE.Mesh(g, m);
    this.sprites.frustumCulled = false;
    this.sprites.renderOrder = 5;
    this.sprites.name = 'sparks';

    const dm = new THREE.MeshBasicMaterial({ map, color: '#171310', transparent: true, opacity: 0.88, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const dg = new THREE.PlaneGeometry(1, 1);
    dg.setAttribute('iTile', new THREE.InstancedBufferAttribute(new Float32Array(HOLES), 1));
    dm.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float iTile;')
        .replace('#include <uv_vertex>', 'vMapUv = ( vec2( mod( iTile, 4.0 ), floor( iTile / 4.0 ) ) + vec2( uv.x, 1.0 - uv.y ) * .97 + .015 ) * .25;');
    };
    this.marks = new THREE.InstancedMesh(dg, dm, HOLES);
    this.marks.count = 0;
    this.marks.frustumCulled = false;
    this.marks.renderOrder = 2;
    this.bits = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.2 }), BITS);
    this.bits.frustumCulled = false;
    this.bits.count = BITS;
    for (let i = 0; i < BITS; i++) {
      this.bits.setMatrixAt(i, mat.makeScale(0, 0, 0));
      this.bits.setColorAt(i, colour.set('#ffffff'));
      this.bit.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), s: new THREE.Vector3(), t: 0, ping: false });
    }
    this.group.add(this.sprites, this.marks, this.bits, this.warnings.group);
  }

  private add(x: number, y: number, z: number, vx: number, vy: number, vz: number, s: Spec): void {
    let i = this.n;
    if (i >= MAX) i = Math.floor(Math.random() * MAX);
    else this.n++;
    this.p.set([x, y, z], i * 3);
    this.v.set([vx, vy, vz], i * 3);
    this.life[i] = this.max[i] = s.life;
    this.size[i * 2] = s.size;
    this.size[i * 2 + 1] = s.grow ?? 0;
    colour.set(s.color).multiplyScalar((s.bright ?? 1) * (s.light ? 1 : this.ambient));
    this.rgb.set([colour.r, colour.g, colour.b], i * 3);
    this.look.set([s.alpha ?? 1, s.light ?? 0, s.tile, s.fadeIn ?? 0], i * 4);
    this.move.set([s.drag ?? 0, s.gravity ?? 0, s.stretch ?? 0, s.spin ?? 0], i * 4);
    this.rot[i] = Math.random() * 6.28;
  }

  /** Marks the ground where something is about to land. */
  public warn(at: THREE.Vector3, radius: number, seconds: number, color?: string): void {
    this.warnings.show(at, radius, seconds, color);
  }

  /** Lights the surroundings for a moment. The strongest light wins. */
  public blink(at: THREE.Vector3, color: THREE.ColorRepresentation, power: number, seconds: number): void {
    if (this.lit.power * Math.max(0, this.lit.left / this.lit.long) > power) return;
    Object.assign(this.lit, { power, left: seconds, long: seconds });
    this.lit.color.set(color);
    weatherUniforms.uBlinkAt.value.copy(at);
  }
  private lit = { power: 0, left: 0, long: 1, color: new THREE.Color() };

  public update(dt: number): void {
    this.warnings.update(dt);
    const b = this.lit;
    const k = b.left > 0 ? b.power * (b.left / b.long) ** 1.5 : 0;
    weatherUniforms.uBlinkCol.value.copy(b.color).multiplyScalar(k);
    b.left -= dt;
    const { p, v, life, max, size, look, move, rot, rgb } = this;
    for (let i = 0; i < this.n; ) {
      // Life 0: there for one picture, however long that picture takes.
      if (max[i] > 0 ? (life[i] -= dt) <= 0 : life[i]-- < 0) {
        // The last one takes the empty place.
        const e = --this.n;
        if (e !== i) {
          for (const [a, k] of [[p, 3], [v, 3], [life, 1], [max, 1], [size, 2], [look, 4], [move, 4], [rot, 1], [rgb, 3]] as [Float32Array, number][]) a.copyWithin(i * k, e * k, e * k + k);
        }
        continue;
      }
      const d = Math.exp(-move[i * 4] * dt);
      v[i * 3] *= d;
      v[i * 3 + 1] = v[i * 3 + 1] * d - move[i * 4 + 1] * dt;
      v[i * 3 + 2] *= d;
      p[i * 3] += v[i * 3] * dt;
      p[i * 3 + 1] += v[i * 3 + 1] * dt;
      p[i * 3 + 2] += v[i * 3 + 2] * dt;
      rot[i] += move[i * 4 + 3] * dt;
      i++;
    }
    const P = this.aPos.array as Float32Array;
    const V = this.aVel.array as Float32Array;
    const B = this.aBox.array as Float32Array;
    const C = this.aCol.array as Float32Array;
    for (let i = 0; i < this.n; i++) {
      const k = max[i] > 0 ? life[i] / max[i] : 1;
      const s = size[i * 2] + size[i * 2 + 1] * (1 - k);
      const st = move[i * 4 + 2];
      P[i * 4] = p[i * 3];
      P[i * 4 + 1] = p[i * 3 + 1];
      P[i * 4 + 2] = p[i * 3 + 2];
      P[i * 4 + 3] = rot[i];
      V[i * 4] = v[i * 3];
      V[i * 4 + 1] = v[i * 3 + 1];
      V[i * 4 + 2] = v[i * 3 + 2];
      V[i * 4 + 3] = st > 0 ? 1 : 0;
      B[i * 4] = s;
      B[i * 4 + 1] = st > 0 ? s * st : s;
      B[i * 4 + 2] = look[i * 4 + 2];
      B[i * 4 + 3] = look[i * 4 + 1];
      const fade = look[i * 4 + 3];
      const born = fade > 0 ? Math.min(1, (max[i] - life[i]) / fade) : 1;
      C[i * 4] = rgb[i * 3];
      C[i * 4 + 1] = rgb[i * 3 + 1];
      C[i * 4 + 2] = rgb[i * 3 + 2];
      C[i * 4 + 3] = look[i * 4] * born * (look[i * 4 + 1] > 0.5 ? k * (2 - k) : Math.min(1, k * 1.7));
    }
    this.sprites.geometry.instanceCount = this.n;
    this.sprites.material.uniforms.uTall.value = window.innerHeight;
    this.sprites.visible = this.n > 0;
    for (const a of [this.aPos, this.aVel, this.aBox, this.aCol]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * 4);
      a.needsUpdate = true;
    }
    let moved = false;
    this.bit.forEach((b, i) => {
      if (b.t <= 0) return;
      moved = true;
      b.t -= dt;
      b.v.y -= 14 * dt;
      b.p.addScaledVector(b.v, dt);
      const g = this.ground(b.p.x, b.p.z, b.p.y) + b.s.y * 0.5;
      if (b.p.y < g) {
        b.p.y = g;
        if (b.v.y < -0.6) b.v.y *= -0.34;
        else b.v.y = 0;
        b.v.x *= 0.62;
        b.v.z *= 0.62;
        b.w.multiplyScalar(0.55);
      }
      quat.setFromAxisAngle(t0.copy(b.w).normalize(), b.w.length() * dt);
      if (b.w.lengthSq() > 0.001) b.q.premultiply(quat);
      const s = Math.min(1, b.t / 0.4);
      this.bits.setMatrixAt(i, mat.compose(b.p, b.q, t1.copy(b.s).multiplyScalar(b.t > 0 ? s : 0)));
    });
    if (moved) this.bits.instanceMatrix.needsUpdate = true;
  }

  public chip(at: THREE.Vector3, vel: THREE.Vector3, sx: number, sy: number, sz: number, color: THREE.ColorRepresentation, life = 2.4): void {
    const i = this.nextBit;
    this.nextBit = (i + 1) % BITS;
    const b = this.bit[i];
    b.p.copy(at);
    b.v.copy(vel);
    b.s.set(sx, sy, sz);
    b.q.setFromEuler(new THREE.Euler(rnd(0, 6), rnd(0, 6), rnd(0, 6)));
    b.w.set(rnd(-14, 14), rnd(-14, 14), rnd(-14, 14));
    b.t = life;
    this.bits.setColorAt(i, colour.set(color));
    this.bits.instanceColor!.needsUpdate = true;
  }

  public hole(at: THREE.Vector3, normal: THREE.Vector3, size: number, tile: Tile = Tile.Hole): void {
    const i = this.mark;
    this.mark = (i + 1) % HOLES;
    this.marks.count = Math.max(this.marks.count, i + 1);
    quat.setFromUnitVectors(t0.set(0, 0, 1), normal).multiply(new THREE.Quaternion().setFromAxisAngle(t0.set(0, 0, 1), rnd(0, 6.28)));
    mat.compose(t1.copy(at).addScaledVector(normal, 0.012), quat, t2.set(size, size, size));
    this.marks.setMatrixAt(i, mat);
    this.marks.instanceMatrix.needsUpdate = true;
    const t = this.marks.geometry.getAttribute('iTile') as THREE.InstancedBufferAttribute;
    t.setX(i, tile);
    t.needsUpdate = true;
  }

  public clear(): void {
    this.warnings.clear();
    this.lit.left = 0;
    weatherUniforms.uBlinkCol.value.setRGB(0, 0, 0);
    this.n = 0;
    this.mark = 0;
    this.marks.count = 0;
    this.bit.forEach((b, i) => {
      b.t = 0;
      this.bits.setMatrixAt(i, mat.compose(t0.set(0, -50, 0), quat.identity(), t1.set(0, 0, 0)));
    });
    this.bits.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- recipes

  /** Where a bullet meets a wall or the ground. */
  public impact(at: THREE.Vector3, n: THREE.Vector3, kind: Surface, strong = 1): void {
    const metal = kind === Surface.Metal;
    const sparks = metal ? 9 : 4;
    for (let i = 0; i < sparks * strong; i++) {
      const s = rnd(2, metal ? 9 : 5);
      this.add(at.x, at.y, at.z, n.x * s * 0.7 + rnd(-1, 1) * s * 0.6, n.y * s * 0.7 + rnd(-0.4, 1) * s * 0.6, n.z * s * 0.7 + rnd(-1, 1) * s * 0.6, {
        life: rnd(0.12, 0.4), size: rnd(0.014, 0.026), color: '#ffb45a', bright: metal ? 5 : 3, light: 1, tile: Tile.Streak, stretch: 7, gravity: 9, drag: 1.5
      });
    }
    this.add(at.x + n.x * 0.05, at.y + n.y * 0.05, at.z + n.z * 0.05, 0, 0, 0, { life: 0.06, size: 0.3 * strong, color: '#ffd9a0', bright: metal ? 2.6 : 1.3, light: 1, tile: Tile.Flash });
    if (!metal) {
      for (let i = 0; i < 4 * strong; i++) {
        this.add(at.x, at.y, at.z, n.x * rnd(0.6, 2.4) + rnd(-0.5, 0.5), n.y * rnd(0.6, 2.4) + rnd(0, 0.8), n.z * rnd(0.6, 2.4) + rnd(-0.5, 0.5), {
          life: rnd(0.5, 1.1), size: rnd(0.12, 0.24), grow: rnd(0.4, 0.9), color: DUST[kind], bright: 0.75, alpha: 0.42, tile: i % 2 ? Tile.Puff : Tile.Puff2, drag: 3.4, spin: rnd(-1.5, 1.5)
        });
      }
      for (let i = 0; i < 2; i++) this.chip(at, t2.set(n.x * rnd(1, 3) + rnd(-1, 1), n.y * rnd(1, 3) + rnd(0.6, 2.4), n.z * rnd(1, 3) + rnd(-1, 1)), rnd(0.02, 0.05), rnd(0.02, 0.04), rnd(0.02, 0.05), DUST[kind], 1.4);
    }
    if (kind !== Surface.Ground) this.hole(at, n, metal ? 0.13 : 0.19);
    else this.hole(at, n, 0.16);
  }

  /** Bullets on machine shells. */
  public clang(at: THREE.Vector3, dir: THREE.Vector3, weak: boolean): void {
    for (let i = 0; i < (weak ? 14 : 8); i++) {
      const s = rnd(2, 8);
      this.add(at.x, at.y, at.z, -dir.x * s * 0.6 + rnd(-1, 1) * s * 0.7, -dir.y * s * 0.6 + rnd(-0.6, 1) * s * 0.7, -dir.z * s * 0.6 + rnd(-1, 1) * s * 0.7, {
        life: rnd(0.12, 0.42), size: rnd(0.016, 0.03), color: weak ? '#ff7a30' : '#ffd08a', bright: weak ? 7 : 5, light: 1, tile: Tile.Streak, stretch: 7, gravity: 9, drag: 1.4
      });
    }
    this.add(at.x - dir.x * 0.06, at.y - dir.y * 0.06, at.z - dir.z * 0.06, 0, 0, 0, { life: 0.08, size: weak ? 0.7 : 0.36, color: weak ? '#ff9a50' : '#ffe0b0', bright: weak ? 4 : 2.2, light: 1, tile: Tile.Flash });
    if (Math.random() < 0.4) this.chip(at, t2.set(-dir.x * 2 + rnd(-2, 2), rnd(1, 3), -dir.z * 2 + rnd(-2, 2)), rnd(0.03, 0.08), 0.015, rnd(0.03, 0.07), '#d9d4c8', 1.6);
  }

  /** Bullets on people: dust off the cloth and a little red. */
  public thud(at: THREE.Vector3, dir: THREE.Vector3, shield: boolean): void {
    if (shield) {
      this.add(at.x, at.y, at.z, 0, 0, 0, { life: 0.22, size: 0.25, grow: 0.7, color: '#6fd6ff', bright: 2.6, light: 1, tile: Tile.Ring });
      for (let i = 0; i < 6; i++) this.add(at.x, at.y, at.z, rnd(-3, 3) - dir.x * 2, rnd(-1, 3), rnd(-3, 3) - dir.z * 2, { life: rnd(0.15, 0.35), size: 0.02, color: '#8fe2ff', bright: 5, light: 1, tile: Tile.Streak, stretch: 6, gravity: 5 });
      return;
    }
    for (let i = 0; i < 5; i++) this.add(at.x, at.y, at.z, dir.x * rnd(0.4, 2) + rnd(-0.8, 0.8), rnd(-0.2, 1.2), dir.z * rnd(0.4, 2) + rnd(-0.8, 0.8), { life: rnd(0.25, 0.6), size: rnd(0.08, 0.16), grow: 0.35, color: i < 3 ? '#5e1410' : '#9a8c78', bright: 0.8, alpha: 0.55, tile: Tile.Puff, drag: 4, gravity: 2 });
  }

  public muzzle(at: THREE.Vector3, dir: THREE.Vector3, power: number, quiet: boolean, size = power): void {
    if (!quiet) {
      this.blink(at, '#ffa860', 4.2 * power, 0.07);
      this.add(at.x + dir.x * 0.1, at.y + dir.y * 0.1, at.z + dir.z * 0.1, 0, 0, 0, { life: 0.05, size: 0.42 * size, color: '#ffcf86', bright: 5, light: 1, tile: Tile.Flash });
      this.add(at.x + dir.x * 0.24, at.y + dir.y * 0.24, at.z + dir.z * 0.24, dir.x * 3, dir.y * 3, dir.z * 3, { life: 0.045, size: 0.13 * size, color: '#ffb35c', bright: 7, light: 1, tile: Tile.Flame, stretch: 3.4 });
      for (let i = 0; i < 3; i++) this.add(at.x, at.y, at.z, dir.x * rnd(5, 12) + rnd(-1.4, 1.4), dir.y * 8 + rnd(-1.4, 1.4), dir.z * rnd(5, 12) + rnd(-1.4, 1.4), { life: rnd(0.05, 0.13), size: 0.014, color: '#ffc070', bright: 6, light: 1, tile: Tile.Streak, stretch: 8 });
    }
    this.add(at.x + dir.x * 0.15, at.y + dir.y * 0.15, at.z + dir.z * 0.15, dir.x * 1.6 + rnd(-0.2, 0.2), dir.y * 1.6 + 0.35, dir.z * 1.6 + rnd(-0.2, 0.2), { life: rnd(0.3, 0.6), size: 0.07, grow: 0.4, color: '#c9c2b6', bright: 0.7, alpha: quiet ? 0.12 : 0.2, tile: Tile.Puff, drag: 3 });
  }

  /** A line of light that races from the gun to where the bullet lands, and the thin trail it leaves for a blink. */
  public tracer(from: THREE.Vector3, to: THREE.Vector3, color: THREE.ColorRepresentation, bright = 5): void {
    t0.subVectors(to, from);
    const d = t0.length();
    if (d < 2) return;
    t0.multiplyScalar(1 / d);
    // Its tail leaves the gun, its tip ends where the bullet does.
    const long = Math.min(4.8, d * 0.4);
    const speed = Math.max(170, d / 0.12);
    this.add(from.x + t0.x * long * 0.5, from.y + t0.y * long * 0.5, from.z + t0.z * long * 0.5, t0.x * speed, t0.y * speed, t0.z * speed, { life: (d - long) / speed, size: 0.024, color, bright, light: 1, tile: Tile.Beam, stretch: long / 0.024, alpha: 0.9 });
    const mid = d * 0.5 + 0.2;
    this.add(from.x + t0.x * mid, from.y + t0.y * mid, from.z + t0.z * mid, t0.x * 1e-3, t0.y * 1e-3, t0.z * 1e-3, { life: 0.09, size: 0.007, color, bright: bright * 0.7, light: 1, tile: Tile.Beam, stretch: (d - 0.4) / 0.007, alpha: 0.6 });
  }

  /** A thin beam for one frame: a sight laser, a locked-on eye. `life` 0 = exactly one picture, at full strength. */
  public line(from: THREE.Vector3, to: THREE.Vector3, color: THREE.ColorRepresentation, width = 0.02, bright = 2, alpha = 0.6, life = 0.02): void {
    t0.subVectors(to, from);
    const d = t0.length();
    if (d < 0.1) return;
    this.add((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2, t0.x * 1e-4, t0.y * 1e-4, t0.z * 1e-4, { life, size: width * 0.5, color, bright, light: 1, tile: Tile.Beam, stretch: (d * 1.04) / (width * 0.5), alpha });
  }

  public shell(at: THREE.Vector3, vel: THREE.Vector3, big: boolean): void {
    this.chip(at, vel, big ? 0.022 : 0.012, big ? 0.022 : 0.012, big ? 0.06 : 0.04, big ? '#a8402f' : '#d9a94e', 1.8);
  }

  public dust(at: THREE.Vector3, size: number, n = 3, color = '#a8936f'): void {
    for (let i = 0; i < n; i++) this.add(at.x + rnd(-0.1, 0.1) * size, at.y + 0.05, at.z + rnd(-0.1, 0.1) * size, rnd(-0.9, 0.9) * size, rnd(0.2, 0.7), rnd(-0.9, 0.9) * size, { life: rnd(0.5, 1.1), size: 0.2 * size, grow: 0.9 * size, color, bright: 0.72, alpha: 0.32, tile: i % 2 ? Tile.Puff : Tile.Puff2, drag: 2.6, spin: rnd(-1, 1) });
  }

  public smoke(at: THREE.Vector3, size: number, dark = 0.3, alpha = 0.34): void {
    this.add(at.x + rnd(-0.1, 0.1), at.y, at.z + rnd(-0.1, 0.1), rnd(-0.25, 0.25) + 0.25, rnd(0.8, 1.6), rnd(-0.25, 0.25), { life: rnd(1.2, 2.4), size: 0.28 * size, grow: 1.3 * size, color: '#7d7a76', bright: dark, alpha, tile: Math.random() < 0.5 ? Tile.Puff : Tile.Puff2, drag: 0.6, spin: rnd(-0.8, 0.8), fadeIn: 0.15 });
  }

  public spark(at: THREE.Vector3, n = 6, color = '#9fe4ff', speed = 4): void {
    for (let i = 0; i < n; i++) this.add(at.x, at.y, at.z, rnd(-speed, speed), rnd(-speed * 0.3, speed), rnd(-speed, speed), { life: rnd(0.12, 0.45), size: 0.02, color, bright: 6, light: 1, tile: Tile.Streak, stretch: 7, gravity: 9, drag: 1 });
  }

  public glow(at: THREE.Vector3, size: number, color: THREE.ColorRepresentation, bright = 1.5, life = 0.09): void {
    this.add(at.x, at.y, at.z, 0, 0, 0, { life, size, color, bright, light: 1, tile: Tile.Dot });
  }

  public star(at: THREE.Vector3, size: number, color: THREE.ColorRepresentation, life = 0.25): void {
    this.add(at.x, at.y, at.z, 0, 0, 0, { life, size, color, bright: 4, light: 1, tile: Tile.Star });
  }

  /** A shot that can be seen coming: drawn anew every frame while it flies. */
  public bolt(at: THREE.Vector3, vel: THREE.Vector3, color: THREE.ColorRepresentation, size: number): void {
    this.add(at.x, at.y, at.z, vel.x, vel.y, vel.z, { life: 0.034, size: size * 0.45, color, bright: 6, light: 1, tile: Tile.Beam, stretch: 30 });
    this.add(at.x, at.y, at.z, 0, 0, 0, { life: 0.034, size: size * 4, color, bright: 0.9, light: 1, tile: Tile.Dot });
  }

  public flame(at: THREE.Vector3, vel: THREE.Vector3, size: number): void {
    this.add(at.x, at.y, at.z, vel.x + rnd(-1, 1), vel.y + rnd(-0.6, 1), vel.z + rnd(-1, 1), { life: rnd(0.35, 0.6), size: size * 0.35, grow: size * 1.3, color: Math.random() < 0.5 ? '#ff8a2a' : '#ffb84a', bright: 2.6, alpha: 0.8, light: 0.9, tile: Tile.Flame, drag: 2.2, gravity: -2.4, spin: rnd(-4, 4) });
  }

  public ring(at: THREE.Vector3, size: number, color: THREE.ColorRepresentation, life = 0.35, bright = 1.6): void {
    this.add(at.x, at.y, at.z, 0, 0, 0, { life, size: size * 0.2, grow: size * 1.8, color, bright, light: 1, tile: Tile.Ring });
  }

  public explosion(at: THREE.Vector3, size: number): void {
    this.blink(t2.set(at.x, at.y + 0.4, at.z), '#ff9a50', 14 * Math.sqrt(size), 0.4);
    this.add(at.x, at.y, at.z, 0, 0, 0, { life: 0.12, size: 3.4 * size, color: '#ffd9a0', bright: 6, light: 1, tile: Tile.Flash });
    this.add(at.x, at.y, at.z, 0, 0, 0, { life: 0.28, size: 5 * size, color: '#ff9a4a', bright: 1.6, light: 1, tile: Tile.Dot });
    this.ring(at, 2.6 * size, '#ffcf9a', 0.32, 1.4);
    for (let i = 0; i < 12; i++) {
      const a = rnd(0, 6.28);
      const s = rnd(1, 4.5) * size;
      this.add(at.x, at.y, at.z, Math.cos(a) * s, rnd(0.4, 3.4) * size, Math.sin(a) * s, { life: rnd(0.3, 0.65), size: rnd(0.5, 1) * size, grow: 1.1 * size, color: i % 3 ? '#ff8a30' : '#ffc060', bright: 3, light: 0.85, alpha: 0.9, tile: Tile.Flame, drag: 3.6, spin: rnd(-3, 3) });
    }
    for (let i = 0; i < 12; i++) {
      const a = rnd(0, 6.28);
      const s = rnd(0.6, 3) * size;
      this.add(at.x, at.y + 0.2, at.z, Math.cos(a) * s, rnd(0.5, 2.6) * size, Math.sin(a) * s, { life: rnd(1.1, 2.6), size: rnd(0.5, 0.9) * size, grow: rnd(1.4, 2.6) * size, color: '#8a837a', bright: rnd(0.2, 0.5), alpha: 0.46, tile: i % 2 ? Tile.Puff : Tile.Puff2, drag: 2.1, gravity: -0.5, spin: rnd(-0.8, 0.8), fadeIn: 0.12 });
    }
    for (let i = 0; i < 26; i++) {
      const s = rnd(5, 17) * Math.sqrt(size);
      t0.set(rnd(-1, 1), rnd(-0.1, 1), rnd(-1, 1)).normalize().multiplyScalar(s);
      this.add(at.x, at.y, at.z, t0.x, t0.y, t0.z, { life: rnd(0.25, 0.9), size: rnd(0.025, 0.05), color: '#ffb050', bright: 7, light: 1, tile: Tile.Streak, stretch: 7, gravity: 11, drag: 1.3 });
    }
    for (let i = 0; i < 9; i++) this.chip(at, t2.set(rnd(-6, 6), rnd(2, 8), rnd(-6, 6)).multiplyScalar(Math.sqrt(size)), rnd(0.05, 0.18), rnd(0.03, 0.08), rnd(0.05, 0.16), i % 3 ? '#cfcabd' : '#3a3835', 3.2);
    const g = this.ground(at.x, at.z, at.y);
    if (at.y - g < 1.8 * size) this.hole(t1.set(at.x, g, at.z).clone(), new THREE.Vector3(0, 1, 0), 3.2 * size, Tile.Scorch);
  }

  /** Rain or snow around the camera; call it every frame. `wind`: metres to the side for each metre a drop falls. */
  public weather(kind: 'rain' | 'snow' | 'none', camera: THREE.Vector3, wind: THREE.Vector2, dt: number, covered = false): void {
    if (kind === 'none') return;
    if (kind === 'rain') {
      if (!this.rain) this.group.add((this.rain = new Rain()).group);
      this.rain.update(dt, camera, wind, covered);
      if (covered) return;
      // Drops burst on the ground.
      const n = Math.min(8, 300 * dt);
      for (let i = 0; i < n; i++) {
        const a = rnd(0, 6.283);
        const d = 1.5 + 11 * Math.sqrt(Math.random());
        const x = camera.x + Math.cos(a) * d;
        const z = camera.z + Math.sin(a) * d;
        this.add(x, this.ground(x, z) + 0.02, z, rnd(-0.3, 0.3), rnd(0.5, 1.1), rnd(-0.3, 0.3), { life: rnd(0.08, 0.16), size: 0.014, grow: 0.03, color: '#b9cad6', bright: 0.8, alpha: 0.5, light: 0.4, tile: Tile.Dot, gravity: 9 });
      }
      return;
    }
    if (covered) return;
    const n = Math.min(14, 150 * dt);
    for (let i = 0; i < n; i++) {
      const x = camera.x + rnd(-13, 13);
      const z = camera.z + rnd(-13, 13);
      const y = camera.y + rnd(1, 7);
      this.add(x, y, z, wind.x * 11 + rnd(-0.5, 0.5), rnd(-2.2, -1.1), wind.y * 11 + rnd(-0.5, 0.5), { life: 3, size: rnd(0.02, 0.05), color: '#ffffff', bright: 1, alpha: 0.85, tile: Tile.Dot });
    }
  }
  private rain: Rain | null = null;

  public dispose(): void {
    this.rain?.dispose();
    this.group.removeFromParent();
    this.sprites.geometry.dispose();
    this.sprites.material.dispose();
    this.marks.geometry.dispose();
    (this.marks.material as THREE.Material).dispose();
    this.bits.geometry.dispose();
    (this.bits.material as THREE.Material).dispose();
  }
}

