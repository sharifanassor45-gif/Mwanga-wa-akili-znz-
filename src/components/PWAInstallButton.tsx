import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'full';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'compact' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          variant === 'full'
            ? 'w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-[#121417] px-5 py-3 text-sm font-semibold text-white hover:bg-[#23272D] transition-colors whitespace-nowrap shrink-0'
            : 'min-h-[40px] flex items-center gap-2 rounded-lg bg-[#121417] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#23272D] transition-colors whitespace-nowrap shrink-0'
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Weka Kwenye Simu</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'full'
              ? 'w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl border border-[#E6E2DA] bg-white px-5 py-3 text-sm font-semibold text-[#121417] hover:bg-[#F3F1EC] transition-colors whitespace-nowrap shrink-0'
              : 'min-h-[40px] flex items-center gap-1.5 rounded-lg border border-[#E6E2DA] bg-white px-3 py-2 text-xs font-medium text-[#121417] hover:bg-[#F3F1EC] transition-colors whitespace-nowrap shrink-0'
          }
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          <span>Weka App</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 border border-[#E6E2DA] shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-[#121417]">Weka Mwangaza ZNZ</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#5B6068] hover:bg-[#F3F1EC]"
                  aria-label="Funga"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[#5B6068]">
                1. Bonyeza kitufe cha <strong>Share</strong> chini ya Safari.<br />
                2. Shuka chini kisha uchague <strong>Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-xl bg-[#121417] py-2.5 text-sm font-semibold text-white hover:bg-[#23272D]"
              >
                Nimeelewa
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
