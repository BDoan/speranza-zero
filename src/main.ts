import './styles/main.css';
import { User } from 'firebase/auth';
import { SperanzaEngine } from './engine/raidEngine';
import { SperanzaUiController } from './ui/appUi';
import {
  ensureLocalhostRedirect,
  recordRaidLogToCloud,
  saveProfileToCloud,
  signInWithGoogle,
  signOutRaider,
  subscribeToCloudState
} from './cloud/firebase';
import { applyRaidSummaryToContracts } from './systems/hideoutData';
import { normalizeGridItems, POUCH_COLS, POUCH_ROWS, STASH_COLS, STASH_ROWS } from './systems/stashGrid';
import { createDefaultProfile, RaiderProfileData, RaidMode, RaidResultSummary, WeatherCondition } from './types/game';

ensureLocalhostRedirect();

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui-root') as HTMLElement;

let profile: RaiderProfileData = createDefaultProfile();
let lastSummary: RaidResultSummary | null = null;
let currentUser: User | null = null;
let ui: SperanzaUiController;

const engine = new SperanzaEngine(canvas, {
  onHudUpdate: (hud) => ui?.updateRaidHud(hud),
  onToast: (msg) => ui?.showToast(msg),
  onHitMarker: (kind) => ui?.flashHitMarker(kind),
  onDamageFlash: (color) => ui?.flashDamage(color),
  onOpenLootContainer: (container) => ui?.openLootSheet(container),
  onOpenCommsWheel: () => ui?.toggleCommsWheel(),
  onRaidFinished: (summary) => {
    lastSummary = summary;
    const newlyCompleted = applySummaryToProfile(summary);
    ui.showDebrief(summary, newlyCompleted);
  }
});

function applySummaryToProfile(summary: RaidResultSummary): string[] {
  profile.xp += summary.xpEarned;
  profile.level = Math.max(1, 1 + Math.floor(profile.xp / 1500));
  profile.arcKills += summary.arcKills;
  profile.rivalEncounters += summary.rivalKills + summary.trucesFormed;

  if (summary.outcome === 'EXTRACTED') {
    profile.raidsCompleted += 1;
    profile.stash.push(...summary.extractedLoot);
    profile.stash = normalizeGridItems(profile.stash, STASH_COLS, STASH_ROWS);
  } else {
    profile.raidsKia += 1;
    if (summary.insurancePayout > 0) {
      profile.credits += summary.insurancePayout;
    }
  }
  // Reset one-raid insurance flag after each deployment
  profile.loadout.insured = false;
  profile.securePouch = normalizeGridItems(
    summary.securedLoot.map((i) => ({ ...i, inSecurePouch: true })),
    POUCH_COLS,
    POUCH_ROWS
  );
  const newlyCompleted = applyRaidSummaryToContracts(profile, summary);
  profile.updatedAt = new Date().toISOString();
  return newlyCompleted;
}

ui = new SperanzaUiController(uiRoot, engine, profile, {
  onDeploy: (mode: RaidMode, weather: WeatherCondition) => {
    ui.showRaidHud();
    engine.startRaid(profile.loadout, profile.securePouch, mode, weather);
  },
  onProfileChanged: (updated) => {
    profile = updated;
  },
  onSignIn: async () => {
    const res = await signInWithGoogle();
    if (res.user) {
      currentUser = res.user;
      ui.setAuthState(res.user, 'Signed in to Speranza Cloud Vault.', null);
    } else if (res.popupBlocked) {
      ui.setAuthState(null, res.errorMessage || 'Popup blocked.', res.standaloneUrl || null);
    } else if (res.errorMessage) {
      ui.setAuthState(null, res.errorMessage, null);
    }
  },
  onSignOut: async () => {
    await signOutRaider();
    currentUser = null;
    ui.setAuthState(null, 'Signed out. Session progress remains active until reload.', null);
  },
  onSaveToCloud: async () => {
    try {
      const res = await saveProfileToCloud(profile);
      if (res.saved) {
        currentUser = res.user;
        ui.setAuthState(res.user, 'Speranza Stash, Contracts & Gunsmith synced to Cloud Vault.', null);
      } else if (res.popupBlocked) {
        ui.setAuthState(currentUser, res.errorMessage || 'Sign-in required to save.', res.standaloneUrl || null);
      } else if (res.errorMessage) {
        ui.setAuthState(currentUser, res.errorMessage, null);
      }
    } catch (err) {
      ui.setAuthState(currentUser, err instanceof Error ? err.message : 'Cloud sync error.', null);
    }
  },
  onReturnToHideoutAfterRaid: async (saveCloud: boolean) => {
    if (saveCloud && lastSummary) {
      try {
        const res = await saveProfileToCloud(profile);
        if (!res.saved) {
          ui.setAuthState(
            res.user,
            res.errorMessage || 'Sign in with Google to save your raid haul to Cloud Vault.',
            res.standaloneUrl || null
          );
          return;
        }
        currentUser = res.user;
        await recordRaidLogToCloud({
          mapId: lastSummary.mapId,
          mode: lastSummary.mode,
          outcome: lastSummary.outcome,
          durationSec: lastSummary.durationSec,
          lootValue: lastSummary.lootValue,
          arcKills: lastSummary.arcKills,
          rivalKills: lastSummary.rivalKills,
          trucesFormed: lastSummary.trucesFormed
        });
        ui.setAuthState(res.user, 'Raid debrief, contracts & loot haul synced to Cloud Vault.', null);
      } catch (err) {
        ui.setAuthState(currentUser, err instanceof Error ? err.message : 'Cloud save failed.', null);
        return;
      }
    }
    ui.setProfile(profile);
    ui.showHideout();
  }
});

engine.enterHideoutMode(profile.loadout.weapon);

subscribeToCloudState({
  onAuthChange: (user) => {
    currentUser = user;
    ui.setAuthState(user);
  },
  onProfileLoaded: (cloudProfile) => {
    profile = cloudProfile;
    ui.setProfile(profile);
    ui.setAuthState(currentUser, 'Loaded Speranza Cloud Vault profile.', null);
  },
  onLogsLoaded: (logs) => {
    ui.setRaidLogs(logs);
  },
  onError: (msg) => {
    ui.setAuthState(currentUser, msg, null);
  }
});
