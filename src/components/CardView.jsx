import React from 'react';

const SUIT_SYMBOLS = {
  'S': '♠',
  'H': '♥',
  'D': '♦',
  'C': '♣',
  'PJ': '★'
};

const SUIT_COLORS = {
  'S': 'text-[#111111]',
  'C': 'text-[#111111]',
  'H': 'text-[#d91a21]',
  'D': 'text-[#d91a21]',
  'PJ': 'text-[#9333ea]'
};

// Little Jester Hat Icon for Wild Joker cards (matches classic Indian Rummy look)
function WildJokerHat({ className = 'w-4 h-4 sm:w-5 sm:h-5' }) {
  return (
    <svg viewBox="0 0 32 24" className={className} fill="none">
      {/* Left green horn */}
      <path d="M16 14 C10 10 6 4 3 7 C2 9 6 15 11 17 Z" fill="#22c55e" stroke="#111827" strokeWidth="1.4" />
      {/* Center red horn */}
      <path d="M12 15 C12 7 16 2 16 2 C16 2 20 7 20 15 Z" fill="#ef4444" stroke="#111827" strokeWidth="1.4" />
      {/* Right blue horn */}
      <path d="M16 14 C22 10 26 4 29 7 C30 9 26 15 21 17 Z" fill="#3b82f6" stroke="#111827" strokeWidth="1.4" />
      {/* Golden bells */}
      <circle cx="3.5" cy="7" r="2.2" fill="#facc15" stroke="#111827" strokeWidth="1" />
      <circle cx="16" cy="2.5" r="2.2" fill="#facc15" stroke="#111827" strokeWidth="1" />
      <circle cx="28.5" cy="7" r="2.2" fill="#facc15" stroke="#111827" strokeWidth="1" />
      {/* Gold headband */}
      <rect x="8" y="15" width="16" height="4.5" rx="2" fill="#facc15" stroke="#111827" strokeWidth="1.3" />
    </svg>
  );
}

// Colorful Printed Joker Jester Artwork
function PrintedJokerArt() {
  return (
    <svg viewBox="0 0 60 88" className="w-full h-full" fill="none">
      {/* Jester Hat */}
      <path d="M30 28 C20 20 12 14 10 19 C9 23 16 29 24 31 Z" fill="#a855f7" stroke="#18181b" strokeWidth="1.4" />
      <path d="M30 28 C40 20 48 14 50 19 C51 23 44 29 36 31 Z" fill="#ec4899" stroke="#18181b" strokeWidth="1.4" />
      <path d="M24 29 C26 16 30 9 30 9 C30 9 34 16 36 29 Z" fill="#22c55e" stroke="#18181b" strokeWidth="1.4" />
      <circle cx="10" cy="19" r="3" fill="#facc15" stroke="#18181b" strokeWidth="1" />
      <circle cx="30" cy="9" r="3" fill="#facc15" stroke="#18181b" strokeWidth="1" />
      <circle cx="50" cy="19" r="3" fill="#facc15" stroke="#18181b" strokeWidth="1" />

      {/* Face */}
      <ellipse cx="30" cy="39" rx="10" ry="11" fill="#fde68a" stroke="#18181b" strokeWidth="1.3" />
      <circle cx="26.5" cy="37" r="1.4" fill="#18181b" />
      <circle cx="33.5" cy="37" r="1.4" fill="#18181b" />
      <path d="M26 43 Q30 47 34 43" stroke="#dc2626" strokeWidth="1.6" strokeLinecap="round" fill="none" />

      {/* Collar ruffles */}
      <path d="M16 50 L23 56 L30 50 L37 56 L44 50 L48 59 L12 59 Z" fill="#facc15" stroke="#18181b" strokeWidth="1.3" />

      {/* Colorful Costume */}
      <path d="M15 58 L30 58 L30 84 L12 84 Z" fill="#9333ea" stroke="#18181b" strokeWidth="1.3" />
      <path d="M30 58 L45 58 L48 84 L30 84 Z" fill="#dc2626" stroke="#18181b" strokeWidth="1.3" />
      <circle cx="22" cy="70" r="2.2" fill="#facc15" />
      <circle cx="38" cy="70" r="2.2" fill="#22c55e" />
    </svg>
  );
}

// Crisp Royal Court Card Illustration (King, Queen, Jack) seated cleanly in lower-right corner
function CourtCardPortrait({ rank, suit }) {
  const isRed = suit === 'H' || suit === 'D';
  const robePrimary = isRed ? '#dc2626' : '#1d4ed8';
  const robeSecondary = isRed ? '#1e3a8a' : '#b91c1c';

  if (rank === 'K') {
    return (
      <svg viewBox="0 0 64 72" className="w-full h-full" fill="none">
        {/* Crown */}
        <path d="M16 20 L16 10 L24 15 L32 7 L40 15 L48 10 L48 20 Z" fill="#facc15" stroke="#111827" strokeWidth="1.6" />
        <rect x="16" y="19" width="32" height="5" fill="#f59e0b" stroke="#111827" strokeWidth="1.4" />
        <circle cx="32" cy="13" r="2" fill="#dc2626" />
        <circle cx="23" cy="16" r="1.5" fill="#2563eb" />
        <circle cx="41" cy="16" r="1.5" fill="#2563eb" />
        {/* Hair */}
        <path d="M15 24 Q9 34 14 45 L19 45 Z" fill="#e2e8f0" stroke="#111827" strokeWidth="1.4" />
        <path d="M49 24 Q55 34 50 45 L45 45 Z" fill="#e2e8f0" stroke="#111827" strokeWidth="1.4" />
        {/* Face */}
        <path d="M19 24 H45 V39 Q32 47 19 39 Z" fill="#fde68a" stroke="#111827" strokeWidth="1.4" />
        <circle cx="27" cy="31" r="1.5" fill="#111827" />
        <circle cx="37" cy="31" r="1.5" fill="#111827" />
        {/* Mustache & Beard */}
        <path d="M23 37 Q32 35 41 37 Q37 41 32 39 Q27 41 23 37 Z" fill="#78350f" stroke="#111827" strokeWidth="1" />
        <path d="M25 39 Q32 49 39 39 Z" fill="#92400e" stroke="#111827" strokeWidth="1.2" />
        {/* Royal Robe */}
        <path d="M8 48 Q32 42 56 48 L60 72 H4 Z" fill={robePrimary} stroke="#111827" strokeWidth="1.6" />
        <path d="M22 46 H42 V72 H22 Z" fill={robeSecondary} stroke="#111827" strokeWidth="1.3" />
        <path d="M32 46 V72 M22 59 H42" stroke="#facc15" strokeWidth="2.5" />
        {/* Sword */}
        <rect x="52" y="14" width="4" height="36" fill="#cbd5e1" stroke="#111827" strokeWidth="1.2" />
        <polygon points="52,14 54,8 56,14" fill="#e2e8f0" stroke="#111827" strokeWidth="1.2" />
        <rect x="48" y="48" width="12" height="3.5" rx="1" fill="#facc15" stroke="#111827" strokeWidth="1.2" />
      </svg>
    );
  }

  if (rank === 'Q') {
    return (
      <svg viewBox="0 0 64 72" className="w-full h-full" fill="none">
        {/* Veil */}
        <path d="M12 22 Q32 10 52 22 L56 68 H8 Z" fill={isRed ? '#fee2e2' : '#dbeafe'} stroke="#111827" strokeWidth="1.3" />
        {/* Tiara */}
        <path d="M18 21 L20 12 L26 17 L32 10 L38 17 L44 12 L46 21 Z" fill="#facc15" stroke="#111827" strokeWidth="1.5" />
        <rect x="18" y="20" width="28" height="4" fill="#f59e0b" stroke="#111827" strokeWidth="1.3" />
        <circle cx="32" cy="14" r="1.8" fill="#dc2626" />
        {/* Face */}
        <path d="M20 24 H44 V38 Q32 46 20 38 Z" fill="#fde68a" stroke="#111827" strokeWidth="1.4" />
        <circle cx="27" cy="31" r="1.4" fill="#111827" />
        <circle cx="37" cy="31" r="1.4" fill="#111827" />
        <path d="M29 38 Q32 40.5 35 38" stroke="#dc2626" strokeWidth="1.6" strokeLinecap="round" fill="none" />
        {/* Royal Gown */}
        <path d="M10 47 Q32 41 54 47 L58 72 H6 Z" fill={robePrimary} stroke="#111827" strokeWidth="1.6" />
        <path d="M23 45 H41 V72 H23 Z" fill="#facc15" stroke="#111827" strokeWidth="1.3" />
        <path d="M23 45 L41 72 M41 45 L23 72" stroke="#b45309" strokeWidth="1.2" />
        {/* Rose / Scepter */}
        <line x1="51" y1="30" x2="51" y2="58" stroke="#16a34a" strokeWidth="2.2" />
        <circle cx="51" cy="27" r="4.5" fill="#facc15" stroke="#111827" strokeWidth="1.2" />
        <circle cx="51" cy="27" r="2" fill="#dc2626" />
      </svg>
    );
  }

  // Jack (J)
  return (
    <svg viewBox="0 0 64 72" className="w-full h-full" fill="none">
      {/* Feathered Cap */}
      <path d="M15 24 C15 13 49 13 49 24 L46 28 H18 Z" fill={robeSecondary} stroke="#111827" strokeWidth="1.5" />
      <path d="M18 19 Q8 10 17 4 Q27 8 34 15" fill="#facc15" stroke="#111827" strokeWidth="1.3" />
      {/* Face */}
      <path d="M20 26 H44 V40 Q32 47 20 40 Z" fill="#fde68a" stroke="#111827" strokeWidth="1.4" />
      <circle cx="27" cy="33" r="1.5" fill="#111827" />
      <circle cx="37" cy="33" r="1.5" fill="#111827" />
      <path d="M27 39 Q32 38 37 39" stroke="#78350f" strokeWidth="1.5" strokeLinecap="round" />
      {/* Tunic & Armor */}
      <path d="M10 47 L32 52 L54 47 L58 72 H6 Z" fill={robePrimary} stroke="#111827" strokeWidth="1.6" />
      <path d="M22 49 L42 72 M42 49 L22 72" stroke="#facc15" strokeWidth="2.4" />
      {/* Halberd */}
      <line x1="52" y1="8" x2="52" y2="64" stroke="#78350f" strokeWidth="2.4" />
      <path d="M52 14 Q42 18 45 28 L52 24 Z" fill="#e2e8f0" stroke="#111827" strokeWidth="1.3" />
    </svg>
  );
}

// Ornate Red Casino Card Back (Matches classic Indian Rummy draw deck)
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
      {/* Classic Ornate Crimson Back Pattern */}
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
        {/* Center Ornate Crest */}
        <div className="w-8 h-11 sm:w-10 sm:h-14 rounded-md border border-rose-200/80 bg-rose-950/55 flex flex-col items-center justify-center shadow-inner">
          <span className="text-amber-300 text-sm sm:text-base leading-none drop-shadow">♛</span>
          {count !== undefined && (
            <span className="text-[10px] sm:text-xs font-black text-white mt-0.5 leading-none">
              {count}
            </span>
          )}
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
  // Responsive card dimensions matching classic landscape Indian Rummy proportions
  const isMini = size === 'mini';
  const sizeClasses = {
    mini: 'w-[34px] h-[48px] sm:w-[40px] sm:h-[56px]',
    xs: 'w-11 h-16 sm:w-13 sm:h-19',
    sm: 'w-12 h-18 sm:w-14 sm:h-20 landscape:w-12 landscape:h-17',
    md: 'w-[58px] h-[84px] sm:w-[70px] sm:h-[100px] landscape:w-[58px] landscape:h-[84px] md:landscape:w-[68px] md:landscape:h-[96px]',
    lg: 'w-16 h-24 sm:w-20 sm:h-28',
  }[size] || 'w-[58px] h-[84px] sm:w-[70px] sm:h-[100px] landscape:w-[58px] landscape:h-[84px]';

  // Blind hidden joker card back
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
  const suitIcon = SUIT_SYMBOLS[card.suit] || '♠';
  const colorClass = SUIT_COLORS[card.suit] || 'text-[#111111]';
  const isCourt = card.rank === 'K' || card.rank === 'Q' || card.rank === 'J';
  const isWildCard = isJoker && !isPrinted;

  return (
    <div
      onClick={!disabled ? onClick : undefined}
      className={`
        relative rounded-lg select-none transition-all duration-150 box-border overflow-hidden
        ${sizeClasses}
        ${isWildCard
          ? 'bg-gradient-to-b from-[#eef2ff] via-[#e2e8ff] to-[#d6e0ff] border border-indigo-300'
          : 'bg-gradient-to-b from-[#ffffff] via-[#fdfdfd] to-[#f1f1ef] border border-slate-300/90'
        }
        ${!disabled ? 'cursor-pointer active:scale-[0.98]' : 'cursor-default'}
        ${isSelected ? 'card-selected ring-2 ring-sky-400' : 'shadow-[0_3px_8px_rgba(0,0,0,0.45)]'}
        ${isNewlyDrawn ? 'ring-2 ring-emerald-400 shadow-[0_0_14px_rgba(16,185,129,0.75)]' : ''}
        ${highlight ? 'ring-2 ring-amber-400' : ''}
        ${className}
      `}
    >
      {isPrinted ? (
        /* PRINTED JOKER CARD: Bold vertical JOKER text on left + Jester art on right (readable even when overlapped!) */
        <div className={`w-full h-full flex items-stretch ${isMini ? 'p-[1px]' : 'p-0.5 sm:p-1'}`}>
          <div className={`flex flex-col items-center justify-center ${isMini ? 'w-[40%] text-[6px] leading-none' : 'w-[32%] text-[9px] sm:text-[10px] leading-[1.05]'} font-black text-purple-800 tracking-tighter select-none`}>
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
        /* STANDARD PLAYING CARD: Giant high-contrast top-left Rank + Suit (100% legible in single-row overlap!) */
        <div className={`w-full h-full relative ${isMini ? 'p-0.5' : 'p-1 sm:p-1.5'}`}>
          {/* Left Index Strip (Always visible when cards overlap!) */}
          <div className={`flex flex-col items-center ${isMini ? 'w-[14px] sm:w-[16px]' : 'w-[24px] sm:w-[28px]'} leading-none ${colorClass}`}>
            <span className={`font-sans font-black tracking-tighter ${
              isMini
                ? (card.rank === '10' ? 'text-[10px] sm:text-[11px]' : 'text-[12px] sm:text-[13px]')
                : card.rank === '10'
                ? 'text-[17px] sm:text-[21px] landscape:text-[16px] md:landscape:text-[20px] -ml-0.5'
                : 'text-[20px] sm:text-[25px] landscape:text-[19px] md:landscape:text-[24px]'
            }`}>
              {card.rank}
            </span>
            <span className={`${isMini ? 'text-[11px] sm:text-[13px]' : 'text-[19px] sm:text-[24px] landscape:text-[18px] md:landscape:text-[22px]'} leading-none -mt-0.5`}>
              {suitIcon}
            </span>

            {/* Wild Joker Jester Hat directly under suit on left strip */}
            {isWildCard && (
              <div className="mt-0.5 drop-shadow-sm">
                <WildJokerHat className={isMini ? 'w-3 h-2.5' : 'w-5 h-4 sm:w-6 sm:h-4.5'} />
              </div>
            )}
          </div>

          {/* Right / Bottom-Right Card Body Art */}
          {isCourt ? (
            <div className={`absolute right-0.5 bottom-0.5 ${isMini ? 'w-[54%] h-[58%]' : 'w-[58%] h-[64%]'} pointer-events-none`}>
              <CourtCardPortrait rank={card.rank} suit={card.suit} />
            </div>
          ) : (
            <div className={`absolute ${isMini ? 'right-1 bottom-0.5' : 'right-1.5 bottom-1'} pointer-events-none opacity-90 leading-none ${colorClass}`}>
              <span className={`${isMini ? 'text-[15px] sm:text-[18px]' : 'text-[26px] sm:text-[34px] landscape:text-[24px] md:landscape:text-[32px]'} font-serif`}>
                {suitIcon}
              </span>
            </div>
          )}
        </div>
      )}

      {/* "NEW" Drawn Card Badge cleanly inside top-right corner (never clipped!) */}
      {isNewlyDrawn && (
        <div className="absolute top-0.5 right-0.5 px-1 py-[1px] bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-[7px] sm:text-[8px] rounded shadow uppercase tracking-wider border border-white z-30 leading-tight">
          NEW
        </div>
      )}
    </div>
  );
}
