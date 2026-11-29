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
      
      // If rotated to landscape, reset dismissed state so it shows if user flips back to portrait
      if (!isPortrait) {
        setIsDismissed(false);
      }
    };

    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);

    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, []);

  const handleRotateToLandscape = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.();
      }
      if (screen.orientation && screen.orientation.lock) {
        await screen.orientation.lock('landscape');
      }
    } catch (err) {
      console.log('Orientation lock error:', err);
    }
  };

  if (!isPortraitMobile || isDismissed) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-fadeIn select-none">
      <div className="w-full max-w-xs sm:max-w-sm bg-gradient-to-b from-slate-900 via-emerald-950/70 to-slate-900 border-2 border-amber-400/90 rounded-3xl p-6 shadow-2xl text-center flex flex-col items-center relative animate-fadeIn">
        <button
          onClick={() => setIsDismissed(true)}
          className="absolute top-3 right-3 p-1.5 rounded-full bg-slate-800 text-slate-400 hover:text-white cursor-pointer active:scale-95 transition-all"
          title="ക്ലോസ് ചെയ്യുക (Dismiss)"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Animated Phone 90-Degree Rotation Graphic */}
        <div className="relative w-24 h-24 flex items-center justify-center my-2">
          <div className="absolute inset-0 rounded-full bg-emerald-500/20 animate-ping"></div>
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-500 via-yellow-400 to-amber-500 text-slate-950 flex items-center justify-center shadow-xl animate-rotatePhone">
            <Smartphone className="w-8 h-8" />
          </div>
          <RotateCw className="absolute -bottom-1 -right-1 w-6 h-6 text-amber-300 animate-spin" />
        </div>

        <h3 className="text-lg sm:text-xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-400 tracking-tight mt-2">
          ഫോൺ ലാൻഡ്‌സ്‌കേപ്പിലേക്ക് തിരിക്കുക
        </h3>
        <p className="text-xs font-bold text-emerald-300 mt-0.5 uppercase tracking-wide">
          Rotate Device to Landscape
        </p>
        <p className="text-[11px] text-slate-300 mt-2 leading-relaxed">
          13 കാർഡുകളും റമ്മി ടേബിളും വ്യക്തമായി കണ്ട് സുഖമായി കളിക്കാൻ ഫോൺ ചെരിവോടെ (Landscape) തിരിക്കുക.
        </p>

        {/* Action Buttons */}
        <div className="flex flex-col w-full gap-2 mt-5">
          <button
            onClick={handleRotateToLandscape}
            className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 hover:from-amber-400 hover:to-yellow-300 text-slate-950 font-black text-xs shadow-lg active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCw className="w-4 h-4 text-slate-950" />
            <span>സ്ക്രീൻ തിരിക്കുക (Rotate Screen)</span>
          </button>

          <button
            onClick={() => setIsDismissed(true)}
            className="w-full py-2 px-3 text-slate-400 hover:text-slate-200 text-xs font-semibold cursor-pointer active:scale-95"
          >
            പോർട്രെയ്റ്റിൽ തുടരുക (Continue in Portrait)
          </button>
        </div>
      </div>
    </div>
  );
}
