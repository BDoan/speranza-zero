import * as THREE from 'three';
import { rnd } from '../../ai/foe';
import { isGiant, Warden } from '../../ai/wardens';
import { OWN_GUNS } from '../../config/ownguns';
import { faceOf } from '../../entities/brush';
import { Cut, INK } from '../../fx/comic';
import { surprise } from '../../fx/oddities';
import { bass, chord, puff } from '../../fx/tricks';
import type { Knack, Make } from '../knack';
import type { Target } from '../targets';

/** Guns that bring company: a band, confetti, ducks, a machine that has changed its mind. And the one that never says. */

/** Power Chord: hits for a chord, and seconds of silence until the song begins again. What each of the three does: how hard it pushes, along and up, and for how long they are off their feet. */
const SONG = { every: 6, rests: 2.6, throws: [[3.4, 1.5, 0.35], [6, 3, 0.55], [10, 5.5, 1.2]], murder: { r: 4, hurts: 42 } } as const;
/** Bass Drop: seconds until the bass comes, how far it is heard, and for how long they have to dance. */
const DROP = { comes: 0.35, r: 7, long: 2.8, wait: 1.1 };
/** Surprise Party: seconds until somebody jumps out, how far the paper flies, and how much it hurts. */
const PARTY = { comes: 0.32, r: 4.3, hurts: 55 };
/** Exhibit A: ducks in everybody. */
const DUCKS = 2;
/** Second Chance: seconds until it gets up, how long that takes, for how long it is grateful, how many at a time, and how much life it has. */
const THANKS = { after: 0.9, rises: 0.9, long: 16, most: 3, life: 0.65, far: 12 };
/** House Rules: what the cards are worth. */
const CARDS = { force: 0.35, heal: 28, pays: 60, r: 4.6, hurts: 90 };

const v = new THREE.Vector3();
const w = new THREE.Vector3();

type Suit = 'spade' | 'heart' | 'diamond' | 'club' | 'joker';

/** One suit, about 100 high, its middle at 0, 0. */
function suit(g: CanvasRenderingContext2D, s: Suit): void {
  g.beginPath();
  if (s === 'diamond') {
    g.moveTo(0, -52);
    g.quadraticCurveTo(14, -22, 38, 0);
    g.quadraticCurveTo(14, 22, 0, 52);
    g.quadraticCurveTo(-14, 22, -38, 0);
    g.quadraticCurveTo(-14, -22, 0, -52);
  } else if (s === 'club') {
    for (const [x, y] of [[0, -25], [-24, 8], [24, 8]]) {
      g.moveTo(x + 23, y);
      g.arc(x, y, 23, 0, 7);
    }
    g.rect(-9, -14, 18, 26);
  } else {
    // A heart, or the same upside down.
    const k = s === 'heart' ? 1 : -1;
    g.moveTo(0, 48 * k);
    g.bezierCurveTo(-17, 26 * k, -46, 12 * k, -46, -16 * k);
    g.bezierCurveTo(-46, -50 * k, -8, -52 * k, 0, -22 * k);
    g.bezierCurveTo(8, -52 * k, 46, -50 * k, 46, -16 * k);
    g.bezierCurveTo(46, 12 * k, 17, 26 * k, 0, 48 * k);
  }
  g.fill();
  if (s !== 'spade' && s !== 'club') return;
  g.beginPath();
  g.moveTo(-5, 4);
  g.quadraticCurveTo(-4, 40, -22, 52);
  g.lineTo(22, 52);
  g.quadraticCurveTo(4, 40, 5, 4);
  g.fill();
}

/** Yun has painted them himself. `says`: what one gets for it. */
const playing = (s: Suit, rank: string, says: string): Cut => ({
  name: s,
  w: 176,
  h: 246,
  draw(g) {
    const red = s === 'heart' || s === 'diamond';
    const ink = s === 'joker' ? '#7a35c8' : red ? '#d81e2a' : '#1d1a26';
    g.rotate(0.05);
    g.beginPath();
    g.roundRect(-82, -117, 164, 234, 16);
    g.lineWidth = 12;
    g.strokeStyle = '#1c1216';
    g.stroke();
    g.fillStyle = '#fffaf0';
    g.fill();
    g.fillStyle = ink;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.save();
    g.font = faceOf('comic').replace('100px', '46px');
    g.fillText(rank, -58, -90);
    if (s !== 'joker') {
      g.translate(-58, -54);
      g.scale(0.27, 0.27);
      suit(g, s);
    }
    g.restore();
    g.save();
    g.translate(0, -8);
    if (s !== 'joker') {
      g.scale(0.98, 0.98);
      suit(g, s);
    } else {
      // A cap with three bells.
      const cols = ['#e8281c', '#ffc21e', '#2f9cff'];
      [-1, 0, 1].forEach((i) => {
        g.fillStyle = cols[i + 1];
        g.beginPath();
        g.moveTo(-26 + i * 13, 24);
        g.quadraticCurveTo(i * 30 - 10, -30, i * 48, -34 - (i ? 0 : 18));
        g.quadraticCurveTo(i * 38 + 12, -8, 26 + i * 13, 24);
        g.fill();
        g.beginPath();
        g.fillStyle = '#1c1216';
        g.arc(i * 48, -34 - (i ? 0 : 18), 9, 0, 7);
        g.fill();
      });
      g.fillStyle = ink;
      g.fillRect(-42, 22, 84, 14);
    }
    g.restore();
    // A ribbon with what it means.
    g.fillStyle = ink;
    g.beginPath();
    g.roundRect(-88, 58, 176, 42, 8);
    g.fill();
    g.fillStyle = '#fffaf0';
    g.font = faceOf('comic').replace('100px', '40px');
    g.fillText(says, 0, 81, 164);
  }
});

export const PARTIES: Record<string, Make> = {
  // POWER CHORD
  rike: (K) => {
    let n = 0;
    let next = 0;
    let quiet = 0;
    const WORDS = ['A MINOR|PROBLEM', 'B FLAT!', 'MURDER!'];
    const play = (t: Target, dir: THREE.Vector3): void => {
      const [push, up, seconds] = SONG.throws[next];
      const c = next;
      next = (next + 1) % 3;
      t.center(v);
      chord(K.arena.fx, v, w.copy(dir).setY(0).normalize(), c);
      K.play(`chord-${c + 1}`, 0.95, 1, t.pos);
      K.over(t, WORDS[c], [0.044, 0.056, 0.075][c], 1 + 0.25 * c);
      K.shove(t, dir, push, up, seconds);
      if (c < 2) return;
      const { r, hurts } = SONG.murder;
      const at = t.center(new THREE.Vector3());
      for (const f of K.near(at, r)) {
        const away = f === t ? dir.clone() : new THREE.Vector3().subVectors(f.pos, at).setY(0);
        if (f !== t) K.shove(f, away, push * 0.7, up * 0.8, seconds);
        K.deal(f, hurts, away);
      }
    };
    return {
      cuts: [[WORDS[0], INK.ice], [WORDS[1], INK.violet], [WORDS[2], INK.boom]],
      get gauge() {
        return { kind: 'rings' as const, v: n / SONG.every };
      },
      hit({ t, dir }) {
        quiet = 0;
        if (++n < SONG.every) return;
        n = 0;
        play(t, dir);
      },
      update(dt) {
        quiet += dt;
        if (quiet > SONG.rests) n = next = 0;
      }
    };
  },

  // BASS DROP
  zuri: (K) => ({
    cuts: [['DROP|THE BASS!', INK.boom], ['WUB|WUB!', INK.violet], ['HANDS UP!', INK.ice]],
    killed(t) {
      const at = t.center(new THREE.Vector3());
      if (!K.may('drop', DROP.wait)) return;
      K.play('drop', 1);
      K.over(t, 'DROP|THE BASS!', 0.066, 1.6);
      K.after(DROP.comes, () => {
        bass(K.arena.fx, at, DROP.r);
        const guests = K.near(at, DROP.r, t);
        if (!guests.length) return;
        for (const f of guests) K.shove(f, w.subVectors(f.pos, at).setY(0), 0, 3.4, 0.5);
        K.arena.gadgets.party(at, guests, DROP.long);
        guests.slice(0, 2).forEach((f, i) => K.after(0.75 + 0.5 * i, () => f.alive && K.over(f, i ? 'HANDS UP!' : 'WUB|WUB!', 0.05, 1.1)));
      });
    }
  }),

  // SURPRISE PARTY
  dario: (K) => ({
    cuts: [['SURPRISE!', INK.boom], ['HAPPY|BIRTHDAY!', INK.pink], ['WHO|INVITED YOU?', INK.gold]],
    killed(t) {
      K.after(PARTY.comes, () => {
        const { fx } = K.arena;
        const at = t.center(new THREE.Vector3());
        surprise(fx, at);
        surprise(fx, at);
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * 6.283;
          fx.put(at, v.set(Math.cos(a) * 7, rnd(1.5, 5), Math.sin(a) * 7), { life: rnd(0.7, 1.2), size: rnd(0.05, 0.08), color: ['#ff5a9a', '#ffd23a', '#3ac6ff', '#7ce86a'][i % 4], bright: 1.4, light: 0.4, stretch: 7, spin: rnd(-6, 6), drag: 2.4, gravity: 3 });
        }
        fx.ring(at, PARTY.r, '#ffd23a', 0.4, 1.8);
        fx.blink(at, '#ffd9a0', 12, 0.25);
        fx.shake += 0.25;
        K.play('pop', 1, 0.9, at);
        K.play('toot', 0.8, rnd(1, 1.15), at);
        if (K.may('clap', 2.5)) K.play('applause', 0.4, 1.1);
        const all = K.near(at, PARTY.r, t);
        K.comic.pop(all.length ? 'SURPRISE!' : K.pick(['SURPRISE!', 'HAPPY|BIRTHDAY!']), v.copy(at).setY(at.y + 1), 0.064, 1.3);
        for (const f of all) {
          K.shove(f, w.subVectors(f.pos, at).setY(0), 7, 4, 0.8);
          K.deal(f, PARTY.hurts, w.subVectors(f.pos, at));
          if (f.alive && K.may('invited', 3)) K.over(f, 'WHO|INVITED YOU?', 0.046, 1.2);
        }
      });
    }
  }),

  // EXHIBIT A
  vesna: (K) => ({
    cuts: [['I KNEW IT!', INK.boom], ['THEY ARE|ALL DUCKS!', INK.gold], ['QUACK.', INK.milk], ['EXHIBIT A', INK.stamp]],
    killed(t) {
      const { fx, gadgets } = K.arena;
      t.center(v);
      puff(fx, v, 1.5, '#fff0b0');
      for (let i = 0; i < 10; i++) fx.chip(v, w.set(rnd(-2.4, 2.4), rnd(1.5, 4.5), rnd(-2.4, 2.4)), rnd(0.05, 0.09), 0.006, 0.03, i % 3 ? '#ffd21f' : '#fff0a0', rnd(1.4, 2.6));
      gadgets.hatch(v.clone(), DUCKS);
      K.play('pop', 0.6, 1.2, t.pos);
      K.play('quack', 0.9, rnd(0.95, 1.15), t.pos);
      K.over(t, K.pick(['I KNEW IT!', 'THEY ARE|ALL DUCKS!', 'EXHIBIT A', 'QUACK.']), 0.054, 1.5);
    }
  }),

  // SECOND CHANCE
  greta: (K) => {
    interface Friend { f: Warden; left: number; up: number; tag: string; last: number }
    const friends: Friend[] = [];
    const NAMES = ['STEVE', 'BRENDA', 'KEVIN', 'DORIS', 'GARY', 'SUSAN'];
    let named = Math.floor(Math.random() * NAMES.length);
    const wake = (old: Warden): void => {
      if (!old.body.parent || friends.length >= THANKS.most) return;
      const f = K.lent.helper(old.kind, old.pos) as Warden | null;
      if (!f) return;
      // Out with the old one.
      f.pos.copy(old.pos);
      f.yaw = old.yaw;
      old.deadFor = 99;
      f.team = 'player';
      f.spent = true;
      f.hp = f.maxHp * THANKS.life;
      f.machine.down = 1;
      f.machine.mood('#5dff7a', true);
      f.stunned = THANKS.rises;
      friends.push({ f, left: THANKS.long, up: 0, tag: NAMES[named++ % NAMES.length], last: f.hp });
      const { fx } = K.arena;
      fx.spark(f.center(v), 16, '#8dffb0', 5);
      fx.blink(v, '#5dff7a', 10, 0.4);
      fx.ring(v, 1.6, '#5dff7a', 0.5, 2);
      K.play('till', 0.4, 1.4);
      K.play('powerdown', 0.6, 1.9, f.pos);
      K.over(f, 'SECOND|CHANCE!', 0.054, 1.4);
    };
    return {
      cuts: [['SECOND|CHANCE!', INK.boom], ['GOOD|MACHINE!', INK.mint], ['THANKS,|I QUIT!', INK.milk], ...NAMES.map((x): Cut => [`HI! I AM|${x}`, INK.label])],
      killed(t) {
        // The giants have made up their mind, and those with a name of their own like their job.
        if (t instanceof Warden && !t.fame && !isGiant(t)) K.after(THANKS.after, () => wake(t));
      },
      update(dt) {
        const { foes, player } = K.arena;
        for (let i = friends.length - 1; i >= 0; i--) {
          const x = friends[i];
          const { f } = x;
          x.left -= dt;
          if (!f.alive) {
            friends.splice(i, 1);
            continue;
          }
          x.up = Math.min(1, x.up + dt / THANKS.rises);
          f.machine.down = 1 - x.up;
          f.machine.mood('#5dff7a');
          if (x.left <= 0) {
            K.over(f, 'THANKS,|I QUIT!', 0.05, 1.4);
            f.die(null);
            continue;
          }
          K.badge(f, `HI! I AM|${x.tag}`, 0.026 * x.up, 0.04 * Math.sin(K.arena.time * 3 + f.id));
          // It stays with whoever has been good to it.
          f.home.copy(player.pos);
          f.roam = 6;
          if (f.mode !== 'fight' && !f.sent && f.pos.distanceTo(player.pos) > THANKS.far) f.send(player.pos, 2.5, 1.5);
        }
        if (friends.length && K.may('praise', 5)) {
          const good = foes.some((o) => o.alive && o.team !== 'player' && friends.some((x) => o.track?.target === x.f && o.pos.distanceTo(x.f.pos) < 14));
          if (good) K.over(friends[0].f, 'GOOD|MACHINE!', 0.046, 1.1);
        }
      }
    };
  },

  // HOUSE RULES
  yun: (K) => {
    let played = false;
    let hard = 0;
    let bomb = false;
    const deals: Record<Suit, () => void> = {
      spade: () => void (hard = K.me.stats.magCapacity),
      heart() {
        if (!K.heal(CARDS.heal)) K.guard(CARDS.heal);
        K.play('heal', 0.6, 1.2);
        K.bits.hearts(K.me.center(v), 4);
      },
      diamond() {
        K.pay(CARDS.pays, K.me.center(v));
        K.play('till', 0.7);
      },
      club: () => void (bomb = true),
      joker() {
        deals.spade();
        deals.heart();
        deals.diamond();
        deals.club();
        K.play('applause', 0.5, 1.15);
      }
    };
    return {
      cuts: [playing('spade', 'A', 'HARDER!'), playing('heart', 'Q', 'HEALED!'), playing('diamond', '7', `+${CARDS.pays}!`), playing('club', 'K', 'BOOM NEXT!'), playing('joker', '?', 'YUN WINS!'), ['HOUSE|WINS!', INK.boom]],
      get sign() {
        return hard > 0 ? hard / K.me.stats.magCapacity : bomb ? 1 : null;
      },
      aim: (d) => void (hard > 0 && (d.amount *= 1 + CARDS.force)),
      hit: () => void (played = true),
      fired: () => void (hard > 0 && hard--),
      loaded() {
        if (!played) return;
        played = false;
        const luck = Math.random();
        const s: Suit = luck < 0.06 ? 'joker' : luck < 0.34 ? 'spade' : luck < 0.58 ? 'heart' : luck < 0.8 ? 'diamond' : 'club';
        K.play('card', 0.9);
        K.gun(s, 0.052, 1.9);
        K.after(0.12, deals[s]);
      },
      killed(t) {
        if (!bomb) return;
        bomb = false;
        const at = t.center(new THREE.Vector3());
        K.after(0.08, () => {
          const { fx } = K.arena;
          fx.explosion(at, 0.9);
          fx.shake += 0.5;
          K.play('boom', 0.9, 1.1, at);
          K.comic.pop('HOUSE|WINS!', v.copy(at).setY(at.y + 1.1), 0.06, 1.4);
          for (const f of K.near(at, CARDS.r, t)) {
            K.shove(f, w.subVectors(f.pos, at).setY(0), 8, 4.5, 0.8);
            K.deal(f, CARDS.hurts, w.subVectors(f.pos, at), 'blast');
          }
        });
      }
    };
  },

  // MMMF
  goran: (K) => {
    const BAG = ['joss', 'anselm', 'jin', 'hedda', 'tadeo', 'concierge', 'corin', 'dario', 'vesna', 'zuri', 'ulf', 'mato', 'ludo'];
    const all = new Map<string, Knack>();
    /** On two lines, if it is long. */
    const title = (id: string): string => {
      const name = OWN_GUNS[id].name.toUpperCase().replace('É', 'E').replace('À', 'A');
      const mid = [...name].map((c, i) => (c === ' ' ? i : -1)).filter((i) => i > 0).sort((a, b) => Math.abs(a - name.length / 2) - Math.abs(b - name.length / 2))[0];
      return mid && name.length > 9 ? `${name.slice(0, mid)}|${name.slice(mid + 1)}` : name;
    };
    const cuts: Cut[] = [['MMMF|MMMF!', INK.gold], ['MMMF?', INK.milk], ...BAG.map((x): Cut => [title(x), INK.label])];
    let id = '';
    const turn = (): Knack => {
      if (id) all.get(id)?.rest?.();
      id = K.pick(BAG.filter((x) => x !== id));
      if (!all.has(id)) all.set(id, K.borrow(id));
      const k = all.get(id)!;
      // The sheet of words does not hold them all: his own are asked for again each time.
      K.comic.learn([...cuts, ...(k.cuts ?? [])]);
      return k;
    };
    let now = turn();
    return {
      cuts,
      get gauge() {
        return now.gauge ?? null;
      },
      get sign() {
        return now.sign ?? null;
      },
      aim: (d, t) => now.aim?.(d, t),
      hit: (s) => now.hit?.(s),
      fired: (met, end) => now.fired?.(met, end),
      killed: (t) => now.killed?.(t),
      free: () => now.free?.() ?? false,
      loaded(n) {
        now.loaded?.(n);
        now = turn();
        // He says what it does. It is of no use to anybody.
        K.gun(K.pick(['MMMF|MMMF!', 'MMMF?', 'MMMF|MMMF!']), 0.042, 0.9);
        K.play('shush', 0.4, 0.6);
        K.after(0.95, () => K.gun(title(id), 0.034, 1.5));
      },
      update: (dt, held) => all.forEach((k) => k.update?.(dt, held && k === now)),
      rest: () => now.rest?.(),
      dispose: () => all.forEach((k) => k.dispose?.())
    };
  }
};
