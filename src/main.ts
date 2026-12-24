import './styles/main.css';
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
import { createDefaultProfile, RaiderProfileData, RaidMode, RaidResultSummary } from './types/game';

ensureLocalhostRedirect();

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui-root') as HTMLElement;

let profile: RaiderProfileData = createDefaultProfile();
let lastSummary: RaidResultSummary | null = null;
let ui: SperanzaUiController;

const engine = new SperanzaEngine(canvas, {
  onHudUpdate: (hud) => ui?.updateRaidHud(hud),
  onToast: (msg) => ui?.showToast(msg),
  onHitMarker: (kind) => ui?.flashHitMarker(kind),
  onDamageFlash: (color) => ui?.flashDamage(color),
  onOpenLootContainer: (container) => ui?.openLootSheet(container),
  onRaidFinished: (summary) => {
    lastSummary = summary;
    applySummaryToProfile(summary);
    ui.showDebrief(summary);
  }
});

function applySummaryToProfile(summary: RaidResultSummary): void {
  profile.xp += summary.xpEarned;
  profile.level = Math.max(1, 1 + Math.floor(profile.xp / 1500));
  profile.arcKills += summary.arcKills;
  profile.rivalEncounters += summary.rivalKills + summary.trucesFormed;

  if (summary.outcome === 'EXTRACTED') {
    profile.raidsCompleted += 1;
    profile.stash.push(...summary.extractedLoot);
  } else {
    profile.raidsKia += 1;
  }
  profile.securePouch = summary.securedLoot.map((i) => ({ ...i, inSecurePouch: true }));
  profile.updatedAt = new Date().toISOString();
}

ui = new SperanzaUiController(uiRoot, engine, profile, {
  onDeploy: (mode: RaidMode) => {
    ui.showRaidHud();
    engine.startRaid(profile.loadout, profile.securePouch, mode);
  },
  onProfileChanged: (updated) => {
    profile = updated;
  },
  onSignIn: async () => {
    const res = await signInWithGoogle();
    if (res.user) {
      ui.setAuthState(res.user, 'Signed in to Speranza Cloud Vault.', null);
    } else if (res.popupBlocked) {
      ui.setAuthState(null, res.errorMessage || 'Popup blocked.', res.standaloneUrl || null);
    } else if (res.errorMessage) {
      ui.setAuthState(null, res.errorMessage, null);
    }
  },
  onSignOut: async () => {
    await signOutRaider();
    ui.setAuthState(null, 'Signed out. Session progress remains active until reload.', null);
  },
  onSaveToCloud: async () => {
    try {
      const res = await saveProfileToCloud(profile);
      if (res.saved) {
        ui.setAuthState(res.user, 'Speranza Stash & Gunsmith synced to Cloud Vault.', null);
      } else if (res.popupBlocked) {
        ui.setAuthState(null, res.errorMessage || 'Sign-in required to save.', res.standaloneUrl || null);
      } else if (res.errorMessage) {
        ui.setAuthState(null, res.errorMessage, null);
      }
    } catch (err) {
      ui.setAuthState(null, err instanceof Error ? err.message : 'Cloud sync error.', null);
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
        ui.setAuthState(res.user, 'Raid debrief & loot haul synced to Cloud Vault.', null);
      } catch (err) {
        ui.setAuthState(null, err instanceof Error ? err.message : 'Cloud save failed.', null);
        return;
      }
    }
    ui.setProfile(profile);
    ui.showHideout();
  }
});

// Initialize Hideout 3D weapon bay immediately (zero login wall!)
engine.enterHideoutMode(profile.loadout.weapon);

let currentUser: import('firebase/auth').User | null = null;

// Attach scoped Firebase Auth & Cloud Vault listener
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
