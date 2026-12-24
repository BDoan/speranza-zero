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
  AmmoId,
  BarrelId,
  BodyHealthState,
  LootItem,
  MagId,
  MuzzleId,
  OpticId,
  RaiderProfileData,
  RaidLogEntry,
  RaidMode,
  RaidResultSummary,
  WeaponPlatformId
} from '../types/game';

export interface UiActions {
  onDeploy: (mode: RaidMode) => void;
  onProfileChanged: (profile: RaiderProfileData) => void;
  onSaveToCloud: () => Promise<void>;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onReturnToHideoutAfterRaid: (saveCloud: boolean) => Promise<void>;
}

type HideoutTab = 'deploy' | 'gunsmith' | 'stash' | 'controls';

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
  private selectedMode: RaidMode = 'pvpve';
  private viewMode: 'hideout' | 'raid' | 'debrief' = 'hideout';
  private cloudMessage: string | null = null;
  private popupFallbackUrl: string | null = null;
  private showTouchControlsOverride: boolean | null = null;

  private openContainer: LootContainer | null = null;
  private raidSummary: RaidResultSummary | null = null;
  private lastHud: HudTelemetry | null = null;

  // Live Raid DOM refs (avoids tearing down touch listeners at 20Hz!)
  private raidHudMounted = false;
  private hudEls: Record<string, HTMLElement | null> = {};
  private toastTimeout: number | null = null;
  private hitTimeout: number | null = null;
  private dmgTimeout: number | null = null;

  constructor(root: HTMLElement, engine: SperanzaEngine, initialProfile: RaiderProfileData, actions: UiActions) {
    this.root = root;
    this.engine = engine;
    this.profile = initialProfile;
    this.actions = actions;
    this.render();
  }

  public setProfile(p: RaiderProfileData): void {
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
    this.raidHudMounted = false;
    this.render();
  }

  public showHideout(): void {
    this.viewMode = 'hideout';
    this.openContainer = null;
    this.raidSummary = null;
    this.raidHudMounted = false;
    this.engine.enterHideoutMode(this.profile.loadout.weapon);
    this.render();
  }

  public showDebrief(summary: RaidResultSummary): void {
    this.viewMode = 'debrief';
    this.raidSummary = summary;
    this.openContainer = null;
    this.raidHudMounted = false;
    this.render();
  }

  public openLootSheet(container: LootContainer): void {
    this.openContainer = container;
    if (document.pointerLockElement) document.exitPointerLock();
    this.renderLootModal();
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
      this.hudEls.bagCount.textContent = `LOOT ${hud.raidBackpack.length + hud.securePouch.length} · ${totalVal.toLocaleString()} CR`;
    }

    // Reticle / ADS Scope Overlay
    if (this.hudEls.hipReticle && this.hudEls.holoReticle && this.hudEls.scopeOverlay) {
      const show4x = hud.adsActive && hud.opticId === 'scope4x';
      const showHolo = hud.adsActive && hud.opticId === 'holo';
      this.hudEls.scopeOverlay.style.display = show4x ? 'grid' : 'none';
      this.hudEls.holoReticle.style.display = showHolo ? 'grid' : 'none';
      this.hudEls.hipReticle.style.display = !show4x && !showHolo ? 'block' : 'none';
    }

    // Extraction & Channeling bars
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

    // Nearby Interact Banner
    if (this.hudEls.interactBtn) {
      if (hud.nearbyPrompt) {
        this.hudEls.interactBtn.style.display = 'block';
        this.hudEls.interactBtn.textContent = `[F / TAP] ${hud.nearbyPrompt.label}`;
      } else {
        this.hudEls.interactBtn.style.display = 'none';
      }
    }

    // Virtual Thumbstick visual sync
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

  private renderHideout(): void {
    const stats = computeWeaponStats(this.profile.loadout.weapon);
    const ff = detectFormFactor();
    const formLabel = ff === 'fold-cover' ? 'FOLD 7 COVER MODE' : ff === 'fold-unfolded' ? 'FOLD 7 UNFOLDED' : 'DESKTOP / CROSS-PLAY';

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

      leftContent = `
        <div class="card-block">
          <div class="section-heading"><span>Sector 01 — Dam Overlook</span><span style="color:var(--accent-amber)">12:00 RAID</span></div>
          <p style="margin:0;font-size:12px;color:var(--text-muted);line-height:1.45;">
            Sun-bleached Italian hydroelectric ruins patrolled by procedural ARC <strong>Ticks</strong>, rotor-breakable <strong>Wasps</strong>, an apex <strong>Leaper</strong>, and autonomous <strong>Rival Raiders</strong>.
          </p>
          <div class="option-grid" style="margin-top:4px;">
            <button class="opt-btn ${this.selectedMode === 'pvpve' ? 'selected' : ''}" data-mode="pvpve">
              <span class="opt-name">Standard PvPvE</span>
              <span class="opt-meta">Hostile Rivals · Truce Enabled</span>
            </button>
            <button class="opt-btn ${this.selectedMode === 'ceasefire' ? 'selected' : ''}" data-mode="ceasefire">
              <span class="opt-name">Ceasefire PvE</span>
              <span class="opt-meta">Allied Raiders · Heavy ARCs</span>
            </button>
          </div>
          <button id="btn-deploy" class="btn btn-primary" style="width:100%;padding:13px;font-size:15px;margin-top:4px;">
            DEPLOY TOPSIDE — ${this.selectedMode === 'ceasefire' ? 'CEASEFIRE PvE' : 'STANDARD PvPvE'}
          </button>
        </div>

        <div class="card-block">
          <div class="section-heading"><span>Active Loadout Readiness</span><span>CLASS ${this.profile.loadout.armorClass} PLATE</span></div>
          <div style="font-family:var(--font-mono);font-size:12px;display:flex;flex-direction:column;gap:4px;">
            <div><strong>Weapon:</strong> ${stats.name} (${AMMO_SPECS[this.profile.loadout.weapon.ammo].short})</div>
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
          <div class="section-heading"><span>Platform Chassis</span><span>${stats.caliber}</span></div>
          <div class="option-grid">
            ${(Object.keys(PLATFORMS) as WeaponPlatformId[])
              .map(
                (id) => `<button class="opt-btn ${b.platform === id ? 'selected' : ''}" data-slot="platform" data-val="${id}">
                  <span class="opt-name">${PLATFORMS[id].name}</span>
                  <span class="opt-meta">${PLATFORMS[id].rpm} RPM · ${PLATFORMS[id].caliber}</span>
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
                  <span class="opt-meta">${MAGS[id].cap} Rds</span>
                </button>`
              )
              .join('')}
          </div>
        </div>
      `;
    } else if (this.activeTab === 'stash') {
      const pouchUsed = this.profile.securePouch.reduce((s, i) => s + i.w * i.h, 0);
      leftContent = `
        <div class="card-block">
          <div class="section-heading"><span>Armor &amp; Shield Quartermaster</span><span>${this.profile.credits.toLocaleString()} CR</span></div>
          <div class="option-grid">
            <button class="opt-btn ${this.profile.loadout.armorClass === 3 ? 'selected' : ''}" data-buy="armor3">
              <span class="opt-name">Class 3 Plate</span>
              <span class="opt-meta">Standard · Free</span>
            </button>
            <button class="opt-btn ${this.profile.loadout.armorClass === 4 ? 'selected' : ''}" data-buy="armor4">
              <span class="opt-name">Class 4 Ceramic</span>
              <span class="opt-meta">2,500 CR</span>
            </button>
            <button class="opt-btn ${this.profile.loadout.armorClass === 5 ? 'selected' : ''}" data-buy="armor5">
              <span class="opt-name">Class 5 Titan</span>
              <span class="opt-meta">5,500 CR</span>
            </button>
          </div>
          <div class="option-grid">
            <button class="opt-btn ${this.profile.loadout.shieldTier === 2 ? 'selected' : ''}" data-buy="shield2">
              <span class="opt-name">Shield Mk.II (90)</span>
              <span class="opt-meta">Equipped / Free</span>
            </button>
            <button class="opt-btn ${this.profile.loadout.shieldTier === 3 ? 'selected' : ''}" data-buy="shield3">
              <span class="opt-name">Shield Mk.III (125)</span>
              <span class="opt-meta">4,200 CR</span>
            </button>
            <button class="opt-btn" data-buy="restock_meds">
              <span class="opt-name">Restock Meds</span>
              <span class="opt-meta">1,200 CR Full Kit</span>
            </button>
          </div>
        </div>

        <div class="card-block">
          <div class="section-heading"><span>2×2 Death-Proof Secure Pouch</span><span>${pouchUsed}/4 SLOTS</span></div>
          <div class="stash-grid-wrap">
            ${
              this.profile.securePouch.length
                ? this.profile.securePouch
                    .map(
                      (item) => `
                <div class="loot-tile rarity-${item.rarity}">
                  <div class="loot-tile-head">
                    <span class="loot-tile-name">${item.name}</span>
                    <span class="loot-size-tag">${item.w}×${item.h}</span>
                  </div>
                  <div style="color:var(--accent-amber);font-family:var(--font-mono);">${item.value.toLocaleString()} CR</div>
                  <div style="display:flex;gap:4px;margin-top:4px;">
                    <button class="btn btn-sm" data-move-stash="${item.id}" style="flex:1;">To Stash</button>
                  </div>
                </div>`
                    )
                    .join('')
                : `<div style="font-size:11px;color:var(--text-muted);">Secure Pouch empty. Items here survive KIA!</div>`
            }
          </div>
        </div>

        <div class="card-block">
          <div class="section-heading"><span>Speranza Grid Stash (${this.profile.stash.length} Items)</span><button class="btn btn-sm" id="btn-donate-caravan">Donate 1 Core to Caravan</button></div>
          <div class="stash-grid-wrap">
            ${
              this.profile.stash.length
                ? this.profile.stash
                    .map(
                      (item) => `
                <div class="loot-tile rarity-${item.rarity}">
                  <div class="loot-tile-head">
                    <span class="loot-tile-name">${item.name}</span>
                    <span class="loot-size-tag">${item.w}×${item.h}</span>
                  </div>
                  <div style="color:var(--accent-amber);font-family:var(--font-mono);">${item.value.toLocaleString()} CR</div>
                  <div style="display:flex;gap:4px;margin-top:4px;">
                    <button class="btn btn-sm" data-sell="${item.id}" style="flex:1;">Sell</button>
                    <button class="btn btn-sm" data-to-pouch="${item.id}" style="flex:1;">Pouch</button>
                  </div>
                </div>`
                    )
                    .join('')
                : `<div style="font-size:11px;color:var(--text-muted);">Stash empty. Extract salvage from Dam Overlook!</div>`
            }
          </div>
        </div>
      `;
    } else {
      leftContent = `
        <div class="card-block">
          <div class="section-heading"><span>Galaxy Z Fold 7 &amp; Cross-Control Guide</span><span>${formLabel}</span></div>
          <div style="font-size:12px;color:var(--text-muted);line-height:1.55;display:flex;flex-direction:column;gap:8px;">
            <div><strong style="color:var(--text-bone);">Unfolded 8.0" Touch:</strong> Left-side floating thumbstick (push outer ring to sprint), right-side drag to look, lower-right thumb arc for Fire, ADS Optic Zoom, Dodge Roll, Reload, Quick Med, Ammo Swap, and Truce Signal.</div>
            <div><strong style="color:var(--text-bone);">Gyroscope Fine-Aim:</strong> Toggle <em>GYRO</em> in raid for subtle tilt micro-aiming while zoomed into Holo or 4× scopes.</div>
            <div><strong style="color:var(--text-bone);">Bluetooth / USB-C Gamepad:</strong> Automatically active (Backbone, GameSir, Xbox, PS5). Left Stick move, Right Stick look, RT Fire, LT ADS, B Roll, X Reload/Loot, Y Cycle Ammo, D-Pad Med/Truce/Mag-Check.</div>
            <div><strong style="color:var(--text-bone);">Desktop KBM:</strong> Click viewport to lock pointer. <code>WASD</code> Move, <code>Shift</code> Sprint, <code>Space</code> Dodge Roll, <code>C</code> Crouch, <code>LMB</code> Fire, <code>RMB</code> ADS, <code>R</code> Reload, <code>T</code> Mag Check, <code>H</code> Smart Med, <code>Q</code> Cycle Ammo, <code>F</code> Loot/Extract, <code>G</code> Signal Truce.</div>
          </div>
          <button id="btn-toggle-touch-preview" class="btn btn-sm" style="margin-top:6px;">
            ${this.showTouchControlsOverride ? 'Touch Overlay: Forced ON' : 'Touch Overlay: Auto-Detect (Click to Force ON)'}
          </button>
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
              <div class="brand-sub">Bunker Hideout · ${formLabel} · ${this.profile.callsign}</div>
            </div>
          </div>
          <div class="topbar-meta">
            <div class="stat-chip"><span class="label">CR</span>${this.profile.credits.toLocaleString()}</div>
            <div class="stat-chip"><span class="label">LVL</span>${this.profile.level}</div>
            <div class="stat-chip"><span class="label">EXT</span>${this.profile.raidsCompleted}</div>
            ${authSection}
          </div>
        </header>

        ${alertHtml}

        <nav class="hideout-tabs" role="tablist">
          <button class="hideout-tab ${this.activeTab === 'deploy' ? 'active' : ''}" data-tab="deploy">Deploy Topside</button>
          <button class="hideout-tab ${this.activeTab === 'gunsmith' ? 'active' : ''}" data-tab="gunsmith">3D Gunsmith</button>
          <button class="hideout-tab ${this.activeTab === 'stash' ? 'active' : ''}" data-tab="stash">Grid Stash &amp; Rig</button>
          <button class="hideout-tab ${this.activeTab === 'controls' ? 'active' : ''}" data-tab="controls">Fold 7 Controls</button>
        </nav>

        <main class="hideout-body">
          <section class="panel-scroll">${leftContent}</section>
          <aside class="viewport-spacer">
            <div style="align-self:flex-end;font-family:var(--font-mono);font-size:11px;color:var(--text-muted);background:rgba(14,16,19,0.7);padding:5px 10px;border-radius:6px;border:1px solid var(--border-steel);">
              LIVE PROCEDURAL 3D WEAPON BAY
            </div>
            <div class="weapon-stage-hud">
              <div class="section-heading" style="margin-bottom:8px;">
                <span style="color:var(--text-bone);">${stats.name}</span>
                <span style="color:var(--accent-orange);">${AMMO_SPECS[this.profile.loadout.weapon.ammo].short}</span>
              </div>
              <div style="display:flex;flex-direction:column;gap:6px;">
                <div class="stat-bar-row"><span>Flesh Dmg</span><div class="stat-track"><div class="stat-fill" style="width:${Math.min(100, stats.fleshDamage)}%"></div></div><span>${stats.fleshDamage}</span></div>
                <div class="stat-bar-row"><span>Armor Pen</span><div class="stat-track"><div class="stat-fill amber" style="width:${Math.min(100, stats.penPower * 1.8)}%"></div></div><span>${stats.penPower}</span></div>
                <div class="stat-bar-row"><span>Shield Mult</span><div class="stat-track"><div class="stat-fill shield" style="width:${Math.min(100, stats.shieldMult * 50)}%"></div></div><span>${stats.shieldMult}×</span></div>
                <div class="stat-bar-row"><span>Ergonomics</span><div class="stat-track"><div class="stat-fill olive" style="width:${stats.ergonomics}%"></div></div><span>${stats.ergonomics}</span></div>
                <div class="stat-bar-row"><span>Noise Rad</span><div class="stat-track"><div class="stat-fill" style="width:${Math.min(100, stats.noiseRadius)}%"></div></div><span>${stats.noiseRadius}m</span></div>
              </div>
            </div>
          </aside>
        </main>
      </div>
    `;

    this.bindHideoutEvents();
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

    this.root.querySelector('#btn-deploy')?.addEventListener('click', () => {
      this.actions.onDeploy(this.selectedMode);
    });

    this.root.querySelector('#btn-signin')?.addEventListener('click', () => void this.actions.onSignIn());
    this.root.querySelector('#btn-sync-cloud')?.addEventListener('click', () => void this.actions.onSaveToCloud());
    this.root.querySelector('#btn-signout')?.addEventListener('click', () => void this.actions.onSignOut());

    this.root.querySelector('#btn-toggle-touch-preview')?.addEventListener('click', () => {
      this.showTouchControlsOverride = !this.showTouchControlsOverride;
      this.render();
    });

    // Gunsmith live slot swaps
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

    // Quartermaster purchases
    this.root.querySelectorAll<HTMLElement>('[data-buy]').forEach((el) => {
      el.addEventListener('click', () => {
        const buy = el.dataset.buy;
        if (buy === 'armor3') this.profile.loadout.armorClass = 3;
        else if (buy === 'armor4' && this.profile.credits >= 2500) {
          this.profile.credits -= 2500;
          this.profile.loadout.armorClass = 4;
        } else if (buy === 'armor5' && this.profile.credits >= 5500) {
          this.profile.credits -= 5500;
          this.profile.loadout.armorClass = 5;
        } else if (buy === 'shield2') this.profile.loadout.shieldTier = 2;
        else if (buy === 'shield3' && this.profile.credits >= 4200) {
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

    // Sell / Secure Pouch transfers
    this.root.querySelectorAll<HTMLElement>('[data-sell]').forEach((el) => {
      el.addEventListener('click', () => {
        const id = el.dataset.sell!;
        const idx = this.profile.stash.findIndex((i) => i.id === id);
        if (idx !== -1) {
          this.profile.credits += this.profile.stash[idx].value;
          this.profile.stash.splice(idx, 1);
          this.actions.onProfileChanged(this.profile);
          this.render();
        }
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-to-pouch]').forEach((el) => {
      el.addEventListener('click', () => {
        const id = el.dataset.toPouch!;
        const idx = this.profile.stash.findIndex((i) => i.id === id);
        if (idx === -1) return;
        const item = this.profile.stash[idx];
        const used = this.profile.securePouch.reduce((s, i) => s + i.w * i.h, 0);
        if (used + item.w * item.h > 4) {
          this.cloudMessage = 'Secure Pouch full (2×2 / 4 slots max). Move an item back to Stash first.';
          this.render();
          return;
        }
        this.profile.stash.splice(idx, 1);
        this.profile.securePouch.push({ ...item, inSecurePouch: true });
        this.actions.onProfileChanged(this.profile);
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-move-stash]').forEach((el) => {
      el.addEventListener('click', () => {
        const id = el.dataset.moveStash!;
        const idx = this.profile.securePouch.findIndex((i) => i.id === id);
        if (idx !== -1) {
          const item = this.profile.securePouch.splice(idx, 1)[0];
          item.inSecurePouch = false;
          this.profile.stash.push(item);
          this.actions.onProfileChanged(this.profile);
          this.render();
        }
      });
    });

    this.root.querySelector('#btn-donate-caravan')?.addEventListener('click', () => {
      const idx = this.profile.stash.findIndex((i) => i.category === 'arc_core');
      if (idx !== -1) {
        this.profile.stash.splice(idx, 1);
        this.profile.hideout.caravanParts += 1;
        this.profile.xp += 300;
        if (this.profile.hideout.caravanParts >= this.profile.hideout.caravanGoal) {
          this.profile.hideout.expeditionsCompleted += 1;
          this.profile.hideout.caravanParts = 0;
          this.profile.credits += 12000;
          this.cloudMessage = 'CARAVAN EXPEDITION COMPLETE! +12,000 CR & Expedition Prestige +1!';
        }
        this.actions.onProfileChanged(this.profile);
        this.render();
      } else {
        this.cloudMessage = 'Need an ARC Core item in Stash to contribute to your Expedition Caravan.';
        this.render();
      }
    });
  }

  private mountRaidHud(): void {
    const showTouch =
      this.showTouchControlsOverride === true ||
      detectFormFactor() !== 'desktop';

    this.root.innerHTML = `
      <div id="damage-vignette" class="damage-vignette"></div>
      <div id="scope-overlay" class="scope4x-overlay" style="display:none;"><div class="scope4x-ring"></div></div>

      <div class="crosshair-wrap">
        <div id="hip-reticle" class="hip-reticle">
          <span class="t"></span><span class="b"></span><span class="l"></span><span class="r"></span><span class="dot"></span>
        </div>
        <div id="holo-reticle" class="ads-holo" style="display:none;"></div>
      </div>
      <div id="hitmarker" class="hitmarker"></div>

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

          <div class="compass-bar">
            <span id="hud-compass" class="compass-deg">000° N</span>
            <span id="hud-timer" class="raid-timer">12:00</span>
            <span id="hud-kills" style="color:var(--text-muted);font-size:11px;">ARC 0 · RIVAL 0</span>
            <span id="hud-fps" style="color:var(--text-dim);font-size:10px;">60 FPS</span>
          </div>

          <div class="interactive" style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;">
            <button id="btn-raid-gyro" class="btn btn-sm">${this.engine.input.gyroEnabled ? 'GYRO ON' : 'GYRO'}</button>
            <button id="btn-raid-mute" class="btn btn-sm">${this.engine.audio.isMuted() ? 'UNMUTE' : 'SFX'}</button>
            <button id="btn-raid-fs" class="btn btn-sm">FULL</button>
            <button id="btn-raid-abort" class="btn btn-danger btn-sm">EXIT</button>
          </div>
        </div>

        <div class="center-prompts">
          <div id="hud-extract-bar" style="display:none;background:rgba(14,16,19,0.88);border:1px solid var(--border-strong);border-radius:8px;padding:8px 14px;min-width:240px;"></div>
          <button id="hud-interact-btn" class="interact-banner" style="display:none;"></button>
          <div id="hud-toast" class="event-toast" style="display:none;"></div>
        </div>

        <div class="weapon-hud">
          <div>
            <span id="hud-ammo-num" class="ammo-big">30</span>
            <span id="hud-ammo-meta" style="font-size:11px;color:var(--text-muted);">/150 · FMJ</span>
          </div>
          <div style="border-left:1px solid var(--border-steel);padding-left:12px;font-size:11px;color:var(--accent-amber);" id="hud-bag-count">
            LOOT 0 · 0 CR
          </div>
          ${
            !showTouch
              ? `<div style="border-left:1px solid var(--border-steel);padding-left:12px;font-size:10px;color:var(--text-muted);">
                  CLICK LOCK · WASD · RMB ADS · SPACE ROLL · H MED · Q AMMO · G TRUCE · F LOOT
                </div>`
              : ''
          }
        </div>
      </div>

      ${
        showTouch
          ? `
        <div class="touch-layer">
          <div id="touch-stick-zone" class="stick-zone"></div>
          <div id="touch-look-zone" class="look-zone"></div>
          <div id="stick-base" class="stick-base" style="display:none;"><div id="stick-knob" class="stick-knob"></div></div>

          <div class="left-quick-actions">
            <button id="t-btn-med" class="t-pill">MED [H]</button>
            <button id="t-btn-ammo" class="t-pill">AMMO [Q]</button>
            <button id="t-btn-truce" class="t-pill">TRUCE [G]</button>
            <button id="t-btn-mag" class="t-pill">MAG CHK</button>
          </div>

          <div class="touch-cluster">
            <button id="t-btn-ads" class="t-btn">ADS</button>
            <button id="t-btn-reload" class="t-btn">RLD</button>
            <button id="t-btn-crouch" class="t-btn">CRCH</button>
            <button id="t-btn-roll" class="t-btn">ROLL</button>
            <button id="t-btn-fire" class="t-btn t-btn-fire">FIRE</button>
          </div>
        </div>
      `
          : ''
      }
      <div id="loot-modal-slot"></div>
    `;

    this.hudEls = {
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

    // Wire Top HUD Buttons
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
      if (!document.fullscreenElement) {
        void document.documentElement.requestFullscreen?.();
      } else {
        void document.exitFullscreen?.();
      }
    });
    this.root.querySelector('#btn-raid-abort')?.addEventListener('click', () => this.engine.abortToHideout());
    this.hudEls.interactBtn?.addEventListener('click', () => this.engine.triggerInteract());

    // Wire Fold 7 Multi-Touch Controls
    if (showTouch) {
      const stickEl = this.root.querySelector<HTMLElement>('#touch-stick-zone')!;
      const lookEl = this.root.querySelector<HTMLElement>('#touch-look-zone')!;
      this.engine.input.attachTouchZones(stickEl, lookEl);

      // Fire button also allows drag-to-aim while holding fire!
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
      this.root.querySelector('#t-btn-med')?.addEventListener('click', () => this.engine.triggerQuickMed());
      this.root.querySelector('#t-btn-ammo')?.addEventListener('click', () => this.engine.cycleAmmo());
      this.root.querySelector('#t-btn-truce')?.addEventListener('click', () => this.engine.triggerTruceSignal());
      this.root.querySelector('#t-btn-mag')?.addEventListener('click', () => this.engine.triggerMagCheck());
    }

    this.raidHudMounted = true;
    if (this.lastHud) this.updateRaidHud(this.lastHud);
  }

  private renderLootModal(): void {
    const slot = this.root.querySelector('#loot-modal-slot');
    if (!slot) return;
    if (!this.openContainer) {
      slot.innerHTML = '';
      return;
    }
    const c = this.openContainer;
    slot.innerHTML = `
      <div class="modal-backdrop" id="loot-backdrop">
        <div class="modal-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div>
              <div style="font-family:var(--font-display);font-size:16px;font-weight:700;text-transform:uppercase;">${c.label}</div>
              <div style="font-family:var(--font-mono);font-size:11px;color:var(--text-muted);">Tap Take (Backpack) or Secure (2×2 Death-Proof Pouch)</div>
            </div>
            <button id="btn-close-loot" class="btn btn-sm">Close</button>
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

    slot.querySelector('#btn-close-loot')?.addEventListener('click', () => {
      this.openContainer = null;
      this.renderLootModal();
    });
    slot.querySelector('#loot-backdrop')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) {
        this.openContainer = null;
        this.renderLootModal();
      }
    });
    slot.querySelectorAll<HTMLElement>('[data-grab-bag]').forEach((b) => {
      b.addEventListener('click', () => {
        this.engine.grabItemFromContainer(c.id, b.dataset.grabBag!, false);
        this.renderLootModal();
      });
    });
    slot.querySelectorAll<HTMLElement>('[data-grab-pouch]').forEach((b) => {
      b.addEventListener('click', () => {
        this.engine.grabItemFromContainer(c.id, b.dataset.grabPouch!, true);
        this.renderLootModal();
      });
    });
  }

  private renderDebrief(): void {
    const s = this.raidSummary;
    if (!s) return;
    const isExt = s.outcome === 'EXTRACTED';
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
              TOPSIDE AFTER-ACTION REPORT · ${s.mode.toUpperCase()}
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

          <div class="card-block">
            <div class="section-heading"><span>Secured Salvage</span><span>+${s.xpEarned} XP</span></div>
            <div style="font-size:12px;color:var(--text-muted);">
              ${isExt ? `Extracted <strong>${s.extractedLoot.length}</strong> backpack items + <strong>${s.securedLoot.length}</strong> Secure Pouch items.` : `Backpack lost on Topside. Your <strong>${s.securedLoot.length}</strong> Secure Pouch items survived!`}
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
