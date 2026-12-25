import * as THREE from 'three';
import { Foe, rnd } from '../../ai/foe';
import { isGiant } from '../../ai/wardens';
import { steam } from '../../fx/arsenal';
import { INK } from '../../fx/comic';
import type { Make } from '../knack';
import type { Damage, Target } from '../targets';

/** Guns that have it in for others: they trip them, throw them about, cook them, or come back to them later. */

/** Leg Day: what a hit on a leg counts, and one anywhere else; at how much they go down, and seconds until it can happen again. */
const LEGS = { leg: 1, rest: 0.34, falls: 3, again: 5 };
/** Timber!: metres within which the dead take others along, and how much that hurts. */
const TREE = { r: 4.8, hurts: 42 };
/** Plus One: how hard it pulls, how high, and from how many metres on. */
const HUG = { pull: 9, up: 3.4, from: 2.4 };
/** Rough Landing: every so many hits somebody flies, and coming down hurts. */
const FLIGHT = { every: 5, push: 6, up: 13, hurts: 46 };
/** Déjà Vu: seconds until a hit comes back, how much of it does, and how long before that one hears it coming. */
const AGAIN = { after: 2.4, share: 0.4, swell: 0.4 };
/** Lag: seconds until it arrives, how much harder, and how often they jump back to where they were. */
const LAG = { late: 1.3, force: 1.35, back: 0.4, step: 0.07 };
/** Slow Cooker: seconds until they are done, damage a second meanwhile, and how much the bell hurts. */
const COOK = { long: 5.5, heat: 15, bite: 0.5, done: 45 };
/** Bug Spray: how much harder it hits whatever has more than two legs. */
const SPRAY = 1.8;
const BUGS = new Set(['skitter', 'mauler', 'bulwark']);
/** Do Not Disturb: how much harder on whoever has not noticed, and within how many metres everybody turns over and sleeps on. */
const SLEEP = { force: 1.4, r: 18 };
/** Late Checkout: whoever has less health than this share is gone. The giants are regulars and may stay a little longer. */
const CHECKOUT = { guest: 0.4, giant: 0.15 };

const UP = new THREE.Vector3(0, 1, 0);
const v = new THREE.Vector3();
const w = new THREE.Vector3();

export const GRUDGES: Record<string, Make> = {
  // LEG DAY
  tove: (K) => {
    const sore = new Map<Target, { n: number; left: number }>();
    return {
      cuts: [['LEG DAY!', INK.boom], ['AND DOWN!', INK.gold], ['ONE MORE!', INK.mint]],
      hit({ t, zone, dir, killed }) {
        if (killed) return;
        const x = sore.get(t) ?? { n: 0, left: 0 };
        sore.set(t, x);
        if (x.n < 0) return;
        x.left = 1.6;
        if ((x.n += zone === 'leg' ? LEGS.leg : LEGS.rest) < LEGS.falls) return;
        x.n = -1;
        x.left = LEGS.again;
        K.trip(t, dir);
        K.over(t, K.pick(['LEG DAY!', 'LEG DAY!', 'AND DOWN!', 'ONE MORE!']), 0.06, 1.2);
        K.play('slip', 0.5, 0.8);
      },
      update(dt) {
        sore.forEach((x, t) => (!t.alive || (x.left -= dt) <= 0) && sore.delete(t));
      }
    };
  },

  // TIMBER!
  corin: (K) => ({
    cuts: [['TIMBER!', INK.boom], ['ANOTHER|ONE!', INK.gold]],
    killed(t) {
      const at = t.center(new THREE.Vector3());
      K.over(t, 'TIMBER!', 0.075, 1.5);
      K.play('break-wood', 0.9, 0.8);
      K.after(0.32, () => {
        K.arena.fx.slam(at, 1.8, 0.7);
        for (const f of K.near(at, TREE.r, t)) {
          w.subVectors(f.pos, at).setY(0);
          K.trip(f, w.clone());
          K.deal(f, TREE.hurts, w);
          if (f.alive) K.over(f, 'ANOTHER|ONE!', 0.045);
        }
      });
    }
  }),

  // PLUS ONE
  joss: (K) => ({
    cuts: [['COME|HERE!', INK.pink], ['PLUS|ONE!', INK.gold], ['BRING|IT IN!', INK.pink]],
    hit({ t, killed }) {
      const me = K.me;
      w.subVectors(me.pos, t.pos).setY(0);
      if (killed || w.length() < HUG.from || !K.may(`hug-${t.id}`, 0.4)) return;
      // Not through the player, but nearly.
      K.shove(t, w, HUG.pull * Math.min(1, (w.length() - 1.2) / 5), HUG.up, 0.4);
      K.play('swing', 0.5, 0.75);
      if (K.may('hug', 1)) K.over(t, K.pick(['COME|HERE!', 'PLUS|ONE!', 'BRING|IT IN!']), 0.05);
      const start = t.center(new THREE.Vector3());
      K.arena.arsenal.arc((o) => o.copy(start), (o) => t.center(o), 0.16, 0.25, '#ff8ad0');
    }
  }),

  // ROUGH LANDING
  sanna: (K) => {
    let n = 0;
    const up: { t: Target; age: number }[] = [];
    return {
      cuts: [['WHEEE!', INK.ice], ['OW!', INK.red], ['ROUGH|LANDING!', INK.boom]],
      hit({ t, dir, killed }) {
        if (++n < FLIGHT.every) return;
        n = 0;
        K.shove(t, dir, FLIGHT.push, FLIGHT.up, 1.1);
        K.over(t, 'WHEEE!', 0.055, 1);
        K.play('boing', 0.8, rnd(0.92, 1.1));
        if (!killed) up.push({ t, age: 0 });
      },
      update(dt) {
        for (let i = up.length - 1; i >= 0; i--) {
          const { t } = up[i];
          const age = (up[i].age += dt);
          const high = t.pos.y - K.arena.solids.height(t.pos.x, t.pos.z, t.pos.y);
          if (t.alive && (age < 0.3 || (high > 0.12 && age < 1.6))) continue;
          up.splice(i, 1);
          if (!t.alive) continue;
          K.play('bonk', 0.8, 0.85);
          K.arena.fx.dust(t.pos, 0.9, 6);
          K.over(t, 'OW!', 0.05);
          K.over(t, 'ROUGH|LANDING!', 0.055, 1.3);
          K.deal(t, FLIGHT.hurts, UP);
          // The plasters come off.
          for (let j = 0; j < 5; j++) K.arena.fx.chip(t.center(v), w.set(rnd(-2, 2), rnd(2, 4), rnd(-2, 2)), 0.09, 0.006, 0.03, j % 2 ? '#f0c08a' : '#ff9ab8', rnd(1.4, 2.2));
        }
      }
    };
  },

  // DÉJÀ VU
  anselm: (K) => {
    const from = new THREE.Vector3();
    return {
      cuts: [['AGAIN!', INK.violet], ['HAVE WE|MET?', INK.violet], ['THIS|AGAIN?', INK.milk], ['TWICE!', INK.violet]],
      hit({ t, dir, amount, zone, killed }) {
        if (killed) return;
        K.me.person.muzzle(from);
        const start = from.clone();
        const way = dir.clone();
        K.after(AGAIN.after - AGAIN.swell, () => void (t.alive && K.play('again', 0.6, 1)));
        K.after(AGAIN.after, () => {
          if (!t.alive) return;
          const at = t.aimAt(new THREE.Vector3());
          const { fx } = K.arena;
          fx.tracer(start, at, '#c79bff', 4);
          fx.star(at, 0.9, '#c79bff', 0.22);
          fx.ring(at, 1.1, '#a45cff', 0.35, 1.6);
          if (K.may('again', 0.9)) K.over(t, K.pick(['AGAIN!', 'HAVE WE|MET?', 'THIS|AGAIN?', 'TWICE!']), 0.048);
          const st = K.me.stats;
          K.pass({ amount: amount * AGAIN.share, dir: way, point: at, zone, from: K.me, kind: 'melee', pen: st.penPower, shield: 1, armor: 1 }, t);
        });
      }
    };
  },

  // LAG
  jin: (K) => {
    const late = new Map<Target, { left: number; blows: Map<string, Damage>; way: THREE.Vector3[]; step: number; back: number }>();
    const land = (t: Target): void => {
      const x = late.get(t)!;
      late.delete(t);
      const at = t.center(new THREE.Vector3());
      for (const b of x.blows.values()) if (t.alive) K.pass({ ...b, amount: b.amount * LAG.force, point: at, kind: 'melee' }, t);
      K.over(t, t.alive ? 'LAG!' : 'CONNECTION|LOST', t.alive ? 0.05 : 0.056, t.alive ? 0.7 : 1.5);
      K.play('snap', 0.5, 1.3);
      // Pieces of a bad picture.
      for (let i = 0; i < 12; i++) K.arena.fx.chip(at, w.set(rnd(-5, 5), rnd(0, 4), rnd(-5, 5)), rnd(0.05, 0.16), rnd(0.03, 0.06), 0.02, ['#ff2fd0', '#28f0ff', '#ffffff', '#6a3cff'][i % 4], rnd(0.4, 0.9), 1.4);
    };
    return {
      cuts: [['BUFFERING...', INK.ice], ['LAG!', INK.pink], ['CONNECTION|LOST', INK.red]],
      aim(d, t) {
        const x = late.get(t) ?? { left: LAG.late, blows: new Map<string, Damage>(), way: [], step: 0, back: LAG.back };
        late.set(t, x);
        const old = x.blows.get(d.zone);
        if (old) old.amount += d.amount;
        else x.blows.set(d.zone, { ...d, dir: d.dir.clone(), gun: undefined });
        d.amount = 0;
      },
      update(dt) {
        late.forEach((x, t) => {
          if (!t.alive) return void late.delete(t);
          if ((x.left -= dt) <= 0) return land(t);
          K.badge(t, 'BUFFERING...', 0.028 + 0.002 * Math.sin(x.left * 30));
          if (!(t instanceof Foe) || isGiant(t) || t.stunned > 0) return;
          // Two steps ahead, one step back.
          if ((x.step -= dt) <= 0) {
            x.step = LAG.step;
            x.way.push(t.pos.clone());
            if (x.way.length > 6) x.way.shift();
          }
          if ((x.back -= dt) > 0) return;
          x.back = LAG.back;
          t.pos.copy(x.way[0]);
          x.way.length = 0;
        });
      }
    };
  },

  // SLOW COOKER
  hedda: (K) => {
    const pot = new Map<Target, { age: number; bite: number }>();
    const STEPS = ['RARE', 'MEDIUM', 'WELL DONE'];
    return {
      cuts: [['RARE', INK.pink], ['MEDIUM', INK.gold], ['WELL DONE', INK.red], ['DONE!', INK.boom], ['SERVED!', INK.boom]],
      hit({ t, killed }) {
        if (!killed && !pot.has(t)) pot.set(t, { age: 0, bite: COOK.bite });
      },
      killed(t) {
        if (!pot.delete(t)) return;
        K.over(t, 'SERVED!', 0.06, 1.3);
        K.play('bell', 0.6, 1.5);
      },
      update(dt) {
        pot.forEach((x, t) => {
          if (!t.alive) return void pot.delete(t);
          x.age += dt;
          if (x.age >= COOK.long) {
            pot.delete(t);
            K.over(t, 'DONE!', 0.065, 1.3);
            K.play('bell', 0.7, 1.5);
            K.deal(t, COOK.done, UP, 'fire');
            return;
          }
          K.badge(t, STEPS[Math.floor((x.age / COOK.long) * 3)], 0.028);
          if ((x.bite -= dt) > 0) return;
          x.bite = COOK.bite;
          steam(K.arena.fx, K.head(t, v).setY(v.y - 0.25));
          K.play('sizzle', 0.4, rnd(0.9, 1.1), v.clone());
          K.deal(t, COOK.heat * COOK.bite, UP, 'fire', true);
        });
      }
    };
  },

  // BUG SPRAY
  sven: (K) => {
    const bug = (t: Target): boolean => BUGS.has((t as { kind?: string }).kind ?? '');
    return {
      cuts: [['A BUG!', INK.mint], ['EWWW!', INK.mint], ['SPLAT!', INK.boom]],
      aim: (d, t) => void (bug(t) && (d.amount *= SPRAY)),
      hit({ t, killed }) {
        if (!killed && bug(t) && K.may('bug', 1.4)) K.over(t, K.pick(['A BUG!', 'EWWW!']), 0.05);
      },
      killed(t) {
        if (!bug(t)) return;
        K.over(t, 'SPLAT!', 0.065, 1.3);
        K.play('splat', 0.8, 0.8);
        for (let i = 0; i < 12; i++) K.arena.fx.chip(t.center(v), w.set(rnd(-4, 4), rnd(1, 5), rnd(-4, 4)), rnd(0.04, 0.1), rnd(0.03, 0.07), rnd(0.04, 0.1), i % 3 ? '#9be23a' : '#5d9a1c', rnd(1, 2));
      }
    };
  },

  // DO NOT DISTURB
  lenz: (K) => {
    let hushed = false;
    return {
      cuts: [['SHHH!', INK.violet], ['SLEEP|TIGHT', INK.violet]],
      aim(d, t) {
        hushed = t instanceof Foe && t.notice() < 1;
        if (hushed) d.amount *= SLEEP.force;
      },
      hit({ t, killed }) {
        if (!hushed) return;
        K.over(t, killed ? 'SLEEP|TIGHT' : 'SHHH!', 0.05, 1.3);
        K.play('shush', 0.7);
        if (killed) for (const f of K.near(t.pos, SLEEP.r, t)) f.senses.forget(K.me.id);
      }
    };
  },

  // LATE CHECKOUT
  concierge: (K) => ({
    cuts: [['CHECKED|OUT', INK.stamp], ['PLEASE|LEAVE', INK.gold]],
    hit({ t, dir, killed }) {
      if (killed || !(t instanceof Foe)) return;
      if (t.hp > t.maxHp * (isGiant(t) ? CHECKOUT.giant : CHECKOUT.guest)) {
        if (K.may('please', 2.5)) K.over(t, 'PLEASE|LEAVE', 0.045);
        return;
      }
      t.shield = 0;
      K.shove(t, dir, 6, 4, 1);
      K.deal(t, t.hp * 3 + 50, dir);
    },
    killed(t) {
      K.over(t, 'CHECKED|OUT', 0.065, 1.6);
      K.play('stamp', 1);
      K.play('bell', 0.7, 1.4);
    }
  })
};
