import * as THREE from 'three';
import { assets } from '../assets/loader';

/**
 * Fire and smoke that were simulated once, see tools/fx/sheets.py. Three films lie side by side in one picture:
 * a fireball, a cold puff and a flame that goes on burning. The numbers here are the same as in that script.
 */
export const enum Film {
  Boom = 0,
  Puff = 1,
  Flame = 2
}

const WIDE = 1280;
const TALL = 1600;
/** First row, pictures, width and height of one picture. */
const FILMS = [
  [0, 48, 160, 160],
  [960, 16, 160, 160],
  [1280, 32, 80, 160]
];
/** The camera of the first two films backs off while the ball grows; the middle of the blast stays at the same place. */
const ZOOM = 0.42;
const BACK = 3.4;
const ANCHOR = 0.4;

let sheet: THREE.DataTexture | null = null;

/** Puts the three grey layers of the file (how much, how lit, how hot) into one picture. */
export async function loadFire(): Promise<void> {
  if (sheet) return;
  const im = await assets.pixels('fx/fire.webp');
  const n = WIDE * TALL;
  const out = new Uint8Array(n * 4);
  const from = im.data;
  for (let i = 0; i < n; i++) {
    out[i * 4] = from[i * 4];
    out[i * 4 + 1] = from[(i + n) * 4];
    out[i * 4 + 2] = from[(i + n * 2) * 4];
    out[i * 4 + 3] = 255;
  }
  sheet = new THREE.DataTexture(out, WIDE, TALL, THREE.RGBAFormat);
  sheet.name = 'fire';
  sheet.magFilter = THREE.LinearFilter;
  sheet.minFilter = THREE.LinearMipmapLinearFilter;
  sheet.generateMipmaps = true;
  sheet.needsUpdate = true;
}

/** The picture, or an empty one as long as it has not been loaded. */
export function fireSheet(): THREE.Texture {
  return sheet ?? new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat);
}

const f = (x: number) => x.toFixed(6);

/** Shader code: `film( kind, x )` finds the two pictures for a moment x = 0..1 of a film and where to look in them. */
export const FILM = /* glsl */ `
  float filmShown( float x ) { return ${f(ZOOM)} + ${f(1 - ZOOM)} * ( 1.0 - exp( ${f(-BACK)} * x ) ); }
  // At: the place in the quad, 0..1 from its lower left corner. A, B: places in the two pictures, 0..1. Tiles: their corners.
  void film( float kind, float x, vec2 at, out vec4 ab, out vec4 tiles, out vec2 box, out float blend ) {
    vec4 q = kind < .5 ? vec4( ${FILMS[0].map(f).join(', ')} ) : kind < 1.5 ? vec4( ${FILMS[1].map(f).join(', ')} ) : vec4( ${FILMS[2].map(f).join(', ')} );
    box = q.zw / vec2( ${f(WIDE)}, ${f(TALL)} );
    float per = floor( ${f(WIDE)} / q.z + .5 );
    float last = q.y - 1.0;
    float i, j;
    if ( kind < 1.5 ) {
      float w = clamp( x, 0.0, 1.0 ) * last;
      i = min( floor( w ), last - 1.0 );
      j = i + 1.0;
      blend = w - i;
      // Both pictures are brought to the size that belongs to this moment.
      float now = filmShown( x );
      vec2 mid = vec2( .5, ${f(ANCHOR)} );
      ab = vec4( mid + ( at - mid ) * now / filmShown( i / last ), mid + ( at - mid ) * now / filmShown( j / last ) );
    } else {
      // Round and round.
      float w = fract( x ) * q.y;
      i = floor( w );
      j = mod( i + 1.0, q.y );
      blend = w - i;
      ab = vec4( at, at );
    }
    tiles = vec4( mod( i, per ), floor( i / per ), mod( j, per ), floor( j / per ) );
    tiles = tiles * box.xyxy + vec4( 0.0, q.x / ${f(TALL)}, 0.0, q.x / ${f(TALL)} );
  }
  vec2 filmUv( vec2 at, vec2 tile, vec2 box ) { at = clamp( at, .006, .994 ); return tile + vec2( at.x, 1.0 - at.y ) * box; }
`;
