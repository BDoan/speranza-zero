import {
  AmmoId,
  BarrelId,
  BodyHealthState,
  BodyZone,
  ComputedWeaponStats,
  MagId,
  MuzzleId,
  OpticId,
  ShieldState,
  WeaponBuild,
  WeaponPlatformId,
  ZONE_MAX_HP
} from '../types/game';

export const PLATFORMS: Record<
  WeaponPlatformId,
  { name: string; caliber: string; rpm: number; pellets: number; baseDmg: number; spread: number; recoil: number; ergo: number; reload: number; weight: number }
> = {
  carbine74: {
    name: 'CARBINE-74M',
    caliber: '5.45×39',
    rpm: 620,
    pellets: 1,
    baseDmg: 48,
    spread: 0.018,
    recoil: 1.0,
    ergo: 66,
    reload: 2.1,
    weight: 1.0
  },
  vesper9: {
    name: 'VESPER-9 SMG',
    caliber: '9×19 PAR',
    rpm: 860,
    pellets: 1,
    baseDmg: 35,
    spread: 0.025,
    recoil: 0.78,
    ergo: 82,
    reload: 1.65,
    weight: 0.72
  },
  ferro308: {
    name: 'FERRO-308 DMR',
    caliber: '7.62×51',
    rpm: 310,
    pellets: 1,
    baseDmg: 76,
    spread: 0.009,
    recoil: 1.48,
    ergo: 52,
    reload: 2.45,
    weight: 1.38
  },
  kestrel12: {
    name: 'KESTREL-12 SHOTGUN',
    caliber: '12 GAUGE',
    rpm: 210,
    pellets: 8,
    baseDmg: 21,
    spread: 0.068,
    recoil: 1.95,
    ergo: 58,
    reload: 2.6,
    weight: 1.6
  }
};

export const AMMO_SPECS: Record<
  AmmoId,
  { label: string; short: string; dmgMult: number; penPower: number; shieldMult: number; arcMult: number; color: number; desc: string }
> = {
  hp_flesh: {
    label: 'Hollow-Point Flesh',
    short: 'HP',
    dmgMult: 1.32,
    penPower: 16,
    shieldMult: 0.85,
    arcMult: 0.65,
    color: 0xffc864,
    desc: 'Brutal unarmored flesh & exposed core damage; bounces off Class 4+ plates.'
  },
  fmj: {
    label: 'Standard FMJ',
    short: 'FMJ',
    dmgMult: 1.0,
    penPower: 29,
    shieldMult: 1.0,
    arcMult: 1.0,
    color: 0xffe49c,
    desc: 'Balanced velocity and penetration across Raider plates and light ARCs.'
  },
  ap_m: {
    label: 'Armor-Piercing M',
    short: 'AP-M',
    dmgMult: 0.88,
    penPower: 52,
    shieldMult: 1.05,
    arcMult: 1.35,
    color: 0xf97316,
    desc: 'Tungsten penetrator slicing Class 4–5 plates & armored ARC ceramic.'
  },
  emp_ion: {
    label: 'EMP Ion-Core',
    short: 'EMP',
    dmgMult: 0.76,
    penPower: 34,
    shieldMult: 1.88,
    arcMult: 1.55,
    color: 0x38bdf8,
    desc: 'Overloads Raider shields (1.9×) and micro-staggers ARC machines.'
  }
};

export const OPTICS: Record<OpticId, { label: string; zoom: number; ergoDelta: number; adsSpreadMult: number }> = {
  iron: { label: 'Iron Sights', zoom: 1.25, ergoDelta: 6, adsSpreadMult: 0.48 },
  holo: { label: 'Reflex Holo', zoom: 1.55, ergoDelta: 2, adsSpreadMult: 0.34 },
  scope4x: { label: 'Valday 4× Scope', zoom: 3.4, ergoDelta: -8, adsSpreadMult: 0.16 }
};

export const MUZZLES: Record<MuzzleId, { label: string; recoilMult: number; noiseRadius: number; suppressed: boolean; ergoDelta: number }> = {
  flash: { label: 'Flash Hider', recoilMult: 1.0, noiseRadius: 68, suppressed: false, ergoDelta: 0 },
  comp: { label: 'Tactical Brake', recoilMult: 0.76, noiseRadius: 82, suppressed: false, ergoDelta: -2 },
  suppressor: { label: 'Titan Suppressor', recoilMult: 0.86, noiseRadius: 24, suppressed: true, ergoDelta: -7 }
};

export const BARRELS: Record<BarrelId, { label: string; spreadMult: number; dmgMult: number; ergoDelta: number; vel: number }> = {
  compact: { label: 'CQB Short', spreadMult: 1.18, dmgMult: 0.94, ergoDelta: 9, vel: 135 },
  standard: { label: 'Standard', spreadMult: 1.0, dmgMult: 1.0, ergoDelta: 0, vel: 165 },
  precision: { label: 'Long Fluted', spreadMult: 0.72, dmgMult: 1.1, ergoDelta: -8, vel: 205 }
};

export const MAGS: Record<MagId, { label: string; cap: number; reloadMult: number; ergoDelta: number }> = {
  mag20: { label: '20-Rd Fast', cap: 20, reloadMult: 0.84, ergoDelta: 7 },
  mag30: { label: '30-Rd Tactical', cap: 30, reloadMult: 1.0, ergoDelta: 0 },
  drum45: { label: '45-Rd Drum', cap: 45, reloadMult: 1.28, ergoDelta: -10 }
};

export function computeWeaponStats(build: WeaponBuild): ComputedWeaponStats {
  const p = PLATFORMS[build.platform];
  const a = AMMO_SPECS[build.ammo];
  const o = OPTICS[build.optic];
  const m = MUZZLES[build.muzzle];
  const b = BARRELS[build.barrel];
  const g = MAGS[build.mag];

  const spreadHip = p.spread * b.spreadMult;
  const magCap = build.platform === 'kestrel12' ? Math.max(6, Math.round(g.cap / 3)) : g.cap;
  return {
    name: p.name,
    caliber: p.caliber,
    rpm: p.rpm,
    fireInterval: 60 / p.rpm,
    pellets: p.pellets,
    fleshDamage: Math.round(p.baseDmg * a.dmgMult * b.dmgMult),
    penPower: a.penPower,
    shieldMult: a.shieldMult,
    arcArmorMult: a.arcMult,
    spreadHip,
    spreadAds: build.platform === 'kestrel12' ? spreadHip * 0.72 : spreadHip * o.adsSpreadMult,
    recoilKick: Number((p.recoil * m.recoilMult).toFixed(2)),
    ergonomics: Math.max(18, Math.min(98, p.ergo + o.ergoDelta + m.ergoDelta + b.ergoDelta + g.ergoDelta)),
    magCapacity: magCap,
    reloadSec: Number((p.reload * g.reloadMult).toFixed(2)),
    noiseRadius: m.noiseRadius,
    suppressed: m.suppressed,
    adsZoom: o.zoom,
    velocity: b.vel,
    tracerColor: a.color
  };
}

export function createFreshBodyHealth(): BodyHealthState {
  return {
    zones: { ...ZONE_MAX_HP },
    maxZones: { ...ZONE_MAX_HP },
    lightBleed: false,
    heavyBleed: false,
    fractureLeg: false,
    fractureArm: false
  };
}

export function createFreshShield(tier: 1 | 2 | 3): ShieldState {
  const max = tier === 1 ? 60 : tier === 2 ? 90 : 125;
  return { current: max, max, tier, timeSinceHit: 99 };
}

export function getTotalBodyHp(h: BodyHealthState): number {
  return Object.values(h.zones).reduce((a, b) => a + b, 0);
}

export function getTotalMaxBodyHp(h: BodyHealthState): number {
  return Object.values(h.maxZones).reduce((a, b) => a + b, 0);
}

export interface IncomingHitResult {
  absorbedByShield: boolean;
  penetratedArmor: boolean;
  zone: BodyZone;
  hpDamage: number;
  killed: boolean;
  causedStatus?: string;
}

export function applyIncomingRaiderHit(
  shield: ShieldState,
  health: BodyHealthState,
  armorClass: number,
  rawDamage: number,
  penPower: number,
  shieldMult: number
): IncomingHitResult {
  shield.timeSinceHit = 0;

  // Pick localized zone weighted realistically (center mass highest)
  const roll = Math.random();
  const zone: BodyZone =
    roll < 0.09
      ? 'head'
      : roll < 0.44
        ? 'thorax'
        : roll < 0.62
          ? 'stomach'
          : roll < 0.72
            ? 'leftArm'
            : roll < 0.82
              ? 'rightArm'
              : roll < 0.91
                ? 'leftLeg'
                : 'rightLeg';

  // ARC Shield rule: if Shield > 0, absorbs hit and prevents instant 1-tap death
  if (shield.current > 0) {
    const shieldDmg = rawDamage * shieldMult;
    shield.current = Math.max(0, shield.current - shieldDmg);
    return {
      absorbedByShield: true,
      penetratedArmor: false,
      zone,
      hpDamage: 0,
      killed: false
    };
  }

  // Armor check on protected zones (head/thorax/stomach)
  const protectedZone = zone === 'head' || zone === 'thorax' || zone === 'stomach';
  const armorThreshold = armorClass * 10;
  let penetratedArmor = true;
  let finalDamage = rawDamage;

  if (protectedZone && penPower < armorThreshold) {
    penetratedArmor = false;
    const ratio = Math.max(0.22, penPower / armorThreshold);
    finalDamage = Math.round(rawDamage * ratio * 0.65);
  }

  // Apply to zone + Tarkov blacked-limb overflow
  const prev = health.zones[zone];
  health.zones[zone] = Math.max(0, prev - finalDamage);
  const overflow = Math.max(0, finalDamage - prev);
  if (overflow > 0 && zone !== 'head' && zone !== 'thorax') {
    const spread = overflow * 0.45 / 5;
    (['thorax', 'stomach', 'leftArm', 'rightArm', 'leftLeg'] as BodyZone[]).forEach((z) => {
      if (health.zones[z] > 0) health.zones[z] = Math.max(0, health.zones[z] - spread);
    });
  }

  // Trauma afflictions
  let causedStatus: string | undefined;
  if (penetratedArmor && finalDamage >= 22) {
    const sRoll = Math.random();
    if (sRoll < 0.24 && !health.heavyBleed) {
      health.heavyBleed = true;
      causedStatus = 'HEAVY BLEED';
    } else if (sRoll < 0.52 && !health.lightBleed) {
      health.lightBleed = true;
      causedStatus = 'LIGHT BLEED';
    }
  }
  if ((zone === 'leftLeg' || zone === 'rightLeg') && finalDamage >= 18 && Math.random() < 0.42) {
    health.fractureLeg = true;
    causedStatus = 'LEG FRACTURE';
  }
  if ((zone === 'leftArm' || zone === 'rightArm') && finalDamage >= 18 && Math.random() < 0.35) {
    health.fractureArm = true;
    causedStatus = 'ARM FRACTURE';
  }

  const killed = health.zones.head <= 0 || health.zones.thorax <= 0 || getTotalBodyHp(health) <= 0;
  return {
    absorbedByShield: false,
    penetratedArmor,
    zone,
    hpDamage: Math.round(finalDamage),
    killed,
    causedStatus
  };
}
