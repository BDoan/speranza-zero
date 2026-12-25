import * as THREE from 'three';
import { weatherUniforms } from '../world/materials';
import { FILM, Film, fireSheet } from './sheet';

/** The small drawn pictures, sixteen on one sheet. */
export const enum Tile {
  Dot = 0,
  Streak = 1,
  Lump = 2,
  Burst = 3,
  Flash = 4,
  Ring = 5,
  Flame = 6,
  Hole = 7,
  Scorch = 8,
  Star = 9,
  /** Not a picture: a line of light, worked out for each dot. */
  Beam = 10,
  Shock = 11,
  Crack = 12,
  Flare = 13,
  /** Like Beam, but equally bright from end to end, with a white core: lightning, pillars of light. */
  Arc = 14,
  Bell = 15
}

export interface Sprite {
  life: number;
  /** Seconds until it shows. */
  wait?: number;
  /** Width in metres, and how much wider it gets. */
  size: number;
  grow?: number;
  color: THREE.ColorRepresentation;
  bright?: number;
  alpha?: number;
  /** 1 = pure light, 0 = something solid like smoke. */
  light?: number;
  tile?: Tile;
  /** Fire or smoke from the simulated films instead of a drawn picture; `from` and `till` say which part of it. */
  film?: Film;
  from?: number;
  till?: number;
  drag?: number;
  gravity?: number;
  /** Length along the flight compared to the width. */
  stretch?: number;
  /** Or: seconds of flight it draws behind itself, so fast sparks are long and slow ones short. */
  streak?: number;
  /** Lies on the ground instead of facing the camera. */
  flat?: boolean;
  spin?: number;
  /** Angle at the start; any if left out. */
  turn?: number;
  fadeIn?: number;
  /** Height at which it bounces. */
  floor?: number;
  /** How much the wind takes it along. */
  drift?: number;
}

const MAX = 4096;
/** The first places are for things drawn anew every frame. */
const ONCE = 640;
/** Numbers for each sprite. */
const N = 24;

const colour = new THREE.Color();

/** Where something is after `t` seconds of flight. The shader below does the same. */
export function flight(p: THREE.Vector3, v: THREE.Vector3, drag: number, gravity: number, t: number, out: THREE.Vector3): THREE.Vector3 {
  const k = Math.max(drag, 0.04);
  const s = (1 - Math.exp(-k * t)) / k;
  return out.set(p.x + v.x * s, p.y + v.y * s - (gravity * (t - s)) / k, p.z + v.z * s);
}

let sheet: THREE.CanvasTexture | null = null;

/** Drawn once and kept: every raid uses the same one. */
export function atlas(): THREE.CanvasTexture {
  if (sheet) return sheet;
  const S = 128;
  const c = document.createElement('canvas');
  c.width = c.height = S * 4;
  const g = c.getContext('2d')!;
  const seed = (n: number) => {
    let s = n * 7919 + 13;
    return () => ((s = (s * 16807) % 2147483647) / 2147483647);
  };
  const at = (t: number, draw: () => void) => {
    g.save();
    g.beginPath();
    g.rect((t % 4) * S, Math.floor(t / 4) * S, S, S);
    g.clip();
    g.translate((t % 4) * S + S / 2, Math.floor(t / 4) * S + S / 2);
    draw();
    g.restore();
  };
  const blob = (x: number, y: number, r: number, a: number, hard = 0) => {
    const q = g.createRadialGradient(x, y, r * hard, x, y, r);
    q.addColorStop(0, `rgba(255,255,255,${a})`);
    q.addColorStop(0.5, `rgba(255,255,255,${a * 0.42})`);
    q.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = q;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  };
  /** A thorn of light from the middle outwards. */
  const thorn = (angle: number, long: number, wide: number, a: number) => {
    g.save();
    g.rotate(angle);
    const q = g.createLinearGradient(0, 0, 0, long);
    q.addColorStop(0, `rgba(255,255,255,${a})`);
    q.addColorStop(0.45, `rgba(255,255,255,${a * 0.75})`);
    q.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = q;
    g.beginPath();
    g.moveTo(-wide, 0);
    g.quadraticCurveTo(-wide * 0.35, long * 0.4, 0, long);
    g.quadraticCurveTo(wide * 0.35, long * 0.4, wide, 0);
    g.fill();
    g.restore();
  };
  at(Tile.Dot, () => {
    // Fades out like light does; a straight slope would show where it ends.
    const q = g.createRadialGradient(0, 0, 0, 0, 0, 62);
    for (const [k, a] of [[0, 1], [0.1, 0.86], [0.2, 0.62], [0.35, 0.33], [0.5, 0.155], [0.65, 0.062], [0.8, 0.018], [1, 0]]) q.addColorStop(k, `rgba(255,255,255,${a})`);
    g.fillStyle = q;
    g.fillRect(-64, -64, 128, 128);
  });
  at(Tile.Streak, () => {
    g.scale(0.16, 1);
    blob(0, 0, 60, 1, 0.2);
    blob(0, -20, 34, 1);
  });
  at(Tile.Lump, () => {
    const r = seed(5);
    for (let i = 0; i < 46; i++) {
      const a = r() * 7;
      const d = r() * r() * 34;
      blob(Math.cos(a) * d, Math.sin(a) * d, 14 + r() * 14, 0.2);
    }
  });
  // A bang as comics draw it, but soft: long and short thorns round a hot middle.
  at(Tile.Burst, () => {
    const r = seed(11);
    for (let i = 0; i < 26; i++) thorn((i / 26) * 6.283 + r() * 0.16, 30 + r() * 32, 3 + r() * 4, 0.55 + r() * 0.4);
    blob(0, 0, 44, 1, 0.25);
  });
  at(Tile.Flash, () => {
    const r = seed(4);
    blob(0, 0, 34, 1, 0.3);
    for (let i = 0; i < 9; i++) thorn((i / 9) * 6.283 + r() * 0.5, 34 + r() * 28, 5 + r() * 5, 0.95);
  });
  at(Tile.Ring, () => {
    const q = g.createRadialGradient(0, 0, 36, 0, 0, 62);
    q.addColorStop(0, 'rgba(255,255,255,0)');
    q.addColorStop(0.7, 'rgba(255,255,255,.9)');
    q.addColorStop(0.82, 'rgba(255,255,255,.5)');
    q.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = q;
    g.fillRect(-64, -64, 128, 128);
  });
  at(Tile.Flame, () => {
    const r = seed(6);
    for (let i = 0; i < 26; i++) {
      const a = r() * 7;
      const d = r() * 26;
      blob(Math.cos(a) * d, Math.sin(a) * d, 12 + r() * 18, 0.3);
    }
  });
  at(Tile.Hole, () => {
    const r = seed(7);
    g.fillStyle = 'rgba(255,255,255,.95)';
    g.beginPath();
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * 6.283;
      const d = 13 + r() * 7;
      g.lineTo(Math.cos(a) * d, Math.sin(a) * d);
    }
    g.fill();
    blob(0, 0, 46, 0.62);
    for (let i = 0; i < 9; i++) blob(Math.cos(i * 2.4) * (18 + r() * 24), Math.sin(i * 2.4) * (18 + r() * 24), 4 + r() * 5, 0.6);
  });
  at(Tile.Scorch, () => {
    // Soot: black as far as half way out, then torn into tongues and spatter.
    const r = seed(8);
    for (let i = 0; i < 44; i++) thorn((i / 44) * 6.283 + r() * 0.16, 38 + r() * 25, 5 + r() * 6, 0.62);
    const q = g.createRadialGradient(0, 0, 0, 0, 0, 52);
    for (const [k, a] of [[0, 0.97], [0.42, 0.93], [0.62, 0.66], [0.82, 0.24], [1, 0]]) q.addColorStop(k, `rgba(255,255,255,${a})`);
    g.fillStyle = q;
    g.fillRect(-64, -64, 128, 128);
    for (let i = 0; i < 70; i++) {
      const a = r() * 7;
      const d = 30 + r() * 30;
      blob(Math.cos(a) * d, Math.sin(a) * d, 1.2 + r() * 3.6, 0.7);
    }
  });
  at(Tile.Star, () => {
    for (let i = 0; i < 4; i++) {
      thorn((i * Math.PI) / 2, 62, 4.5, 1);
      thorn((i * Math.PI) / 2 + 0.785, 30, 3.5, 0.7);
    }
    blob(0, 0, 24, 1);
  });
  // The front of a pressure wave: a sharp outer edge, torn on the inside.
  at(Tile.Shock, () => {
    const r = seed(9);
    const q = g.createRadialGradient(0, 0, 30, 0, 0, 62);
    q.addColorStop(0, 'rgba(255,255,255,0)');
    q.addColorStop(0.78, 'rgba(255,255,255,.28)');
    q.addColorStop(0.9, 'rgba(255,255,255,1)');
    q.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = q;
    g.fillRect(-64, -64, 128, 128);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 60; i++) {
      const a = r() * 7;
      const d = 30 + r() * 22;
      blob(Math.cos(a) * d, Math.sin(a) * d, 3 + r() * 7, 0.6);
    }
  });
  // Cracks in the ground that go on glowing for a while.
  at(Tile.Crack, () => {
    const r = seed(12);
    g.lineCap = 'round';
    const branch = (x: number, y: number, a: number, long: number, wide: number) => {
      const n = 5;
      g.strokeStyle = 'rgba(255,255,255,.95)';
      for (let i = 0; i < n; i++) {
        a += (r() - 0.5) * 0.9;
        const nx = x + (Math.cos(a) * long) / n;
        const ny = y + (Math.sin(a) * long) / n;
        g.lineWidth = Math.max(0.6, wide * (1 - i / n));
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(nx, ny);
        g.stroke();
        x = nx;
        y = ny;
        if (wide > 1.6 && r() < 0.55) branch(x, y, a + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.5), long * 0.45, wide * 0.55);
      }
    };
    for (let i = 0; i < 9; i++) branch(0, 0, (i / 9) * 6.283 + r() * 0.4, 46 + r() * 14, 3.4);
    blob(0, 0, 26, 0.9);
  });
  // The long flat streak a lens draws through a very bright light.
  at(Tile.Flare, () => {
    g.save();
    g.scale(1, 0.05);
    blob(0, 0, 62, 1, 0.05);
    g.restore();
    g.save();
    g.scale(1, 0.14);
    blob(0, 0, 40, 0.5);
    g.restore();
  });
  // A bell of light: one sees its rim and its bands best, as with anything made of glass.
  at(Tile.Bell, () => {
    const body = (): void => {
      g.beginPath();
      g.moveTo(-9, -42);
      g.bezierCurveTo(-30, -38, -25, -8, -31, 12);
      g.bezierCurveTo(-34, 23, -45, 28, -48, 36);
      g.quadraticCurveTo(0, 43, 48, 36);
      g.bezierCurveTo(45, 28, 34, 23, 31, 12);
      g.bezierCurveTo(25, -8, 30, -38, 9, -42);
      g.closePath();
    };
    const q = g.createLinearGradient(-46, 0, 46, 0);
    for (const [k, a] of [[0, 0.95], [0.24, 0.5], [0.36, 0.95], [0.5, 0.4], [0.76, 0.3], [1, 0.9]]) q.addColorStop(k, `rgba(255,255,255,${a})`);
    body();
    g.fillStyle = q;
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,1)';
    g.lineWidth = 3;
    g.stroke();
    g.lineWidth = 2;
    for (const [y, w, d] of [[-24, 25, 3], [-19, 25, 3], [17, 33, 4], [23, 38, 4]]) {
      g.beginPath();
      g.moveTo(-w, y);
      g.quadraticCurveTo(0, y + d * 2, w, y);
      g.stroke();
    }
    g.lineWidth = 4;
    g.beginPath();
    g.arc(0, -49, 6, 0, 7);
    g.stroke();
    blob(0, 48, 11, 1, 0.6);
  });
  sheet = new THREE.CanvasTexture(c);
  sheet.colorSpace = THREE.NoColorSpace;
  sheet.flipY = false;
  sheet.anisotropy = 2;
  sheet.generateMipmaps = true;
  sheet.minFilter = THREE.LinearMipmapLinearFilter;
  return sheet;
}

/** Light from the sun and the sky on smoke and dust, and the wind in metres a second. */
const sun = new THREE.Color(1.1, 0.95, 0.75);
const shade = new THREE.Color(0.27, 0.31, 0.37);
const wind = new THREE.Vector2(0.42, 0.18);

/** Kept between raids: a program that nobody uses would be thrown away and built again in the middle of a fight. */
let material: THREE.ShaderMaterial | null = null;

function spriteMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'sprites',
    transparent: true,
    depthWrite: false,
    fog: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    uniforms: {
      fogColor: { value: new THREE.Color() },
      fogDensity: { value: 0 },
      fogNear: { value: 1 },
      fogFar: { value: 1000 },
      uMap: { value: atlas() },
      uFire: { value: fireSheet() },
      uTall: { value: 700 },
      uNow: { value: 0 },
      uSun: { value: sun },
      uShade: { value: shade },
      uDrift: { value: wind },
      uBlinkAt: weatherUniforms.uBlinkAt,
      uBlinkCol: weatherUniforms.uBlinkCol
    },
    vertexShader: /* glsl */ `
      attribute vec4 iA, iB, iC, iD, iE, iF;
      uniform float uTall, uNow;
      uniform vec2 uDrift;
      uniform vec3 uSun, uShade, uBlinkAt, uBlinkCol;
      #ifdef USE_FOG
        uniform vec3 fogColor;
        uniform float fogDensity;
      #endif
      varying vec2 vUv;
      varying vec3 vLine;
      varying vec4 vAB;
      flat varying vec4 vCol, vTiles, vMode;
      flat varying vec3 vShade, vLit;
      flat varying vec2 vBox;
      ${FILM}
      void main() {
        // Not there yet, or gone: outside the picture.
        gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 );
        vUv = vec2( 0.0 ); vLine = vec3( 0.0 ); vAB = vec4( 0.0 );
        vCol = vTiles = vMode = vec4( 0.0 );
        vShade = vLit = vec3( 0.0 );
        vBox = vec2( 0.0 );
        float t = uNow - iA.w, life = iB.w;
        if ( t < 0.0 || t >= life ) return;
        float u = t / life;

        // Thrown, slowed down by the air, pulled down.
        float k = max( iD.x, .04 ), e = exp( - k * t ), s = ( 1.0 - e ) / k;
        vec3 p = iA.xyz + iB.xyz * s, v = iB.xyz * e;
        p.y -= iD.y * ( t - s ) / k;
        v.y -= iD.y * s;
        bool filmed = iD.w > 31.5;
        p.xz += uDrift * ( filmed ? 1.0 : iF.w ) * t * t / ( t + 1.2 );
        float under = iD.z - p.y;
        if ( under > 0.0 ) {
          p.y = iD.z + .4 * under * exp( -1.3 * under );
          v *= vec3( .6, -.4, .6 );
        }

        float size = mix( iC.x, iC.y, u * ( 2.0 - u ) );
        float a = iE.a * ( iF.y > 0.0 ? min( 1.0, t / iF.y ) : 1.0 );
        vec4 c = viewMatrix * vec4( p, 1.0 );
        float away = length( c.xyz );
        float mist = 0.0;
        #ifdef USE_FOG
          mist = 1.0 - exp( - away * fogDensity * .8 );
        #endif
        float pull = 0.0;

        if ( filmed ) {
          float kind = iD.w - 32.0;
          float side = iF.z > 0.0 ? 1.0 : -1.0;
          vec2 at = position.xy + .5;
          float x = mix( iC.z, iF.w, u );
          vec2 q;
          if ( kind < 1.5 ) {
            // Hanging where the blast was, rolled a little, mirrored or not.
            float roll = iF.z * .16;
            q = ( at - vec2( .5, .40 ) ) * size;
            q = vec2( q.x * cos( roll ) - q.y * sin( roll ), q.x * sin( roll ) + q.y * cos( roll ) );
            pull = size * .4;
            a *= min( 1.0, ( 1.0 - u ) * 3.0 );
            // How far this corner is above the ground: the smoke thins out there, instead of being cut off.
            vLine.x = ( p.y + q.y * viewMatrix[ 1 ][ 1 ] - iD.z ) / size;
          } else {
            // A flame stands on its foot and burns by the clock.
            x = iC.z + uNow * iF.w;
            q = ( at - vec2( .5, .07 ) ) * vec2( size, size * 2.0 );
            pull = size * .25;
            vLine.x = 1.0;
          }
          at.x = side > 0.0 ? at.x : 1.0 - at.x;
          float blend;
          film( kind, x, at, vAB, vTiles, vBox, blend );
          c.xy += q;
          // The lens is not a window to look through fire.
          a *= smoothstep( .10, .42, -c.z / size ) * smoothstep( .3, 1.0, -c.z );
          vCol = vec4( iE.rgb, a );
          // Burnt smoke is dark, dust has its own colour, a flame has no smoke at all.
          vec3 body = kind < .5 ? vec3( .150, .136, .122 ) : kind < 1.5 ? iE.rgb : vec3( 0.0 );
          vec3 w = uBlinkAt - p;
          vShade = body * ( uShade + uBlinkCol * .16 / ( 1.0 + dot( w, w ) * .12 ) );
          vLit = body * uSun;
          #ifdef USE_FOG
            vShade = mix( vShade, fogColor, mist );
            vLit *= 1.0 - mist;
          #endif
          vMode = vec4( kind < 1.5 ? 1.0 : 2.0, iF.x * ( 1.0 - mist ), blend, kind < 1.5 ? .32 * smoothstep( .6, 1.0, u ) : 0.0 );
        } else {
          float light = iF.x;
          float tile = mod( iD.w, 16.0 );
          vLine.x = 1.0;
          a *= mix( min( 1.0, ( 1.0 - u ) * 1.7 ), ( 1.0 - u ) * ( 1.0 + u ), step( .5, light ) );
          a *= smoothstep( .35, 1.3, -c.z );
          vec2 q = position.xy * size;
          float turn = iF.z + iC.w * t;
          if ( iC.z != 0.0 ) {
            // Long sparks and lines lie along their flight, in depth too. Seen from behind they keep the size of a dot.
            vec3 d = ( viewMatrix * vec4( v, 0.0 ) ).xyz;
            float speed = length( d );
            d = speed > 1e-6 ? d / speed : vec3( 0.0, 1.0, 0.0 );
            float reach = iC.z > 0.0 ? size * iC.z : size - speed * iC.z;
            // A spark's head is where the spark is, its tail trails behind.
            float y = iC.z > 0.0 ? position.y * reach : ( position.y - .5 ) * reach;
            vec3 across = cross( normalize( c.xyz ), d );
            float l = length( across );
            across = l > 1e-3 ? across / l : vec3( 1.0, 0.0, 0.0 );
            vec2 along = d.xy - c.xy / min( c.z, -.1 ) * d.z;
            float m = length( along );
            c.xyz += d * y;
            float wide = size;
            if ( abs( tile - 12.0 ) > 1.5 && tile > 9.5 ) {
              // Lines of light are drawn, not taken from the picture, and never get thinner than a pixel or so.
              vLine = vec3( position.x * 2.0, position.y + .5, tile < 12.0 ? 1.0 : 2.0 );
              wide = max( wide, ( tile < 12.0 ? 2.6 : 9.0 ) * max( -c.z, .3 ) / ( projectionMatrix[1][1] * uTall ) );
            }
            c.xyz += across * position.x * wide;
            if ( vLine.z < 1.5 ) c.xy += ( m > 1e-3 ? along / m : vec2( -across.y, across.x ) ) * position.y * size;
          } else {
            q = vec2( q.x * cos( turn ) - q.y * sin( turn ), q.x * sin( turn ) + q.y * cos( turn ) );
            if ( iD.w > 15.5 ) {
              c = viewMatrix * vec4( p + vec3( q.x, 0.0, - q.y ), 1.0 );
              pull = .4 + .05 * size;
            } else {
              c.xy += q;
              pull = light * size * .12;
              // A big glow stands on the ground. It fades there, instead of being cut off in a line. From above nobody sees that line.
              float upright = viewMatrix[ 1 ][ 1 ];
              vLine.x = mix( 1.0, ( p.y + q.y * upright - iD.z ) / size * 7.0 + .3, smoothstep( .35, .8, upright ) );
            }
          }
          vec3 col = iE.rgb;
          #ifdef USE_FOG
            col = mix( mix( col, fogColor, mist ), col * ( 1.0 - mist ), light );
          #endif
          vCol = vec4( col, a );
          vec2 at = vec2( mod( tile, 4.0 ), floor( tile / 4.0 ) );
          vUv = ( at + vec2( position.x + .5, .5 - position.y ) * .97 + .015 ) * .25;
          vMode = vec4( 0.0, light, 0.0, 0.0 );
        }
        gl_Position = projectionMatrix * c;
        if ( pull > 0.0 && c.z < -.2 ) {
          // Fire and smoke are round: they reach in front of what stands in their middle and into the ground.
          vec4 f = projectionMatrix * vec4( c.xyz * ( 1.0 - min( .85, pull / - c.z ) ), 1.0 );
          gl_Position.z = max( f.z / f.w, -.999 ) * gl_Position.w;
        }
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap, uFire;
      varying vec2 vUv;
      varying vec3 vLine;
      varying vec4 vAB;
      flat varying vec4 vCol, vTiles, vMode;
      flat varying vec3 vShade, vLit;
      flat varying vec2 vBox;
      ${FILM}
      void main() {
        if ( vMode.x < .5 ) {
          vec3 col = vCol.rgb;
          float a;
          float edge = 1.0 - vLine.x * vLine.x;
          if ( vLine.z < .5 ) a = texture2D( uMap, vUv ).a * smoothstep( 0.0, 1.0, vLine.x );
          else if ( vLine.z < 1.5 ) a = edge * ( .25 + .75 * vLine.y );
          else {
            float core = exp( - 34.0 * vLine.x * vLine.x );
            a = core + .16 * edge * edge;
            col = mix( col, vec3( max( col.r, max( col.g, col.b ) ) ), core * .75 );
          }
          a *= vCol.a;
          gl_FragColor = vec4( col * a, a * ( 1.0 - vMode.y ) );
        } else {
          // How much, how lit, how hot: between two pictures of the film.
          vec3 m = mix( texture2D( uFire, filmUv( vAB.xy, vTiles.xy, vBox ) ).rgb, texture2D( uFire, filmUv( vAB.zw, vTiles.zw, vBox ) ).rgb, vMode.z );
          float much = clamp( ( m.r - vMode.w ) / ( 1.0 - vMode.w ), 0.0, 1.0 ) * vCol.a * smoothstep( - .03, .14, vLine.x );
          // The colour says which parts of the light stay longest while the fire cools: orange, blue, green, anything.
          float heat = min( m.b * 1.2, 1.0 );
          vec3 fire = pow( vec3( heat ), 1.7 + 1.9 * ( 1.0 - vCol.rgb ) ) * ( .03 + .97 * vCol.rgb ) * vMode.y;
          // What still burns is black with soot. If the sun shone on it as well, orange would turn into pink.
          float lit = 1.0 - .9 * smoothstep( .02, .3, heat ) * min( vMode.y, 1.0 );
          float body = vMode.x < 1.5 ? 1.0 : .25;
          gl_FragColor = vec4( ( ( vShade + vLit * m.g ) * body * lit + fire ) * much, much * body );
        }
      }`
  });
}

/**
 * Thousands of sparks, flames and puffs in one draw call. A sprite is written once, when it is made; where it is and how it
 * looks at any moment is worked out by the graphics chip, so a big explosion costs the processor next to nothing.
 */
export class Sprites {
  public readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  public readonly sun = sun;
  public readonly shade = shade;
  public readonly wind = wind;
  private data = new Float32Array(MAX * N);
  private buffer: THREE.InstancedInterleavedBuffer;
  private now = 0;
  private next = ONCE;
  private top = ONCE;
  /** Where the sprites begin that were made since the last frame. */
  private fresh = ONCE;
  private once = 0;
  private onceBefore = 0;
  /** When the last living sprite is gone. */
  private end = 0;

  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.buffer = new THREE.InstancedInterleavedBuffer(this.data, N, 1);
    this.buffer.setUsage(THREE.DynamicDrawUsage);
    ['iA', 'iB', 'iC', 'iD', 'iE', 'iF'].forEach((name, i) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4)));
    const m = (material ??= spriteMaterial());
    m.uniforms.uFire.value = fireSheet();
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.name = 'sprites';
    this.mesh.visible = false;
  }

  /** Lets something fly. */
  public add(x: number, y: number, z: number, vx: number, vy: number, vz: number, s: Sprite): void {
    if (this.next >= MAX) {
      // Round again: the oldest make room. What was new in the last places is sent now.
      this.send(this.fresh, MAX, 0);
      this.next = this.fresh = ONCE;
    }
    const i = this.next++;
    this.write(i, x, y, z, vx, vy, vz, s, this.now + (s.wait ?? 0), s.life);
    this.top = Math.max(this.top, this.next);
    this.end = Math.max(this.end, this.now + (s.wait ?? 0) + s.life + 0.1);
  }

  /** Draws something for this frame only. */
  public show(x: number, y: number, z: number, vx: number, vy: number, vz: number, s: Sprite): void {
    if (this.once >= ONCE) return;
    this.write(this.once++, x, y, z, vx, vy, vz, s, 0, 1);
  }

  private write(i: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, s: Sprite, birth: number, life: number): void {
    const d = this.data;
    const o = i * N;
    const film = s.film !== undefined;
    colour.set(s.color);
    const b = film ? 1 : (s.bright ?? 1);
    d[o] = x;
    d[o + 1] = y;
    d[o + 2] = z;
    d[o + 3] = birth;
    d[o + 4] = vx;
    d[o + 5] = vy;
    d[o + 6] = vz;
    d[o + 7] = life;
    d[o + 8] = s.size;
    d[o + 9] = s.size + (s.grow ?? 0);
    d[o + 10] = film ? (s.from ?? 0) : s.streak ? -s.streak : (s.stretch ?? 0);
    d[o + 11] = s.spin ?? 0;
    d[o + 12] = s.drag ?? 0;
    d[o + 13] = s.gravity ?? 0;
    d[o + 14] = s.floor ?? -1e4;
    d[o + 15] = film ? 32 + s.film! : (s.tile ?? 0) + (s.flat ? 16 : 0);
    d[o + 16] = colour.r * b;
    d[o + 17] = colour.g * b;
    d[o + 18] = colour.b * b;
    d[o + 19] = s.alpha ?? 1;
    d[o + 20] = film ? (s.bright ?? 0) : (s.light ?? 0);
    d[o + 21] = s.fadeIn ?? 0;
    d[o + 22] = s.turn ?? (Math.random() - 0.5) * 6.283;
    d[o + 23] = film ? (s.till ?? 1) : (s.drift ?? 0);
  }

  /** Marks places as changed; those just made start their life with this frame. */
  private send(from: number, to: number, dt: number): void {
    if (to <= from) return;
    if (dt > 0) for (let i = from; i < to; i++) this.data[i * N + 3] += dt;
    const b = this.buffer;
    // Nothing was drawn for a while (tests): one big piece instead of many small ones.
    if (b.updateRanges.length > 40) {
      b.clearUpdateRanges();
      b.addUpdateRange(0, MAX * N);
    } else b.addUpdateRange(from * N, (to - from) * N);
    b.needsUpdate = true;
  }

  public update(dt: number): void {
    this.now += dt;
    this.send(this.fresh, this.next, dt);
    this.fresh = this.next;
    // Things for one frame: this one.
    for (let i = 0; i < this.once; i++) this.data[i * N + 3] = this.now;
    for (let i = this.once; i < this.onceBefore; i++) this.data[i * N + 7] = 0;
    this.send(0, Math.max(this.once, this.onceBefore), 0);
    const count = this.once;
    this.onceBefore = this.once;
    this.once = 0;
    if (this.now > this.end && this.next > ONCE) {
      this.next = this.fresh = this.top = ONCE;
      this.now = 0;
      for (let i = 0; i < count; i++) this.data[i * N + 3] = 0;
      this.end = 0;
    }
    this.mesh.geometry.instanceCount = this.top > ONCE ? this.top : count;
    this.mesh.visible = this.mesh.geometry.instanceCount > 0;
    const u = this.mesh.material.uniforms;
    u.uTall.value = window.innerHeight;
    u.uNow.value = this.now;
  }

  /** How many places are in use, living or not. */
  public get count(): number {
    return this.top - ONCE;
  }

  public clear(): void {
    this.next = this.fresh = this.top = ONCE;
    this.once = this.onceBefore = 0;
    this.end = 0;
    this.mesh.visible = false;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
  }
}
