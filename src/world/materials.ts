import * as THREE from 'three';

/** Direction to the sun. The art tools bake the light with the same numbers (tools/art/ground.py). */
const EL = (25 * Math.PI) / 180;
export const SUN_DIR = new THREE.Vector3(0.8 * Math.cos(EL), Math.sin(EL), 0.6 * Math.cos(EL)).normalize();

/** Brightest light the baked pictures hold (TOP in tools/art/light.py). */
export const LIGHT_TOP = 2.2;

/** Values every outdoor surface shares, so weather can change the whole valley at once. */
export const weatherUniforms = {
  uSnow: { value: 0 },
  uWet: { value: 0 },
  uBaked: { value: new THREE.Color(1, 1, 1) },
  uSunShare: { value: 1 },
  uTime: { value: 0 },
  uWind: { value: new THREE.Vector2(0.12, 0.05) }
};

let fogReady = false;

/** Haze that is warm towards the sun and cool away from it. Must run before any material compiles. */
export function installHaze(): void {
  if (fogReady) return;
  fogReady = true;
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogRay;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n vFogRay = ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).xyz;\n#endif';
  C.fog_pars_fragment = `
#ifdef USE_FOG
  uniform vec3 fogColor;
  uniform float fogDensity;
  varying vec3 vFogRay;
  vec4 haze( vec3 ray ) {
    float d = length( ray );
    vec3 dir = ray / max( d, 1e-3 );
    float low = exp( - max( cameraPosition.y + ray.y * .5, 0.0 ) * .006 );
    float f = 1.0 - exp( - d * fogDensity * ( .35 + .65 * low ) );
    float s = max( dot( dir, vec3( ${SUN_DIR.x.toFixed(5)}, ${SUN_DIR.y.toFixed(5)}, ${SUN_DIR.z.toFixed(5)} ) ), 0.0 );
    vec3 c = fogColor * mix( vec3( .90, .98, 1.10 ), vec3( 1.55, 1.18, .82 ), pow( s, 5.0 ) );
    return vec4( c, f );
  }
#endif`;
  C.fog_fragment = `
#ifdef USE_FOG
  vec4 hz = haze( vFogRay );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, hz.rgb, hz.a );
#endif`;
}

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];

export const SHARED = /* glsl */ `
uniform float uSnow;
uniform float uWet;
uniform vec3 uBaked;
varying vec3 vWPos;
float hash12( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * .1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float vnoise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( hash12( i ), hash12( i + vec2( 1, 0 ) ), f.x ), mix( hash12( i + vec2( 0, 1 ) ), hash12( i + vec2( 1, 1 ) ), f.x ), f.y );
}
`;

/** Snow on what faces up, rain on everything. Uses the final normal. */
export const WEATHER = /* glsl */ `
  if ( uSnow > 0.0 || uWet > 0.0 ) {
    vec3 upN = inverseTransformDirection( normal, viewMatrix );
    float flake = vnoise( vWPos.xz * .55 ) * .6 + vnoise( vWPos.xz * 2.7 + vWPos.y ) * .4;
    float snow = uSnow * smoothstep( .34, .72, upN.y * ( .72 + .5 * flake ) ) * SHELTER;
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .80, .85, .92 ), snow );
    roughnessFactor = mix( roughnessFactor, .82, snow );
    metalnessFactor *= 1.0 - snow;
    float wet = uWet * SHELTER;
    diffuseColor.rgb *= 1.0 - .42 * wet * ( 1.0 - metalnessFactor );
    float puddle = wet * smoothstep( .93, .99, upN.y ) * smoothstep( .50, .72, vnoise( vWPos.xz * .33 + 7.0 ) );
    roughnessFactor = mix( roughnessFactor, mix( .42, .06, puddle ), wet );
    normal = normalize( mix( normal, normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ), puddle * .85 ) );
  }
`;

/** Baked light: the picture carries sky light and bounces; a second one says where the sun gets through. */
export function bakedLight(shader: Shader, sunMask: THREE.Texture, maskUv = 'vLightMapUv'): void {
  shader.uniforms.uSunMask = { value: sunMask };
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform sampler2D uSunMask;\nfloat sunMask; float bakedGrey;')
    .replace(
      '#include <lights_fragment_begin>',
      `sunMask = texture2D( uSunMask, ${maskUv} ).r;\n` +
        THREE.ShaderChunk.lights_fragment_begin.replace(
          'getDirectionalLightInfo( directionalLight, directLight );',
          'getDirectionalLightInfo( directionalLight, directLight );\n directLight.color *= sunMask;'
        )
    )
    .replace(
      '#include <lights_fragment_maps>',
      THREE.ShaderChunk.lights_fragment_maps
        .replace('irradiance += lightMapIrradiance;', 'lightMapIrradiance *= uBaked; bakedGrey = dot( lightMapTexel.rgb, vec3( .333 ) ); irradiance += lightMapIrradiance;')
        .replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '')
        .replace(
          'radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );',
          'radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ) * smoothstep( .015, .17, bakedGrey );'
        )
    );
}

function worldPos(shader: Shader): void {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
    .replace('#include <fog_vertex>', '#include <fog_vertex>\n vWPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
}

export interface SurfaceMaps {
  color: THREE.Texture;
  normal?: THREE.Texture;
  data?: THREE.Texture;
}

export interface Baked {
  light: THREE.Texture;
  sun: THREE.Texture;
}

/**
 * A wall, sheet or stone of the valley. `paint`: how the corner colour is used: 'map' follows the
 * red channel of the data picture (paint worn off to rust), 'all' colours everything.
 */
export function surfaceMaterial(name: string, maps: SurfaceMaps, baked: Baked, paint: 'map' | 'all', average = 0.5): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    name,
    map: maps.color,
    normalMap: maps.normal ?? null,
    roughnessMap: maps.data ?? null,
    metalnessMap: maps.data ?? null,
    roughness: maps.data ? 1 : 0.86,
    metalness: maps.data ? 1 : 0,
    lightMap: baked.light,
    lightMapIntensity: Math.PI * LIGHT_TOP,
    vertexColors: true
  });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, weatherUniforms);
    worldPos(shader);
    bakedLight(shader, baked.sun);
    const mask = paint === 'map' ? 'texture2D( roughnessMap, vRoughnessMapUv ).r' : '1.0';
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n#define SHELTER smoothstep( .10, .26, bakedOpen )\nfloat bakedOpen;${SHARED}`)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         float macro = texture2D( map, vMapUv * .131 + .37 ).g * .6 + texture2D( map, vMapUv * .043 + .11 ).g * .4;
         diffuseColor.rgb *= clamp( .52 + .48 * macro / ${average.toFixed(3)}, .6, 1.4 );`
      )
      .replace('#include <color_fragment>', `diffuseColor.rgb *= mix( vec3( 1.0 ), pow( vColor.rgb, vec3( 2.2 ) ), ${mask} );`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n bakedOpen = texture2D( lightMap, vLightMapUv ).g;\n${WEATHER}`);
  };
  m.customProgramCacheKey = () => `surface-${paint}-${average}`;
  return m;
}

/** Plain things without a picture: glass, lamps, rubber. */
export function plainMaterial(kind: 'plain' | 'glass' | 'lamp', baked: Baked): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    name: kind,
    roughness: kind === 'glass' ? 0.12 : 0.85,
    metalness: kind === 'glass' ? 0.25 : 0,
    color: kind === 'glass' ? '#1c2529' : '#ffffff',
    vertexColors: true,
    lightMap: baked.light,
    lightMapIntensity: Math.PI * LIGHT_TOP
  });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, weatherUniforms);
    worldPos(shader);
    bakedLight(shader, baked.sun);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${SHARED}`)
      .replace(
        '#include <color_fragment>',
        kind === 'glass'
          ? ''
          : kind === 'lamp'
            ? 'vec3 lampC = pow( vColor.rgb, vec3( 2.2 ) ); diffuseColor.rgb *= lampC; totalEmissiveRadiance += lampC * 3.2;'
            : 'diffuseColor.rgb *= pow( vColor.rgb, vec3( 2.2 ) );'
      );
  };
  m.customProgramCacheKey = () => `plain-${kind}`;
  return m;
}

/** Signs, paint marks and stains that lie on other surfaces. */
export function decalMaterial(map: THREE.Texture, baked: Baked): THREE.MeshStandardMaterial {
  const m = surfaceMaterial('decal', { color: map }, baked, 'all');
  m.transparent = true;
  m.depthWrite = false;
  m.polygonOffset = true;
  m.polygonOffsetFactor = -2;
  m.polygonOffsetUnits = -2;
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (shader, r) => {
    base.call(m, shader, r);
    shader.fragmentShader = shader.fragmentShader.replace(/float macro = [^;]+;\s*diffuseColor\.rgb \*= clamp[^;]+;/, '');
  };
  m.customProgramCacheKey = () => 'decal';
  return m;
}

export interface GroundMaps {
  splat: THREE.Texture;
  layers: { color: THREE.Texture; normal: THREE.Texture }[]; // soil, grass, gravel, asphalt, cliff
}

/** The close ground: five photographed surfaces mixed by a painted map and by how steep it is. */
export function groundMaterial(maps: GroundMaps, baked: Baked): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    name: 'ground',
    roughness: 0.95,
    metalness: 0,
    lightMap: baked.light,
    lightMapIntensity: Math.PI * LIGHT_TOP
  });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, weatherUniforms, {
      uSplat: { value: maps.splat },
      uC0: { value: maps.layers[0].color },
      uC1: { value: maps.layers[1].color },
      uC2: { value: maps.layers[2].color },
      uC3: { value: maps.layers[3].color },
      uC4: { value: maps.layers[4].color },
      uN0: { value: maps.layers[0].normal },
      uN1: { value: maps.layers[1].normal },
      uN2: { value: maps.layers[2].normal },
      uN3: { value: maps.layers[3].normal },
      uN4: { value: maps.layers[4].normal }
    });
    worldPos(shader);
    bakedLight(shader, baked.sun);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWNormal;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\n vWNormal = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\n#define SHELTER smoothstep( .10, .26, bakedOpen )\nfloat bakedOpen;${SHARED}
        uniform sampler2D uSplat, uC0, uC1, uC2, uC3, uC4, uN0, uN1, uN2, uN3, uN4;
        varying vec3 vWNormal;
        vec3 gN; float gR;`
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        vec2 gp = vWPos.xz;
        vec2 gx = dFdx( gp ), gy = dFdy( gp );
        float big = vnoise( gp * .11 ), mid = vnoise( gp * .9 ), fine = vnoise( gp * 5.3 );
        vec3 sp = texture2D( uSplat, vLightMapUv ).rgb;
        float slope = 1.0 - normalize( vWNormal ).y;
        float rock = smoothstep( .20, .30, slope + ( mid - .5 ) * .09 );
        float w[5];
        w[3] = sp.b;
        w[2] = sp.g * ( 1.0 - sp.b );
        w[1] = sp.r;
        w[4] = rock * ( 1.0 - sp.b );
        w[1] *= 1.0 - rock; w[2] *= 1.0 - rock;
        w[0] = max( 0.0, 1.0 - w[1] - w[2] - w[3] - w[4] );
        vec3 acc = vec3( 0.0 ); vec2 nAcc = vec2( 0.0 ); float sum = 0.0;
        #define LAYER( I, C, N, S, K ) if ( w[I] > .015 ) { vec2 q = gp * S; vec3 c = textureGrad( C, q, gx * S, gy * S ).rgb; float k = w[I] * ( .12 + dot( c, vec3( .6, .9, .5 ) ) * K ); k *= k; acc += c * k; nAcc += ( textureGrad( N, q, gx * S, gy * S ).xy * 2.0 - 1.0 ) * k; sum += k; }
        LAYER( 0, uC0, uN0, .29, 1.0 )
        LAYER( 1, uC1, uN1, .21, 1.0 )
        LAYER( 2, uC2, uN2, .33, 1.1 )
        LAYER( 3, uC3, uN3, .20, 1.5 )
        LAYER( 4, uC4, uN4, .15, 1.0 )
        acc /= sum; nAcc /= sum;
        float far = clamp( length( vFogRay ) / 60.0, 0.0, 1.0 );
        acc *= mix( 1.0, .80 + .42 * big, .85 ) * mix( .90 + .2 * mid, 1.0, far );
        // Dry grass and fresh grass.
        acc = mix( acc, acc * vec3( .86, 1.06, .70 ), w[1] * smoothstep( .45, .8, big ) );
        acc = mix( acc, acc * vec3( 1.13, 1.02, .82 ), w[1] * smoothstep( .5, .2, big ) );
        diffuseColor.rgb = acc;
        gN = normalize( normalize( vWNormal ) + vec3( nAcc.x, 0.0, - nAcc.y ) * 1.05 );
        gR = mix( .96, .80, w[3] );`
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;')
      .replace('#include <normal_fragment_maps>', `normal = normalize( ( viewMatrix * vec4( gN, 0.0 ) ).xyz );\n bakedOpen = texture2D( lightMap, vLightMapUv ).g;\n${WEATHER}`);
  };
  m.customProgramCacheKey = () => 'ground';
  return m;
}

/** Mountains: rock where steep, meadow where flat, snow on top. Corner colour: r = sun gets through, g = openness. */
export function backdropMaterial(grass: THREE.Texture, cliff: THREE.Texture, cliffN: THREE.Texture): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ name: 'backdrop', roughness: 0.96, metalness: 0, vertexColors: true });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, weatherUniforms, { uGrass: { value: grass }, uCliff: { value: cliff }, uCliffN: { value: cliffN } });
    worldPos(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWNormal;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\n vWNormal = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n#define SHELTER 1.0\n${SHARED}\nuniform sampler2D uGrass, uCliff, uCliffN; varying vec3 vWNormal; vec3 gN;`)
      .replace('#include <map_fragment>', '')
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        vec3 n0 = normalize( vWNormal );
        float far = smoothstep( 60.0, 420.0, length( vFogRay ) );
        float s = mix( .085, .021, far );
        vec2 side = abs( n0.x ) > abs( n0.z ) ? vWPos.zy : vWPos.xy;
        vec3 rockA = texture2D( uCliff, side * s ).rgb, rockB = texture2D( uCliff, side * s * .23 + .4 ).rgb;
        vec3 rockC = rockA * ( .55 + rockB * 1.1 ) * vec3( 1.02, 1.0, .97 );
        float layers = vnoise( vec2( vWPos.y * .16 + vnoise( vWPos.xz * .02 ) * 5.0, 3.0 ) );
        rockC *= .80 + .42 * layers;
        vec3 lawn = texture2D( uGrass, vWPos.xz * s * 1.2 ).rgb * vec3( .92, 1.0, .74 );
        float wood = vnoise( vWPos.xz * .035 ) * .6 + vnoise( vWPos.xz * .11 ) * .4;
        lawn *= mix( vec3( 1.0 ), vec3( .52, .62, .46 ), smoothstep( .42, .62, wood ) );
        float steep = 1.0 - n0.y;
        float k = smoothstep( .17, .34, steep + ( rockB.g - .45 ) * .30 + smoothstep( 150.0, 420.0, vWPos.y ) * .22 );
        diffuseColor.rgb = mix( lawn, rockC, k );
        float cap = smoothstep( 250.0, 380.0, vWPos.y + ( rockB.g - .5 ) * 260.0 ) * smoothstep( .62, .34, steep );
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .74, .79, .86 ), cap );
        vec2 nn = ( texture2D( uCliffN, side * s ).xy * 2.0 - 1.0 ) * k * ( 1.0 - cap );
        gN = normalize( n0 + ( abs( n0.x ) > abs( n0.z ) ? vec3( 0.0, nn.y, nn.x ) : vec3( nn.x, nn.y, 0.0 ) ) * .9 );`
      )
      .replace('#include <normal_fragment_maps>', `normal = normalize( ( viewMatrix * vec4( gN, 0.0 ) ).xyz );\n${WEATHER}`)
      .replace(
        '#include <lights_fragment_begin>',
        THREE.ShaderChunk.lights_fragment_begin.replace(
          'getDirectionalLightInfo( directionalLight, directLight );',
          'getDirectionalLightInfo( directionalLight, directLight );\n directLight.color *= vColor.r;'
        )
      )
      .replace(
        '#include <lights_fragment_maps>',
        THREE.ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', 'iblIrradiance += getIBLIrradiance( geometryNormal ) * vColor.g * uBaked;')
      );
  };
  m.customProgramCacheKey = () => 'backdrop';
  return m;
}

export interface EntityLight {
  /** Sky light here compared to open ground. */
  uAmb: { value: THREE.Color };
  /** 0 when the mountains keep the sun away and the live shadows do not reach this far. */
  uSunHere: { value: number };
  uFlash: { value: THREE.Color };
}

export const newEntityLight = (): EntityLight => ({
  uAmb: { value: new THREE.Color(1, 1, 1) },
  uSunHere: { value: 1 },
  uFlash: { value: new THREE.Color(0, 0, 0) }
});

/** Lights moving things the way the baked picture lights the place they stand in. */
export function entityShading(shader: Shader, light: EntityLight): void {
  Object.assign(shader.uniforms, weatherUniforms, light);
  worldPos(shader);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n#define SHELTER uOut\nuniform vec3 uAmb, uFlash; uniform float uSunHere;${SHARED}`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n float uOut = smoothstep( .3, .7, uAmb.g ) * .55;\n${WEATHER}`)
    .replace(
      '#include <lights_fragment_begin>',
      THREE.ShaderChunk.lights_fragment_begin.replace(
        'getDirectionalLightInfo( directionalLight, directLight );',
        'getDirectionalLightInfo( directionalLight, directLight );\n directLight.color *= uSunHere;'
      )
    )
    .replace(
      '#include <lights_fragment_maps>',
      THREE.ShaderChunk.lights_fragment_maps
        .replace('iblIrradiance += getIBLIrradiance( geometryNormal );', 'iblIrradiance += getIBLIrradiance( geometryNormal ) * uAmb * uBaked;')
        .replace('radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', 'radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ) * uAmb * uBaked;')
    )
    .replace(
      '#include <opaque_fragment>',
      `float rimF = pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 4.0 );
       outgoingLight += rimF * uAmb * uBaked * vec3( .10, .13, .17 ) + uFlash * ( .35 + rimF );
       #include <opaque_fragment>`
    );
}
