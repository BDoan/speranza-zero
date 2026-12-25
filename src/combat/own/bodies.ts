import * as THREE from 'three';
import { Foe, rnd } from '../../ai/foe';
import { Rival } from '../../ai/rival';
import { isGiant, Warden } from '../../ai/wardens';
import { isShade } from '../../engine/detail';
import { faceOf } from '../../entities/brush';
import { Cut, INK } from '../../fx/comic';
import { dizzy } from '../../fx/gadgets';
import { surprise } from '../../fx/oddities';
import { Snaps, TALL, WIDE } from '../../fx/snaps';
import { chilled, deflated, powdered, shrunk, wool, wound } from '../../fx/tricks';
import type { Make } from '../knack';
import type { Knacks } from '../knacks';
import type { Target } from '../targets';
import { personOf } from '../trick';

/** Guns after which somebody is not quite the same: larger, smaller, colder, prettier, tied to a friend, or on the wrong way. */

/** Whoever looks into the lamp: metres, and how far beside the beam (the cosine of the angle). */
const LIGHT = { far: 42, cone: 0.9 };
/** Big Head: how large heads get, and machines, which have none; for how many seconds, how much harder the light hits them then, and how much slower they walk under it. */
const HEAD = { size: 2.35, machine: 1.28, long: 9, force: 0.35, slow: 0.3, leaks: 1.1 };
/** Wrong Turn: seconds on the wrong way, and metres. */
const DETOUR = { long: 4, giant: 1.2, min: 9, max: 18, talks: 2.4 };
/** Makeover: hits until they are as pretty as can be, for giants too, and how much more a hit hurts then. */
const PINK = { hits: 9, giant: 36, force: 0.35, stops: 0.8 };
const STAGES: readonly (readonly [share: number, word: string])[] = [[0.2, 'NEW LOOK!'], [0.55, 'GORGEOUS!'], [1, 'FABULOUS!']];
/** Heat Wave: hits until somebody is a snowman, how much slower each of them makes, seconds until one is warm again, and until it works on the same one once more. */
const COLD = { hits: 4, giant: 9, slow: 0.17, warm: 3, again: 6, shiver: 1.2 };
/** Holiday Snaps: seconds of stars, how much harder it hits meanwhile, and seconds until there is another picture of the same one. */
const PHOTO = { stars: 1.3, force: 0.2, again: 5 };
/** Family Ties: how much of a hit the other one feels, how far away he may stand, for how many seconds, and what it does to him when the first one falls. */
const TIE = { share: 0.55, near: 13, long: 14, hurts: 45, push: 10, up: 5 };
/** Word of Mouth: how far they tell on each other, for how long one knows, and how much harder it hits those. */
const TALK = { r: 36, long: 6.5, force: 0.22 };
/** Small Business: how large they are after each hit, seconds until they grow again, and how much more each further hit counts. */
const SMALL = { people: [1, 0.62, 0.4], machine: [1, 0.72, 0.52], giant: 0.9, least: 0.6, long: 12, force: 0.15 };

const UP = new THREE.Vector3(0, 1, 0);
const v = new THREE.Vector3();
const w = new THREE.Vector3();
const eye = new THREE.Vector3();
const look = new THREE.Vector3();
const tone = new THREE.Color();
/** What a colour does to somebody: what it makes of their own colours, and what lies on top of those. */
const ROSE = { paint: new THREE.Color(1.5, 0.42, 1), shine: new THREE.Color(0.95, 0.08, 0.44) };
const FROST = { paint: new THREE.Color(0.75, 1.25, 1.9), shine: new THREE.Color(0.08, 0.14, 0.2) };

/** Everybody who has seen the light: in front of the gun with nothing in between, or right in the beam. */
function dazzled(K: Knacks, beam: Set<Target>): Foe[] {
  K.me.aimRay(eye, look);
  const { solids } = K.arena;
  const all = K.near(K.me.pos, LIGHT.far).filter((f) => {
    if (beam.has(f)) return true;
    f.center(w).sub(eye);
    return w.dot(look) > w.length() * LIGHT.cone && solids.clear(eye.x, eye.y, eye.z, eye.x + w.x, eye.y + w.y, eye.z + w.z);
  });
  beam.clear();
  return all;
}

/** What somebody was painted with before. */
const before = new WeakMap<THREE.Material, THREE.Color>();

/** Paints over somebody, gun and all: `k` 0..1 of a colour. */
function dye(f: Foe, { paint, shine }: typeof ROSE, k: number): void {
  f.body.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (!m?.isMeshStandardMaterial || isShade(o)) return;
    let was = before.get(m);
    if (!was) before.set(m, (was = m.color.clone()));
    m.color.copy(was).lerp(tone.copy(was).multiply(paint), k);
  });
  const light = personOf(f)?.light ?? (f instanceof Warden ? f.machine.light : null);
  light?.uFlash.value.copy(shine).multiplyScalar(k);
}

/** A hand-painted sign that points at whoever stands below it. */
const pointer = (name: string, text: string, wide: number): Cut => ({
  name,
  w: wide,
  h: 168,
  draw(g) {
    const way = (off: number): void => {
      g.beginPath();
      g.roundRect(off - wide / 2, off - 84, wide - 2 * off, 104 - 2 * off, 18 - off);
      g.moveTo(-46 + 1.6 * off, 18 - off);
      g.lineTo(0, 84 - 1.7 * off);
      g.lineTo(46 - 1.6 * off, 18 - off);
      g.closePath();
    };
    g.lineJoin = 'round';
    way(6);
    g.lineWidth = 12;
    g.strokeStyle = '#1c1216';
    g.stroke();
    g.fillStyle = '#fff6df';
    g.fill();
    way(13);
    g.fillStyle = '#e8281c';
    g.fill();
    g.font = faceOf('comic').replace('100px', '78px');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 12;
    g.strokeText(text, 0, -30);
    g.fillStyle = '#fff6df';
    g.fillText(text, 0, -30);
  }
});

/** The sign for those who have been sent round the houses. */
const DETOURS: Cut = {
  name: 'detour',
  w: 124,
  h: 124,
  draw(g) {
    g.save();
    g.rotate(Math.PI / 4);
    g.beginPath();
    g.roundRect(-42, -42, 84, 84, 9);
    g.restore();
    g.lineWidth = 12;
    g.strokeStyle = '#1c1216';
    g.stroke();
    g.fillStyle = '#ffb21a';
    g.fill();
    // Up, round, and down again.
    g.lineWidth = 11;
    g.lineCap = 'butt';
    g.beginPath();
    g.moveTo(17, 28);
    g.lineTo(17, -7);
    g.arc(1, -7, 16, 0, Math.PI, true);
    g.lineTo(-15, 8);
    g.stroke();
    g.beginPath();
    g.moveTo(-32, 5);
    g.lineTo(2, 5);
    g.lineTo(-15, 28);
    g.closePath();
    g.fillStyle = '#1c1216';
    g.fill();
  }
};

/** What the lady in the compass says, word for word. */
const VOICE = ['RECALCULATING...', 'MAKE A U-TURN|WHEN POSSIBLE.', 'YOU HAVE ARRIVED.|JUST NOT HERE.', 'PLEASE TURN AROUND.|AND KEEP GOING.', 'YOUR DESTINATION|IS BEHIND YOU.', 'WRONG WAY.|AGAIN.'];

export const BODIES: Record<string, Make> = {
  // BIG HEAD
  femi: (K) => {
    const heads = new Map<Foe, { age: number; left: number; gone: number }>();
    const beam = new Set<Target>();
    const swell = (f: Foe, k: number): void => {
      const person = personOf(f);
      if (person) person.swell = 1 + (HEAD.size - 1) * k;
      else f.body.scale.setScalar(1 + (HEAD.machine - 1) * k);
      if (f instanceof Rival) f.pitch = 1 - 0.24 * k;
      f.slow = 1 - HEAD.slow * k;
    };
    return {
      cuts: [['IT WENT TO|YOUR HEAD!', INK.boom], ['BIG|HEAD!', INK.gold], ['TOO BIG|TO MISS!', INK.mint], ['PFFFFFT!', INK.milk]],
      aim: (d, t) => void (heads.has(t as Foe) && (d.amount *= 1 + HEAD.force)),
      hit: ({ t }) => void beam.add(t),
      fired() {
        let n = 0;
        for (const f of dazzled(K, beam)) {
          const x = heads.get(f);
          if (x) {
            x.left = HEAD.long;
            continue;
          }
          heads.set(f, { age: -0.1 * n, left: HEAD.long, gone: 0 });
          if (n < 3) {
            K.after(0.1 * n, () => K.play('inflate', 0.8, rnd(0.92, 1.1), f.pos));
            K.over(f, n ? 'BIG|HEAD!' : K.pick(['IT WENT TO|YOUR HEAD!', 'TOO BIG|TO MISS!']), 0.05, 1.4);
          }
          n++;
        }
      },
      killed(t) {
        const x = heads.get(t as Foe);
        if (!x || x.gone) return;
        x.gone = 1e-3;
        K.over(t, 'PFFFFFT!', 0.055, 1.3);
        K.play('pfft', 0.9, rnd(0.92, 1.08), t.pos);
      },
      update(dt) {
        const { fx, time } = K.arena;
        heads.forEach((x, f) => {
          if (!f.alive && !x.gone) x.gone = 1e-3;
          if (x.gone) {
            // All the air comes out again, in fits.
            const was = x.gone;
            x.gone += dt / HEAD.leaks;
            const k = Math.max(0, 1 - x.gone);
            swell(f, Math.max(0, k * (0.85 + 0.15 * Math.sin(x.gone * 46))));
            if (Math.floor(was * 14) !== Math.floor(x.gone * 14)) deflated(fx, K.head(f, v).setY(v.y - 0.2), w.set(Math.sin(x.gone * 25), 0.7, Math.cos(x.gone * 25)).normalize());
            if (!k) heads.delete(f);
            return;
          }
          x.age += dt;
          x.left -= dt;
          if (x.left <= 0) {
            swell(f, 0);
            heads.delete(f);
            K.play('boing', 0.4, 1.3, f.pos);
            return;
          }
          // In three breaths, and a little too far every time.
          const k = THREE.MathUtils.clamp(x.age / 0.5, 0, 1);
          const breath = k < 1 ? k + 0.1 * Math.sin(k * 3 * Math.PI * 2) : 1 + 0.12 * Math.exp(-(x.age - 0.5) * 6) * Math.cos((x.age - 0.5) * 24);
          swell(f, Math.max(0, breath + 0.025 * Math.sin(time * 5 + f.id)) * Math.min(1, x.left / 0.3));
        });
      }
    };
  },

  // WRONG TURN
  noor: (K) => {
    const lost = new Map<Foe, { left: number; age: number }>();
    const beam = new Set<Target>();
    let last = -1;
    return {
      cuts: [...VOICE.map((x): Cut => [x, INK.label]), DETOURS],
      hit: ({ t }) => void beam.add(t),
      fired() {
        const all = dazzled(K, beam);
        for (const f of all) {
          const long = isGiant(f) ? DETOUR.giant : DETOUR.long;
          K.send(f, K.arena.nav.somewhere(f.pos, DETOUR.min, DETOUR.max, f.spec.wide), long, 1.1);
          f.senses.forget(K.me.id);
          lost.set(f, { left: long, age: 0 });
        }
        if (!all.length || !K.may('gps', DETOUR.talks)) return;
        // Never the same thing twice in a row.
        last = (last + 1 + Math.floor(Math.random() * (VOICE.length - 1))) % VOICE.length;
        const [f] = all;
        const n = last;
        K.after(0.3, () => {
          K.play(`gps-${n + 1}`, 0.9);
          if (f.alive) K.over(f, VOICE[n], 0.04, 2.4);
          else K.gun(VOICE[n], 0.032, 2.4);
        });
      },
      update(dt) {
        lost.forEach((x, f) => {
          x.age += dt;
          if ((x.left -= dt) <= 0 || !f.alive) return void lost.delete(f);
          // The needle has no idea either.
          K.badge(f, 'detour', 0.042 * Math.min(1, x.age * 7, x.left * 7), 0.7 * Math.sin(x.age * 5) * Math.exp(-x.age * 0.7));
        });
      }
    };
  },

  // MAKEOVER
  dalia: (K) => {
    const pretty = new Map<Foe, { n: number; k: number; stage: number; next: number }>();
    const how = (f: Foe): number => Math.min(1, (pretty.get(f)?.n ?? 0) / (isGiant(f) ? PINK.giant : PINK.hits));
    return {
      cuts: [...STAGES.map(([, x], i): Cut => [x, [INK.pink, INK.pink, INK.boom][i]]), ['DROP DEAD|GORGEOUS!', INK.pink]],
      aim: (d, t) => void (d.amount *= 1 + PINK.force * how(t as Foe)),
      hit({ t, point, killed }) {
        if (killed || !(t instanceof Foe)) return;
        const { fx } = K.arena;
        const x = pretty.get(t) ?? { n: 0, k: 0, stage: 0, next: 0 };
        pretty.set(t, x);
        x.n++;
        const k = how(t);
        powdered(fx, point, k);
        const stage = STAGES[x.stage];
        if (!stage || k < stage[0]) return;
        x.stage++;
        K.over(t, stage[1], 0.046 + 0.008 * x.stage, 1.2);
        K.bits.hearts(t.center(v), 3 + 2 * x.stage);
        if (x.stage < STAGES.length) return void K.play('like', 0.6, 0.9 + 0.15 * x.stage);
        // Now they need a moment, and a mirror.
        K.arena.arsenal.daze(t, PINK.stops);
        surprise(fx, t.center(v));
        K.play('applause', 0.45, 1.15);
      },
      killed: (t) => how(t as Foe) > 0.5 && K.over(t, 'DROP DEAD|GORGEOUS!', 0.055, 1.5),
      update(dt) {
        pretty.forEach((x, f) => {
          if (!f.body.parent) return void pretty.delete(f);
          const goal = how(f);
          x.k += (goal - x.k) * (1 - Math.exp(-9 * dt));
          if ((x.next -= dt) > 0) return;
          x.next = Math.abs(goal - x.k) > 0.01 ? 0 : 0.4;
          dye(f, ROSE, x.k);
        });
      }
    };
  },

  // HEAT WAVE
  runa: (K) => {
    const cold = new Map<Foe, { n: number; k: number; left: number; again: number }>();
    const need = (f: Foe): number => (isGiant(f) ? COLD.giant : COLD.hits);
    return {
      cuts: [['BRRR!', INK.ice], ['CHILL!', INK.ice], ['SNOW WAY!', INK.boom], ['COLD|FEET!', INK.ice], ['THE END|IS SNOW!', INK.ice]],
      hit({ t, point, killed }) {
        if (killed || !(t instanceof Foe)) return;
        const x = cold.get(t) ?? { n: 0, k: 0, left: 0, again: 0 };
        cold.set(t, x);
        if (x.again > 0) return;
        x.n++;
        x.left = COLD.warm;
        const k = x.n / need(t);
        chilled(K.arena.fx, point, k);
        if (k < 1) {
          if (x.n === 1 || (k > 0.5 && K.may('chill', 1.5))) K.over(t, x.n === 1 ? 'BRRR!' : 'CHILL!', 0.044 + 0.012 * k);
          if (K.may('brrr', 0.5)) K.play('freeze', 0.3 + 0.2 * k, 1.5 - 0.3 * k, t.pos);
          return;
        }
        x.again = COLD.again;
        if (isGiant(t)) {
          K.arena.arsenal.daze(t, COLD.shiver * 2);
          K.play('freeze', 0.9, 0.7, t.pos);
          K.over(t, 'COLD|FEET!', 0.062, 1.4);
          return;
        }
        K.over(t, 'SNOW WAY!', 0.058, 1.3);
        // The snow comes after the shot, so that this one does not break it.
        K.after(0.01, () => K.arena.gadgets.freeze(t));
      },
      killed: (t) => (cold.get(t as Foe)?.k ?? 0) > 0.6 && K.over(t, 'THE END|IS SNOW!', 0.052, 1.5),
      update(dt) {
        cold.forEach((x, f) => {
          if (!f.body.parent) return void cold.delete(f);
          x.again -= dt;
          if ((x.left -= dt) <= 0 || !f.alive) x.n = Math.min(x.n, Math.max(0, x.n - 5 * dt));
          const goal = Math.min(1, x.n / need(f));
          x.k += (goal - x.k) * (1 - Math.exp(-7 * dt));
          if (f.alive) f.slow = 1 - COLD.slow * COLD.hits * x.k;
          if (Math.abs(goal - x.k) > 0.004) dye(f, FROST, x.k);
          if (goal || x.k > 0.01 || x.again > 0) return;
          f.slow = 1;
          dye(f, FROST, 0);
          cold.delete(f);
        });
      }
    };
  },

  // HOLIDAY SNAPS
  ludo: (K) => {
    const { comic, lent } = K;
    const snaps = new Snaps(K.arena.scene, (camera, film) => {
      comic.shown = false;
      lent.photo(camera, film);
      comic.shown = true;
    });
    const words = ['SMILE!', 'BLINKED', 'WISH YOU|WERE HERE', 'MY BAD|SIDE', 'NO FILTER'];
    snaps.learn(words);
    const seen = new Map<Foe, { stars: number; again: number }>();
    let n = Math.floor(Math.random() * words.length);
    const click = (t: Foe): void => {
      const { fx, solids } = K.arena;
      const person = personOf(t);
      const at = person ? person.head(new THREE.Vector3()) : t.center(new THREE.Vector3());
      if (person) at.y -= 0.13;
      const mine = Math.hypot(K.me.pos.x - at.x, K.me.pos.z - at.z);
      let far = Math.min(person ? 1.75 : t.reach * 1.9 + 0.7, Math.max(0.9, mine - 0.6));
      w.set(K.me.pos.x - at.x, 0, K.me.pos.z - at.z).normalize().applyAxisAngle(UP, (Math.random() < 0.5 ? 1 : -1) * rnd(0.35, 0.6)).setY(rnd(0.02, 0.2)).normalize();
      const wall = solids.ray(at.x, at.y, at.z, w.x, w.y, w.z, far + 0.3);
      if (wall) far = Math.max(0.6, wall.dist - 0.25);
      // Lit from the front, as in every bad photograph.
      const light = person?.light ?? (t instanceof Warden ? t.machine.light : null);
      const was = light && [light.uAmb.value.clone(), light.uFlash.value.clone()];
      light?.uAmb.value.multiplyScalar(3);
      light?.uFlash.value.setScalar(0.045);
      snaps.take(v.copy(at).addScaledVector(w, far), at, rnd(-0.16, 0.16), words[n++ % words.length], 1.15, (o) => K.hang(t, TALL, WIDE, o));
      if (light && was) {
        light.uAmb.value.copy(was[0]);
        light.uFlash.value.copy(was[1]);
      }
      K.me.person.muzzle(v);
      fx.star(v, 1.4, '#ffffff', 0.16);
      fx.blink(v, '#ffffff', 22, 0.16);
      fx.star(at, 1.8, '#ffffff', 0.18);
    };
    return {
      cuts: [['SAY|CHEESE!', INK.gold]],
      aim: (d, t) => void ((seen.get(t as Foe)?.stars ?? 0) > 0 && (d.amount *= 1 + PHOTO.force)),
      hit({ t }) {
        if (!(t instanceof Foe)) return;
        const x = seen.get(t);
        if (x && x.again > 0) return;
        const stars = PHOTO.stars * (isGiant(t) ? 0.6 : 1);
        seen.set(t, { stars, again: PHOTO.again });
        click(t);
        K.play('shutter', 0.9);
        if (K.may('cheese', 6)) K.gun('SAY|CHEESE!', 0.034, 1);
        if (t.alive) K.arena.arsenal.daze(t, PHOTO.stars);
      },
      update(dt) {
        const { fx, time } = K.arena;
        seen.forEach((x, f) => {
          x.stars -= dt;
          if ((x.again -= dt) <= 0 || !f.alive) return void seen.delete(f);
          if (x.stars > 0) dizzy(fx, K.head(f, v).setY(v.y - 0.12), time, 0.3 + f.reach * 0.08);
        });
        snaps.update(dt, fx.eye, K.me.yaw, K.me.pitch, lent.wide());
      },
      dispose: () => snaps.dispose()
    };
  },

  // FAMILY TIES
  vik: (K) => {
    let tie: { a: Foe; b: Foe; long: number; left: number; tug: number } | null = null;
    let old: Foe | null = null;
    /** Red ends fly about where it was. */
    const snapped = (a: THREE.Vector3, b: THREE.Vector3): void => {
      for (let i = 0; i < 9; i++) K.arena.fx.chip(v.lerpVectors(a, b, (i + 0.5) / 9), w.set(rnd(-1.5, 1.5), rnd(0.5, 2.5), rnd(-1.5, 1.5)), 0.03, 0.03, rnd(0.12, 0.3), i % 2 ? '#d8222e' : '#f04a3a', rnd(1.2, 2.2));
    };
    const girth = (f: Foe): number => (personOf(f) ? 0.33 * f.body.scale.x : f.spec.radius * 0.95);
    return {
      cuts: [['FAMILY|TIES!', INK.boom], ['SHARING|IS CARING', INK.pink], ['WAIT|FOR ME!', INK.gold]],
      hit({ t, dealt, dir, killed }) {
        if (!(t instanceof Foe) || killed) return;
        if (tie && (t === tie.a || t === tie.b)) {
          const other = t === tie.a ? tie.b : tie.a;
          tie.left = TIE.long;
          tie.tug = 1;
          old = t;
          if (K.may('sharing', 2.5)) K.over(other, 'SHARING|IS CARING', 0.044, 1.2);
          K.pass({ amount: dealt * TIE.share, dir: dir.clone(), point: other.center(new THREE.Vector3()), zone: 'body', from: K.me, kind: 'melee', pen: 60, shield: 1, armor: 1 }, other);
          return;
        }
        // The one before, if he is not too far away. Or whoever stands closest.
        const other = old?.alive && old !== t && old.pos.distanceTo(t.pos) < TIE.near * 1.3 ? old : K.near(t.center(v), TIE.near, t)[0];
        old = t;
        if (!other) return;
        tie = { a: t, b: other, long: Math.max(3, t.center(v).distanceTo(other.center(w)) * 1.12), left: TIE.long, tug: 1 };
        K.over(t, 'FAMILY|TIES!', 0.054, 1.3);
        K.play('whizz', 0.7, 0.7, t.pos);
        K.play('boing', 0.5, 0.8, other.pos);
      },
      killed(t) {
        if (!tie || (t !== tie.a && t !== tie.b)) return;
        const other = t === tie.a ? tie.b : tie.a;
        snapped(tie.a.center(new THREE.Vector3()), tie.b.center(new THREE.Vector3()));
        tie = null;
        if (!other.alive) return;
        const to = new THREE.Vector3().subVectors(t.pos, other.pos).setY(0);
        K.over(other, 'WAIT|FOR ME!', 0.056, 1.3);
        K.play('boing', 0.9, 1, other.pos);
        K.shove(other, to, Math.min(TIE.push, 3.5 + to.length() * 1.2), TIE.up, 1.1);
        K.after(0.05, () => other.alive && K.deal(other, TIE.hurts, to));
      },
      update(dt) {
        if (!tie) return;
        const x = tie;
        x.left -= dt;
        x.tug = Math.max(0, x.tug - 2.5 * dt);
        x.a.center(v);
        x.b.center(w);
        if (x.left <= 0 || !x.a.alive || !x.b.alive) {
          tie = null;
          return snapped(v.clone(), w.clone());
        }
        const { fx, time } = K.arena;
        const far = v.distanceTo(w);
        if (far > x.long) {
          // Nobody gets away from his family. The lighter one comes along.
          const pull = Math.min(30, (far - x.long) * 26) * dt;
          const share = x.b.maxHp / (x.a.maxHp + x.b.maxHp);
          eye.subVectors(w, v).setY(0).normalize();
          x.a.vel.addScaledVector(eye, pull * share);
          x.b.vel.addScaledVector(eye, -pull * (1 - share));
        }
        wool(fx, v, w, x.long, Math.max(x.tug, far > x.long ? 0.6 : 0), time);
        wound(fx, v, girth(x.a), time);
        wound(fx, w, girth(x.b), time);
      }
    };
  },

  // WORD OF MOUTH
  carla: (K) => {
    const told = new Map<Foe, { left: number; age: number; name: string; tilt: number }>();
    const LIES = ['DAVE DID IT!', "IT WASN'T|ME!", 'BEHIND THE|CRATE!', 'ASK THEM!'];
    return {
      cuts: [...LIES.map((x): Cut => [x, INK.milk]), ['I WORK|ALONE!', INK.milk], pointer('this', 'THIS ONE!', 372), pointer('also', 'ALSO HERE!', 412)],
      aim: (d, t) => void (told.has(t as Foe) && (d.amount *= 1 + TALK.force)),
      hit({ t, killed }) {
        const all = K.near(t.pos, TALK.r, t);
        if (!all.length) {
          if (!killed && K.may('alone', 8)) K.over(t, 'I WORK|ALONE!', 0.044, 1.3);
          return;
        }
        if (K.may('tell', 1.2)) {
          K.over(t, K.pick(LIES), 0.05, 1.4);
          K.play('shush', 0.45, 1.5);
        }
        all.forEach((f, i) =>
          K.after(0.12 + 0.1 * i, () => {
            const x = told.get(f);
            if (x) x.left = TALK.long;
            else if (f.alive) {
              told.set(f, { left: TALK.long, age: 0, name: i ? 'also' : 'this', tilt: rnd(-0.1, 0.1) });
              if (i < 5) K.play('stamp', 0.3, 1.1 + 0.1 * i);
            }
          })
        );
      },
      update(dt) {
        told.forEach((x, f) => {
          x.age += dt;
          if ((x.left -= dt) <= 0 || !f.alive) return void told.delete(f);
          const k = Math.min(1, x.age / 0.16);
          K.badge(f, x.name, 0.036 * (1 + 2.9 * (k - 1) ** 3 + 1.9 * (k - 1) ** 2) * Math.min(1, x.left * 6), x.tilt + 0.06 * Math.sin(x.age * 7));
        });
      }
    };
  },

  // SMALL BUSINESS
  ulf: (K) => {
    const small = new Map<Foe, { n: number; k: number; v: number; left: number }>();
    const size = (f: Foe, n: number): number => {
      if (isGiant(f)) return Math.max(SMALL.least, SMALL.giant ** n);
      const list = personOf(f) ? SMALL.people : SMALL.machine;
      return list[Math.min(n, list.length - 1)];
    };
    return {
      cuts: [['IT IS|THE COLD!', INK.ice], ['TINY!', INK.mint], ['AWWW!', INK.pink], ['POCKET|SIZE!', INK.gold], ['ALL GROWN|UP!', INK.milk]],
      aim: (d, t) => void (d.amount *= 1 + SMALL.force * Math.min(3, small.get(t as Foe)?.n ?? 0)),
      hit({ t, killed }) {
        if (killed || !(t instanceof Foe)) return;
        const x = small.get(t) ?? { n: 0, k: 1, v: 0, left: 0 };
        small.set(t, x);
        const was = size(t, x.n);
        x.n++;
        x.left = SMALL.long;
        if (size(t, x.n) >= was) return;
        shrunk(K.arena.fx, t.center(v), Math.min(1.8, t.reach * 0.55));
        K.play('shrink', 0.8, 0.8 + 0.18 * Math.min(4, x.n), t.pos);
        if (x.n === 1) K.over(t, isGiant(t) ? 'IT IS|THE COLD!' : K.pick(['IT IS|THE COLD!', 'IT IS|THE COLD!', 'TINY!']), 0.05, 1.3);
        else if (x.n < 4) K.over(t, K.pick(['TINY!', 'POCKET|SIZE!']), 0.05, 1.2);
      },
      killed: (t) => (small.get(t as Foe)?.n ?? 0) > 0 && K.over(t, 'AWWW!', 0.052, 1.4),
      update(dt) {
        const step = Math.min(dt, 0.05);
        small.forEach((x, f) => {
          if (!f.body.parent) return void small.delete(f);
          if (f.alive && x.n && (x.left -= dt) <= 0) {
            x.n = 0;
            K.play('boing', 0.8, 0.9, f.pos);
            K.over(f, 'ALL GROWN|UP!', 0.05, 1.3);
          }
          // Like jelly.
          x.v += ((size(f, x.n) - x.k) * 300 - x.v * 15) * step;
          x.k = Math.max(0.2, x.k + x.v * step);
          f.body.scale.setScalar(x.k);
          f.might = Math.min(1, x.k);
          f.slow = Math.min(1, 0.5 + 0.5 * x.k);
          if (f instanceof Rival) f.pitch = 1 + 1.1 * Math.max(0, 1 - x.k);
          if (x.n || Math.abs(x.k - 1) > 0.004 || Math.abs(x.v) > 0.05) return;
          f.body.scale.setScalar(1);
          f.might = f.slow = 1;
          if (f instanceof Rival) f.pitch = 1;
          small.delete(f);
        });
      }
    };
  }
};
