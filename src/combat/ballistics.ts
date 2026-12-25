import { GUN_NAMES } from '../config/names';
import { AmmoId, BarrelId, ComputedWeaponStats, MagId, MuzzleId, OpticId, WeaponBuild, WeaponPlatformId } from '../types/game';

/** What each gun does before anything is fitted to it. */
const PLATFORMS: Record<WeaponPlatformId, { rpm: number; pellets: number; damage: number; spread: number; recoil: number; handling: number; reload: number }> = {
  carbine74: { rpm: 620, pellets: 1, damage: 48, spread: 0.018, recoil: 1.0, handling: 66, reload: 2.1 },
  vesper9: { rpm: 860, pellets: 1, damage: 35, spread: 0.025, recoil: 0.78, handling: 82, reload: 1.65 },
  ferro308: { rpm: 310, pellets: 1, damage: 76, spread: 0.009, recoil: 1.48, handling: 52, reload: 2.45 },
  kestrel12: { rpm: 210, pellets: 8, damage: 21, spread: 0.068, recoil: 1.95, handling: 58, reload: 2.6 }
};

/** Rounds: against flesh, plates, shields and the shells of Wardens. */
export const AMMO_SPECS: Record<AmmoId, { short: string; damage: number; penPower: number; shield: number; shell: number; color: number }> = {
  hp_flesh: { short: 'SOFT', damage: 1.32, penPower: 16, shield: 0.85, shell: 0.65, color: 0xffc864 },
  fmj: { short: 'BALL', damage: 1, penPower: 29, shield: 1, shell: 1, color: 0xffe49c },
  ap_m: { short: 'HARD', damage: 0.88, penPower: 52, shield: 1.05, shell: 1.35, color: 0xf97316 },
  emp_ion: { short: 'SPARK', damage: 0.76, penPower: 34, shield: 1.88, shell: 1.55, color: 0x38bdf8 }
};

const OPTICS: Record<OpticId, { zoom: number; handling: number; spread: number }> = {
  iron: { zoom: 1.25, handling: 6, spread: 0.48 },
  holo: { zoom: 1.55, handling: 2, spread: 0.34 },
  scope4x: { zoom: 3.4, handling: -8, spread: 0.16 }
};

const MUZZLES: Record<MuzzleId, { recoil: number; noise: number; quiet: boolean; handling: number }> = {
  flash: { recoil: 1, noise: 68, quiet: false, handling: 0 },
  comp: { recoil: 0.76, noise: 82, quiet: false, handling: -2 },
  suppressor: { recoil: 0.86, noise: 24, quiet: true, handling: -7 }
};

const BARRELS: Record<BarrelId, { spread: number; damage: number; handling: number; speed: number }> = {
  compact: { spread: 1.18, damage: 0.94, handling: 9, speed: 135 },
  standard: { spread: 1, damage: 1, handling: 0, speed: 165 },
  precision: { spread: 0.72, damage: 1.1, handling: -8, speed: 205 }
};

const MAGS: Record<MagId, { holds: number; reload: number; handling: number }> = {
  mag20: { holds: 20, reload: 0.84, handling: 7 },
  mag30: { holds: 30, reload: 1, handling: 0 },
  drum45: { holds: 45, reload: 1.28, handling: -10 }
};

/** What a gun does with these parts on it. */
export function computeWeaponStats(build: WeaponBuild): ComputedWeaponStats {
  const p = PLATFORMS[build.platform];
  const a = AMMO_SPECS[build.ammo];
  const o = OPTICS[build.optic];
  const m = MUZZLES[build.muzzle];
  const b = BARRELS[build.barrel];
  const g = MAGS[build.mag];
  const shotgun = build.platform === 'kestrel12';
  const spreadHip = p.spread * b.spread;
  return {
    name: GUN_NAMES[build.platform],
    rpm: p.rpm,
    fireInterval: 60 / p.rpm,
    pellets: p.pellets,
    fleshDamage: Math.round(p.damage * a.damage * b.damage),
    penPower: a.penPower,
    shieldMult: a.shield,
    arcArmorMult: a.shell,
    spreadHip,
    spreadAds: shotgun ? spreadHip * 0.72 : spreadHip * o.spread,
    recoilKick: Number((p.recoil * m.recoil).toFixed(2)),
    ergonomics: Math.max(18, Math.min(98, p.handling + o.handling + m.handling + b.handling + g.handling)),
    magCapacity: shotgun ? Math.max(6, Math.round(g.holds / 3)) : g.holds,
    reloadSec: Number((p.reload * g.reload).toFixed(2)),
    noiseRadius: m.noise,
    suppressed: m.quiet,
    adsZoom: o.zoom,
    velocity: b.speed,
    tracerColor: a.color
  };
}
