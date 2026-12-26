import { GUN_NAMES } from '../config/names';
import { OWN_FORCE, OWN_GUNS } from '../config/ownguns';
import { AmmoId, BarrelId, ComputedWeaponStats, MagId, MuzzleId, OddId, OpticId, SideGun, WeaponBuild, WeaponPlatformId } from '../types/game';

/** The places on a gun where parts can go. */
export type PartKind = 'optic' | 'muzzle' | 'barrel' | 'mag' | 'ammo';

/** What leaves the barrel: a bullet that is there at once, a saw blade, a canister thrown high, a lightning, a bolt, fire, a light. */
export type Fires = 'bullet' | 'blade' | 'canister' | 'arc' | 'dart' | 'flame' | 'beam';

export interface GunSpec {
  rpm: number;
  /** Bullets in one shot. */
  pellets: number;
  damage: number;
  spread: number;
  recoil: number;
  handling: number;
  reload: number;
  /** Metres with full force; for things that fly, how far they go. */
  reach: number;
  /** Parts that fit. The others stay in the armory, and are not lost with it. */
  takes: PartKind[];
  /** Places where the odd parts fit as well. */
  odd?: PartKind[];
  fires: Fires;
  /** Metres within which auto-fire pulls the trigger. */
  auto: number;
  /** How many shots it holds, when that is not the magazine's own number. */
  holds?: number | (Partial<Record<MagId, number>> & { mag30: number });
  /** Full loads that are carried along. */
  spare?: number;
  /** Small enough to hang at the hip. */
  small?: boolean;
  /** The rounds it always has, when it takes no others. */
  loads?: AmmoId;
  /** It is blown, not fired: no flash and no smoke. */
  soft?: boolean;
  /** The colour of what leaves it, when the rounds do not decide. */
  tint?: number;
  /** Shots that leave together with one pull of the trigger. */
  volley?: number;
  /** Throws no empty cases. */
  caseless?: boolean;
  /** Seconds until its barrels are fast enough to fire, or its lamp is bright enough. */
  spinUp?: number;
  /** What that sounds like. Without it the gun makes its own noise. */
  up?: string;
  /** Speed on foot while it turns or fires. */
  walk?: number;
  /** How much faster one is on foot with something this small in one's hands. */
  light?: number;
  /** Metres per second it throws people back with, up close. */
  push?: number;
  /** Metres per second it throws its owner back with. */
  kickback?: number;
  /** A roll loads it, and so does a kill. */
  rolls?: boolean;
  /** Metres per second of a blade, a canister or a bolt. */
  speed?: number;
  noise?: number;
  /** Nobody hears it, whatever is on its muzzle. */
  quiet?: boolean;
  /** Its own numbers against plates, shields and machine shells, when the round does not decide. */
  pen?: number;
  shield?: number;
  shell?: number;
  /** In the hands of rivals: damage of one hit, shots in a row, how long they rest, the distance they like. */
  foe: { hit: number; burst: [number, number]; rest: number; like: number };
}

const ALL: PartKind[] = ['optic', 'muzzle', 'barrel', 'mag', 'ammo'];
const ODD: PartKind[] = ['optic', 'muzzle', 'barrel', 'mag'];

/** What each gun does before anything is fitted to it. */
export const GUNS: Record<WeaponPlatformId, GunSpec> = {
  carbine74: { rpm: 620, pellets: 1, damage: 48, spread: 0.018, recoil: 1.0, handling: 66, reload: 2.1, reach: 40, takes: ALL, odd: ODD, fires: 'bullet', auto: 62, foe: { hit: 14, burst: [3, 6], rest: 1, like: 16 } },
  vesper9: { rpm: 860, pellets: 1, damage: 35, spread: 0.025, recoil: 0.78, handling: 82, reload: 1.65, reach: 20, takes: ALL, odd: ODD, fires: 'bullet', auto: 50, foe: { hit: 10, burst: [3, 6], rest: 1, like: 16 } },
  ferro308: { rpm: 310, pellets: 1, damage: 76, spread: 0.009, recoil: 1.48, handling: 52, reload: 2.45, reach: 95, takes: ALL, odd: ODD, fires: 'bullet', auto: 62, foe: { hit: 34, burst: [1, 1], rest: 1.5, like: 26 } },
  kestrel12: { rpm: 210, pellets: 8, damage: 21, spread: 0.068, recoil: 1.95, handling: 58, reload: 2.6, reach: 9, takes: ALL, odd: ODD, fires: 'bullet', auto: 22, holds: { mag20: 7, mag30: 10, drum45: 15 }, foe: { hit: 8, burst: [1, 1], rest: 1, like: 7 } },
  twiceshy: {
    rpm: 260, pellets: 10, damage: 24, spread: 0.08, recoil: 3.6, handling: 78, reload: 1.25, reach: 8, takes: ['barrel', 'ammo'], fires: 'bullet', auto: 10,
    holds: 2, spare: 14, volley: 2, push: 15, kickback: 5.5, rolls: true, noise: 92, foe: { hit: 4, burst: [1, 1], rest: 1, like: 6 }
  },
  bellringer: {
    rpm: 92, pellets: 1, damage: 108, spread: 0.011, recoil: 2.1, handling: 60, reload: 2.6, reach: 85, takes: ['optic', 'muzzle', 'ammo'], odd: ['optic', 'muzzle'], fires: 'bullet', auto: 62,
    holds: 6, spare: 7, foe: { hit: 36, burst: [1, 1], rest: 1.6, like: 26 }
  },
  sawtooth: {
    rpm: 78, pellets: 1, damage: 150, spread: 0.012, recoil: 1.3, handling: 56, reload: 2.7, reach: 80, takes: ['optic', 'mag'], odd: ['optic'], fires: 'blade', auto: 36,
    holds: { mag20: 4, mag30: 6, drum45: 9 }, spare: 4, speed: 47, noise: 58, pen: 55, shield: 0.8, shell: 1.2, foe: { hit: 30, burst: [1, 1], rest: 1.9, like: 18 }
  },
  cloudburst: {
    rpm: 96, pellets: 1, damage: 150, spread: 0.01, recoil: 1.7, handling: 50, reload: 3.4, reach: 56, takes: ['optic', 'ammo'], odd: ['optic'], fires: 'canister', auto: 48,
    holds: 6, spare: 3, speed: 31, noise: 62, foe: { hit: 34, burst: [1, 2], rest: 2.4, like: 24 }
  },
  livewire: {
    rpm: 420, pellets: 1, damage: 36, spread: 0.02, recoil: 0.1, handling: 62, reload: 2.2, reach: 20, takes: ['mag'], fires: 'arc', auto: 19,
    holds: { mag20: 40, mag30: 60, drum45: 90 }, spare: 4, noise: 44, pen: 60, shield: 2.4, shell: 1.4, foe: { hit: 5, burst: [6, 11], rest: 1.2, like: 9 }
  },
  millrace: {
    rpm: 1300, pellets: 1, damage: 33, spread: 0.032, recoil: 0.5, handling: 32, reload: 4.2, reach: 45, takes: ['ammo'], fires: 'bullet', auto: 55,
    holds: 120, spare: 3, spinUp: 0.65, up: 'millrace-up', walk: 0.62, noise: 96, foe: { hit: 6, burst: [18, 30], rest: 1.7, like: 17 }
  },
  hush: {
    rpm: 70, pellets: 1, damage: 150, spread: 0.006, recoil: 0.5, handling: 70, reload: 2.4, reach: 90, takes: ['optic'], odd: ['optic'], fires: 'dart', auto: 45,
    holds: 5, spare: 3, speed: 70, noise: 10, quiet: true, pen: 50, shield: 0.8, shell: 1.2, foe: { hit: 26, burst: [1, 1], rest: 2, like: 22 }
  },
  riveter: {
    rpm: 330, pellets: 1, damage: 34, spread: 0.02, recoil: 0.7, handling: 66, reload: 2.3, reach: 40, takes: ['mag'], fires: 'bullet', auto: 45,
    holds: { mag20: 18, mag30: 24, drum45: 36 }, spare: 5, caseless: true, noise: 60, foe: { hit: 7, burst: [4, 6], rest: 1.6, like: 14 }
  },
  stoker: {
    rpm: 600, pellets: 1, damage: 40, spread: 0.02, recoil: 0.05, handling: 50, reload: 2.8, reach: 12, takes: ['mag'], fires: 'flame', auto: 11.5,
    holds: { mag20: 70, mag30: 100, drum45: 150 }, spare: 3, walk: 0.86, noise: 40, foe: { hit: 3, burst: [8, 14], rest: 1.6, like: 6 }
  },
  breakwater: {
    rpm: 60, pellets: 1, damage: 460, spread: 0, recoil: 3, handling: 36, reload: 3.4, reach: 120, takes: ['optic'], odd: ['optic'], fires: 'beam', auto: 60,
    holds: 4, spare: 3, spinUp: 1.05, walk: 0.7, kickback: 4, noise: 100, pen: 70, shield: 1, shell: 1.2, foe: { hit: 45, burst: [1, 1], rest: 3.4, like: 24 }
  },
  // The plain ones. Each does one thing as well as the dear ones, and pays for it somewhere else.
  clerk9: {
    rpm: 400, pellets: 1, damage: 50, spread: 0.022, recoil: 1.0, handling: 92, reload: 1.15, reach: 18, takes: ALL, odd: ODD, fires: 'bullet', auto: 42,
    holds: { mag20: 14, mag30: 21, drum45: 36 }, spare: 7, small: true, light: 1.09, foe: { hit: 13, burst: [2, 3], rest: 1, like: 13 }
  },
  biscuit45: { rpm: 500, pellets: 1, damage: 53, spread: 0.034, recoil: 0.7, handling: 78, reload: 1.9, reach: 16, takes: ALL, odd: ODD, fires: 'bullet', auto: 44, foe: { hit: 13, burst: [3, 5], rest: 1, like: 13 } },
  farmhand30: {
    rpm: 75, pellets: 1, damage: 168, spread: 0.007, recoil: 1.9, handling: 60, reload: 2.2, reach: 110, takes: ALL, odd: ODD, fires: 'bullet', auto: 62,
    holds: { mag20: 5, mag30: 8, drum45: 14 }, spare: 6, pen: 48, foe: { hit: 36, burst: [1, 1], rest: 2, like: 28 }
  },
  gatecrash12: {
    rpm: 270, pellets: 7, damage: 17, spread: 0.078, recoil: 1.7, handling: 60, reload: 1.9, reach: 8, takes: ALL, odd: ODD, fires: 'bullet', auto: 19,
    holds: { mag20: 6, mag30: 9, drum45: 16 }, foe: { hit: 6, burst: [1, 2], rest: 1.1, like: 7 }
  },
  postman5: { rpm: 720, pellets: 1, damage: 36, spread: 0.013, recoil: 0.72, handling: 64, reload: 2.0, reach: 50, takes: ALL, odd: ODD, fires: 'bullet', auto: 62, foe: { hit: 11, burst: [3, 5], rest: 1.1, like: 20 } },
  porter60: {
    rpm: 540, pellets: 1, damage: 47, spread: 0.03, recoil: 0.95, handling: 34, reload: 4.6, reach: 42, takes: ALL, odd: ODD, fires: 'bullet', auto: 55,
    holds: { mag20: 60, mag30: 90, drum45: 130 }, spare: 2.5, walk: 0.7, noise: 90, foe: { hit: 11, burst: [7, 12], rest: 1.6, like: 18 }
  },
  // The ones for the hip. They take no parts.
  peashooter: {
    rpm: 340, pellets: 1, damage: 34, spread: 0.017, recoil: 0.35, handling: 94, reload: 1.3, reach: 22, takes: [], fires: 'bullet', auto: 40,
    holds: 16, spare: Infinity, small: true, caseless: true, soft: true, tint: 0xa6ff4a, light: 1.05, noise: 30, foe: { hit: 7, burst: [2, 4], rest: 1, like: 12 }
  },
  lastword: {
    rpm: 150, pellets: 1, damage: 118, spread: 0.012, recoil: 2.7, handling: 80, reload: 2.1, reach: 34, takes: [], fires: 'bullet', auto: 48,
    holds: 6, spare: 5, small: true, caseless: true, noise: 88, pen: 40, foe: { hit: 26, burst: [1, 1], rest: 1.4, like: 15 }
  },
  partypopper: {
    rpm: 120, pellets: 14, damage: 19, spread: 0.12, recoil: 2.2, handling: 86, reload: 0.85, reach: 6, takes: [], fires: 'bullet', auto: 9,
    holds: 1, spare: 16, small: true, caseless: true, push: 13, noise: 74, foe: { hit: 4, burst: [1, 1], rest: 1.2, like: 5 }
  },
  cryforhelp: {
    rpm: 90, pellets: 1, damage: 190, spread: 0.01, recoil: 1.8, handling: 74, reload: 1.5, reach: 60, takes: [], loads: 'hot', fires: 'canister', auto: 44,
    holds: 1, spare: 9, small: true, speed: 38, noise: 70, foe: { hit: 26, burst: [1, 1], rest: 2.6, like: 20 }
  }
};

/** Nothing but sidearms. One of them is free, so the file with their shapes is always there. */
export const SIDE_GUNS: readonly WeaponPlatformId[] = ['peashooter', 'lastword', 'partypopper', 'cryforhelp'] satisfies SideGun[];

/** The parts with a trick of their own, by the place they go to. */
export const ODDITIES = { optic: ['weathercock', 'seats', 'orb'], muzzle: ['loud', 'breath', 'cosy'], barrel: ['trombone', 'corkscrew', 'candles'], mag: ['bowl', 'pig', 'jack', 'lunch'], ammo: [] } as const satisfies Record<PartKind, readonly OddId[]>;
export const isOdd = (part: PartKind, id: string): boolean => (ODDITIES[part] as readonly string[]).includes(id);

/** True when this gun can take another part in this place. */
export const fits = (gun: WeaponPlatformId, part: PartKind): boolean => GUNS[gun].takes.includes(part);
/** True when this very part goes on this gun: the odd ones are choosy. */
export const suits = (gun: WeaponPlatformId, part: PartKind, id: string): boolean => fits(gun, part) && (!isOdd(part, id) || !!GUNS[gun].odd?.includes(part));

/** Where a gun takes no parts, these change nothing. */
const PLAIN = { optic: 'iron', muzzle: 'flash', barrel: 'standard', mag: 'mag30', ammo: 'fmj' } as const;
/** What everybody has at home for nothing. */
const FREE = { ...PLAIN, mag: 'mag20' } as const;

/** The build as it really is: instead of a part that does not go on this gun it has the plainest one. */
export function fitted(b: WeaponBuild): WeaponBuild {
  const out: WeaponBuild = { ...PLAIN, platform: b.platform, ammo: GUNS[b.platform].loads ?? PLAIN.ammo };
  for (const k of GUNS[b.platform].takes) Object.assign(out, { [k]: suits(b.platform, k, b[k]) ? b[k] : FREE[k] });
  // Whoever takes the paint off a gun has another gun.
  if (b.own && OWN_GUNS[b.own]?.gun === b.platform) out.own = b.own;
  return out;
}

/** The same gun without anything odd on it. */
export function plainly(b: WeaponBuild): WeaponBuild {
  const out = fitted(b);
  for (const k of ['optic', 'muzzle', 'barrel', 'mag'] as const) if (isOdd(k, out[k])) Object.assign(out, { [k]: FREE[k] });
  return out;
}

/** The odd parts on a gun, those that really are on it. */
export function oddOn(b: WeaponBuild): Set<OddId> {
  const f = fitted(b);
  return new Set((['optic', 'muzzle', 'barrel', 'mag'] as const).filter((k) => isOdd(k, f[k])).map((k) => f[k] as OddId));
}

/** Rounds: against flesh, plates, shields and the shells of Wardens. */
export const AMMO_SPECS: Record<AmmoId, { short: string; damage: number; penPower: number; shield: number; shell: number; color: number }> = {
  hp_flesh: { short: 'SOFT', damage: 1.32, penPower: 16, shield: 0.85, shell: 0.65, color: 0xffc864 },
  fmj: { short: 'BALL', damage: 1, penPower: 29, shield: 1, shell: 1, color: 0xffe49c },
  ap_m: { short: 'HARD', damage: 0.88, penPower: 52, shield: 1.05, shell: 1.35, color: 0xf97316 },
  emp_ion: { short: 'SPARK', damage: 0.76, penPower: 34, shield: 1.88, shell: 1.55, color: 0x38bdf8 },
  hot: { short: 'HOT', damage: 0.86, penPower: 26, shield: 0.9, shell: 1, color: 0xff6a1a },
  rubber: { short: 'RUBBER', damage: 0.86, penPower: 22, shield: 1, shell: 0.8, color: 0xff5a7e },
  honey: { short: 'HONEY', damage: 0.8, penPower: 24, shield: 1, shell: 0.95, color: 0xffb21e },
  popcorn: { short: 'POPCORN', damage: 0.62, penPower: 26, shield: 1, shell: 0.95, color: 0xfff0c0 }
};

/** What the rounds make of a canister: how wide it bursts, how hard, how long it stuns machines, what it looks like. */
export const CANISTERS: Record<AmmoId, { radius: number; damage: number; stun: number; color: string }> = {
  hp_flesh: { radius: 6.2, damage: 0.72, stun: 0, color: '#ffb04a' },
  fmj: { radius: 4.4, damage: 1, stun: 0, color: '#ff8a3a' },
  ap_m: { radius: 2.8, damage: 1.55, stun: 0, color: '#ff5a2a' },
  emp_ion: { radius: 5, damage: 0.45, stun: 2.4, color: '#5fd0ff' },
  hot: { radius: 5, damage: 0.7, stun: 0, color: '#ff5a1a' },
  rubber: { radius: 5, damage: 0.85, stun: 0, color: '#ff6f8e' },
  honey: { radius: 5.4, damage: 0.65, stun: 0, color: '#ffb21e' },
  popcorn: { radius: 5, damage: 0.55, stun: 0, color: '#ffe9b0' }
};

const OPTICS: Record<OpticId, { zoom: number; handling: number; spread: number }> = {
  iron: { zoom: 1.25, handling: 6, spread: 0.48 },
  holo: { zoom: 1.55, handling: 2, spread: 0.34 },
  scope4x: { zoom: 3.4, handling: -8, spread: 0.16 },
  weathercock: { zoom: 1.3, handling: 4, spread: 0.42 },
  seats: { zoom: 2.2, handling: -2, spread: 0.24 },
  orb: { zoom: 1.5, handling: -4, spread: 0.34 }
};

const MUZZLES: Record<MuzzleId, { recoil: number; noise: number; quiet: boolean; handling: number; damage?: number }> = {
  flash: { recoil: 1, noise: 68, quiet: false, handling: 0 },
  comp: { recoil: 0.76, noise: 82, quiet: false, handling: -2 },
  suppressor: { recoil: 0.86, noise: 24, quiet: true, handling: -7 },
  loud: { recoil: 0.9, noise: 120, quiet: false, handling: -8 },
  breath: { recoil: 1, noise: 84, quiet: false, handling: -5 },
  cosy: { recoil: 0.8, noise: 14, quiet: true, handling: -3, damage: 0.92 }
};

const BARRELS: Record<BarrelId, { spread: number; damage: number; handling: number; speed: number; /** Shots for one round. */ split?: number }> = {
  compact: { spread: 1.18, damage: 0.94, handling: 9, speed: 135 },
  standard: { spread: 1, damage: 1, handling: 0, speed: 165 },
  precision: { spread: 0.72, damage: 1.1, handling: -8, speed: 205 },
  trombone: { spread: 0.9, damage: 1, handling: -8, speed: 165 },
  corkscrew: { spread: 0.8, damage: 0.95, handling: -4, speed: 185 },
  candles: { spread: 1.1, damage: 0.45, handling: -5, speed: 165, split: 3 }
};

const MAGS: Record<MagId, { holds: number; reload: number; handling: number }> = {
  mag20: { holds: 20, reload: 0.84, handling: 7 },
  mag30: { holds: 30, reload: 1, handling: 0 },
  drum45: { holds: 45, reload: 1.28, handling: -10 },
  bowl: { holds: 26, reload: 1.1, handling: -6 },
  pig: { holds: 22, reload: 1, handling: 2 },
  jack: { holds: 25, reload: 1.15, handling: -4 },
  lunch: { holds: 28, reload: 1.2, handling: -3 }
};

/** How many shots this magazine is worth in this gun. */
function holds(gun: GunSpec, mag: MagId): number {
  if (typeof gun.holds === 'number') return gun.holds;
  if (!gun.holds) return MAGS[mag].holds;
  return gun.holds[mag] ?? Math.round((gun.holds.mag30 * MAGS[mag].holds) / MAGS.mag30.holds);
}

/** What a gun does with these parts on it. */
export function computeWeaponStats(build: WeaponBuild): ComputedWeaponStats {
  const f = fitted(build);
  const p = GUNS[f.platform];
  const a = AMMO_SPECS[f.ammo];
  const o = OPTICS[f.optic];
  const m = MUZZLES[f.muzzle];
  const b = BARRELS[f.barrel];
  const g = MAGS[f.mag];
  const spreadHip = p.spread * b.spread;
  const magCapacity = holds(p, f.mag);
  // A canister is one thing in any wrapping: its rounds change the burst, see CANISTERS.
  const load = p.fires === 'canister' ? CANISTERS[f.ammo].damage : a.damage;
  return {
    name: f.own ? OWN_GUNS[f.own].name.toUpperCase() : GUN_NAMES[f.platform],
    rpm: p.rpm,
    fireInterval: 60 / p.rpm,
    pellets: p.pellets * (p.volley ?? 1) * (b.split ?? 1),
    fleshDamage: Math.round(p.damage * load * b.damage * (m.damage ?? 1) * (f.own ? OWN_FORCE : 1)),
    penPower: p.pen ?? a.penPower,
    shieldMult: p.shield ?? a.shield,
    arcArmorMult: p.shell ?? a.shell,
    spreadHip,
    spreadAds: p.pellets > 1 ? spreadHip * 0.72 : spreadHip * o.spread,
    recoilKick: Number((p.recoil * m.recoil).toFixed(2)),
    ergonomics: Math.max(18, Math.min(98, p.handling + o.handling + m.handling + b.handling + g.handling)),
    magCapacity,
    spare: Math.round(magCapacity * (p.spare ?? 5)),
    reloadSec: Number((p.reload * g.reload).toFixed(2)),
    noiseRadius: m.quiet ? m.noise : (p.noise ?? m.noise),
    suppressed: m.quiet || !!p.quiet,
    adsZoom: o.zoom,
    velocity: p.speed ?? b.speed,
    tracerColor: p.tint ?? a.color
  };
}
