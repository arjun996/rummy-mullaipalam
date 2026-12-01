import React from 'react';

// Razor-sharp Vector SVG Suit Shapes (Consistent on Android, iOS, Windows & Mac — never turns into blurry emoji!)
function SuitIcon({ suit, className = 'w-5 h-5' }) {
  if (suit === 'H') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="#d91a21" aria-hidden="true">
        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
      </svg>
    );
  }
  if (suit === 'D') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="#d91a21" aria-hidden="true">
        <path d="M12 2L20.5 12 12 22 3.5 12 12 2z" />
      </svg>
    );
  }
  if (suit === 'S') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="#111827" aria-hidden="true">
        <path d="M12 2C9.5 6 4 9.6 4 13.5 4 16.2 6.1 18 8.4 18c1.3 0 2.3-.5 2.9-1.3-.1 1.6-.7 3.1-2.3 4.3h6c-1.6-1.2-2.2-2.7-2.3-4.3.6.8 1.6 1.3 2.9 1.3 2.3 0 4.4-1.8 4.4-4.5C20 9.6 14.5 6 12 2z" />
      </svg>
    );
  }
  // Clubs ('C')
  return (
    <svg viewBox="0 0 24 24" className={className} fill="#111827" aria-hidden="true">
      <circle cx="12" cy="7.5" r="4.2" />
      <circle cx="7.4" cy="13.5" r="4.1" />
      <circle cx="16.6" cy="13.5" r="4.1" />
      <path d="M11 13h2l.8 8h-3.6l.8-8z" />
      <rect x="8.5" y="19.5" width="7" height="2" rx="0.8" />
    </svg>
  );
}

// Little Jester Hat Icon for Wild Joker cards
function WildJokerHat({ className = 'w-4 h-3.5' }) {
  return (
    <svg viewBox="0 0 32 24" className={className} fill="none" aria-hidden="true">
      <path d="M16 14 C10 10 6 4 3 7 C2 9 6 15 11 17 Z" fill="#22c55e" stroke="#111827" strokeWidth="1.5" />
      <path d="M12 15 C12 7 16 2 16 2 C16 2 20 7 20 15 Z" fill="#ef4444" stroke="#111827" strokeWidth="1.5" />
      <path d="M16 14 C22 10 26 4 29 7 C30 9 26 15 21 17 Z" fill="#3b82f6" stroke="#111827" strokeWidth="1.5" />
      <circle cx="3.5" cy="7" r="2.2" fill="#facc15" stroke="#111827" strokeWidth="1" />
      <circle cx="16" cy="2.5" r="2.2" fill="#facc15" stroke="#111827" strokeWidth="1" />
      <circle cx="28.5" cy="7" r="2.2" fill="#facc15" stroke="#111827" strokeWidth="1" />
      <rect x="8" y="15" width="16" height="4.5" rx="2" fill="#facc15" stroke="#111827" strokeWidth="1.3" />
    </svg>
  );
}

// Colorful Printed Joker Jester Artwork
function PrintedJokerArt() {
  return (
    <svg viewBox="0 0 56 84" className="w-full h-full" fill="none" aria-hidden="true">
      <path d="M28 26 C18 18 11 13 9 18 C8 22 14 28 22 30 Z" fill="#a855f7" stroke="#18181b" strokeWidth="1.4" />
      <path d="M28 26 C38 18 45 13 47 18 C48 22 42 28 34 30 Z" fill="#ec4899" stroke="#18181b" strokeWidth="1.4" />
      <path d="M22 28 C24 15 28 8 28 8 C28 8 32 15 34 28 Z" fill="#22c55e" stroke="#18181b" strokeWidth="1.4" />
      <circle cx="9" cy="18" r="2.8" fill="#facc15" stroke="#18181b" strokeWidth="1" />
      <circle cx="28" cy="8" r="2.8" fill="#facc15" stroke="#18181b" strokeWidth="1" />
      <circle cx="47" cy="18" r="2.8" fill="#facc15" stroke="#18181b" strokeWidth="1" />
      <ellipse cx="28" cy="37" rx="9" ry="10" fill="#fde68a" stroke="#18181b" strokeWidth="1.3" />
      <circle cx="25" cy="35" r="1.3" fill="#18181b" />
      <circle cx="31" cy="35" r="1.3" fill="#18181b" />
      <path d="M24.5 41 Q28 45 31.5 41" stroke="#dc2626" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      <path d="M15 48 L21 54 L28 48 L35 54 L41 48 L45 57 L11 57 Z" fill="#facc15" stroke="#18181b" strokeWidth="1.2" />
      <path d="M14 56 L28 56 L28 80 L11 80 Z" fill="#9333ea" stroke="#18181b" strokeWidth="1.2" />
      <path d="M28 56 L42 56 L45 80 L28 80 Z" fill="#dc2626" stroke="#18181b" strokeWidth="1.2" />
    </svg>
  );
}

// Crisp Royal Court Card Illustration strictly framed in the right half of the card
function CourtCardPortrait({ rank, suit }) {
  const isRed = suit === 'H' || suit === 'D';
  const robePrimary = isRed ? '#dc2626' : '#1d4ed8';
  const robeSecondary = isRed ? '#1e3a8a' : '#b91c1c';

  if (rank === 'K') {
    return (
      <svg viewBox="0 0 60 72" className="w-full h-full" fill="none" aria-hidden="true">
        <path d="M14 20 L14 10 L22 15 L30 7 L38 15 L46 10 L46 20 Z" fill="#facc15" stroke="#111827" strokeWidth="1.6" />
        <rect x="14" y="19" width="32" height="5" fill="#f59e0b" stroke="#111827" strokeWidth="1.4" />
        <circle cx="30" cy="13" r="2" fill="#dc2626" />
        <path d="M13 24 Q7 34 12 45 L17 45 Z" fill="#e2e8f0" stroke="#111827" strokeWidth="1.4" />
        <path d="M47 24 Q53 34 48 45 L43 45 Z" fill="#e2e8f0" stroke="#111827" strokeWidth="1.4" />
        <path d="M17 24 H43 V39 Q30 47 17 39 Z" fill="#fde68a" stroke="#111827" strokeWidth="1.4" />
        <circle cx="25" cy="31" r="1.5" fill="#111827" />
        <circle cx="35" cy="31" r="1.5" fill="#111827" />
        <path d="M21 37 Q30 35 39 37 Q35 41 30 39 Q25 41 21 37 Z" fill="#78350f" stroke="#111827" strokeWidth="1" />
        <path d="M23 39 Q30 49 37 39 Z" fill="#92400e" stroke="#111827" strokeWidth="1.2" />
        <path d="M6 48 Q30 42 54 48 L57 72 H3 Z" fill={robePrimary} stroke="#111827" strokeWidth="1.6" />
        <path d="M20 46 H40 V72 H20 Z" fill={robeSecondary} stroke="#111827" strokeWidth="1.3" />
        <path d="M30 46 V72 M20 59 H40" stroke="#facc15" strokeWidth="2.5" />
        <rect x="49" y="14" width="4" height="36" fill="#cbd5e1" stroke="#111827" strokeWidth="1.2" />
        <polygon points="49,14 51,8 53,14" fill="#e2e8f0" stroke="#111827" strokeWidth="1.2" />
        <rect x="45" y="48" width="12" height="3.5" rx="1" fill="#facc15" stroke="#111827" strokeWidth="1.2" />
      </svg>
    );
  }

  if (rank === 'Q') {
    return (
      <svg viewBox="0 0 60 72" className="w-full h-full" fill="none" aria-hidden="true">
        <path d="M10 22 Q30 10 50 22 L54 68 H6 Z" fill={isRed ? '#fee2e2' : '#dbeafe'} stroke="#111827" strokeWidth="1.3" />
        <path d="M16 21 L18 12 L24 17 L30 10 L36 17 L42 12 L44 21 Z" fill="#facc15" stroke="#111827" strokeWidth="1.5" />
        <rect x="16" y="20" width="28" height="4" fill="#f59e0b" stroke="#111827" strokeWidth="1.3" />
        <circle cx="30" cy="14" r="1.8" fill="#dc2626" />
        <path d="M18 24 H42 V38 Q30 46 18 38 Z" fill="#fde68a" stroke="#111827" strokeWidth="1.4" />
        <circle cx="25" cy="31" r="1.4" fill="#111827" />
        <circle cx="35" cy="31" r="1.4" fill="#111827" />
        <path d="M27 38 Q30 40.5 33 38" stroke="#dc2626" strokeWidth="1.6" strokeLinecap="round" fill="none" />
        <path d="M8 47 Q30 41 52 47 L56 72 H4 Z" fill={robePrimary} stroke="#111827" strokeWidth="1.6" />
        <path d="M21 45 H39 V72 H21 Z" fill="#facc15" stroke="#111827" strokeWidth="1.3" />
        <path d="M21 45 L39 72 M39 45 L21 72" stroke="#b45309" strokeWidth="1.2" />
        <line x1="48" y1="30" x2="48" y2="58" stroke="#16a34a" strokeWidth="2.2" />
        <circle cx="48" cy="27" r="4.2" fill="#facc15" stroke="#111827" strokeWidth="1.2" />
        <circle cx="48" cy="27" r="1.8" fill="#dc2626" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 60 72" className="w-full h-full" fill="none" aria-hidden="true">
      <path d="M13 24 C13 13 47 13 47 24 L44 28 H16 Z" fill={robeSecondary} stroke="#111827" strokeWidth="1.5" />
      <path d="M16 19 Q6 10 15 4 Q25 8 32 15" fill="#facc15" stroke="#111827" strokeWidth="1.3" />
      <path d="M18 26 H42 V40 Q30 47 18 40 Z" fill="#fde68a" stroke="#111827" strokeWidth="1.4" />
      <circle cx="25" cy="33" r="1.5" fill="#111827" />
      <circle cx="35" cy="33" r="1.5" fill="#111827" />
      <path d="M25 39 Q30 38 35 39" stroke="#78350f" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M8 47 L30 52 L52 47 L56 72 H4 Z" fill={robePrimary} stroke="#111827" strokeWidth="1.6" />
      <path d="M20 49 L40 72 M40 49 L20 72" stroke="#facc15" strokeWidth="2.4" />
      <line x1="49" y1="8" x2="49" y2="64" stroke="#78350f" strokeWidth="2.4" />
      <path d="M49 14 Q39 18 42 28 L49 24 Z" fill="#e2e8f0" stroke="#111827" strokeWidth="1.3" />
    </svg>
  );
}

// Ornate Red Casino Card Back
export function CardBack({ count, isActive = false, onClick, className = '' }) {
  return (
    <div
      onClick={onClick}
      className={`
        relative rounded-lg bg-white p-[3px] shadow-[0_6px_16px_rgba(0,0,0,0.65)] select-none transition-all duration-150
        ${onClick ? 'cursor-pointer active:scale-95' : ''}
        ${isActive ? 'ring-3 ring-amber-400 shadow-[0_0_20px_rgba(251,191,36,0.65)]' : 'border border-slate-300'}
        ${className}
      `}
    >
      <div
        className="w-full h-full rounded-[5px] border-2 border-[#9f1239] flex flex-col items-center justify-center relative overflow-hidden"
        style={{
          backgroundColor: '#be123c',
          backgroundImage: `
            radial-gradient(circle at 50% 50%, rgba(255,255,255,0.22) 1px, transparent 1px),
            repeating-linear-gradient(45deg, rgba(136,19,55,0.35) 0, rgba(136,19,55,0.35) 3px, transparent 3px, transparent 6px),
            repeating-linear-gradient(-45deg, rgba(136,19,55,0.35) 0, rgba(136,19,55,0.35) 3px, transparent 3px, transparent 6px)
          `,
          backgroundSize: '8px 8px, 10px 10px, 10px 10px'
        }}
      >
        <div className="w-8 h-11 sm:w-10 sm:h-14 rounded-md border border-rose-200/80 bg-rose-950/55 flex flex-col items-center justify-center shadow-inner">
          <span className="text-amber-300 text-base sm:text-lg leading-none drop-shadow">♛</span>
        </div>
      </div>
    </div>
  );
}

export default function CardView({
  card,
  isSelected = false,
  onClick,
  isJoker = false,
  isNewlyDrawn = false,
  isBlindHidden = false,
  size = 'md',
  disabled = false,
  highlight = false,
  className = ''
}) {
  const isMini = size === 'mini';
  const isSm = size === 'sm';

  const sizeClasses = {
    mini: 'w-[36px] h-[50px] sm:w-[42px] sm:h-[58px]',
    xs: 'w-11 h-16 sm:w-13 sm:h-19',
    sm: 'w-[50px] h-[72px] sm:w-[58px] sm:h-[82px]',
    md: 'w-[60px] h-[86px] sm:w-[72px] sm:h-[102px] landscape:w-[60px] landscape:h-[86px] md:landscape:w-[70px] md:landscape:h-[98px]',
    lg: 'w-16 h-24 sm:w-20 sm:h-28',
  }[size] || 'w-[60px] h-[86px] sm:w-[72px] sm:h-[102px]';

  if (isBlindHidden) {
    return (
      <div className={`relative flex flex-col items-center justify-center rounded-lg bg-gradient-to-br from-indigo-950 via-slate-900 to-indigo-900 border-2 border-indigo-400/80 shadow-xl select-none ${sizeClasses} ${className}`}>
        <div className="w-[75%] h-[78%] rounded border border-indigo-400/50 bg-indigo-950/80 flex flex-col items-center justify-center">
          <span className="text-lg sm:text-2xl text-amber-400 font-serif font-black animate-pulse leading-none">?</span>
          <span className="text-[7px] font-black tracking-widest text-indigo-300 uppercase mt-0.5">BLIND</span>
        </div>
      </div>
    );
  }

  if (!card) {
    return (
      <div className={`rounded-lg border-2 border-dashed border-white/25 bg-black/25 flex items-center justify-center text-white/40 text-[10px] font-bold uppercase ${sizeClasses} ${className}`}>
        Empty
      </div>
    );
  }

  const isPrinted = card.isPrintedJoker || card.rank === 'PJ';
  const isRed = card.suit === 'H' || card.suit === 'D';
  const textColor = isRed ? 'text-[#d91a21]' : 'text-[#111827]';
  const isCourt = card.rank === 'K' || card.rank === 'Q' || card.rank === 'J';
  const isWildCard = isJoker && !isPrinted;
  const isAnyJoker = isWildCard || isPrinted;

  return (
    <div
      onClick={!disabled ? onClick : undefined}
      className={`
        relative rounded-lg select-none transition-all duration-150 box-border overflow-hidden
        ${sizeClasses}
        ${isWildCard
          ? 'bg-gradient-to-b from-[#fffbeb] via-[#fef08a] to-[#fde047] border-2 border-amber-500 ring-2 ring-amber-300/80 shadow-[0_0_16px_rgba(250,204,21,0.7)]'
          : isPrinted
          ? 'bg-gradient-to-b from-[#fefce8] via-[#f5e8ff] to-[#e9d5ff] border-2 border-amber-400 ring-2 ring-amber-300/75 shadow-[0_0_16px_rgba(250,204,21,0.65)]'
          : 'bg-gradient-to-b from-[#ffffff] via-[#fdfdfd] to-[#f3f3f1] border border-slate-300'
        }
        ${!disabled ? 'cursor-pointer active:scale-[0.98]' : 'cursor-default'}
        ${isSelected ? 'card-selected ring-2 ring-sky-400' : isAnyJoker ? '' : 'shadow-[0_3px_8px_rgba(0,0,0,0.45)]'}
        ${isNewlyDrawn ? 'ring-2 ring-emerald-400 shadow-[0_0_14px_rgba(16,185,129,0.75)]' : ''}
        ${highlight ? 'ring-2 ring-amber-400' : ''}
        ${className}
      `}
    >
      {isPrinted ? (
        /* PRINTED JOKER: Clean left vertical letters + right Jester illustration (Zero overlap!) */
        <div className="w-full h-full flex items-stretch p-[2px] sm:p-1 gap-0.5">
          <div className={`flex flex-col items-center justify-center flex-shrink-0 font-black text-purple-800 tracking-tighter leading-none ${
            isMini ? 'w-[11px] text-[5.5px]' : isSm ? 'w-[14px] text-[7px]' : 'w-[18px] sm:w-[21px] text-[8.5px] sm:text-[9.5px]'
          }`}>
            <span>J</span>
            <span>O</span>
            <span>K</span>
            <span>E</span>
            <span>R</span>
          </div>
          <div className="flex-1 flex items-center justify-center overflow-hidden">
            <PrintedJokerArt />
          </div>
        </div>
      ) : (
        /* STANDARD CARD: Crisp, clean, non-overlapping Rank + Vector SVG Suit! */
        <div className={`w-full h-full relative ${isMini ? 'p-[3px]' : isSm ? 'p-1' : 'p-1.5'}`}>
          {/* Top-Left Index Column — Cleanly spaced, ALWAYS readable when overlapped, NEVER collides! */}
          <div className={`flex flex-col items-center leading-none ${
            isMini ? 'w-[15px] sm:w-[17px]' : isSm ? 'w-[20px] sm:w-[23px]' : 'w-[25px] sm:w-[29px]'
          } ${textColor}`}>
            <span className={`font-sans font-black tracking-tighter leading-none ${
              isMini
                ? (card.rank === '10' ? 'text-[10px] sm:text-[11px]' : 'text-[12px] sm:text-[14px]')
                : isSm
                ? (card.rank === '10' ? 'text-[13px] sm:text-[15px]' : 'text-[16px] sm:text-[18px]')
                : card.rank === '10'
                ? 'text-[16px] sm:text-[19px] tracking-[-0.08em]'
                : 'text-[19px] sm:text-[23px]'
            }`}>
              {card.rank}
            </span>

            <div className={isMini ? 'mt-[2px]' : isSm ? 'mt-[3px]' : 'mt-[4px]'}>
              <SuitIcon
                suit={card.suit}
                className={
                  isMini
                    ? 'w-3 h-3 sm:w-3.5 sm:h-3.5'
                    : isSm
                    ? 'w-4 h-4 sm:w-[18px] sm:h-[18px]'
                    : 'w-[19px] h-[19px] sm:w-[23px] sm:h-[23px]'
                }
              />
            </div>

            {/* Wild Joker Jester Hat cleanly below the suit icon */}
            {isWildCard && (
              <div className={isMini ? 'mt-[2px]' : 'mt-1'}>
                <WildJokerHat className={isMini ? 'w-3 h-2.5' : isSm ? 'w-4 h-3' : 'w-5 h-4 sm:w-6 sm:h-4.5'} />
              </div>
            )}
          </div>

          {/* Right Half Art ONLY for Court Cards (K, Q, J) — strictly clear of the left index strip! */}
          {isCourt && !isMini && (
            <div className={`absolute right-1 bottom-1 pointer-events-none ${
              isSm ? 'left-[24px] top-[20px]' : 'left-[30px] sm:left-[35px] top-[20px] sm:top-[24px]'
            }`}>
              <CourtCardPortrait rank={card.rank} suit={card.suit} />
            </div>
          )}

          {/* For Table-Center Single Cards (sm size, non-court), show a crisp centered suit pip in lower-right with zero overlap */}
          {!isCourt && isSm && (
            <div className="absolute right-1.5 bottom-1.5 pointer-events-none opacity-85">
              <SuitIcon suit={card.suit} className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
          )}
        </div>
      )}

      {/* "NEW" Drawn Card Badge cleanly pinned top-right (never overlaps top-left rank!) */}
      {isNewlyDrawn && (
        <div className="absolute top-0.5 right-0.5 px-1 py-[1px] bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-[7px] sm:text-[8px] rounded shadow uppercase tracking-wider border border-white z-30 leading-tight">
          NEW
        </div>
      )}
    </div>
  );
}
