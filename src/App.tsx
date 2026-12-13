import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  Coins,
  FolderOpen,
  LogOut,
  Sparkles,
  User as UserIcon,
  WifiOff,
} from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LibraryView } from './components/LibraryView';
import { PlansView } from './components/PlansView';
import { ProfileView } from './components/ProfileView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { StudioView } from './components/StudioView';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  auth,
  fetchUserVideos,
  getEffectiveWalletState,
  getTodayDateKey,
  signOutAccount,
  syncUserProfile,
} from './lib/firebase';
import { LIMITS, UserProfile, VideoProject } from './types';

type ActiveTab = 'studio' | 'library' | 'plans' | 'profile';

function MainApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('studio');
  const [videos, setVideos] = useState<VideoProject[]>([]);
  const [videosLoading, setVideosLoading] = useState(false);
  const [draftRestore, setDraftRestore] = useState<VideoProject | null>(null);
  const [logoImgFailed, setLogoImgFailed] = useState(false);

  const isOnline = useOnlineStatus();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          const synced = await syncUserProfile(user);
          setProfile(synced);
        } catch (err) {
          console.error('Profile sync error:', err);
        }
      } else {
        setProfile(null);
        setVideos([]);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const loadVideos = useCallback(async (uid: string) => {
    setVideosLoading(true);
    try {
      const items = await fetchUserVideos(uid);
      setVideos(items);
    } catch (err) {
      console.error('Error loading videos:', err);
    } finally {
      setVideosLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authReady && firebaseUser) {
      loadVideos(firebaseUser.uid);
    }
  }, [authReady, firebaseUser, loadVideos]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] flex flex-col items-center justify-center p-6">
        <div className="w-12 h-12 rounded-2xl bg-[#121417] text-[#E5A93B] flex items-center justify-center font-display font-bold text-lg mb-3">
          MZ
        </div>
        <p className="text-sm text-[#5B6068]">Inapakia Mwangaza ZNZ...</p>
      </div>
    );
  }

  if (!firebaseUser) {
    return <AuthGate />;
  }

  const activeProfile: UserProfile = profile ?? {
    uid: firebaseUser.uid,
    displayName: firebaseUser.displayName || 'Mtumiaji',
    email: firebaseUser.email || '',
    photoURL: firebaseUser.photoURL || undefined,
    dailyFreeRemaining: LIMITS.DAILY_FREE_CREDITS,
    lastDailyResetDate: getTodayDateKey(),
    bonusCredits: 0,
    minuteWindowStartMs: Date.now(),
    minuteCreditsUsed: 0,
    activePlan: 'free',
    planExpiresAtMs: 0,
  };

  const wallet = getEffectiveWalletState(activeProfile);

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#121417] flex flex-col">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 h-14 border-b border-[#E6E2DA] bg-white/90 backdrop-blur-md">
        <div className="mx-auto max-w-6xl h-full px-4 sm:px-6 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => setActiveTab('studio')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 text-left"
          >
            {!logoImgFailed ? (
              <img
                src="/src/assets/images/mwangaza_app_icon_1797172513980.jpg"
                alt="Mwangaza ZNZ"
                referrerPolicy="no-referrer"
                onError={() => setLogoImgFailed(true)}
                className="w-8 h-8 rounded-lg object-cover shrink-0"
              />
            ) : (
              <span className="w-8 h-8 rounded-lg bg-[#121417] text-[#E5A93B] flex items-center justify-center font-display font-bold text-xs shrink-0">
                MZ
              </span>
            )}
            <span className="font-display text-base font-bold tracking-tight text-[#121417]">
              Mwangaza ZNZ
            </span>
          </button>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('studio')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                activeTab === 'studio'
                  ? 'border-[#121417] text-[#121417] font-semibold'
                  : 'border-transparent text-[#5B6068] hover:text-[#121417]'
              }`}
            >
              Tengeneza Video
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('library')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                activeTab === 'library'
                  ? 'border-[#121417] text-[#121417] font-semibold'
                  : 'border-transparent text-[#5B6068] hover:text-[#121417]'
              }`}
            >
              Video Zangu
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('plans')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                activeTab === 'plans'
                  ? 'border-[#121417] text-[#121417] font-semibold'
                  : 'border-transparent text-[#5B6068] hover:text-[#121417]'
              }`}
            >
              Vifurushi
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                activeTab === 'profile'
                  ? 'border-[#121417] text-[#121417] font-semibold'
                  : 'border-transparent text-[#5B6068] hover:text-[#121417]'
              }`}
            >
              Akaunti
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('plans')}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-[#E6E2DA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-semibold text-[#121417] hover:bg-[#F3F1EC] transition-colors whitespace-nowrap shrink-0"
            >
              <Coins className="w-3.5 h-3.5 text-[#C87D12]" />
              <span className="font-mono tabular-nums">{wallet.totalAvailable}</span>
            </button>
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => signOutAccount()}
              className="hidden lg:inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#E6E2DA] bg-white px-3 py-1.5 text-xs font-semibold text-[#121417] hover:bg-[#F3F1EC] transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Ondoka</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {activeTab === 'studio' && (
          <StudioView
            profile={activeProfile}
            onProfileUpdate={(updated) => setProfile(updated)}
            draftRestore={draftRestore}
            onDraftConsumed={() => setDraftRestore(null)}
            onVideoSaved={(project) => setVideos((prev) => [project, ...prev])}
            onOpenPlans={() => setActiveTab('plans')}
          />
        )}

        {activeTab === 'library' && (
          <LibraryView
            userId={firebaseUser.uid}
            videos={videos}
            loading={videosLoading}
            onDeleteLocal={(id) => setVideos((prev) => prev.filter((v) => v.id !== id))}
            onRecreateInStudio={(project) => {
              setDraftRestore(project);
              setActiveTab('studio');
            }}
            onGoToStudio={() => setActiveTab('studio')}
          />
        )}

        {activeTab === 'plans' && (
          <PlansView
            profile={activeProfile}
            onProfileUpdate={(updated) => setProfile(updated)}
            onGoToStudio={() => setActiveTab('studio')}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            profile={activeProfile}
            videoCount={videos.length}
            onProfileUpdate={(updated) => setProfile(updated)}
            onOpenPlans={() => setActiveTab('plans')}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar (4 destinations, compact <= 56px) */}
      <nav
        aria-label="Menyu kuu"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E6E2DA] pb-safe"
      >
        <div className="grid grid-cols-4 h-14 items-center">
          <button
            type="button"
            onClick={() => setActiveTab('studio')}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 ${
              activeTab === 'studio' ? 'text-[#C87D12]' : 'text-[#5B6068]'
            }`}
          >
            <Sparkles className="w-5 h-5" />
            <span className="text-[11px] font-semibold whitespace-nowrap">Tengeneza</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('library')}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 ${
              activeTab === 'library' ? 'text-[#C87D12]' : 'text-[#5B6068]'
            }`}
          >
            <FolderOpen className="w-5 h-5" />
            <span className="text-[11px] font-semibold whitespace-nowrap">Video Zangu</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('plans')}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 ${
              activeTab === 'plans' ? 'text-[#C87D12]' : 'text-[#5B6068]'
            }`}
          >
            <Coins className="w-5 h-5" />
            <span className="text-[11px] font-semibold whitespace-nowrap">Vifurushi</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 ${
              activeTab === 'profile' ? 'text-[#C87D12]' : 'text-[#5B6068]'
            }`}
          >
            <UserIcon className="w-5 h-5" />
            <span className="text-[11px] font-semibold whitespace-nowrap">Akaunti</span>
          </button>
        </div>
      </nav>

      {!isOnline && (
        <div className="fixed bottom-20 lg:bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-[#121417] px-3.5 py-2 text-xs font-medium text-white shadow-lg">
          <WifiOff className="w-3.5 h-3.5 text-[#E5A93B]" />
          <span>Huna mtandao kwa sasa — Video zilizohifadhiwa zinapatikana.</span>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
