import { DeviceFormFactor } from '../controls/inputManager';

export type HudButtonId =
  | 'fire'
  | 'ads'
  | 'roll'
  | 'reload'
  | 'crouch'
  | 'med'
  | 'ammo'
  | 'truce'
  | 'mag';

export interface HudButtonSpec {
  id: HudButtonId;
  label: string;
  domId: string;
  kind: 'circle' | 'pill';
  baseSizePx: number;
}

export interface HudButtonPlacement {
  xPct: number; // 4..96 viewport width %
  yPct: number; // 10..94 viewport height %
  scale: number; // 0.65..1.75
  opacity: number; // 0.35..1.0
}

export type HudLayoutMap = Record<HudButtonId, HudButtonPlacement>;

export const HUD_BUTTON_SPECS: HudButtonSpec[] = [
  { id: 'fire', label: 'FIRE', domId: 't-btn-fire', kind: 'circle', baseSizePx: 92 },
  { id: 'ads', label: 'ADS', domId: 't-btn-ads', kind: 'circle', baseSizePx: 60 },
  { id: 'roll', label: 'ROLL', domId: 't-btn-roll', kind: 'circle', baseSizePx: 60 },
  { id: 'reload', label: 'RLD', domId: 't-btn-reload', kind: 'circle', baseSizePx: 58 },
  { id: 'crouch', label: 'CRCH', domId: 't-btn-crouch', kind: 'circle', baseSizePx: 58 },
  { id: 'med', label: 'MED [H]', domId: 't-btn-med', kind: 'pill', baseSizePx: 92 },
  { id: 'ammo', label: 'AMMO [Q]', domId: 't-btn-ammo', kind: 'pill', baseSizePx: 92 },
  { id: 'truce', label: 'TRUCE [G]', domId: 't-btn-truce', kind: 'pill', baseSizePx: 92 },
  { id: 'mag', label: 'MAG CHK', domId: 't-btn-mag', kind: 'pill', baseSizePx: 92 }
];

export type HudPresetId = 'default' | 'claw4' | 'big';

function storageKey(ff: DeviceFormFactor): string {
  return `sz_hud_layout_v1_${ff}`;
}

export function getPresetHudLayout(ff: DeviceFormFactor, preset: HudPresetId = 'default'): HudLayoutMap {
  const isCover = ff === 'fold-cover';

  if (preset === 'claw4') {
    // 4-Finger Fold 7 Claw: Top-left index FIRE, Top-right index ADS, Bottom-right thumb agility
    return {
      fire: { xPct: isCover ? 16 : 12, yPct: 26, scale: 1.12, opacity: 0.9 },
      ads: { xPct: isCover ? 84 : 88, yPct: 26, scale: 1.08, opacity: 0.9 },
      roll: { xPct: isCover ? 82 : 86, yPct: 80, scale: 1.05, opacity: 0.9 },
      reload: { xPct: isCover ? 68 : 75, yPct: 74, scale: 0.98, opacity: 0.88 },
      crouch: { xPct: isCover ? 82 : 86, yPct: 64, scale: 0.96, opacity: 0.88 },
      med: { xPct: isCover ? 16 : 11, yPct: 43, scale: 0.95, opacity: 0.88 },
      ammo: { xPct: isCover ? 16 : 11, yPct: 51, scale: 0.95, opacity: 0.88 },
      truce: { xPct: isCover ? 16 : 11, yPct: 59, scale: 0.95, opacity: 0.88 },
      mag: { xPct: isCover ? 16 : 11, yPct: 67, scale: 0.95, opacity: 0.88 }
    };
  }

  if (preset === 'big') {
    return {
      fire: { xPct: isCover ? 82 : 86, yPct: 79, scale: 1.28, opacity: 0.92 },
      ads: { xPct: isCover ? 62 : 71, yPct: 67, scale: 1.24, opacity: 0.92 },
      roll: { xPct: isCover ? 62 : 71, yPct: 85, scale: 1.24, opacity: 0.92 },
      reload: { xPct: isCover ? 77 : 82, yPct: 57, scale: 1.18, opacity: 0.9 },
      crouch: { xPct: isCover ? 90 : 92, yPct: 60, scale: 1.15, opacity: 0.9 },
      med: { xPct: isCover ? 15 : 10, yPct: 24, scale: 1.18, opacity: 0.92 },
      ammo: { xPct: isCover ? 15 : 10, yPct: 33, scale: 1.18, opacity: 0.92 },
      truce: { xPct: isCover ? 15 : 10, yPct: 42, scale: 1.18, opacity: 0.92 },
      mag: { xPct: isCover ? 15 : 10, yPct: 51, scale: 1.18, opacity: 0.92 }
    };
  }

  // Default Fold 7 Dual-Thumb Ergonomic Arc
  return {
    fire: { xPct: isCover ? 83 : 87, yPct: 80, scale: 1.04, opacity: 0.92 },
    ads: { xPct: isCover ? 65 : 74, yPct: 69, scale: 1.0, opacity: 0.9 },
    roll: { xPct: isCover ? 65 : 74, yPct: 85, scale: 1.0, opacity: 0.9 },
    reload: { xPct: isCover ? 78 : 83, yPct: 60, scale: 0.96, opacity: 0.88 },
    crouch: { xPct: isCover ? 90 : 92, yPct: 63, scale: 0.94, opacity: 0.88 },
    med: { xPct: isCover ? 14 : 9, yPct: 24, scale: 1.0, opacity: 0.9 },
    ammo: { xPct: isCover ? 14 : 9, yPct: 32, scale: 1.0, opacity: 0.9 },
    truce: { xPct: isCover ? 14 : 9, yPct: 40, scale: 1.0, opacity: 0.9 },
    mag: { xPct: isCover ? 14 : 9, yPct: 48, scale: 1.0, opacity: 0.9 }
  };
}

export function clampPlacement(p: HudButtonPlacement): HudButtonPlacement {
  return {
    xPct: Math.round(Math.max(4, Math.min(96, p.xPct)) * 10) / 10,
    yPct: Math.round(Math.max(10, Math.min(94, p.yPct)) * 10) / 10,
    scale: Math.round(Math.max(0.65, Math.min(1.75, p.scale)) * 100) / 100,
    opacity: Math.round(Math.max(0.35, Math.min(1.0, p.opacity)) * 100) / 100
  };
}

export function loadHudLayout(ff: DeviceFormFactor): HudLayoutMap {
  const defaults = getPresetHudLayout(ff, 'default');
  try {
    const raw = window.localStorage.getItem(storageKey(ff));
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<Record<HudButtonId, Partial<HudButtonPlacement>>>;
    const merged = { ...defaults };
    for (const spec of HUD_BUTTON_SPECS) {
      const saved = parsed[spec.id];
      if (saved && typeof saved.xPct === 'number' && typeof saved.yPct === 'number') {
        merged[spec.id] = clampPlacement({
          xPct: saved.xPct,
          yPct: saved.yPct,
          scale: typeof saved.scale === 'number' ? saved.scale : defaults[spec.id].scale,
          opacity: typeof saved.opacity === 'number' ? saved.opacity : defaults[spec.id].opacity
        });
      }
    }
    return merged;
  } catch {
    return defaults;
  }
}

export function saveHudLayout(ff: DeviceFormFactor, layout: HudLayoutMap): void {
  try {
    window.localStorage.setItem(storageKey(ff), JSON.stringify(layout));
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function applyButtonPlacementToElement(el: HTMLElement, spec: HudButtonSpec, p: HudButtonPlacement): void {
  el.style.left = `${p.xPct}%`;
  el.style.top = `${p.yPct}%`;
  el.style.transform = `translate(-50%, -50%) scale(${p.scale})`;
  el.style.opacity = `${p.opacity}`;
  if (spec.kind === 'circle') {
    el.style.width = `${spec.baseSizePx}px`;
    el.style.height = `${spec.baseSizePx}px`;
  }
}
