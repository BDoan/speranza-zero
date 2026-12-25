import * as THREE from 'three';
import type { Rival } from '../ai/rival';
import type { Meeting } from './hud';
import { FILM, Inset } from './stage';

/** Only what is on this layer gets into the picture: one person, and the lights. */
const LAYER = 6;
/** The camera's angle, and how much of a person it shows, in metres: as much as this, and always from below the chin to above the hat. */
const FOV = 25;
const TALL = 0.39;
const CHIN = -0.14;
const COLORS = { hostile: ['#e8481c', '#ffb23e'], neutral: ['#0f8f7c', '#8fe07c'] };

const spot = new THREE.Vector3();
const to = new THREE.Vector3();
const face = new THREE.Vector3();
const head = new THREE.Matrix4();
const box = new THREE.Vector4();

const headOf = (s: THREE.Skeleton): number => s.bones.findIndex((b) => b.name === 'Head');

/**
 * The face on the card of somebody new, as it is at this moment: cut out like a sticker, in a light of its own, on
 * coloured rays. It is a small picture beside the big one, so it costs little.
 */
export class Portrait implements Inset {
  private shot = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, samples: 4 });
  private cam = new THREE.PerspectiveCamera(FOV, 1, 0.3, 3);
  private quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private now: Meeting | null = null;
  private at = new THREE.Vector3();
  private yaw = 0;
  private age = 0;
  /** The joint of the head as it was modelled, and from where to where the picture reaches, seen from there. */
  private joint = new THREE.Vector3();
  private low = 0;
  private top = 0;

  constructor(private sun: THREE.DirectionalLight) {
    this.cam.layers.set(LAYER);
    this.quad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: { uMap: { value: this.shot.texture }, uDot: { value: new THREE.Vector2() }, uWide: { value: 1 }, uAge: { value: 0 }, uLeft: { value: 9 }, uBack: { value: new THREE.Color() }, uRay: { value: new THREE.Color() } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
        fragmentShader: /* glsl */ `
          varying vec2 vUv; uniform sampler2D uMap; uniform vec2 uDot; uniform float uWide, uAge, uLeft; uniform vec3 uBack, uRay;
          ${FILM}
          void main() {
            // Opens like a shutter, and shuts again.
            float open = min( smoothstep( 0.0, .22, uAge ), smoothstep( 0.0, .16, uLeft ) );
            if ( abs( vUv.y - .5 ) > open * .5 ) discard;
            // It lands: a little too big at first.
            float k = 1.0 - .16 * exp( -uAge * 11.0 );
            vec2 uv = ( vUv - .5 ) * k + .5;
            vec4 c = texture2D( uMap, uv );
            // Single bright dots look like dust on a picture this small.
            vec2 px = 1.0 / vec2( textureSize( uMap, 0 ) );
            vec3 near = max( max( texture2D( uMap, uv + vec2( px.x, 0.0 ) ).rgb, texture2D( uMap, uv - vec2( px.x, 0.0 ) ).rgb ), max( texture2D( uMap, uv + vec2( 0.0, px.y ) ).rgb, texture2D( uMap, uv - vec2( 0.0, px.y ) ).rgb ) );
            c.rgb = min( c.rgb, near );
            float rim = 0.0;
            for ( int i = 0; i < 12; i++ ) {
              float a = float( i ) * .5236;
              rim = max( rim, texture2D( uMap, uv + vec2( cos( a ), sin( a ) ) * uDot ).a );
            }
            vec2 q = ( vUv - vec2( .5, .42 ) ) * vec2( uWide, 1.0 );
            float turn = atan( q.y, q.x ) + uAge * .22;
            float ray = smoothstep( .46, .54, abs( fract( turn * 2.2282 ) - .5 ) * 2.0 );
            vec3 o = mix( uBack, uRay, ray * ( .35 + .5 * smoothstep( .75, .1, length( q ) ) ) );
            o = mix( o, vec3( .035, .05, .06 ), rim );
            vec3 f = pow( film( c.rgb / max( c.a, .001 ) * 1.7 ), vec3( 1.0 / 2.2 ) );
            o = mix( o, f, c.a );
            o = mix( o, vec3( 1.0, .97, .9 ), .9 * exp( -uAge * 9.0 ) );
            gl_FragColor = vec4( o, 1.0 );
          }`
      })
    );
    this.quad.frustumCulled = false;
  }

  /** Whose card is on the screen. Returns whether there is a picture to draw. */
  public show(m: Meeting | null): boolean {
    if (m && m !== this.now) {
      const [back, ray] = COLORS[m.who.team === 'neutral' ? 'neutral' : 'hostile'];
      this.quad.material.uniforms.uBack.value.set(back).convertLinearToSRGB();
      this.quad.material.uniforms.uRay.value.set(ray).convertLinearToSRGB();
      this.at.set(NaN, 0, 0);
      const { geometry, skeleton } = (m.who as Rival).person.mesh;
      const { joint } = this;
      joint.setFromMatrixPosition(head.copy(skeleton.boneInverses[headOf(skeleton)]).invert());
      this.top = 0;
      const p = geometry.attributes.position;
      for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 0.12 && Math.abs(p.getZ(i) - joint.z) < 0.15) this.top = Math.max(this.top, p.getY(i) - joint.y + 0.035);
      this.low = Math.min(CHIN, this.top - TALL);
    }
    this.now = m;
    return !!m?.room;
  }

  /** Takes the picture. The card may have left the screen since `show`: the screen is brought up to date after the raid. */
  public take(r: THREE.WebGLRenderer, scene: THREE.Scene, wide: number, tall: number): void {
    const m = this.now;
    const room = m?.room;
    if (!m || !room) return;
    const w = Math.max(8, Math.round(room.w * wide));
    const h = Math.max(8, Math.round(room.h * tall));
    if (this.shot.width !== w || this.shot.height !== h) this.shot.setSize(w, h);
    const { person } = m.who as Rival;
    // They may have gone behind a wall, or far away, since the card came up.
    const shown = person.root.visible;
    person.root.visible = true;
    person.detail(0);
    person.root.updateMatrixWorld(true);
    const { skeleton } = person.mesh;
    const i = headOf(skeleton);
    head.multiplyMatrices(skeleton.bones[i].matrixWorld, skeleton.boneInverses[i]);
    spot.set(0, (this.low + this.top) / 2, 0).add(this.joint).applyMatrix4(head);
    face.set(0, 0, 1).transformDirection(head);
    const yaw = person.root.rotation.y;
    if (Number.isNaN(this.at.x)) {
      this.at.copy(spot);
      this.yaw = yaw;
      this.age = m.age;
    }
    // Follows a moment later, so that one sees them move.
    const dt = m.age - this.age;
    this.age = m.age;
    this.at.lerp(spot, 1 - Math.exp(-22 * dt));
    this.yaw += Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)) * (1 - Math.exp(-8 * dt));
    const side = this.yaw + 0.42;
    // Whoever looks down is seen from below, or there would be nothing but a hat.
    to.set(Math.sin(side), THREE.MathUtils.clamp(face.y * 0.8, -0.45, 0) - 0.02, Math.cos(side)).normalize();
    const far = ((this.top - this.low) * head.getMaxScaleOnAxis()) / 2 / Math.tan((FOV * Math.PI) / 360);
    this.cam.position.copy(this.at).addScaledVector(to, far);
    this.cam.lookAt(this.at);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
    this.cam.updateMatrixWorld();

    // A light of its own: from above, over the camera's left shoulder, and no shadow of a tree across the face.
    const { sun } = this;
    const { uAmb, uSunHere, uFlash } = person.light;
    const old = { at: sun.position.clone(), color: sun.color.clone(), strong: sun.intensity, dark: sun.shadow.intensity, amb: uAmb.value.clone(), here: uSunHere.value, flash: uFlash.value.clone() };
    const key = side + 0.75;
    sun.position.copy(sun.target.position).add(to.set(Math.sin(key), 0.75, Math.cos(key)).multiplyScalar(60));
    sun.color.set('#ffeedd');
    sun.intensity = 4.2;
    sun.shadow.intensity = 0;
    uAmb.value.setRGB(1.15, 1.2, 1.3);
    uSunHere.value = 1;
    uFlash.value.setRGB(0, 0, 0);
    const gun = person.gun?.group;
    const gunSeen = gun?.visible ?? false;
    if (gun) gun.visible = false;
    person.mesh.layers.enable(LAYER);
    person.gear.layers.enable(LAYER);
    sun.layers.enable(LAYER);

    const shadows = r.shadowMap.autoUpdate;
    const clear = r.getClearColor(new THREE.Color());
    const alpha = r.getClearAlpha();
    r.shadowMap.autoUpdate = false;
    r.setClearColor(0x000000, 0);
    r.setRenderTarget(this.shot);
    r.render(scene, this.cam);
    r.shadowMap.autoUpdate = shadows;
    r.setClearColor(clear, alpha);

    person.mesh.layers.disable(LAYER);
    person.gear.layers.disable(LAYER);
    person.root.visible = shown;
    if (gun) gun.visible = gunSeen;
    sun.position.copy(old.at);
    sun.color.copy(old.color);
    sun.intensity = old.strong;
    sun.shadow.intensity = old.dark;
    sun.updateMatrixWorld();
    uAmb.value.copy(old.amb);
    uSunHere.value = old.here;
    uFlash.value.copy(old.flash);
  }

  /** Puts it on the screen, where the card has left room for it. */
  public put(r: THREE.WebGLRenderer): void {
    if (!this.now?.room) return;
    const { room, age, long } = this.now;
    const u = this.quad.material.uniforms;
    u.uAge.value = age;
    u.uLeft.value = long - age;
    u.uWide.value = this.shot.width / this.shot.height;
    u.uDot.value.set(1 / this.shot.width, 1 / this.shot.height).multiplyScalar(this.shot.height * 0.018);
    r.getViewport(box);
    const { x, y, w, h } = room;
    r.setViewport(x * box.z, (1 - y - h) * box.w, w * box.z, h * box.w);
    const auto = r.autoClear;
    r.autoClear = false;
    r.render(this.quad, this.flat);
    r.autoClear = auto;
    r.setViewport(box);
  }

  public dispose(): void {
    this.shot.dispose();
    this.quad.geometry.dispose();
    this.quad.material.dispose();
  }
}
