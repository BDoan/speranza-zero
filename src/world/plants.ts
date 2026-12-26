import * as THREE from 'three';
import { assets } from '../assets/loader';
import { LIGHT_TOP, SHARED, WEATHER, weatherUniforms } from './materials';
import type { LevelData } from './valley';
import { Solids, Stretch } from './solids';

export interface Plants {
  group: THREE.Group;
  /** Grass and stones near the eye, detailed trees near the player. `paved`: whoever looks is among houses, where neither can be seen. */
  update(focus: THREE.Vector3, camera: THREE.Camera, paved: boolean): void;
  /** 0 = no grass, 1 = everything. */
  setDetail(amount: number): void;
}

/** Sky light on leaves that face up, and what the ground throws back on those that face down. */
export const leafLight = {
  uSky: { value: new THREE.Color(0.8, 0.9, 1.02) },
  uEarth: { value: new THREE.Color(0.46, 0.41, 0.3) }
};

const NEAR = 40;
/** Metres above the sea of the valley from which on the small things are left out. */
const HIGH = 48;
const GRASS_BOX = 36;
const STONE_BOX = 40;

const SWAY = /* glsl */ `
  uniform float uTime; uniform vec2 uWind;
  vec3 sway( vec3 p, vec3 at, float k, float beat ) {
    float t = uTime * 1.35 + at.x * .13 + at.z * .11;
    float big = sin( t ) * .6 + sin( t * .43 + 1.7 ) * .4 + .5;
    float small = sin( uTime * 5.1 + beat * 6.28 + at.x ) * .22;
    return p + vec3( uWind.x, 0.0, uWind.y ) * ( big + small ) * k;
  }
`;

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];

/** Light that shines through thin leaves when you look towards the sun. */
function throughLight(shader: Shader, amount: string): void {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <lights_fragment_begin>',
    THREE.ShaderChunk.lights_fragment_begin.replace(
      /RE_Direct\( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight \);/g,
      `RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
       { float thr = pow( saturate( dot( geometryViewDir, - directLight.direction ) ), 3.0 ) * 1.1 + .14;
         reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3( 1.05, 1.0, .55 ) * RECIPROCAL_PI * thr * ${amount}; }`
    )
  );
}

function leafMaterial(map: THREE.Texture, wood: boolean): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ map, name: wood ? 'bark' : 'leaves' });
  if (!wood) {
    m.alphaTest = 0.4;
    m.alphaToCoverage = true;
    m.side = THREE.DoubleSide;
    m.shadowSide = THREE.DoubleSide;
  }
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, weatherUniforms, leafLight);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         attribute vec4 aLight; attribute vec4 aLeaf;
         varying vec4 vLight; varying vec3 vLeaf; varying vec3 vWPos;${SWAY}`
      )
      .replace(
        '#include <project_vertex>',
        `vec4 mvPosition = vec4( transformed, 1.0 );
         #ifdef USE_INSTANCING
           mvPosition = instanceMatrix * mvPosition;
         #endif
         vec3 root = vec3( instanceMatrix[3] );
         mvPosition.xyz = sway( mvPosition.xyz, root, aLeaf.g * 1.6, aLeaf.b );
         vWPos = mvPosition.xyz;
         mvPosition = modelViewMatrix * mvPosition;
         gl_Position = projectionMatrix * mvPosition;`
      )
      .replace('#include <fog_vertex>', '#include <fog_vertex>\n vLight = aLight; vLeaf = aLeaf.rgb;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n#define SHELTER vLeaf.r\nvarying vec4 vLight; varying vec3 vLeaf; uniform vec3 uSky, uEarth;${SHARED}`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal; float metalnessFactor = 0.0, roughnessFactor = 1.0;')
      .replace('#include <color_fragment>', `diffuseColor.rgb *= ${wood ? 'vec3( 1.0 )' : '( .92 + .62 * vnoise( vWPos.xz * .23 + vLeaf.b * 3.0 ) ) * vec3( 1.06, 1.04, .86 )'};`)
      .replace('#include <normal_fragment_maps>', WEATHER)
      .replace(
        '#include <lights_fragment_maps>',
        `vec3 wn = inverseTransformDirection( normal, viewMatrix );
         vec3 amb = mix( uEarth, uSky, smoothstep( -1.0, .9, wn.y ) ) * uBaked * vLight.rgb;
         totalEmissiveRadiance += diffuseColor.rgb * amb * mix( .34, 1.0, vLeaf.r );`
      );
    if (!wood) throughLight(shader, 'vLeaf.r');
    // Where the sun does not reach this tree at all.
    shader.fragmentShader = shader.fragmentShader.replace(
      'getDirectionalLightInfo( directionalLight, directLight );',
      'getDirectionalLightInfo( directionalLight, directLight );\n directLight.color *= vLight.a * mix( .35, 1.0, vLeaf.r );'
    );
    if (wood) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_begin>',
        THREE.ShaderChunk.lights_fragment_begin.replace(
          'getDirectionalLightInfo( directionalLight, directLight );',
          'getDirectionalLightInfo( directionalLight, directLight );\n directLight.color *= vLight.a;'
        )
      );
    }
  };
  m.customProgramCacheKey = () => (wood ? 'plant-wood' : 'plant-leaf');
  return m;
}

interface Kind {
  near: THREE.InstancedMesh[];
  far: THREE.InstancedMesh[];
  items: { matrix: THREE.Matrix4; light: number[]; x: number; y: number; z: number; r: number }[];
}

function instanced(src: THREE.Mesh, mat: THREE.Material, n: number, shadow: boolean): THREE.InstancedMesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', src.geometry.getAttribute('position'));
  g.setAttribute('normal', src.geometry.getAttribute('normal'));
  g.setAttribute('uv', src.geometry.getAttribute('uv'));
  g.setAttribute('aLeaf', src.geometry.getAttribute('color'));
  g.setIndex(src.geometry.getIndex());
  g.setAttribute('aLight', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4));
  const m = new THREE.InstancedMesh(g, mat, n);
  m.frustumCulled = false;
  m.castShadow = shadow;
  m.receiveShadow = shadow;
  m.count = 0;
  return m;
}

export interface GroundPictures {
  /** Red = grass, green = gravel, blue = asphalt. */
  splat: ImageData;
  light: THREE.Texture;
  sun: THREE.Texture;
}

export async function buildPlants(data: LevelData, solids: Solids, ground: GroundPictures, aniso: number): Promise<Plants> {
  const [gltf, leaves, bark, stoneMap] = await Promise.all([
    assets.model('level/plants.glb'),
    assets.texture('tex/leaves_c.webp', { srgb: true, aniso }),
    assets.texture('tex/bark_c.webp', { srgb: true, repeat: true, aniso: 2 }),
    assets.texture('tex/gravel_c.webp', { srgb: true, repeat: true, aniso })
  ]);
  const parts = new Map<string, THREE.Mesh>();
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    // Packed files keep their size in the node; plants use the plain corner positions.
    if (!m.matrixWorld.equals(new THREE.Matrix4())) m.geometry = plainPositions(m);
    parts.set(m.name || m.parent!.name, m);
  });
  const group = new THREE.Group();
  group.name = 'plants';
  const woodMat = leafMaterial(bark, true);
  const leafMat = leafMaterial(leaves, false);

  const kinds: Kind[] = [];
  const make = (names: string[], list: number[][], radius: number): void => {
    names.forEach((name, v) => {
      const items = list
        .filter((_, i) => i % names.length === v)
        .map((t) => {
          const [x, y, z, s, a, sun, open] = t;
          const matrix = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a), new THREE.Vector3(s, s, s));
          return { matrix, light: [open ?? 1, open ?? 1, open ?? 1, sun ?? 1], x, y, z, r: radius * s };
        });
      const k: Kind = { near: [], far: [], items };
      for (const [lod, to] of [
        [0, k.near],
        [1, k.far]
      ] as [number, THREE.InstancedMesh[]][]) {
        for (const p of ['wood', 'leaf']) {
          const src = parts.get(`${name}_${lod}_${p}`);
          if (!src) continue;
          const m = instanced(src, p === 'wood' ? woodMat : leafMat, items.length, lod === 0);
          m.name = `${name}_${lod}_${p}`;
          to.push(m);
          group.add(m);
        }
      }
      kinds.push(k);
    });
  };
  const trees = data.trees as unknown as [string, ...number[]][];
  make(['pine0', 'pine1'], trees.filter((t) => t[0] === 'pine').map((t) => t.slice(1) as number[]), 4);
  make(['cypress0'], trees.filter((t) => t[0] === 'cypress').map((t) => t.slice(1) as number[]), 1.2);
  make(['bush0', 'bush1'], data.bushes as unknown as number[][], 1);

  const { x0, z0, wide, deep } = solids.area;
  const heights = new THREE.DataTexture(solids.heights, wide + 1, deep + 1, THREE.RedFormat, THREE.FloatType);
  heights.needsUpdate = true;
  const cover = coverTexture(data, solids.area, ground.splat);
  const near = {
    uEye: { value: new THREE.Vector2() },
    uArea: { value: new THREE.Vector4(x0, z0, wide, deep) },
    uHeights: { value: heights },
    uCover: { value: cover },
    uGroundLight: { value: ground.light },
    uGroundSun: { value: ground.sun },
    uDense: { value: 1 }
  };
  const grass = makeGrass(leaves, near);
  const stones = makeStones([0, 1, 2].map((i) => parts.get(`stone${i}`)!), stoneMap, near);
  group.add(grass, ...stones);

  const last = { x: 1e9, z: 1e9, dx: 0, dz: 0, high: false };
  let lush = true;
  const dir = new THREE.Vector3();
  return {
    group,
    setDetail(amount) {
      near.uDense.value = amount;
      lush = amount > 0.05;
      grass.visible = lush && !last.high;
      (grass.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.round(GRASS_COUNT * Math.min(1, amount));
    },
    update(focus, camera, paved) {
      camera.getWorldDirection(dir);
      const l = Math.hypot(dir.x, dir.z) || 1;
      const dx = dir.x / l;
      const dz = dir.z / l;
      near.uEye.value.set(camera.position.x + dx * GRASS_BOX * 0.36, camera.position.z + dz * GRASS_BOX * 0.36);
      // From the rope and from the base nobody sees a blade of grass or a stone, and all trees are far away.
      const high = camera.position.y > HIGH;
      grass.visible = lush && !high && !paved;
      for (const s of stones) s.visible = !high && !paved;
      if (high === last.high && Math.hypot(focus.x - last.x, focus.z - last.z) < 1.5 && dx * last.dx + dz * last.dz > 0.985) return;
      last.x = focus.x;
      last.z = focus.z;
      last.dx = dx;
      last.dz = dz;
      last.high = high;
      for (const k of kinds) {
        let a = 0;
        let b = 0;
        const reach = high ? 0 : k.items[0]?.r < 1.6 ? 26 : NEAR;
        for (const it of k.items) {
          const x = it.x - camera.position.x;
          const z = it.z - camera.position.z;
          const d = Math.hypot(x, z);
          const list = d < reach ? k.near : k.far;
          // Far ones behind the camera are left out.
          if (d >= reach && x * dx + z * dz < d * 0.42 - 6) continue;
          const i = d < reach ? a++ : b++;
          for (const m of list) {
            it.matrix.toArray(m.instanceMatrix.array, i * 16);
            (m.geometry.getAttribute('aLight').array as Float32Array).set(it.light, i * 4);
          }
        }
        for (const [list, n] of [
          [k.near, a],
          [k.far, b]
        ] as [THREE.InstancedMesh[], number][]) {
          for (const m of list) {
            m.count = n;
            m.visible = n > 0;
            m.instanceMatrix.needsUpdate = true;
            m.geometry.getAttribute('aLight').needsUpdate = true;
          }
        }
      }
    }
  };
}

function plainPositions(m: THREE.Mesh): THREE.BufferGeometry {
  const g = m.geometry.clone();
  const src = g.getAttribute('position');
  const p = new Float32Array(src.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < src.count; i++) v.fromBufferAttribute(src, i).applyMatrix4(m.matrixWorld).toArray(p, i * 3);
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  return g;
}

/** Where grass (red) and loose stones (green) may lie: not on roads, floors or under walls. */
function coverTexture(data: LevelData, area: Stretch, splat: ImageData): THREE.Texture {
  // Half as fine as the painted map.
  const n = splat.width / 2;
  const rows = splat.height / 2;
  const c = document.createElement('canvas');
  c.width = n;
  c.height = rows;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, n, rows);
  g.fillStyle = '#000';
  const k = n / area.wide;
  const rect = (x: number, z: number, hx: number, hz: number, yaw: number, grow: number) => {
    g.save();
    g.translate((x - area.x0) * k, (z - area.z0) * k);
    g.rotate(-yaw);
    g.fillRect(-(hx + grow) * k, -(hz + grow) * k, (hx + grow) * 2 * k, (hz + grow) * 2 * k);
    g.restore();
  };
  for (const b of data.boxes) if (b[1] - b[4] < 40 && b[4] > 0.05 && Math.hypot(b[3], b[5]) < 60) rect(b[0], b[2], b[3], b[5], b[6], 0.12);
  for (const f of data.floors) rect(f[0], f[1], f[2], f[3], f[4], 0.25);
  for (const s of data.shelters) rect(s[0], s[1], s[2], s[3], 0, 0.1);
  const free = g.getImageData(0, 0, n, rows).data;
  const out = new Uint8Array(n * rows * 4);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < n; i++) {
      const o = (j * n + i) * 4;
      const p = (j * splat.width + i) * 8;
      const f = free[o] / 255;
      const grass = splat.data[p];
      const road = splat.data[p + 2];
      out[o] = grass * f * (1 - road / 255);
      out[o + 1] = Math.max(splat.data[p + 1], 90) * f * (1 - (road / 255) * 0.72);
      out[o + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(out, n, rows);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

const WRAP = /* glsl */ `
  uniform vec2 uEye; uniform vec4 uArea; uniform float uDense; uniform sampler2D uHeights, uCover, uGroundLight, uGroundSun;
  float groundAt( vec2 p ) {
    vec2 g = clamp( p - uArea.xy, vec2( 0.0 ), uArea.zw - .01 ); ivec2 i = ivec2( g ); vec2 f = g - vec2( i );
    float a = texelFetch( uHeights, i, 0 ).r, b = texelFetch( uHeights, i + ivec2( 1, 0 ), 0 ).r;
    float c = texelFetch( uHeights, i + ivec2( 0, 1 ), 0 ).r, d = texelFetch( uHeights, i + ivec2( 1, 1 ), 0 ).r;
    return f.x + f.y < 1.0 ? a + ( b - a ) * f.x + ( c - a ) * f.y : d + ( c - d ) * ( 1.0 - f.x ) + ( b - d ) * ( 1.0 - f.y );
  }
  vec2 wrapped( vec2 base, float size ) { return uEye + mod( base - uEye, size ) - size * .5; }
`;

const GRASS_COUNT = 9000;

/** Tufts that stay in place while the area they are drawn in moves along with the eye. */
function makeGrass(map: THREE.Texture, near: Record<string, THREE.IUniform>): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry();
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let q = 0; q < 3; q++) {
    const a = (q * Math.PI) / 3;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const o = pos.length / 3;
    for (const [x, y] of [
      [-0.5, 0],
      [0.5, 0],
      [0.5, 1],
      [-0.5, 1]
    ]) {
      pos.push(x * c, y, x * s);
      nor.push(0, 1, 0);
      uv.push(x + 0.5, 1 - y);
    }
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const spot = new Float32Array(GRASS_COUNT * 4);
  // Even spread with small random steps, shuffled so that fewer still cover everything.
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < GRASS_COUNT; i++) {
    spot[i * 4] = ((0.5 + i * 0.7548776662466927) % 1) * GRASS_BOX + (rnd() - 0.5) * 0.3;
    spot[i * 4 + 1] = ((0.5 + i * 0.5698402909980532) % 1) * GRASS_BOX + (rnd() - 0.5) * 0.3;
    spot[i * 4 + 2] = rnd();
    spot[i * 4 + 3] = rnd();
  }
  g.setAttribute('aSpot', new THREE.InstancedBufferAttribute(spot, 4));
  g.instanceCount = GRASS_COUNT;

  const m = new THREE.MeshLambertMaterial({ map, alphaTest: 0.38, side: THREE.DoubleSide, name: 'grass' });
  m.alphaToCoverage = true;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, weatherUniforms, near);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aSpot; varying vec4 vGrass; varying vec3 vAmb; varying vec3 vWPos;${SWAY}${WRAP}`)
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        vec2 at = wrapped( aSpot.xy, ${GRASS_BOX.toFixed(1)} );
        vec2 guv = ( at - uArea.xy ) / uArea.zw;
        float cover = texture2D( uCover, guv ).r;
        float eye = distance( at, cameraPosition.xz );
        float edge = 1.0 - smoothstep( .74, .98, max( abs( at.x - uEye.x ), abs( at.y - uEye.y ) ) / ${(GRASS_BOX / 2).toFixed(1)} );
        float patchy = sin( at.x * .7 + sin( at.y * .43 ) * 2.0 ) * sin( at.y * .61 + 1.3 ) * .5 + .5;
        float grow = smoothstep( .12, .78, cover + ( aSpot.z - .5 ) * .62 ) * edge;
        float ang = aSpot.z * 43.0;
        float kind = aSpot.w < .16 ? 3.0 : ( aSpot.w < .34 + .3 * ( 1.0 - patchy ) ? 2.0 : ( aSpot.w < .60 ? 1.0 : 0.0 ) );
        float tall = ( kind == 2.0 ? .74 : kind == 3.0 ? .36 : .46 ) * mix( .62, 1.25, fract( aSpot.z * 7.7 ) ) * ( .72 + .5 * patchy );
        vec3 size = vec3( mix( .52, .82, fract( aSpot.w * 9.1 ) ), tall, 0.0 ) * grow;
        mat2 turn = mat2( cos( ang ), sin( ang ), - sin( ang ), cos( ang ) );
        vec3 transformed = vec3( turn * position.xz * size.x, position.y * size.y ).xzy;
        transformed.xz += at;
        transformed.y += groundAt( at ) - .03;
        transformed = sway( transformed, vec3( at.x, 0.0, at.y ), position.y * position.y * tall * 1.5, aSpot.z );
        if ( grow < .06 ) transformed = vec3( 0.0, -50.0, 0.0 );
        vWPos = transformed;
        vGrass = vec4( position.y, aSpot.z, texture2D( uGroundSun, guv ).r, grow );
        vec3 lt = texture2D( uGroundLight, guv ).rgb;
        vAmb = max( lt * ${LIGHT_TOP.toFixed(2)} * 1.35, vec3( .16, .18, .20 ) );
        `
      )
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
         float kd = aSpot.w < .16 ? 3.0 : 9.0;`
      )
      .replace(
        '#include <fog_vertex>',
        `#include <fog_vertex>
         vMapUv = vec2( .5, .5 ) + ( vec2( mod( kind, 2.0 ), floor( kind * .5 ) ) + clamp( uv, .004, .996 ) ) * .25;`
      )
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3( ( aSpot.z - .5 ) * .5, 1.0, ( aSpot.w - .5 ) * .5 );');
    shader.vertexShader = shader.vertexShader.replace('float kd = aSpot.w < .16 ? 3.0 : 9.0;', '');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n#define SHELTER 1.0\nvarying vec4 vGrass; varying vec3 vAmb;${SHARED}`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal; float metalnessFactor = 0.0, roughnessFactor = 1.0;')
      .replace('#include <color_fragment>', 'float foot = mix( .55, 1.0, smoothstep( 0.0, .5, vGrass.x ) ); diffuseColor.rgb *= ( .96 + .42 * vGrass.y );')
      .replace('#include <normal_fragment_maps>', `${WEATHER}`)
      .replace('#include <lights_fragment_maps>', 'totalEmissiveRadiance += diffuseColor.rgb * vAmb * uBaked * foot;');
    throughLight(shader, 'foot');
    shader.fragmentShader = shader.fragmentShader.replace(
      'getDirectionalLightInfo( directionalLight, directLight );',
      'getDirectionalLightInfo( directionalLight, directLight );\n directLight.color *= vGrass.z * foot;'
    );
  };
  m.customProgramCacheKey = () => 'grass';
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'grass';
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return mesh;
}

const STONE_COUNT = 520;

function makeStones(src: THREE.Mesh[], map: THREE.Texture, near: Record<string, THREE.IUniform>): THREE.Mesh[] {
  return src.map((s, v) => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', s.geometry.getAttribute('position'));
    g.setAttribute('normal', s.geometry.getAttribute('normal'));
    g.setAttribute('uv', s.geometry.getAttribute('uv'));
    g.setAttribute('aLeaf', s.geometry.getAttribute('color'));
    g.setIndex(s.geometry.getIndex());
    const spot = new Float32Array(STONE_COUNT * 4);
    let seed = 91 + v * 977;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < STONE_COUNT; i++) {
      spot[i * 4] = rnd() * STONE_BOX;
      spot[i * 4 + 1] = rnd() * STONE_BOX;
      spot[i * 4 + 2] = rnd();
      spot[i * 4 + 3] = rnd();
    }
    g.setAttribute('aSpot', new THREE.InstancedBufferAttribute(spot, 4));
    g.instanceCount = STONE_COUNT;
    const m = new THREE.MeshLambertMaterial({ map, name: 'stones' });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, weatherUniforms, near);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nattribute vec4 aSpot, aLeaf; varying vec4 vGrass; varying vec3 vAmb; varying vec3 vWPos;${WRAP}`)
        .replace('#include <beginnormal_vertex>', 'float ang = aSpot.z * 43.0; mat2 turn = mat2( cos( ang ), sin( ang ), - sin( ang ), cos( ang ) ); vec3 objectNormal = vec3( turn * normal.xz, normal.y ).xzy;')
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
          vec2 at = wrapped( aSpot.xy, ${STONE_BOX.toFixed(1)} );
          vec2 guv = ( at - uArea.xy ) / uArea.zw;
          float cover = texture2D( uCover, guv ).g;
          float edge = 1.0 - smoothstep( .70, .98, max( abs( at.x - uEye.x ), abs( at.y - uEye.y ) ) / ${(STONE_BOX / 2).toFixed(1)} );
          float size = ( .018 + .085 * pow( aSpot.w, 5.0 ) + .02 * fract( aSpot.z * 5.3 ) ) * edge * step( aSpot.z * .92, cover ) * 1.25;
          vec3 transformed = vec3( turn * position.xz * size, position.y * size ).xzy;
          transformed.xz += at;
          transformed.y += groundAt( at ) + size * .18;
          if ( size < .004 ) transformed = vec3( 0.0, -50.0, 0.0 );
          vWPos = transformed;
          vGrass = vec4( aLeaf.r, aSpot.z, texture2D( uGroundSun, guv ).r, 1.0 );
          vAmb = texture2D( uGroundLight, guv ).rgb * ${LIGHT_TOP.toFixed(2)};`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n#define SHELTER 1.0\nvarying vec4 vGrass; varying vec3 vAmb;${SHARED}`)
        .replace('#include <color_fragment>', 'diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .28, .26, .22 ), .55 ) * ( .7 + .6 * vGrass.y );')
        .replace('#include <normal_fragment_maps>', `float metalnessFactor = 0.0, roughnessFactor = 1.0;${WEATHER}`)
        .replace(
          '#include <lights_fragment_begin>',
          THREE.ShaderChunk.lights_fragment_begin.replace(
            'getDirectionalLightInfo( directionalLight, directLight );',
            'getDirectionalLightInfo( directionalLight, directLight );\n directLight.color *= vGrass.z;'
          )
        )
        .replace('#include <lights_fragment_maps>', 'totalEmissiveRadiance += diffuseColor.rgb * vAmb * uBaked * vGrass.x;');
    };
    m.customProgramCacheKey = () => 'stones';
    const mesh = new THREE.Mesh(g, m);
    mesh.name = `stones${v}`;
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    return mesh;
  });
}
