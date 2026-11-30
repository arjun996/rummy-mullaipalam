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

// Classic Royal Court Card (Two-Headed Reversible Royalty: King, Queen, Jack)
function CourtCardArt({ rank, suit }) {
  const isRed = suit === 'H' || suit === 'D';
  const suitChar = SUIT_SYMBOLS[suit] || '♠';

  const renderHalf = () => {
    if (rank === 'K') {
      return (
        <g>
          {/* King Crown */}
          <path d="M24 13 L24 6 L32 10 L40 4 L48 10 L56 6 L56 13 Z" fill="#facc15" stroke="#18181b" strokeWidth="1" />
          <rect x="24" y="13" width="32" height="4" fill="#f59e0b" stroke="#18181b" strokeWidth="0.8" />
          <circle cx="40" cy="9" r="1.5" fill="#dc2626" />
          <circle cx="31" cy="11" r="1.2" fill="#2563eb" />
          <circle cx="49" cy="11" r="1.2" fill="#2563eb" />

          {/* Hair locks */}
          <path d="M22 17 Q15 25 18 36 Q22 41 25 41" fill="#e2e8f0" stroke="#1e293b" strokeWidth="1" />
          <path d="M58 17 Q65 25 62 36 Q58 41 55 41" fill="#e2e8f0" stroke="#1e293b" strokeWidth="1" />
          <path d="M19 25 Q16 32 19 36 M61 25 Q64 32 61 36" stroke="#3b82f6" strokeWidth="0.6" fill="none" />

          {/* Face */}
          <path d="M26 17 Q40 17 54 17 Q54 35 40 39 Q26 35 26 17 Z" fill="#fde68a" stroke="#1e293b" strokeWidth="0.8" />
          <line x1="31" y1="21" x2="37" y2="20" stroke="#18181b" strokeWidth="1" />
          <line x1="43" y1="20" x2="49" y2="21" stroke="#18181b" strokeWidth="1" />
          <circle cx="34" cy="23.5" r="1" fill="#18181b" />
          <circle cx="46" cy="23.5" r="1" fill="#18181b" />
          <path d="M40 21 L41.5 26 L38.5 27" fill="none" stroke="#b45309" strokeWidth="0.8" />

          {/* Royal Mustache & Beard */}
          <path d="M31 29 Q40 28 49 29 Q44 32 40 30 Q36 32 31 29 Z" fill="#78350f" stroke="#18181b" strokeWidth="0.8" />
          <path d="M34 31 Q40 39 46 31 Z" fill="#9a3412" stroke="#18181b" strokeWidth="0.8" />

          {/* Ermine Collar & Ornate Robe */}
          <path d="M18 39 Q40 44 62 39 L66 52 L14 52 Z" fill="#f8fafc" stroke="#1e293b" strokeWidth="0.8" />
          
          {/* Royal Brocade Tabard */}
          <rect x="27" y="38" width="26" height="14" fill={isRed ? "#dc2626" : "#1e3a8a"} stroke="#18181b" strokeWidth="1" />
          <path d="M40 38 L40 52 M27 45 L53 45" stroke="#facc15" strokeWidth="1.5" />
          <rect x="37" y="42" width="6" height="6" fill="#facc15" transform="rotate(45 40 45)" stroke="#18181b" strokeWidth="0.6" />

          {/* Shoulders / Sleeves */}
          <path d="M7 42 Q15 37 23 40 L21 52 L7 52 Z" fill={isRed ? "#1d4ed8" : "#dc2626"} stroke="#18181b" strokeWidth="0.8" />
          <path d="M73 42 Q65 37 57 40 L59 52 L73 52 Z" fill={isRed ? "#1d4ed8" : "#dc2626"} stroke="#18181b" strokeWidth="0.8" />

          {/* Upright Royal Sword */}
          <rect x="10" y="14" width="3" height="32" fill="#cbd5e1" stroke="#18181b" strokeWidth="0.8" />
          <polygon points="10,14 11.5,10 13,14" fill="#cbd5e1" stroke="#18181b" strokeWidth="0.8" />
          <rect x="7" y="44" width="9" height="2.5" rx="0.5" fill="#f59e0b" stroke="#18181b" strokeWidth="0.8" />
          <circle cx="11.5" cy="49" r="1.5" fill="#f59e0b" stroke="#18181b" strokeWidth="0.8" />
          <circle cx="11.5" cy="44.5" r="2.8" fill="#fde68a" stroke="#18181b" strokeWidth="0.8" />

          {/* Corner Miniature Suit Pip */}
          <text x="69" y="22" textAnchor="middle" fontSize="11" fill={isRed ? "#dc2626" : "#18181b"} fontWeight="bold" fontFamily="serif">
            {suitChar}
          </text>
        </g>
      );
    }

    if (rank === 'Q') {
      return (
        <g>
          {/* Queen Veil */}
          <path d="M17 17 Q40 9 63 17 L67 52 L13 52 Z" fill={isRed ? "#fee2e2" : "#dbeafe"} stroke="#1e293b" strokeWidth="0.8" />

          {/* Queen Tiara / Crown */}
          <path d="M26 14 L26 8 L33 12 L40 7 L47 12 L54 8 L54 14 Z" fill="#facc15" stroke="#18181b" strokeWidth="0.9" />
          <rect x="26" y="14" width="28" height="3.5" fill="#f59e0b" stroke="#18181b" strokeWidth="0.8" />
          <circle cx="40" cy="10.5" r="1.3" fill="#dc2626" />
          <circle cx="32" cy="12" r="1.1" fill="#2563eb" />
          <circle cx="48" cy="12" r="1.1" fill="#2563eb" />

          {/* Hair locks */}
          <path d="M22 18 Q17 28 21 38" stroke="#18181b" strokeWidth="1.2" fill="none" />
          <path d="M58 18 Q63 28 59 38" stroke="#18181b" strokeWidth="1.2" fill="none" />

          {/* Face */}
          <path d="M27 16 Q40 16 53 16 Q53 34 40 38 Q27 34 27 16 Z" fill="#fde68a" stroke="#1e293b" strokeWidth="0.8" />
          <line x1="32" y1="20.5" x2="37" y2="20" stroke="#18181b" strokeWidth="0.9" />
          <line x1="43" y1="20" x2="48" y2="20.5" stroke="#18181b" strokeWidth="0.9" />
          <circle cx="34.5" cy="23" r="0.9" fill="#18181b" />
          <circle cx="45.5" cy="23" r="0.9" fill="#18181b" />
          <path d="M38 31 Q40 33 42 31" stroke="#dc2626" strokeWidth="1.2" fill="none" />

          {/* Royal Gown Neckline & Necklace */}
          <path d="M22 34 Q40 40 58 34 L64 52 L16 52 Z" fill={isRed ? "#dc2626" : "#1d4ed8"} stroke="#18181b" strokeWidth="0.9" />
          <path d="M32 33 Q40 37 48 33" stroke="#f59e0b" strokeWidth="1" fill="none" />
          <circle cx="40" cy="35.5" r="1.3" fill={isRed ? "#2563eb" : "#dc2626"} />

          {/* Bodice */}
          <rect x="31" y="37" width="18" height="15" fill="#facc15" stroke="#18181b" strokeWidth="0.8" />
          <path d="M31 37 L49 52 M49 37 L31 52" stroke="#b45309" strokeWidth="0.8" />

          {/* Sleeves */}
          <path d="M9 39 Q17 33 24 37 L21 52 L9 52 Z" fill={isRed ? "#facc15" : "#fee2e2"} stroke="#18181b" strokeWidth="0.8" />
          <path d="M71 39 Q63 33 56 37 L59 52 L71 52 Z" fill={isRed ? "#facc15" : "#fee2e2"} stroke="#18181b" strokeWidth="0.8" />

          {/* Scepter / Golden Flower in Hand */}
          <line x1="14" y1="24" x2="14" y2="46" stroke="#16a34a" strokeWidth="1.3" />
          <circle cx="14" cy="22" r="3.2" fill="#f59e0b" stroke="#18181b" strokeWidth="0.8" />
          <circle cx="14" cy="22" r="1.2" fill="#dc2626" />
          <circle cx="14" cy="40" r="2.8" fill="#fde68a" stroke="#18181b" strokeWidth="0.8" />

          {/* Corner Miniature Suit Pip */}
          <text x="69" y="22" textAnchor="middle" fontSize="11" fill={isRed ? "#dc2626" : "#18181b"} fontWeight="bold" fontFamily="serif">
            {suitChar}
          </text>
        </g>
      );
    }

    if (rank === 'J') {
      return (
        <g>
          {/* Jack Feathered Beret */}
          <path d="M23 16 C23 9 57 9 57 16 L55 21 L25 21 Z" fill={isRed ? "#1d4ed8" : "#dc2626"} stroke="#18181b" strokeWidth="1" />
          <path d="M23 15 Q13 7 19 2 Q27 5 35 11" fill={isRed ? "#facc15" : "#ffffff"} stroke="#18181b" strokeWidth="0.9" />

          {/* Hair locks */}
          <path d="M21 20 Q16 28 21 37" stroke="#18181b" strokeWidth="1.2" fill="none" />
          <path d="M59 20 Q64 28 59 37" stroke="#18181b" strokeWidth="1.2" fill="none" />

          {/* Face */}
          <path d="M26 17 Q40 17 54 17 Q54 35 40 39 Q26 35 26 17 Z" fill="#fde68a" stroke="#1e293b" strokeWidth="0.8" />
          <circle cx="34" cy="23" r="1" fill="#18181b" />
          <circle cx="46" cy="23" r="1" fill="#18181b" />
          <path d="M33 28.5 Q40 27.5 47 28.5 Q44 30.5 40 29.5 Q36 30.5 33 28.5 Z" fill="#78350f" stroke="#18181b" strokeWidth="0.7" />

          {/* Warrior Collar & Tunic */}
          <path d="M22 34 L40 39 L58 34 L62 52 L18 52 Z" fill={isRed ? "#dc2626" : "#1e3a8a"} stroke="#18181b" strokeWidth="0.9" />
          
          {/* Pauldrons (Shoulder Armor) */}
          <path d="M9 39 Q17 33 23 37 L21 52 L7 52 Z" fill="#cbd5e1" stroke="#18181b" strokeWidth="0.9" />
          <path d="M71 39 Q63 33 57 37 L59 52 L73 52 Z" fill="#cbd5e1" stroke="#18181b" strokeWidth="0.9" />

          {/* Heraldic Tunic Chevron */}
          <path d="M29 37 L51 52 M51 37 L29 52" stroke="#facc15" strokeWidth="1.5" />

          {/* Halberd / Axe weapon */}
          <line x1="12" y1="4" x2="12" y2="52" stroke="#78350f" strokeWidth="2" />
          <polygon points="12,2 9,7 15,7" fill="#e2e8f0" stroke="#18181b" strokeWidth="0.8" />
          <path d="M12 9 Q5 13 8 20 L12 17 Z" fill="#e2e8f0" stroke="#18181b" strokeWidth="0.8" />
          <circle cx="12" cy="39" r="2.8" fill="#fde68a" stroke="#18181b" strokeWidth="0.8" />

          {/* Corner Miniature Suit Pip */}
          <text x="69" y="22" textAnchor="middle" fontSize="11" fill={isRed ? "#dc2626" : "#18181b"} fontWeight="bold" fontFamily="serif">
            {suitChar}
          </text>
        </g>
      );
    }

    return null;
  };

  return (
    <div className="w-full h-full flex items-center justify-center p-0.5 sm:p-1 overflow-hidden select-none">
      <svg viewBox="0 0 80 104" className="w-full h-full max-h-[72px] sm:max-h-[88px] landscape:max-h-[64px]" fill="none">
        {/* Inner traditional card border */}
        <rect x="2" y="2" width="76" height="100" rx="2" stroke="#18181b" strokeWidth="0.8" fill="#fffdfa" />

        {/* Top Half Figure */}
        <g>
          {renderHalf()}
        </g>

        {/* Center Waist Dividing Band */}
        <line x1="3" y1="52" x2="77" y2="52" stroke="#d97706" strokeWidth="1.8" />
        <line x1="3" y1="52" x2="77" y2="52" stroke="#18181b" strokeWidth="0.8" strokeDasharray="3 2" />

        {/* Inverted Bottom Half Figure (Exact 180° mathematical mirror rotation) */}
        <g transform="rotate(180 40 52)">
          {renderHalf()}
        </g>
      </svg>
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
        <div className="absolute top-1 right-1 px-1.5 py-0.5 bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-500 text-slate-950 font-black text-[8px] sm:text-[9px] rounded-md shadow-md uppercase tracking-wider animate-pulse border border-white z-40 whitespace-nowrap drop-shadow">
          ✨ NEW
        </div>
      )}

      {/* Golden JOKER Badge tag if card functions as Wild Joker */}
      {isJoker && !isPrinted && (
        <div className={`absolute ${isNewlyDrawn ? 'bottom-1 left-1' : 'top-1 right-1'} px-1.5 py-0.5 bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-black text-[8px] rounded-md shadow-md uppercase tracking-tighter border border-amber-200 z-40`}>
          ★ JOKER
        </div>
      )}
    </div>
  );
}
