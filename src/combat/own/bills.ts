import * as THREE from 'three';
import type { Foe } from '../../ai/foe';
import { INK } from '../../fx/comic';
import type { Make } from '../knack';
import type { Target } from '../targets';
import { personOf } from '../trick';

/** Guns that have to do with money, and with what one carries. */

/** Call-Out Fee: for coming at all, and for the work. */
const FEE = { comes: 30, works: 50 };
/** Rent Is Due: for every shot that hits; whoever stands still, below so many metres a second, lives there and pays more. */
const RENT = { due: 20, late: 45, still: 0.7 };
/** Final Notice: the share of a shield that changes hands, and of everything else. */
const TAX = { shield: 0.6, rest: 0.035 };
/** Excess Baggage: how much harder it hits with a full backpack. */
const HEAVY = 0.5;

const v = new THREE.Vector3();

export const BILLS: Record<string, Make> = {
  // CALL-OUT FEE
  bruno: (K) => {
    const met = new Set<Target>();
    return {
      cuts: [[`CALL-OUT FEE|+${FEE.comes}`, INK.gold], [`LABOR|+${FEE.works}`, INK.mint], [`PARTS|+${FEE.works}`, INK.mint]],
      hit({ t, point, killed }) {
        if (met.has(t)) return;
        met.add(t);
        K.pay(FEE.comes, point);
        if (killed) return;
        K.over(t, `CALL-OUT FEE|+${FEE.comes}`, 0.044, 1.2);
        K.play('till', 0.55);
      },
      killed(t) {
        K.pay(FEE.works, t.center(v));
        K.over(t, `${personOf(t) ? 'LABOR' : 'PARTS'}|+${FEE.works}`, 0.05, 1.3);
        K.play('till', 0.65, 1.12);
        K.word('pig', 0.6);
      }
    };
  },

  // RENT IS DUE
  wanda: (K) => ({
    cuts: [[`RENT|+${RENT.due}`, INK.mint], [`LATE FEE|+${RENT.late}`, INK.gold], ['EVICTED!', INK.boom]],
    hit({ t, point, killed }) {
      const late = Math.hypot(t.vel.x, t.vel.z) < RENT.still;
      const n = late ? RENT.late : RENT.due;
      K.pay(n, point);
      K.play('till', 0.6, killed ? 0.9 : 1.05);
      if (killed) K.word('pig', 0.7);
      if (killed) K.over(t, 'EVICTED!', 0.06, 1.4);
      else K.over(t, late ? `LATE FEE|+${n}` : `RENT|+${n}`, 0.046, 1.1);
    }
  }),

  // FINAL NOTICE
  signe: (K) => {
    const shieldOf = (t: Target): number => (t as Foe).shield ?? 0;
    let had = 0;
    let sum = 0;
    return {
      cuts: [['TAXED!', INK.ice], ['FINAL|NOTICE!', INK.stamp], ['CLOSED', INK.stamp]],
      aim: (_, t) => void (had = shieldOf(t)),
      hit({ t, dealt, killed }) {
        const took = Math.max(0, had - shieldOf(t));
        const got = K.guard(took ? took * TAX.shield : dealt * TAX.rest);
        if (got > 1) {
          const me = K.me;
          K.arena.arsenal.arc((o) => t.center(o), (o) => me.center(o), 0.12, 0.3, '#7fdcff');
        }
        if ((sum += got) > 14) {
          sum = 0;
          if (!killed) K.over(t, 'TAXED!', 0.044);
          K.play('shieldup', 0.35, 1.3);
        }
        if (took && !shieldOf(t) && !killed) {
          K.over(t, 'FINAL|NOTICE!', 0.055, 1.2);
          K.play('stamp', 0.8);
          sum = -10;
        }
      },
      killed(t) {
        K.over(t, 'CLOSED', 0.05, 1.2);
        K.play('stamp', 0.7, 0.9);
      }
    };
  },

  // BUY ONE, GET ONE
  baptiste: (K) => {
    let n = 0;
    return {
      cuts: [['FREE!', INK.mint], ['2 FOR 1!', INK.boom]],
      free() {
        if (++n % 2) return false;
        if (K.may('free', 0.9)) K.gun('FREE!');
        return true;
      },
      killed(t) {
        K.over(t, '2 FOR 1!', 0.055, 1.2);
        K.play('till', 0.4, 1.3);
      }
    };
  },

  // EXCESS BAGGAGE
  bellhop: (K) => ({
    cuts: [['OVERWEIGHT!', INK.stamp], ['HEAVY!', INK.label], ['FRAGILE!', INK.stamp], ['THIS|SIDE UP', INK.label], ['HAND|LUGGAGE', INK.label]],
    get sign() {
      return Math.min(1, K.packed);
    },
    aim: (d) => void (d.amount *= 1 + HEAVY * Math.min(1, K.packed)),
    hit({ t }) {
      if (!K.may('bag', 1.1)) return;
      K.over(t, K.packed < 0.15 ? 'HAND|LUGGAGE' : K.packed > 0.8 ? 'OVERWEIGHT!' : K.pick(['HEAVY!', 'FRAGILE!', 'THIS|SIDE UP']), 0.044);
      if (K.packed > 0.5) K.play('land-soft', 0.7, 0.8);
    }
  })
};
