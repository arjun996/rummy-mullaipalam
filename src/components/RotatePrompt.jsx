import React, { useState, useEffect } from 'react';
import { RotateCw, Smartphone, X } from 'lucide-react';

export default function RotatePrompt() {
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);

  useEffect(() => {
    const checkOrientation = () => {
      // Check if it's mobile/tablet size and portrait orientation
      const isMobile = window.innerWidth <= 1024 || window.innerHeight <= 1024;
      const isPortrait = window.innerHeight > window.innerWidth;
      setIsPortraitMobile(isMobile && isPortrait);
    };

    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);

    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, []);

  // User requirement: "landscape ilekk akkanm ennulla notification venam ennilla ath just onn kanichal mathi"
  // Auto-dismiss after 4 seconds so it never blocks the user screen!
  useEffect(() => {
    if (isPortraitMobile && !isDismissed) {
      const timer = setTimeout(() => {
        setIsDismissed(true);
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [isPortraitMobile, isDismissed]);

  const handleRotateToLandscape = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.();
      }
      if (screen.orientation && screen.orientation.lock) {
        await screen.orientation.lock('landscape');
      }
      setIsDismissed(true);
    } catch (err) {
      console.log('Orientation lock error:', err);
      setIsDismissed(true);
    }
  };

  if (!isPortraitMobile || isDismissed) return null;

  return (
    <div className="fixed top-2 inset-x-0 z-[100] flex justify-center px-3 pointer-events-none animate-fadeIn select-none">
      <div className="w-full max-w-sm bg-slate-900/95 border border-amber-400/80 rounded-2xl p-2.5 shadow-2xl text-center flex items-center justify-between gap-2.5 pointer-events-auto backdrop-blur-md">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-400/40 flex items-center justify-center flex-shrink-0 animate-pulse">
            <Smartphone className="w-4 h-4 rotate-90 text-amber-400" />
          </div>
          <div className="text-left">
            <div className="text-xs font-black text-amber-300">
              ലാൻഡ്‌സ്‌കേപ്പ് മോഡ് (Rotate Screen)
            </div>
            <div className="text-[10px] text-slate-300">
              നല്ല വ്യൂ ലഭിക്കാൻ ഫോൺ ചെരിവോടെ പിടിക്കുക.
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button
            onClick={handleRotateToLandscape}
            className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[10px] active:scale-95 cursor-pointer shadow"
          >
            Rotate
          </button>
          <button
            onClick={() => setIsDismissed(true)}
            className="p-1 rounded-lg bg-slate-800 text-slate-400 hover:text-white cursor-pointer active:scale-95"
            title="Close"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
