import * as THREE from 'three';
import { assets } from '../assets/loader';
import { detailReady, rough, shade, showShades } from '../engine/detail';
import { WeatherCondition } from '../types/game';
import { Base } from './base';
import { bounds, House, standing } from './house';
import { OPEN_AIR } from './sight';
import { SolidData, Solids, Surface } from './solids';
import { backdropMaterial, EntityLight, groundMaterial, installHaze, LIGHT_TOP, SUN_DIR, weatherUniforms } from './materials';
import { buildPlants, Plants } from './plants';
import { Baked, buildingMaterial, decalMaterial, INDOORS, layerOf, OUTDOORS, seeThrough, SurfaceStack } from './surfaces';

export interface StationData {
  sign: string;
  exit: boolean;
  center: [number, number, number];
  yaw: number;
  lever: [number, number, number];
  dock: [number, number, number];
  beacon: [number, number, number];
  rope: [number, number, number];
}

export interface LevelData extends SolidData {
  crates: [number, number, number, number, string][];
  trees: [string, number, number, number, number, number][];
  bushes: [number, number, number, number, number][];
  lamps: [number, number, number, string, number, number][];
  stations: StationData[];
  braziers: [number, number, number][];
  shelters: [number, number, number, number, string][];
  /** Buildings that stand there but cannot be entered: x, z and name, for the map. */
  landmarks?: [number, number, string][];
  lifts: { sign: string; path: [number, number, number][] }[];
  pod: [number, number, number];
  spawn: [number, number, number];
}

/** The lake behind the dam: metres above the floor of the valley. */
const LAKE = 20.3;
/** Zones of the machine hall (tools/art/powerhouse.py) that no ray of the sun gets into: the hall, its cellar, the strong room. */
const SUNLESS = [1, 2, 5];
/** So far one can make out anything through the open doors of cinema and store: metres. */
const LOBBY_SHOWS = 60;
/** From further inside of either, no tree of the valley shows between the houses across the street: metres to the nearest door. */
const DOORSTEP = 9;

/** The valley: ground, buildings, mountains, sky, plants, and the light on them. */
export class Valley {
  public readonly group = new THREE.Group();
  /** All that lies under the open sky but the sky itself. Deep inside the dam it is not drawn. */
  private readonly outdoors = new THREE.Group();
  public readonly solids: Solids;
  public readonly data: LevelData;
  public readonly sun = new THREE.DirectionalLight('#ffe0b0', 4.2);
  public readonly environment: THREE.Texture;
  public plants: Plants | null = null;
  /** The grand hotel, the machine hall inside the dam, and the town below the station. */
  public house!: House;
  public works!: House;
  public town!: House;
  /** The cinema of the town, from the inside. */
  public cinema!: House;
  /** Its department store, from the inside. */
  public store!: House;
  /** All five: whatever has furniture. */
  public houses: House[] = [];
  /** The old station high above, where the player is at home. It comes later, and shows only when somebody is in it. */
  public base: Base | null = null;
  /** Fetches what nobody sees on the title: the base first, then the furniture of the hotel, and the inside of the dam. */
  public rest!: () => Promise<unknown>;
  /** What is in the way while a gate in the dam is shut, by its name: which of the solid boxes. */
  public gates: Record<string, number> = {};
  /** Who looks at it. */
  private camera: THREE.Camera | null = null;
  private sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private probe: Probe;
  private weather: WeatherCondition = 'clear';
  private flash = 0;

  private constructor(parts: {
    solids: Solids;
    data: LevelData;
    environment: THREE.Texture;
    sky: THREE.Texture;
    probe: ImageData;
  }) {
    this.solids = parts.solids;
    this.data = parts.data;
    this.environment = parts.environment;
    this.group.name = 'valley';
    this.sky = makeSky(parts.sky);
    this.group.add(this.outdoors);
    this.group.add(this.sky);
    this.setupSun();
    this.probe = readProbe(parts.probe);
  }

  /** Loads everything the valley needs. Runs in the background while the player is in the hideout. */
  public static async load(renderer: THREE.WebGLRenderer): Promise<Valley> {
    installHaze();
    const L = 'level/';
    const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const stack = new SurfaceStack(renderer, aniso);
    const [heights, data, far, probe, env, skyTex, levelLight, levelSun, groundLight, groundSun, splat, splatPixels, model, decals, house, town, works, cinema, store] = await Promise.all([
      assets.binary(`${L}ground.bin`),
      assets.json<LevelData>(`${L}level.json`),
      assets.binary(`${L}far.bin`),
      assets.pixels(`${L}probe.png`),
      assets.binary('sky/env.bin'),
      assets.texture('sky/sky.webp', { mips: false }),
      assets.texture(`${L}level_light.webp`, { srgb: true, channel: 1 }),
      assets.texture(`${L}level_sun.webp`, { red: true, channel: 1 }),
      assets.texture(`${L}ground_light.webp`, { srgb: true, channel: 1 }),
      assets.texture(`${L}ground_sun.webp`, { red: true, channel: 1 }),
      assets.texture(`${L}splat.webp`, { aniso: 4 }),
      assets.pixels(`${L}splat.webp`),
      assets.model(`${L}level.glb`),
      assets.texture('tex/decals_c.webp', { srgb: true, aniso }),
      House.load('hotel').then((h) => h.wall(stack, aniso)),
      House.load('town').then((h) => h.build(stack, aniso)),
      House.load('power'),
      House.load('cinema'),
      House.load('store'),
      stack.load(OUTDOORS)
    ]);
    const h16 = new Int16Array(heights);
    const h = new Float32Array(h16.length);
    for (let i = 0; i < h.length; i++) h[i] = h16[i] / 100;
    const v = new Valley({ solids: new Solids(h, data), data, environment: makeEnvironment(renderer, env), sky: skyTex, probe });

    v.addBuildings(model.scene, stack, { light: levelLight, sun: levelSun }, decals);
    v.house = house;
    v.works = works;
    v.town = town;
    v.cinema = cinema;
    v.store = store;
    // Cinema and store lie within the town, so they are asked first.
    v.houses = [house, works, cinema, store, town];
    v.rest = async () => {
      await stack.load(INDOORS);
      if (!v.base) {
        v.base = await Base.load(stack, aniso);
        v.group.add(v.base.group);
      }
      await Promise.all([house.dress(stack), works.build(stack, aniso), cinema.build(stack, aniso), store.build(stack, aniso)]);
    };
    for (const [name, [x, y, z, hx, hy, hz, yaw, kind, block]] of Object.entries({ ...works.data.shut, ...store.data.shut })) v.gates[name] = v.solids.addBox(x, y, z, hx, hy, hz, yaw, kind, block);
    // Strong room and store will be open one day, so the ways lead there.
    v.solids.setBox(v.gates.vault, 0);
    v.solids.setBox(v.gates.galerie, 0);
    v.outdoors.add(house.group, town.group);
    v.group.add(works.group, cinema.group, store.group);
    v.addGround(groundMaterial(stack, (['soil', 'grass', 'gravel', 'asphalt', 'cliff', 'cobble'] as const).map(layerOf), splat, { light: groundLight, sun: groundSun }));
    v.addBackdrop(far, backdropMaterial(stack, layerOf('grass'), layerOf('cliff')));
    v.addWater(stack);
    const reach = v.solids.limit;
    for (const [kind, x, y, z, s] of data.trees) {
      if (x > reach.minX - 6.5 && x < reach.maxX + 6.5 && z > -62 && z < reach.maxZ + 7) v.solids.addCylinder(x, y, z, (kind === 'pine' ? 0.24 : 0.34) * s, 6 * s, Surface.Wood);
    }
    // Nothing grows inside containers and under roofs.
    data.bushes = data.bushes.filter((b) => !v.solids.ray(b[0], b[1] + 0.3, b[2], 0, 1, 0, 3.2) && v.solids.free(b[0], b[2], 0.12, b[1]));
    await v.addShades();
    v.plants = await buildPlants(data, v.solids, { splat: splatPixels, light: groundLight, sun: groundSun }, aniso);
    v.outdoors.add(v.plants.group);
    v.setWeather('clear', new THREE.Scene());
    return v;
  }

  private setupSun(): void {
    const s = this.sun;
    s.castShadow = true;
    s.shadow.mapSize.set(2048, 2048);
    const c = s.shadow.camera;
    c.left = c.bottom = -36;
    c.right = c.top = 36;
    c.near = 1;
    c.far = 190;
    s.shadow.bias = -0.0004;
    s.shadow.normalBias = 0.035;
    s.shadow.radius = 2.2;
    this.group.add(s, s.target);
    // The rough shapes only show up while the picture of the shadows is drawn.
    const update = s.shadow.updateMatrices.bind(s.shadow);
    s.shadow.updateMatrices = (light: THREE.Light) => {
      update(light);
      if (this.camera) showShades(this.camera, true);
    };
  }

  /** The house somebody is in, if any. The town is none: it lies under the sky. */
  public inside(p: THREE.Vector3): House | null {
    return this.houses.find((h) => !h.data.open && h.bounds.containsPoint(p)) ?? null;
  }

  /** Is everything there that comes after the title? */
  public get complete(): boolean {
    return this.house.built && this.works.built && this.cinema.built && this.store.built;
  }

  /** Shows the inside of the houses at once for as long as `render` takes, so that the graphics chip knows it before somebody walks in. */
  public display(render: () => void): void {
    this.house.display(() => this.works.display(() => this.cinema.display(() => this.store.display(render))));
  }

  /** Call after every rendered frame. */
  public afterRender(): void {
    if (this.camera) showShades(this.camera, false);
  }

  private addBuildings(scene: THREE.Object3D, stack: SurfaceStack, baked: Baked, signs: THREE.Texture): void {
    const wall = buildingMaterial(stack, baked);
    const sign = decalMaterial(signs, baked);
    for (const m of standing(scene)) {
      const decal = m.name === 'decal';
      m.material = decal ? sign : wall;
      m.receiveShadow = true;
      if (decal) m.renderOrder = 1;
      this.outdoors.add(m);
    }
  }

  /** Buildings throw their shadows with rough shapes, a few centimetres off at most. Made one at a time so that nothing on the screen stops. */
  private async addShades(): Promise<void> {
    await detailReady;
    // What stands far away (piece 5 of the valley) throws no live shadows.
    const solid = (g: THREE.Group, not = '') => g.children.filter((m): m is THREE.Mesh => m.name.startsWith('solid') && m.name !== not);
    for (const m of [...solid(this.outdoors, 'solid_5'), ...solid(this.house.group), ...solid(this.town.group)]) {
      this.group.add(shade(rough([m.geometry], 1, 0.03, m.matrix, seeThrough)));
      await new Promise((ok) => setTimeout(ok));
    }
  }

  private addGround(mat: THREE.Material): void {
    const { x0: west, z0: north, wide, deep } = this.solids.area;
    const n = wide + 1;
    const m = deep + 1;
    const size = 40;
    const H = this.solids.heights;
    const N = new THREE.Vector3();
    // Round the outside runs one more row that hangs straight down, or the sky would shine through between this ground and the far one.
    const HEM = 1.2;
    const inside = (i: number, all: number): number => Math.max(0, Math.min(all - 1, i));
    for (let pz = 0; pz < deep / size; pz++) {
      for (let px = 0; px < wide / size; px++) {
        const x0 = px ? px * size : -1;
        const z0 = pz ? pz * size : -1;
        const k = ((px + 1) * size < wide ? (px + 1) * size : n) - x0 + 1;
        const rows = ((pz + 1) * size < deep ? (pz + 1) * size : m) - z0 + 1;
        const pos = new Float32Array(k * rows * 3);
        const nor = new Float32Array(k * rows * 3);
        const uv = new Float32Array(k * rows * 2);
        const idx: number[] = [];
        for (let j = 0; j < rows; j++) {
          for (let i = 0; i < k; i++) {
            const gi = inside(x0 + i, n);
            const gj = inside(z0 + j, m);
            const o = j * k + i;
            pos.set([gi + west, H[gj * n + gi] - (gi === x0 + i && gj === z0 + j ? 0 : HEM), gj + north], o * 3);
            const l = H[gj * n + Math.max(0, gi - 1)];
            const r = H[gj * n + Math.min(n - 1, gi + 1)];
            const u = H[Math.max(0, gj - 1) * n + gi];
            const d = H[Math.min(m - 1, gj + 1) * n + gi];
            N.set(l - r, 2, u - d).normalize().toArray(nor, o * 3);
            uv.set([gi / wide, gj / deep], o * 2);
            if (i < k - 1 && j < rows - 1) idx.push(o, o + k, o + 1, o + 1, o + k, o + k + 1);
          }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        g.setAttribute('uv1', new THREE.BufferAttribute(uv, 2));
        g.setIndex(idx);
        const part = new THREE.Mesh(g, mat);
        part.name = `ground_${px}_${pz}`;
        part.receiveShadow = true;
        part.matrixAutoUpdate = false;
        this.outdoors.add(part);
      }
    }
  }

  private addBackdrop(buf: ArrayBuffer, mat: THREE.Material): void {
    const [rings, around] = new Uint32Array(buf, 0, 2);
    const n = rings * around;
    const xy = new Int16Array(buf, 8, n * 2);
    const h = new Int16Array(buf, 8 + n * 4, n);
    const sun = new Uint8Array(buf, 8 + n * 6, n);
    const open = new Uint8Array(buf, 8 + n * 7, n);
    const pos = new Float32Array(n * 3);
    const col = new Uint8Array(n * 3);
    const idx: number[] = [];
    for (let j = 0; j < rings; j++) {
      for (let i = 0; i < around; i++) {
        const o = j * around + i;
        pos.set([xy[o * 2] / 20, h[o] / 20, -xy[o * 2 + 1] / 20], o * 3);
        col.set([sun[o], open[o], 0], o * 3);
        if (j === rings - 1) continue;
        const r = j * around + ((i + 1) % around);
        // Split along the shorter diagonal, so that ridges stay sharp.
        if (Math.abs(h[o] - h[r + around]) < Math.abs(h[r] - h[o + around])) idx.push(o, o + around, r + around, o, r + around, r);
        else idx.push(o, o + around, r, r, o + around, r + around);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.name = 'mountains';
    m.matrixAutoUpdate = false;
    this.outdoors.add(m);
  }

  /** The pool at the foot of the dam, and the lake behind it. */
  private addWater(stack: SurfaceStack): void {
    this.water(stack, [52, 13.4], [0, -0.72, -65.6], 0.9, 1);
    this.water(stack, [260, 216.4], [0, LAKE, -191.8], 1, 0.35);
  }

  /** `fine`: how close together its ripples are. */
  private water(stack: SurfaceStack, [wide, deep]: [number, number], at: [number, number, number], opacity: number, fine: number): void {
    const g = new THREE.PlaneGeometry(wide, deep, 1, 1).rotateX(-Math.PI / 2);
    const m = new THREE.MeshStandardMaterial({ color: '#1f3d38', roughness: 0.07, metalness: 0.1, transparent: opacity < 1, opacity, envMapIntensity: 1.15 });
    m.customProgramCacheKey = () => `water ${fine}`;
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uNormalA = { value: stack.normal };
      shader.uniforms.uTime = weatherUniforms.uTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
        .replace('#include <fog_vertex>', '#include <fog_vertex>\n vWPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWPos; uniform mediump sampler2DArray uNormalA; uniform float uTime;')
        .replace(
          '#include <normal_fragment_maps>',
          `vec2 rp = texture( uNormalA, vec3( vWPos.xz * ${(0.11 * fine).toFixed(3)} + uTime * vec2( .011, .007 ), ${layerOf('steel').toFixed(1)} ) ).xy + texture( uNormalA, vec3( vWPos.zx * ${(0.17 * fine).toFixed(3)} - uTime * vec2( .009, .013 ), ${layerOf('steel').toFixed(1)} ) ).xy - 1.0;
           normal = normalize( ( viewMatrix * vec4( normalize( vec3( rp.x * .16, 1.0, rp.y * .16 ) ), 0.0 ) ).xyz );`
        );
    };
    const w = new THREE.Mesh(g, m);
    w.position.set(...at);
    w.name = 'water';
    this.outdoors.add(w);
  }

  /** Light around a person or machine here, compared to open ground (1, 1, 1). `lamp`: what lamps add inside the houses. */
  public lightAt(at: { x: number; y: number; z: number }, out: THREE.Color, lamp?: THREE.Color): THREE.Color {
    const { x0, z0, wide, deep } = this.solids.area;
    const { across: n, down } = this.probe;
    const u = Math.max(0, Math.min(n - 1.001, ((at.x - x0) / wide) * n - 0.5));
    const v = Math.max(0, Math.min(down - 1.001, ((at.z - z0) / deep) * down - 0.5));
    const i = Math.floor(u);
    const j = Math.floor(v);
    const a = u - i;
    const b = v - j;
    const p = this.probe.rgb;
    const mix = (c: number) =>
      (p[(j * n + i) * 3 + c] * (1 - a) + p[(j * n + i + 1) * 3 + c] * a) * (1 - b) +
      (p[((j + 1) * n + i) * 3 + c] * (1 - a) + p[((j + 1) * n + i + 1) * 3 + c] * a) * b;
    out.setRGB(mix(0), mix(1), mix(2));
    const glow = lamp ?? Valley.lamp;
    let inside = 0;
    if (this.base && at.y > this.base.floor - 2) inside = this.base.house.lightAt(at, Valley.sky, glow);
    else for (const h of this.houses) if ((inside = h.lightAt(at, Valley.sky, glow)) > 0) break;
    if (inside > 0) out.lerp(Valley.sky.multiplyScalar(1 / this.probe.open), inside);
    glow.multiplyScalar(inside);
    return out;
  }

  /** Puts somebody into the light of the place they stand in. Returns how bright it is there: 1 like open ground. */
  public lightOn(at: { x: number; y: number; z: number }, light: EntityLight): number {
    light.uSunHere.value = SUNLESS.includes(this.works.sight!.part(at)) || this.cinema.sight!.part(at) || this.store.sight!.part(at) ? 0 : 1;
    return this.lightAt(at, light.uAmb.value, light.uGlow.value).g + light.uGlow.value.g / this.probe.open;
  }

  /** How fine the shadows are and how much grass grows. */
  public setDetail(shadow: number, grass: number): void {
    const s = this.sun.shadow;
    if (s.mapSize.x !== shadow) {
      s.mapSize.set(shadow, shadow);
      s.map?.dispose();
      s.map = null;
    }
    this.plants?.setDetail(grass);
  }

  public setWeather(w: WeatherCondition, scene: THREE.Scene): void {
    this.weather = w;
    const u = this.sky.material.uniforms;
    const fog = new THREE.FogExp2('#a9bcc6', 0.00135);
    if (w === 'cold_snap') {
      this.sun.color.set('#f3ecdf');
      this.sun.intensity = 2.3;
      fog.color.set('#c3d0dc').multiplyScalar(0.95);
      fog.density = 0.0075;
      weatherUniforms.uSnow.value = 1;
      weatherUniforms.uWet.value = 0;
      weatherUniforms.uBaked.value.setRGB(1.12, 1.22, 1.36);
      u.uMood.value.set(0.72, 0.1);
      u.uTint.value.set('#ccd8e4');
    } else if (w === 'hurricane') {
      this.sun.color.set('#9fb2c4');
      this.sun.intensity = 0.85;
      fog.color.set('#46535e');
      fog.density = 0.0085;
      weatherUniforms.uSnow.value = 0;
      weatherUniforms.uWet.value = 1;
      weatherUniforms.uBaked.value.setRGB(0.62, 0.72, 0.84);
      u.uMood.value.set(0.94, 1);
      u.uTint.value.set('#4a5763');
    } else {
      this.sun.color.set('#ffdca8');
      this.sun.intensity = 4.4;
      weatherUniforms.uSnow.value = 0;
      weatherUniforms.uWet.value = 0;
      weatherUniforms.uBaked.value.setRGB(1, 1, 1);
      u.uMood.value.set(0, 0);
      u.uTint.value.set('#ffffff');
    }
    scene.fog = fog;
    u.uHaze.value.copy(fog.color);
  }

  public lightning(strength: number): void {
    this.flash = strength;
  }

  /** Follows the player with the shadow area; moves water, grass and clouds. */
  public update(dt: number, focus: THREE.Vector3, camera: THREE.Camera, wind: number): void {
    const t = (weatherUniforms.uTime.value += dt);
    const s = this.sun;
    this.camera = camera;
    // Whole steps of one shadow dot, or edges would crawl while walking.
    const texel = 72 / s.shadow.mapSize.x;
    const f = Valley.f.copy(focus);
    camera.getWorldDirection(Valley.d);
    f.x += Valley.d.x * 14;
    f.z += Valley.d.z * 14;
    const right = Valley.r.set(SUN_DIR.z, 0, -SUN_DIR.x).normalize();
    const up = Valley.u.crossVectors(SUN_DIR, right).normalize();
    const a = Math.round(f.dot(right) / texel) * texel;
    const b = Math.round(f.dot(up) / texel) * texel;
    const c = f.dot(SUN_DIR);
    s.target.position.set(0, 0, 0).addScaledVector(right, a).addScaledVector(up, b).addScaledVector(SUN_DIR, c);
    s.position.copy(s.target.position).addScaledVector(SUN_DIR, 95);
    this.sky.position.copy(camera.position);
    this.sky.material.uniforms.uTime.value = t;
    this.sky.material.uniforms.uFlash.value = this.flash;
    const gust = 0.5 + 0.5 * Math.sin(t * 0.7) * Math.sin(t * 0.31 + 1);
    weatherUniforms.uWind.value.set((0.05 + 0.07 * gust) * (1 + wind * 3), (0.03 + 0.04 * gust) * (1 + wind * 3));
    this.works.update(camera);
    this.cinema.update(camera);
    this.store.update(camera);
    const { sight } = this.works;
    // Whoever is deep inside of one of the three sees nothing of the others.
    const inner = [this.works, this.cinema, this.store];
    const near = (h: House): boolean => h === this.works || h.bounds.distanceToPoint(camera.position) < LOBBY_SHOWS;
    for (const h of inner) h.group.visible = near(h) && inner.every((o) => o === h || o.sight!.shows(OPEN_AIR));
    this.outdoors.visible = inner.every((h) => h.sight!.shows(OPEN_AIR));
    // It also shows through the glass dome of the store.
    this.sky.visible = this.outdoors.visible || this.store.group.visible;
    // Where the sun does not come in, its shadows stay as they are.
    const sunny = this.outdoors.visible || (this.works.group.visible && this.works.data.parts!.some(([k]) => !SUNLESS.includes(k) && sight!.shows(k))) || this.store.sight!.part(camera.position) > 0;
    if (sunny && !s.shadow.autoUpdate) s.shadow.needsUpdate = true;
    s.shadow.autoUpdate = sunny;
    if (!this.outdoors.visible) return;
    // From inside one sees only as much of the world as doors and windows let through.
    const eye = Valley.f.setFromMatrixPosition(camera.matrixWorld);
    const home = inner.find((h) => h.sight!.part(eye) !== OPEN_AIR);
    const through = home?.sight ?? null;
    if (this.plants) {
      const paved = home === this.cinema || home === this.store;
      this.plants.group.visible = !paved || through!.off(eye) < DOORSTEP;
      if (this.plants.group.visible) this.plants.update(focus, camera, paved);
    }
    for (const m of this.outdoors.children) if (m instanceof THREE.Mesh) m.visible = !through || through.holds(OPEN_AIR, bounds(m));
    this.house.update(camera, through);
    this.town.update(camera, through);
  }

  private static sky = new THREE.Color();
  private static lamp = new THREE.Color();
  private static f = new THREE.Vector3();
  private static d = new THREE.Vector3();
  private static r = new THREE.Vector3();
  private static u = new THREE.Vector3();
}

/** The light near the ground, one value for every square metre or so: how many there are each way, and how bright open ground is. */
interface Probe {
  across: number;
  down: number;
  rgb: Float32Array;
  open: number;
}

function readProbe(im: ImageData): Probe {
  const n = im.width * im.height;
  const rgb = new Float32Array(n * 3);
  const lin = (v: number) => {
    const c = v / 255;
    return (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) * LIGHT_TOP;
  };
  const all: number[] = [];
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 3; c++) rgb[i * 3 + c] = lin(im.data[i * 4 + c]);
    all.push((rgb[i * 3] + rgb[i * 3 + 1] + rgb[i * 3 + 2]) / 3);
  }
  // Open ground counts as 1.
  all.sort((a, b) => a - b);
  const open = all[Math.floor(all.length * 0.8)] || 1;
  for (let i = 0; i < rgb.length; i++) rgb[i] = Math.min(1.6, rgb[i] / open);
  return { across: im.width, down: im.height, rgb, open };
}

export function makeEnvironment(renderer: THREE.WebGLRenderer, buf: ArrayBuffer): THREE.Texture {
  const src = new Uint16Array(buf);
  const n = 128 * 64;
  const data = new Uint16Array(n * 4);
  for (let i = 0; i < n; i++) {
    data[i * 4] = src[i * 3];
    data[i * 4 + 1] = src[i * 3 + 1];
    data[i * 4 + 2] = src[i * 3 + 2];
    data[i * 4 + 3] = 15360;
  }
  const t = new THREE.DataTexture(data, 128, 64, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  const p = new THREE.PMREMGenerator(renderer);
  const rt = p.fromEquirectangular(t);
  p.dispose();
  t.dispose();
  return rt.texture;
}

function makeSky(map: THREE.Texture): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
  map.wrapS = THREE.RepeatWrapping;
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uMap: { value: map },
      uTime: { value: 0 },
      uFlash: { value: 0 },
      uMood: { value: new THREE.Vector2(0, 0) },
      uTint: { value: new THREE.Color('#ffffff') },
      uHaze: { value: new THREE.Color('#a9bcc6') }
    },
    vertexShader: `varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 ); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform sampler2D uMap; uniform float uTime, uFlash; uniform vec2 uMood; uniform vec3 uTint, uHaze;
      float h12( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * .1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
      float n2( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
        return mix( mix( h12( i ), h12( i + vec2( 1, 0 ) ), f.x ), mix( h12( i + vec2( 0, 1 ) ), h12( i + vec2( 1, 1 ) ), f.x ), f.y ); }
      float fb( vec2 p ) { float s = 0.0, a = .5; for ( int i = 0; i < 5; i ++ ) { s += n2( p ) * a; p = p * 2.03 + 11.7; a *= .5; } return s; }
      void main() {
        vec3 d = normalize( vDir );
        float el = degrees( asin( clamp( d.y, -1.0, 1.0 ) ) );
        float u = atan( d.x, d.z ) / 6.2831853 + .5;
        // Clouds drift slowly; the seam behind stays hidden because the photo wraps around.
        vec2 q = vec2( u, ( 90.0 - el ) / 96.0 );
        vec3 c = textureGrad( uMap, vec2( q.x, clamp( q.y, .001, .999 ) ), vec2( .0002, 0.0 ), vec2( 0.0, .0008 ) ).rgb;
        c = pow( c, vec3( 2.4 ) ) * 5.0;
        c += ( h12( gl_FragCoord.xy ) - .5 ) * .006;
        vec3 S = vec3( ${SUN_DIR.x.toFixed(5)}, ${SUN_DIR.y.toFixed(5)}, ${SUN_DIR.z.toFixed(5)} );
        float s = max( dot( d, S ), 0.0 );
        c += vec3( 1.0, .72, .40 ) * ( pow( s, 1400.0 ) * 26.0 + pow( s, 90.0 ) * .55 + pow( s, 9.0 ) * .10 ) * ( 1.0 - uMood.x );
        if ( uMood.x > 0.0 ) {
          vec2 p = d.xz / max( d.y + .12, .06 );
          float k = fb( p * .55 + uTime * .02 * uMood.y );
          vec3 grey = uTint * mix( .42, 1.15, k ) * mix( 1.0, .8, uMood.y );
          grey += uFlash * vec3( .8, .9, 1.2 ) * ( .4 + k ) * 1.6;
          grey += uTint * pow( s, 12.0 ) * .5;
          c = mix( c, grey, uMood.x );
        }
        c = mix( uHaze * ( 1.0 + .5 * pow( s, 5.0 ) ), c, smoothstep( -1.0, 13.0, el ) );
        gl_FragColor = vec4( max( c, 0.0 ), 1.0 );
      }`
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), m);
  mesh.name = 'sky';
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}
