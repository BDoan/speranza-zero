import * as THREE from 'three';
import { WeaponBuild, WeaponPlatformId } from '../types/game';
import { HIGH, LANE, LONG, PLANS } from './brush';
import { paintWrap } from './wraps';

export { lettering } from './brush';

/** What the paint of a gun depends on. */
export type Owned = Pick<WeaponBuild, 'platform' | 'barrel' | 'own'>;

/** Guns with the same key get the same strip. */
export const stripKey = (b: Owned): string => `${b.own}/${b.platform}${b.barrel === 'compact' && PLANS[b.platform]!.nameShort ? '/short' : ''}`;

/** The strip somebody's own gun is painted with. `scale`: pixels for a centimetre. */
export function stripOf(b: Owned, scale = 8): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(paintWrap(b.own!, b.platform, scale, b.barrel === 'compact'));
  t.colorSpace = THREE.SRGBColorSpace;
  t.premultiplyAlpha = true;
  t.anisotropy = 8;
  return t;
}

/** What takes paint on this gun, besides its body. */
export const takes = (gun: WeaponPlatformId): { mag: boolean; bolt: boolean } => ({ mag: PLANS[gun]!.mag !== false, bolt: !!PLANS[gun]!.bolt });

const MANY = 4;
const NOWHERE = new THREE.Vector3();
const f = (n: number): string => n.toFixed(4);

const VERTEX = `#include <begin_vertex>
  vOwnP = position + uOwnAt;
  vOwnN = normal;`;

/**
 * The strip lies along the gun like paper round a parcel: what faces the side gets it straight, what faces up, down, forwards
 * or back is folded in from there, so that both sides meet in the middle.
 */
const FRAGMENT = `#include <metalnessmap_fragment>
  {
    vec3 n = normalize( vOwnN );
    float r = abs( vOwnP.x );
    float right = step( 0., n.x + vOwnP.x * 9. );
    // On round things the folds only begin where nothing else is left.
    float a = mix( .55, .9, uOwnHow.w ), b = mix( .9, .985, uOwnHow.w );
    float up = smoothstep( a, b, n.y ), down = smoothstep( a, b, - n.y ), ends = smoothstep( a, b, abs( n.z ) ) * sign( n.z );
    float on = max( .02 - r, 0. );
    vec2 q = vec2( vOwnP.z - r * ends, vOwnP.y + mix( - r, on, uOwnHow.w ) * up - on * down - uOwnHow.x );
    vec2 k = vec2( mix( 1., - 1., right ), 1. ) / vec2( ${f(LONG / 100)}, ${f(HIGH / 50)} );
    vec2 at = vec2( mix( q.x + ${f(LANE.front / 100)}, ${f(LANE.back / 100)} - q.x, right ) / ${f(LONG / 100)}, clamp( ( q.y + ${f(LANE.down / 100)} ) / ${f(HIGH / 100)}, .012, .988 ) * .5 + .5 * right );
    vec4 own = textureGrad( uOwn, at, dFdx( q ) * k, dFdy( q ) * k );
    vec3 bright = vec3( .3, .59, .11 );
    // Only what may be painted.
    if ( uOwnHow.z > 0. ) {
      vec3 look = textureLod( map, vMapUv, 1.5 ).rgb;
      vec2 hue = look.rg / ( look.r + look.g + look.b + .0001 );
      float light = sqrt( dot( look, bright ) ), fit = 0.;
      for ( int i = 0; i < ${MANY}; i ++ ) {
        vec4 key = uOwnKeys[ i ];
        float room = abs( key.w );
        fit = max( fit, ( 1. - smoothstep( .1, .17, distance( hue, key.xy ) ) ) * ( 1. - smoothstep( room, room * 1.3, abs( light - key.z ) ) ) * abs( step( key.w, 0. ) - 1. + smoothstep( .35, .65, metalnessFactor ) ) );
      }
      own *= fit;
    }
    // The gun's own scratches, seams and edges, lighter or darker than what is round them.
    float rel = dot( sampledDiffuseColor.rgb, bright ) / max( dot( textureLod( map, vMapUv, 3.5 ).rgb, bright ), .004 );
    own *= 1. - metalnessFactor * smoothstep( 1.9, 3.2, rel );
    diffuseColor.rgb = diffuseColor.rgb * ( 1. - own.a ) + own.rgb * mix( 1., clamp( .35 + .65 * rel, .45, 1.2 ), uOwnHow.y );
    roughnessFactor = mix( roughnessFactor, .4, own.a );
    metalnessFactor *= 1. - own.a;
  }`;

/** Paints the material of a gun with this strip. `about`: where the middle of the part lies on the gun. */
export function coat<T extends THREE.MeshStandardMaterial>(m: T, strip: THREE.Texture, gun: WeaponPlatformId, about = NOWHERE): T {
  const plan = PLANS[gun]!;
  const keys = Array.from({ length: MANY }, () => new THREE.Vector4(-9, -9, 0, 0.01));
  plan.keys?.forEach(([color, room, metal], i) => {
    const { r, g, b } = new THREE.Color(color);
    keys[i].set(r / (r + g + b), g / (r + g + b), Math.sqrt(0.3 * r + 0.59 * g + 0.11 * b), metal ? -room : room);
  });
  const how = new THREE.Vector4((plan.rise ?? 0) / 100, plan.relief ?? 1, plan.keys?.length ?? 0, plan.round ? 1 : 0);
  const before = m.onBeforeCompile;
  const name = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    Object.assign(s.uniforms, { uOwn: { value: strip }, uOwnAt: { value: about }, uOwnHow: { value: how }, uOwnKeys: { value: keys } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uOwnAt;\nvarying vec3 vOwnP;\nvarying vec3 vOwnN;').replace('#include <begin_vertex>', VERTEX);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uOwn;\nuniform vec4 uOwnHow;\nuniform vec4 uOwnKeys[ ${MANY} ];\nvarying vec3 vOwnP;\nvarying vec3 vOwnN;`)
      .replace('#include <metalnessmap_fragment>', FRAGMENT);
  };
  m.customProgramCacheKey = () => `${name}-own`;
  return m;
}
