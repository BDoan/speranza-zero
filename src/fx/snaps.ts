import * as THREE from 'three';
import { faceOf, lettering } from '../entities/brush';

/** Holiday snaps: real photographs of whoever has just been hit, on paper, still wet. */

/** Paper, picture and writing in pixels of the canvas; the film itself is as fine as this. */
const PAPER = { w: 256, h: 312, rim: 17, size: 222 };
const FILM = 208;
/** How many hang in the air at the most; each has a film of its own. */
const MOST = 3;
/** Seconds: until one sees what is on it, until it has had enough, and until it is gone. How high it is, as a share of the picture. */
const TIME = { comes: 0.18, shows: 0.75, stays: 2.3, falls: 0.7 };
export const TALL = 0.25;
export const WIDE = (TALL * PAPER.w) / PAPER.h;

const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }';
const FRAGMENT = /* glsl */ `
  varying vec2 vUv; uniform sampler2D uPaper, uFilm; uniform vec4 uWindow; uniform float uShows, uLight;
  void main() {
    vec4 p = texture2D( uPaper, vUv );
    vec3 c = p.rgb * 1.35;
    vec2 w = ( vUv - uWindow.xy ) / uWindow.zw;
    vec2 e = fwidth( w );
    vec2 q = smoothstep( vec2( 0.0 ), e, w ) * smoothstep( vec2( 0.0 ), e, 1.0 - w );
    if ( q.x * q.y > 0.0 ) {
      // A cheap lens: the corners stay dark, and the colours are a little too warm.
      vec3 f = texture2D( uFilm, w ).rgb * uLight;
      f = f / ( 1.0 + .35 * f );
      f *= vec3( 1.08, 1.0, .88 ) * ( 1.0 - .55 * pow( length( w - .5 ) * 1.35, 3.0 ) );
      f += vec3( .035, .024, .02 );
      // First it is grey, then there is somebody.
      c = mix( c, mix( vec3( .34, .33, .28 ), f, smoothstep( 0.0, 1.0, uShows * 1.3 - .3 * ( 1.0 - w.y ) ) ), q.x * q.y );
    }
    gl_FragColor = vec4( c, p.a );
    if ( p.a < .5 ) discard;
  }`;

interface Snap {
  film: THREE.WebGLRenderTarget;
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  /** Above whom it hangs. */
  over: (out: THREE.Vector3) => THREE.Vector3;
  at: THREE.Vector3;
  age: number;
  tilt: number;
}

const back = new THREE.Quaternion();
const lean = new THREE.Quaternion();
const turn = new THREE.Euler(0, 0, 0, 'YXZ');
const p0 = new THREE.Vector3();
const p1 = new THREE.Vector3();
const AHEAD = new THREE.Vector3(0, 0, 1);

/** The empty paper with something written under the picture. */
function paper(words: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = PAPER.w;
  c.height = PAPER.h;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f7f2e4';
  g.beginPath();
  g.roundRect(1, 1, PAPER.w - 2, PAPER.h - 2, 7);
  g.fill();
  g.strokeStyle = '#cfc6b0';
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = '#27304a';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const lines = words.split('|');
  const high = lines.length > 1 ? 31 : 42;
  g.font = faceOf('marker').replace('100px', `${high}px`);
  g.translate(PAPER.w / 2, PAPER.rim + PAPER.size + (PAPER.h - PAPER.rim - PAPER.size) / 2);
  g.rotate(-0.03);
  lines.forEach((l, i) => g.fillText(l, 0, (i - (lines.length - 1) / 2) * high * 0.86, PAPER.w - 22));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export class Snaps {
  private all: Snap[] = [];
  private free: Snap[] = [];
  private papers = new Map<string, THREE.Texture>();
  private camera = new THREE.PerspectiveCamera(36, 1, 0.12, 220);
  private gone = false;

  constructor(
    private scene: THREE.Object3D,
    private photo: (camera: THREE.Camera, film: THREE.WebGLRenderTarget) => void
  ) {}

  /** What may be written on one: written now, while there is time. */
  public learn(words: readonly string[]): void {
    void lettering().then(() => {
      if (!this.gone) for (const w of words) if (!this.papers.has(w)) this.papers.set(w, paper(w));
    });
  }

  private make(): Snap {
    const film = new THREE.WebGLRenderTarget(FILM, FILM, { type: THREE.HalfFloatType, format: THREE.RGBAFormat });
    const paint = new THREE.ShaderMaterial({
      uniforms: {
        uPaper: { value: null },
        uFilm: { value: film.texture },
        uWindow: { value: new THREE.Vector4(PAPER.rim / PAPER.w, 1 - (PAPER.rim + PAPER.size) / PAPER.h, PAPER.size / PAPER.w, PAPER.size / PAPER.h) },
        uShows: { value: 0 },
        uLight: { value: 1 }
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(PAPER.w / PAPER.h, 1), paint);
    mesh.renderOrder = 49;
    mesh.frustumCulled = false;
    mesh.visible = false;
    this.scene.add(mesh);
    return { film, mesh, over: (o) => o, at: new THREE.Vector3(), age: 0, tilt: 0 };
  }

  /** Click: from `from`, of what is at `look`. It hangs above `over` from now on. `light`: how much brighter than it is there. */
  public take(from: THREE.Vector3, look: THREE.Vector3, tilt: number, words: string, light: number, over: (out: THREE.Vector3) => THREE.Vector3): void {
    const s = this.free.pop() ?? (this.all.length < MOST ? this.make() : this.all.shift()!);
    // Nobody wants the others in the picture.
    const shown = this.all.map((x) => x.mesh.visible);
    for (const x of this.all) x.mesh.visible = false;
    s.mesh.visible = false;
    const { camera } = this;
    camera.position.copy(from);
    camera.up.set(Math.sin(tilt) * 0.5, 1, 0).normalize();
    camera.lookAt(look);
    camera.updateMatrixWorld();
    this.photo(camera, s.film);
    this.all.forEach((x, i) => (x.mesh.visible = shown[i]));
    s.mesh.material.uniforms.uPaper.value = this.papers.get(words) ?? this.papers.values().next().value ?? null;
    s.mesh.material.uniforms.uLight.value = light;
    Object.assign(s, { over, age: 0, tilt: -tilt * 0.6 });
    over(s.at);
    this.all.push(s);
  }

  /** `eye`, `yaw`, `pitch`: the camera. `wide`: half the height of the picture, one metre away from it. */
  public update(dt: number, eye: THREE.Vector3, yaw: number, pitch: number, wide: number): void {
    if (!this.all.length) return;
    back.setFromEuler(turn.set(pitch, yaw, 0));
    const { comes, shows, stays, falls } = TIME;
    for (let i = this.all.length - 1; i >= 0; i--) {
      const s = this.all[i];
      s.age += dt;
      const off = Math.max(0, s.age - stays);
      if (off > falls) {
        s.mesh.visible = false;
        this.free.push(...this.all.splice(i, 1));
        continue;
      }
      // It moves out of the way of what somebody says, but not at once.
      if (!off) s.at.lerp(s.over(p1), 1 - Math.exp(-14 * dt));
      const all = 2 * Math.max(1.2, eye.distanceTo(s.at)) * wide;
      const k = Math.min(1, s.age / comes);
      const pops = 1 + 2.9 * (k - 1) ** 3 + 1.9 * (k - 1) ** 2;
      // It is shaken until there is something on it, hangs there, and swings down like a leaf.
      const shake = s.age < shows ? 0.16 * Math.sin(s.age * 34) * (1 - s.age / shows) : 0;
      const swing = Math.sin(off * 9);
      p0.set(all * (0.1 * swing * Math.min(1, off * 4)), all * (TALL * 0.5 - off * off * 1.1), 0).applyQuaternion(back);
      const { mesh } = s;
      mesh.position.copy(s.at).add(p0);
      mesh.quaternion.copy(back).multiply(lean.setFromAxisAngle(AHEAD, s.tilt + shake + 0.5 * swing * Math.min(1, off * 3)));
      mesh.scale.setScalar(all * TALL * Math.max(0.02, pops) * Math.min(1, (falls - off) / 0.25));
      mesh.visible = true;
      mesh.material.uniforms.uShows.value = Math.min(1, Math.max(0, (s.age - 0.12) / shows));
    }
  }

  public sample(at: THREE.Vector3): void {
    this.papers.set('', paper(''));
    this.take(at.clone().add(new THREE.Vector3(1, 1, 1)), at, 0, '', 1, (o) => o.copy(at));
    this.all[0].mesh.position.copy(at);
    this.all[0].mesh.visible = true;
  }

  public dispose(): void {
    this.gone = true;
    for (const s of [...this.all, ...this.free]) {
      this.scene.remove(s.mesh);
      s.film.dispose();
      s.mesh.geometry.dispose();
      s.mesh.material.dispose();
    }
    this.papers.forEach((t) => t.dispose());
    this.all.length = this.free.length = 0;
  }
}
