import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { entityShading, newEntityLight } from '../world/materials';

/** Household things that fly about: what furniture is full of. */
export type Thing = 'feather' | 'sheet' | 'shard' | 'ball' | 'sock' | 'shorts' | 'duck' | 'roll' | 'pan' | 'key' | 'book' | 'box' | 'note';

/** How a thing comes down. */
interface Fall {
  /** At most so many of them at a time. */
  most: number;
  /** Metres a second it gains each second, and how much the air holds it. What gains little and is held a lot, sails. */
  gravity: number;
  drag: number;
  /** It swings from side to side on its way down, so many metres a second. */
  sails?: number;
  /** How much of its speed is left when it hops; without it, it stays where it lands. */
  hops?: number;
  /** It rolls on and does not go through walls. */
  rolls?: boolean;
  /** It lands on its feet. */
  stands?: boolean;
  /** It turns its face to the eye and never lands. */
  faces?: boolean;
  /** Its middle is so high over the floor when it lies there, and it lies so many seconds. */
  lies: number;
  stays: number;
}

const FALL: Record<Thing, Fall> = {
  feather: { most: 110, gravity: 2.5, drag: 4.2, sails: 0.75, lies: 0.012, stays: 5 },
  sheet: { most: 56, gravity: 3, drag: 2.7, sails: 1, lies: 0.014, stays: 8 },
  shard: { most: 90, gravity: 12, drag: 0.4, hops: 0.24, lies: 0.008, stays: 4 },
  ball: { most: 26, gravity: 12, drag: 0.1, hops: 0.55, rolls: true, lies: 0.045, stays: 9 },
  sock: { most: 26, gravity: 8, drag: 1.3, lies: 0.012, stays: 11 },
  shorts: { most: 14, gravity: 5.5, drag: 2, sails: 0.4, lies: 0.016, stays: 13 },
  duck: { most: 4, gravity: 11, drag: 0.2, hops: 0.6, rolls: true, stands: true, lies: 0.062, stays: 14 },
  roll: { most: 5, gravity: 11, drag: 0.4, hops: 0.4, rolls: true, lies: 0.055, stays: 12 },
  pan: { most: 12, gravity: 13, drag: 0.2, hops: 0.34, rolls: true, stands: true, lies: 0.02, stays: 8 },
  key: { most: 22, gravity: 13, drag: 0.3, hops: 0.3, lies: 0.01, stays: 8 },
  book: { most: 22, gravity: 10, drag: 0.7, hops: 0.12, stands: true, lies: 0.02, stays: 8 },
  box: { most: 60, gravity: 12, drag: 0.4, hops: 0.32, lies: 0.012, stays: 6 },
  note: { most: 30, gravity: -0.5, drag: 1.3, faces: true, lies: 0, stays: 0 }
};
const KINDS = Object.keys(FALL) as Thing[];

// ---------------------------------------------------------------- shapes

type Points = [number, number][];

/** Gives a shape its colour. `dye`: the colour of the single thing covers this part. */
function paint(g: THREE.BufferGeometry, color: string, dye = false): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  out.deleteAttribute('uv');
  const c = new THREE.Color(color);
  const n = out.getAttribute('position').count;
  const color3 = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(color3, i * 3);
  out.setAttribute('color', new THREE.BufferAttribute(color3, 3));
  out.setAttribute('aDye', new THREE.BufferAttribute(new Float32Array(n).fill(dye ? 1 : 0), 1));
  return out;
}

const join = (...parts: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(parts)!;

/** A flat piece that lies on the floor, seen from above. */
const flat = (points: Points, y = 0): THREE.BufferGeometry => new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, z)))).rotateX(-Math.PI / 2).translate(0, y, 0);

/** The same pattern on both sides of something flat. */
const sides = (points: Points, color: string, dye = false): THREE.BufferGeometry[] => [paint(flat(points, 0.004), color, dye), paint(flat(points, -0.004), color, dye)];

/** Cloth and paper are never quite flat. */
function crease(g: THREE.BufferGeometry, deep: number, long: number): THREE.BufferGeometry {
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + deep * Math.sin(p.getX(i) / long + p.getZ(i) / (long * 1.7)));
  g.computeVertexNormals();
  return g;
}

const SHAPES: Record<Thing, () => THREE.BufferGeometry> = {
  /** Also a leaf, if it is green. */
  feather: () => {
    const n = 5;
    const at: number[] = [];
    const color: number[] = [];
    const point = (i: number, side: number): void => {
      const t = i / n;
      const wide = 0.026 * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.9)) ** 0.6;
      at.push((t - 0.5) * 0.16, 0.03 * Math.cos((t - 0.35) * 2.6) - 0.02 + Math.abs(side) * wide * 0.45, side * wide);
      const c = side ? 1 : 0.7;
      color.push(c, c, c);
    };
    for (let i = 0; i < n; i++) {
      for (const s of [-1, 1]) {
        point(i, 0);
        point(i + 1, 0);
        point(i + 1, s);
        point(i, 0);
        point(i + 1, s);
        point(i, s);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    g.setAttribute('aDye', new THREE.Float32BufferAttribute(new Array(at.length / 3).fill(1), 1));
    g.computeVertexNormals();
    return g;
  },
  /** A letter. Nobody will ever know what it said. */
  sheet: () => {
    const lines = [0.1, 0.055, 0.03, 0.005, -0.02, -0.045].map((z, i) => paint(new THREE.PlaneGeometry(i ? 0.14 - (i % 3) * 0.03 : 0.08, 0.009).rotateX(-Math.PI / 2).translate(i ? -((i % 3) * 0.015) : 0, 0.003, -z), i ? '#6d6a70' : '#a8323a'));
    return crease(join(paint(new THREE.PlaneGeometry(0.21, 0.29, 3, 3).rotateX(-Math.PI / 2), '#ffffff', true), ...lines), 0.016, 0.045);
  },
  shard: () => paint(crease(flat([[-0.036, -0.022], [0.02, -0.03], [0.05, 0.012], [-0.014, 0.032]]), 0.006, 0.02).toNonIndexed(), '#ffffff', true),
  /** For billiards; in red and green they are apples. */
  ball: () => {
    const g = paint(new THREE.IcosahedronGeometry(0.045, 1), '#ffffff', true);
    const p = g.getAttribute('position');
    const dye = g.getAttribute('aDye');
    for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) > 0.041) dye.setX(i, 0);
    return g;
  },
  sock: () => {
    const leg = (y: number): Points => [[-0.038, y], [0.038, y], [0.038, y + 0.014], [-0.038, y + 0.014]];
    return crease(
      join(
        paint(flat([[-0.036, 0.13], [0.036, 0.13], [0.04, 0.0], [0.1, -0.035], [0.118, -0.066], [0.1, -0.094], [0.0, -0.094], [-0.04, -0.055]]), '#f4efe4'),
        ...sides(leg(0.107), '#ffffff', true),
        ...sides(leg(0.082), '#ffffff', true),
        ...sides([[0.082, -0.024], [0.1, -0.035], [0.118, -0.066], [0.1, -0.094], [0.074, -0.094]], '#ffffff', true),
        ...sides([[-0.039, -0.02], [0.002, -0.055], [0.0, -0.094], [-0.04, -0.055]], '#ffffff', true)
      ),
      0.012,
      0.035
    );
  },
  /** With hearts, as worn by every guest who left in a hurry. */
  shorts: () => {
    const heart = (x: number, y: number): THREE.BufferGeometry[] => sides(([[0, -0.024], [0.023, 0.004], [0.013, 0.02], [0, 0.009], [-0.013, 0.02], [-0.023, 0.004]] as Points).map(([a, b]) => [a + x, b + y]), '#e0203c');
    return crease(
      join(
        paint(flat([[-0.15, 0.13], [0.15, 0.13], [0.185, -0.12], [0.026, -0.13], [0, -0.02], [-0.026, -0.13], [-0.185, -0.12]]), '#ffffff', true),
        ...sides([[-0.152, 0.104], [0.152, 0.104], [0.15, 0.13], [-0.15, 0.13]], '#d8324a'),
        ...heart(-0.095, 0.058), ...heart(0.02, 0.05), ...heart(0.115, 0.03), ...heart(-0.11, -0.05), ...heart(0.1, -0.06)
      ),
      0.018,
      0.05
    );
  },
  duck: () => {
    const body = new THREE.IcosahedronGeometry(0.066, 1).scale(1.2, 0.84, 0.92);
    const p = body.getAttribute('position');
    // The tail turns up.
    for (let i = 0; i < p.count; i++) if (p.getX(i) < -0.05) p.setY(i, p.getY(i) + 0.035);
    body.computeVertexNormals();
    const eye = (z: number): THREE.BufferGeometry => paint(new THREE.OctahedronGeometry(0.0075).translate(0.068, 0.088, z), '#141414');
    return join(
      paint(body, '#ffd21e'),
      paint(new THREE.IcosahedronGeometry(0.043, 1).translate(0.04, 0.076, 0), '#ffd21e'),
      paint(new THREE.ConeGeometry(0.02, 0.036, 6).scale(1, 1, 0.9).rotateZ(-Math.PI / 2).scale(1, 0.55, 1).translate(0.096, 0.07, 0), '#f07a18'),
      eye(0.024),
      eye(-0.024)
    );
  },
  /** Toilet paper, on the run. */
  roll: () => {
    const tail = new THREE.PlaneGeometry(0.1, 0.62, 1, 9).rotateX(-Math.PI / 2);
    const p = tail.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const t = p.getZ(i) / 0.62 + 0.5;
      p.setXYZ(i, p.getX(i), 0.055 + 0.045 * Math.sin(t * 11) * t - 0.02 * t, t * 0.62);
    }
    tail.computeVertexNormals();
    const cap = (x: number): THREE.BufferGeometry => paint(new THREE.RingGeometry(0.02, 0.055, 12).rotateY(Math.PI / 2).translate(x, 0, 0), '#e9e6de');
    return join(
      paint(new THREE.CylinderGeometry(0.055, 0.055, 0.1, 12, 1, true).rotateZ(Math.PI / 2), '#ffffff'),
      paint(new THREE.CylinderGeometry(0.02, 0.02, 0.1, 8, 1, true).rotateZ(Math.PI / 2), '#9a7a55'),
      cap(0.05),
      cap(-0.05),
      paint(tail, '#fbfaf6')
    );
  },
  pan: () => join(
    paint(new THREE.CylinderGeometry(0.14, 0.11, 0.05, 14, 1, true).translate(0, 0.012, 0), '#ffffff', true),
    paint(new THREE.CircleGeometry(0.11, 14).rotateX(-Math.PI / 2).translate(0, -0.012, 0), '#8a8a8a', true),
    paint(new THREE.BoxGeometry(0.2, 0.014, 0.028).rotateZ(0.12).translate(0.235, 0.03, 0), '#2a2624')
  ),
  /** On a tag with the number of a room that has no door any more. */
  key: () => join(
    paint(new THREE.RingGeometry(0.014, 0.026, 10).rotateX(-Math.PI / 2).translate(-0.05, 0, 0), '#e0b04a'),
    paint(flat([[-0.026, -0.005], [0.06, -0.005], [0.06, -0.022], [0.049, -0.022], [0.049, -0.008], [0.04, -0.008], [0.04, -0.018], [0.03, -0.018], [0.03, 0.005], [-0.026, 0.005]]), '#e0b04a'),
    paint(flat([[-0.07, 0.0], [-0.09, 0.03], [-0.125, 0.034], [-0.15, 0.0], [-0.125, -0.034], [-0.09, -0.03]], -0.002), '#ffffff', true),
    ...sides([[-0.1, 0.012], [-0.1, -0.012], [-0.125, -0.012], [-0.125, 0.012]], '#fff2d0')
  ),
  /** Open, face up. */
  book: () => {
    const half = (s: number): THREE.BufferGeometry[] => [
      paint(new THREE.BoxGeometry(0.155, 0.008, 0.22).rotateZ(s * 0.24).translate(s * 0.077, 0.014, 0), '#ffffff', true),
      paint(new THREE.BoxGeometry(0.142, 0.016, 0.2).rotateZ(s * 0.24).translate(s * 0.073, 0.026, 0), '#f3ead2')
    ];
    return join(...half(1), ...half(-1));
  },
  box: () => paint(new THREE.BoxGeometry(1, 1, 1), '#ffffff', true),
  note: () => {
    const head = new THREE.Shape().absellipse(0, 0, 0.21, 0.155, 0, Math.PI * 2, false, 0.35);
    const stem = new THREE.Shape().moveTo(0.145, 0.03).lineTo(0.2, 0.03).lineTo(0.2, 0.86).lineTo(0.145, 0.86);
    const flag = new THREE.Shape().moveTo(0.145, 0.86).bezierCurveTo(0.22, 0.66, 0.5, 0.62, 0.38, 0.26).bezierCurveTo(0.42, 0.48, 0.26, 0.52, 0.145, 0.6);
    return paint(new THREE.ShapeGeometry([head, stem, flag], 7), '#ffffff', true);
  }
};

/** Kept between raids, see sprites.ts. */
const shapes = new Map<Thing, THREE.BufferGeometry>();
let look: THREE.MeshStandardMaterial | null = null;

function shape(kind: Thing): THREE.BufferGeometry {
  let g = shapes.get(kind);
  if (!g) shapes.set(kind, (g = SHAPES[kind]()));
  return g.clone();
}

/** Lit like people and machines, but each thing by the light of the place it flies through. */
function material(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ name: 'stuff', roughness: 0.6, metalness: 0, vertexColors: true, side: THREE.DoubleSide });
  const light = newEntityLight();
  m.onBeforeCompile = (s) => {
    entityShading(s, light);
    s.fragmentShader = s.fragmentShader.replace('uniform vec3 uAmb, uGlow, uFlash;', 'varying vec3 uAmb, uGlow; uniform vec3 uFlash;');
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aDye; attribute vec3 iAmb, iGlow; varying vec3 uAmb, uGlow;')
      .replace('#include <color_vertex>', 'vColor.xyz = color.xyz * mix( vec3( 1.0 ), instanceColor.xyz, aDye );\n uAmb = iAmb; uGlow = iGlow;')
      .replace('modelMatrix * vec4( transformed, 1.0 )', 'modelMatrix * instanceMatrix * vec4( transformed, 1.0 )');
  };
  return m;
}

// ---------------------------------------------------------------- flight

interface One {
  kind: Thing;
  p: THREE.Vector3;
  v: THREE.Vector3;
  q: THREE.Quaternion;
  /** Radians a second. */
  w: THREE.Vector3;
  size: THREE.Vector3;
  color: THREE.Color;
  amb: THREE.Color;
  glow: THREE.Color;
  age: number;
  /** When it is gone. */
  end: number;
  lies: boolean;
  hops: number;
  /** Where it is in its swing, and how fast it swings. */
  phase: number;
  beat: number;
}

interface Pile {
  mesh: THREE.InstancedMesh;
  amb: THREE.InstancedBufferAttribute;
  glow: THREE.InstancedBufferAttribute;
  list: One[];
}

export interface Toss {
  size?: number | THREE.Vector3;
  color?: THREE.ColorRepresentation;
  /** Seconds until it shrinks away, if it does not land. */
  life?: number;
}

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
const UP = new THREE.Vector3(0, 1, 0);
const v0 = new THREE.Vector3();
const v1 = new THREE.Vector3();
const q0 = new THREE.Quaternion();
const e0 = new THREE.Euler(0, 0, 0, 'YXZ');
const m0 = new THREE.Matrix4();

export interface Room {
  ground(x: number, z: number, y: number): number;
  /** How far one can see from a place in a direction, up to so many metres. */
  sight(from: THREE.Vector3, dir: THREE.Vector3, max: number): number;
  /** Light of the sky and of lamps. */
  light(at: THREE.Vector3, amb: THREE.Color, glow: THREE.Color): void;
}

/** Everything that has flown out of something and is on its way to the floor, or lies there for a while. */
export class Stuff {
  public readonly group = new THREE.Group();
  /** Something hard has touched the floor or a wall, so fast. */
  public onHop: ((kind: Thing, at: THREE.Vector3, speed: number, times: number) => void) | null = null;
  private piles = {} as Record<Thing, Pile>;

  constructor(private room: Room) {
    look ??= material();
    for (const kind of KINDS) {
      const n = FALL[kind].most;
      const g = shape(kind);
      const numbers = (): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
      const amb = numbers();
      const glow = numbers();
      g.setAttribute('iAmb', amb);
      g.setAttribute('iGlow', glow);
      const mesh = new THREE.InstancedMesh(g, look, n);
      mesh.name = `stuff_${kind}`;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, new THREE.Color());
      mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      // One of them is always there, with nothing to draw: so the shader is ready before the first shot.
      mesh.visible = kind === 'box';
      this.group.add(mesh);
      this.piles[kind] = { mesh, amb, glow, list: [] };
    }
  }

  public toss(kind: Thing, at: THREE.Vector3, vel: THREE.Vector3, { size = 1, color = '#ffffff', life = 9 }: Toss = {}): void {
    const { list } = this.piles[kind];
    const f = FALL[kind];
    const one: One = list.length >= f.most ? list.shift()! : { kind, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), size: new THREE.Vector3(), color: new THREE.Color(), amb: new THREE.Color(), glow: new THREE.Color(), age: 0, end: 0, lies: false, hops: 0, phase: 0, beat: 0 };
    one.p.copy(at);
    one.v.copy(vel);
    one.q.setFromEuler(e0.set(rnd(0, 6.28), rnd(0, 6.28), rnd(0, 6.28)));
    one.w.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(f.stands ? 9 : 14);
    if (typeof size === 'number') one.size.setScalar(size);
    else one.size.copy(size);
    // No two are alike.
    if (kind === 'shard') one.size.multiply(v0.set(rnd(0.5, 1.5), 1, rnd(0.35, 1.1)));
    one.color.set(color);
    one.age = one.hops = 0;
    one.end = life;
    one.lies = false;
    one.phase = rnd(0, 6.28);
    one.beat = rnd(3.2, 5.2);
    this.lit(one);
    list.push(one);
  }

  private lit(o: One): void {
    this.room.light(o.p, o.amb, o.glow);
    // Glass catches some light everywhere, and music is not from this world.
    if (o.kind === 'shard') o.amb.addScalar(0.3);
    else if (o.kind === 'note') {
      o.amb.setScalar(0.42);
      o.glow.setScalar(0.3);
    }
  }

  public update(dt: number, eye: THREE.Vector3): void {
    for (const kind of KINDS) {
      const { mesh, amb, glow, list } = this.piles[kind];
      if (!list.length) {
        if (mesh.count) {
          mesh.count = 0;
          mesh.visible = kind === 'box';
        }
        continue;
      }
      let moved = mesh.count !== list.length;
      for (let i = list.length - 1; i >= 0; i--) {
        const o = list[i];
        o.age += dt;
        if (o.age < o.end && (o.lies || this.move(o, dt, eye))) continue;
        moved = true;
        if (o.age >= o.end) list.splice(i, 1);
      }
      for (const o of list) if (!o.lies || o.end - o.age < 0.5) moved = true;
      mesh.count = list.length;
      mesh.visible = kind === 'box' || list.length > 0;
      if (!moved) continue;
      list.forEach((o, i) => {
        // Pops out, and shrinks away in the end.
        const k = Math.min(1, 0.35 + o.age * 9, (o.end - o.age) / 0.45);
        mesh.setMatrixAt(i, m0.compose(o.p, o.q, v0.copy(o.size).multiplyScalar(Math.max(0.001, k))));
        mesh.setColorAt(i, o.color);
        amb.setXYZ(i, o.amb.r, o.amb.g, o.amb.b);
        glow.setXYZ(i, o.glow.r, o.glow.g, o.glow.b);
      });
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = amb.needsUpdate = glow.needsUpdate = true;
    }
  }

  /** One step of the way. False: it has come to rest. */
  private move(o: One, dt: number, eye: THREE.Vector3): boolean {
    const f = FALL[o.kind];
    const { p, v, q } = o;
    v.multiplyScalar(Math.exp(-f.drag * dt));
    v.y -= f.gravity * dt;
    if (f.rolls) this.bounce(o, dt);
    p.addScaledVector(v, dt);
    if (Math.floor(o.age * 3) !== Math.floor((o.age - dt) * 3)) this.lit(o);
    if (f.faces) {
      q.setFromEuler(e0.set(0, Math.atan2(eye.x - p.x, eye.z - p.z), 0.35 * Math.sin(o.phase + o.beat * o.age)));
      return true;
    }
    const swing = o.phase + o.beat * o.age;
    if (f.sails) {
      // Like a leaf: it slides to one side, stops, and slides back.
      const s = f.sails * Math.min(1, o.age * 2.5) * Math.cos(swing) * dt;
      p.x += Math.cos(o.phase * 3) * s;
      p.z += Math.sin(o.phase * 3) * s;
      const wild = Math.min(1, v.length() / 3);
      q.setFromEuler(e0.set(0.55 * Math.sin(swing) + wild * o.phase, o.phase * 3 + o.age * (0.8 + 5 * wild), 0.35 * Math.cos(swing * 0.7) + wild * 2 * Math.sin(swing)));
    } else {
      const w = o.w.length();
      if (w > 0.03) q.premultiply(q0.setFromAxisAngle(v1.copy(o.w).divideScalar(w), w * dt));
    }
    const floor = this.room.ground(p.x, p.z, p.y) + f.lies * (o.kind === 'box' ? 1 : o.size.y);
    if (p.y > floor) return true;
    p.y = floor;
    const fast = -v.y;
    if (f.hops && (fast > 0.9 || (f.rolls && !f.stands && Math.hypot(v.x, v.z) > 0.12))) {
      if (fast > 0.9) {
        this.onHop?.(o.kind, p, fast, ++o.hops);
        v.y = fast * f.hops;
        v.x *= 0.7;
        v.z *= 0.7;
        o.w.multiplyScalar(0.7);
        // A duck always lands the right way up, sooner or later.
        if (f.stands) q.slerp(this.upright(o, q0), 0.6);
      } else {
        v.y = 0;
        const slow = Math.exp(-0.9 * dt);
        v.x *= slow;
        v.z *= slow;
        o.w.set(v.z, 0, -v.x).divideScalar(f.lies);
      }
      return true;
    }
    o.lies = true;
    o.end = Math.min(o.end + 30, o.age + f.stays * rnd(0.7, 1.2));
    p.y += rnd(0, 0.004);
    if (!f.rolls || f.stands) q.copy(this.upright(o, q0));
    this.lit(o);
    return false;
  }

  /** Lying flat, or standing on its feet. */
  private upright(o: One, out: THREE.Quaternion): THREE.Quaternion {
    return out.setFromAxisAngle(UP, o.phase * 5);
  }

  /** What rolls comes back from walls. */
  private bounce(o: One, dt: number): void {
    const fast = Math.hypot(o.v.x, o.v.z);
    if (fast < 0.4) return;
    v1.set(o.v.x / fast, 0, o.v.z / fast);
    const far = fast * dt + 0.09;
    if (this.room.sight(v0.set(o.p.x, o.p.y + 0.03, o.p.z), v1, far) >= far) return;
    if (fast > 1.2) this.onHop?.(o.kind, o.p, fast, ++o.hops);
    const turn = Math.atan2(o.v.z, o.v.x) + Math.PI + rnd(-0.9, 0.9);
    o.v.x = Math.cos(turn) * fast * 0.5;
    o.v.z = Math.sin(turn) * fast * 0.5;
  }

  public clear(): void {
    for (const kind of KINDS) this.piles[kind].list.length = 0;
  }

  public dispose(): void {
    this.group.removeFromParent();
    for (const kind of KINDS) {
      this.piles[kind].mesh.geometry.dispose();
      this.piles[kind].mesh.dispose();
    }
  }
}
