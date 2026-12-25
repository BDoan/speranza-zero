import * as THREE from 'three';
import { Foe, rnd, turnTo } from '../../ai/foe';
import { Rival } from '../../ai/rival';
import { isGiant, Warden } from '../../ai/wardens';
import { INK } from '../../fx/comic';
import { BUS, Ghost } from '../../fx/ghost';
import { PUDDLES, Puddles } from '../../fx/puddles';
import { falling, leaves, puff, splash, unpacked } from '../../fx/tricks';
import { newEntityLight } from '../../world/materials';
import type { Make } from '../knack';
import { enemies, Target } from '../targets';
import { personOf } from '../trick';

/** Guns that have something brought along: a bus, a parcel, the law, a puddle, a bush, gnomes, sheep. */

/** Last Stop: every so many hits a bus comes. How fast, how hard, how far it throws them, and after how many seconds it is there, as one hears it. */
const LINE = { every: 15, speed: 22, hurts: 85, push: 14, up: 6, due: 1, over: 2.2 };
/** Contempt of Court: every so many hits. Seconds the gavel hangs there, falls, lies and goes; how large, how wide, how hard, and for how long they see stars. */
const COURT = { every: 3, hangs: 0.12, falls: 0.2, lies: 0.5, goes: 0.24, size: 6, r: 2, hurts: 90, daze: 1.2 };
/** Express Delivery: every so many hits. Seconds it falls, from how high, how large, how wide and how hard, and how far it looks for somebody who is at home. */
const POST = { every: 3, falls: 0.5, high: 9, size: 2.6, r: 1.7, hurts: 70, near: 12 };
/** Wet Floor: every so many hits, but not all the time. How wide, how long it stays, how fast one has to be to slip, and seconds until the same one slips again. */
const WET = { every: 10, wait: 1.5, r: 0.98, long: 14, speed: 0.9, again: 5, sign: 2 };
/** Nobody Here: seconds as a bush, how much of the player one sees in it, how large it is, and how hard the first shot out of it hits. */
const BUSH = { long: 5, screen: 0.1, size: 4.2, force: 1.5, r: 60 };
/** The Whole Squad: how many at first and at the most, how large, seconds they go on shooting at whatever the player has hit, seconds between two shots of one, how hard, and how far. */
const SQUAD = { first: 3, most: 7, size: 1.6, aim: 3, every: [0.45, 0.8], hurts: 9, far: 48 } as const;
/** Where each of them marches: metres to the right of the player, and ahead. They spread like geese, so that one sees all of them. */
const RANKS: readonly (readonly [number, number])[] = [[-0.95, 1.3], [1.05, 1.3], [1.7, 0.6], [-1.6, 0.6], [-2.2, -0.1], [2.3, -0.1], [0.05, 2.3]];
const HATS = ['#ff4a3a', '#3f8cff', '#4fd05a', '#ffc933', '#b45cff', '#ff8a2a', '#28d0c0'].map((x) => new THREE.Color(x));
/** Five More Minutes: seconds of sleep, how much of that a giant needs, metres within which it is catching, how hard it is to be woken, seconds awake after that, and seconds from one sheep to the next. */
const SLEEP = { long: 4.2, giant: 0.4, r: 4.5, force: 1.6, awake: 5, sheep: 0.85, size: 3.5 };

const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);
const v = new THREE.Vector3();
const w = new THREE.Vector3();
const at = new THREE.Vector3();
const turn = new THREE.Quaternion();
const lean = new THREE.Quaternion();

const ease = (x: number): number => x * x * (3 - 2 * x);

export const FREIGHT: Record<string, Make> = {
  // LAST STOP
  petra: (K) => {
    let n = 0;
    let bus: Ghost | null = null;
    let ride: { t: Target; goal: THREE.Vector3; way: THREE.Vector3; age: number; met: Set<Target> } | null = null;
    const call = (t: Target): void => {
      // From the side, and a little towards whoever has called it: one is to see where it says LAST STOP.
      w.subVectors(t.pos, K.me.pos);
      const a = Math.atan2(w.x, w.z) + (Math.random() < 0.5 ? 1 : -1) * 1.92;
      ride = { t, goal: t.pos.clone(), way: new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), age: 0, met: new Set() };
      K.play('bus', 1, 1, ride.goal);
    };
    return {
      cuts: [['BUS|STOP', INK.label], ['LAST|STOP!', INK.boom], ['MIND|THE GAP', INK.stamp], ['NO|REFUNDS', INK.stamp]],
      get gauge() {
        return { kind: 'rings' as const, v: n / LINE.every };
      },
      hit({ t }) {
        if (ride || ++n < LINE.every) return;
        n = 0;
        call(t);
      },
      killed(t) {
        if (ride?.met.has(t)) K.over(t, 'NO|REFUNDS', 0.05, 1.4);
      },
      update(dt) {
        if (!ride) return;
        const x = ride;
        x.age += dt;
        if (x.age < LINE.due) {
          if (x.t.alive) K.badge(x.t, 'BUS|STOP', 0.036, 0.05 * Math.sin(x.age * 9));
          if (x.t.alive && x.age < LINE.due - 0.2) x.goal.lerp(x.t.pos, 1 - Math.exp(-12 * dt));
        }
        at.copy(x.goal).addScaledVector(x.way, LINE.speed * (x.age - LINE.due));
        const part = bus ? null : K.lent.loose('bus', newEntityLight());
        if (part) bus = new Ghost(K.arena.scene, part);
        bus?.show(K.arena.fx, at, x.way, THREE.MathUtils.smoothstep(x.age, 0, 0.4) * (1 - THREE.MathUtils.smoothstep(x.age, LINE.over - 0.45, LINE.over)), x.age, dt);
        for (const f of K.arena.foes) {
          if (!f.alive || x.met.has(f) || !enemies('player', f.team)) continue;
          v.subVectors(f.pos, at);
          const along = v.dot(x.way);
          if (along > BUS.long / 2 + 0.6 || along < -BUS.long / 2 || Math.abs(v.x * x.way.z - v.z * x.way.x) > BUS.half + f.spec.radius || v.y > BUS.tall || v.y < -1.5) continue;
          x.met.add(f);
          K.arena.fx.star(f.center(v), 1.6, '#c9ffe4', 0.25);
          K.play('bonk', 0.9, 0.7, f.pos);
          K.shove(f, x.way, LINE.push, LINE.up, 1.3);
          K.deal(f, LINE.hurts, x.way);
          if (f.alive) K.over(f, f === x.t ? 'LAST|STOP!' : 'MIND|THE GAP', 0.056, 1.3);
        }
        if (x.age < LINE.over) return;
        bus?.hide();
        ride = null;
      },
      dispose: () => bus?.dispose()
    };
  },

  // CONTEMPT OF COURT
  ngozi: (K) => {
    let n = 0;
    const blows: { t: Target; at: THREE.Vector3; yaw: number; age: number; down: boolean }[] = [];
    const flat = new Map<Foe, number>();
    const { hangs, falls, lies, goes, size } = COURT;
    const strike = (x: (typeof blows)[number]): void => {
      const { fx } = K.arena;
      fx.slam(x.at, COURT.r * 1.15, 0.25);
      fx.star(v.copy(x.at).setY(x.at.y + 0.5), 2.2, '#ffe0a0', 0.25);
      fx.shake += 0.45;
      K.play('gavel', 1, 1, x.at);
      const all = K.near(v.copy(x.at).setY(x.at.y + 0.9), COURT.r);
      let word = 0;
      for (const f of all) {
        w.subVectors(f.pos, x.at).setY(0);
        K.shove(f, w, 4, 0, isGiant(f) ? COURT.daze * 0.5 : COURT.daze);
        K.deal(f, COURT.hurts, UP);
        flat.set(f, 1);
        if (f.alive && word++ < 2) K.over(f, isGiant(f) ? 'OVERRULED!' : 'ORDER!', 0.062, 1.2);
      }
      if (!all.length) K.comic.pop('ORDER!', v.copy(x.at).setY(x.at.y + 1.9), 0.062, 1.2);
    };
    return {
      cuts: [['ORDER!', INK.boom], ['OVERRULED!', INK.stamp], ['GUILTY!', INK.stamp], ['CASE|CLOSED', INK.stamp]],
      get gauge() {
        return { kind: 'rings' as const, v: n / COURT.every };
      },
      hit({ t }) {
        if (++n < COURT.every) return;
        n = 0;
        // Whoever swings it sits beside the picture.
        w.subVectors(t.pos, K.me.pos);
        const a = Math.atan2(w.x, w.z) + (Math.random() < 0.5 ? 1 : -1) * 1.25;
        blows.push({ t, at: t.pos.clone(), yaw: a, age: 0, down: false });
        K.play('swing', 0.7, 0.6);
      },
      killed: (t) => K.over(t, K.pick(['GUILTY!', 'CASE|CLOSED']), 0.055, 1.4),
      update(dt) {
        const { solids } = K.arena;
        for (let i = blows.length - 1; i >= 0; i--) {
          const x = blows[i];
          x.age += dt;
          if (x.age < hangs + falls * 0.6 && x.t.alive) x.at.copy(x.t.pos).setY(solids.height(x.t.pos.x, x.t.pos.z, x.t.pos.y));
          if (!x.down && x.age >= hangs + falls) {
            x.down = true;
            strike(x);
          }
          const off = x.age - hangs - falls - lies;
          if (off > goes) {
            blows.splice(i, 1);
            continue;
          }
          // Up, down, a little hop as in the sound, and up again.
          const fall = THREE.MathUtils.clamp((x.age - hangs) / falls, 0, 1);
          const since = x.age - hangs - falls;
          const angle = since < 0 ? 1.55 * (1 - fall * fall) : off > 0 ? 0.9 * ease(off / goes) : 0.16 * Math.sin(Math.min(1, since / 0.2) * Math.PI);
          const large = size * Math.min(1, x.age / 0.1) * (off > 0 ? 1 - 0.95 * (off / goes) : 1);
          // It turns about the end of its handle.
          turn.setFromAxisAngle(UP, x.yaw);
          v.set(0, 0.1, -0.43).applyQuaternion(turn).multiplyScalar(large).add(x.at);
          turn.multiply(lean.setFromAxisAngle(RIGHT, -angle));
          v.add(w.set(0, -0.1, 0.43).applyQuaternion(turn).multiplyScalar(large));
          K.props.add('gavel', v, turn, large);
        }
        // Whoever was under it is a little flat for a moment.
        flat.forEach((k, f) => {
          k -= 2.2 * dt;
          const s = k > 0 ? k * k * Math.cos((1 - k) * 9) : 0;
          f.body.scale.set(1 + 0.3 * s, 1 - 0.62 * s, 1 + 0.3 * s);
          if (k > 0) flat.set(f, k);
          else flat.delete(f);
        });
      }
    };
  },

  // EXPRESS DELIVERY
  mei: (K) => {
    let n = 0;
    const post: { t: Target; at: THREE.Vector3; high: number; age: number; yaw: number; axis: THREE.Vector3 }[] = [];
    const floor = (p: THREE.Vector3): number => K.arena.solids.height(p.x, p.z, p.y);
    const send = (t: Target): void => {
      // Moved out? Then the neighbors take it.
      const to = t.alive ? t : (K.near(t.pos, POST.near, t)[0] ?? t);
      const goal = to.pos.clone().addScaledVector(to.vel, POST.falls * 0.5);
      goal.y = floor(goal);
      const roof = K.arena.solids.ray(goal.x, goal.y + 1, goal.z, 0, 1, 0, POST.high);
      post.push({ t: to, at: goal, high: roof ? Math.max(1.4, roof.dist + 0.3) : POST.high, age: 0, yaw: rnd(0, 6.28), axis: new THREE.Vector3(rnd(-1, 1), rnd(-0.4, 0.4), rnd(-1, 1)).normalize() });
      K.arena.fx.warn(goal, POST.r, POST.falls, '#ffd84a');
      K.play('fall', 0.4, 1.6, goal);
    };
    const arrive = (x: (typeof post)[number]): void => {
      const { fx } = K.arena;
      const p = x.at;
      unpacked(fx, p);
      fx.slam(p, 1.2, 0.4);
      K.play('break-wood', 0.8, 1.15, p);
      K.play('land-soft', 1, 0.7, p);
      // It gets there before the doorbell does.
      K.after(0.34, () => K.play('bell', 0.5, 1.55, p));
      let met = false;
      for (const f of K.near(v.copy(p).setY(p.y + 0.8), POST.r)) {
        met = true;
        K.shove(f, w.subVectors(f.pos, p).setY(0), 5, 3, 0.7);
        K.deal(f, POST.hurts, UP);
      }
      const word = !met ? 'RETURN TO|SENDER' : K.pick(['DELIVERED!', 'DELIVERED!', 'SIGN HERE!']);
      K.comic.pop(word, v.copy(p).setY(p.y + 2.1), 0.052, 1.3);
      // Now and then there is something in it.
      const luck = Math.random();
      if (luck < 0.16) K.arena.gadgets.hatch(p.clone().setY(p.y + 0.3), 2);
      else if (luck < 0.34) {
        K.pay(35, v.copy(p).setY(p.y + 0.5));
        K.play('till', 0.5);
      }
    };
    return {
      cuts: [['DELIVERED!', INK.label], ['SIGN HERE!', INK.stamp], ['RETURN TO|SENDER', INK.stamp]],
      get gauge() {
        return { kind: 'rings' as const, v: n / POST.every };
      },
      hit({ t }) {
        if (++n < POST.every) return;
        n = 0;
        K.after(0.05, () => send(t));
      },
      update(dt) {
        for (let i = post.length - 1; i >= 0; i--) {
          const x = post[i];
          x.age += dt;
          const k = Math.min(1, x.age / POST.falls);
          at.copy(x.at).setY(x.at.y + x.high * (1 - k * k));
          falling(K.arena.fx, at);
          turn.setFromAxisAngle(x.axis, 3.4 * (1 - k)).multiply(lean.setFromAxisAngle(UP, x.yaw));
          K.props.add('parcel', at, turn, POST.size);
          if (k < 1) continue;
          post.splice(i, 1);
          arrive(x);
        }
      }
    };
  },

  // WET FLOOR
  osk: (K) => {
    const water = new Puddles(K.arena.scene);
    const light = newEntityLight();
    interface Wet { at: THREE.Vector3; age: number; yaw: number; step: number; sign: THREE.Vector3 }
    const all: (Wet | null)[] = Array.from({ length: PUDDLES }, () => null);
    const slipped = new Map<Target, number>();
    let n = 0;
    let next = 0;
    const lay = (p: THREE.Vector3): void => {
      const { solids } = K.arena;
      const spot = p.clone().setY(solids.height(p.x, p.z, p.y));
      const k = next++ % PUDDLES;
      const toMe = Math.atan2(K.me.pos.x - spot.x, K.me.pos.z - spot.z);
      const side = toMe + 0.9;
      const sign = new THREE.Vector3(spot.x + Math.sin(side) * WET.r, spot.y, spot.z + Math.cos(side) * WET.r);
      sign.y = solids.height(sign.x, sign.z, spot.y);
      all[k] = { at: spot, age: 0, yaw: toMe, step: 0, sign };
      K.arena.light(spot, light);
      water.lay(k, spot, WET.r, (x, z, y) => solids.height(x, z, y), light);
      splash(K.arena.fx, spot, 0.8);
      K.play('splat', 0.7, 0.85, spot);
    };
    return {
      cuts: [['WHOOPS!', INK.gold], ['CAREFUL!', INK.label], ['SLIPPERY!', INK.ice], ['CLEANUP ON|AISLE YOU', INK.label]],
      hit({ t, killed }) {
        if (killed || ++n < WET.every || !K.may('puddle', WET.wait)) return;
        n = 0;
        lay(t.pos);
      },
      killed(t) {
        lay(t.pos);
        K.over(t, K.pick(['CLEANUP ON|AISLE YOU', 'CLEANUP ON|AISLE YOU', 'CAREFUL!']), 0.046, 1.5);
      },
      update(dt) {
        const { foes, fx } = K.arena;
        let any = false;
        slipped.forEach((left, t) => (left > dt ? slipped.set(t, left - dt) : slipped.delete(t)));
        all.forEach((x, k) => {
          if (!x) return;
          x.age += dt;
          if (x.age > WET.long) {
            all[k] = null;
            water.set(k, 0, 0);
            return;
          }
          any = true;
          x.step = Math.max(0, x.step - 1.6 * dt);
          const comes = Math.min(1, x.age / 0.45);
          water.set(k, (1 - (1 - comes) ** 3) * Math.min(1, (WET.long - x.age) / 2.5), x.step);
          // The sign comes a moment too late, as always.
          const pops = THREE.MathUtils.clamp((x.age - 0.25) / 0.22, 0, 1);
          const goes = Math.min(1, (WET.long - x.age) / 0.3);
          if (pops) K.props.add('wet', x.sign, turn.setFromAxisAngle(UP, x.yaw + 0.25 * Math.sin(x.age * 18) * Math.exp(-5 * (x.age - 0.25))), WET.sign * (1 + 1.9 * (pops - 1) ** 2 + 2.9 * (pops - 1) ** 3) * goes);
          for (const f of foes) {
            if (!f.alive || slipped.has(f) || f.stunned > 0 || !enemies('player', f.team) || Math.abs(f.pos.y - x.at.y) > 0.6) continue;
            if (Math.hypot(f.pos.x - x.at.x, f.pos.z - x.at.z) > WET.r * 0.85 + f.spec.radius * 0.5 || Math.hypot(f.vel.x, f.vel.z) < WET.speed) continue;
            slipped.set(f, WET.again);
            x.step = 1;
            splash(fx, f.pos, 1.1);
            K.play('slip', 0.7, rnd(0.95, 1.15), f.pos);
            K.trip(f, v.copy(f.vel).setY(0).normalize());
            K.over(f, K.pick(['WHOOPS!', 'SLIPPERY!', 'CAREFUL!']), 0.056, 1.2);
          }
        });
        water.update(K.arena.time, any, any ? K.lent.sun() : undefined);
      },
      dispose: () => water.dispose()
    };
  },

  // NOBODY HERE
  suri: (K) => {
    let left = 0;
    let age = 0;
    let strong = false;
    const end = (): void => {
      if (left <= 0) return;
      left = 0;
      K.me.screen = 1;
      leaves(K.arena.fx, K.me.pos, 16);
      K.play('on-leaves', 0.7, 0.9);
    };
    return {
      cuts: [['JUST|A BUSH', INK.mint], ['SURPRISE!', INK.boom], ['HUH?', INK.milk], ['RUSTLE|RUSTLE', INK.mint]],
      get sign() {
        return left > 0 ? left / BUSH.long : null;
      },
      aim(d) {
        strong = left > 0;
        if (strong) d.amount *= BUSH.force;
      },
      hit({ t, killed }) {
        if (strong && !killed) K.over(t, 'SURPRISE!', 0.06, 1.2);
      },
      fired: () => (strong || left < BUSH.long - 0.25) && end(),
      killed() {
        const p = K.me;
        if (left <= 0) {
          age = 0;
          leaves(K.arena.fx, p.pos, 14);
          K.play('on-leaves', 0.8, 1.1);
          K.gun('JUST|A BUSH', 0.036, 1.5);
        }
        left = BUSH.long;
        p.screen = BUSH.screen;
        // There was somebody a moment ago.
        let asks = 0;
        for (const f of K.near(p.pos, BUSH.r)) {
          const knew = f.notice() >= 1;
          f.senses.forget(p.id);
          if (knew && asks++ < 3) K.over(f, 'HUH?', 0.05, 1.4);
        }
      },
      update(dt, held) {
        if (left <= 0) return;
        const p = K.me;
        left -= dt;
        age += dt;
        if (left <= 0 || !held) {
          left = 1e-3;
          return end();
        }
        // Whoever has a grudge asks again, and is told the same.
        if (age < 0.6) for (const f of K.near(p.pos, BUSH.r)) f.senses.forget(p.id);
        const fast = Math.hypot(p.vel.x, p.vel.z);
        const comes = Math.min(1, age / 0.2);
        const size = BUSH.size * (1 + 1.9 * (comes - 1) ** 2 + 2.9 * (comes - 1) ** 3) * Math.min(1, left / 0.15);
        const hop = Math.min(1, fast / 3) * Math.abs(Math.sin(age * 9)) * 0.07 - (p.crouched ? 0.42 : 0);
        for (const side of [1, -1]) {
          // One board before, one behind, a little askew.
          turn.setFromAxisAngle(UP, p.yaw + (side > 0 ? Math.PI : 0)).multiply(lean.setFromAxisAngle(RIGHT, 0.09)).multiply(lean.setFromAxisAngle(w.set(0, 0, 1), 0.035 * Math.sin(age * 9 + side)));
          const off = side > 0 ? 0.5 : -0.7;
          at.set(p.pos.x - Math.sin(p.yaw) * off, p.pos.y + hop, p.pos.z - Math.cos(p.yaw) * off);
          K.props.add('bush', at, turn, size);
        }
        if (fast > 1 && K.may('rustle', 0.45)) K.play('on-leaves', 0.3, rnd(1, 1.3));
        if (fast > 2 && K.may('rustles', 2.4)) K.gun('RUSTLE|RUSTLE', 0.03, 1);
      },
      rest: end,
      dispose: end
    };
  },

  // THE WHOLE SQUAD
  imani: (K) => {
    interface Gnome { p: THREE.Vector3; yaw: number; step: number; wait: number; kick: number; age: number; high: number }
    const squad: Gnome[] = [];
    let strong = SQUAD.first;
    let goal: Target | null = null;
    let since = 99;
    const place = (i: number, out: THREE.Vector3): THREE.Vector3 => {
      const p = K.me;
      const [side, ahead] = RANKS[i];
      const s = Math.sin(p.yaw);
      const c = Math.cos(p.yaw);
      return out.set(p.pos.x + side * c - ahead * s, p.pos.y, p.pos.z - side * s - ahead * c);
    };
    const shoot = (g: Gnome, t: Target): void => {
      const { fx, solids } = K.arena;
      t.aimAt(at);
      v.set(g.p.x + Math.sin(g.yaw) * 0.3, g.p.y + g.high + 0.24, g.p.z + Math.cos(g.yaw) * 0.3);
      if (v.distanceTo(at) > SQUAD.far || !solids.clear(v.x, v.y, v.z, at.x, at.y, at.z)) return;
      g.kick = 1;
      at.add(w.set(rnd(-0.16, 0.16), rnd(-0.16, 0.16), rnd(-0.16, 0.16)));
      fx.tracer(v, at, '#ffe08a', 2.6);
      fx.put(v, null, { life: 0.06, size: 0.2, color: '#ffd98a', bright: 5, light: 1, tile: 3 });
      fx.sparks(at, w.subVectors(v, at).normalize(), 2, 2, 5, 0.8, '#ffd98a', 4);
      K.play('pop', 0.22, rnd(1.7, 2.1), g.p);
      K.deal(t, SQUAD.hurts, w.subVectors(at, v), 'bullet', true);
    };
    const dismiss = (): void => {
      if (squad.length && K.me.alive) {
        for (const g of squad) puff(K.arena.fx, g.p, 0.8);
        K.play('pop', 0.4, 1.3);
      }
      squad.length = 0;
      goal = null;
    };
    return {
      cuts: [['SIR!', INK.gold], ['YES,|SIR!', INK.gold], ['ATTEN-|TION!', INK.boom], ['FOR THE|LAWN!', INK.mint], ['AT EASE!', INK.milk], ['NEW|RECRUIT!', INK.mint]],
      hit({ t, killed }) {
        if (killed) return;
        goal = t;
        since = 0;
        if (K.may('charge', 7)) K.over(t, 'FOR THE|LAWN!', 0.048, 1.1);
      },
      killed() {
        if (strong < SQUAD.most) {
          strong++;
          K.gun('NEW|RECRUIT!', 0.034, 1.2);
        } else if (K.may('sir', 2)) K.gun(K.pick(['SIR!', 'YES,|SIR!']), 0.034, 1);
      },
      update(dt, held) {
        if (!held) return dismiss();
        const { solids, fx } = K.arena;
        if (squad.length < strong && K.may('recruit', 0.22)) {
          const p = place(squad.length, new THREE.Vector3());
          p.y = solids.height(p.x, p.z, p.y);
          if (!squad.length) K.gun('ATTEN-|TION!', 0.034, 1.3);
          squad.push({ p, yaw: K.me.yaw + Math.PI, step: Math.random(), wait: rnd(0.3, 1), kick: 0, age: 0, high: 0 });
          puff(fx, p, 0.9);
          K.play('pop', 0.35, rnd(1.4, 1.7), p);
        }
        since += dt;
        const t = goal?.alive && since < SQUAD.aim ? goal : null;
        if (goal && !t) {
          if (!goal.alive && K.may('ease', 9)) K.gun('AT EASE!', 0.03, 1);
          goal = null;
        }
        squad.forEach((g, i) => {
          g.age += dt;
          g.kick = Math.max(0, g.kick - 7 * dt);
          place(i, at);
          const far = Math.hypot(at.x - g.p.x, at.z - g.p.z);
          if (far > 11 || Math.abs(at.y - g.p.y) > 5) {
            // Lost, or on another floor: there he is again.
            puff(fx, g.p, 0.8);
            g.p.copy(at).setY(solids.height(at.x, at.z, at.y));
            puff(fx, g.p, 0.8);
          }
          const fast = far < 0.12 ? 0 : Math.min(8, far * 5.5);
          if (fast) {
            const go = Math.min(far, fast * dt) / far;
            g.p.x += (at.x - g.p.x) * go;
            g.p.z += (at.z - g.p.z) * go;
          }
          solids.push(g.p, 0.13, 0.4);
          const y = solids.height(g.p.x, g.p.z, g.p.y);
          g.p.y += THREE.MathUtils.clamp(y - g.p.y, -7 * dt, 9 * dt);
          g.step += (0.4 + fast * 0.95) * dt * (fast ? 1 : 0);
          g.high = 0.13 * Math.abs(Math.sin(g.step * Math.PI)) * Math.min(1, fast);
          const to = t ? Math.atan2(t.pos.x - g.p.x, t.pos.z - g.p.z) : fast > 1.2 ? Math.atan2(at.x - g.p.x, at.z - g.p.z) : K.me.yaw + Math.PI;
          g.yaw = turnTo(g.yaw, to, 13 * dt);
          if (t && (g.wait -= dt) <= 0) {
            g.wait = rnd(...SQUAD.every);
            shoot(g, t);
          }
          turn.setFromAxisAngle(UP, g.yaw).multiply(lean.setFromAxisAngle(RIGHT, -0.32 * g.kick)).multiply(lean.setFromAxisAngle(w.set(0, 0, 1), 0.13 * Math.cos(g.step * Math.PI) * Math.min(1, fast)));
          v.copy(g.p).setY(g.p.y + g.high);
          const pop = Math.min(1, g.age / 0.2);
          const size = SQUAD.size * (1 + 1.9 * (pop - 1) ** 2 + 2.9 * (pop - 1) ** 3);
          K.props.add('gnome', v, turn, size);
          K.props.add('gnome_hat', v, turn, size, HATS[i]);
        });
      },
      rest: dismiss
    };
  },

  // FIVE MORE MINUTES
  mato: (K) => {
    interface Sleeper { left: number; age: number; next: number; count: number; snore: number; first: boolean; health: number }
    const beds = new Map<Foe, Sleeper>();
    const up = new Map<Target, number>();
    const sheep: { over: Foe; age: number; side: number; n: number }[] = [];
    const COUNT = ['ONE!', 'TWO!', 'THREE!', 'FOUR...', 'ZZZ...'];
    const lull = (f: Foe, first: boolean): void => {
      if (!f.alive || beds.has(f) || up.has(f)) return;
      if (f instanceof Rival) f.getUp();
      const long = SLEEP.long * (isGiant(f) ? SLEEP.giant : 1) * rnd(0.92, 1.1);
      beds.set(f, { left: long, age: 0, next: 0.7, count: 0, snore: rnd(0.4, 0.7), first, health: f.hp + f.shield });
      f.senses.forget(K.me.id);
      f.daze(long);
      personOf(f)?.act_('knockback', 1.5, true, 0.12);
      if (f instanceof Warden) {
        f.machine.mood('#7fdcff');
        f.machine.crouch = 2;
      }
    };
    /** `hard`: somebody has woken them. */
    const wake = (f: Foe, x: Sleeper, hard: boolean): void => {
      beds.delete(f);
      up.set(f, SLEEP.awake);
      const person = personOf(f);
      if (f instanceof Warden) {
        f.machine.crouch = 0;
        f.machine.glow = 1;
        f.machine.root.rotation.z = 0;
      }
      if (!f.alive) {
        // They lie there already.
        person?.act_('knockback', 0.3, true, Math.min(0.9, 0.12 + x.age));
        return;
      }
      person?.act_('getup', hard ? 0.9 : 1.3);
      f.stunned = hard ? 0.9 : 1.2;
      if (hard) K.over(f, "I'M UP!|I'M UP!", 0.05, 1.2);
    };
    return {
      cuts: [...COUNT.map((x): [string, typeof INK.ice] => [x, INK.ice]), ['GOOD|NIGHT!', INK.violet], ["I'M UP!|I'M UP!", INK.gold], ['SLEPT|IN!', INK.violet]],
      aim: (d, t) => void (beds.has(t as Foe) && (d.amount *= SLEEP.force)),
      hit({ t, killed }) {
        if (!(t instanceof Foe) || killed) return;
        const x = beds.get(t);
        if (x) return wake(t, x, true);
        lull(t, true);
        if (!beds.has(t)) return;
        K.over(t, 'GOOD|NIGHT!', 0.05, 1.3);
        K.play('bowl', 0.3, 1.6, t.pos);
        for (const f of K.near(t.center(v), SLEEP.r, t)) lull(f, false);
      },
      killed: (t) => beds.has(t as Foe) && K.over(t, 'SLEPT|IN!', 0.05, 1.4),
      update(dt) {
        const { fx } = K.arena;
        up.forEach((left, t) => (left > dt ? up.set(t, left - dt) : up.delete(t)));
        beds.forEach((x, f) => {
          x.age += dt;
          x.left -= dt;
          const health = f.hp + f.shield;
          const hurt = health < x.health - 0.5;
          x.health = health;
          if (!f.alive || hurt || x.left <= 0) return wake(f, x, hurt);
          f.stunned = Math.max(f.stunned, 0.15);
          if (f instanceof Warden) {
            f.machine.glow = 0.28 + 0.2 * Math.sin(x.age * 2.6);
            f.machine.root.rotation.z = 0.07 * Math.sin(x.age * 1.7) * Math.min(1, x.age);
          }
          if ((x.snore -= dt) <= 0) {
            x.snore = 1.9;
            K.play('snore', x.first ? 0.9 : 0.5, isGiant(f) ? 0.6 : personOf(f) ? rnd(0.9, 1.1) : 1.35, f.pos);
          }
          if ((x.next -= dt) > 0) return;
          x.next = SLEEP.sheep * (x.first ? 1 : 1.5);
          sheep.push({ over: f, age: 0, side: x.count % 2 ? 1 : -1, n: x.count });
          if (x.first && x.count < COUNT.length) K.play('boing', 0.28, 1.25 + 0.08 * x.count, f.pos);
          x.count++;
        });
        const { yaw } = K.me;
        for (let i = sheep.length - 1; i >= 0; i--) {
          const s = sheep[i];
          const was = s.age;
          s.age += dt / 0.95;
          if (s.age >= 1) {
            sheep.splice(i, 1);
            continue;
          }
          const f = s.over;
          const person = personOf(f);
          const high = person ? 0.75 : f.spec.tall * 0.9 + 0.35;
          const wide = 1.5 + f.reach * 0.35;
          const k = s.age * 2 - 1;
          if (person) person.bone('pelvis', at);
          else at.copy(f.pos);
          at.y = f.pos.y + high * (1 - k * k) * 1.05 + 0.1;
          at.x += Math.cos(yaw) * k * wide * s.side;
          at.z -= Math.sin(yaw) * k * wide * s.side;
          // Up at the front, then up at the back.
          turn.setFromAxisAngle(UP, yaw + (Math.PI / 2) * s.side).multiply(lean.setFromAxisAngle(RIGHT, 0.75 * k));
          K.props.add('sheep', at, turn, SLEEP.size * Math.min(1, s.age * 7, (1 - s.age) * 7));
          if (was < 0.5 && s.age >= 0.5) {
            fx.put(at, null, { life: 0.3, size: 0.2, grow: 0.8, color: '#e8f0ff', bright: 1.6, light: 1, tile: 9 });
            if (beds.get(f)?.first) K.comic.pop(COUNT[Math.min(s.n, COUNT.length - 1)], v.copy(at).setY(at.y + 0.85), 0.036, 0.75);
            // It is a night shift, and it says so.
            if (s.n % 3 === 1 && K.may('baa', 1.5)) K.play('baa', 0.4, rnd(0.9, 1.15), at);
          }
        }
      }
    };
  }
};
