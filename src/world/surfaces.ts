import * as THREE from 'three';
import { assets } from '../assets/loader';
import { HAND_LIGHT, LIGHT_TOP, SHARED, WEATHER, weatherUniforms } from './materials';

/**
 * Every surface of the buildings lies in one stack of pictures, and every corner of a wall carries the number
 * of its surface. So a whole floor of a house, with its furniture, is one thing to draw.
 * The order is the one of KINDS in tools/art/build.py.
 */
export const KINDS = [
  'concrete', 'plate', 'corrugated', 'steel', 'stone', 'tiles', 'planks', 'plaster', 'cliff', 'asphalt',
  'marble', 'carpet', 'paper', 'panel', 'glaze', 'parquet', 'fittings', 'furniture0', 'furniture1', 'plain', 'lamp', 'glass'
] as const;
type Kind = (typeof KINDS)[number];

/**
 * paint: how the corner colour is used. 0 follows the red channel of the data picture (paint worn off to rust), 1 colours everything.
 * avg: average brightness, for large slow changes that hide the repeats. 0 for sheets where every spot is a different thing.
 */
const LOOK: Partial<Record<Kind, { paint: 0 | 1; avg: number }>> = {
  concrete: { paint: 0, avg: 0.25 },
  plate: { paint: 0, avg: 0.43 },
  corrugated: { paint: 0, avg: 0.31 },
  steel: { paint: 0, avg: 0.13 },
  stone: { paint: 1, avg: 0.21 },
  tiles: { paint: 1, avg: 0.12 },
  planks: { paint: 1, avg: 0.175 },
  plaster: { paint: 0, avg: 0.41 },
  cliff: { paint: 1, avg: 0.2 },
  asphalt: { paint: 0, avg: 0.115 },
  marble: { paint: 1, avg: 0 },
  carpet: { paint: 0, avg: 0 },
  paper: { paint: 0, avg: 0 },
  panel: { paint: 1, avg: 0 },
  glaze: { paint: 0, avg: 0 },
  parquet: { paint: 1, avg: 0 },
  fittings: { paint: 0, avg: 0 },
  furniture0: { paint: 0, avg: 0 },
  furniture1: { paint: 0, avg: 0 }
};
/** Things without a picture share a white one. */
const WHITE = KINDS.indexOf('plain');
const LAYERS = WHITE + 1;
const SIZE = 1024;
const FINE = 512;

/** What is on which layer when it is not simply the picture of that name: left and right half of the furniture sheet. */
const HALVES: Partial<Record<Kind, [string, 0 | 1]>> = { furniture0: ['furniture', 0], furniture1: ['furniture', 1] };

export const OUTDOORS = KINDS.slice(0, 10);
export const INDOORS = KINDS.slice(10, WHITE);

/** The stack: colour, normal (two channels) and data (paint mask, roughness, metal) of every surface. */
export class SurfaceStack {
  public readonly color: THREE.DataArrayTexture;
  public readonly normal: THREE.DataArrayTexture;
  public readonly data: THREE.DataArrayTexture;
  public readonly uniforms: Record<string, { value: unknown }>;

  constructor(private renderer: THREE.WebGLRenderer, aniso: number) {
    this.color = empty(SIZE, THREE.RGBAFormat, true, aniso);
    this.normal = empty(SIZE, THREE.RGFormat, false, aniso);
    this.data = empty(FINE, THREE.RGBAFormat, false, 2);
    const kind = KINDS.map((k) => {
      const l = LOOK[k];
      const special = k === 'lamp' ? 1 : k === 'glass' ? 2 : 0;
      return new THREE.Vector4(Math.min(KINDS.indexOf(k), WHITE), l?.avg ?? 0, l?.paint ?? 1, special);
    });
    this.uniforms = { uColorA: { value: this.color }, uNormalA: { value: this.normal }, uDataA: { value: this.data }, uKind: { value: kind } };
    this.put(this.color, WHITE, flat(SIZE, 255, 255, 255));
    this.put(this.normal, WHITE, flat(SIZE, 128, 128, 255));
    this.put(this.data, WHITE, flat(FINE, 255, 217, 0));
  }

  /** Loads surfaces into their layers. */
  public async load(kinds: readonly Kind[]): Promise<void> {
    await Promise.all(
      kinds.map(async (k) => {
        const [name, half] = HALVES[k] ?? [k, undefined];
        const part = half === undefined ? undefined : half;
        const [c, n, d] = await Promise.all([
          assets.picture(`tex/${name}_c.webp`, SIZE, part),
          assets.picture(`tex/${name}_n.webp`, SIZE, part),
          assets.picture(`tex/${name}_d.webp`, FINE, part)
        ]);
        const layer = KINDS.indexOf(k);
        this.put(this.color, layer, c);
        this.put(this.normal, layer, n);
        this.put(this.data, layer, d);
      })
    );
    for (const t of [this.color, this.normal, this.data]) this.shrink(t);
  }

  private put(to: THREE.DataArrayTexture, layer: number, im: ImageBitmap | HTMLCanvasElement): void {
    const from = new THREE.Texture(im as unknown as HTMLImageElement);
    this.renderer.copyTextureToTexture(from, to, null, new THREE.Vector3(0, 0, layer));
    if ('close' in im) im.close();
  }

  /** Makes the small versions of all layers. */
  private shrink(t: THREE.DataArrayTexture): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    this.renderer.initTexture(t);
    this.renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, (this.renderer.properties.get(t) as { __webglTexture: WebGLTexture }).__webglTexture);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    this.renderer.state.unbindTexture();
  }
}

/** Room for a stack of pictures that arrive one by one. */
function empty(size: number, format: THREE.PixelFormat, srgb: boolean, aniso: number): THREE.DataArrayTexture {
  const t = new THREE.DataArrayTexture(null, size, size, LAYERS);
  t.format = format;
  t.type = THREE.UnsignedByteType;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = aniso;
  t.unpackAlignment = 4;
  // Room for the small versions is made with the texture; they are drawn once all pictures are in (shrink).
  t.generateMipmaps = true;
  t.source.dataReady = false;
  t.needsUpdate = true;
  return t;
}

function flat(size: number, r: number, g: number, b: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d')!;
  x.fillStyle = `rgb(${r},${g},${b})`;
  x.fillRect(0, 0, size, size);
  return c;
}

export interface Baked {
  light: THREE.Texture;
  sun: THREE.Texture;
  /** The light of lamps, where a building has its own picture for it. */
  lamp?: THREE.Texture;
}

/** Brightest light of lamps the pictures hold (LAMP_TOP in tools/art/light.py). */
export const LAMP_TOP = 2.2;

const FRAGMENT_HEAD = /* glsl */ `
#include <common>
#define SHELTER smoothstep( .10, .26, bakedSky.g )
uniform mediump sampler2DArray uColorA, uNormalA, uDataA;
uniform vec4 uKind[ ${KINDS.length} ];
uniform float uLamps;
varying vec2 vTile;
vec4 kind;
vec3 surfaceData;
vec3 bakedSky, bakedLamp;
float bakedSun;
#ifdef PIECES
  varying vec4 vSky;
  varying vec3 vGlow;
#else
  uniform sampler2D uSunMask;
  #ifdef LAMPS
    uniform sampler2D uLampMap;
  #endif
#endif
mat3 tileFrame( vec3 eye, vec3 n, vec2 uv ) {
  vec3 q0 = dFdx( eye ), q1 = dFdy( eye );
  vec2 s0 = dFdx( uv ), s1 = dFdy( uv );
  vec3 a = cross( q1, n ), b = cross( n, q0 );
  vec3 t = a * s0.x + b * s1.x, v = a * s0.y + b * s1.y;
  float d = max( dot( t, t ), dot( v, v ) );
  float k = d == 0.0 ? 0.0 : inversesqrt( d );
  return mat3( t * k, v * k, n );
}
${SHARED}`;

const FRAGMENT_MAP = /* glsl */ `
kind = uKind[ int( vColor.a * 255.0 + .5 ) ];
vec3 at = vec3( vTile, kind.x );
vec3 paint = pow( vColor.rgb, vec3( 2.2 ) );
surfaceData = texture( uDataA, at ).rgb;
diffuseColor.rgb = texture( uColorA, at ).rgb;
if ( kind.y > 0.0 ) {
  float macro = texture( uColorA, vec3( vTile * .131 + .37, kind.x ) ).g * .6 + texture( uColorA, vec3( vTile * .043 + .11, kind.x ) ).g * .4;
  diffuseColor.rgb *= clamp( .52 + .48 * macro / kind.y, .6, 1.4 );
}
diffuseColor.rgb *= mix( vec3( 1.0 ), paint, max( surfaceData.r, kind.z ) );
#ifdef PIECES
  bakedSky = vSky.rgb;
  bakedLamp = vGlow;
  bakedSun = vSky.a;
#else
  bakedSky = texture2D( lightMap, vLightMapUv ).rgb;
  bakedSun = texture2D( uSunMask, vLightMapUv ).r;
  #ifdef LAMPS
    bakedLamp = texture2D( uLampMap, vLightMapUv ).rgb;
  #else
    bakedLamp = vec3( 0.0 );
  #endif
#endif
if ( kind.w > 1.5 ) { diffuseColor.rgb = vec3( .0116, .0185, .0222 ); surfaceData = vec3( 0.0, .12, .25 ); }
else if ( kind.w > .5 ) totalEmissiveRadiance += paint * 3.2 * uLamps;
`;

const FRAGMENT_LIGHT = /* glsl */ `
// Even the darkest corner keeps a little light: the screen is small and often in the sun.
irradiance += max( bakedSky * ${(Math.PI * LIGHT_TOP).toFixed(4)}, vec3( .15, .19, .24 ) ) * uBaked;
vec3 lampLight = bakedLamp * ${LAMP_TOP.toFixed(2)} * uLamps;
irradiance += lampLight * PI;
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
  radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ) * smoothstep( .015, .17, dot( bakedSky, vec3( .333 ) ) );
  // Lamps are mirrored only roughly: as if they came from everywhere, more so from above.
  radiance += lampLight * ( .55 + .45 * reflect( - geometryViewDir, geometryNormal ).y );
#endif
`;

/**
 * The material of all buildings. `pieces`: furniture that carries its light at its corners instead of in a picture.
 */
export function buildingMaterial(stack: SurfaceStack, baked: Baked | null): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ name: baked ? 'building' : 'pieces', vertexColors: true, lightMap: baked?.light ?? null });
  const lamps = !!baked?.lamp;
  m.defines = { ...m.defines, ...(baked ? {} : { PIECES: '' }), ...(lamps ? { LAMPS: '' } : {}) };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, weatherUniforms, stack.uniforms);
    if (baked) shader.uniforms.uSunMask = { value: baked.sun };
    if (lamps) shader.uniforms.uLampMap = { value: baked!.lamp };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vWPos;\nvarying vec2 vTile;
         #ifdef PIECES
           attribute vec4 sky;
           attribute vec4 glow;
           varying vec4 vSky;
           varying vec3 vGlow;
         #endif`
      )
      .replace(
        '#include <fog_vertex>',
        `#include <fog_vertex>\n vWPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\n vTile = uv;
         #ifdef PIECES
           vSky = vec4( pow( sky.rgb, vec3( 2.2 ) ), sky.a );
           vGlow = pow( glow.rgb, vec3( 2.2 ) );
         #endif`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAGMENT_HEAD)
      .replace('#include <map_fragment>', FRAGMENT_MAP)
      .replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = surfaceData.g;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = surfaceData.b;')
      .replace(
        '#include <normal_fragment_maps>',
        `vec3 bump = vec3( texture( uNormalA, at ).rg * 2.0 - 1.0, 0.0 );
         bump.z = sqrt( max( 0.0, 1.0 - dot( bump.xy, bump.xy ) ) );
         normal = normalize( tileFrame( - vViewPosition, normal, vTile ) * bump );\n${WEATHER}`
      )
      .replace(
        '#include <lights_fragment_begin>',
        THREE.ShaderChunk.lights_fragment_begin.replace(
          'getDirectionalLightInfo( directionalLight, directLight );',
          'getDirectionalLightInfo( directionalLight, directLight );\n directLight.color *= bakedSun;'
        )
      )
      .replace('#include <lights_fragment_maps>', FRAGMENT_LIGHT + HAND_LIGHT);
  };
  m.customProgramCacheKey = () => `building-${baked ? (lamps ? 'lamps' : 'light') : 'pieces'}`;
  return m;
}
