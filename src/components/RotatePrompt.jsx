import React, { useState, useEffect } from 'react';
import { RotateCw, Smartphone } from 'lucide-react';

// Helper to attempt fullscreen + landscape orientation lock (works best inside a user click gesture)
export async function requestLandscapeLock() {
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen().catch(() => {});
    }
    if (screen.orientation && screen.orientation.lock) {
      await screen.orientation.lock('landscape').catch(() => {});
    }
  } catch {
    // Ignore unsupported browser errors (e.g. iOS Safari requires physical device rotation)
  }
}

export default function RotatePrompt({ isMatchActive = false }) {
  const [isPortrait, setIsPortrait] = useState(() => window.innerHeight > window.innerWidth);

  useEffect(() => {
    const checkOrientation = () => {
      setIsPortrait(window.innerHeight > window.innerWidth);
    };

    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    screen.orientation?.addEventListener?.('change', checkOrientation);

    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
      screen.orientation?.removeEventListener?.('change', checkOrientation);
    };
  }, []);

  // Automatically attempt landscape orientation lock when a match begins
  useEffect(() => {
    if (isMatchActive && isPortrait) {
      requestLandscapeLock();
    }
  }, [isMatchActive, isPortrait]);

  // Menu & Lobby can be used comfortably in portrait; ONLY active matches strictly require Landscape!
  if (!isMatchActive || !isPortrait) return null;

  return (
    <div className="fixed inset-0 z-[9999] bg-gradient-to-b from-[#1f040b] via-[#120206] to-black flex flex-col items-center justify-center p-6 text-center select-none">
      <div className="w-full max-w-xs bg-slate-950/90 border-2 border-amber-400/80 rounded-3xl p-6 shadow-[0_0_50px_rgba(251,191,36,0.2)] flex flex-col items-center gap-4">
        {/* Animated Rotating Phone Icon */}
        <div className="w-20 h-20 rounded-2xl bg-amber-500/15 border border-amber-400/50 flex items-center justify-center relative">
          <Smartphone className="w-10 h-10 text-amber-300 animate-rotatePhone" />
          <RotateCw className="w-5 h-5 text-emerald-400 absolute -bottom-1.5 -right-1.5 animate-spin" style={{ animationDuration: '4s' }} />
        </div>

        <div className="space-y-1.5">
          <div className="inline-block px-3 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/50 text-rose-300 text-[10px] font-black uppercase tracking-widest">
            Landscape Only
          </div>
          <h2 className="text-lg font-black text-white leading-snug">
            ഫോൺ ചെരിവോടെ (Landscape) പിടിക്കുക!
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            മാച്ച് ലാൻഡ്‌സ്‌കേപ്പ് മോഡിൽ മാത്രമേ കളിക്കാൻ സാധിക്കൂ. കാർഡുകൾ വ്യക്തമായി കാണാൻ ഫോൺ ചരിച്ചു പിടിക്കുക.
          </p>
        </div>

        <button
          type="button"
          onClick={requestLandscapeLock}
          className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black text-xs shadow-lg active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
        >
          <RotateCw className="w-4 h-4" />
          <span>ലാൻഡ്‌സ്‌കേപ്പ് ആക്കുക (Switch to Landscape)</span>
        </button>

        <p className="text-[10px] text-slate-400">
          (Auto-rotate ഓൺ ആണെങ്കിൽ ഫോൺ ചരിച്ചാൽ തന്നെ കളി തുറക്കും)
        </p>
      </div>
    </div>
  );
}
