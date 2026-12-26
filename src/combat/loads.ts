import * as THREE from 'three';
import { Foe, rnd } from '../ai/foe';
import { isGiant } from '../ai/wardens';
import type { Loop } from '../audio/sound';
import { T } from '../config/tuning';
import { INK } from '../fx/comic';
import { smoulder } from '../fx/oddities';
import { Bees, bounce, drip, kernel, popcorn } from '../fx/rounds';
import type { AmmoId } from '../types/game';
import type { Make, Strike } from './knack';
import type { Knacks } from './knacks';
import { Damage, firstTarget, missAngle, Target } from './targets';
import { personOf } from './trick';
import { dye, Tint } from './tint';

/**
 * What some kinds of rounds do besides hurting: they burn, bounce, stick or pop, out of any gun that takes them. Each works
 * like the trick of a gun (`Knack`), and both can be at work in one shot. How hard the bullets themselves hit is written in
 * `AMMO_SPECS`.
 */

/**
 * Hot rounds: the share of a hit that goes on burning, per second; how much of that adds up at most, on giants too; for how
 * many seconds; seconds between two bites; how near somebody must stand to catch it, and how much of it.
 */
const HOT = { share: 0.2, most: 42, giant: 70, long: 3, bite: 0.35, near: 2.3, passes: 0.6, spread: 0.7 };
/** Rubber: walls one bullet can leave, how far it flies after each, how far it looks to the side for somebody (radians) and how much further after each, how much harder it hits after each, and how it shoves. */
const RUBBER = { walls: 4, far: 38, sees: 0.5, wider: 0.14, more: 0.3, push: 2.6 };
/** Honey: the damage that covers a person, a machine, a giant; how much slower that makes them; seconds until it dries; seconds stuck; the bees' seconds, their stings and how often; how far they fly to the next one, and until the same one is covered again. */
const HONEY = { person: 210, machine: 420, giant: 2600, slow: 0.62, wet: 2.6, stuck: 1.5, bees: 5, sting: 7, every: 0.4, next: 11, again: 7 };
/** Popcorn: how much of a hit waits as corn, seconds after the last hit until it pops, and after the first at the latest; how far it reaches and what it does there; how much of it throws somebody high. */
const CORN = { share: 0.62, wait: 0.75, most: 1.9, r: 2.8, side: 0.45, high: 170 };

const UP = new THREE.Vector3(0, 1, 0);
const HONEYED: Tint = { paint: new THREE.Color(1.35, 0.8, 0.12), shine: new THREE.Color(0.3, 0.16, -0.16) };
const c = new THREE.Vector3();
const v = new THREE.Vector3();
const w = new THREE.Vector3();

/** How strong a hit was meant to be, as the numbers in `ballistics.ts` go. */
const force = (s: Strike): number => s.amount / T.damage.v;
const wideOf = (t: Target): number => (personOf(t) ? 0.3 : t.reach * 0.55);

const hot: Make = (K: Knacks) => {
  const burning = new Map<Target, { power: number; left: number; wait: number; lick: number; spread: number }>();
  let roar: Loop | null = null;
  const light = (t: Target, power: number): void => {
    const x = burning.get(t);
    const most = isGiant(t) ? HOT.giant : HOT.most;
    if (x) {
      x.power = Math.min(most, x.power + power);
      x.left = HOT.long;
      return;
    }
    burning.set(t, { power: Math.min(most, power), left: HOT.long, wait: HOT.bite, lick: 0, spread: HOT.spread });
    if (K.may('hot-lit', 0.25)) K.play('flame', 0.5, rnd(1, 1.2), t.pos);
  };
  return {
    cuts: [['HOT|POTATO!', INK.boom], ['WELL|DONE!', INK.red]],
    hit(s) {
      if (s.t.alive) light(s.t, force(s) * HOT.share);
    },
    update(dt) {
      let near: Target | null = null;
      burning.forEach((x, t) => {
        x.left -= dt;
        if (!t.alive || x.left <= 0) return void burning.delete(t);
        if (!near || t.pos.distanceToSquared(K.me.pos) < near.pos.distanceToSquared(K.me.pos)) near = t;
        if ((x.spread -= dt) <= 0) {
          x.spread = HOT.spread;
          const next = K.near(t.center(w), HOT.near, t).find((f) => !burning.has(f));
          if (next) {
            light(next, x.power * HOT.passes);
            K.over(next, 'HOT|POTATO!', 0.05, 1.1);
          }
        }
        if ((x.lick -= dt) <= 0) {
          x.lick = 0.09;
          smoulder(K.arena.fx, t.center(c), Math.min(2, 0.65 + t.reach * 0.4));
        }
        if ((x.wait -= dt) > 0) return;
        x.wait += HOT.bite;
        if (K.deal(t, x.power * HOT.bite, UP, 'fire', true).killed) K.over(t, 'WELL|DONE!', 0.055, 1.3);
      });
      const at = near as Target | null;
      if (at) (roar ??= K.arena.sound.loop('fire', 0)).set(at.pos, 0.5);
      else if (roar) {
        roar.stop();
        roar = null;
      }
    },
    dispose: () => roar?.stop()
  };
};

const rubber: Make = (K: Knacks) => {
  const at = new THREE.Vector3();
  const go = new THREE.Vector3();
  /** Turns `go` to whoever stands nearest to its way, if a wall does not hide them. */
  const seek = (n: number): void => {
    let best = RUBBER.sees + RUBBER.wider * n;
    let to: Foe | null = null;
    for (const f of K.near(at, RUBBER.far)) {
      const off = missAngle(at, go, f.aimAt(c), f.reach * 0.4);
      if (off >= best || !K.arena.solids.clear(at.x, at.y, at.z, c.x, c.y, c.z)) continue;
      best = off;
      to = f;
    }
    if (to) go.subVectors(to.aimAt(c), at).normalize();
  };
  return {
    cuts: [['BOING!', INK.pink], ['TRICK|SHOT!', INK.prize]],
    hit(s) {
      if (s.t.alive && !isGiant(s.t)) K.shove(s.t, s.dir, RUBBER.push * Math.min(1.6, force(s) / 60), 1, 0.12);
    },
    wall(point, dir, normal) {
      const { arena, me } = K;
      const { fx, solids } = arena;
      const st = me.stats;
      at.copy(point).addScaledVector(normal, 0.03);
      go.copy(dir).reflect(normal);
      for (let n = 1; n <= RUBBER.walls; n++) {
        bounce(fx, at);
        if (K.may('boing', 0.07)) K.play('boing', 0.34, rnd(1.25, 1.6) + 0.12 * n, at);
        seek(n);
        const wall = solids.ray(at.x, at.y, at.z, go.x, go.y, go.z, RUBBER.far);
        const struck = firstTarget(arena.targets, at, go, wall ? wall.dist : RUBBER.far, (t) => t.team === 'player', 0.05);
        const end = v.copy(at).addScaledVector(go, struck ? struck.dist : wall ? wall.dist : RUBBER.far);
        fx.tracer(at, end, st.tracerColor, 3.4);
        if (struck) {
          const d: Damage = {
            amount: st.fleshDamage * T.damage.v * (1 + RUBBER.more * n), dir: go.clone(), point: end.clone(), zone: struck.zone, from: me, kind: 'bullet', gun: true,
            pen: st.penPower, shield: st.shieldMult, armor: st.arcArmorMult
          };
          const t = struck.target;
          const r = K.pass(d, t);
          if (t.alive && !isGiant(t)) K.shove(t, go, RUBBER.push * Math.min(1.6, st.fleshDamage / 60), 1, 0.12);
          if (r.killed) K.over(t, 'TRICK|SHOT!', 0.06, 1.4);
          else if (K.may('boing-word', 0.8)) K.over(t, 'BOING!', 0.045, 0.8);
          return;
        }
        if (!wall) return;
        w.set(wall.nx, wall.ny, wall.nz);
        at.copy(end).addScaledVector(w, 0.03);
        go.reflect(w);
      }
    }
  };
};

const honey: Make = (K: Knacks) => {
  interface Sweet {
    /** How much of them is covered, 0..1, and how much of that one sees by now. */
    k: number;
    seen: number;
    wet: number;
    again: number;
    drip: number;
  }
  const sweet = new Map<Foe, Sweet>();
  const swarms: { on: Foe | null; at: THREE.Vector3; left: number; wait: number; age: number; seed: number }[] = [];
  const bees = new Bees(K.arena.scene);
  let hum: Loop | null = null;
  return {
    cuts: [['STUCK!', INK.gold], ['BEES!', INK.boom], ['OH NO,|BEES!', INK.boom]],
    hit(s) {
      const f = s.t;
      if (!(f instanceof Foe) || !f.alive) return;
      let x = sweet.get(f);
      if (!x) sweet.set(f, (x = { k: 0, seen: 0, wet: 0, again: 0, drip: 0 }));
      if (x.again > 0) return;
      x.wet = HONEY.wet;
      x.k = Math.min(1, x.k + force(s) / (personOf(f) ? HONEY.person : isGiant(f) ? HONEY.giant : HONEY.machine));
      if (K.may('honey', 0.12)) K.play('squash', 0.3, rnd(1.3, 1.6), s.point);
      if (x.k < 1) return;
      x.again = HONEY.again;
      K.shove(f, UP, 0, 0, HONEY.stuck);
      K.play('squash', 0.9, 0.8, f.pos);
      K.over(f, 'STUCK!', 0.052, 1.1);
      K.after(0.7, () => {
        if (swarms.length >= 3) swarms.shift();
        swarms.push({ on: f, at: f.center(new THREE.Vector3()), left: HONEY.bees, wait: 0.3, age: 0, seed: Math.random() * 9 });
        K.over(f, K.pick(['BEES!', 'OH NO,|BEES!']), 0.06, 1.4);
      });
    },
    update(dt) {
      const { fx, solids, sound } = K.arena;
      sweet.forEach((x, f) => {
        if (!f.body.parent) return void sweet.delete(f);
        x.again -= dt;
        if ((x.wet -= dt) <= 0 || !f.alive) x.k = Math.max(0, x.k - 0.8 * dt);
        const was = x.seen;
        x.seen += (x.k - x.seen) * (1 - Math.exp(-8 * dt));
        if (x.k === 0 && x.seen < 0.01) x.seen = 0;
        if (f.alive) f.slow = 1 - HONEY.slow * x.seen;
        if (Math.abs(x.seen - was) > 0.003 || (was && !x.seen)) dye(f, HONEYED, x.seen);
        if ((x.drip -= dt) <= 0 && x.seen > 0.05) {
          x.drip = 0.16 - 0.1 * x.seen;
          drip(fx, f.center(c), wideOf(f), solids.height(f.pos.x, f.pos.z, f.pos.y));
        }
        if (x.seen || x.again > 0) return;
        f.slow = 1;
        sweet.delete(f);
      });
      bees.begin(dt);
      for (let i = swarms.length - 1; i >= 0; i--) {
        const b = swarms[i];
        b.age += dt;
        // Who has nobody left to sting looks for the next one.
        if (!b.on?.alive) b.on = K.near(b.at, HONEY.next)[0] ?? null;
        if ((b.left -= dt) <= 0) {
          swarms.splice(i, 1);
          continue;
        }
        if (b.on) b.at.lerp(b.on.center(c), 1 - Math.exp(-3.5 * dt));
        else b.at.y += 1.2 * dt;
        bees.swarm(b.at, b.on ? 0.45 + wideOf(b.on) : 0.7, Math.min(1, b.age * 2.5, b.left * 2), b.seed);
        if (!b.on || (b.wait -= dt) > 0) continue;
        b.wait += HONEY.every;
        if (b.at.distanceTo(c) < 1.3 + b.on.reach) K.deal(b.on, HONEY.sting, UP, 'melee', true);
      }
      bees.end();
      if (swarms.length) {
        hum ??= sound.loop('livewire-hum', 0);
        hum.set(swarms[0].at, 0.75, 1.9 + 0.12 * Math.sin(K.arena.time * 7));
      } else if (hum) {
        hum.stop();
        hum = null;
      }
    },
    dispose() {
      hum?.stop();
      bees.dispose();
    }
  };
};

const corn: Make = (K: Knacks) => {
  const loaded = new Map<Target, { n: number; wait: number; age: number; tick: number }>();
  const pop = (t: Target, n: number): void => {
    const { fx } = K.arena;
    const at = t.center(new THREE.Vector3());
    const k = Math.min(1, n / CORN.high);
    popcorn(fx, at, k);
    K.play('popcorn-bursts', 0.45 + 0.4 * k, rnd(1.15, 1.3) - 0.3 * k, at);
    if (t.alive) {
      const r = K.deal(t, n, UP, 'blast');
      if (!r.killed && !isGiant(t)) K.shove(t, UP, 0, 2 + 6 * k, 0.25 + 0.55 * k);
    }
    for (const f of K.near(at, CORN.r, t)) {
      v.subVectors(f.pos, at).setY(0.5).normalize();
      K.deal(f, n * CORN.side, v, 'blast');
      if (f.alive && !isGiant(f)) K.shove(f, v, 3 * k, 2 * k, 0.2);
    }
    if (k > 0.75 || !t.alive) K.over(t, K.pick(['EXTRA|BUTTER!', 'SWEET OR|SALTY?']), 0.056, 1.3);
    else if (K.may('pop-word', 0.5)) K.over(t, 'POP!', 0.042, 0.7);
  };
  return {
    cuts: [['POP!', INK.milk], ['EXTRA|BUTTER!', INK.boom], ['SWEET OR|SALTY?', INK.prize]],
    hit(s) {
      const x = loaded.get(s.t) ?? { n: 0, wait: 0, age: 0, tick: 0.2 };
      x.n += force(s) * CORN.share;
      x.wait = CORN.wait;
      loaded.set(s.t, x);
      // The heat of the last shot is enough.
      if (s.killed) x.wait = Math.min(x.wait, 0.12);
    },
    update(dt) {
      loaded.forEach((x, t) => {
        x.age += dt;
        x.wait -= dt;
        if (x.wait <= 0 || x.age > CORN.most) {
          loaded.delete(t);
          pop(t, x.n);
        } else if ((x.tick -= dt) <= 0) {
          x.tick = rnd(0.1, 0.24);
          kernel(K.arena.fx, t.center(c), wideOf(t));
          if (K.may('kernel', 0.08)) K.play('tick', 0.5, rnd(1.2, 1.8), t.pos);
        }
      });
    }
  };
};

export const LOADS: Partial<Record<AmmoId, Make>> = { hot, rubber, honey, popcorn: corn };
