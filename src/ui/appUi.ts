import { User } from 'firebase/auth';
import {
  AMMO_SPECS,
  BARRELS,
  computeWeaponStats,
  getTotalBodyHp,
  getTotalMaxBodyHp,
  MAGS,
  MUZZLES,
  OPTICS,
  PLATFORMS
} from '../combat/ballistics';
import { detectFormFactor } from '../controls/inputManager';
import { HudTelemetry, SperanzaEngine } from '../engine/raidEngine';
import { LootContainer } from '../world/damOverlook';
import {
  autoSortGrid,
  canPlaceAt,
  findFreePlacement,
  getItemDims,
  normalizeGridItems,
  POUCH_COLS,
  POUCH_ROWS,
  STASH_COLS,
  STASH_ROWS
} from '../systems/stashGrid';
import {
  CONTRACTS,
  CRAFT_RECIPES,
  getContractState,
  getTraderSellPrice,
  incrementContractMetric,
  TRADERS
} from '../systems/hideoutData';
import {
  applyButtonPlacementToElement,
  clampPlacement,
  getPresetHudLayout,
  HUD_BUTTON_SPECS,
  HudButtonId,
  HudLayoutMap,
  HudPresetId,
  loadHudLayout,
  saveHudLayout
} from '../systems/hudLayout';
import {
  AmmoId,
  BarrelId,
  BodyHealthState,
  CommsCommand,
  LootItem,
  MagId,
  MuzzleId,
  OpticId,
  RaiderProfileData,
  RaidLogEntry,
  RaidMode,
  RaidResultSummary,
  TraderId,
  WeaponPlatformId,
  WeatherCondition
} from '../types/game';

export interface UiActions {
  onDeploy: (mode: RaidMode, weather: WeatherCondition) => void;
  onProfileChanged: (profile: RaiderProfileData) => void;
  onSaveToCloud: () => Promise<void>;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onReturnToHideoutAfterRaid: (saveCloud: boolean) => Promise<void>;
}

type HideoutTab = 'deploy' | 'gunsmith' | 'stash' | 'traders' | 'workbench' | 'controls';

function zoneColor(hp: number, max: number): string {
  if (hp <= 0) return '#3b1514';
  const r = hp / Math.max(1, max);
  if (r > 0.7) return '#6c8c5e';
  if (r > 0.35) return '#d99b38';
  return '#d6453d';
}

function renderBodyDollSvg(h: BodyHealthState): string {
  return `
    <svg class="body-doll" viewBox="0 0 60 80" aria-label="7-Zone Body Health">
      <circle cx="30" cy="11" r="8" fill="${zoneColor(h.zones.head, h.maxZones.head)}" stroke="#ece6da" stroke-width="1.2"/>
      <rect x="20" y="21" width="20" height="17" rx="3" fill="${zoneColor(h.zones.thorax, h.maxZones.thorax)}" stroke="#ece6da" stroke-width="1.2"/>
      <rect x="21" y="39" width="18" height="12" rx="2" fill="${zoneColor(h.zones.stomach, h.maxZones.stomach)}" stroke="#ece6da" stroke-width="1.2"/>
      <rect x="9" y="22" width="9" height="26" rx="3" fill="${zoneColor(h.zones.leftArm, h.maxZones.leftArm)}" stroke="#ece6da" stroke-width="1.1"/>
      <rect x="42" y="22" width="9" height="26" rx="3" fill="${zoneColor(h.zones.rightArm, h.maxZones.rightArm)}" stroke="#ece6da" stroke-width="1.1"/>
      <rect x="19" y="53" width="9" height="24" rx="3" fill="${zoneColor(h.zones.leftLeg, h.maxZones.leftLeg)}" stroke="#ece6da" stroke-width="1.1"/>
      <rect x="32" y="53" width="9" height="24" rx="3" fill="${zoneColor(h.zones.rightLeg, h.maxZones.rightLeg)}" stroke="#ece6da" stroke-width="1.1"/>
    </svg>
  `;
}

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function headingCardinal(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}

export class SperanzaUiController {
  private root: HTMLElement;
  private engine: SperanzaEngine;
  private actions: UiActions;

  private profile: RaiderProfileData;
  private user: User | null = null;
  private logs: RaidLogEntry[] = [];
  private activeTab: HideoutTab = 'deploy';
  private activeTrader: TraderId = 'shani';
  private selectedStashItemId: string | null = null;
  private selectedStashZone: 'stash' | 'pouch' = 'stash';
  private selectedMode: RaidMode = 'pvpve';
  private selectedWeather: WeatherCondition = 'clear';
  private viewMode: 'hideout' | 'raid' | 'debrief' = 'hideout';
  private cloudMessage: string | null = null;
  private popupFallbackUrl: string | null = null;
  private showTouchControlsOverride: boolean | null = null;

  // Movable & Resizable HUD Layout Editor state (saved separately per Fold 7 form factor!)
  private hudFormFactor = detectFormFactor();
  private hudLayout: HudLayoutMap = loadHudLayout(this.hudFormFactor);
  private hudEditOpen = false;
  private selectedHudBtn: HudButtonId = 'fire';

  private openContainer: LootContainer | null = null;
  private raidBagOpen = false;
  private commsOpen = false;
  private modalOpenedAt = 0;
  private raidSummary: RaidResultSummary | null = null;
  private completedContractsLastRaid: string[] = [];
  private lastHud: HudTelemetry | null = null;

  private raidHudMounted = false;
  private hudEls: Record<string, HTMLElement | null> = {};
  private toastTimeout: number | null = null;
  private hitTimeout: number | null = null;
  private dmgTimeout: number | null = null;

  constructor(root: HTMLElement, engine: SperanzaEngine, initialProfile: RaiderProfileData, actions: UiActions) {
    this.root = root;
    this.engine = engine;
    this.profile = initialProfile;
    this.profile.stash = normalizeGridItems(this.profile.stash, STASH_COLS, STASH_ROWS);
    this.profile.securePouch = normalizeGridItems(this.profile.securePouch, POUCH_COLS, POUCH_ROWS);
    this.actions = actions;

    // Tab key opens mid-raid Tactical Bag & 2×2 Secure Pouch; Escape closes any open raid modal!
    window.addEventListener('keydown', (e) => {
      if (this.viewMode === 'raid' && !this.hudEditOpen && e.code === 'Tab') {
        e.preventDefault();
        this.toggleRaidBagModal();
      } else if (
        this.viewMode === 'raid' &&
        !this.hudEditOpen &&
        e.code === 'Escape' &&
        (this.openContainer || this.raidBagOpen || this.commsOpen)
      ) {
        e.preventDefault();
        this.closeAllRaidModals();
      }
    });

    // Automatically switch saved HUD layout when Galaxy Z Fold 7 folds or unfolds!
    window.addEventListener('resize', () => {
      const nextFf = detectFormFactor();
      if (nextFf !== this.hudFormFactor) {
        this.hudFormFactor = nextFf;
        this.hudLayout = loadHudLayout(nextFf);
        if (this.viewMode === 'raid' && this.raidHudMounted) {
          this.applyHudLayoutToDom();
        }
        if (this.hudEditOpen) {
          this.renderHudEditorOverlay();
        }
      }
    });

    this.render();
  }

  public setProfile(p: RaiderProfileData): void {
    p.stash = normalizeGridItems(p.stash, STASH_COLS, STASH_ROWS);
    p.securePouch = normalizeGridItems(p.securePouch, POUCH_COLS, POUCH_ROWS);
    this.profile = p;
    if (this.viewMode === 'hideout') {
      this.engine.updateShowcaseWeapon(p.loadout.weapon);
      this.render();
    }
  }

  public setAuthState(user: User | null, msg?: string | null, fallbackUrl?: string | null): void {
    this.user = user;
    if (msg !== undefined) this.cloudMessage = msg;
    if (fallbackUrl !== undefined) this.popupFallbackUrl = fallbackUrl;
    if (this.viewMode !== 'raid') this.render();
  }

  public setRaidLogs(logs: RaidLogEntry[]): void {
    this.logs = logs;
    if (this.viewMode === 'hideout' && this.activeTab === 'deploy') this.render();
  }

  public showRaidHud(): void {
    this.viewMode = 'raid';
    this.openContainer = null;
    this.raidBagOpen = false;
    this.commsOpen = false;
    this.hudEditOpen = false;
    this.raidHudMounted = false;
    this.render();
  }

  public showHideout(): void {
    this.viewMode = 'hideout';
    this.openContainer = null;
    this.raidBagOpen = false;
    this.commsOpen = false;
    this.hudEditOpen = false;
    this.raidSummary = null;
    this.raidHudMounted = false;
    this.engine.enterHideoutMode(this.profile.loadout.weapon);
    this.render();
  }

  public showDebrief(summary: RaidResultSummary, newlyCompletedContracts: string[] = []): void {
    this.viewMode = 'debrief';
    this.raidSummary = summary;
    this.completedContractsLastRaid = newlyCompletedContracts;
    this.openContainer = null;
    this.raidBagOpen = false;
    this.commsOpen = false;
    this.hudEditOpen = false;
    this.raidHudMounted = false;
    this.render();
  }

  private closeAllRaidModals(): void {
    this.openContainer = null;
    this.raidBagOpen = false;
    this.commsOpen = false;
    this.renderRaidOverlayModal();
    if (this.viewMode === 'raid' && !this.hudEditOpen) {
      this.engine.input.setActive(true);
    }
  }

  public openLootSheet(container: LootContainer): void {
    this.openContainer = container;
    this.raidBagOpen = false;
    this.commsOpen = false;
    this.modalOpenedAt = performance.now();
    this.engine.input.setActive(false);
    this.renderRaidOverlayModal();
  }

  public toggleRaidBagModal(): void {
    if (this.viewMode !== 'raid') return;
    if (this.raidBagOpen) {
      this.closeAllRaidModals();
      return;
    }
    this.raidBagOpen = true;
    this.openContainer = null;
    this.commsOpen = false;
    this.modalOpenedAt = performance.now();
    this.engine.input.setActive(false);
    this.renderRaidOverlayModal();
  }

  public toggleCommsWheel(): void {
    if (this.viewMode !== 'raid') return;
    if (this.commsOpen) {
      this.closeAllRaidModals();
      return;
    }
    this.commsOpen = true;
    this.openContainer = null;
    this.raidBagOpen = false;
    this.modalOpenedAt = performance.now();
    this.engine.input.setActive(false);
    this.renderRaidOverlayModal();
  }

  public showToast(msg: string): void {
    const el = this.hudEls.toast;
    if (!el) return;
    el.textContent = msg;
    el.style.display = 'block';
    if (this.toastTimeout) window.clearTimeout(this.toastTimeout);
    this.toastTimeout = window.setTimeout(() => {
      if (this.hudEls.toast) this.hudEls.toast.style.display = 'none';
    }, 3200);
  }

  public flashHitMarker(kind: 'normal' | 'crit' | 'shield'): void {
    const el = this.hudEls.hitmarker;
    if (!el) return;
    el.className = `hitmarker show ${kind === 'crit' ? 'crit' : kind === 'shield' ? 'shield' : ''}`;
    if (this.hitTimeout) window.clearTimeout(this.hitTimeout);
    this.hitTimeout = window.setTimeout(() => {
      if (this.hudEls.hitmarker) this.hudEls.hitmarker.className = 'hitmarker';
    }, 115);
  }

  public flashDamage(color: string): void {
    const el = this.hudEls.damageVignette;
    if (!el) return;
    el.style.background = `radial-gradient(circle, transparent 42%, ${color} 100%)`;
    el.style.opacity = '1';
    if (this.dmgTimeout) window.clearTimeout(this.dmgTimeout);
    this.dmgTimeout = window.setTimeout(() => {
      if (this.hudEls.damageVignette) this.hudEls.damageVignette.style.opacity = '0';
    }, 180);
  }

  public updateRaidHud(hud: HudTelemetry): void {
    this.lastHud = hud;
    if (this.viewMode !== 'raid' || !this.raidHudMounted) return;

    if (this.hudEls.compass) {
      this.hudEls.compass.textContent = `${String(hud.compassDeg).padStart(3, '0')}° ${headingCardinal(hud.compassDeg)}`;
    }
    if (this.hudEls.extractBearings) {
      this.hudEls.extractBearings.textContent = hud.extractionsInfo
        .map((ex) => `${ex.shortName} ${ex.distM}m ${ex.cardinal}`)
        .join(' · ');
    }
    if (this.hudEls.timer) {
      this.hudEls.timer.textContent = formatClock(hud.timeRemainingSec);
      this.hudEls.timer.className = `raid-timer ${hud.timeRemainingSec < 90 ? 'urgent' : ''}`;
    }
    if (this.hudEls.kills) {
      this.hudEls.kills.textContent = `ARC ${hud.arcKills} · RIVAL ${hud.rivalKills}`;
    }
    if (this.hudEls.fps) {
      this.hudEls.fps.textContent = `${hud.fps} FPS`;
    }

    // Weather / Shelter Pill & Frostbite Vignette
    if (this.hudEls.weatherPill) {
      if (hud.weather === 'cold_snap') {
        this.hudEls.weatherPill.style.display = 'inline-block';
        if (hud.sheltered) {
          this.hudEls.weatherPill.className = 'weather-pill warm';
          this.hudEls.weatherPill.textContent = `SHELTERED (WARMING) · FROST ${hud.frostbite}%`;
        } else {
          this.hudEls.weatherPill.className = 'weather-pill cold';
          this.hudEls.weatherPill.textContent = `COLD SNAP · FROSTBITE ${hud.frostbite}%${hud.frostbite >= 75 ? ' (CRITICAL!)' : ''}`;
        }
      } else if (hud.weather === 'hurricane') {
        this.hudEls.weatherPill.style.display = 'inline-block';
        this.hudEls.weatherPill.className = hud.sheltered ? 'weather-pill warm' : 'weather-pill storm';
        this.hudEls.weatherPill.textContent = hud.sheltered
          ? `SHELTERED — STORM BLOCKED`
          : hud.windGust > 0.72
            ? `HURRICANE PEAK GUST — SHIELD DEBRIS!`
            : `SHROUDED SKY HURRICANE (+50% LOOT)`;
      } else {
        this.hudEls.weatherPill.style.display = 'none';
      }
    }
    if (this.hudEls.frostVignette) {
      this.hudEls.frostVignette.style.opacity =
        hud.weather === 'cold_snap' ? `${Math.min(0.95, hud.frostbite / 100)}` : '0';
    }

    // Live Apex Boss Bar (ARC Bastion / ARC Leaper within 56m!)
    if (this.hudEls.bossBar) {
      if (hud.activeBoss) {
        const b = hud.activeBoss;
        const hpPct = Math.round((b.hp / Math.max(1, b.maxHp)) * 100);
        const shPct = Math.round((b.shield / Math.max(1, b.maxShield)) * 100);
        this.hudEls.bossBar.style.display = 'flex';
        this.hudEls.bossBar.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;font-family:var(--font-display);font-size:11px;font-weight:700;letter-spacing:0.06em;">
            <span style="color:#ff7b54;">${b.name}</span>
            <span style="font-family:var(--font-mono);font-size:10px;color:var(--accent-amber);">
              ${b.turretsLeft !== undefined ? `TURRETS ${b.turretsLeft}/2 · ` : ''}${b.hp}/${b.maxHp} HP
            </span>
          </div>
          ${b.maxShield > 0 && b.shield > 0 ? `<div class="stat-track" style="height:4px;"><div class="stat-fill shield" style="width:${shPct}%"></div></div>` : ''}
          <div class="stat-track" style="height:6px;"><div class="stat-fill" style="width:${hpPct}%;background:var(--accent-crimson);"></div></div>
        `;
      } else {
        this.hudEls.bossBar.style.display = 'none';
      }
    }

    if (this.hudEls.doll) {
      this.hudEls.doll.innerHTML = renderBodyDollSvg(hud.health);
    }
    if (this.hudEls.shieldFill) {
      this.hudEls.shieldFill.style.width = `${Math.round((hud.shield.current / Math.max(1, hud.shield.max)) * 100)}%`;
    }
    if (this.hudEls.shieldVal) {
      this.hudEls.shieldVal.textContent = `${Math.round(hud.shield.current)}/${hud.shield.max}`;
    }
    const bodyHp = Math.round(getTotalBodyHp(hud.health));
    const bodyMax = getTotalMaxBodyHp(hud.health);
    if (this.hudEls.hpFill) {
      this.hudEls.hpFill.style.width = `${Math.round((bodyHp / Math.max(1, bodyMax)) * 100)}%`;
    }
    if (this.hudEls.hpVal) {
      this.hudEls.hpVal.textContent = `${bodyHp}/${bodyMax}`;
    }
    if (this.hudEls.staminaFill) {
      this.hudEls.staminaFill.style.width = `${hud.stamina}%`;
    }
    if (this.hudEls.statusPills) {
      const pills: string[] = [];
      if (hud.health.heavyBleed) pills.push(`<span class="status-pill bleed">HEAVY BLEED</span>`);
      if (hud.health.lightBleed) pills.push(`<span class="status-pill bleed">BLEED</span>`);
      if (hud.health.fractureLeg) pills.push(`<span class="status-pill fracture">LEG FRACTURE</span>`);
      if (hud.health.fractureArm) pills.push(`<span class="status-pill fracture">ARM FRACTURE</span>`);
      this.hudEls.statusPills.innerHTML = pills.join('');
    }
    if (this.hudEls.ammoNum) {
      this.hudEls.ammoNum.textContent = hud.reloading ? 'RLD' : `${hud.magAmmo}`;
    }
    if (this.hudEls.ammoMeta) {
      this.hudEls.ammoMeta.textContent = `/${hud.reserveAmmo} · ${AMMO_SPECS[hud.ammoId].short}${hud.suppressed ? ' · SUP' : ''}`;
    }
    if (this.hudEls.bagCount) {
      const totalVal =
        hud.raidBackpack.reduce((s, i) => s + i.value, 0) +
        hud.securePouch.reduce((s, i) => s + i.value, 0);
      this.hudEls.bagCount.textContent = `BAG ${hud.raidBackpack.length} · PCH ${hud.securePouch.length} (${totalVal.toLocaleString()} CR)`;
    }

    if (this.hudEls.hipReticle && this.hudEls.holoReticle && this.hudEls.scopeOverlay) {
      const show4x = hud.adsActive && hud.opticId === 'scope4x';
      const showHolo = hud.adsActive && hud.opticId === 'holo';
      this.hudEls.scopeOverlay.style.display = show4x ? 'grid' : 'none';
      this.hudEls.holoReticle.style.display = showHolo ? 'grid' : 'none';
      this.hudEls.hipReticle.style.display = !show4x && !showHolo ? 'block' : 'none';
    }

    if (this.hudEls.extractBar) {
      if (hud.extractActiveName) {
        this.hudEls.extractBar.style.display = 'block';
        this.hudEls.extractBar.innerHTML = `
          <div style="font-family:var(--font-display);font-weight:700;font-size:12px;color:var(--accent-orange);margin-bottom:4px;">
            ASCENDER INBOUND — ${hud.extractActiveName} (${Math.ceil((1 - hud.extractProgress) * 12)}s)
          </div>
          <div class="stat-track"><div class="stat-fill" style="width:${Math.round(hud.extractProgress * 100)}%"></div></div>
        `;
      } else if (hud.channelingLabel) {
        this.hudEls.extractBar.style.display = 'block';
        this.hudEls.extractBar.innerHTML = `
          <div style="font-family:var(--font-mono);font-size:11px;color:var(--accent-amber);margin-bottom:4px;">
            ${hud.channelingLabel}...
          </div>
          <div class="stat-track"><div class="stat-fill amber" style="width:${Math.round(hud.channelingProgress * 100)}%"></div></div>
        `;
      } else {
        this.hudEls.extractBar.style.display = 'none';
      }
    }

    if (this.hudEls.interactBtn) {
      if (hud.nearbyPrompt) {
        const nextText = `TAP / [F] ${hud.nearbyPrompt.label}`;
        if (this.hudEls.interactBtn.style.display !== 'block') {
          this.hudEls.interactBtn.style.display = 'block';
        }
        if (this.hudEls.interactBtn.textContent !== nextText) {
          this.hudEls.interactBtn.textContent = nextText;
        }
      } else if (this.hudEls.interactBtn.style.display !== 'none') {
        this.hudEls.interactBtn.style.display = 'none';
      }
    }

    const sv = this.engine.input.stickVisual;
    if (this.hudEls.stickBase && this.hudEls.stickKnob) {
      if (sv.active) {
        this.hudEls.stickBase.style.display = 'block';
        this.hudEls.stickBase.style.left = `${sv.ox}px`;
        this.hudEls.stickBase.style.top = `${sv.oy}px`;
        this.hudEls.stickKnob.style.transform = `translate(calc(-50% + ${sv.dx}px), calc(-50% + ${sv.dy}px))`;
      } else {
        this.hudEls.stickBase.style.display = 'none';
      }
    }
  }

  private render(): void {
    if (this.viewMode === 'hideout') {
      this.renderHideout();
    } else if (this.viewMode === 'raid') {
      this.mountRaidHud();
    } else if (this.viewMode === 'debrief') {
      this.renderDebrief();
    }
  }

  private renderPhysicalGrid(
    items: LootItem[],
    cols: number,
    rows: number,
    zone: 'stash' | 'pouch'
  ): string {
    const selectedItem =
      this.selectedStashZone === zone ? items.find((i) => i.id === this.selectedStashItemId) || null : null;
    const selDims = selectedItem ? getItemDims(selectedItem) : null;

    let cellsHtml = '';
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const valid =
          selectedItem && selDims
            ? canPlaceAt(items, cols, rows, selDims.w, selDims.h, x, y, selectedItem.id)
            : false;
        cellsHtml += `<div class="tetris-cell ${valid ? 'place-valid' : ''}" data-grid-zone="${zone}" data-gx="${x}" data-gy="${y}" style="grid-column:${x + 1};grid-row:${y + 1};"></div>`;
      }
    }

    const itemsHtml = items
      .map((item) => {
        const { w, h } = getItemDims(item);
        const gx = item.gx ?? 0;
        const gy = item.gy ?? 0;
        const isSel = this.selectedStashItemId === item.id && this.selectedStashZone === zone;
        return `
          <div class="tetris-item rarity-${item.rarity} ${isSel ? 'selected' : ''}"
               data-select-item="${item.id}" data-select-zone="${zone}"
               style="grid-column:${gx + 1} / span ${w}; grid-row:${gy + 1} / span ${h};">
            <div class="tetris-item-name">${item.name}</div>
            <div class="tetris-item-val">
              <span>${w}×${h}</span>
              <span>${Math.round(item.value / 100) / 10}k</span>
            </div>
          </div>
        `;
      })
      .join('');

    return `
      <div class="tetris-board-wrap">
        <div class="tetris-grid" style="grid-template-columns: repeat(${cols}, minmax(34px, 1fr)); grid-template-rows: repeat(${rows}, 38px);">
          ${cellsHtml}
          ${itemsHtml}
        </div>
      </div>
    `;
  }

  private renderHideout(): void {
    const stats = computeWeaponStats(this.profile.loadout.weapon);
    const ff = detectFormFactor();
    const formLabel = ff === 'fold-cover' ? 'FOLD 7 COVER MODE' : ff === 'fold-unfolded' ? 'FOLD 7 UNFOLDED' : 'DESKTOP / CROSS-PLAY';
    const claimableCount = CONTRACTS.filter((c) => {
      const st = getContractState(this.profile, c.id);
      return !st.claimed && st.progress >= c.goal;
    }).length;

    const authSection = this.user
      ? `<button id="btn-sync-cloud" class="btn btn-olive btn-sm">Sync Cloud Vault</button>
         <button id="btn-signout" class="btn btn-sm" title="${this.user.email || ''}">${this.user.displayName?.split(' ')[0] || 'Raider'} · Out</button>`
      : `<button id="btn-signin" class="btn btn-sm">Sign in with Google</button>`;

    const alertHtml = this.cloudMessage
      ? `<div class="alert-banner" role="alert">
          ${this.cloudMessage}
          ${this.popupFallbackUrl ? ` <a href="${this.popupFallbackUrl}" target="_blank" rel="noopener noreferrer" style="color:var(--accent-amber);font-weight:700;text-decoration:underline;margin-left:6px;">Open in Browser to Sign In</a>` : ''}
        </div>`
      : '';

    let leftContent = '';
    if (this.activeTab === 'deploy') {
      const logsHtml =
        this.logs.length > 0
          ? this.logs
              .slice(0, 5)
              .map(
                (l) => `
              <div style="display:flex;justify-content:space-between;font-family:var(--font-mono);font-size:11px;padding:5px 0;border-bottom:1px solid var(--border-steel);">
                <span style="color:${l.outcome === 'EXTRACTED' ? 'var(--accent-olive)' : 'var(--accent-crimson)'};font-weight:600;">${l.outcome}</span>
                <span>${l.mode.toUpperCase()} · ${l.arcKills} ARC</span>
                <span>+${l.lootValue.toLocaleString()} CR</span>
              </div>`
              )
              .join('')
          : `<div style="font-size:12px;color:var(--text-muted);">No cloud raid logs yet. Deploy Topside and extract to record your first run.</div>`;

      const weatherTag =
        this.selectedWeather === 'cold_snap'
          ? ' · COLD SNAP'
          : this.selectedWeather === 'hurricane'
            ? ' · HURRICANE'
            : '';

      leftContent = `
        <div class="card-block">
          <div class="section-heading"><span>Sector 01 — Dam Overlook</span><span style="color:var(--accent-amber)">12:00 RAID</span></div>
          <p style="margin:0;font-size:12px;color:var(--text-muted);line-height:1.45;">
            Sun-bleached Italian hydroelectric ruins patrolled by ARC <strong>Ticks</strong>, rotor-breakable <strong>Wasps</strong>, incendiary <strong>Fireflies</strong>, seismic <strong>Comets</strong>, an apex <strong>Leaper</strong>, a 6-legged <strong>ARC Bastion</strong> siege walker, and 3 autonomous <strong>Rival Raiders</strong>.
          </p>
          <div class="option-grid" style="margin-top:4px;">
            <button class="opt-btn ${this.selectedMode === 'pvpve' ? 'selected' : ''}" data-mode="pvpve">
              <span class="opt-name">Standard PvPvE</span>
              <span class="opt-meta">Hostile Rivals · Comms Wheel</span>
            </button>
            <button class="opt-btn ${this.selectedMode === 'ceasefire' ? 'selected' : ''}" data-mode="ceasefire">
              <span class="opt-name">Ceasefire PvE</span>
              <span class="opt-meta">Allied Raiders · Heavy ARCs</span>
            </button>
          </div>
          <div class="section-heading" style="margin-top:6px;"><span>Topside Weather Condition</span><span style="color:var(--accent-orange);">${this.selectedWeather === 'clear' ? '1.0× LOOT' : this.selectedWeather === 'cold_snap' ? '1.35× LOOT' : '1.50× LOOT'}</span></div>
          <div class="option-grid" style="grid-template-columns:repeat(3,1fr);">
            <button class="opt-btn ${this.selectedWeather === 'clear' ? 'selected' : ''}" data-weather="clear">
              <span class="opt-name">Golden Belt</span>
              <span class="opt-meta">1.0× · Clear Sky</span>
            </button>
            <button class="opt-btn ${this.selectedWeather === 'cold_snap' ? 'selected' : ''}" data-weather="cold_snap">
              <span class="opt-name">Cold Snap</span>
              <span class="opt-meta">+35% · Frostbite</span>
            </button>
            <button class="opt-btn ${this.selectedWeather === 'hurricane' ? 'selected' : ''}" data-weather="hurricane">
              <span class="opt-name">Hurricane</span>
              <span class="opt-meta">+50% · High Wind</span>
            </button>
          </div>
          <button id="btn-toggle-insure" class="opt-btn ${this.profile.loadout.insured ? 'selected' : ''}" style="margin-top:2px;">
            <span class="opt-name">${this.profile.loadout.insured ? '✓ VITTORE GEAR INSURANCE ACTIVE' : 'Add Vittore Gear Insurance (1,500 CR)'}</span>
            <span class="opt-meta">Recovers 3,200 CR salvage payout automatically if KIA Topside</span>
          </button>
          <button id="btn-deploy" class="btn btn-primary" style="width:100%;padding:13px;font-size:15px;margin-top:4px;">
            DEPLOY TOPSIDE — ${this.selectedMode === 'ceasefire' ? 'CEASEFIRE PvE' : 'STANDARD PvPvE'}${weatherTag}
          </button>
        </div>

        <div class="card-block">
          <div class="section-heading"><span>Active Loadout Readiness</span><span>CLASS ${this.profile.loadout.armorClass} PLATE</span></div>
          <div style="font-family:var(--font-mono);font-size:12px;display:flex;flex-direction:column;gap:4px;">
            <div><strong>Weapon:</strong> ${stats.name} (${AMMO_SPECS[this.profile.loadout.weapon.ammo].short}${stats.pellets > 1 ? ` · ${stats.pellets} PELLETS` : ''})</div>
            <div><strong>Optic / Muzzle:</strong> ${OPTICS[this.profile.loadout.weapon.optic].label} · ${MUZZLES[this.profile.loadout.weapon.muzzle].label}</div>
            <div><strong>Energy Shield:</strong> Tier ${this.profile.loadout.shieldTier} (${this.profile.loadout.shieldTier === 1 ? 60 : this.profile.loadout.shieldTier === 2 ? 90 : 125} CAP)</div>
            <div><strong>Field Meds:</strong> ${this.profile.loadout.meds.shieldCell} Cells · ${this.profile.loadout.meds.tourniquet} TQ · ${this.profile.loadout.meds.splint} Splints · ${this.profile.loadout.meds.medkit} Medkits</div>
          </div>
        </div>

        <div class="card-block">
          <div class="section-heading"><span>Expedition Caravan &amp; Raid Log</span><span>${this.profile.hideout.caravanParts}/${this.profile.hideout.caravanGoal} PARTS</span></div>
          <div class="stat-track"><div class="stat-fill olive" style="width:${Math.min(100, Math.round((this.profile.hideout.caravanParts / this.profile.hideout.caravanGoal) * 100))}%"></div></div>
          <div style="margin-top:6px;">${logsHtml}</div>
        </div>
      `;
    } else if (this.activeTab === 'gunsmith') {
      const b = this.profile.loadout.weapon;
      leftContent = `
        <div class="card-block">
          <div class="section-heading"><span>Platform Chassis (4 Platforms)</span><span>${stats.caliber}</span></div>
          <div class="option-grid">
            ${(Object.keys(PLATFORMS) as WeaponPlatformId[])
              .map(
                (id) => `<button class="opt-btn ${b.platform === id ? 'selected' : ''}" data-slot="platform" data-val="${id}">
                  <span class="opt-name">${PLATFORMS[id].name}</span>
                  <span class="opt-meta">${PLATFORMS[id].pellets > 1 ? `${PLATFORMS[id].pellets}× Buck` : `${PLATFORMS[id].rpm} RPM`} · ${PLATFORMS[id].caliber}</span>
                </button>`
              )
              .join('')}
          </div>
        </div>

        <div class="card-block">
          <div class="section-heading"><span>Ammunition Type (Tarkov Ballistics)</span><span>PEN ${stats.penPower}</span></div>
          <div class="option-grid">
            ${(Object.keys(AMMO_SPECS) as AmmoId[])
              .map(
                (id) => `<button class="opt-btn ${b.ammo === id ? 'selected' : ''}" data-slot="ammo" data-val="${id}">
                  <span class="opt-name">${AMMO_SPECS[id].short}</span>
                  <span class="opt-meta">PEN ${AMMO_SPECS[id].penPower} · SHD ${AMMO_SPECS[id].shieldMult}×</span>
                </button>`
              )
              .join('')}
          </div>
          <div style="font-size:11px;color:var(--text-muted);">${AMMO_SPECS[b.ammo].desc}</div>
        </div>

        <div class="card-block">
          <div class="section-heading"><span>Optic Sight (ADS Zoom)</span><span>${stats.adsZoom}×</span></div>
          <div class="option-grid">
            ${(Object.keys(OPTICS) as OpticId[])
              .map(
                (id) => `<button class="opt-btn ${b.optic === id ? 'selected' : ''}" data-slot="optic" data-val="${id}">
                  <span class="opt-name">${OPTICS[id].label}</span>
                  <span class="opt-meta">${OPTICS[id].zoom}× Zoom</span>
                </button>`
              )
              .join('')}
          </div>
        </div>

        <div class="card-block">
          <div class="section-heading"><span>Muzzle Device</span><span>${stats.noiseRadius}m SOUND</span></div>
          <div class="option-grid">
            ${(Object.keys(MUZZLES) as MuzzleId[])
              .map(
                (id) => `<button class="opt-btn ${b.muzzle === id ? 'selected' : ''}" data-slot="muzzle" data-val="${id}">
                  <span class="opt-name">${MUZZLES[id].label}</span>
                  <span class="opt-meta">${MUZZLES[id].suppressed ? 'Stealth -65%' : `Recoil ×${MUZZLES[id].recoilMult}`}</span>
                </button>`
              )
              .join('')}
          </div>
        </div>

        <div class="card-block">
          <div class="section-heading"><span>Barrel &amp; Magazine</span><span>${stats.magCapacity} RDS</span></div>
          <div class="option-grid">
            ${(Object.keys(BARRELS) as BarrelId[])
              .map(
                (id) => `<button class="opt-btn ${b.barrel === id ? 'selected' : ''}" data-slot="barrel" data-val="${id}">
                  <span class="opt-name">${BARRELS[id].label}</span>
                  <span class="opt-meta">${BARRELS[id].vel} m/s</span>
                </button>`
              )
              .join('')}
          </div>
          <div class="option-grid">
            ${(Object.keys(MAGS) as MagId[])
              .map(
                (id) => `<button class="opt-btn ${b.mag === id ? 'selected' : ''}" data-slot="mag" data-val="${id}">
                  <span class="opt-name">${MAGS[id].label}</span>
                  <span class="opt-meta">${b.platform === 'kestrel12' ? Math.max(6, Math.round(MAGS[id].cap / 3)) : MAGS[id].cap} Rds</span>
                </button>`
              )
              .join('')}
          </div>
        </div>
      `;
    } else if (this.activeTab === 'stash') {
      const selArr = this.selectedStashZone === 'stash' ? this.profile.stash : this.profile.securePouch;
      const selItem = selArr.find((i) => i.id === this.selectedStashItemId) || null;
      const bestTrader: TraderId = selItem
        ? (['shani', 'vittore', 'dottore'] as TraderId[]).sort(
            (a, b) =>
              getTraderSellPrice(selItem, b, this.profile.hideout.traderRep[b]) -
              getTraderSellPrice(selItem, a, this.profile.hideout.traderRep[a])
          )[0]
        : 'shani';
      const bestPrice = selItem
        ? getTraderSellPrice(selItem, bestTrader, this.profile.hideout.traderRep[bestTrader])
        : 0;

      leftContent = `
        <div class="card-block">
          <div class="section-heading">
            <span>Physical 8×6 Grid Stash Tetris</span>
            <button id="btn-autosort-stash" class="btn btn-sm">Auto-Sort</button>
          </div>
          <div style="font-size:11px;color:var(--text-muted);">
            Tap any item to select, rotate 90°, or tap any green-highlighted cell to pack it.
          </div>
          ${this.renderPhysicalGrid(this.profile.stash, STASH_COLS, STASH_ROWS, 'stash')}
        </div>

        ${
          selItem
            ? `
          <div class="card-block" style="border-color:var(--accent-orange);">
            <div class="section-heading">
              <span style="color:var(--text-bone);">${selItem.name} (${getItemDims(selItem).w}×${getItemDims(selItem).h})</span>
              <span style="color:var(--accent-amber);">${selItem.rarity.toUpperCase()}</span>
            </div>
            <div style="font-size:11px;color:var(--text-muted);">${selItem.description}</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;">
              ${selItem.w !== selItem.h ? `<button id="btn-sel-rotate" class="btn btn-sm">Rotate 90°</button>` : ''}
              ${
                this.selectedStashZone === 'stash'
                  ? `<button id="btn-sel-transfer" class="btn btn-olive btn-sm">Move to 2×2 Pouch</button>
                     <button id="btn-sel-sell" class="btn btn-primary btn-sm">Sell to ${TRADERS[bestTrader].name} (+${bestPrice.toLocaleString()} CR)</button>`
                  : `<button id="btn-sel-transfer" class="btn btn-sm">Move to 8×6 Stash</button>`
              }
            </div>
          </div>
        `
            : ''
        }

        <div class="card-block">
          <div class="section-heading"><span>2×2 Death-Proof Secure Pouch</span><span>SURVIVES KIA</span></div>
          ${this.renderPhysicalGrid(this.profile.securePouch, POUCH_COLS, POUCH_ROWS, 'pouch')}
        </div>
      `;
    } else if (this.activeTab === 'traders') {
      const tr = TRADERS[this.activeTrader];
      const rep = this.profile.hideout.traderRep[this.activeTrader] || 0;
      const trTier = rep >= 50 ? 3 : rep >= 20 ? 2 : 1;
      const traderContracts = CONTRACTS.filter((c) => c.trader === this.activeTrader);

      leftContent = `
        <div class="card-block">
          <div class="section-heading"><span>Speranza Traders</span><span>REP LVL ${trTier} (${rep} REP)</span></div>
          <div class="option-grid">
            ${(['shani', 'vittore', 'dottore'] as TraderId[])
              .map((tid) => {
                const t = TRADERS[tid];
                return `<button class="opt-btn ${this.activeTrader === tid ? 'selected' : ''}" data-trader="${tid}">
                  <span class="opt-name">${t.name}</span>
                  <span class="opt-meta">${this.profile.hideout.traderRep[tid] || 0} REP</span>
                </button>`;
              })
              .join('')}
          </div>
          <div style="font-size:12px;color:var(--text-muted);line-height:1.45;">
            <strong style="color:var(--text-bone);">${tr.name} — ${tr.role}:</strong> ${tr.bio}
          </div>
        </div>

        <div class="card-block">
          <div class="section-heading"><span>Active Contracts — ${tr.name}</span><span>${traderContracts.length} TASKS</span></div>
          ${traderContracts
            .map((c) => {
              const st = getContractState(this.profile, c.id);
              const pct = Math.min(100, Math.round((st.progress / c.goal) * 100));
              const ready = !st.claimed && st.progress >= c.goal;
              return `
                <div class="contract-card ${ready ? 'ready' : ''}">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                    <strong style="font-family:var(--font-display);font-size:13px;">${c.title}</strong>
                    <span style="font-family:var(--font-mono);font-size:11px;color:var(--accent-amber);">+${c.rewardCredits.toLocaleString()} CR</span>
                  </div>
                  <div style="font-size:11px;color:var(--text-muted);">${c.objective}</div>
                  <div style="display:flex;align-items:center;gap:8px;">
                    <div class="stat-track" style="flex:1;"><div class="stat-fill ${ready ? 'olive' : ''}" style="width:${pct}%"></div></div>
                    <span style="font-family:var(--font-mono);font-size:11px;">${st.progress}/${c.goal}</span>
                  </div>
                  ${
                    st.claimed
                      ? `<div style="font-family:var(--font-mono);font-size:10px;color:var(--accent-olive);">✓ CONTRACT COMPLETED &amp; CLAIMED</div>`
                      : ready
                        ? `<button class="btn btn-primary btn-sm" data-claim-contract="${c.id}">Claim +${c.rewardCredits.toLocaleString()} CR · +${c.rewardRep} REP</button>`
                        : ''
                  }
                </div>
              `;
            })
            .join('')}
        </div>

        <div class="card-block">
          <div class="section-heading"><span>Vittore Quartermaster Direct Supply</span><span>${this.profile.credits.toLocaleString()} CR</span></div>
          <div class="option-grid">
            <button class="opt-btn ${this.profile.loadout.armorClass === 4 ? 'selected' : ''}" data-buy="armor4">
              <span class="opt-name">Class 4 Ceramic</span>
              <span class="opt-meta">2,500 CR</span>
            </button>
            <button class="opt-btn ${this.profile.loadout.armorClass === 5 ? 'selected' : ''}" data-buy="armor5">
              <span class="opt-name">Class 5 Titan</span>
              <span class="opt-meta">5,500 CR</span>
            </button>
            <button class="opt-btn ${this.profile.loadout.shieldTier === 3 ? 'selected' : ''}" data-buy="shield3">
              <span class="opt-name">Shield Mk.III (125)</span>
              <span class="opt-meta">4,200 CR</span>
            </button>
            <button class="opt-btn" data-buy="restock_meds">
              <span class="opt-name">Full Med Restock</span>
              <span class="opt-meta">1,200 CR</span>
            </button>
          </div>
        </div>
      `;
    } else if (this.activeTab === 'workbench') {
      const wbLvl = this.profile.hideout.workbenchLevel;
      const medLvl = this.profile.hideout.medStationLevel;
      const wbCost = wbLvl * 4500;
      const medCost = medLvl * 4000;

      leftContent = `
        <div class="card-block">
          <div class="section-heading"><span>Hideout Stations</span><span>${this.profile.hideout.craftsCompleted} CRAFTS</span></div>
          <div class="option-grid">
            <div class="card-block" style="padding:8px;">
              <div style="font-family:var(--font-display);font-weight:700;font-size:12px;">GUNSMITH BENCH LV.${wbLvl}</div>
              <div style="font-size:10px;color:var(--text-muted);">Unlocks Class 5 Titan &amp; Shield Mk.III forging at Lv.2.</div>
              ${
                wbLvl < 3
                  ? `<button id="btn-upg-wb" class="btn btn-sm" style="margin-top:4px;">Upgrade (${wbCost.toLocaleString()} CR)</button>`
                  : `<span style="font-family:var(--font-mono);font-size:10px;color:var(--accent-olive);">MAX TIER</span>`
              }
            </div>
            <div class="card-block" style="padding:8px;">
              <div style="font-family:var(--font-display);font-weight:700;font-size:12px;">MED STATION LV.${medLvl}</div>
              <div style="font-size:10px;color:var(--text-muted);">Unlocks Med-Isotope synthesis at Lv.2.</div>
              ${
                medLvl < 3
                  ? `<button id="btn-upg-med" class="btn btn-sm" style="margin-top:4px;">Upgrade (${medCost.toLocaleString()} CR)</button>`
                  : `<span style="font-family:var(--font-mono);font-size:10px;color:var(--accent-olive);">MAX TIER</span>`
              }
            </div>
          </div>
        </div>

        <div class="card-block">
          <div class="section-heading"><span>Speranza Fabrication Recipes</span><span>USES STASH PARTS</span></div>
          ${CRAFT_RECIPES.map((r) => {
            const stationLvl = r.station === 'workbench' ? wbLvl : medLvl;
            const locked = stationLvl < r.minLevel;
            const hasMat =
              r.requiredCount === 0 ||
              this.profile.stash.filter((i) => (r.requiredCategory ? i.category === r.requiredCategory : true)).length >= r.requiredCount;
            const canAfford = this.profile.credits >= r.costCredits;
            const canCraft = !locked && hasMat && canAfford;
            return `
              <div class="contract-card ${canCraft ? 'ready' : ''}">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <strong style="font-family:var(--font-display);font-size:13px;">${r.title}</strong>
                  <span style="font-family:var(--font-mono);font-size:11px;color:var(--accent-amber);">${r.costCredits.toLocaleString()} CR</span>
                </div>
                <div style="font-size:11px;color:var(--text-muted);">${r.subtitle}</div>
                <div style="font-family:var(--font-mono);font-size:10px;color:var(--text-bone);">
                  Output: ${r.outputSummary}${r.requiredCount > 0 ? ` · Needs 1 ${r.requiredCategory?.replace('_', ' ').toUpperCase()} in Stash` : ''}
                </div>
                <button class="btn ${canCraft ? 'btn-primary' : ''} btn-sm" data-craft="${r.id}" ${canCraft ? '' : 'disabled style="opacity:0.5;cursor:not-allowed;"'}>
                  ${locked ? `Requires ${r.station === 'workbench' ? 'Workbench' : 'Med Station'} Lv.${r.minLevel}` : !hasMat ? 'Missing Stash Salvage' : !canAfford ? 'Insufficient Credits' : 'Fabricate Now'}
                </button>
              </div>
            `;
          }).join('')}
        </div>
      `;
    } else {
      leftContent = `
        <div class="card-block" style="border-color:var(--accent-orange);">
          <div class="section-heading"><span>Custom Touch HUD &amp; Visual Quality</span><span>${formLabel}</span></div>
          <div style="font-size:12px;color:var(--text-muted);line-height:1.45;">
            Drag any touch button anywhere on screen, resize each button (65%–175%), adjust opacity, or apply a <strong>4-Finger Claw</strong> / <strong>Big Thumbs</strong> preset. Layouts save separately for Unfolded 8.0" and Cover 6.5" screens!
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
            <button id="btn-open-hud-editor" class="btn btn-primary btn-sm" style="flex:1;">Customize HUD Buttons (Move &amp; Resize)</button>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:2px;">
            <button id="btn-controls-gfx" class="btn btn-olive btn-sm" style="flex:1;">
              ${this.engine.ultraGraphics ? 'Graphics: ULTRA (HDR Bloom)' : 'Graphics: FAST (120Hz Battery)'}
            </button>
            <button id="btn-toggle-touch-preview" class="btn btn-sm" style="flex:1;">
              ${this.showTouchControlsOverride ? 'Touch Overlay: Forced ON' : 'Touch Overlay: Auto-Detect'}
            </button>
          </div>
        </div>

        <div class="card-block">
          <div class="section-heading"><span>Galaxy Z Fold 7 &amp; Cross-Control Guide</span><span>${formLabel}</span></div>
          <div style="font-size:12px;color:var(--text-muted);line-height:1.55;display:flex;flex-direction:column;gap:8px;">
            <div><strong style="color:var(--text-bone);">Unfolded 8.0" Touch:</strong> Left floating thumbstick (push outer ring to sprint), right touch-drag to look, drag-to-aim Fire trigger, ADS Optic Zoom, Dodge Roll, Reload, Quick Med, Ammo Swap, <strong>COMMS</strong> Diplomacy Wheel, and mid-raid <strong>BAG</strong> Secure Pouch swap! Walk near any glowing crate and tap the bright orange <strong>OPEN</strong> prompt to loot. Tap <strong>HUD</strong> in-raid anytime to move or resize buttons live.</div>
            <div><strong style="color:var(--text-bone);">Weather Survival:</strong> In <strong>Cold Snap</strong>, warm up near fire-barrel shelters to thaw Frostbite. In <strong>Hurricane</strong>, duck into shelters during peak crosswind gusts to protect your shield.</div>
            <div><strong style="color:var(--text-bone);">3D Orbital Gunsmith:</strong> Drag anywhere on the right-hand 3D weapon bay to orbit 360°, adjust zoom, or tap <strong>TEST FIRE</strong> to audition suppressed vs. unsuppressed audio.</div>
            <div><strong style="color:var(--text-bone);">Bluetooth / USB-C Gamepad:</strong> Auto-detected (Backbone, GameSir, Xbox, PS5).</div>
            <div><strong style="color:var(--text-bone);">Desktop KBM:</strong> <code>WASD</code> Move, <code>Shift</code> Sprint, <code>Space</code> Roll, <code>C</code> Crouch, <code>LMB</code> Fire, <code>RMB</code> ADS, <code>R</code> Reload, <code>T</code> Mag Check, <code>H</code> Smart Med, <code>Q</code> Ammo, <code>F</code> Loot/Extract, <code>G</code> Comms Wheel, <code>Tab</code> Mid-Raid Secure Pouch Bag.</div>
          </div>
        </div>
      `;
    }

    this.root.innerHTML = `
      <div class="hideout-shell">
        <header class="hideout-topbar">
          <div class="brand-lockup">
            <div class="brand-mark">SZ</div>
            <div>
              <h1 class="brand-title">SPERANZA ZERO</h1>
              <div class="brand-sub">Bunker Hideout · M3 · ${formLabel}</div>
            </div>
          </div>
          <div class="topbar-meta">
            <div class="stat-chip"><span class="label">CR</span>${this.profile.credits.toLocaleString()}</div>
            <div class="stat-chip"><span class="label">LVL</span>${this.profile.level}</div>
            <div class="stat-chip"><span class="label">EXT</span>${this.profile.raidsCompleted}</div>
            <button id="btn-hideout-gfx" class="btn btn-sm">${this.engine.ultraGraphics ? 'ULTRA' : '120Hz'}</button>
            ${authSection}
          </div>
        </header>

        ${alertHtml}

        <nav class="hideout-tabs" role="tablist">
          <button class="hideout-tab ${this.activeTab === 'deploy' ? 'active' : ''}" data-tab="deploy">Deploy</button>
          <button class="hideout-tab ${this.activeTab === 'gunsmith' ? 'active' : ''}" data-tab="gunsmith">3D Gunsmith</button>
          <button class="hideout-tab ${this.activeTab === 'stash' ? 'active' : ''}" data-tab="stash">Grid Stash</button>
          <button class="hideout-tab ${this.activeTab === 'traders' ? 'active' : ''}" data-tab="traders">Traders${claimableCount > 0 ? ` (${claimableCount}!)` : ''}</button>
          <button class="hideout-tab ${this.activeTab === 'workbench' ? 'active' : ''}" data-tab="workbench">Workbench</button>
          <button class="hideout-tab ${this.activeTab === 'controls' ? 'active' : ''}" data-tab="controls">Controls</button>
        </nav>

        <main class="hideout-body">
          <section class="panel-scroll">${leftContent}</section>
          <aside class="viewport-spacer">
            <div id="orbit-stage-pad" class="orbit-stage-pad">
              <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;justify-content:flex-end;">
                <span style="font-family:var(--font-mono);font-size:10px;color:var(--text-muted);background:rgba(14,16,19,0.72);padding:5px 9px;border-radius:6px;border:1px solid var(--border-steel);">
                  DRAG TO ORBIT 360°
                </span>
                <button id="btn-test-fire" class="btn btn-primary btn-sm">Test Fire SFX</button>
                <button id="btn-reset-orbit" class="btn btn-sm">Auto-Spin</button>
              </div>
              <div class="weapon-stage-hud">
                <div class="section-heading" style="margin-bottom:8px;">
                  <span style="color:var(--text-bone);">${stats.name}</span>
                  <span style="color:var(--accent-orange);">${AMMO_SPECS[this.profile.loadout.weapon.ammo].short}</span>
                </div>
                <div style="display:flex;flex-direction:column;gap:6px;">
                  <div class="stat-bar-row"><span>${stats.pellets > 1 ? 'Pellet Dmg' : 'Flesh Dmg'}</span><div class="stat-track"><div class="stat-fill" style="width:${Math.min(100, stats.fleshDamage * (stats.pellets > 1 ? 4 : 1))}%"></div></div><span>${stats.pellets > 1 ? `${stats.fleshDamage}×${stats.pellets}` : stats.fleshDamage}</span></div>
                  <div class="stat-bar-row"><span>Armor Pen</span><div class="stat-track"><div class="stat-fill amber" style="width:${Math.min(100, stats.penPower * 1.8)}%"></div></div><span>${stats.penPower}</span></div>
                  <div class="stat-bar-row"><span>Shield Mult</span><div class="stat-track"><div class="stat-fill shield" style="width:${Math.min(100, stats.shieldMult * 50)}%"></div></div><span>${stats.shieldMult}×</span></div>
                  <div class="stat-bar-row"><span>Ergonomics</span><div class="stat-track"><div class="stat-fill olive" style="width:${stats.ergonomics}%"></div></div><span>${stats.ergonomics}</span></div>
                  <div class="stat-bar-row"><span>Noise Rad</span><div class="stat-track"><div class="stat-fill" style="width:${Math.min(100, stats.noiseRadius)}%"></div></div><span>${stats.noiseRadius}m</span></div>
                  <label style="display:flex;align-items:center;gap:8px;font-family:var(--font-mono);font-size:10px;color:var(--text-muted);margin-top:4px;">
                    <span>INSPECT ZOOM</span>
                    <input id="orbit-zoom-slider" type="range" min="1.6" max="3.3" step="0.05" value="2.55" style="flex:1;accent-color:var(--accent-orange);" />
                  </label>
                </div>
              </div>
            </div>
          </aside>
        </main>
      </div>
      <div id="hud-editor-slot"></div>
    `;

    this.bindHideoutEvents();
    if (this.hudEditOpen) {
      this.renderHudEditorOverlay();
    }
  }

  private bindHideoutEvents(): void {
    this.root.querySelectorAll<HTMLElement>('[data-tab]').forEach((el) => {
      el.addEventListener('click', () => {
        this.activeTab = el.dataset.tab as HideoutTab;
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-mode]').forEach((el) => {
      el.addEventListener('click', () => {
        this.selectedMode = el.dataset.mode as RaidMode;
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-weather]').forEach((el) => {
      el.addEventListener('click', () => {
        this.selectedWeather = el.dataset.weather as WeatherCondition;
        this.render();
      });
    });

    this.root.querySelector('#btn-toggle-insure')?.addEventListener('click', () => {
      if (this.profile.loadout.insured) {
        this.profile.loadout.insured = false;
        this.profile.credits += 1500;
      } else if (this.profile.credits >= 1500) {
        this.profile.credits -= 1500;
        this.profile.loadout.insured = true;
      } else {
        this.cloudMessage = 'Need 1,500 CR for Vittore Gear Insurance.';
      }
      this.actions.onProfileChanged(this.profile);
      this.render();
    });

    this.root.querySelector('#btn-deploy')?.addEventListener('click', () => {
      this.hudEditOpen = false;
      this.actions.onDeploy(this.selectedMode, this.selectedWeather);
    });

    const toggleGfx = () => {
      this.engine.toggleGraphicsQuality();
      this.render();
    };
    this.root.querySelector('#btn-hideout-gfx')?.addEventListener('click', toggleGfx);
    this.root.querySelector('#btn-controls-gfx')?.addEventListener('click', toggleGfx);

    this.root.querySelector('#btn-open-hud-editor')?.addEventListener('click', () => {
      this.openHudEditor();
    });

    this.root.querySelector('#btn-signin')?.addEventListener('click', () => void this.actions.onSignIn());
    this.root.querySelector('#btn-sync-cloud')?.addEventListener('click', () => void this.actions.onSaveToCloud());
    this.root.querySelector('#btn-signout')?.addEventListener('click', () => void this.actions.onSignOut());

    // 3D Orbital Gunsmith Touch/Mouse Drag Inspector
    const orbitPad = this.root.querySelector<HTMLElement>('#orbit-stage-pad');
    if (orbitPad) {
      let dragPtr: number | null = null;
      let lastX = 0;
      let lastY = 0;
      orbitPad.addEventListener('pointerdown', (e) => {
        if ((e.target as HTMLElement).closest('button, input')) return;
        dragPtr = e.pointerId;
        lastX = e.clientX;
        lastY = e.clientY;
        orbitPad.setPointerCapture(e.pointerId);
      });
      orbitPad.addEventListener('pointermove', (e) => {
        if (e.pointerId !== dragPtr) return;
        this.engine.orbitShowcase(e.clientX - lastX, e.clientY - lastY);
        lastX = e.clientX;
        lastY = e.clientY;
      });
      const endDrag = (e: PointerEvent) => {
        if (e.pointerId === dragPtr) dragPtr = null;
      };
      orbitPad.addEventListener('pointerup', endDrag);
      orbitPad.addEventListener('pointercancel', endDrag);
    }

    this.root.querySelector('#btn-test-fire')?.addEventListener('click', () => this.engine.testFireShowcase());
    this.root.querySelector('#btn-reset-orbit')?.addEventListener('click', () => this.engine.resetShowcaseOrbit());
    this.root.querySelector<HTMLInputElement>('#orbit-zoom-slider')?.addEventListener('input', (e) => {
      const val = parseFloat((e.currentTarget as HTMLInputElement).value);
      this.engine.setShowcaseZoom(4.9 - val);
    });

    this.root.querySelector('#btn-toggle-touch-preview')?.addEventListener('click', () => {
      this.showTouchControlsOverride = !this.showTouchControlsOverride;
      this.render();
    });

    // Gunsmith slots
    this.root.querySelectorAll<HTMLElement>('[data-slot]').forEach((el) => {
      el.addEventListener('click', () => {
        const slot = el.dataset.slot as keyof RaiderProfileData['loadout']['weapon'];
        const val = el.dataset.val!;
        (this.profile.loadout.weapon as unknown as Record<string, string>)[slot] = val;
        this.engine.audio.unlock();
        this.engine.audio.playUiCue('magCheck');
        this.engine.updateShowcaseWeapon(this.profile.loadout.weapon);
        this.actions.onProfileChanged(this.profile);
        this.render();
      });
    });

    // Physical 2D Grid Stash Tetris Events
    this.root.querySelectorAll<HTMLElement>('[data-select-item]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = el.dataset.selectItem!;
        const zone = el.dataset.selectZone as 'stash' | 'pouch';
        if (this.selectedStashItemId === id && this.selectedStashZone === zone) {
          this.selectedStashItemId = null;
        } else {
          this.selectedStashItemId = id;
          this.selectedStashZone = zone;
        }
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-grid-zone]').forEach((cell) => {
      cell.addEventListener('click', () => {
        if (!this.selectedStashItemId) return;
        const zone = cell.dataset.gridZone as 'stash' | 'pouch';
        if (zone !== this.selectedStashZone) return;
        const gx = parseInt(cell.dataset.gx!, 10);
        const gy = parseInt(cell.dataset.gy!, 10);
        const list = zone === 'stash' ? this.profile.stash : this.profile.securePouch;
        const cols = zone === 'stash' ? STASH_COLS : POUCH_COLS;
        const rows = zone === 'stash' ? STASH_ROWS : POUCH_ROWS;
        const item = list.find((i) => i.id === this.selectedStashItemId);
        if (!item) return;
        const dims = getItemDims(item);
        if (canPlaceAt(list, cols, rows, dims.w, dims.h, gx, gy, item.id)) {
          item.gx = gx;
          item.gy = gy;
          this.engine.audio.unlock();
          this.engine.audio.playUiCue('magCheck');
          this.actions.onProfileChanged(this.profile);
          this.render();
        }
      });
    });

    this.root.querySelector('#btn-autosort-stash')?.addEventListener('click', () => {
      this.profile.stash = autoSortGrid(this.profile.stash, STASH_COLS, STASH_ROWS);
      this.selectedStashItemId = null;
      this.engine.audio.unlock();
      this.engine.audio.playUiCue('magCheck');
      this.actions.onProfileChanged(this.profile);
      this.render();
    });

    this.root.querySelector('#btn-sel-rotate')?.addEventListener('click', () => {
      const list = this.selectedStashZone === 'stash' ? this.profile.stash : this.profile.securePouch;
      const cols = this.selectedStashZone === 'stash' ? STASH_COLS : POUCH_COLS;
      const rows = this.selectedStashZone === 'stash' ? STASH_ROWS : POUCH_ROWS;
      const item = list.find((i) => i.id === this.selectedStashItemId);
      if (!item) return;
      const nextRot = !item.rotated;
      const nextW = nextRot ? item.h : item.w;
      const nextH = nextRot ? item.w : item.h;
      if (canPlaceAt(list, cols, rows, nextW, nextH, item.gx ?? 0, item.gy ?? 0, item.id)) {
        item.rotated = nextRot;
      } else {
        const free = findFreePlacement(list, cols, rows, nextW, nextH, item.id);
        if (free) {
          item.gx = free.gx;
          item.gy = free.gy;
          item.rotated = nextRot;
        } else {
          this.cloudMessage = 'Not enough adjacent space to rotate item 90°. Try Auto-Sort or move nearby items.';
        }
      }
      this.actions.onProfileChanged(this.profile);
      this.render();
    });

    this.root.querySelector('#btn-sel-transfer')?.addEventListener('click', () => {
      if (!this.selectedStashItemId) return;
      if (this.selectedStashZone === 'stash') {
        const idx = this.profile.stash.findIndex((i) => i.id === this.selectedStashItemId);
        if (idx === -1) return;
        const item = this.profile.stash[idx];
        const slot = findFreePlacement(this.profile.securePouch, POUCH_COLS, POUCH_ROWS, item.w, item.h);
        if (!slot) {
          this.cloudMessage = '2×2 Secure Pouch has no room for this footprint.';
          this.render();
          return;
        }
        this.profile.stash.splice(idx, 1);
        this.profile.securePouch.push({ ...item, gx: slot.gx, gy: slot.gy, rotated: slot.rotated, inSecurePouch: true });
        this.selectedStashZone = 'pouch';
      } else {
        const idx = this.profile.securePouch.findIndex((i) => i.id === this.selectedStashItemId);
        if (idx === -1) return;
        const item = this.profile.securePouch[idx];
        const slot = findFreePlacement(this.profile.stash, STASH_COLS, STASH_ROWS, item.w, item.h);
        if (!slot) {
          this.cloudMessage = '8×6 Grid Stash is full. Sell an item or Auto-Sort first.';
          this.render();
          return;
        }
        this.profile.securePouch.splice(idx, 1);
        this.profile.stash.push({ ...item, gx: slot.gx, gy: slot.gy, rotated: slot.rotated, inSecurePouch: false });
        this.selectedStashZone = 'stash';
      }
      this.actions.onProfileChanged(this.profile);
      this.render();
    });

    this.root.querySelector('#btn-sel-sell')?.addEventListener('click', () => {
      if (!this.selectedStashItemId || this.selectedStashZone !== 'stash') return;
      const idx = this.profile.stash.findIndex((i) => i.id === this.selectedStashItemId);
      if (idx === -1) return;
      const item = this.profile.stash[idx];
      const bestTrader: TraderId = (['shani', 'vittore', 'dottore'] as TraderId[]).sort(
        (a, b) =>
          getTraderSellPrice(item, b, this.profile.hideout.traderRep[b]) -
          getTraderSellPrice(item, a, this.profile.hideout.traderRep[a])
      )[0];
      const payout = getTraderSellPrice(item, bestTrader, this.profile.hideout.traderRep[bestTrader]);
      this.profile.credits += payout;
      this.profile.hideout.traderRep[bestTrader] = (this.profile.hideout.traderRep[bestTrader] || 0) + 2;
      this.profile.stash.splice(idx, 1);
      this.selectedStashItemId = null;
      this.cloudMessage = `Sold ${item.name} to ${TRADERS[bestTrader].name} for +${payout.toLocaleString()} CR (+2 REP).`;
      this.actions.onProfileChanged(this.profile);
      this.render();
    });

    // Traders & Contracts
    this.root.querySelectorAll<HTMLElement>('[data-trader]').forEach((el) => {
      el.addEventListener('click', () => {
        this.activeTrader = el.dataset.trader as TraderId;
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-claim-contract]').forEach((el) => {
      el.addEventListener('click', () => {
        const id = el.dataset.claimContract!;
        const def = CONTRACTS.find((c) => c.id === id);
        const entry = this.profile.hideout.contracts.find((c) => c.id === id);
        if (!def || !entry || entry.claimed || entry.progress < def.goal) return;
        entry.claimed = true;
        this.profile.credits += def.rewardCredits;
        this.profile.xp += def.rewardXp;
        this.profile.level = Math.max(1, 1 + Math.floor(this.profile.xp / 1500));
        this.profile.hideout.traderRep[def.trader] = (this.profile.hideout.traderRep[def.trader] || 0) + def.rewardRep;
        this.cloudMessage = `Contract Claimed (${TRADERS[def.trader].name}): +${def.rewardCredits.toLocaleString()} CR, +${def.rewardXp} XP, +${def.rewardRep} REP!`;
        this.actions.onProfileChanged(this.profile);
        this.render();
      });
    });

    // Quartermaster direct purchases
    this.root.querySelectorAll<HTMLElement>('[data-buy]').forEach((el) => {
      el.addEventListener('click', () => {
        const buy = el.dataset.buy;
        if (buy === 'armor4' && this.profile.credits >= 2500) {
          this.profile.credits -= 2500;
          this.profile.loadout.armorClass = 4;
        } else if (buy === 'armor5' && this.profile.credits >= 5500) {
          this.profile.credits -= 5500;
          this.profile.loadout.armorClass = 5;
        } else if (buy === 'shield3' && this.profile.credits >= 4200) {
          this.profile.credits -= 4200;
          this.profile.loadout.shieldTier = 3;
        } else if (buy === 'restock_meds' && this.profile.credits >= 1200) {
          this.profile.credits -= 1200;
          this.profile.loadout.meds = { shieldCell: 4, bandage: 4, tourniquet: 3, splint: 3, medkit: 3 };
        }
        this.actions.onProfileChanged(this.profile);
        this.render();
      });
    });

    // Workbench Upgrades & Crafting
    this.root.querySelector('#btn-upg-wb')?.addEventListener('click', () => {
      const cost = this.profile.hideout.workbenchLevel * 4500;
      if (this.profile.credits >= cost && this.profile.hideout.workbenchLevel < 3) {
        this.profile.credits -= cost;
        this.profile.hideout.workbenchLevel += 1;
        this.cloudMessage = `Gunsmith Workbench upgraded to Level ${this.profile.hideout.workbenchLevel}!`;
        this.actions.onProfileChanged(this.profile);
        this.render();
      } else {
        this.cloudMessage = `Need ${cost.toLocaleString()} CR to upgrade Gunsmith Workbench.`;
        this.render();
      }
    });

    this.root.querySelector('#btn-upg-med')?.addEventListener('click', () => {
      const cost = this.profile.hideout.medStationLevel * 4000;
      if (this.profile.credits >= cost && this.profile.hideout.medStationLevel < 3) {
        this.profile.credits -= cost;
        this.profile.hideout.medStationLevel += 1;
        this.cloudMessage = `Med Station upgraded to Level ${this.profile.hideout.medStationLevel}!`;
        this.actions.onProfileChanged(this.profile);
        this.render();
      } else {
        this.cloudMessage = `Need ${cost.toLocaleString()} CR to upgrade Med Station.`;
        this.render();
      }
    });

    this.root.querySelectorAll<HTMLElement>('[data-craft]').forEach((el) => {
      el.addEventListener('click', () => {
        const recipe = CRAFT_RECIPES.find((r) => r.id === el.dataset.craft);
        if (!recipe) return;
        const stationLvl = recipe.station === 'workbench' ? this.profile.hideout.workbenchLevel : this.profile.hideout.medStationLevel;
        if (stationLvl < recipe.minLevel || this.profile.credits < recipe.costCredits) return;

        if (recipe.requiredCount > 0) {
          const matIdx = this.profile.stash.findIndex((i) =>
            recipe.requiredCategory ? i.category === recipe.requiredCategory : true
          );
          if (matIdx === -1) return;
          this.profile.stash.splice(matIdx, 1);
        }

        this.profile.credits -= recipe.costCredits;
        const outcomeMsg = recipe.applyEffect(this.profile);
        this.profile.stash = normalizeGridItems(this.profile.stash, STASH_COLS, STASH_ROWS);
        this.profile.hideout.craftsCompleted += 1;
        const newlyDone = incrementContractMetric(this.profile, 'crafts', 1);
        this.cloudMessage = newlyDone.length ? `${outcomeMsg} Contract Ready: ${newlyDone.join(', ')}` : outcomeMsg;
        this.engine.audio.unlock();
        this.engine.audio.playUiCue('shieldUp');
        this.actions.onProfileChanged(this.profile);
        this.render();
      });
    });
  }

  private applyHudLayoutToDom(): void {
    for (const spec of HUD_BUTTON_SPECS) {
      const el = this.root.querySelector<HTMLElement>(`#${spec.domId}`);
      if (el) {
        applyButtonPlacementToElement(el, spec, this.hudLayout[spec.id]);
      }
    }
  }

  private openHudEditor(): void {
    this.hudFormFactor = detectFormFactor();
    this.hudLayout = loadHudLayout(this.hudFormFactor);
    this.hudEditOpen = true;
    this.openContainer = null;
    this.raidBagOpen = false;
    if (this.viewMode === 'raid') {
      this.renderRaidOverlayModal();
      this.engine.input.setActive(false);
    }
    this.renderHudEditorOverlay();
  }

  private closeHudEditor(save: boolean): void {
    if (save) {
      saveHudLayout(this.hudFormFactor, this.hudLayout);
    } else {
      this.hudLayout = loadHudLayout(this.hudFormFactor);
    }
    this.hudEditOpen = false;
    const slot = this.root.querySelector('#hud-editor-slot');
    if (slot) slot.innerHTML = '';

    if (this.viewMode === 'raid') {
      this.applyHudLayoutToDom();
      this.engine.input.setActive(true);
      if (save) this.showToast(`HUD LAYOUT SAVED (${this.hudFormFactor.toUpperCase()})`);
    } else if (save) {
      this.cloudMessage = `Saved custom HUD button layout for ${this.hudFormFactor === 'fold-cover' ? 'Fold 7 Cover Screen' : this.hudFormFactor === 'fold-unfolded' ? 'Fold 7 Unfolded 8.0"' : 'Current Display'}.`;
      this.render();
    }
  }

  private renderHudEditorOverlay(): void {
    const slot = this.root.querySelector('#hud-editor-slot');
    if (!slot) return;
    if (!this.hudEditOpen) {
      slot.innerHTML = '';
      return;
    }

    const ffName =
      this.hudFormFactor === 'fold-cover'
        ? 'FOLD 7 COVER'
        : this.hudFormFactor === 'fold-unfolded'
          ? 'FOLD 7 UNFOLDED'
          : 'DESKTOP';
    const selSpec = HUD_BUTTON_SPECS.find((s) => s.id === this.selectedHudBtn) || HUD_BUTTON_SPECS[0];
    const selPos = this.hudLayout[selSpec.id];

    const buttonsHtml = HUD_BUTTON_SPECS.map((spec) => {
      const cls = `hud-movable-btn hud-edit-mode ${spec.kind === 'circle' ? 't-btn' : 't-pill'} ${
        spec.id === 'fire' ? 't-btn-fire' : ''
      } ${spec.id === this.selectedHudBtn ? 'hud-edit-selected' : ''}`;
      return `<button type="button" class="${cls}" data-ed-btn="${spec.id}">${spec.label}</button>`;
    }).join('');

    slot.innerHTML = `
      <div class="hud-editor-grid" id="hud-editor-grid"></div>
      <div class="hud-editor-bar">
        <div class="hud-editor-row">
          <div>
            <div style="font-family:var(--font-display);font-weight:700;font-size:14px;letter-spacing:0.08em;color:var(--accent-orange);">
              HUD LAYOUT EDITOR · ${ffName}
            </div>
            <div style="font-family:var(--font-mono);font-size:10px;color:var(--text-muted);">
              Drag any button to move · Tap to select &amp; resize
            </div>
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" id="hud-ed-cancel" class="btn btn-sm">Cancel</button>
            <button type="button" id="hud-ed-save" class="btn btn-primary btn-sm">Save Layout</button>
          </div>
        </div>

        <div class="hud-editor-row" style="padding-top:4px;border-top:1px solid var(--border-steel);">
          <span id="hud-ed-selected-name" class="stat-chip" style="border-color:var(--accent-orange);color:var(--accent-amber);">
            ${selSpec.label}
          </span>
          <span id="hud-ed-coords" style="font-family:var(--font-mono);font-size:10px;color:var(--text-muted);">
            X ${selPos.xPct.toFixed(0)}% · Y ${selPos.yPct.toFixed(0)}%
          </span>
          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm" data-hud-preset="default">Default</button>
            <button type="button" class="btn btn-sm" data-hud-preset="claw4">4-Finger Claw</button>
            <button type="button" class="btn btn-sm" data-hud-preset="big">Big Thumbs</button>
          </div>
        </div>

        <div class="hud-editor-row">
          <label class="hud-editor-slider">
            <span>SIZE</span>
            <input id="hud-ed-scale" type="range" min="0.65" max="1.75" step="0.05" value="${selPos.scale}" />
            <span id="hud-ed-scale-val" style="min-width:36px;text-align:right;color:var(--text-bone);">${Math.round(selPos.scale * 100)}%</span>
          </label>
          <label class="hud-editor-slider">
            <span>OPACITY</span>
            <input id="hud-ed-opacity" type="range" min="0.35" max="1.0" step="0.05" value="${selPos.opacity}" />
            <span id="hud-ed-opacity-val" style="min-width:36px;text-align:right;color:var(--text-bone);">${Math.round(selPos.opacity * 100)}%</span>
          </label>
        </div>
      </div>
      ${buttonsHtml}
    `;

    const nameEl = slot.querySelector<HTMLElement>('#hud-ed-selected-name');
    const coordsEl = slot.querySelector<HTMLElement>('#hud-ed-coords');
    const scaleInput = slot.querySelector<HTMLInputElement>('#hud-ed-scale');
    const scaleValEl = slot.querySelector<HTMLElement>('#hud-ed-scale-val');
    const opacityInput = slot.querySelector<HTMLInputElement>('#hud-ed-opacity');
    const opacityValEl = slot.querySelector<HTMLElement>('#hud-ed-opacity-val');

    const syncToolbarForSelected = () => {
      const sp = HUD_BUTTON_SPECS.find((s) => s.id === this.selectedHudBtn) || HUD_BUTTON_SPECS[0];
      const pl = this.hudLayout[sp.id];
      if (nameEl) nameEl.textContent = sp.label;
      if (coordsEl) coordsEl.textContent = `X ${pl.xPct.toFixed(0)}% · Y ${pl.yPct.toFixed(0)}%`;
      if (scaleInput) scaleInput.value = `${pl.scale}`;
      if (scaleValEl) scaleValEl.textContent = `${Math.round(pl.scale * 100)}%`;
      if (opacityInput) opacityInput.value = `${pl.opacity}`;
      if (opacityValEl) opacityValEl.textContent = `${Math.round(pl.opacity * 100)}%`;
      slot.querySelectorAll<HTMLElement>('[data-ed-btn]').forEach((b) => {
        b.classList.toggle('hud-edit-selected', b.dataset.edBtn === this.selectedHudBtn);
      });
    };

    const applyAllEditorButtons = () => {
      for (const spec of HUD_BUTTON_SPECS) {
        const el = slot.querySelector<HTMLElement>(`[data-ed-btn="${spec.id}"]`);
        if (el) applyButtonPlacementToElement(el, spec, this.hudLayout[spec.id]);
      }
    };

    applyAllEditorButtons();

    // Pointer-capture drag-to-move for every button
    for (const spec of HUD_BUTTON_SPECS) {
      const btnEl = slot.querySelector<HTMLElement>(`[data-ed-btn="${spec.id}"]`);
      if (!btnEl) continue;

      let dragPtr: number | null = null;
      let offsetPxX = 0;
      let offsetPxY = 0;

      btnEl.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        btnEl.setPointerCapture(e.pointerId);
        dragPtr = e.pointerId;
        this.selectedHudBtn = spec.id;
        syncToolbarForSelected();

        const rect = btnEl.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        offsetPxX = centerX - e.clientX;
        offsetPxY = centerY - e.clientY;
      });

      btnEl.addEventListener('pointermove', (e) => {
        if (e.pointerId !== dragPtr) return;
        e.preventDefault();
        const vw = Math.max(1, window.innerWidth);
        const vh = Math.max(1, window.innerHeight);
        const xPct = ((e.clientX + offsetPxX) / vw) * 100;
        const yPct = ((e.clientY + offsetPxY) / vh) * 100;
        const cur = this.hudLayout[spec.id];
        this.hudLayout[spec.id] = clampPlacement({ ...cur, xPct, yPct });
        applyButtonPlacementToElement(btnEl, spec, this.hudLayout[spec.id]);
        if (coordsEl) {
          coordsEl.textContent = `X ${this.hudLayout[spec.id].xPct.toFixed(0)}% · Y ${this.hudLayout[spec.id].yPct.toFixed(0)}%`;
        }
      });

      const endDrag = (e: PointerEvent) => {
        if (e.pointerId === dragPtr) dragPtr = null;
      };
      btnEl.addEventListener('pointerup', endDrag);
      btnEl.addEventListener('pointercancel', endDrag);
    }

    scaleInput?.addEventListener('input', () => {
      const nextScale = parseFloat(scaleInput.value);
      const id = this.selectedHudBtn;
      const spec = HUD_BUTTON_SPECS.find((s) => s.id === id)!;
      this.hudLayout[id] = clampPlacement({ ...this.hudLayout[id], scale: nextScale });
      const el = slot.querySelector<HTMLElement>(`[data-ed-btn="${id}"]`);
      if (el) applyButtonPlacementToElement(el, spec, this.hudLayout[id]);
      if (scaleValEl) scaleValEl.textContent = `${Math.round(this.hudLayout[id].scale * 100)}%`;
    });

    opacityInput?.addEventListener('input', () => {
      const nextOpacity = parseFloat(opacityInput.value);
      const id = this.selectedHudBtn;
      const spec = HUD_BUTTON_SPECS.find((s) => s.id === id)!;
      this.hudLayout[id] = clampPlacement({ ...this.hudLayout[id], opacity: nextOpacity });
      const el = slot.querySelector<HTMLElement>(`[data-ed-btn="${id}"]`);
      if (el) applyButtonPlacementToElement(el, spec, this.hudLayout[id]);
      if (opacityValEl) opacityValEl.textContent = `${Math.round(this.hudLayout[id].opacity * 100)}%`;
    });

    slot.querySelectorAll<HTMLElement>('[data-hud-preset]').forEach((pBtn) => {
      pBtn.addEventListener('click', () => {
        const preset = pBtn.dataset.hudPreset as HudPresetId;
        this.hudLayout = getPresetHudLayout(this.hudFormFactor, preset);
        applyAllEditorButtons();
        syncToolbarForSelected();
      });
    });

    slot.querySelector('#hud-ed-save')?.addEventListener('click', () => this.closeHudEditor(true));
    slot.querySelector('#hud-ed-cancel')?.addEventListener('click', () => this.closeHudEditor(false));
  }

  private mountRaidHud(): void {
    this.hudFormFactor = detectFormFactor();
    this.hudLayout = loadHudLayout(this.hudFormFactor);
    const showTouch = this.showTouchControlsOverride === true || this.hudFormFactor !== 'desktop';

    const touchButtonsHtml = HUD_BUTTON_SPECS.map((spec) => {
      const cls = `hud-movable-btn ${spec.kind === 'circle' ? 't-btn' : 't-pill'} ${spec.id === 'fire' ? 't-btn-fire' : ''}`;
      return `<button id="${spec.domId}" class="${cls}" data-hud-btn="${spec.id}">${spec.label}</button>`;
    }).join('');

    this.root.innerHTML = `
      <div id="frost-vignette" class="frost-vignette"></div>
      <div id="damage-vignette" class="damage-vignette"></div>
      <div id="scope-overlay" class="scope4x-overlay" style="display:none;"><div class="scope4x-ring"></div></div>

      <div class="crosshair-wrap">
        <div id="hip-reticle" class="hip-reticle">
          <span class="t"></span><span class="b"></span><span class="l"></span><span class="r"></span><span class="dot"></span>
        </div>
        <div id="holo-reticle" class="ads-holo" style="display:none;"></div>
      </div>
      <div id="hitmarker" class="hitmarker"></div>

      ${
        showTouch
          ? `
        <div class="touch-layer">
          <div id="touch-stick-zone" class="stick-zone"></div>
          <div id="touch-look-zone" class="look-zone"></div>
          <div id="stick-base" class="stick-base" style="display:none;"><div id="stick-knob" class="stick-knob"></div></div>
          ${touchButtonsHtml}
        </div>
      `
          : ''
      }

      <div class="raid-hud">
        <div class="hud-top">
          <div class="vitals-panel">
            <div id="hud-doll"></div>
            <div class="vitals-bars">
              <div class="vital-row">
                <div class="vital-label"><span>SHIELD</span><span id="hud-shield-val">90/90</span></div>
                <div class="stat-track"><div id="hud-shield-fill" class="stat-fill shield" style="width:100%"></div></div>
              </div>
              <div class="vital-row">
                <div class="vital-label"><span>BODY</span><span id="hud-hp-val">440/440</span></div>
                <div class="stat-track"><div id="hud-hp-fill" class="stat-fill olive" style="width:100%"></div></div>
              </div>
              <div class="vital-row">
                <div class="stat-track" style="height:4px;"><div id="hud-stam-fill" class="stat-fill amber" style="width:100%"></div></div>
              </div>
              <div id="hud-status-pills" class="status-pills"></div>
            </div>
          </div>

          <div style="display:flex;flex-direction:column;align-items:center;gap:4px;">
            <div class="compass-bar">
              <span id="hud-compass" class="compass-deg">000° N</span>
              <span id="hud-timer" class="raid-timer">12:00</span>
              <span id="hud-kills" style="color:var(--text-muted);font-size:11px;">ARC 0 · RIVAL 0</span>
              <span id="hud-fps" style="color:var(--text-dim);font-size:10px;">60 FPS</span>
            </div>
            <div class="compass-bar" style="padding:3px 10px;">
              <span id="hud-extract-bearings" class="extract-bearings">ALPHA · BRAVO</span>
            </div>
            <span id="hud-weather-pill" class="weather-pill" style="display:none;"></span>
            <div id="hud-boss-bar" class="boss-bar-panel" style="display:none;"></div>
          </div>

          <div class="interactive" style="display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end;">
            <button id="btn-raid-bag" class="btn btn-olive btn-sm">BAG [TAB]</button>
            <button id="btn-raid-hud-edit" class="btn btn-sm">HUD</button>
            <button id="btn-raid-gfx" class="btn btn-sm">${this.engine.ultraGraphics ? 'ULTRA' : '120Hz'}</button>
            <button id="btn-raid-gyro" class="btn btn-sm">${this.engine.input.gyroEnabled ? 'GYRO ON' : 'GYRO'}</button>
            <button id="btn-raid-mute" class="btn btn-sm">${this.engine.audio.isMuted() ? 'UNMUTE' : 'SFX'}</button>
            <button id="btn-raid-fs" class="btn btn-sm">FULL</button>
            <button id="btn-raid-abort" class="btn btn-danger btn-sm">EXIT</button>
          </div>
        </div>

        <div class="weapon-hud">
          <div>
            <span id="hud-ammo-num" class="ammo-big">30</span>
            <span id="hud-ammo-meta" style="font-size:11px;color:var(--text-muted);">/150 · FMJ</span>
          </div>
          <div style="border-left:1px solid var(--border-steel);padding-left:12px;font-size:11px;color:var(--accent-amber);" id="hud-bag-count">
            BAG 0 · PCH 0
          </div>
          ${
            !showTouch
              ? `<div style="border-left:1px solid var(--border-steel);padding-left:12px;font-size:10px;color:var(--text-muted);">
                  WASD · RMB ADS · SPACE ROLL · H MED · Q AMMO · G COMMS · F LOOT · TAB POUCH
                </div>`
              : ''
          }
        </div>
      </div>

      <div class="center-prompts">
        <div id="hud-extract-bar" style="display:none;background:rgba(14,16,19,0.88);border:1px solid var(--border-strong);border-radius:8px;padding:8px 14px;min-width:240px;"></div>
        <button type="button" id="hud-interact-btn" class="interact-banner" style="display:none;"></button>
        <div id="hud-toast" class="event-toast" style="display:none;"></div>
      </div>

      <div id="loot-modal-slot"></div>
      <div id="hud-editor-slot"></div>
    `;

    this.hudEls = {
      frostVignette: this.root.querySelector('#frost-vignette'),
      damageVignette: this.root.querySelector('#damage-vignette'),
      scopeOverlay: this.root.querySelector('#scope-overlay'),
      hipReticle: this.root.querySelector('#hip-reticle'),
      holoReticle: this.root.querySelector('#holo-reticle'),
      hitmarker: this.root.querySelector('#hitmarker'),
      doll: this.root.querySelector('#hud-doll'),
      shieldFill: this.root.querySelector('#hud-shield-fill'),
      shieldVal: this.root.querySelector('#hud-shield-val'),
      hpFill: this.root.querySelector('#hud-hp-fill'),
      hpVal: this.root.querySelector('#hud-hp-val'),
      staminaFill: this.root.querySelector('#hud-stam-fill'),
      statusPills: this.root.querySelector('#hud-status-pills'),
      compass: this.root.querySelector('#hud-compass'),
      extractBearings: this.root.querySelector('#hud-extract-bearings'),
      weatherPill: this.root.querySelector('#hud-weather-pill'),
      bossBar: this.root.querySelector('#hud-boss-bar'),
      timer: this.root.querySelector('#hud-timer'),
      kills: this.root.querySelector('#hud-kills'),
      fps: this.root.querySelector('#hud-fps'),
      extractBar: this.root.querySelector('#hud-extract-bar'),
      interactBtn: this.root.querySelector('#hud-interact-btn'),
      toast: this.root.querySelector('#hud-toast'),
      ammoNum: this.root.querySelector('#hud-ammo-num'),
      ammoMeta: this.root.querySelector('#hud-ammo-meta'),
      bagCount: this.root.querySelector('#hud-bag-count'),
      stickBase: this.root.querySelector('#stick-base'),
      stickKnob: this.root.querySelector('#stick-knob')
    };

    this.root.querySelector('#btn-raid-bag')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.toggleRaidBagModal();
    });
    this.root.querySelector('#btn-raid-hud-edit')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.openHudEditor();
    });
    this.root.querySelector('#btn-raid-gfx')?.addEventListener('click', (ev) => {
      const ultra = this.engine.toggleGraphicsQuality();
      (ev.currentTarget as HTMLElement).textContent = ultra ? 'ULTRA' : '120Hz';
      this.showToast(ultra ? 'GRAPHICS: ULTRA (HDR BLOOM + PBR)' : 'GRAPHICS: FAST (120Hz PERFORMANCE)');
    });
    this.root.querySelector('#btn-raid-gyro')?.addEventListener('click', async (ev) => {
      const enabled = await this.engine.input.toggleGyro();
      (ev.currentTarget as HTMLElement).textContent = enabled ? 'GYRO ON' : 'GYRO';
      this.showToast(enabled ? 'GYROSCOPE FINE-AIM ENABLED' : 'GYROSCOPE DISABLED');
    });
    this.root.querySelector('#btn-raid-mute')?.addEventListener('click', (ev) => {
      const next = !this.engine.audio.isMuted();
      this.engine.audio.setMuted(next);
      (ev.currentTarget as HTMLElement).textContent = next ? 'UNMUTE' : 'SFX';
    });
    this.root.querySelector('#btn-raid-fs')?.addEventListener('click', () => {
      if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.();
      else void document.exitFullscreen?.();
    });
    this.root.querySelector('#btn-raid-abort')?.addEventListener('click', () => this.engine.abortToHideout());

    // Multi-touch safe pointerdown handler on top-level .center-prompts (z-index 25 > touch-layer 15)!
    this.hudEls.interactBtn?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.engine.triggerInteract();
    });

    if (showTouch) {
      this.applyHudLayoutToDom();

      const stickEl = this.root.querySelector<HTMLElement>('#touch-stick-zone')!;
      const lookEl = this.root.querySelector<HTMLElement>('#touch-look-zone')!;
      this.engine.input.attachTouchZones(stickEl, lookEl);

      const fireBtn = this.root.querySelector<HTMLElement>('#t-btn-fire')!;
      let firePtr: number | null = null;
      let fLast = { x: 0, y: 0 };
      fireBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        fireBtn.setPointerCapture(e.pointerId);
        firePtr = e.pointerId;
        fLast = { x: e.clientX, y: e.clientY };
        this.engine.input.state.firing = true;
        fireBtn.classList.add('active');
      });
      fireBtn.addEventListener('pointermove', (e) => {
        if (e.pointerId !== firePtr) return;
        const dx = e.clientX - fLast.x;
        const dy = e.clientY - fLast.y;
        fLast = { x: e.clientX, y: e.clientY };
        const scale = this.engine.input.state.ads ? 0.55 : 1.0;
        this.engine.input.state.lookDeltaX += dx * this.engine.input.touchSensitivity * scale;
        this.engine.input.state.lookDeltaY += dy * this.engine.input.touchSensitivity * scale;
      });
      const stopFire = (e: PointerEvent) => {
        if (e.pointerId !== firePtr) return;
        firePtr = null;
        this.engine.input.state.firing = false;
        fireBtn.classList.remove('active');
      };
      fireBtn.addEventListener('pointerup', stopFire);
      fireBtn.addEventListener('pointercancel', stopFire);

      const adsBtn = this.root.querySelector<HTMLElement>('#t-btn-ads')!;
      adsBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.engine.input.state.ads = !this.engine.input.state.ads;
        adsBtn.classList.toggle('active', this.engine.input.state.ads);
      });
      this.root.querySelector('#t-btn-roll')?.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.engine.input.state.dodgePressed = true;
      });
      this.root.querySelector('#t-btn-reload')?.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.engine.input.state.reloadPressed = true;
      });
      const crouchBtn = this.root.querySelector<HTMLElement>('#t-btn-crouch')!;
      crouchBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.engine.input.state.crouch = !this.engine.input.state.crouch;
        crouchBtn.classList.toggle('active', this.engine.input.state.crouch);
      });
      this.root.querySelector('#t-btn-med')?.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.engine.triggerQuickMed();
      });
      this.root.querySelector('#t-btn-ammo')?.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.engine.cycleAmmo();
      });
      this.root.querySelector('#t-btn-truce')?.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.toggleCommsWheel();
      });
      this.root.querySelector('#t-btn-mag')?.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.engine.triggerMagCheck();
      });
    }

    this.raidHudMounted = true;
    if (this.lastHud) this.updateRaidHud(this.lastHud);
  }

  private renderRaidOverlayModal(): void {
    const slot = this.root.querySelector('#loot-modal-slot');
    if (!slot) return;

    const canBackdropDismiss = () => performance.now() - this.modalOpenedAt > 350;

    if (this.commsOpen) {
      slot.innerHTML = `
        <div class="modal-backdrop" id="loot-backdrop">
          <div class="modal-card">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <div>
                <div style="font-family:var(--font-display);font-size:16px;font-weight:700;text-transform:uppercase;">Rival Comms Diplomacy Wheel</div>
                <div style="font-family:var(--font-mono);font-size:11px;color:var(--text-muted);">Broadcast flares &amp; radio calls to autonomous Topside Rival Raiders</div>
              </div>
              <button id="btn-close-loot" class="btn btn-sm">Resume</button>
            </div>
            <div class="comms-grid">
              <button class="comms-opt" data-comms="truce">
                <strong style="font-family:var(--font-display);font-size:14px;color:#4ade80;">DON'T SHOOT! (TRUCE)</strong>
                <span style="font-size:11px;color:var(--text-muted);">Fire a green sky flare. Nearby Rival Raiders accept ceasefire and fight ARCs beside you.</span>
              </button>
              <button class="comms-opt" data-comms="rally_boss">
                <strong style="font-family:var(--font-display);font-size:14px;color:#38bdf8;">FOCUS ARC BOSS!</strong>
                <span style="font-size:11px;color:var(--text-muted);">Launch a cyan rally flare. Allied &amp; nearby Rivals converge on the ARC Bastion or Leaper.</span>
              </button>
              <button class="comms-opt" data-comms="trade_med">
                <strong style="font-family:var(--font-display);font-size:14px;color:var(--accent-amber);">TRADE MED FOR SALVAGE</strong>
                <span style="font-size:11px;color:var(--text-muted);">Offer 1 Bandage or Shield Cell to an allied Rival (&lt;26m) for a rare salvage drop cache.</span>
              </button>
              <button class="comms-opt" data-comms="warn_arc">
                <strong style="font-family:var(--font-display);font-size:14px;color:var(--accent-orange);">WARNING: ARC INBOUND</strong>
                <span style="font-size:11px;color:var(--text-muted);">Fire an amber warning flare. Allied Rivals rally to your position to cover your flank.</span>
              </button>
            </div>
          </div>
        </div>
      `;
      slot.querySelector('#btn-close-loot')?.addEventListener('click', () => this.closeAllRaidModals());
      slot.querySelector('#loot-backdrop')?.addEventListener('click', (e) => {
        if (e.target === e.currentTarget && canBackdropDismiss()) this.closeAllRaidModals();
      });
      slot.querySelectorAll<HTMLElement>('[data-comms]').forEach((b) => {
        b.addEventListener('click', () => {
          const cmd = b.dataset.comms as CommsCommand;
          this.closeAllRaidModals();
          this.engine.triggerCommsCommand(cmd);
        });
      });
      return;
    }

    if (this.raidBagOpen) {
      const bag = this.lastHud?.raidBackpack ?? [];
      const pouch = this.lastHud?.securePouch ?? [];
      slot.innerHTML = `
        <div class="modal-backdrop" id="loot-backdrop">
          <div class="modal-card">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <div>
                <div style="font-family:var(--font-display);font-size:16px;font-weight:700;text-transform:uppercase;">Tactical Rig &amp; 2×2 Secure Pouch</div>
                <div style="font-family:var(--font-mono);font-size:11px;color:var(--text-muted);">Lock mythic salvage in your 2×2 Secure Pouch so it survives KIA!</div>
              </div>
              <button id="btn-close-loot" class="btn btn-sm">Resume</button>
            </div>
            <div class="card-block">
              <div class="section-heading"><span>2×2 Death-Proof Secure Pouch (${pouch.length} items)</span></div>
              <div class="stash-grid-wrap">
                ${
                  pouch.length
                    ? pouch
                        .map(
                          (item) => `
                    <div class="loot-tile rarity-${item.rarity}">
                      <div class="loot-tile-head"><span class="loot-tile-name">${item.name}</span><span class="loot-size-tag">${item.w}×${item.h}</span></div>
                      <div style="color:var(--accent-amber);font-family:var(--font-mono);">${item.value.toLocaleString()} CR</div>
                      <button class="btn btn-sm" data-raid-pouch-to-bag="${item.id}" style="margin-top:4px;">Move to Bag</button>
                    </div>`
                        )
                        .join('')
                    : `<div style="font-size:11px;color:var(--text-muted);">Secure Pouch empty.</div>`
                }
              </div>
            </div>
            <div class="card-block">
              <div class="section-heading"><span>Raid Backpack (${bag.length} items — lost on KIA)</span></div>
              <div class="stash-grid-wrap">
                ${
                  bag.length
                    ? bag
                        .map(
                          (item) => `
                    <div class="loot-tile rarity-${item.rarity}">
                      <div class="loot-tile-head"><span class="loot-tile-name">${item.name}</span><span class="loot-size-tag">${item.w}×${item.h}</span></div>
                      <div style="color:var(--accent-amber);font-family:var(--font-mono);">${item.value.toLocaleString()} CR</div>
                      <button class="btn btn-olive btn-sm" data-raid-bag-to-pouch="${item.id}" style="margin-top:4px;">Lock in Pouch</button>
                    </div>`
                        )
                        .join('')
                    : `<div style="font-size:11px;color:var(--text-muted);">Backpack empty. Search crates or ARC wreckage!</div>`
                }
              </div>
            </div>
          </div>
        </div>
      `;
      slot.querySelector('#btn-close-loot')?.addEventListener('click', () => this.closeAllRaidModals());
      slot.querySelector('#loot-backdrop')?.addEventListener('click', (e) => {
        if (e.target === e.currentTarget && canBackdropDismiss()) this.closeAllRaidModals();
      });
      slot.querySelectorAll<HTMLElement>('[data-raid-bag-to-pouch]').forEach((b) => {
        b.addEventListener('click', () => {
          this.engine.moveRaidBagToPouch(b.dataset.raidBagToPouch!);
          this.renderRaidOverlayModal();
        });
      });
      slot.querySelectorAll<HTMLElement>('[data-raid-pouch-to-bag]').forEach((b) => {
        b.addEventListener('click', () => {
          this.engine.moveRaidPouchToBag(b.dataset.raidPouchToBag!);
          this.renderRaidOverlayModal();
        });
      });
      return;
    }

    if (!this.openContainer) {
      slot.innerHTML = '';
      return;
    }

    const c = this.openContainer;
    slot.innerHTML = `
      <div class="modal-backdrop" id="loot-backdrop">
        <div class="modal-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <div>
              <div style="font-family:var(--font-display);font-size:16px;font-weight:700;text-transform:uppercase;">${c.label}</div>
              <div style="font-family:var(--font-mono);font-size:11px;color:var(--text-muted);">Tap Take (Backpack) or Pouch (2×2 Death-Proof Secure Pouch)</div>
            </div>
            <div style="display:flex;gap:6px;flex-shrink:0;">
              ${c.items.length > 0 ? `<button id="btn-take-all-loot" class="btn btn-primary btn-sm">Take All</button>` : ''}
              <button id="btn-close-loot" class="btn btn-sm">Close</button>
            </div>
          </div>
          <div class="stash-grid-wrap">
            ${
              c.items.length
                ? c.items
                    .map(
                      (item: LootItem) => `
                  <div class="loot-tile rarity-${item.rarity}">
                    <div class="loot-tile-head">
                      <span class="loot-tile-name">${item.name}</span>
                      <span class="loot-size-tag">${item.w}×${item.h}</span>
                    </div>
                    <div style="font-size:10px;color:var(--text-muted);">${item.description}</div>
                    <div style="color:var(--accent-amber);font-family:var(--font-mono);">${item.value.toLocaleString()} CR</div>
                    <div style="display:flex;gap:5px;margin-top:4px;">
                      <button class="btn btn-primary btn-sm" data-grab-bag="${item.id}" style="flex:1;">Take</button>
                      <button class="btn btn-olive btn-sm" data-grab-pouch="${item.id}" style="flex:1;">Pouch</button>
                    </div>
                  </div>`
                    )
                    .join('')
                : `<div style="font-size:12px;color:var(--text-muted);">Container picked clean.</div>`
            }
          </div>
        </div>
      </div>
    `;

    slot.querySelector('#btn-take-all-loot')?.addEventListener('click', () => {
      for (const item of [...c.items]) {
        this.engine.grabItemFromContainer(c.id, item.id, false);
      }
      if (c.items.length === 0) {
        this.closeAllRaidModals();
      } else {
        this.renderRaidOverlayModal();
      }
    });
    slot.querySelector('#btn-close-loot')?.addEventListener('click', () => this.closeAllRaidModals());
    slot.querySelector('#loot-backdrop')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget && canBackdropDismiss()) this.closeAllRaidModals();
    });
    slot.querySelectorAll<HTMLElement>('[data-grab-bag]').forEach((b) => {
      b.addEventListener('click', () => {
        this.engine.grabItemFromContainer(c.id, b.dataset.grabBag!, false);
        if (c.items.length === 0) this.closeAllRaidModals();
        else this.renderRaidOverlayModal();
      });
    });
    slot.querySelectorAll<HTMLElement>('[data-grab-pouch]').forEach((b) => {
      b.addEventListener('click', () => {
        this.engine.grabItemFromContainer(c.id, b.dataset.grabPouch!, true);
        if (c.items.length === 0) this.closeAllRaidModals();
        else this.renderRaidOverlayModal();
      });
    });
  }

  private renderDebrief(): void {
    const s = this.raidSummary;
    if (!s) return;
    const isExt = s.outcome === 'EXTRACTED';
    const weatherLabel =
      s.weather === 'cold_snap'
        ? 'COLD SNAP'
        : s.weather === 'hurricane'
          ? 'HURRICANE'
          : 'GOLDEN RUST BELT';
    const alertHtml = this.cloudMessage
      ? `<div class="alert-banner" role="alert">
          ${this.cloudMessage}
          ${this.popupFallbackUrl ? ` <a href="${this.popupFallbackUrl}" target="_blank" rel="noopener noreferrer" style="color:var(--accent-amber);font-weight:700;text-decoration:underline;margin-left:6px;">Open in Browser to Sign In</a>` : ''}
        </div>`
      : '';

    this.root.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div style="border-bottom:1px solid var(--border-steel);padding-bottom:10px;">
            <div style="font-family:var(--font-mono);font-size:11px;color:${isExt ? 'var(--accent-olive)' : 'var(--accent-crimson)'};letter-spacing:0.12em;">
              TOPSIDE AFTER-ACTION REPORT · ${s.mode.toUpperCase()} · ${weatherLabel}
            </div>
            <h2 style="margin:4px 0 0 0;font-family:var(--font-display);font-size:24px;letter-spacing:0.08em;">
              ${isExt ? 'ASCENDER EXTRACTION COMPLETE' : 'KILLED IN ACTION'}
            </h2>
            ${s.causeOfDeath ? `<div style="font-size:12px;color:var(--text-muted);margin-top:4px;">Cause: ${s.causeOfDeath}</div>` : ''}
          </div>

          ${alertHtml}

          <div class="option-grid">
            <div class="card-block">
              <span class="brand-sub">DURATION</span>
              <strong style="font-family:var(--font-mono);font-size:16px;">${formatClock(s.durationSec)}</strong>
            </div>
            <div class="card-block">
              <span class="brand-sub">ARC KILLS</span>
              <strong style="font-family:var(--font-mono);font-size:16px;">${s.arcKills}</strong>
            </div>
            <div class="card-block">
              <span class="brand-sub">RIVALS / TRUCES</span>
              <strong style="font-family:var(--font-mono);font-size:16px;">${s.rivalKills} / ${s.trucesFormed}</strong>
            </div>
            <div class="card-block">
              <span class="brand-sub">LOOT HAUL</span>
              <strong style="font-family:var(--font-mono);font-size:16px;color:var(--accent-amber);">${s.lootValue.toLocaleString()} CR</strong>
            </div>
          </div>

          ${
            s.insurancePayout > 0
              ? `<div class="card-block" style="border-color:var(--accent-olive);">
                   <div style="font-family:var(--font-mono);font-size:12px;color:var(--accent-olive);">
                     ✓ VITTORE INSURANCE RECOVERY: +${s.insurancePayout.toLocaleString()} CR credited to your Speranza balance!
                   </div>
                 </div>`
              : ''
          }

          ${
            this.completedContractsLastRaid.length > 0
              ? `<div class="card-block" style="border-color:var(--accent-amber);">
                   <div class="section-heading"><span>Trader Contracts Ready to Claim!</span></div>
                   <div style="font-size:12px;color:var(--text-bone);">${this.completedContractsLastRaid.join(' · ')}</div>
                 </div>`
              : ''
          }

          <div class="card-block">
            <div class="section-heading"><span>Secured Salvage</span><span>+${s.xpEarned} XP</span></div>
            <div style="font-size:12px;color:var(--text-muted);">
              ${isExt ? `Extracted <strong>${s.extractedLoot.length}</strong> backpack items (packed into your 8×6 Grid Stash) + <strong>${s.securedLoot.length}</strong> Secure Pouch items.` : `Backpack lost on Topside. Your <strong>${s.securedLoot.length}</strong> Secure Pouch items survived!`}
            </div>
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button id="btn-debrief-cloud" class="btn btn-primary" style="flex:1;">
              ${this.user ? 'Save to Cloud Vault &amp; Return' : 'Sign in with Google &amp; Save'}
            </button>
            <button id="btn-debrief-local" class="btn" style="flex:1;">Continue to Hideout</button>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-debrief-cloud')?.addEventListener('click', () => {
      void this.actions.onReturnToHideoutAfterRaid(true);
    });
    this.root.querySelector('#btn-debrief-local')?.addEventListener('click', () => {
      void this.actions.onReturnToHideoutAfterRaid(false);
    });
  }
}
