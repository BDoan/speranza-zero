import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Household things that fly about: what furniture is full of. */
export type Household = 'feather' | 'sheet' | 'shard' | 'ball' | 'sock' | 'shorts' | 'duck' | 'roll' | 'pan' | 'key' | 'book' | 'box' | 'note';
/** What a storm takes away from a circus. */
export type Stray = 'umbrella' | 'balloon' | 'string' | 'beachball' | 'chair' | 'shirt' | 'unicycle' | 'wheel' | 'shoe' | 'glove' | 'hat' | 'sandwich' | 'tent';
export type Thing = Household | Stray;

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

/** Round and hollow, like an umbrella or a tent: from the middle outwards, in stripes. `sag`: how far the edge hangs back between two ribs. */
function dome(ribs: number, profile: Points, colors: string[], sag = 0): THREE.BufferGeometry[] {
  const at: number[][] = colors.map(() => []);
  const point = (out: number[], r: number, y: number, turn: number): void => void out.push(Math.sin(turn) * r, y, Math.cos(turn) * r);
  const step = (Math.PI * 2) / ribs;
  for (let i = 0; i < ribs; i++) {
    const out = at[i % colors.length];
    for (let j = 0; j + 1 < profile.length; j++) {
      const [r0, y0] = profile[j];
      const [r1, y1] = profile[j + 1];
      const inner = 1 - sag * (j / (profile.length - 1));
      const outer = 1 - sag * ((j + 1) / (profile.length - 1));
      // Two halves, with the cloth pulled in between the ribs.
      for (const h of [0, 1]) {
        const [a, b] = h ? [step * (i + 0.5), step * (i + 1)] : [step * i, step * (i + 0.5)];
        const [ia, ib, oa, ob] = h ? [inner, 1, outer, 1] : [1, inner, 1, outer];
        point(out, r0 * ia, y0, a);
        point(out, r1 * oa, y1, a);
        point(out, r1 * ob, y1, b);
        point(out, r0 * ia, y0, a);
        point(out, r1 * ob, y1, b);
        point(out, r0 * ib, y0, b);
      }
    }
  }
  return at.map((list, i) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3));
    g.computeVertexNormals();
    return paint(g, colors[i]);
  });
}

/** A stick from one place to another. */
function stick(from: [number, number, number], to: [number, number, number], thick: number, color: string): THREE.BufferGeometry {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const g = new THREE.CylinderGeometry(thick, thick, a.distanceTo(b), 5, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
  const m = a.lerp(b, 0.5);
  return paint(g.translate(m.x, m.y, m.z), color);
}

/** A slice of something, from one height to another. */
const slab = (points: Points, from: number, to: number, color: string): THREE.BufferGeometry =>
  paint(new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, z))), { depth: to - from, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, from, 0), color);

const RED = '#d8262c';
const CREAM = '#fff1d6';
const YELLOW = '#f7c531';
const BLUE = '#2b62c4';

export const SHAPES: Record<Thing, () => THREE.BufferGeometry> = {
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
  },
  // ------------------------------------------------ out of the circus
  umbrella: () => join(
    ...dome(8, [[0, 0.24], [0.24, 0.205], [0.46, 0.11], [0.64, -0.06]], [RED, CREAM], 0.1),
    stick([0, 0.31, 0], [0, -0.52, 0], 0.011, '#3a2c22'),
    paint(new THREE.TorusGeometry(0.045, 0.014, 5, 9, Math.PI).rotateX(Math.PI).translate(0.045, -0.52, 0), '#8a4a1f')
  ),
  balloon: () => {
    const g = new THREE.SphereGeometry(0.17, 12, 9).scale(1, 1.18, 1);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const low = Math.max(0, -p.getY(i) / 0.2);
      p.setXYZ(i, p.getX(i) * (1 - 0.32 * low * low), p.getY(i) * (1 + 0.1 * low), p.getZ(i) * (1 - 0.32 * low * low));
    }
    g.computeVertexNormals();
    return join(paint(g, '#ffffff', true), paint(new THREE.ConeGeometry(0.024, 0.036, 6).translate(0, -0.225, 0), '#ffffff', true));
  },
  /** One metre of it, from the middle of nowhere along x. */
  string: () => paint(new THREE.BoxGeometry(1, 0.012, 0.012).translate(0.5, 0, 0), '#ffffff', true),
  beachball: () => {
    const g = new THREE.SphereGeometry(0.27, 18, 10).toNonIndexed();
    const out = paint(g, '#ffffff');
    const p = out.getAttribute('position');
    const color = out.getAttribute('color');
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i += 3) {
      const x = p.getX(i) + p.getX(i + 1) + p.getX(i + 2);
      const y = p.getY(i) + p.getY(i + 1) + p.getY(i + 2);
      const z = p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2);
      const slice = Math.floor(((Math.atan2(z, x) / Math.PI + 1) * 3) % 6);
      c.set(Math.abs(y) > 0.74 ? '#ffffff' : [RED, '#ffffff', YELLOW, '#ffffff', BLUE, '#ffffff'][slice]);
      for (let k = 0; k < 3; k++) c.toArray(color.array, (i + k) * 3);
    }
    return out;
  },
  /** For the front row. */
  chair: () => {
    const legs: THREE.BufferGeometry[] = [];
    for (const x of [-0.25, 0.25]) legs.push(stick([x, -0.42, -0.26], [x, 0.03, 0.24], 0.017, '#a8713a'), stick([x, -0.42, 0.26], [x, 0.5, -0.3], 0.017, '#a8713a'));
    const cloth = (i: number): THREE.BufferGeometry[] => {
      const x = -0.2 + i * 0.1;
      const color = i % 2 ? CREAM : RED;
      return [
        paint(new THREE.PlaneGeometry(0.1, 0.46).rotateX(-Math.PI / 2 + 0.1).translate(x, 0.0, 0.0), color),
        paint(new THREE.PlaneGeometry(0.1, 0.42).rotateX(-0.24).translate(x, 0.27, -0.25), color)
      ];
    };
    return join(...legs, stick([-0.25, 0.5, -0.3], [0.25, 0.5, -0.3], 0.017, '#a8713a'), stick([-0.25, 0.03, 0.24], [0.25, 0.03, 0.24], 0.017, '#a8713a'), ...[0, 1, 2, 3, 4].flatMap(cloth));
  },
  /** Hangs down from a line at z = 0, like everything out of the laundry of the strong man. */
  shirt: () => {
    const stripe = (y: number): THREE.BufferGeometry[] => sides([[-0.17, y], [0.17, y], [0.17, y + 0.045], [-0.17, y + 0.045]], '#ffffff', true);
    return crease(join(paint(flat([[-0.17, 0], [-0.07, 0], [0, -0.05], [0.07, 0], [0.17, 0], [0.31, -0.15], [0.24, -0.22], [0.17, -0.16], [0.17, -0.48], [-0.17, -0.48], [-0.17, -0.16], [-0.24, -0.22], [-0.31, -0.15]]), '#fbf7ec'), ...[-0.16, -0.26, -0.36, -0.46].flatMap(stripe)), 0.016, 0.06);
  },
  /** All of it but the wheel. Its foot is at the bottom of the wheel, and it rides towards +z. */
  unicycle: () => join(
    stick([-0.055, 0.25, 0], [-0.055, 0.56, 0], 0.014, '#e8ecef'),
    stick([0.055, 0.25, 0], [0.055, 0.56, 0], 0.014, '#e8ecef'),
    stick([-0.06, 0.56, 0], [0.06, 0.56, 0], 0.016, '#e8ecef'),
    stick([0, 0.56, 0], [0, 0.8, 0], 0.017, '#e8ecef'),
    paint(new THREE.SphereGeometry(0.1, 8, 5).scale(0.75, 0.38, 1.5).translate(0, 0.82, 0.01), RED)
  ),
  /** Turns round x. */
  wheel: () => {
    const spokes = [0, 1, 2].map((i) => paint(new THREE.BoxGeometry(0.008, 0.46, 0.008).rotateX((i * Math.PI) / 3), '#e8ecef'));
    return join(
      paint(new THREE.TorusGeometry(0.232, 0.02, 5, 18).rotateY(Math.PI / 2), '#24262a'),
      paint(new THREE.TorusGeometry(0.208, 0.008, 4, 18).rotateY(Math.PI / 2), YELLOW),
      ...spokes,
      stick([-0.09, 0, 0], [-0.09, 0.1, 0], 0.01, '#c9ced2'),
      stick([0.09, 0, 0], [0.09, -0.1, 0], 0.01, '#c9ced2'),
      stick([-0.09, 0, 0], [0.09, 0, 0], 0.013, '#c9ced2')
    );
  },
  /** Size fifty-eight. The toe points to +z. */
  shoe: () => join(
    paint(new THREE.SphereGeometry(0.1, 9, 6).scale(0.62, 0.55, 1.15).translate(0, 0.045, 0.1), RED),
    paint(new THREE.SphereGeometry(0.09, 9, 6).scale(0.95, 0.72, 0.9).translate(0, 0.052, 0.235), YELLOW),
    paint(new THREE.CylinderGeometry(0.05, 0.056, 0.085, 8).translate(0, 0.09, 0.03), RED),
    paint(new THREE.CylinderGeometry(0.056, 0.056, 0.03, 8, 1, true).translate(0, 0.135, 0.03), CREAM),
    paint(new THREE.BoxGeometry(0.1, 0.02, 0.33).translate(0, 0.004, 0.13), '#2a211c')
  ),
  /** Fingers up. */
  glove: () => join(
    paint(new THREE.SphereGeometry(0.05, 8, 6).scale(1, 1.1, 0.55), '#ffffff'),
    ...[-0.034, 0, 0.034].map((x) => paint(new THREE.SphereGeometry(0.019, 6, 5).scale(1, 2.2, 0.9).rotateZ(-x * 7).translate(x * 1.35, 0.075, 0), '#ffffff')),
    paint(new THREE.SphereGeometry(0.019, 6, 5).scale(1, 1.9, 0.9).rotateZ(0.95).translate(-0.062, 0.02, 0), '#ffffff'),
    paint(new THREE.CylinderGeometry(0.04, 0.046, 0.03, 8).translate(0, -0.056, 0), YELLOW)
  ),
  /** The ringmaster has another one. It stands on its brim. */
  hat: () => {
    const brim = new THREE.RingGeometry(0.1, 0.185, 16, 1).rotateX(-Math.PI / 2);
    const p = brim.getAttribute('position');
    for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i), p.getZ(i)) > 0.15) p.setY(i, 0.12 * Math.abs(p.getX(i)));
    brim.computeVertexNormals();
    return join(
      paint(brim, '#7a2c96'),
      paint(new THREE.CylinderGeometry(0.122, 0.102, 0.21, 16, 1, true).translate(0, 0.105, 0), '#7a2c96'),
      paint(new THREE.CircleGeometry(0.122, 16).rotateX(-Math.PI / 2).translate(0, 0.21, 0), '#8d3aab'),
      paint(new THREE.CylinderGeometry(0.111, 0.106, 0.045, 16, 1, true).translate(0, 0.028, 0), YELLOW)
    );
  },
  /** The one everybody talks about. */
  sandwich: () => {
    const cut = (k: number): Points => ([[-0.1, -0.1], [0.15, -0.1], [-0.1, 0.15]] as Points).map(([x, z]) => [x * k, z * k]);
    const leaf: Points = [];
    const corners = cut(1.16);
    corners.forEach(([x, z], i) => {
      const [x1, z1] = corners[(i + 1) % 3];
      for (let k = 0; k < 6; k++) {
        const out = k % 2 ? 0.93 : 1.05;
        leaf.push([(x + ((x1 - x) * k) / 6) * out, (z + ((z1 - z) * k) / 6) * out]);
      }
    });
    const tomato = (x: number, z: number): THREE.BufferGeometry => paint(new THREE.CylinderGeometry(0.052, 0.052, 0.014, 10).translate(x, 0.005, z), '#e2261f');
    return join(
      slab(cut(1.03), -0.052, -0.02, '#b87430'),
      slab(cut(0.98), -0.054, -0.018, '#f3d9a2'),
      slab(leaf, -0.017, -0.004, '#6cc22e'),
      tomato(-0.062, 0.05), tomato(0.06, 0.066), tomato(-0.05, -0.07),
      slab(cut(1.1), 0.012, 0.02, '#ffc21f'),
      slab(cut(1.03), 0.022, 0.054, '#b87430'),
      slab(cut(0.98), 0.02, 0.056, '#f3d9a2'),
      stick([-0.02, 0.05, 0.02], [-0.02, 0.15, 0.02], 0.004, '#e9d9b0'),
      paint(new THREE.SphereGeometry(0.02, 7, 5).translate(-0.02, 0.1, 0.02), '#7a9a2c')
    );
  },
  /** The whole of it. Seats four hundred. */
  tent: () => join(
    ...dome(14, [[0.12, 4.5], [0.9, 3.5], [2.4, 2.5], [4.6, 1.75], [4.8, 1.45]], [RED, CREAM], 0.05),
    ...dome(14, [[4.6, 1.75], [4.75, 0.7], [4.9, -0.3]], [CREAM, RED], 0.03),
    stick([0, 4.4, 0], [0, 5.7, 0], 0.05, '#8a6a3c'),
    paint(flat([[0, 0], [1.3, -0.3], [0, -0.6]]).rotateX(Math.PI / 2).translate(0, 5.65, 0), YELLOW),
    ...[0.4, 1.7, 2.9, 4.1, 5.4].map((a) => stick([Math.sin(a) * 4.7, 1.6, Math.cos(a) * 4.7], [Math.sin(a) * 6.4, -1.9, Math.cos(a) * 6.4], 0.03, '#d9c9a0'))
  )
};
