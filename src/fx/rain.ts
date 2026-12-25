import * as THREE from 'three';

/** Falling streaks, one picture that repeats on all sides. */
function streaks(): THREE.Texture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, size, size);
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 70; i++) {
    const x = Math.floor(Math.random() * size);
    const y = Math.random() * size;
    const long = 20 + Math.random() * 48;
    const light = 0.2 + Math.random() * 0.7;
    // Drawn twice, so that a streak cut off at the bottom goes on at the top.
    for (const top of [y, y - size]) {
      const q = g.createLinearGradient(0, top, 0, top + long);
      q.addColorStop(0, 'rgba(255,255,255,0)');
      q.addColorStop(0.7, `rgba(255,255,255,${light})`);
      q.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = q;
      g.fillRect(x, top, 1, long);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  // Smaller copies would wash the thin streaks out.
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  return t;
}

/** Metres: how far away, how tall, one picture's height, speed. And how often the picture goes around, and how bright it is. */
const LAYERS = [
  { far: 2.6, tall: 7, picture: 4.6, speed: 13, around: 7, light: 0.34, open: true },
  { far: 7, tall: 15, picture: 6.6, speed: 15, around: 11, light: 0.42, open: true },
  { far: 18, tall: 36, picture: 11, speed: 18, around: 15, light: 0.46, open: false }
];

/** Rain as three curtains around the camera: near, further off and far away. */
export class Rain {
  public readonly group = new THREE.Group();
  private layers: { mesh: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>; fallen: number }[];
  private map = streaks();
  private wind = new THREE.Vector2();
  private cover = 0;

  constructor() {
    const g = new THREE.CylinderGeometry(1, 1, 1, 36, 1, true);
    this.layers = LAYERS.map((l, i) => {
      const m = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.BackSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        blendSrcAlpha: THREE.OneFactor,
        blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
        uniforms: {
          uMap: { value: this.map },
          uSize: { value: new THREE.Vector4(l.far, l.tall, l.around, l.picture) },
          uFallen: { value: 0 },
          uWind: { value: this.wind },
          uLight: { value: l.light }
        },
        vertexShader: /* glsl */ `
          uniform vec4 uSize; uniform float uFallen; uniform vec2 uWind;
          varying vec2 vUv; varying float vY;
          void main() {
            vec3 p = position * uSize.xyx;
            // The wind leans the streaks, seen from every side as it blows.
            float lean = dot( uWind, vec2( position.z, -position.x ) );
            vUv = vec2( uv.x * uSize.z + p.y * lean * uSize.z / ( 6.2832 * uSize.x ), ( p.y + uFallen ) / uSize.w );
            vY = position.y * 2.0;
            gl_Position = projectionMatrix * modelViewMatrix * vec4( p, 1.0 );
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uMap; uniform float uLight; varying vec2 vUv; varying float vY;
          void main() {
            float a = texture2D( uMap, vUv ).r * uLight * ( 1.0 - vY * vY );
            gl_FragColor = vec4( vec3( .60, .70, .78 ) * a, a * .3 );
          }`
      });
      const mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false;
      mesh.renderOrder = 7 - i;
      mesh.name = 'rain';
      this.group.add(mesh);
      return { mesh, fallen: 0 };
    });
  }

  /** `covered`: something keeps the rain off the camera, so that it falls outside only. */
  public update(dt: number, at: THREE.Vector3, wind: THREE.Vector2, covered: boolean): void {
    this.group.position.copy(at);
    this.wind.copy(wind);
    this.cover += ((covered ? 1 : 0) - this.cover) * (1 - Math.exp(-9 * dt));
    this.layers.forEach((l, i) => {
      const s = LAYERS[i];
      l.fallen = (l.fallen + s.speed * dt) % s.picture;
      const u = l.mesh.material.uniforms;
      u.uFallen.value = l.fallen;
      u.uLight.value = s.light * (s.open ? 1 - this.cover : 1 - 0.4 * this.cover);
      l.mesh.visible = u.uLight.value > 0.01;
    });
  }

  public dispose(): void {
    this.group.removeFromParent();
    this.layers[0].mesh.geometry.dispose();
    for (const l of this.layers) l.mesh.material.dispose();
    this.map.dispose();
  }
}
