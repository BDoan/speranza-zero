import * as THREE from 'three';
import { assets } from '../assets/loader';
import { HAND_LIGHT, LIGHT_TOP, SHARED, WEATHER, weatherUniforms } from './materials';

/**
 * Every surface of the valley lies in one stack of pictures, and every corner of a wall carries the number
 * of its surface. So a whole floor of a house, with its furniture, is one thing to draw.
 * The order is the one of KINDS in tools/art/build.py.
 */
export const KINDS = [
  'concrete', 'plate', 'corrugated', 'steel', 'stone', 'tiles', 'planks', 'plaster', 'cliff', 'asphalt',
  'marble', 'carpet', 'paper', 'panel', 'glaze', 'parquet', 'fittings', 'furniture0', 'furniture1', 'plain', 'lamp', 'glass', 'mains',
  'brick'
] as const;
type Kind = (typeof KINDS)[number];

/** Pictures only the ground uses. */
const EARTH = ['soil', 'grass', 'gravel', 'cobble'] as const;
type Earth = (typeof EARTH)[number];
/** Without a picture of their own: these share a white one. All but the first let light through. */
const BARE: readonly Kind[] = ['plain', 'lamp', 'glass', 'mains'];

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
  furniture1: { paint: 0, avg: 0 },
  brick: { paint: 1, avg: 0.15 }
};
/** The pictures of the stack from the bottom up. */
const PILE: readonly (Kind | Earth)[] = [...KINDS.filter((k) => k === 'plain' || !BARE.includes(k)), ...EARTH];
const SIZE = 1024;
const FINE = 512;

/** Left and right half of the furniture sheet are two surfaces. */
const HALVES: Partial<Record<Kind | Earth, [string, 0 | 1]>> = { furniture0: ['furniture', 0], furniture1: ['furniture', 1] };
/** Sheets of different things keep their places in finer steps than tiles do (`numbered` in tools/art/house_out.py). */
const SHEET_FROM = KINDS.indexOf('fittings');
const TILE_STEP = 1 / 512;
const SHEET_STEP = 1 / 16384;

/** What one sees under the sky: walls, ground, and the wood, cloth and leather of the stalls and benches in the town. */
export const OUTDOORS: readonly (Kind | Earth)[] = [...KINDS.slice(0, KINDS.indexOf('marble')), 'fittings', 'brick', ...EARTH];
/** The rest is only needed inside the houses. */
export const INDOORS: readonly (Kind | Earth)[] = KINDS.filter((k) => !BARE.includes(k) && !OUTDOORS.includes(k));

/** Where a surface lies in the stack. */
export const layerOf = (k: Kind | Earth): number => PILE.indexOf(BARE.includes(k as Kind) ? 'plain' : k);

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
    for (const t of [this.color, this.normal, this.data]) {
      renderer.initTexture(t);
      // From here on the small versions are drawn once, when all pictures are in (shrink).
      t.generateMipmaps = false;
    }
    const kind = KINDS.map((k) => {
      const l = LOOK[k];
      const special = k === 'lamp' ? 1 : k === 'glass' ? 2 : k === 'mains' ? 3 : 0;
      return new THREE.Vector4(layerOf(k), l?.avg ?? 0, l?.paint ?? 1, special);
    });
    this.uniforms = { uColorA: { value: this.color }, uNormalA: { value: this.normal }, uDataA: { value: this.data }, uKind: { value: kind } };
    const white = layerOf('plain');
    this.put(this.color, white, flat(SIZE, 255, 255, 255));
    this.put(this.normal, white, flat(SIZE, 128, 128, 255));
    this.put(this.data, white, flat(FINE, 255, 217, 0));
  }

  /** Loads surfaces into their layers. */
  public async load(kinds: readonly (Kind | Earth)[]): Promise<void> {
    await Promise.all(
      kinds.map(async (k) => {
        const [name, half] = HALVES[k] ?? [k, undefined];
        const layer = layerOf(k);
        const get = async (to: THREE.DataArrayTexture, end: string, size: number) => this.put(to, layer, await assets.picture(`tex/${name}_${end}.webp`, size, half));
        await Promise.all([get(this.color, 'c', SIZE), get(this.normal, 'n', SIZE), EARTH.includes(k as Earth) ? null : get(this.data, 'd', FINE)]);
      })
    );
    for (const t of [this.color, this.normal, this.data]) this.shrink(t);
  }

  private put(to: THREE.DataArrayTexture, layer: number, im: ImageBitmap | HTMLCanvasElement): void {
    const from = new THREE.Texture(im as unknown as HTMLImageElement);
    from.flipY = false;
    from.format = to.format;
    this.renderer.copyTextureToTexture(from, to, null, new THREE.Vector3(0, 0, layer));
    if ('close' in im) im.close();
  }

  /** Makes the small versions of all layers. */
  private shrink(t: THREE.DataArrayTexture): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    this.renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, (this.renderer.properties.get(t) as { __webglTexture: WebGLTexture }).__webglTexture);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    this.renderer.state.unbindTexture();
  }
}

/** Room for a stack of pictures that arrive one by one. */
function empty(size: number, format: THREE.PixelFormat, srgb: boolean, aniso: number): THREE.DataArrayTexture {
  const t = new THREE.DataArrayTexture(null, size, size, PILE.length);
  t.format = format;
  t.type = THREE.UnsignedByteType;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = aniso;
  t.unpackAlignment = 4;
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
  /** The light of what only burns with the mains on, or as long as no film runs. */
  main?: THREE.Texture;
  /** What a screen throws back into the hall. */
  film?: THREE.Texture;
  /** `main` goes on floor by floor. */
  sale?: boolean;
}

const FRAGMENT_HEAD = /* glsl */ `
#include <common>
#define SHELTER smoothstep( .10, .26, bakedSky.g )
uniform float uLamps;
varying vec2 vTile;
vec3 surfaceData, bakedSky, bakedLamp, bakedMain;
#ifdef FILM
  uniform float uHall;
  uniform vec3 uFilm;
  float bakedFilm;
  #define MAINS_ON uHall
#elif defined( SALE )
  uniform vec2 uSale;
  float saleAt( float y ) { return smoothstep( - .6, .6, y - uSale.x ) * uSale.y; }
  #define MAINS_ON saleAt( vWPos.y )
#else
  #define MAINS_ON mainsAt( vWPos.x )
#endif
float bakedSun;
#ifdef SHEET
  uniform sampler2D uSheet;
#else
  uniform mediump sampler2DArray uColorA, uNormalA, uDataA;
  uniform vec4 uKind[ ${KINDS.length} ];
  vec4 kind;
  mat3 tileFrame( vec3 eye, vec3 n, vec2 uv ) {
    vec3 q0 = dFdx( eye ), q1 = dFdy( eye );
    vec2 s0 = dFdx( uv ), s1 = dFdy( uv );
    vec3 a = cross( q1, n ), b = cross( n, q0 );
    vec3 t = a * s0.x + b * s1.x, v = a * s0.y + b * s1.y;
    float d = max( dot( t, t ), dot( v, v ) );
    float k = d == 0.0 ? 0.0 : inversesqrt( d );
    return mat3( t * k, v * k, n );
  }
#endif
#ifdef PIECES
  varying vec4 vSky;
  varying vec3 vGlow;
  #ifdef MAINS
    varying vec4 vMain;
  #endif
#else
  uniform sampler2D uSunMask;
  #ifdef LAMPS
    uniform sampler2D uLampMap;
  #endif
  #ifdef MAINS
    uniform sampler2D uMainMap;
  #endif
  #ifdef FILM
    uniform sampler2D uFilmMap;
  #endif
#endif
${SHARED}`;

const FRAGMENT_MAP = /* glsl */ `
vec3 paint = pow( vColor.rgb, vec3( 2.2 ) );
bakedMain = vec3( 0.0 );
#ifdef PIECES
  bakedSky = vSky.rgb;
  bakedLamp = vGlow;
  bakedSun = vSky.a;
  #ifdef MAINS
    bakedMain = vMain.rgb;
  #endif
  #ifdef FILM
    bakedFilm = vMain.a;
  #endif
#else
  bakedSky = texture2D( lightMap, vLightMapUv ).rgb;
  bakedSun = texture2D( uSunMask, vLightMapUv ).r;
  #ifdef LAMPS
    bakedLamp = texture2D( uLampMap, vLightMapUv ).rgb;
  #else
    bakedLamp = vec3( 0.0 );
  #endif
  #ifdef MAINS
    bakedMain = texture2D( uMainMap, vLightMapUv ).rgb;
  #endif
  #ifdef FILM
    bakedFilm = texture2D( uFilmMap, vLightMapUv ).g;
  #endif
#endif
#ifdef SHEET
  diffuseColor *= texture2D( uSheet, vTile );
  #ifdef CUT
    if ( diffuseColor.a < .42 ) discard;
    diffuseColor.a = 1.0;
    surfaceData = vec3( 0.0, .55, .5 );
  #else
    surfaceData = vec3( 0.0, .8, 0.0 );
  #endif
  diffuseColor.rgb *= paint;
#else
  kind = uKind[ int( vColor.a * 255.0 + .5 ) ];
  vec3 at = vec3( vTile, kind.x );
  surfaceData = texture( uDataA, at ).rgb;
  diffuseColor.rgb = texture( uColorA, at ).rgb;
  if ( kind.y > 0.0 ) {
    float macro = texture( uColorA, vec3( vTile * .125 + .37, kind.x ) ).g * .6 + texture( uColorA, vec3( vTile * .0625 + .11, kind.x ) ).g * .4;
    diffuseColor.rgb *= clamp( .52 + .48 * macro / kind.y, .6, 1.4 );
  }
  diffuseColor.rgb *= mix( vec3( 1.0 ), paint, max( surfaceData.r, kind.z ) );
  #if defined( MAINS ) && ! defined( PIECES )
    // What has no place of its own in the light pictures lies in the corner that is always open sky. There is none in here.
    if ( kind.w > .5 ) { bakedSky = vec3( .02 ); bakedLamp = bakedMain = vec3( 0.0 ); bakedSun = 0.0; }
    #ifdef FILM
      if ( kind.w > .5 ) bakedFilm = 0.0;
    #endif
  #endif
  if ( kind.w > 2.5 ) { totalEmissiveRadiance += paint * 2.4 * MAINS_ON; diffuseColor.rgb = paint * .22 + .02; surfaceData = vec3( 0.0, .4, 0.0 ); }
  else if ( kind.w > 1.5 ) { diffuseColor.rgb = vec3( .0116, .0185, .0222 ); surfaceData = vec3( 0.0, .12, .25 ); }
  else if ( kind.w > .5 ) totalEmissiveRadiance += paint * 3.2 * uLamps;
#endif
`;

const FRAGMENT_NORMAL = /* glsl */ `
#ifndef SHEET
  vec3 bump = vec3( texture( uNormalA, at ).rg * 2.0 - 1.0, 0.0 );
  bump.z = sqrt( max( 0.0, 1.0 - dot( bump.xy, bump.xy ) ) );
  normal = normalize( tileFrame( - vViewPosition, normal, vTile ) * bump );
#endif
${WEATHER}`;

const FRAGMENT_LIGHT = /* glsl */ `
// Even the darkest corner keeps a little light, in a storm too: the screen is small and often in the sun.
vec3 skyLight = max( bakedSky * ${(Math.PI * LIGHT_TOP).toFixed(4)} * uBaked, vec3( .23, .25, .28 ) );
irradiance += skyLight;
vec3 lampLight = bakedLamp * ${LIGHT_TOP.toFixed(2)} * uLamps;
#ifdef MAINS
  lampLight += bakedMain * ${LIGHT_TOP.toFixed(2)} * MAINS_ON;
#endif
#ifdef FILM
  lampLight += bakedFilm * ${LIGHT_TOP.toFixed(2)} * uFilm;
#endif
irradiance += lampLight * PI;
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
  // Deep in a house shiny things mirror the room, which is about as bright as the light that falls on them.
  #ifdef MAINS
    radiance += skyLight * RECIPROCAL_PI;
  #else
    radiance += mix( skyLight * RECIPROCAL_PI, getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ), smoothstep( .015, .17, dot( bakedSky, vec3( .333 ) ) ) );
  #endif
  // Lamps are mirrored only roughly: as if they came from everywhere, more so from above.
  radiance += lampLight * ( .55 + .45 * inverseTransformDirection( reflect( - geometryViewDir, geometryNormal ), viewMatrix ).y );
#endif
`;

function build(name: string, stack: SurfaceStack | null, baked: Baked | null, sheet?: THREE.Texture, mains = !!baked?.main, film = !!baked?.film, sale = !!baked?.sale): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ name, vertexColors: true, lightMap: baked?.light ?? null });
  const defines: Record<string, string> = {};
  if (!baked) defines.PIECES = '';
  if (baked?.lamp) defines.LAMPS = '';
  if (mains) defines.MAINS = '';
  if (film) defines.FILM = '';
  if (sale) defines.SALE = '';
  if (sheet) defines.SHEET = '';
  if (name === 'iron') defines.CUT = '';
  m.defines = { ...m.defines, ...defines };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, weatherUniforms, stack?.uniforms);
    if (sheet) shader.uniforms.uSheet = { value: sheet };
    if (baked) shader.uniforms.uSunMask = { value: baked.sun };
    if (baked?.lamp) shader.uniforms.uLampMap = { value: baked.lamp };
    if (baked?.main) shader.uniforms.uMainMap = { value: baked.main };
    if (baked?.film) shader.uniforms.uFilmMap = { value: baked.film };
    const step = sheet ? SHEET_STEP.toString() : `( abs( color.a * 255.0 - ${(SHEET_FROM + 1).toFixed(1)} ) < 1.5 ? ${SHEET_STEP} : ${TILE_STEP} )`;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vWPos;\nvarying vec2 vTile;
         #ifdef PIECES
           attribute vec4 sky;
           attribute vec4 glow;
           varying vec4 vSky;
           varying vec3 vGlow;
           #ifdef MAINS
             attribute vec4 mains;
             varying vec4 vMain;
           #endif
         #endif`
      )
      .replace(
        '#include <fog_vertex>',
        `#include <fog_vertex>\n vWPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\n vTile = uv * ${step};
         #ifdef PIECES
           vSky = vec4( pow( sky.rgb, vec3( 2.2 ) ), sky.a );
           vGlow = pow( glow.rgb, vec3( 2.2 ) );
           #ifdef MAINS
             vMain = pow( mains, vec4( 2.2 ) );
           #endif
         #endif`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAGMENT_HEAD)
      .replace('#include <map_fragment>', FRAGMENT_MAP)
      .replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = surfaceData.g;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = surfaceData.b;')
      .replace('#include <normal_fragment_maps>', FRAGMENT_NORMAL)
      .replace(
        '#include <lights_fragment_begin>',
        THREE.ShaderChunk.lights_fragment_begin.replace(
          'getDirectionalLightInfo( directionalLight, directLight );',
          'getDirectionalLightInfo( directionalLight, directLight );\n directLight.color *= bakedSun;'
        )
      )
      .replace('#include <lights_fragment_maps>', FRAGMENT_LIGHT)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${HAND_LIGHT}`);
  };
  m.customProgramCacheKey = () => `building ${Object.keys(defines).join(' ')}`;
  return m;
}

/** Walls, roofs, stairs: everything a building is made of. */
export const buildingMaterial = (stack: SurfaceStack, baked: Baked): THREE.MeshStandardMaterial => build('building', stack, baked);

/** Furniture. It carries its light at its corners (`sky`, `glow`, `mains` with that of a film in its fourth part) instead of in a picture. */
export const pieceMaterial = (stack: SurfaceStack, { main, film, sale }: { main?: boolean; film?: boolean; sale?: boolean }): THREE.MeshStandardMaterial => build('piece', stack, null, undefined, !!main, !!film, !!sale);

/** Signs, paint marks and stains that lie on other surfaces. */
export function decalMaterial(sheet: THREE.Texture, baked: Baked): THREE.MeshStandardMaterial {
  const m = build('decal', null, baked, sheet);
  m.transparent = true;
  m.depthWrite = false;
  m.polygonOffset = true;
  m.polygonOffsetFactor = -2;
  m.polygonOffsetUnits = -2;
  return m;
}

/** Wrought iron: a picture with holes, seen from both sides. */
export function ironMaterial(sheet: THREE.Texture, baked: Baked): THREE.MeshStandardMaterial {
  const m = build('iron', null, baked, sheet);
  m.side = THREE.DoubleSide;
  return m;
}

/**
 * The round windows of the machine hall. Behind them lies the lake: light that falls through its waves,
 * and now and then something large that swims past (`lakeUniforms.uSwim`).
 */
export const lakeUniforms = {
  /** Where the swimmer is: x and z, how long it is, and which way it goes (1 or -1). */
  uSwim: { value: new THREE.Vector4(0, 0, 0, 1) }
};

export function lakeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'lake',
    uniforms: { uTime: weatherUniforms.uTime, uBaked: weatherUniforms.uBaked, uSwim: lakeUniforms.uSwim },
    vertexShader: `varying vec3 vW; varying vec3 vN; void main() { vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; vN = mat3( modelMatrix ) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN; uniform float uTime; uniform vec3 uBaked; uniform vec4 uSwim;
      float hash12( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * .1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
      float vnoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
        return mix( mix( hash12( i ), hash12( i + vec2( 1, 0 ) ), f.x ), mix( hash12( i + vec2( 0, 1 ) ), hash12( i + vec2( 1, 1 ) ), f.x ), f.y ); }
      // Bright lines where the waves above bundle the light.
      float net( vec2 p ) {
        float s = 0.0, a = 1.0;
        for ( int i = 0; i < 3; i ++ ) {
          float n = vnoise( p + vec2( uTime * .22, uTime * .17 ) * ( i == 1 ? -1.0 : 1.0 ) );
          s += a * ( 1.0 - abs( 2.0 * n - 1.0 ) );
          p = mat2( .8, .6, -.6, .8 ) * p * 1.7 + 5.2;
          a *= .6;
        }
        return s / 1.96;
      }
      void main() {
        vec3 ray = normalize( vW - cameraPosition );
        vec3 n = normalize( vN );
        // What one sees lies a little behind the glass.
        vec3 at = vW + ray * .9 / max( .25, abs( dot( ray, n ) ) );
        vec2 p = abs( n.y ) > .5 ? at.xz : at.xy * vec2( 1.0, -1.0 );
        float light = pow( net( p * .85 ), 4.0 );
        vec3 c = vec3( .020, .150, .145 ) + vec3( .10, .62, .54 ) * ( .30 + 1.9 * light );
        // A back, and a tail that swings.
        if ( uSwim.z > 0.0 ) {
          vec2 q = vec2( ( p.x - uSwim.x ) * uSwim.w, p.y - uSwim.y ) / uSwim.z;
          q.y += sin( q.x * 5.0 + uTime * 2.2 ) * .10 * smoothstep( .3, -1.0, q.x );
          float body = .23 * sqrt( max( 0.0, 1.0 - pow( ( q.x - .15 ) / .85, 2.0 ) ) ) * smoothstep( -1.0, .1, q.x );
          float tail = q.x < -.55 ? .30 * smoothstep( -.55, -.95, q.x ) * step( -1.05, q.x ) : 0.0;
          float fin = q.x > .0 && q.x < .35 ? ( .35 - q.x ) * 1.15 : 0.0;
          float w = max( body + fin, tail );
          c *= 1.0 - .90 * smoothstep( .05, -.05, abs( q.y ) - w );
        }
        gl_FragColor = vec4( c * uBaked, 1.0 );
      }`
  });
}

/** Water, glass and lamps throw no shadow: which corners belong to them. */
export const seeThrough = (g: THREE.BufferGeometry, corner: number): boolean => BARE.indexOf(KINDS[Math.round(g.getAttribute('color').getW(corner) * 255)]) > 0;
