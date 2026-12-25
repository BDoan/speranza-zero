import * as THREE from 'three';

/** Circles on the ground that show where a blow will land, filling up until it does. */
export class Warnings {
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
