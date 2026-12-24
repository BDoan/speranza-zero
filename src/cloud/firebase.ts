import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User
} from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  Unsubscribe,
  where
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { createDefaultProfile, DEFAULT_HIDEOUT, RaiderProfileData, RaidLogEntry } from '../types/game';
import { normalizeGridItems, POUCH_COLS, POUCH_ROWS, STASH_COLS, STASH_ROWS } from '../systems/stashGrid';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: { providerId?: string | null; email?: string | null }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const u = auth.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid ?? null,
      email: u?.email ?? null,
      emailVerified: u?.emailVerified ?? null,
      isAnonymous: u?.isAnonymous ?? null,
      tenantId: u?.tenantId ?? null,
      providerInfo:
        u?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email
        })) || []
    }
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export interface AuthAttemptResult {
  user: User | null;
  popupBlocked?: boolean;
  standaloneUrl?: string;
  errorMessage?: string;
}

export function ensureLocalhostRedirect(): boolean {
  const url = new URL(window.location.href);
  if (url.hostname === '127.0.0.1') {
    url.hostname = 'localhost';
    window.location.replace(url.toString());
    return true;
  }
  return false;
}

export async function signInWithGoogle(): Promise<AuthAttemptResult> {
  if (ensureLocalhostRedirect()) return { user: null };
  const standaloneUrl = window.location.href;
  const isEmbedded = window.self !== window.top;

  try {
    const provider = new GoogleAuthProvider();
    const res = await signInWithPopup(auth, provider);
    return { user: res.user };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (
      isEmbedded ||
      code === 'auth/popup-blocked' ||
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request' ||
      code === 'auth/unauthorized-domain'
    ) {
      return {
        user: null,
        popupBlocked: true,
        standaloneUrl,
        errorMessage:
          code === 'auth/unauthorized-domain'
            ? 'Authorization propagating (wait ~60s and reload) or open directly in browser.'
            : 'Sign-in popup blocked or closed. Open directly in your browser to sign in.'
      };
    }
    return {
      user: null,
      errorMessage: err instanceof Error ? err.message : 'Sign-in failed.'
    };
  }
}

export async function signOutRaider(): Promise<void> {
  await signOut(auth);
}

function serializeProfileDoc(profile: RaiderProfileData, uid: string) {
  const sanitizedCallsign = (profile.callsign || 'RAIDER-07')
    .replace(/[^a-zA-Z0-9 _-]/g, '')
    .slice(0, 32) || 'RAIDER-07';

  return {
    ownerId: uid,
    callsign: sanitizedCallsign,
    credits: Math.max(0, Math.round(profile.credits)),
    xp: Math.max(0, Math.round(profile.xp)),
    level: Math.max(1, Math.round(profile.level)),
    raidsCompleted: Math.max(0, Math.round(profile.raidsCompleted)),
    raidsKia: Math.max(0, Math.round(profile.raidsKia)),
    arcKills: Math.max(0, Math.round(profile.arcKills)),
    rivalEncounters: Math.max(0, Math.round(profile.rivalEncounters)),
    loadoutJson: JSON.stringify(profile.loadout).slice(0, 8000),
    stashJson: JSON.stringify({ stash: profile.stash, securePouch: profile.securePouch }).slice(0, 32000),
    hideoutJson: JSON.stringify(profile.hideout).slice(0, 8000),
    updatedAt: new Date().toISOString()
  };
}

function deserializeProfileDoc(data: Record<string, unknown>, uid: string): RaiderProfileData {
  const fallback = createDefaultProfile(uid);
  try {
    const loadout = typeof data.loadoutJson === 'string' ? JSON.parse(data.loadoutJson) : fallback.loadout;
    const stashWrap = typeof data.stashJson === 'string' ? JSON.parse(data.stashJson) : { stash: fallback.stash, securePouch: fallback.securePouch };
    const hideout = typeof data.hideoutJson === 'string' ? JSON.parse(data.hideoutJson) : fallback.hideout;
    const rawStash = Array.isArray(stashWrap.stash) ? stashWrap.stash : fallback.stash;
    const rawPouch = Array.isArray(stashWrap.securePouch) ? stashWrap.securePouch : fallback.securePouch;
    return {
      ownerId: uid,
      callsign: typeof data.callsign === 'string' ? data.callsign : fallback.callsign,
      credits: typeof data.credits === 'number' ? data.credits : fallback.credits,
      xp: typeof data.xp === 'number' ? data.xp : fallback.xp,
      level: typeof data.level === 'number' ? data.level : fallback.level,
      raidsCompleted: typeof data.raidsCompleted === 'number' ? data.raidsCompleted : 0,
      raidsKia: typeof data.raidsKia === 'number' ? data.raidsKia : 0,
      arcKills: typeof data.arcKills === 'number' ? data.arcKills : 0,
      rivalEncounters: typeof data.rivalEncounters === 'number' ? data.rivalEncounters : 0,
      loadout: { ...fallback.loadout, ...loadout },
      stash: normalizeGridItems(rawStash, STASH_COLS, STASH_ROWS),
      securePouch: normalizeGridItems(rawPouch, POUCH_COLS, POUCH_ROWS),
      hideout: {
        ...DEFAULT_HIDEOUT,
        ...hideout,
        traderRep: { ...DEFAULT_HIDEOUT.traderRep, ...(hideout.traderRep || {}) },
        contracts: Array.isArray(hideout.contracts) ? hideout.contracts : []
      },
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString()
    };
  } catch {
    return fallback;
  }
}

export async function saveProfileToCloud(profile: RaiderProfileData): Promise<AuthAttemptResult & { saved: boolean }> {
  let user = auth.currentUser;
  if (!user) {
    const authRes = await signInWithGoogle();
    if (!authRes.user) return { ...authRes, saved: false };
    user = authRes.user;
  }

  const path = `raiders/${user.uid}`;
  try {
    const payload = serializeProfileDoc(profile, user.uid);
    await setDoc(doc(db, 'raiders', user.uid), payload);
    return { user, saved: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function recordRaidLogToCloud(entry: Omit<RaidLogEntry, 'ownerId' | 'createdAt'>): Promise<AuthAttemptResult & { saved: boolean }> {
  let user = auth.currentUser;
  if (!user) {
    const authRes = await signInWithGoogle();
    if (!authRes.user) return { ...authRes, saved: false };
    user = authRes.user;
  }

  const path = 'raid_logs';
  try {
    await addDoc(collection(db, 'raid_logs'), {
      ownerId: user.uid,
      mapId: entry.mapId.slice(0, 48),
      mode: entry.mode,
      outcome: entry.outcome,
      durationSec: Math.max(0, Math.round(entry.durationSec)),
      lootValue: Math.max(0, Math.round(entry.lootValue)),
      arcKills: Math.max(0, Math.round(entry.arcKills)),
      rivalKills: Math.max(0, Math.round(entry.rivalKills)),
      trucesFormed: Math.max(0, Math.round(entry.trucesFormed)),
      createdAt: new Date().toISOString()
    });
    return { user, saved: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeToCloudState(callbacks: {
  onAuthChange: (user: User | null) => void;
  onProfileLoaded: (profile: RaiderProfileData) => void;
  onLogsLoaded: (logs: RaidLogEntry[]) => void;
  onError: (msg: string) => void;
}): () => void {
  let unsubLogs: Unsubscribe | null = null;

  const unsubAuth = onAuthStateChanged(auth, async (user) => {
    unsubLogs?.();
    unsubLogs = null;
    callbacks.onAuthChange(user);
    if (!user) return;

    // Fetch existing Raider profile (if present)
    const profilePath = `raiders/${user.uid}`;
    try {
      const snap = await getDoc(doc(db, 'raiders', user.uid));
      if (snap.exists()) {
        callbacks.onProfileLoaded(deserializeProfileDoc(snap.data() as Record<string, unknown>, user.uid));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('the client is offline')) {
        callbacks.onError('Cloud Vault offline — check connection.');
      } else {
        try {
          handleFirestoreError(err, OperationType.GET, profilePath);
        } catch (wrapped) {
          callbacks.onError((wrapped as Error).message);
        }
      }
    }

    // Subscribe to owner-scoped raid logs
    const q = query(
      collection(db, 'raid_logs'),
      where('ownerId', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(12)
    );
    unsubLogs = onSnapshot(
      q,
      (snap) => {
        const logs: RaidLogEntry[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<RaidLogEntry, 'id'>)
        }));
        callbacks.onLogsLoaded(logs);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'raid_logs');
        } catch (wrapped) {
          callbacks.onError((wrapped as Error).message);
        }
      }
    );
  });

  return () => {
    unsubLogs?.();
    unsubAuth();
  };
}
