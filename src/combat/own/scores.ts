import * as THREE from 'three';
import { Cut, INK, Ink } from '../../fx/comic';
import { Tile } from '../../fx/sprites';
import type { Make } from '../knack';
import type { Target } from '../targets';

/** Guns that keep count: of hits, of kills, of seconds, or of what is left in the magazine. */

/** Unpaid Tab: how much harder each mark makes the next hit, how many there are, and how long they stay. */
const TAB = { step: 0.12, most: 5, stays: 8 };
/** Count to Three: how hard the third one hits, and seconds until the count is forgotten. */
const THREES = { force: 2.2, stays: 6 };
/** Going Viral: how much each kill adds, and how many count. */
const FAME = { step: 0.05, most: 10 };
/** Long Story: how much harder it hits at its best, seconds to get there, and seconds of silence that end it. */
const STORY = { force: 0.6, long: 4, stays: 0.9 };
/** From One to Ten: how hard a shot with this grade hits. */
const GRADES = [0.7, 0.75, 0.8, 0.9, 1, 1.1, 1.2, 1.35, 1.6, 2.6];
/** Cliffhanger: how hard the last round hits. */
const ENDING = 4;
/** Monologue: seconds until it has collected its thoughts, and how much harder the next shot hits then. */
const SPEECH = { starts: 0.35, long: 2.6, force: 1.4 };

const v = new THREE.Vector3();

/** Chalk marks, as on the wall of a bar: the fifth one goes across. */
const tally = (n: number): Cut => ({
  name: `tab-${n}`,
  w: 128,
  h: 84,
  draw(g) {
    g.lineCap = 'round';
    for (const [color, width] of [['#1c1216', 21], ['#fff8e6', 10]] as const) {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      const shown = Math.min(4, n);
      for (let i = 0; i < shown; i++) {
        const x = (i - (shown - 1) / 2) * 26;
        g.moveTo(x + 3 - i, -30 + (i % 2) * 4);
        g.lineTo(x - 2 + i, 30 - (i % 3) * 3);
      }
      if (n > 4) {
        g.moveTo(-54, 22);
        g.lineTo(54, -20);
      }
      g.stroke();
    }
  }
});

/** Red pencil on white paper. */
const TEACHER: Ink = { top: '#ff5b44', low: '#d3141c', edge: '#fff9ec' };

export const SCORES: Record<string, Make> = {
  // UNPAID TAB
  mara: (K) => {
    const owes = new Map<Target, { n: number; left: number; new: number }>();
    return {
      cuts: [...[1, 2, 3, 4, 5].map(tally), ['WITH INTEREST!', INK.gold], ['PAID IN FULL!', INK.boom]],
      aim: (d, t) => void (d.amount *= 1 + TAB.step * (owes.get(t)?.n ?? 0)),
      hit({ t, killed }) {
        if (killed) return;
        const x = owes.get(t) ?? { n: 0, left: 0, new: 0 };
        owes.set(t, x);
        x.left = TAB.stays;
        if (x.n >= TAB.most) return;
        x.n++;
        x.new = 1;
        K.play('on-wood', 0.22, 1.5 + 0.12 * x.n);
        if (x.n === TAB.most) K.over(t, 'WITH INTEREST!');
      },
      killed(t) {
        if ((owes.get(t)?.n ?? 0) > 1) K.over(t, 'PAID IN FULL!', 0.06, 1.2);
        owes.delete(t);
      },
      update(dt) {
        owes.forEach((x, t) => {
          if ((x.left -= dt) <= 0 || !t.alive) {
            owes.delete(t);
            return;
          }
          x.new = Math.max(0, x.new - 6 * dt);
          K.comic.mark(`tab-${x.n}`, K.head(t, v), 0.042 * (1 + 0.5 * x.new), 0.06);
        });
      }
    };
  },

  // COUNT TO THREE
  ilse: (K) => {
    let n = 0;
    let left = 0;
    return {
      cuts: [['ONE', INK.milk], ['TWO', INK.gold], ['THREE!', INK.boom]],
      get gauge() {
        return { kind: 'rings' as const, v: n / 3 };
      },
      aim: (d) => void (n === 2 && (d.amount *= THREES.force)),
      hit({ t, point, dir }) {
        K.over(t, ['ONE', 'TWO', 'THREE!'][n], [0.05, 0.062, 0.085][n], n === 2 ? 1.3 : 0.8, true);
        K.play('drum', [0.45, 0.6, 1][n], [1.12, 1, 0.8][n]);
        left = THREES.stays;
        if (++n < 3) return;
        n = 0;
        K.shove(t, dir, 8, 5, 0.9);
        const { fx } = K.arena;
        fx.star(point, 1.6, '#ffd98a', 0.24);
        fx.wave(point, 5, 0.5, 0.35);
        fx.shake += 0.3;
      },
      update(dt) {
        if (n && (left -= dt) <= 0) n = 0;
      }
    };
  },

  // GOING VIRAL
  nico: (K) => {
    const NEWS = ['+1 FOLLOWER', '+8 FOLLOWERS', '+64 FOLLOWERS', '+512 FOLLOWERS', '+4,096 FOLLOWERS', 'TRENDING!', '+1 MILLION', 'FAMOUS!', 'VERIFIED!', 'GONE VIRAL!'];
    let fans = 0;
    return {
      cuts: NEWS.map((x, i): Cut => [x, i > 4 ? { ...INK.pink, star: '#5a2bd8' } : INK.pink]),
      get sign() {
        return fans / FAME.most;
      },
      aim: (d) => void (d.amount *= 1 + FAME.step * fans),
      hit({ point }) {
        if (K.may('heart', 0.16)) K.bits.hearts(point, 1);
      },
      killed(t) {
        K.over(t, NEWS[Math.min(fans, NEWS.length - 1)], 0.05, 1.3);
        fans = Math.min(FAME.most, fans + 1);
        K.head(t, v);
        K.bits.hearts(v, 9, 0.5);
        for (let i = 0; i < 5; i++) K.after(i * 0.07, () => K.play('like', 0.5, 0.9 + 0.12 * i));
      }
    };
  },

  // LONG STORY
  otto: (K) => {
    const TOLD: [from: number, text: string][] = [[0.1, 'SO, ANYWAY...'], [0.34, 'WHERE WAS I?'], [0.62, 'BACK IN MY DAY...'], [1, 'LONG STORY SHORT:']];
    let told = 0;
    let said = 0;
    return {
      cuts: [...TOLD.map(([, x], i): Cut => [x, i < 3 ? INK.milk : INK.gold]), ['THE END.', INK.red]],
      get sign() {
        return told;
      },
      aim: (d) => void (d.amount *= 1 + STORY.force * told),
      fired() {
        told = Math.min(1, told + K.me.stats.fireInterval / STORY.long);
        if (said < TOLD.length && told >= TOLD[said][0]) K.gun(TOLD[said++][1], 0.036, 1.5);
      },
      killed(t) {
        if (told > 0.5 && K.may('end', 2)) K.over(t, 'THE END.', 0.055, 1.2);
      },
      update(dt, held) {
        if (held && K.me.quiet < STORY.stays) return;
        told = Math.max(0, told - 1.5 * dt);
        if (!told) said = 0;
      }
    };
  },

  // FROM ONE TO TEN
  emil: (K) => {
    let grade = 5;
    const roll = (): void => void (grade = 1 + Math.floor(Math.random() * 10));
    return {
      cuts: GRADES.map((_, i): Cut => [`${i + 1}/10`, i < 9 ? TEACHER : INK.prize]),
      aim: (d) => void (d.amount *= GRADES[grade - 1]),
      hit({ t, dir }) {
        K.over(t, `${grade}/10`, 0.045 + 0.003 * grade, 1, true);
        if (grade < 10) {
          if (grade < 3) K.play('brass-sad', 0.3, 1.25);
          return;
        }
        K.play('applause', 0.45, 1.1);
        K.shove(t, dir, 9, 6, 1);
      },
      fired: roll
    };
  },

  // CLIFFHANGER
  idris: (K) => ({
    cuts: [['AND THEN...', INK.milk], ['WITHOUT ANY|WARNING...', INK.gold], ['THE END!', INK.boom], ['TO BE|CONTINUED...', INK.violet]],
    aim: (d) => void (K.me.mag === 0 && (d.amount *= ENDING)),
    hit({ t, dir, killed, point }) {
      if (K.me.mag) return;
      K.over(t, killed ? 'THE END!' : 'TO BE|CONTINUED...', 0.065, 1.5);
      K.play('drum', 1, 0.7);
      K.shove(t, dir, 9, 5, 1);
      K.arena.fx.star(point, 1.8, '#ffd98a', 0.26);
      K.arena.fx.shake += 0.3;
    },
    fired(met) {
      const { mag } = K.me;
      if (mag === 2) K.gun('AND THEN...', 0.036, 1.3);
      else if (mag === 1) K.gun('WITHOUT ANY|WARNING...', 0.036, 1.6);
      else if (!mag && !met) K.gun('TO BE|CONTINUED...', 0.036, 1.3);
      if (mag === 1 || mag === 2) K.play('heart', 0.8, mag === 1 ? 1.25 : 1);
    }
  }),

  // MONOLOGUE
  casimir: (K) => {
    let wait = 0;
    const share = (): number => THREE.MathUtils.clamp((wait - SPEECH.starts) / SPEECH.long, 0, 1);
    return {
      cuts: [['AHEM...', INK.milk], ['AS I WAS SAYING:', INK.violet], ['WHERE WAS I?', INK.violet], ['AND ANOTHER THING!', INK.violet]],
      get gauge() {
        const k = share();
        return k ? { kind: 'charge' as const, v: k } : null;
      },
      aim: (d) => void (d.amount *= 1 + SPEECH.force * share()),
      hit({ t, point }) {
        if (share() < 0.9) return;
        K.over(t, K.pick(['AS I WAS SAYING:', 'WHERE WAS I?', 'AND ANOTHER THING!']), 0.05, 1.4);
        K.arena.fx.star(point, 1.2, '#c9a0ff', 0.22);
      },
      fired: () => void (wait = 0),
      update(dt, held) {
        const was = share();
        wait = held && K.me.quiet > 0.1 && !K.me.isReloading ? wait + dt : held ? wait : 0;
        if (was < 1 && share() === 1) {
          K.play('charge', 0.22, 1.5);
          if (K.me.aimK > 0.5) K.gun('AHEM...', 0.03);
        }
        if (share() === 1 && K.me.aimK > 0.5 && K.may('glow', 0.12)) K.arena.fx.put(K.me.person.muzzle(v), null, { life: 0.22, size: 0.2, grow: 0.3, color: '#c9a0ff', bright: 3, light: 1, tile: Tile.Star, spin: 3 });
      }
    };
  }
};
