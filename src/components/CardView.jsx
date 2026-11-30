import React from 'react';

const SUIT_SYMBOLS = {
  'S': '♠',
  'H': '♥',
  'D': '♦',
  'C': '♣',
  'PJ': '★'
};

const SUIT_COLORS = {
  'S': 'text-neutral-900',
  'C': 'text-neutral-900',
  'H': 'text-red-600',
  'D': 'text-red-600',
  'PJ': 'text-amber-600'
};

// Royal Court Card Center Illustrations (King, Queen, Jack)
function CourtCardArt({ rank, suit, colorClass }) {
  const isRed = suit === 'H' || suit === 'D';
  const accentColor = isRed ? '#dc2626' : '#1e293b';
  const goldColor = '#d97706';

  if (rank === 'K') {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center p-0.5">
        <svg viewBox="0 0 48 64" className="w-full h-full max-h-10 sm:max-h-12 landscape:max-h-7" fill="none">
          {/* Royal King Crown & Robe Pattern */}
          <rect x="6" y="8" width="36" height="48" rx="4" fill="#fef3c7" stroke={accentColor} strokeWidth="1.5" />
          <path d="M12 20 L24 12 L36 20 L32 30 L16 30 Z" fill={goldColor} stroke={accentColor} strokeWidth="1" />
          {/* Crown Jewels */}
          <circle cx="24" cy="12" r="2" fill={accentColor} />
          <circle cx="12" cy="20" r="1.5" fill={accentColor} />
          <circle cx="36" cy="20" r="1.5" fill={accentColor} />
          {/* King Face */}
          <circle cx="24" cy="24" r="5" fill="#fde68a" stroke={accentColor} strokeWidth="0.8" />
          {/* Royal Beard */}
          <path d="M21 27 Q24 33 27 27 Z" fill="#b45309" />
          {/* Scepter / Sword */}
          <line x1="34" y1="26" x2="34" y2="48" stroke={goldColor} strokeWidth="2.5" strokeLinecap="round" />
          <line x1="31" y1="30" x2="37" y2="30" stroke={accentColor} strokeWidth="1.5" />
          {/* Center Suit Insignia */}
          <text x="24" y="44" textAnchor="middle" fontSize="13" fill={accentColor} fontWeight="bold" fontFamily="serif">
            {SUIT_SYMBOLS[suit]}
          </text>
        </svg>
      </div>
    );
  }

  if (rank === 'Q') {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center p-0.5">
        <svg viewBox="0 0 48 64" className="w-full h-full max-h-10 sm:max-h-12 landscape:max-h-7" fill="none">
          {/* Royal Queen Tiara & Robe */}
          <rect x="6" y="8" width="36" height="48" rx="4" fill="#fdf2f8" stroke={accentColor} strokeWidth="1.5" />
          <path d="M14 22 L18 14 L24 18 L30 14 L34 22 Z" fill={goldColor} stroke={accentColor} strokeWidth="1" />
          {/* Queen Crown Jewels */}
          <circle cx="18" cy="14" r="1.5" fill={accentColor} />
          <circle cx="24" cy="18" r="1.5" fill="#ec4899" />
          <circle cx="30" cy="14" r="1.5" fill={accentColor} />
          {/* Face */}
          <circle cx="24" cy="25" r="5" fill="#fce7f3" stroke={accentColor} strokeWidth="0.8" />
          {/* Rose / Flower Scepter */}
          <circle cx="33" cy="33" r="3" fill="#f43f5e" />
          <line x1="33" y1="36" x2="33" y2="48" stroke="#15803d" strokeWidth="2" strokeLinecap="round" />
          {/* Center Suit Insignia */}
          <text x="24" y="44" textAnchor="middle" fontSize="13" fill={accentColor} fontWeight="bold" fontFamily="serif">
            {SUIT_SYMBOLS[suit]}
          </text>
        </svg>
      </div>
    );
  }

  if (rank === 'J') {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center p-0.5">
        <svg viewBox="0 0 48 64" className="w-full h-full max-h-10 sm:max-h-12 landscape:max-h-7" fill="none">
          {/* Royal Jack Feather Cap & Armor */}
          <rect x="6" y="8" width="36" height="48" rx="4" fill="#eff6ff" stroke={accentColor} strokeWidth="1.5" />
          {/* Feather Beret */}
          <path d="M14 22 C14 14 34 14 34 22 Z" fill="#3b82f6" stroke={accentColor} strokeWidth="1" />
          <path d="M18 16 Q12 10 16 6" stroke="#ef4444" strokeWidth="2" strokeLinecap="round" fill="none" />
          {/* Face */}
          <circle cx="24" cy="25" r="4.5" fill="#fed7aa" stroke={accentColor} strokeWidth="0.8" />
          {/* Halberd / Axe */}
          <line x1="14" y1="20" x2="14" y2="48" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" />
          <path d="M14 22 L9 26 L14 30 Z" fill="#64748b" />
          {/* Center Suit Insignia */}
          <text x="25" y="44" textAnchor="middle" fontSize="13" fill={accentColor} fontWeight="bold" fontFamily="serif">
            {SUIT_SYMBOLS[suit]}
          </text>
        </svg>
      </div>
    );
  }

  // Ace pip or numbered pips
  return null;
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
  highlight = false
}) {
  // Blind hidden joker card back
  if (isBlindHidden) {
    return (
      <div className="relative flex flex-col items-center justify-center rounded-xl bg-gradient-to-br from-indigo-950 via-slate-900 to-indigo-900 border-2 border-indigo-400/60 shadow-xl select-none w-13 h-20 sm:w-16 sm:h-24">
        <div className="w-8 h-12 rounded border border-indigo-500/40 bg-indigo-950/70 flex flex-col items-center justify-center">
          <span className="text-xl sm:text-2xl text-amber-400 font-serif font-black animate-pulse">?</span>
          <span className="text-[7px] font-black tracking-widest text-indigo-300 uppercase">BLIND</span>
        </div>
      </div>
    );
  }

  if (!card) {
    return (
      <div className="w-13 h-20 sm:w-16 sm:h-24 rounded-xl border-2 border-dashed border-emerald-600/30 bg-emerald-950/20 flex items-center justify-center text-emerald-400/40 text-[10px] font-medium font-serif">
        Empty
      </div>
    );
  }

  const isPrinted = card.isPrintedJoker || card.rank === 'PJ';
  const suitIcon = SUIT_SYMBOLS[card.suit] || '♠';
  const colorClass = SUIT_COLORS[card.suit] || 'text-neutral-900';
  const isCourt = card.rank === 'K' || card.rank === 'Q' || card.rank === 'J';
  const isAce = card.rank === 'A';

  // Responsive sizing classes (Generous, bold, highly legible playing cards)
  const sizeClasses = {
    xs: 'w-13 h-19 sm:w-15 sm:h-21 text-xs',
    sm: 'w-15 h-21 sm:w-17 sm:h-24 text-xs sm:text-sm',
    md: 'w-16 h-23 sm:w-20 sm:h-28 landscape:w-15 landscape:h-21 text-xs sm:text-sm',
    lg: 'w-18 h-26 sm:w-23 sm:h-32 text-sm sm:text-base',
  }[size] || 'w-16 h-23 sm:w-20 sm:h-28 landscape:w-15 landscape:h-21 text-xs sm:text-sm';

  return (
    <div
      onClick={!disabled ? onClick : undefined}
      className={`
        relative flex flex-col justify-between p-0.5 sm:p-1 rounded-xl bg-gradient-to-b from-white via-[#fdfdfc] to-[#f4f2ec] select-none
        transition-all duration-150 active:scale-95 cursor-pointer box-border hover:-translate-y-1 overflow-visible
        ${sizeClasses}
        ${isSelected ? 'card-selected z-30 ring-2 ring-sky-400' : 'shadow-[0_2px_5px_rgba(0,0,0,0.3)] hover:shadow-xl z-10'}
        ${isJoker ? 'joker-glow ring-2 ring-amber-400 border-amber-300' : 'border border-slate-300'}
        ${isNewlyDrawn ? 'ring-3 ring-emerald-400 shadow-emerald-500/50 shadow-lg' : ''}
        ${disabled ? 'opacity-60 cursor-not-allowed' : ''}
        ${highlight ? 'ring-2 ring-emerald-400' : ''}
      `}
      style={{
        boxShadow: isSelected 
          ? '0 14px 28px rgba(0,0,0,0.5), 0 0 0 2.5px #38bdf8' 
          : '0 2px 5px rgba(0,0,0,0.25), inset 0 0 0 0.5px rgba(255,255,255,0.9)'
      }}
    >
      {/* Top Left Index - Pinned to corner so rank & suit are ALWAYS 100% visible during horizontal card overlaps */}
      <div className={`flex flex-col items-start leading-none pl-0.5 pt-0.2 sm:pt-0.5 ${colorClass}`}>
        <span className="font-serif font-black tracking-tight text-[11px] sm:text-sm landscape:text-[10px]">
          {isPrinted ? 'JK' : card.rank}
        </span>
        <span className="text-[10px] sm:text-xs landscape:text-[9px] leading-none font-serif mt-0.5">{suitIcon}</span>
      </div>

      {/* Center Art - Classic OG Playing Card Style */}
      <div className={`self-center flex flex-col items-center justify-center flex-1 w-full my-auto overflow-hidden ${colorClass}`}>
        {isPrinted ? (
          <div className="flex flex-col items-center justify-center">
            <span className="text-xl sm:text-2xl landscape:text-lg drop-shadow">🃏</span>
            <span className="text-[7px] sm:text-[8px] font-black text-amber-600 uppercase tracking-tighter font-serif">JOKER</span>
          </div>
        ) : isCourt ? (
          <CourtCardArt rank={card.rank} suit={card.suit} colorClass={colorClass} />
        ) : isAce ? (
          <div className="flex flex-col items-center justify-center">
            <span className="text-2xl sm:text-3xl landscape:text-xl font-serif drop-shadow-sm leading-none">{suitIcon}</span>
            <span className="text-[8px] font-serif font-bold opacity-60 uppercase tracking-widest mt-0.5 landscape:hidden">ACE</span>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center">
            <span className="text-xl sm:text-2xl landscape:text-lg font-serif drop-shadow-sm leading-none">{suitIcon}</span>
          </div>
        )}
      </div>

      {/* Bottom Right Corner Index (Inverted - hidden on compact mobile landscape) */}
      <div className={`flex flex-col items-end leading-none rotate-180 pr-0.5 pb-0.2 sm:pb-0.5 landscape:hidden ${colorClass}`}>
        <span className="font-serif font-black tracking-tight text-[11px] sm:text-sm">
          {isPrinted ? 'JK' : card.rank}
        </span>
        <span className="text-[10px] sm:text-xs leading-none font-serif mt-0.5">{suitIcon}</span>
      </div>

      {/* "NEW" Drawn Card Badge tag if this is the card just drawn from table */}
      {isNewlyDrawn && (
        <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-500 text-slate-950 font-black text-[9px] rounded-full shadow-xl uppercase tracking-wider animate-bounce border-2 border-white z-50 whitespace-nowrap drop-shadow-md">
          ✨ NEW
        </div>
      )}

      {/* Golden JOKER Badge tag if card functions as Wild Joker */}
      {isJoker && !isPrinted && (
        <div className="absolute -top-2 -right-1 px-1.5 py-0.2 bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-black text-[8px] rounded-full shadow-md uppercase tracking-tighter border border-amber-200">
          ★ JOKER
        </div>
      )}
    </div>
  );
}
