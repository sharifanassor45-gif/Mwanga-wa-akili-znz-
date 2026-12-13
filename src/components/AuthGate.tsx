import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Film, Mic, ShieldCheck } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthGateProps {
  onSuccess?: () => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({ onSuccess }) => {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [logoImgFailed, setLogoImgFailed] = useState(false);

  const handleGoogleAuth = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      await signInWithGoogle();
      onSuccess?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('popup-closed-by-user')) {
        setErrorMsg('Dirisha la kuingia lilifungwa kabla ya kukamilika. Jaribu tena.');
      } else if (msg.includes('popup-blocked')) {
        setErrorMsg('Kivinjari kimezuia dirisha la Google. Tafadhali ruhusu pop-up kisha jaribu tena.');
      } else {
        setErrorMsg('Imeshindikana kuingia kwa sasa. Tafadhali jaribu tena.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#121417] flex flex-col">
      <header className="w-full border-b border-[#E6E2DA] bg-white/85 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {!logoImgFailed ? (
              <img
                src="/src/assets/images/mwangaza_app_icon_1797172513980.jpg"
                alt="Nembo ya Mwangaza ZNZ"
                referrerPolicy="no-referrer"
                onError={() => setLogoImgFailed(true)}
                className="w-9 h-9 rounded-xl object-cover shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-xl bg-[#121417] text-[#E5A93B] flex items-center justify-center font-display font-bold text-sm shrink-0">
                MZ
              </div>
            )}
            <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap shrink-0">
              Mwangaza ZNZ
            </span>
          </div>

          <PWAInstallButton />
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-8 lg:py-12 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-7 relative rounded-3xl overflow-hidden bg-[#121417] min-h-[260px] sm:min-h-[340px] lg:min-h-[540px] flex flex-col justify-end">
            {!heroImgFailed ? (
              <img
                src="/src/assets/images/mwangaza_hero_dhow_1797172512689.jpg"
                alt="Pwani ya Zanzibar wakati wa jua linapotua"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="absolute inset-0 w-full h-full object-cover"
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-[#121417] via-[#1C2A35] to-[#784915]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/15" />

            <div className="relative p-6 sm:p-10 text-white">
              <p className="text-xs sm:text-sm font-medium text-[#E5A93B] mb-2">
                Studio ya Video na Sauti · Zanzibar
              </p>
              <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold leading-tight text-balance">
                Geuza maandishi yako kuwa video zenye hisia halisi.
              </h1>
              <p className="mt-3 text-sm sm:text-base text-white/85 max-w-xl leading-relaxed">
                Andika hadithi, ujumbe au shairi, chagua hisia kama furaha au huzuni, ongeza picha zako ukipenda, kisha pakua video yako moja kwa moja kwenye simu.
              </p>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3 pt-5 border-t border-white/15 text-xs sm:text-sm text-white/90">
                <div className="flex items-center gap-2">
                  <Mic className="w-4 h-4 text-[#E5A93B] shrink-0" />
                  <span>Sauti ya Hisia Mbalimbali</span>
                </div>
                <div className="flex items-center gap-2">
                  <Film className="w-4 h-4 text-[#E5A93B] shrink-0" />
                  <span>Picha Nyingi au Bila Picha</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#E5A93B] shrink-0" />
                  <span>Hifadhi Kwenye Simu</span>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col justify-center">
            <div className="rounded-3xl bg-white border border-[#E6E2DA] p-6 sm:p-8">
              <div className="flex items-center gap-1 p-1 bg-[#F3F1EC] rounded-xl mb-6">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setErrorMsg(null);
                  }}
                  className={`flex-1 min-h-[44px] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                    authMode === 'login'
                      ? 'bg-white text-[#121417] shadow-xs'
                      : 'text-[#5B6068] hover:text-[#121417]'
                  }`}
                >
                  Ingia Kwenye Akaunti
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('register');
                    setErrorMsg(null);
                  }}
                  className={`flex-1 min-h-[44px] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                    authMode === 'register'
                      ? 'bg-white text-[#121417] shadow-xs'
                      : 'text-[#5B6068] hover:text-[#121417]'
                  }`}
                >
                  Jisajili Mpya
                </button>
              </div>

              <h2 className="font-display text-2xl font-bold text-[#121417]">
                {authMode === 'login' ? 'Karibu tena Mwangaza ZNZ' : 'Fungua akaunti ya Mwangaza ZNZ'}
              </h2>
              <p className="mt-2 text-sm text-[#5B6068] leading-relaxed">
                {authMode === 'login'
                  ? 'Ingia kwa akaunti yako ya Google ili kuendelea kutengeneza na kuhifadhi video zako.'
                  : 'Jisajili kwa haraka ukitumia Google ili kuanza kutengeneza video na kuhifadhi miradi yako.'}
              </p>

              {errorMsg && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800"
                >
                  {errorMsg}
                </div>
              )}

              <button
                type="button"
                onClick={handleGoogleAuth}
                disabled={loading}
                className="mt-6 w-full min-h-[52px] rounded-xl bg-[#121417] px-5 py-3.5 text-sm font-semibold text-white hover:bg-[#23272D] active:scale-[0.99] transition-all flex items-center justify-center gap-3 disabled:opacity-60"
              >
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 5c1.6 0 3.1.6 4.2 1.7l3.1-3.1C17.4 1.8 14.9 1 12 1 7.4 1 3.4 3.6 1.5 7.4l3.7 2.9C6.1 7.3 8.8 5 12 5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.2 14.7c-.2-.8-.4-1.7-.4-2.7s.2-1.9.4-2.7L1.5 6.4C.5 8.1 0 10 0 12s.5 3.9 1.5 5.6l3.7-2.9z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c3.2 0 6-1.1 8-2.9l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.2 0-5.9-2.2-6.8-5.1l-3.7 2.9C3.4 20.4 7.4 23 12 23z"
                  />
                </svg>
                <span>
                  {loading
                    ? 'Inaunganisha...'
                    : authMode === 'login'
                    ? 'Ingia na Google'
                    : 'Jisajili na Google'}
                </span>
                {!loading && <ArrowRight className="w-4 h-4 shrink-0" />}
              </button>

              <div className="mt-6 pt-5 border-t border-[#E6E2DA] flex items-start gap-3 text-xs text-[#5B6068] leading-relaxed">
                <ShieldCheck className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
                <span>
                  Akaunti yako inalinda miradi na mipangilio yako ya video kwa faragha kamili.
                </span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
