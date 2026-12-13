import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  ActivePlanKey,
  AspectRatioKey,
  CreditTransaction,
  EmotionKey,
  LIMITS,
  TransactionType,
  UserProfile,
  VideoProject,
  VideoQuality,
  VoiceName,
} from '../types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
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
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getEffectiveWalletState(profile: UserProfile, nowMs = Date.now()) {
  const today = getTodayDateKey();
  const isNewDay = profile.lastDailyResetDate !== today;
  const dailyFree = isNewDay ? LIMITS.DAILY_FREE_CREDITS : profile.dailyFreeRemaining;
  const bonus = profile.bonusCredits;
  const totalAvailable = dailyFree + bonus;

  const elapsedMs = nowMs - profile.minuteWindowStartMs;
  const inActiveMinuteWindow = elapsedMs >= 0 && elapsedMs < 60_000;
  const minuteUsed = inActiveMinuteWindow ? profile.minuteCreditsUsed : 0;
  const minuteRemaining = Math.max(0, LIMITS.MINUTE_RATE_LIMIT - minuteUsed);
  const secondsUntilMinuteReset = inActiveMinuteWindow
    ? Math.max(1, Math.ceil((60_000 - elapsedMs) / 1000))
    : 0;

  const planIsActive =
    profile.activePlan !== 'free' && profile.planExpiresAtMs > nowMs;

  return {
    today,
    isNewDay,
    dailyFree,
    bonus,
    totalAvailable,
    minuteUsed,
    minuteRemaining,
    secondsUntilMinuteReset,
    effectivePlan: (planIsActive ? profile.activePlan : 'free') as ActivePlanKey,
  };
}

function createTxId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export async function syncUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const safeDisplayName = (user.displayName || user.email?.split('@')[0] || 'Mtumiaji')
    .trim()
    .slice(0, LIMITS.DISPLAY_NAME_MAX_LENGTH);
  const safeEmail = (user.email || 'mtumiaji@mwangaza.znz').trim().slice(0, 150);
  const safePhoto = user.photoURL ? user.photoURL.slice(0, 500) : '';
  const today = getTodayDateKey();
  const nowMs = Date.now();

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        displayName: safeDisplayName,
        email: safeEmail,
        dailyFreeRemaining: LIMITS.DAILY_FREE_CREDITS,
        lastDailyResetDate: today,
        bonusCredits: 0,
        minuteWindowStartMs: nowMs,
        minuteCreditsUsed: 0,
        activePlan: 'free',
        planExpiresAtMs: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (safePhoto) {
        payload.photoURL = safePhoto;
      }

      const batch = writeBatch(db);
      batch.set(ref, payload);
      const txId = createTxId('init');
      batch.set(doc(db, 'users', user.uid, 'transactions', txId), {
        ownerId: user.uid,
        type: 'daily_reset',
        amount: LIMITS.DAILY_FREE_CREDITS,
        description: 'Masalio 50 ya bure ya siku ya kwanza',
        createdAt: serverTimestamp(),
      });
      await batch.commit();

      return {
        uid: user.uid,
        displayName: safeDisplayName,
        email: safeEmail,
        photoURL: safePhoto || undefined,
        dailyFreeRemaining: LIMITS.DAILY_FREE_CREDITS,
        lastDailyResetDate: today,
        bonusCredits: 0,
        minuteWindowStartMs: nowMs,
        minuteCreditsUsed: 0,
        activePlan: 'free',
        planExpiresAtMs: 0,
      };
    }

    const data = existingSnap.data();
    const hasWallet = typeof data.dailyFreeRemaining === 'number';

    if (!hasWallet) {
      await updateDoc(ref, {
        dailyFreeRemaining: LIMITS.DAILY_FREE_CREDITS,
        lastDailyResetDate: today,
        bonusCredits: 0,
        minuteWindowStartMs: nowMs,
        minuteCreditsUsed: 0,
        activePlan: 'free',
        planExpiresAtMs: 0,
        updatedAt: serverTimestamp(),
      });
      return {
        uid: user.uid,
        displayName: typeof data.displayName === 'string' ? data.displayName : safeDisplayName,
        email: typeof data.email === 'string' ? data.email : safeEmail,
        photoURL: typeof data.photoURL === 'string' ? data.photoURL : safePhoto || undefined,
        dailyFreeRemaining: LIMITS.DAILY_FREE_CREDITS,
        lastDailyResetDate: today,
        bonusCredits: 0,
        minuteWindowStartMs: nowMs,
        minuteCreditsUsed: 0,
        activePlan: 'free',
        planExpiresAtMs: 0,
      };
    }

    const storedDate = String(data.lastDailyResetDate ?? '');
    const storedWindowStart = Number(data.minuteWindowStartMs ?? nowMs);
    const storedMinuteUsed = Number(data.minuteCreditsUsed ?? 0);
    const storedDailyFree = Number(data.dailyFreeRemaining ?? LIMITS.DAILY_FREE_CREDITS);
    const storedBonus = Number(data.bonusCredits ?? 0);
    const storedPlan = (data.activePlan as ActivePlanKey) ?? 'free';
    const storedPlanExp = Number(data.planExpiresAtMs ?? 0);

    if (storedDate !== today) {
      const batch = writeBatch(db);
      batch.update(ref, {
        dailyFreeRemaining: LIMITS.DAILY_FREE_CREDITS,
        lastDailyResetDate: today,
        minuteWindowStartMs: nowMs,
        minuteCreditsUsed: 0,
        updatedAt: serverTimestamp(),
      });
      const txId = createTxId('daily');
      batch.set(doc(db, 'users', user.uid, 'transactions', txId), {
        ownerId: user.uid,
        type: 'daily_reset',
        amount: LIMITS.DAILY_FREE_CREDITS,
        description: `Masalio 50 ya bure (${today})`,
        createdAt: serverTimestamp(),
      });
      await batch.commit();

      return {
        uid: user.uid,
        displayName: typeof data.displayName === 'string' ? data.displayName : safeDisplayName,
        email: typeof data.email === 'string' ? data.email : safeEmail,
        photoURL: typeof data.photoURL === 'string' ? data.photoURL : safePhoto || undefined,
        dailyFreeRemaining: LIMITS.DAILY_FREE_CREDITS,
        lastDailyResetDate: today,
        bonusCredits: storedBonus,
        minuteWindowStartMs: nowMs,
        minuteCreditsUsed: 0,
        activePlan: storedPlan,
        planExpiresAtMs: storedPlanExp,
      };
    }

    return {
      uid: user.uid,
      displayName: typeof data.displayName === 'string' ? data.displayName : safeDisplayName,
      email: typeof data.email === 'string' ? data.email : safeEmail,
      photoURL: typeof data.photoURL === 'string' ? data.photoURL : safePhoto || undefined,
      dailyFreeRemaining: storedDailyFree,
      lastDailyResetDate: storedDate,
      bonusCredits: storedBonus,
      minuteWindowStartMs: storedWindowStart,
      minuteCreditsUsed: storedMinuteUsed,
      activePlan: storedPlan,
      planExpiresAtMs: storedPlanExp,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserDisplayName(uid: string, displayName: string): Promise<string> {
  const cleanName = displayName.trim().slice(0, LIMITS.DISPLAY_NAME_MAX_LENGTH);
  if (!cleanName) {
    throw new Error('Jina haliwezi kuwa tupu.');
  }
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: cleanName,
      updatedAt: serverTimestamp(),
    });
    return cleanName;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function spendCreditsForVideo(
  profile: UserProfile,
  cost: number,
  description: string
): Promise<UserProfile> {
  const nowMs = Date.now();
  const state = getEffectiveWalletState(profile, nowMs);

  if (cost < 1 || cost > LIMITS.MINUTE_RATE_LIMIT) {
    throw new Error('Gharama ya masalio iko nje ya kiwango kinachoruhusiwa.');
  }
  if (state.minuteUsed + cost > LIMITS.MINUTE_RATE_LIMIT) {
    throw new Error(
      `Umefikia kikomo cha masalio ${LIMITS.MINUTE_RATE_LIMIT} kwa dakika. Tafadhali subiri sekunde ${state.secondsUntilMinuteReset} au punguza muda/ubora.`
    );
  }
  if (state.totalAvailable < cost) {
    throw new Error(
      `Salio halitoshi (unahitaji masalio ${cost}, una ${state.totalAvailable}). Ongeza masalio kwenye ukurasa wa Vifurushi.`
    );
  }

  let nextDaily = state.dailyFree;
  let nextBonus = state.bonus;
  if (nextDaily >= cost) {
    nextDaily -= cost;
  } else {
    const remainder = cost - nextDaily;
    nextDaily = 0;
    nextBonus = Math.max(0, nextBonus - remainder);
  }

  const nextWindowStart =
    nowMs - profile.minuteWindowStartMs >= 60_000 ? nowMs : profile.minuteWindowStartMs;
  const nextMinuteUsed = state.minuteUsed + cost;

  const path = `users/${profile.uid}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', profile.uid), {
      dailyFreeRemaining: nextDaily,
      bonusCredits: nextBonus,
      minuteWindowStartMs: nextWindowStart,
      minuteCreditsUsed: nextMinuteUsed,
      updatedAt: serverTimestamp(),
    });
    const txId = createTxId('spend');
    batch.set(doc(db, 'users', profile.uid, 'transactions', txId), {
      ownerId: profile.uid,
      type: 'video_spend',
      amount: -cost,
      description: description.slice(0, 140),
      createdAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      ...profile,
      dailyFreeRemaining: nextDaily,
      lastDailyResetDate: state.today,
      bonusCredits: nextBonus,
      minuteWindowStartMs: nextWindowStart,
      minuteCreditsUsed: nextMinuteUsed,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function activatePlanOrTopUp(
  profile: UserProfile,
  options: {
    type: 'plan_weekly' | 'plan_monthly' | 'topup';
    creditsAdded: number;
    durationDays?: number;
    description: string;
  }
): Promise<UserProfile> {
  const nowMs = Date.now();
  const nextBonus = Math.min(
    LIMITS.MAX_BONUS_CREDITS,
    profile.bonusCredits + Math.max(1, Math.floor(options.creditsAdded))
  );

  let nextPlan: ActivePlanKey = profile.activePlan;
  let nextPlanExpiresAt = profile.planExpiresAtMs;

  if (options.type === 'plan_weekly' || options.type === 'plan_monthly') {
    nextPlan = options.type === 'plan_weekly' ? 'weekly' : 'monthly';
    const baseTime = Math.max(nowMs, profile.planExpiresAtMs);
    nextPlanExpiresAt = baseTime + (options.durationDays ?? 7) * 24 * 60 * 60 * 1000;
  }

  const path = `users/${profile.uid}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', profile.uid), {
      bonusCredits: nextBonus,
      activePlan: nextPlan,
      planExpiresAtMs: nextPlanExpiresAt,
      updatedAt: serverTimestamp(),
    });
    const txId = createTxId(options.type);
    batch.set(doc(db, 'users', profile.uid, 'transactions', txId), {
      ownerId: profile.uid,
      type: options.type,
      amount: options.creditsAdded,
      description: options.description.slice(0, 140),
      createdAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      ...profile,
      bonusCredits: nextBonus,
      activePlan: nextPlan,
      planExpiresAtMs: nextPlanExpiresAt,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchCreditTransactions(uid: string): Promise<CreditTransaction[]> {
  const path = `users/${uid}/transactions`;
  try {
    const q = query(
      collection(db, 'users', uid, 'transactions'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? uid),
        type: (data.type as TransactionType) ?? 'daily_reset',
        amount: Number(data.amount ?? 0),
        description: String(data.description ?? ''),
        createdAtMs: ts,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveVideoProject(input: {
  id: string;
  ownerId: string;
  title: string;
  scriptText: string;
  emotion: EmotionKey;
  voiceName: VoiceName;
  aspectRatio: AspectRatioKey;
  quality: VideoQuality;
  creditsUsed: number;
  imageCount: number;
  durationSec: number;
}): Promise<VideoProject> {
  const path = `videos/${input.id}`;
  const safeTitle = input.title.trim().slice(0, LIMITS.TITLE_MAX_LENGTH) || 'Video ya Mwangaza ZNZ';
  const safeScript = input.scriptText.trim().slice(0, LIMITS.SCRIPT_MAX_LENGTH);
  const safeImageCount = Math.max(0, Math.min(LIMITS.MAX_IMAGES, Math.floor(input.imageCount)));
  const safeDuration = Math.max(1, Math.min(600, Number(input.durationSec.toFixed(1))));
  const safeCredits = Math.max(1, Math.min(LIMITS.MINUTE_RATE_LIMIT, Math.round(input.creditsUsed)));

  try {
    await setDoc(doc(db, 'videos', input.id), {
      ownerId: input.ownerId,
      title: safeTitle,
      scriptText: safeScript,
      emotion: input.emotion,
      voiceName: input.voiceName,
      aspectRatio: input.aspectRatio,
      quality: input.quality,
      creditsUsed: safeCredits,
      imageCount: safeImageCount,
      durationSec: safeDuration,
      status: 'completed',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      id: input.id,
      ownerId: input.ownerId,
      title: safeTitle,
      scriptText: safeScript,
      emotion: input.emotion,
      voiceName: input.voiceName,
      aspectRatio: input.aspectRatio,
      quality: input.quality,
      creditsUsed: safeCredits,
      imageCount: safeImageCount,
      durationSec: safeDuration,
      status: 'completed',
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchUserVideos(uid: string): Promise<VideoProject[]> {
  const path = 'videos';
  try {
    const q = query(
      collection(db, 'videos'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const createdTs = data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? uid),
        title: String(data.title ?? 'Video ya Mwangaza ZNZ'),
        scriptText: String(data.scriptText ?? ''),
        emotion: (data.emotion as EmotionKey) ?? 'simulizi',
        voiceName: (data.voiceName as VoiceName) ?? 'Kore',
        aspectRatio: (data.aspectRatio as AspectRatioKey) ?? '9:16',
        quality: (data.quality as VideoQuality) ?? '720p',
        creditsUsed: Number(data.creditsUsed ?? 2),
        imageCount: Number(data.imageCount ?? 0),
        durationSec: Number(data.durationSec ?? 5),
        status: 'completed',
        createdAtMs: createdTs,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteVideoProject(videoId: string): Promise<void> {
  const path = `videos/${videoId}`;
  try {
    await deleteDoc(doc(db, 'videos', videoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
