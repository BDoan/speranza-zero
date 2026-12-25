import * as THREE from 'three';
import { INK } from '../../fx/comic';
import type { Make } from '../knack';

/** Guns that look after whoever holds them: their peace of mind, their health, their magazine. */

/** Inner Peace: seconds of standing still until one has found it, how much harder it hits then, and shield a second. */
const PEACE = { comes: 2.2, goes: 0.4, still: 0.5, force: 0.5, shield: 9 };
/** Hold My Soup: how much harder it hits at death's door. */
const DARE = 0.75;
/** Personal Best: seconds for a round while one runs. */
const RUN = 0.09;
/** Dripping Tap: seconds for a drop. */
const DROP = 0.85;
/** Zero Stars: health for a bad review. */
const MEAL = 22;

const v = new THREE.Vector3();
const w = new THREE.Vector3();
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

export const MOODS: Record<string, Make> = {
  // INNER PEACE
  amaya: (K) => {
    let calm = 0;
    let breath = 0;
    return {
      cuts: [['OMMM...', INK.ice], ['BREATHE|OUT', INK.mint]],
      get gauge() {
        return calm > 0.02 ? { kind: 'charge' as const, v: calm } : null;
      },
      aim: (d) => void (d.amount *= 1 + PEACE.force * calm),
      killed(t) {
        if (calm > 0.9) K.over(t, 'BREATHE|OUT', 0.05, 1.4);
      },
      update(dt, held) {
        const p = K.me;
        const still = held && Math.hypot(p.vel.x, p.vel.z) < PEACE.still && !p.rolling;
        const was = calm;
        calm = THREE.MathUtils.clamp(calm + dt / (still ? PEACE.comes : -PEACE.goes), 0, 1);
        if (calm < 1) return;
        const { fx } = K.arena;
        if (was < 1) {
          K.play('bowl', 0.5);
          if (K.may('om', 6)) K.gun('OMMM...', 0.036, 1.8);
          breath = 0;
        }
        K.guard(PEACE.shield * dt);
        if ((breath -= dt) > 0) return;
        breath = 1.3;
        fx.ring(v.copy(p.pos).setY(p.pos.y + 0.06), 1.5, '#8ff0d8', 1.1, 0.8);
        for (let i = 0; i < 4; i++) fx.put(v.set(p.pos.x + rnd(-0.6, 0.6), p.pos.y + rnd(0.1, 0.5), p.pos.z + rnd(-0.6, 0.6)), w.set(0, rnd(0.4, 0.9), 0), { life: rnd(0.9, 1.5), size: rnd(0.03, 0.06), color: '#b8ffe8', bright: 3, light: 1 });
      }
    };
  },

  // PARTICIPATION TROPHY
  oona: (K) => {
    const CHEERS = ['GOOD TRY!', 'SO CLOSE!', 'ALMOST!', 'NICE EFFORT!'];
    return {
      cuts: [...CHEERS.map((x, i): [string, typeof INK.gold] => [x, [INK.gold, INK.mint, INK.pink, INK.ice][i]]), ['EVERYBODY|WINS!', INK.prize]],
      fired(met, end) {
        const p = K.me;
        if (met) return;
        p.mag = Math.min(p.stats.magCapacity, p.mag + 1);
        if (!K.may('cheer', 0.8)) return;
        K.comic.pop(K.pick(CHEERS), v.copy(end).lerp(p.center(w), 0.08), 0.042, 1);
        K.play('toot', 0.16, 1.7);
      },
      killed(t) {
        K.over(t, 'EVERYBODY|WINS!', 0.052, 1.4);
        K.play('applause', 0.4, 1.1);
        for (let i = 0; i < 12; i++) K.arena.fx.chip(t.center(v), w.set(rnd(-3, 3), rnd(3, 6), rnd(-3, 3)), 0.06, 0.004, 0.05, ['#ffd23a', '#ff5a9a', '#4ac8ff', '#7ce86a'][i % 4], rnd(1.4, 2.4));
      }
    };
  },

  // HOLD MY SOUP
  tamsin: (K) => {
    const dare = (): number => 1 - K.me.hp / K.me.maxHp;
    return {
      cuts: [['HOLD|MY SOUP!', INK.boom], ['WATCH|THIS!', INK.gold], ['SPLASH!', INK.red]],
      get sign() {
        return dare();
      },
      aim: (d) => void (d.amount *= 1 + DARE * dare()),
      hit({ t }) {
        if (dare() > 0.55 && K.may('soup', 3)) K.over(t, K.pick(['HOLD|MY SOUP!', 'WATCH|THIS!']), 0.06, 1.3);
        else if (K.may('splash', 1.2)) K.over(t, 'SPLASH!', 0.042);
      },
      fired() {
        const { fx } = K.arena;
        const p = K.me;
        p.person.muzzle(v);
        for (let i = 0; i < 14; i++) {
          w.set(-Math.sin(p.yaw), Math.sin(p.pitch) + 0.15, -Math.cos(p.yaw)).multiplyScalar(rnd(3, 11)).add(new THREE.Vector3(rnd(-1.6, 1.6), rnd(0, 2), rnd(-1.6, 1.6)));
          fx.chip(v, w, rnd(0.02, 0.06), rnd(0.02, 0.05), rnd(0.02, 0.06), i % 5 ? '#e2532a' : i % 2 ? '#f0a23c' : '#5fae4a', rnd(0.8, 1.6));
        }
        K.play('splat', 0.35, rnd(0.9, 1.1));
      }
    };
  },

  // PERSONAL BEST
  kofi: (K) => {
    let next = 0;
    let ran = 0;
    return {
      cuts: [['PERSONAL BEST!', INK.boom], ['NEW RECORD!', INK.gold]],
      update(dt, held) {
        const p = K.me;
        if (!held || !p.person.sprinting || p.isReloading) {
          ran = 0;
          return;
        }
        if (p.mag >= p.stats.magCapacity || p.reserve <= 0 || (next -= dt) > 0) return;
        next = RUN;
        p.mag++;
        p.reserve--;
        ran++;
        K.play('tick', 0.22, 1 + 0.6 * (p.mag / p.stats.magCapacity));
        if (p.mag < p.stats.magCapacity || ran < 5) return;
        K.gun(K.pick(['PERSONAL BEST!', 'NEW RECORD!']), 0.036, 1.3);
        K.play('rack', 0.6, 1.2);
      },
      killed: () => void (K.me.stamina = Math.min(100, K.me.stamina + 35))
    };
  },

  // DRIPPING TAP
  haru: (K) => {
    let next = 0;
    let n = 0;
    return {
      cuts: [['PLIP', INK.ice], ['PLOP', INK.ice]],
      update(dt, held) {
        const p = K.me;
        if (!held || p.isReloading || p.mag >= p.stats.magCapacity || (next -= dt) > 0) return;
        next = DROP;
        p.mag++;
        K.play('drip', 0.5, rnd(0.9, 1.25));
        if (n++ % 2 === 0) K.gun(n % 4 === 1 ? 'PLIP' : 'PLOP', 0.024, 0.6);
        p.person.gun?.magazine(v);
        K.arena.fx.put(v, w.set(0, -0.4, 0), { life: 0.5, size: 0.05, color: '#8fdcff', bright: 1.6, gravity: 7, light: 1 });
      }
    };
  },

  // ZERO STARS
  tadeo: (K) => {
    const REVIEWS = ['ZERO|STARS', 'TOO|SALTY', 'OVERCOOKED', 'BIT DRY', 'MY|COMPLIMENTS|TO NOBODY', 'WOULD NOT|EAT AGAIN'];
    let n = 0;
    return {
      cuts: REVIEWS.map((x, i): [string, typeof INK.gold] => [x, i ? INK.milk : INK.red]),
      killed(t) {
        K.over(t, REVIEWS[n++ % REVIEWS.length], 0.05, 1.5);
        K.play('munch', 0.7);
        const { fx } = K.arena;
        if (K.heal(MEAL) > 1) {
          K.play('heal', 0.4, 1.1);
          K.me.center(v);
          for (let i = 0; i < 6; i++) fx.put(v, w.set(rnd(-0.7, 0.7), rnd(0.8, 1.7), rnd(-0.7, 0.7)), { life: rnd(0.5, 0.9), size: 0.08, color: '#8dffa0', bright: 4, light: 1, drag: 1.5 });
        }
      }
    };
  }
};
