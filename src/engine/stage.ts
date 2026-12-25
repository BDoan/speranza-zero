import * as THREE from 'three';
import type { Wave } from '../fx/effects';
import { fault } from '../systems/faults';

export type Detail = 'low' | 'medium' | 'high';

interface Level {
  /** Most device pixels per CSS pixel. */
  dpr: number;
  samples: number;
  shadow: number;
  grass: number;
}

export const DETAIL: Record<Detail, Level> = {
  low: { dpr: 1.15, samples: 0, shadow: 1024, grass: 0.35 },
  medium: { dpr: 1.5, samples: 4, shadow: 2048, grass: 0.7 },
  high: { dpr: 2, samples: 4, shadow: 2048, grass: 1 }
};

const FULL = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`;

const spot = new THREE.Vector3();

/** Filmic curve by Stephen Hill (ACES fit). */
export const FILM = /* glsl */ `
        vec3 film( vec3 c ) {
          const mat3 A = mat3( .59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777 );
          const mat3 B = mat3( 1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602 );
          c = A * c;
          c = ( c * ( c + .0245786 ) - .000090537 ) / ( c * ( .983729 * c + .4329510 ) + .238081 );
          return clamp( B * c, 0.0, 1.0 );
        }`;

/** A small picture inside the big one. */
export interface Inset {
  /** Draws it, before the big one is drawn. `wide` and `tall`: the dots of the whole screen. */
  take(r: THREE.WebGLRenderer, scene: THREE.Scene, wide: number, tall: number): void;
  /** Lays it over the finished screen. */
  put(r: THREE.WebGLRenderer): void;
}

/** Draws the scene into a bright-light picture, adds glow and grades it like film. */
export class Stage {
  public readonly renderer: THREE.WebGLRenderer;
  /** 0..1: how badly the player was just hurt, and how close they are to going down. */
  public hurt = 0;
  public faint = 0;
  public frost = 0;
  public fade = 0;
  public exposure = 1;
  /** How far the eyes have got used to a dark room: 1 outdoors, more inside. */
  public eyes = 1;
  /** 0..1: blown out by a blast, and colours that come apart towards the edges. */
  public flash = 0;
  public punch = 0;
  /** Waves of pressure that bend the picture. */
  public waves: readonly Wave[] = [];
  public inset: Inset | null = null;
  /** Shrinks the picture when the phone cannot keep up. */
  public scale = 1;
  public detail: Detail = 'high';
  private main!: THREE.WebGLRenderTarget;
  private downs: THREE.WebGLRenderTarget[] = [];
  private ups: THREE.WebGLRenderTarget[] = [];
  private quad: THREE.Mesh;
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private down: THREE.ShaderMaterial;
  private up: THREE.ShaderMaterial;
  private grade: THREE.ShaderMaterial;
  private w = 0;
  private h = 0;
  private slow = 0;
  private quick = 0;
  private wait = 3;
  /** Smooth seconds before a richer picture is tried. Grows when that did not last. */
  private patience = 12;
  /** Seconds since the picture last became richer by itself. */
  private raised = Infinity;
  private mean = 1 / 60;
  /** The picture became simpler or richer by itself. */
  public onDetail: ((d: Detail) => void) | null = null;

  constructor(parent: HTMLElement) {
    const r = new THREE.WebGLRenderer({ antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
    r.debug.onShaderError = (gl, program, vertex, fragment) => {
      const name = /#define SHADER_NAME (.+)/.exec(gl.getShaderSource(fragment) ?? '')?.[1] ?? '';
      const said = [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vertex), gl.getShaderInfoLog(fragment)].filter(Boolean).join(' | ');
      console.error('Shader', name, said);
      fault(`Shader ${name}: ${said}`);
    };
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.autoClear = true;
    r.info.autoReset = false;
    r.domElement.className = 'game-canvas';
    parent.appendChild(r.domElement);
    this.renderer = r;

    const opts = { depthTest: false, depthWrite: false, vertexShader: FULL };
    this.down = new THREE.ShaderMaterial({
      ...opts,
      uniforms: { uMap: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 0 } },
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform sampler2D uMap; uniform vec2 uTexel; uniform float uFirst;
        vec3 s( float x, float y ) { return min( texture2D( uMap, vUv + vec2( x, y ) * uTexel ).rgb, vec3( 60.0 ) ); }
        void main() {
          vec3 a = s( -1., -1. ), b = s( 1., -1. ), c = s( -1., 1. ), d = s( 1., 1. );
          vec3 e = s( 0., 0. ), f = s( -2., 0. ), g = s( 2., 0. ), h = s( 0., -2. ), i = s( 0., 2. );
          vec3 o = ( a + b + c + d ) * .155 + e * .14 + ( f + g + h + i ) * .06;
          if ( uFirst > .5 ) {
            // One very bright dot must not flicker.
            float l = max( o.r, max( o.g, o.b ) );
            o *= smoothstep( .75, 2.6, l ) / ( 1.0 + l * .045 );
          }
          gl_FragColor = vec4( o, 1.0 );
        }`
    });
    this.up = new THREE.ShaderMaterial({
      ...opts,
      uniforms: { uMap: { value: null }, uBase: { value: null }, uTexel: { value: new THREE.Vector2() }, uMix: { value: 0.7 } },
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform sampler2D uMap, uBase; uniform vec2 uTexel; uniform float uMix;
        void main() {
          vec3 o = texture2D( uMap, vUv ).rgb * .25;
          for ( int i = 0; i < 4; i ++ ) {
            float a = float( i ) * 1.5708;
            o += texture2D( uMap, vUv + vec2( cos( a ), sin( a ) ) * uTexel ).rgb * .125;
            o += texture2D( uMap, vUv + vec2( cos( a + .7854 ), sin( a + .7854 ) ) * uTexel * 1.414 ).rgb * .0625;
          }
          gl_FragColor = vec4( texture2D( uBase, vUv ).rgb + o * uMix, 1.0 );
        }`
    });
    this.grade = new THREE.ShaderMaterial({
      ...opts,
      uniforms: {
        uMap: { value: null },
        uGlow: { value: null },
        uExposure: { value: 1 },
        uTime: { value: 0 },
        uHurt: { value: 0 },
        uFaint: { value: 0 },
        uFrost: { value: 0 },
        uFade: { value: 0 },
        uAspect: { value: 1 },
        uFlash: { value: 0 },
        uPunch: { value: 0 },
        uWave: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }
      },
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform sampler2D uMap, uGlow; uniform float uExposure, uTime, uHurt, uFaint, uFrost, uFade, uAspect, uFlash, uPunch;
        uniform vec4 uWave[ 3 ];
        float h12( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * .1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
        ${FILM}
        void main() {
          vec2 p = vUv - .5;
          float r2 = dot( p, p );
          // Pressure waves: where, how wide by now, how strong. The strongest come first.
          vec2 at = vUv;
          vec2 split = p * uPunch * .022;
          for ( int i = 0; i < 3; i ++ ) {
            vec4 w = uWave[ i ];
            if ( w.w < .0005 ) break;
            vec2 d = ( vUv - w.xy ) * vec2( uAspect, 1.0 );
            float r = length( d );
            float q = ( r - w.z ) / ( .03 + w.z * .24 );
            vec2 push = d / max( r, 1e-3 ) / vec2( uAspect, 1.0 ) * exp( - q * q ) * w.w;
            at -= push;
            split += push * .35;
          }
          vec3 c;
          if ( dot( split, split ) > 1e-7 ) c = vec3( texture2D( uMap, at - split ).r, texture2D( uMap, at ).g, texture2D( uMap, at + split ).b );
          else c = texture2D( uMap, at ).rgb;
          vec3 g = texture2D( uGlow, at ).rgb;
          c += g * ( .11 + .10 * uFlash );
          c *= uExposure * ( 1.0 + 1.1 * uFlash );
          c += vec3( .34, .25, .15 ) * uFlash * uFlash;
          float edge = smoothstep( .16, .62, r2 * 1.25 );
          c *= 1.0 - .34 * edge;
          c = film( c );
          // Cool shadows, warm lights.
          float l = dot( c, vec3( .2126, .7152, .0722 ) );
          c = mix( vec3( l ), c, 1.10 - uFaint * .75 );
          c += vec3( -.010, .002, .016 ) * ( 1.0 - smoothstep( 0.0, .45, l ) );
          c *= mix( vec3( 1.0 ), vec3( 1.035, 1.0, .955 ), smoothstep( .25, .9, l ) );
          // Pain from the edges, frost creeping in.
          float rim = smoothstep( .10, .52, r2 + .05 * sin( vUv.x * 21.0 + sin( vUv.y * 17.0 ) * 2.0 ) * .4 );
          c = mix( c, vec3( .42, .02, .01 ) * ( .25 + l ), rim * clamp( uHurt + uFaint * ( .35 + .15 * sin( uTime * 5.0 ) ), 0.0, .92 ) );
          float ice = smoothstep( .22, .60, r2 * 1.1 + ( h12( floor( vUv * vec2( 90.0 * uAspect, 90.0 ) ) ) - .5 ) * .07 );
          c = mix( c, vec3( .80, .90, .98 ), ice * uFrost * .8 );
          c = pow( max( c, 0.0 ), vec3( 1.0 / 2.2 ) );
          c += ( h12( gl_FragCoord.xy + fract( uTime ) * 61.0 ) - .5 ) * .020;
          c *= 1.0 - uFade;
          gl_FragColor = vec4( c, 1.0 );
        }`
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.grade);
    this.quad.frustumCulled = false;
    this.resize();
  }

  public setDetail(d: Detail): void {
    this.detail = d;
    this.scale = 1;
    this.w = 0;
    this.resize();
  }

  public resize(): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const L = DETAIL[this.detail];
    const ratio = Math.min(window.devicePixelRatio || 1, L.dpr) * this.scale;
    const pw = Math.max(2, Math.round(w * ratio));
    const ph = Math.max(2, Math.round(h * ratio));
    if (pw === this.w && ph === this.h) return;
    this.w = pw;
    this.h = ph;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h);
    this.main?.dispose();
    [...this.downs, ...this.ups].forEach((t) => t.dispose());
    const make = (a: number, b: number, samples = 0, depth = false) =>
      new THREE.WebGLRenderTarget(Math.max(1, a), Math.max(1, b), { type: THREE.HalfFloatType, format: THREE.RGBAFormat, samples, depthBuffer: depth, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.main = make(pw, ph, L.samples, true);
    this.downs = [];
    this.ups = [];
    let a = pw >> 1;
    let b = ph >> 1;
    for (let i = 0; i < 5; i++) {
      this.downs.push(make(a, b));
      if (i < 4) this.ups.push(make(a, b));
      a >>= 1;
      b >>= 1;
    }
  }

  private pass(mat: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void {
    this.quad.material = mat;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.quad, this.flat);
  }

  /** One look at the scene through another camera, onto a film of its own. The shadows stay as they were. */
  public photograph(scene: THREE.Object3D, camera: THREE.Camera, film: THREE.WebGLRenderTarget): void {
    const r = this.renderer;
    const { autoUpdate } = r.shadowMap;
    r.shadowMap.autoUpdate = false;
    r.setRenderTarget(film);
    r.render(scene, camera);
    r.setRenderTarget(null);
    r.shadowMap.autoUpdate = autoUpdate;
  }

  public render(scene: THREE.Scene, camera: THREE.Camera, time: number): void {
    const r = this.renderer;
    r.info.reset();
    this.inset?.take(r, scene, this.w, this.h);
    r.setRenderTarget(this.main);
    r.render(scene, camera);
    let src: THREE.WebGLRenderTarget = this.main;
    this.downs.forEach((t, i) => {
      this.down.uniforms.uMap.value = src.texture;
      this.down.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
      this.down.uniforms.uFirst.value = i === 0 ? 1 : 0;
      this.pass(this.down, t);
      src = t;
    });
    for (let i = this.ups.length - 1; i >= 0; i--) {
      this.up.uniforms.uMap.value = src.texture;
      this.up.uniforms.uBase.value = this.downs[i].texture;
      this.up.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
      this.up.uniforms.uMix.value = 0.85;
      this.pass(this.up, this.ups[i]);
      src = this.ups[i];
    }
    const g = this.grade.uniforms;
    g.uMap.value = this.main.texture;
    g.uGlow.value = src.texture;
    g.uExposure.value = this.exposure * this.eyes;
    g.uTime.value = time % 100;
    g.uHurt.value = this.hurt;
    g.uFaint.value = this.faint;
    g.uFrost.value = this.frost;
    g.uFade.value = this.fade;
    g.uAspect.value = this.w / this.h;
    g.uFlash.value = this.flash;
    g.uPunch.value = this.punch;
    this.bend(g.uWave.value, camera);
    this.pass(this.grade, null);
    this.inset?.put(r);
  }

  /** Finds the pressure waves in the picture: middle, radius as a share of its height, how far they push. */
  private bend(out: THREE.Vector4[], camera: THREE.Camera): void {
    let n = 0;
    const tall = camera.projectionMatrix.elements[5] / 2;
    for (const w of this.waves) {
      const far = spot.copy(w.at).applyMatrix4(camera.matrixWorldInverse).z * -1;
      if (n >= 3 || far < 0.4) continue;
      spot.applyMatrix4(camera.projectionMatrix);
      const k = w.age / w.long;
      const radius = (w.reach * (1 - (1 - k) ** 2) * tall) / far;
      // Never farther than the wave is thick, or the picture would fold over itself.
      const push = Math.min(0.055 * w.power * (1 - k) ** 1.3 * Math.min(1, w.reach / far) * Math.min(1, k * 8), 0.02 + radius * 0.16);
      out[n++].set(spot.x * 0.5 + 0.5, spot.y * 0.5 + 0.5, radius, push);
    }
    while (n < 3) out[n++].w = 0;
  }

  /**
   * Keeps the game smooth on its own: first with fewer dots, then with simpler shadows and less grass. When
   * there has been time to spare for a while it goes back up. `goal` is how long a frame may take.
   */
  public pace(dt: number, goal: number): void {
    if (dt > 0.25) return;
    this.wait -= dt;
    this.raised += dt;
    this.slow = this.slow * 0.97 + (dt > goal ? 0.03 : 0);
    this.quick = dt <= goal ? this.quick + dt : Math.max(0, this.quick - dt * 6);
    this.mean += (dt - this.mean) * 0.06;
    if (this.wait > 0) return;
    const order: Detail[] = ['low', 'medium', 'high'];
    const at = order.indexOf(this.detail);
    if (this.slow > 0.4) {
      if (this.raised < 20) this.patience = Math.min(240, this.patience * 2.5);
      this.raised = Infinity;
      if (this.scale > 0.71) this.setScale(Math.max(0.7, this.scale - (this.mean > goal * 1.4 ? 0.2 : 0.1)));
      else if (at > 0) this.change(order[at - 1], 1);
      else if (this.scale > 0.56) this.setScale(this.scale - 0.1);
      this.wait = 2;
      this.slow = this.quick = 0;
    } else if (this.quick > this.patience) {
      if (this.scale < 1) this.setScale(this.scale + 0.1);
      else if (at < 2) this.change(order[at + 1], 0.8);
      else return;
      this.raised = 0;
      this.wait = 4;
      this.quick = 0;
    }
  }

  private setScale(k: number): void {
    this.scale = Math.max(0.5, Math.min(1, Math.round(k * 10) / 10));
    this.resize();
  }

  private change(d: Detail, scale: number): void {
    this.setDetail(d);
    this.setScale(scale);
    this.onDetail?.(d);
  }

  /** The size of the picture in dots. */
  public get size(): string {
    return `${this.w}×${this.h}`;
  }

  public dispose(): void {
    this.main.dispose();
    [...this.downs, ...this.ups].forEach((t) => t.dispose());
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
