import React, { useState } from 'react';
import { Check, Coins, LogOut, User as UserIcon } from 'lucide-react';
import {
  getEffectiveWalletState,
  signOutAccount,
  updateUserDisplayName,
} from '../lib/firebase';
import { LIMITS, UserProfile } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface ProfileViewProps {
  profile: UserProfile;
  videoCount: number;
  onProfileUpdate: (updated: UserProfile) => void;
  onOpenPlans: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  videoCount,
  onProfileUpdate,
  onOpenPlans,
}) => {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const wallet = getEffectiveWalletState(profile);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavedToast(false);
    setSaving(true);
    try {
      const updatedName = await updateUserDisplayName(profile.uid, displayName);
      onProfileUpdate({ ...profile, displayName: updatedName });
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Imeshindikana kuhifadhi jina.');
    } finally {
      setSaving(false);
    }
  };

  const planLabel =
    wallet.effectivePlan === 'weekly'
      ? 'Kifurushi cha Wiki'
      : wallet.effectivePlan === 'monthly'
      ? 'Kifurushi cha Mwezi'
      : 'Mpango wa Bure';

  return (
    <div className="mx-auto w-full max-w-2xl px-4 sm:px-6 py-6 sm:py-8 pb-28 lg:pb-12">
      <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#121417] mb-6">
        Akaunti Yangu
      </h1>

      <div className="rounded-2xl bg-white border border-[#E6E2DA] p-6 space-y-6">
        <div className="flex items-center gap-4">
          {profile.photoURL ? (
            <img
              src={profile.photoURL}
              alt={profile.displayName}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-2xl object-cover border border-[#E6E2DA] shrink-0"
            />
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-[#121417] text-[#E5A93B] flex items-center justify-center shrink-0">
              <UserIcon className="w-7 h-7" />
            </div>
          )}
          <div className="min-w-0">
            <h2 className="font-display text-xl font-bold text-[#121417] truncate">
              {profile.displayName}
            </h2>
            <p className="text-sm text-[#5B6068] truncate">{profile.email}</p>
            <p className="mt-1 text-xs text-[#5B6068] font-mono tabular-nums">
              Video zilizotengenezwa: {videoCount}
            </p>
          </div>
        </div>

        {/* Account Credit Balance Summary */}
        <div className="pt-5 border-t border-[#E6E2DA] flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-[#5B6068]">{planLabel}</p>
            <p className="mt-0.5 font-mono text-2xl font-bold tabular-nums text-[#121417]">
              {wallet.totalAvailable} masalio
            </p>
            <p className="text-xs text-[#5B6068] font-mono tabular-nums">
              Bure leo: {wallet.dailyFree}/{LIMITS.DAILY_FREE_CREDITS} · Ziada: {wallet.bonus}
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenPlans}
            className="min-h-[44px] rounded-xl bg-[#C87D12] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#B06C0D] transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Coins className="w-4 h-4 shrink-0" />
            <span>Vifurushi na Top-Up</span>
          </button>
        </div>

        <form onSubmit={handleSaveName} className="pt-5 border-t border-[#E6E2DA] space-y-3">
          <label htmlFor="profile-name" className="block text-sm font-semibold text-[#121417]">
            Jina la Akaunti
          </label>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              id="profile-name"
              type="text"
              value={displayName}
              maxLength={LIMITS.DISPLAY_NAME_MAX_LENGTH}
              onChange={(e) => setDisplayName(e.target.value)}
              className="flex-1 min-h-[44px] rounded-xl border border-[#E6E2DA] bg-[#FAF9F6] px-4 py-2.5 text-sm text-[#121417] focus:border-[#121417] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={saving || !displayName.trim()}
              className="min-h-[44px] rounded-xl bg-[#121417] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#23272D] transition-colors flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50"
            >
              {savedToast ? <Check className="w-4 h-4 text-[#2DD4BF]" /> : null}
              <span>{saving ? 'Inahifadhi...' : savedToast ? 'Imehifadhiwa' : 'Hifadhi Jina'}</span>
            </button>
          </div>
          {errorMsg && <p className="text-xs text-red-700">{errorMsg}</p>}
        </form>

        <div className="pt-5 border-t border-[#E6E2DA] space-y-3">
          <PWAInstallButton variant="full" />

          <button
            type="button"
            onClick={() => signOutAccount()}
            className="w-full min-h-[48px] rounded-xl border border-[#E6E2DA] bg-[#FAF9F6] px-5 py-3 text-sm font-semibold text-red-700 hover:bg-red-50 transition-colors flex items-center justify-center gap-2"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Ondoka Kwenye Akaunti</span>
          </button>
        </div>
      </div>
    </div>
  );
};
