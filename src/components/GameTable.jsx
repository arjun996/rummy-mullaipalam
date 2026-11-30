import React, { useState, useEffect } from 'react';
import CardView from './CardView';
import {
  isCardJoker,
  calculateHandScore,
  autoGroupCards,
  evaluateGroup
} from '../utils/rummyEngine';
import {
  playDrawSound,
  playDiscardSound,
  playJokerUnlockSound,
  playWinSound,
  playDropSound,
  playTimerTickSound,
  playTimeoutAlertSound,
  vibrateMobile
} from '../utils/audio';
import confetti from 'canvas-confetti';
import {
  Trophy,
  Volume2,
  VolumeX,
  Layers,
  ArrowDownToLine,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Sparkles,
  ArrowRight,
  Eye,
  EyeOff,
  RotateCcw,
  LogOut,
  UserPlus,
  Maximize2,
  Minimize2,
  Smartphone
} from 'lucide-react';
import { hardRefreshApp } from '../utils/reload';

// Animated SVG Circular Turn Timer Component
function TurnTimerCircle({ timeLeft, totalTime = 30, size = 36, strokeWidth = 3 }) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const validTotal = Math.max(1, totalTime || 30);
  const progress = Math.max(0, Math.min(1, timeLeft / validTotal));
  const dashoffset = circumference * (1 - progress);

  const isUrgent = timeLeft <= 5;
  const isWarning = timeLeft <= 10 && !isUrgent;

  const strokeColor = isUrgent ? '#ef4444' : isWarning ? '#f59e0b' : '#10b981';

  return (
    <div className="relative flex items-center justify-center flex-shrink-0 select-none" style={{ width: size, height: size }}>
      <svg className="w-full h-full -rotate-90" viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="rgba(255, 255, 255, 0.15)"
          strokeWidth={strokeWidth}
          fill="rgba(0, 0, 0, 0.45)"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={dashoffset}
          strokeLinecap="round"
          className="transition-[stroke-dashoffset] duration-1000 ease-linear"
          fill="none"
        />
      </svg>
      <span className={`absolute text-[10px] sm:text-[11px] font-black tracking-tighter ${isUrgent ? 'text-red-400 animate-pulse' : 'text-white'}`}>
        {timeLeft}s
      </span>
    </div>
  );
}

export default function GameTable({
  room,
  playerId,
  onDrawCard,
  onDiscardCard,
  onDropRound,
  onDeclareHand,
  onUpdateGroups,
  onApproveShow,
  onPlayerLeaveOption,
  onAddMidGamePlayer,
  onNextRound,
  onOpenScoreboard,
  soundEnabled,
  onToggleSound,
  onLeaveRoom
}) {
  const me = room?.players?.find(p => p.id === playerId);
  const isMyTurn = room?.currentTurnPlayerId === playerId;
  const isDrawPhase = isMyTurn && room?.turnPhase === 'draw';
  const isDiscardPhase = isMyTurn && room?.turnPhase === 'discard';

  const [selectedCardIds, setSelectedCardIds] = useState([]);
  const [jokerAlert, setJokerAlert] = useState(false);
  const [declareConfirm, setDeclareConfirm] = useState(false);
  const [newlyDrawnCardId, setNewlyDrawnCardId] = useState(null);
  const [validationToast, setValidationToast] = useState(null);

  // Leave & Add Player Modal States
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [showAddPlayerModal, setShowAddPlayerModal] = useState(false);
  const [newPlayerName, setNewPlayerName] = useState('');
  const [newPlayerScoreMode, setNewPlayerScoreMode] = useState('max');
  const [newPlayerCustomScore, setNewPlayerCustomScore] = useState(0);
  const [newPlayerIsBot, setNewPlayerIsBot] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Toggle true mobile landscape fullscreen
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().then(() => {
        setIsFullscreen(true);
        try {
          screen.orientation?.lock?.('landscape').catch(() => {});
        } catch {}
      }).catch(() => {});
    } else {
      document.exitFullscreen?.().then(() => {
        setIsFullscreen(false);
      }).catch(() => {});
    }
  };

  // Turn Timer Countdown (Default 30s, customizable per room)
  const turnTimeoutSec = Number(room?.turnTimeoutSeconds || room?.settings?.turnTimeout || 30);
  const [timeLeft, setTimeLeft] = useState(turnTimeoutSec);

  useEffect(() => {
    if (room?.state !== 'playing') {
      setTimeLeft(turnTimeoutSec);
      return;
    }

    const calcRemaining = () => {
      const now = Date.now();
      const startTime = room?.turnStartTime || now;
      const elapsed = Math.floor((now - startTime) / 1000);
      return Math.max(0, turnTimeoutSec - elapsed);
    };

    setTimeLeft(calcRemaining());

    const interval = setInterval(() => {
      setTimeLeft(prev => {
        const next = Math.max(0, prev - 1);
        if (isMyTurn && next <= 5 && next > 0) {
          playTimerTickSound();
          vibrateMobile(30);
        }
        return next;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [room?.turnStartTime, room?.currentTurnPlayerId, room?.turnPhase, room?.state, turnTimeoutSec, isMyTurn]);

  // Clear newly drawn card id when entering draw phase
  useEffect(() => {
    if (isDrawPhase) {
      setNewlyDrawnCardId(null);
      setSelectedCardIds([]);
    }
  }, [isDrawPhase]);

  // Fallback 5 groups if not initialized
  const playerGroups = me?.groups && me.groups.length >= 4 
    ? (me.groups.length === 4 ? [...me.groups, []] : me.groups) 
    : [[], [], [], [], []];

  // Client-side real time hand score
  const handEval = calculateHandScore(playerGroups, room?.wildJoker);
  const is13CardsComplete = handEval.isValidDeclare && me?.hand?.length === 13;

  // Monitor Blind Joker Unlock
  useEffect(() => {
    if (me?.hasUnlockedJoker && room?.settings?.jokerMode === 'blind') {
      playJokerUnlockSound();
      vibrateMobile(100);
      setJokerAlert(true);
      const timer = setTimeout(() => setJokerAlert(false), 4000);
      return () => clearTimeout(timer);
    }
  }, [me?.hasUnlockedJoker]);

  // Round Win Confetti
  useEffect(() => {
    if (room?.state === 'declared' || room?.state === 'round_ended' || room?.state === 'match_ended') {
      if (room?.winner?.id === playerId || room?.declaredBy === playerId) {
        playWinSound();
        try {
          confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
        } catch {
          // ignore
        }
      }
    }
  }, [room?.state]);

  // Handle Card Click (Toggle Selection for Multiple Cards)
  const handleCardClick = (card, fromGroupIndex) => {
    setSelectedCardIds(prev => {
      if (prev.includes(card.id)) {
        return prev.filter(id => id !== card.id);
      } else {
        vibrateMobile(20);
        return [...prev, card.id];
      }
    });
  };

  // Multiple Card Selection Validation & Grouping ("Set ആക്കുക")
  const handleMakeSet = () => {
    if (selectedCardIds.length < 3 || selectedCardIds.length > 6) {
      setValidationToast({
        type: 'error',
        message: 'സെറ്റ് ആക്കാൻ കുറഞ്ഞത് 3 കാർഡുകൾ സെലക്ട് ചെയ്യുക (Select at least 3 cards)'
      });
      setTimeout(() => setValidationToast(null), 3500);
      return;
    }

    const allCards = playerGroups.flat();
    const selectedCards = allCards.filter(c => selectedCardIds.includes(c.id));
    const evalType = evaluateGroup(selectedCards, room?.wildJoker);

    // USER REQUIREMENT: "ath check cheiyanm set aahno enn enkil matre set avan padullu"
    if (evalType === 'invalid') {
      vibrateMobile(100);
      setValidationToast({
        type: 'error',
        message: '⚠️ ഇത് ശരിയായ സെറ്റ് അല്ല! ഒരേ സ്യൂട്ടിലെ തുടർച്ചയായ കാർഡുകളോ (Sequence) അല്ലെങ്കിൽ ഒരേ റാങ്കുള്ള വ്യത്യസ്ത സ്യൂട്ടുകളോ (Set) ആയിരിക്കണം.'
      });
      setTimeout(() => setValidationToast(null), 4000);
      return;
    }

    // Valid sequence or set!
    playWinSound();
    vibrateMobile(50);
    const label = evalType === 'pure_seq' ? 'Pure Sequence' : evalType === 'impure_seq' ? '2nd Sequence' : 'Set';
    setValidationToast({
      type: 'success',
      message: `✅ ശരിയായ ${label} രൂപീകരിച്ചു!`
    });
    setTimeout(() => setValidationToast(null), 3000);

    // Immediate Joker Reveal on forming Pure Sequence before turn
    if (evalType === 'pure_seq' && room?.settings?.jokerMode === 'blind' && !me?.hasUnlockedJoker) {
      playJokerUnlockSound();
      setCelebrationMsg('🎉 Pure Sequence ലഭിച്ചു! ജോക്കർ തുറന്നു! (Joker Revealed!)');
      setTimeout(() => setCelebrationMsg(null), 4000);
    }

    // User requirement: Keep cards visible and rearrangeable in slot. NEVER merge or hide cards unexpectedly!
    // Find which slot holds the majority of selected cards
    const slotCounts = playerGroups.map((g, idx) => ({
      idx,
      selectedCount: g.filter(c => selectedCardIds.includes(c.id)).length,
      totalCount: g.length
    }));
    slotCounts.sort((a, b) => b.selectedCount - a.selectedCount);

    const primarySlotIdx = slotCounts[0]?.idx ?? 0;

    // Remove selected cards from all slots
    const newGroups = playerGroups.map(g => g.filter(c => !selectedCardIds.includes(c.id)));

    // If primary slot is now completely empty OR only had the selected cards, put selected cards right into primary slot!
    if (newGroups[primarySlotIdx].length === 0) {
      newGroups[primarySlotIdx] = [...selectedCards];
    } else {
      // Primary slot had some leftover unselected cards.
      // Find an empty slot for the selected set, checking from last row upwards: [3, 4, 1, 2]
      const preferredSlots = [3, 4, 1, 2];
      let emptySlotIdx = preferredSlots.find(idx => newGroups[idx].length === 0) ?? -1;
      if (emptySlotIdx !== -1) {
        newGroups[emptySlotIdx] = [...selectedCards];
      } else {
        // Place set in primarySlot and safely move leftover unselected cards to slot with fewest cards
        const leftover = [...newGroups[primarySlotIdx]];
        newGroups[primarySlotIdx] = [...selectedCards];
        const otherSlots = newGroups.map((g, idx) => ({ idx, len: g.length })).filter(s => s.idx !== primarySlotIdx);
        otherSlots.sort((a, b) => a.len - b.len);
        newGroups[otherSlots[0].idx].push(...leftover);
      }
    }

    setSelectedCardIds([]);
    onUpdateGroups(newGroups);
  };

  const handleClearSelection = () => {
    setSelectedCardIds([]);
  };

  // Move selected card(s) to destination slot at specific position:
  // insertIndex = 0 (first/beginning), insertIndex = -1 (end/last), or insertIndex = n (middle/between cards)
  const handleMoveCard = (cardId, toGroupIndex, insertIndex = -1) => {
    const idsToMove = selectedCardIds.includes(cardId) && selectedCardIds.length > 0
      ? selectedCardIds
      : [cardId];

    const allCards = playerGroups.flat();
    const cardsToMove = [];
    for (const id of idsToMove) {
      const c = allCards.find(card => card.id === id);
      if (c && !cardsToMove.some(existing => existing.id === c.id)) {
        cardsToMove.push(c);
      }
    }
    if (cardsToMove.length === 0) return;

    // Remove from target slot (if reordering within same slot) and from other slots
    const targetGroupWithoutMoved = playerGroups[toGroupIndex].filter(c => !idsToMove.includes(c.id));
    const newGroups = playerGroups.map((g, idx) => {
      if (idx === toGroupIndex) return targetGroupWithoutMoved;
      return g.filter(c => !idsToMove.includes(c.id));
    });

    // Place cards into target slot at desired insertion point
    const targetGroup = [...newGroups[toGroupIndex]];
    if (insertIndex === 0) {
      // First / beginning
      targetGroup.unshift(...cardsToMove);
    } else if (insertIndex > 0 && insertIndex < targetGroup.length) {
      // Middle / between cards
      targetGroup.splice(insertIndex, 0, ...cardsToMove);
    } else {
      // End / last
      targetGroup.push(...cardsToMove);
    }
    newGroups[toGroupIndex] = targetGroup;

    playDrawSound();
    vibrateMobile(30);
    setSelectedCardIds([]);
    onUpdateGroups(newGroups);
  };

  // Move selected card to a destination slot (default to end)
  const handleSlotClick = (toGroupIndex) => {
    if (selectedCardIds.length === 0) return;
    const primaryId = selectedCardIds[selectedCardIds.length - 1];
    handleMoveCard(primaryId, toGroupIndex, -1);
  };

  // Drag and Drop Handlers
  const handleDragStart = (e, cardId, fromGroupIndex) => {
    try {
      e.dataTransfer.setData('text/plain', JSON.stringify({ cardId, fromGroupIndex }));
      e.dataTransfer.effectAllowed = 'move';
    } catch {}
    if (!selectedCardIds.includes(cardId)) {
      setSelectedCardIds([cardId]);
    }
  };

  const handleDragOverSlot = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDropOnSlot = (e, toGroupIndex) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      const raw = e.dataTransfer.getData('text/plain');
      if (raw) {
        const { cardId } = JSON.parse(raw);
        if (cardId) {
          handleMoveCard(cardId, toGroupIndex, -1);
          return;
        }
      }
    } catch {}
    if (selectedCardIds.length > 0) {
      handleMoveCard(selectedCardIds[selectedCardIds.length - 1], toGroupIndex, -1);
    }
  };

  const handleDropOnCard = (e, toGroupIndex, toCardIndex) => {
    e.preventDefault();
    e.stopPropagation();
    let cardId = null;
    try {
      const raw = e.dataTransfer.getData('text/plain');
      if (raw) {
        const parsed = JSON.parse(raw);
        cardId = parsed.cardId;
      }
    } catch {}
    if (!cardId && selectedCardIds.length > 0) {
      cardId = selectedCardIds[selectedCardIds.length - 1];
    }
    if (!cardId) return;

    // Detect if cursor is in left half (place before) or right half (place after)
    const rect = e.currentTarget.getBoundingClientRect();
    const isLeftHalf = (e.clientX - rect.left) < (rect.width / 2);
    const insertPos = isLeftHalf ? toCardIndex : toCardIndex + 1;
    handleMoveCard(cardId, toGroupIndex, insertPos);
  };

  const handleDropOnDiscard = (e) => {
    e.preventDefault();
    if (!isDiscardPhase) return;
    let targetId = selectedCardIds[selectedCardIds.length - 1];
    try {
      const raw = e.dataTransfer.getData('text/plain');
      if (raw) {
        const data = JSON.parse(raw);
        if (data.cardId) targetId = data.cardId;
      }
    } catch {}
    if (targetId) {
      playDiscardSound();
      vibrateMobile(40);
      onDiscardCard(targetId);
      setSelectedCardIds([]);
      setNewlyDrawnCardId(null);
    }
  };

  const handleExitMatch = () => {
    if (onLeaveRoom) {
      onLeaveRoom();
    } else {
      setShowLeaveModal(true);
    }
  };

  const cardIdToDiscard = selectedCardIds[selectedCardIds.length - 1];

  // Draw Card
  const handleDraw = (source) => {
    if (!isDrawPhase) {
      if (isDiscardPhase) {
        // Player tapped Discard Pile while in Discard phase!
        if (cardIdToDiscard) {
          handleDiscard();
        } else if (newlyDrawnCardId) {
          // If no card manually selected, automatically discard the newly drawn card!
          onDiscardCard(newlyDrawnCardId);
          setNewlyDrawnCardId(null);
          setSelectedCardIds([]);
        } else {
          alert('കയ്യിൽ നിന്ന് ഒഴിവാക്കേണ്ട കാർഡ് ടാപ്പ് ചെയ്ത് സെലക്ട് ചെയ്യുക (Select a card from hand to discard)');
        }
      }
      return;
    }
    playDrawSound();
    vibrateMobile(30);
    const drawnId = onDrawCard(source);
    if (drawnId) {
      setNewlyDrawnCardId(drawnId);
    }
  };

  // Discard Card
  const handleDiscard = () => {
    if (!isDiscardPhase) return;
    const targetId = cardIdToDiscard || drawnCardObj?.id;
    if (!targetId) {
      alert('കയ്യിൽ നിന്ന് ഒഴിവാക്കേണ്ട കാർഡ് ടാപ്പ് ചെയ്ത് സെലക്ട് ചെയ്യുക (Tap a card to discard)');
      return;
    }
    playDiscardSound();
    vibrateMobile(40);
    onDiscardCard(targetId);
    setSelectedCardIds([]);
    setNewlyDrawnCardId(null);
  };

  // Auto Sort
  const handleAutoGroup = () => {
    if (!me?.hand) return;
    const sortedGroups = autoGroupCards(me.hand, room?.wildJoker);
    onUpdateGroups(sortedGroups);
    setSelectedCardIds([]);
  };

  // Drop
  const handleDrop = () => {
    if (!isDrawPhase) return;
    const dropPts = me.turnsPlayedThisRound === 0 ? room?.settings?.firstDrop : room?.settings?.middleDrop;
    if (window.confirm(`Are you sure you want to Drop this round for ${dropPts} points? (ഡ്രോപ്പ് ചെയ്യണോ?)`)) {
      playDropSound();
      onDropRound();
    }
  };

  // Declare
  const handleDeclare = (forcedCardId) => {
    const targetCardId = forcedCardId || cardIdToDiscard;
    if (!targetCardId) {
      alert('ഷോ ചെയ്യാൻ കയ്യിൽ നിന്ന് 1 കാർഡ് ഫിനിഷ് സ്ലോട്ടിലേക്ക് സെലക്ട് ചെയ്യുക (Select 1 card to discard & finish)');
      return;
    }
    onDeclareHand(targetCardId);
    setSelectedCardIds([]);
    setDeclareConfirm(false);
  };

  // Check if Joker is revealed to this player
  const canSeeJoker = room?.wildJoker !== null;
  const isBlindMode = room?.settings?.jokerMode === 'blind';

  // Drawn card detection for discard phase
  const drawnCardObj = me?.hand?.find(c => c.id === (me?.lastDrawnCardId || newlyDrawnCardId)) ||
    (isDiscardPhase && me?.hand?.length === 14 ? (me?.groups?.[0]?.[me.groups[0].length - 1] || me.hand[me.hand.length - 1]) : null);

  // User requirement: "aa eduth card center sectionil kanikkunnille avide ath matram alla ozhivakkan vere card aan select cheiyunnathenil ath venam kanikkan ennit avide ulla ozhivakkal click cheithalum select cheitha card venm pokan"
  const selectedCardObj = me?.hand?.find(c => c.id === cardIdToDiscard);
  const activeDiscardCard = selectedCardObj || drawnCardObj;

  // Quick discard the drawn card
  const handleDiscardDrawnCard = () => {
    if (drawnCardObj) {
      playDiscardSound();
      vibrateMobile(40);
      onDiscardCard(drawnCardObj.id);
      setSelectedCardIds([]);
      setNewlyDrawnCardId(null);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full felt-table overflow-hidden select-none relative">
      {/* TOP BAR: Room info, Turn, Actions (Clean, spacious, un-congested alignment) */}
      <div className="px-2.5 sm:px-4 py-1.5 landscape:px-2 landscape:py-0.5 landscape:h-8 bg-slate-950/90 border-b border-emerald-900/60 backdrop-blur-md flex items-center justify-between gap-2 z-20">
        {/* Left: Room info */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-1 justify-start min-w-0">
          <span className="font-mono font-bold text-amber-400 text-xs landscape:text-[10px] px-2 py-0.5 bg-slate-900 rounded-lg border border-slate-700 shadow-inner">
            {room?.code}
          </span>
          <span className="text-[11px] landscape:text-[10px] font-semibold text-slate-300 whitespace-nowrap">
            R{room?.roundNumber}
          </span>
          {isBlindMode ? (
            <span className="hidden md:inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-indigo-950 border border-indigo-700/60 text-indigo-300 font-semibold whitespace-nowrap">
              <EyeOff className="w-3 h-3" /> Blind Joker
            </span>
          ) : (
            <span className="hidden md:inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-emerald-950 border border-emerald-700/60 text-emerald-300 font-semibold whitespace-nowrap">
              <Eye className="w-3 h-3" /> Open Joker
            </span>
          )}
        </div>

        {/* Center: Turn Status (Sleek "YOU" badge with live circular timer ring & lives count) */}
        <div className="flex items-center justify-center flex-shrink-0">
          {isMyTurn ? (
            <div className="flex items-center gap-2 px-2.5 py-1 rounded-2xl bg-gradient-to-r from-amber-950/80 via-slate-950 to-amber-950/80 border border-amber-500/70 shadow-lg ring-1 ring-amber-400/50">
              {/* Circular Timeout Ring */}
              <TurnTimerCircle timeLeft={timeLeft} totalTime={turnTimeoutSec} size={36} strokeWidth={3.5} />

              {/* YOU & Lives Counter */}
              <div className="flex flex-col items-start leading-none pr-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm sm:text-base font-black text-amber-300 tracking-wider drop-shadow">
                    YOU
                  </span>
                  <span
                    className="px-1.5 py-0.5 rounded-full bg-slate-900 border border-rose-500/70 text-rose-300 font-black text-[10px] sm:text-[11px] flex items-center gap-0.5 shadow-sm"
                    title="നിങ്ങളുടെ ബാക്കി ലൈഫുകൾ (Remaining Lives)"
                  >
                    ❤️ {me?.lives !== undefined ? me.lives : 5}
                  </span>
                </div>
                <span className="text-[9px] text-amber-200/80 font-bold mt-0.5 whitespace-nowrap">
                  {isDrawPhase ? 'Draw 1 card' : (handEval.isValidDeclare ? '🏆 Show!' : 'Discard 1 card')}
                </span>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 px-2 py-1 rounded-2xl bg-slate-900/90 border border-slate-700/60 shadow-md">
              {/* Active Opponent Circular Timeout Ring */}
              <TurnTimerCircle timeLeft={timeLeft} totalTime={turnTimeoutSec} size={32} strokeWidth={3} />

              <div className="flex flex-col items-start leading-none pr-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs sm:text-sm font-bold text-slate-200 truncate max-w-[85px] sm:max-w-[120px]">
                    {room?.players?.find(p => p.id === room.currentTurnPlayerId)?.name || 'Waiting...'}
                  </span>
                  <span
                    className="px-1.5 py-0.5 rounded-full bg-slate-950 border border-slate-700 text-rose-300 font-bold text-[9px] sm:text-[10px] flex items-center gap-0.5"
                    title="My Remaining Lives"
                  >
                    ❤️ {me?.lives !== undefined ? me.lives : 5}
                  </span>
                </div>
                <span className="text-[9px] text-slate-400 font-medium mt-0.5 whitespace-nowrap">
                  Thinking...
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Right: Actions (Cleanly aligned, without congestion) */}
        <div className="flex items-center gap-1 sm:gap-1.5 flex-1 justify-end">
          <button
            onClick={toggleFullscreen}
            className="p-1.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 text-amber-300 border border-slate-700 active:scale-95 transition-all cursor-pointer shadow-sm"
            title="സ്ക്രീൻ തിരിക്കുക / Rotate Screen"
          >
            <Smartphone className="w-3.5 h-3.5 rotate-90 text-amber-400" />
          </button>
          <button
            onClick={onToggleSound}
            className="p-1.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 text-slate-300 border border-slate-700 active:scale-95 transition-all cursor-pointer shadow-sm"
            title="Toggle Sound"
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-400" /> : <VolumeX className="w-3.5 h-3.5 text-slate-500" />}
          </button>
          <button
            onClick={onOpenScoreboard}
            className="flex items-center gap-1 px-1.5 sm:px-2 py-1 sm:py-1.5 rounded-xl bg-amber-950/60 hover:bg-amber-900/60 border border-amber-600/50 text-amber-300 text-xs font-semibold active:scale-95 transition-all cursor-pointer shadow-sm"
            title="View Scoreboard"
          >
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline text-[11px]">Score</span>
          </button>
          <button
            onClick={() => setShowAddPlayerModal(true)}
            className="flex items-center gap-1 px-1.5 sm:px-2 py-1 sm:py-1.5 rounded-xl bg-indigo-950/70 hover:bg-indigo-900/80 border border-indigo-600/50 text-indigo-300 text-xs font-semibold active:scale-95 transition-all cursor-pointer shadow-sm"
            title="Add Player mid-game (കളിക്കാരനെ ചേർക്കുക)"
          >
            <UserPlus className="w-3.5 h-3.5 text-indigo-400" />
            <span className="hidden md:inline text-[11px]">+Player</span>
          </button>
          <button
            onClick={handleExitMatch}
            className="flex items-center gap-1 px-2 py-1 sm:py-1.5 rounded-xl bg-rose-950/70 hover:bg-rose-900/80 border border-rose-600/50 text-rose-300 text-xs font-semibold active:scale-95 transition-all cursor-pointer shadow-sm"
            title="Exit / Close Match (കളി നിർത്തുക)"
          >
            <LogOut className="w-3.5 h-3.5 text-rose-400" />
            <span className="text-[11px]">Exit</span>
          </button>
        </div>
      </div>

      {/* OPPONENTS STRIP */}
      <div className="px-2 py-1 landscape:py-0.5 landscape:h-7 bg-black/30 border-b border-emerald-950/80 flex items-center justify-around gap-1 sm:gap-2 overflow-x-auto no-scrollbar z-10">
        {room?.players
          ?.filter(p => p.id !== playerId)
          .map(opp => {
            const isOppTurn = room.currentTurnPlayerId === opp.id;
            const isEliminated = room?.settings?.maxPoints > 0 && opp.score >= room.settings.maxPoints;

            return (
              <div
                key={opp.id}
                className={`flex items-center gap-1.5 sm:gap-2 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-xl border transition-all ${
                  isOppTurn
                    ? 'bg-amber-950/40 border-amber-500/70 shadow-sm ring-1 ring-amber-400/50'
                    : isEliminated
                    ? 'bg-rose-950/20 border-rose-900/40 opacity-50'
                    : opp.status === 'dropped'
                    ? 'bg-slate-900/40 border-slate-700/40 opacity-70'
                    : 'bg-slate-900/60 border-slate-800'
                }`}
              >
                <div className="relative">
                  <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-lg bg-slate-800 text-slate-200 flex items-center justify-center font-bold text-[10px] sm:text-xs border border-slate-700">
                    {opp.isBot ? '🤖' : opp.name.charAt(0).toUpperCase()}
                  </div>
                  {isOppTurn && (
                    <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-amber-400 animate-ping"></span>
                  )}
                </div>

                <div className="flex flex-col leading-tight">
                  <span className="text-[10px] sm:text-[11px] font-bold text-slate-200 truncate max-w-[80px]">
                    {opp.name}
                  </span>
                  <div className="flex items-center gap-1 text-[8px] sm:text-[9px] text-slate-400">
                    {isEliminated ? (
                      <span className="text-rose-400 font-bold">OUT</span>
                    ) : opp.status === 'dropped' ? (
                      <span className="text-amber-400 font-bold">DROPPED</span>
                    ) : (
                      <>
                        <span>🎴 {opp.cardCount || 13}</span>
                        <span className="text-rose-400 font-bold">❤️{opp.lives !== undefined ? opp.lives : 5}</span>
                      </>
                    )}
                    <span>• {opp.score}p</span>
                    {isOppTurn && (
                      <span className="text-amber-300 font-black ml-0.5 bg-amber-950/80 px-1 py-0.2 rounded border border-amber-500/40 animate-pulse">
                        ⏱️{timeLeft}s
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
      </div>

      {/* CENTER TABLE FELT: Draw Piles, Cut Joker, Discard Pile, Score Counter */}
      <div className="flex-1 flex flex-col justify-between p-1.5 sm:p-2 relative z-10 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {/* SHOW REVIEW BANNER (User requirement: rearrange cards to minimize points before approving show) */}
        {room?.state === 'show_review' && (
          <div className="p-3 my-1.5 rounded-2xl bg-gradient-to-r from-amber-950 via-slate-900 to-amber-950 border-2 border-amber-400 shadow-2xl flex flex-col sm:flex-row items-center justify-between gap-3 animate-fadeIn z-30">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-400/40 flex items-center justify-center flex-shrink-0 animate-bounce">
                <Trophy className="w-5 h-5" />
              </div>
              <div className="text-left">
                <div className="text-sm sm:text-base font-black text-amber-300 flex items-center gap-1.5 flex-wrap">
                  <span className="text-amber-400 text-lg animate-pulse">🔥</span>
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-400 drop-shadow">
                    അപ്പേട്ടൻ കീ!
                  </span>
                  <span className="text-white text-xs sm:text-sm font-extrabold">
                    ({room?.players?.find(p => p.id === room.declaredBy)?.name} ജയിച്ചു!)
                  </span>
                </div>
                <div className="text-[11px] text-slate-300 mt-0.5">
                  പോയിന്റ് കുറയ്ക്കാൻ കാർഡുകൾ താഴത്തെ സ്ലോട്ടുകളിൽ ക്രമീകരിക്കുക. ശേഷം സമർപ്പിക്കുക.
                </div>
              </div>
            </div>

            <button
              onClick={onApproveShow}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-xs shadow-lg active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer flex-shrink-0 animate-pulse"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>സമർപ്പിക്കുക / Approve ({handEval.points} pts)</span>
            </button>
          </div>
        )}
        {/* Table Center Row: Decks & Joker & Drawn Card (Luxury Felt Plate) */}
        <div className="inline-flex items-center justify-center gap-2.5 sm:gap-6 my-auto py-1 px-3 sm:px-6 mx-auto rounded-2xl bg-black/40 border border-amber-500/20 shadow-2xl backdrop-blur-sm">
          {/* Closed Deck (Draw) - Full size matching standard cards */}
          <div className="flex flex-col items-center">
            <div
              onClick={() => handleDraw('deck')}
              className={`
                relative w-16 h-23 sm:w-20 sm:h-28 landscape:w-15 landscape:h-21 rounded-xl bg-gradient-to-br from-blue-900 via-indigo-950 to-slate-900 border-2 border-blue-400 shadow-2xl flex flex-col items-center justify-between p-1 select-none cursor-pointer transition-all active:scale-95
                ${isDrawPhase ? 'ring-4 ring-amber-400 animate-pulse shadow-amber-500/50' : 'hover:border-blue-300'}
              `}
              title="Draw Deck: ഇവിടെ തൊട്ടാൽ കാർഡ് എടുക്കാം"
            >
              <div className="w-full flex justify-between items-center px-1">
                <span className="text-[9px] sm:text-[10px] font-black text-amber-300">DRAW</span>
                <span className="text-xs sm:text-sm">🎴</span>
              </div>
              <div className="w-9 h-13 sm:w-12 sm:h-17 landscape:w-8 landscape:h-12 rounded-lg border border-blue-400/40 bg-blue-950/70 flex flex-col items-center justify-center shadow-inner">
                <span className="text-sm sm:text-xl landscape:text-xs">🃏</span>
                <span className="text-[10px] sm:text-xs font-black text-blue-200 mt-0.5">
                  {room?.deckCount ?? 50}
                </span>
              </div>
              <span className="text-[8px] sm:text-[9px] font-black text-amber-400/90 uppercase tracking-widest">
                {isDrawPhase ? 'TAP TO DRAW' : 'CARDS'}
              </span>
            </div>
            <span className="text-[9px] sm:text-[11px] font-black text-amber-300 mt-1 sm:mt-1.5 uppercase tracking-wide flex items-center gap-1">
              <span>കാർഡ് വലിക്കുക</span>
              {isDrawPhase && <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping"></span>}
            </span>
          </div>

          {/* Cut Joker Card */}
          <div className="flex flex-col items-center">
            <div className="relative">
              {canSeeJoker ? (
                <CardView
                  card={room?.wildJoker}
                  isJoker={true}
                  disabled={true}
                />
              ) : (
                <CardView isBlindHidden={true} disabled={true} />
              )}
            </div>
            <span className="text-[8px] sm:text-[10px] font-black text-amber-300 mt-0.5 uppercase tracking-tight flex items-center gap-1">
              <Sparkles className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-amber-400" />
              {canSeeJoker ? 'Wild Joker' : 'Hidden Joker'}
            </span>
          </div>

          {/* Discard Pile (Open Card) */}
          <div className="flex flex-col items-center">
            <div
              onClick={() => handleDraw('discard')}
              onDragOver={(e) => { e.preventDefault(); }}
              onDrop={handleDropOnDiscard}
              className={`relative transition-all ${
                isDrawPhase && room?.topDiscard
                  ? 'ring-4 ring-amber-400/80 rounded-xl cursor-pointer active:scale-95 animate-pulse'
                  : isDiscardPhase
                  ? 'ring-2 ring-emerald-400/80 rounded-xl cursor-pointer active:scale-95'
                  : ''
              }`}
            >
              {room?.topDiscard ? (
                <CardView
                  card={room.topDiscard}
                  isJoker={isCardJoker(room.topDiscard, room?.wildJoker)}
                  disabled={!isDrawPhase && !isDiscardPhase}
                />
              ) : (
                <div className="w-16 h-23 sm:w-20 sm:h-28 landscape:w-15 landscape:h-21 rounded-xl border-2 border-dashed border-emerald-600/40 bg-emerald-950/30 flex items-center justify-center text-[9px] sm:text-[10px] text-emerald-400/60 font-semibold uppercase text-center p-1">
                  {isDiscardPhase ? 'Drop here' : 'Empty'}
                </div>
              )}
            </div>
            <span className="text-[8px] sm:text-[10px] font-bold text-slate-300 mt-1 sm:mt-1.5 uppercase tracking-tight">
              {isDrawPhase && room?.topDiscard
                ? 'Tap to Draw'
                : isDiscardPhase
                ? 'Drop to Discard'
                : 'Discard Pile'}
            </span>
          </div>

          {/* FINISH / DECLARE SLOT (Indian Rummy Standard Finish Slot) */}
          <div className="flex flex-col items-center">
            <div
              onClick={() => {
                if (cardIdToDiscard) {
                  handleDeclare(cardIdToDiscard);
                } else if (drawnCardObj) {
                  handleDeclare(drawnCardObj.id);
                } else {
                  alert('ഷോ ചെയ്യാനായി കയ്യിൽ നിന്നൊരു കാർഡ് സെലക്ട് ചെയ്യുക (Select a card to finish)');
                }
              }}
              onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }}
              onDrop={(e) => {
                e.preventDefault();
                let cid = selectedCardIds[selectedCardIds.length - 1];
                try {
                  const raw = e.dataTransfer.getData('text/plain');
                  if (raw) {
                    const parsed = JSON.parse(raw);
                    if (parsed.cardId) cid = parsed.cardId;
                  }
                } catch {}
                if (cid) {
                  handleDeclare(cid);
                }
              }}
              className={`w-16 h-23 sm:w-20 sm:h-28 landscape:w-15 landscape:h-21 rounded-xl border-2 flex flex-col items-center justify-center text-center p-1 cursor-pointer transition-all ${
                handEval.isValidDeclare
                  ? 'border-amber-400 bg-gradient-to-b from-amber-500/30 to-amber-900/40 ring-4 ring-amber-400 animate-pulse text-amber-200'
                  : 'border-dashed border-slate-600/50 bg-slate-900/40 hover:border-amber-400/60 text-slate-400'
              }`}
              title="Finish Slot: സെലക്ട് ചെയ്ത കാർഡ് ഇവിടെ ഇട്ട് ഷോ ചെയ്യാം"
            >
              <Trophy className={`w-5 h-5 sm:w-7 sm:h-7 ${handEval.isValidDeclare ? 'text-amber-400 animate-bounce' : 'text-slate-500'}`} />
              <span className="text-[9px] sm:text-xs font-black uppercase tracking-tight mt-1">
                {handEval.isValidDeclare ? 'SHOW!' : 'FINISH'}
              </span>
            </div>
            <span className="text-[8px] sm:text-[10px] font-bold text-amber-400/90 mt-1 sm:mt-1.5 uppercase tracking-tight">
              Finish Slot
            </span>
          </div>
        </div>

        {/* Real-time Hand Score & Declarable Status Banner */}
        <div className="my-0.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-black/75 border border-emerald-800/80 backdrop-blur-md flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400 text-[10px] sm:text-[11px]">കാർഡുകൾ:</span>
              <span className={`text-[10px] sm:text-xs font-black px-1.5 sm:px-2 py-0.5 rounded-lg ${
                me?.hand?.length === 14 ? 'bg-amber-500 text-slate-950 animate-pulse' : 'bg-emerald-950 text-emerald-300 border border-emerald-700/60'
              }`}>
                {me?.hand?.length || 13} / 13 {me?.hand?.length === 14 ? '(1 ഒഴിവാക്കണം)' : ''}
              </span>
            </div>

            <div className="flex items-center gap-1">
              <span className="text-slate-400 text-[10px] sm:text-[11px]">പോയിന്റ്:</span>
              <span
                className={`font-black text-xs sm:text-sm px-1.5 sm:px-2 py-0.5 rounded-lg ${
                  handEval.isValidDeclare
                    ? 'bg-emerald-500 text-slate-950 animate-pulse'
                    : handEval.points <= 20
                    ? 'bg-emerald-900/60 text-emerald-300 font-mono'
                    : 'bg-rose-950/60 text-rose-300 font-mono'
                }`}
              >
                {handEval.points} pts
              </span>
            </div>

            {selectedCardIds.length > 0 && (
              <div className="flex items-center gap-1 bg-blue-950/70 border border-blue-500/60 px-2 py-0.5 rounded-lg">
                <span className="text-[10px] sm:text-[11px] font-bold text-blue-300">
                  {selectedCardIds.length} cards
                </span>
                <button
                  type="button"
                  onClick={handleClearSelection}
                  className="text-[10px] text-blue-400 hover:text-white font-bold ml-1 cursor-pointer"
                  title="Clear selection"
                >
                  ✕
                </button>
              </div>
            )}

            <div className="hidden sm:flex items-center gap-2 text-[10px] sm:text-[11px]">
              <span className={`flex items-center gap-1 ${handEval.hasPure ? 'text-emerald-400 font-semibold' : 'text-slate-500'}`}>
                {handEval.hasPure ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />} Pure
              </span>
              <span className={`flex items-center gap-1 ${handEval.hasSecond ? 'text-blue-400 font-semibold' : 'text-slate-500'}`}>
                {handEval.hasSecond ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />} 2nd
              </span>
            </div>
          </div>

          {/* Quick Discard / Declare Action Buttons inside the main middle banner (Right above player cards for instant reach) */}
          <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
            {isDiscardPhase && (
              <button
                type="button"
                onClick={handleDiscard}
                className={`px-3 py-1.5 rounded-xl font-black text-xs sm:text-sm active:scale-95 transition-all flex items-center gap-1.5 shadow-lg ${
                  cardIdToDiscard || drawnCardObj
                    ? 'bg-gradient-to-r from-amber-400 via-amber-500 to-yellow-400 text-slate-950 ring-2 ring-white animate-pulse cursor-pointer'
                    : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed opacity-60'
                }`}
                title="സെലക്ട് ചെയ്ത കാർഡ് ഒഴിവാക്കുക"
              >
                <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-950" />
                <span className="whitespace-nowrap">
                  {cardIdToDiscard ? 'Discard (ഒഴിവാക്കുക)' : 'കാർഡ് ഒഴിവാക്കുക'}
                </span>
              </button>
            )}

            {handEval.isValidDeclare && (
              <button
                onClick={() => {
                  if (cardIdToDiscard) {
                    handleDeclare(cardIdToDiscard);
                  } else if (drawnCardObj) {
                    handleDeclare(drawnCardObj.id);
                  } else {
                    alert('ഷോ ചെയ്യാനായി കയ്യിൽ നിന്നൊരു കാർഡ് സെലക്ട് ചെയ്യുക (Select a card to finish)');
                  }
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 text-slate-950 font-black shadow-lg animate-bounce text-xs sm:text-sm border-2 border-white cursor-pointer active:scale-95 flex-shrink-0 whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4 text-slate-950" />
                <span>🏆 JAICHU! SHOW</span>
              </button>
            )}
          </div>
        </div>

        {/* VALIDATION TOAST BANNER */}
        {validationToast && (
          <div className={`my-1.5 px-3.5 py-2.5 rounded-2xl text-xs font-bold shadow-2xl flex items-center justify-between border-2 animate-bounce z-30 ${
            validationToast.type === 'error'
              ? 'bg-rose-950 border-rose-500 text-rose-100 shadow-rose-900/50'
              : 'bg-emerald-950 border-emerald-400 text-emerald-100 shadow-emerald-900/50'
          }`}>
            <span className="leading-snug">{validationToast.message}</span>
            <button
              onClick={() => setValidationToast(null)}
              className="ml-3 p-1 rounded-lg bg-black/40 hover:bg-black/60 text-white font-black text-xs"
            >
              ✕
            </button>
          </div>
        )}

        {/* 5 SET BOXES (3-Row Layout: 1 box on top row full-width, 2 boxes in row 2, 2 boxes in row 3) */}
        <div className="grid grid-cols-2 gap-1.5 sm:gap-2.5 my-1 sm:my-1.5 overflow-visible pt-4 sm:pt-6 pb-2">
          {playerGroups.map((group, groupIdx) => {
            const evalType = handEval.groupEvals?.[groupIdx]?.type || 'invalid';
            const isGroupPure = evalType === 'pure_seq';
            const isGroupImpure = evalType === 'impure_seq';
            const isGroupSet = evalType === 'set';

            return (
              <div
                key={groupIdx}
                onClick={() => handleSlotClick(groupIdx)}
                onDragOver={handleDragOverSlot}
                onDragEnter={handleDragOverSlot}
                onDrop={(e) => handleDropOnSlot(e, groupIdx)}
                className={`p-1.5 sm:p-2 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between shadow-lg backdrop-blur-md overflow-visible relative ${
                  groupIdx === 0 ? 'col-span-2' : 'col-span-1'
                } ${
                  isGroupPure
                    ? 'bg-emerald-950/50 border-emerald-400/80 ring-1 ring-emerald-500/40 shadow-emerald-950/50'
                    : isGroupImpure
                    ? 'bg-blue-950/50 border-blue-400/80 ring-1 ring-blue-500/40 shadow-blue-950/50'
                    : isGroupSet
                    ? 'bg-purple-950/50 border-purple-400/80 ring-1 ring-purple-500/40 shadow-purple-950/50'
                    : groupIdx === 0
                    ? 'bg-slate-900/70 border-emerald-500/40 hover:border-emerald-400/70 shadow-emerald-950/30'
                    : 'bg-black/50 border-amber-500/30 hover:border-amber-400/60'
                } ${selectedCardIds.length > 0 ? 'hover:ring-2 hover:ring-amber-400/60' : ''}`}
              >
                {/* Slot Header Badge - Single Clean Line */}
                <div className="pb-0.5 text-[9px] sm:text-[10px] font-bold border-b border-white/10 flex items-center justify-between">
                  <div className="flex items-center gap-1">
                    <span className="text-slate-200 font-bold">
                      {groupIdx === 0
                        ? 'ബാക്കി കാർഡുകൾ (Leftovers)'
                        : groupIdx === 3
                        ? 'Set 1 (Main Set)'
                        : groupIdx === 4
                        ? 'Set 2'
                        : groupIdx === 1
                        ? 'Set 3'
                        : 'Set 4'} ({group.length})
                    </span>
                    {isGroupPure && (
                      <span className="text-emerald-300 bg-emerald-900/80 px-1 py-0.2 rounded font-black text-[8px] border border-emerald-500/40">
                        Pure Seq
                      </span>
                    )}
                    {isGroupImpure && (
                      <span className="text-blue-300 bg-blue-900/80 px-1 py-0.2 rounded font-black text-[8px] border border-blue-500/40">
                        2nd Seq
                      </span>
                    )}
                    {isGroupSet && (
                      <span className="text-purple-300 bg-purple-900/80 px-1 py-0.2 rounded font-black text-[8px] border border-purple-500/40">
                        Set
                      </span>
                    )}
                  </div>

                  {/* Slot Placement Controls: First & End (Single Line!) */}
                  {selectedCardIds.length > 0 && (
                    <div className="flex items-center gap-1 text-[8px]">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMoveCard(selectedCardIds[0], groupIdx, 0);
                        }}
                        className="px-1.5 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/40 text-amber-300 border border-amber-400/50 font-bold active:scale-95 transition-all cursor-pointer"
                        title="തുടക്കത്തിൽ വെയ്ക്കുക (Insert at beginning)"
                      >
                        ⇤ First
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMoveCard(selectedCardIds[0], groupIdx, -1);
                        }}
                        className="px-1.5 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/40 text-amber-300 border border-amber-400/50 font-bold active:scale-95 transition-all cursor-pointer"
                        title="അവസാനത്തിൽ വെയ്ക്കുക (Insert at end)"
                      >
                        End ⇥
                      </button>
                    </div>
                  )}
                </div>

                {/* Overlapping Cards Container in this slot - Ample top clearance so pop-up NEVER clips! */}
                <div className={`flex items-center ${groupIdx === 0 ? '-space-x-3 sm:-space-x-5' : '-space-x-4 sm:-space-x-6'} pt-6 sm:pt-7 pb-1.5 px-1 pr-4 sm:pr-6 overflow-x-auto min-h-[102px] sm:min-h-[132px] landscape:min-h-[94px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}>
                  {group.length === 0 ? (
                    <div className="w-full text-center py-4 text-[11px] text-slate-400 italic">
                      {groupIdx === 0 ? '✨ എല്ലാ കാർഡുകളും സെറ്റ് ആയി ക്രമീകരിച്ചു! (All cards in sets)' : 'Drag / Tap here to place'}
                    </div>
                  ) : (
                    group.map((card, cardIdx) => {
                      const isSelected = selectedCardIds.includes(card.id);
                      const cardIsJoker = isCardJoker(card, room?.wildJoker);

                      return (
                        <React.Fragment key={card.id}>
                          {/* Middle insertion button between cards when cards are selected */}
                          {selectedCardIds.length > 0 && cardIdx > 0 && !selectedCardIds.includes(card.id) && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleMoveCard(selectedCardIds[0], groupIdx, cardIdx);
                              }}
                              onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }}
                              onDrop={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                handleMoveCard(selectedCardIds[0], groupIdx, cardIdx);
                              }}
                              className="z-30 w-5 h-8 -mx-2.5 my-auto rounded-md bg-gradient-to-b from-amber-400 to-amber-500 text-slate-950 hover:from-amber-300 hover:to-amber-400 hover:scale-110 active:scale-95 transition-all flex items-center justify-center font-black text-xs shadow-lg border border-amber-200 cursor-pointer flex-shrink-0 animate-pulse"
                              title="ഇടയിൽ വെയ്ക്കുക (Insert in middle between cards)"
                            >
                              +
                            </button>
                          )}
                          <div
                            className={`flex-shrink-0 cursor-grab active:cursor-grabbing relative transition-all duration-200 ease-out ${
                              isSelected
                                ? 'z-50'
                                : isDiscardPhase && card.id === drawnCardObj?.id
                                ? 'z-40 -translate-y-2'
                                : 'z-10 hover:-translate-y-1'
                            }`}
                            draggable={true}
                            onDragStart={(e) => handleDragStart(e, card.id, groupIdx)}
                            onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }}
                            onDrop={(e) => handleDropOnCard(e, groupIdx, cardIdx)}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCardClick(card, groupIdx);
                            }}
                          >
                            <CardView
                              card={card}
                              isSelected={isSelected}
                              isJoker={cardIsJoker && canSeeJoker}
                              isNewlyDrawn={isDiscardPhase && card.id === drawnCardObj?.id}
                              size="md"
                            />
                          </div>
                        </React.Fragment>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* BOTTOM ACTION BAR (Elevated with comfortable padding) */}
      <div className="px-3 sm:px-4 py-2 sm:py-3 landscape:py-1.5 landscape:h-11 bg-slate-950/95 border-t border-emerald-900/80 backdrop-blur-md flex items-center justify-between gap-2 z-20 shadow-2xl">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            onClick={handleAutoGroup}
            className="px-2.5 sm:px-3 py-1 sm:py-2.5 landscape:py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs landscape:text-[10px] font-semibold active:scale-95 transition-all flex items-center gap-1 sm:gap-1.5"
            title="Auto Sort Hand"
          >
            <Layers className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400" />
            <span>Auto Sort</span>
          </button>
          <div className="hidden sm:flex items-center gap-1 px-2 py-1 rounded-xl bg-slate-900 border border-slate-800 text-[11px] font-bold text-rose-300" title="Remaining Lives">
            <span>❤️ {me?.lives !== undefined ? me.lives : 5} / {room?.settings?.maxLives || 5}</span>
          </div>
        </div>

        {/* Drop Button (active during draw phase) */}
        {isDrawPhase && (
          <button
            onClick={handleDrop}
            className="px-2.5 sm:px-3.5 py-1 sm:py-2.5 landscape:py-1 rounded-xl bg-rose-950/80 hover:bg-rose-900 border border-rose-700/60 text-rose-200 text-xs landscape:text-[10px] font-bold active:scale-95 transition-all flex items-center gap-1 sm:gap-1.5"
          >
            <ArrowDownToLine className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span>Drop ({me?.turnsPlayedThisRound === 0 ? room?.settings?.firstDrop : room?.settings?.middleDrop}p)</span>
          </button>
        )}

        {/* Make Set Button (when 3+ cards selected) */}
        {selectedCardIds.length >= 3 && (
          <button
            onClick={handleMakeSet}
            className="px-2.5 sm:px-3.5 py-1 sm:py-2.5 landscape:py-1 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-xs landscape:text-[10px] shadow-lg active:scale-95 transition-all flex items-center gap-1 sm:gap-1.5 ring-2 ring-emerald-300 animate-pulse cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span>Group ({selectedCardIds.length})</span>
          </button>
        )}

        {/* Declare / Show Button */}
        <button
          onClick={() => {
            if (cardIdToDiscard) {
              handleDeclare(cardIdToDiscard);
            } else if (drawnCardObj) {
              handleDeclare(drawnCardObj.id);
            } else {
              handleDeclare();
            }
          }}
          className={`py-1 sm:py-2.5 landscape:py-1 px-3 sm:px-4 rounded-xl font-black text-xs landscape:text-[10px] active:scale-95 transition-all flex items-center gap-1 sm:gap-1.5 shadow-lg ${
            handEval.isValidDeclare
              ? 'bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 hover:from-amber-300 hover:to-yellow-200 text-slate-950 ring-2 ring-white animate-bounce cursor-pointer'
              : isDiscardPhase && selectedCardIds.length === 1
              ? 'bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 ring-2 ring-emerald-300 animate-pulse cursor-pointer'
              : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed opacity-80'
          }`}
          title={handEval.isValidDeclare ? 'റൗണ്ട് വിജയിക്കാൻ ഷോ ചെയ്യുക!' : 'ഡിക്ലയർ ചെയ്യുക'}
        >
          <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300" />
          <span>{handEval.isValidDeclare ? '🏆 Show (ഷോ ചെയ്യുക)' : 'Declare (ഷോ)'}</span>
        </button>
      </div>

      {/* TOAST / MODAL: Blind Joker Unlock Celebratory Banner */}
      {jokerAlert && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 text-slate-950 px-5 py-2.5 rounded-2xl shadow-2xl font-black text-xs sm:text-sm flex items-center gap-2 border-2 border-white animate-bounce">
          <Sparkles className="w-5 h-5 text-slate-950" />
          <span>🎉 രഹസ്യ ജോക്കർ വെളിപ്പെട്ടു! Joker Revealed!</span>
        </div>
      )}

      {/* LEAVE MATCH MODAL (User requirement: Auto-play by bot vs complete elimination) */}
      {showLeaveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/85 backdrop-blur-md animate-fadeIn">
          <div className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-2xl p-4 shadow-2xl flex flex-col gap-3">
            <div className="text-center">
              <div className="w-10 h-10 mx-auto rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/40 flex items-center justify-center mb-1.5">
                <LogOut className="w-5 h-5" />
              </div>
              <h3 className="text-base font-black text-white">കളിയിൽ നിന്ന് മാറണോ? (Leave Match)</h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                നിങ്ങൾ മാറിയാലും മറ്റുള്ളവർക്ക് കളി തടസ്സമില്ലാതെ തുടരാം.
              </p>
            </div>

            <div className="flex flex-col gap-2 my-1">
              <button
                onClick={() => {
                  setShowLeaveModal(false);
                  if (onPlayerLeaveOption) {
                    onPlayerLeaveOption({ playerId, option: 'auto' });
                  } else {
                    onLeaveRoom();
                  }
                }}
                className="p-3 rounded-xl bg-indigo-950/70 hover:bg-indigo-900 border border-indigo-500/50 text-left transition-all active:scale-95 cursor-pointer"
              >
                <div className="text-xs font-bold text-indigo-200 flex items-center gap-1.5">
                  <span>🤖 Auto Play (Bot കളിക്കട്ടെ)</span>
                </div>
                <div className="text-[10px] text-indigo-300/80 mt-0.5">
                  നിങ്ങളുടെ കാർഡുകൾ ഒരു AI Bot ഏറ്റെടുത്ത് കളി തുടരും.
                </div>
              </button>

              <button
                onClick={() => {
                  setShowLeaveModal(false);
                  if (onPlayerLeaveOption) {
                    onPlayerLeaveOption({ playerId, option: 'remove' });
                  } else {
                    onLeaveRoom();
                  }
                }}
                className="p-3 rounded-xl bg-rose-950/70 hover:bg-rose-900 border border-rose-500/50 text-left transition-all active:scale-95 cursor-pointer"
              >
                <div className="text-xs font-bold text-rose-200 flex items-center gap-1.5">
                  <span>🚪 പൂർണ്ണമായി ഒഴിവാകുക (Leave Completely)</span>
                </div>
                <div className="text-[10px] text-rose-300/80 mt-0.5">
                  കളിയിൽ നിന്ന് പുറത്തുപോകും. ബാക്കി കളിക്കാർ കളി തുടരും.
                </div>
              </button>
            </div>

            <button
              onClick={() => setShowLeaveModal(false)}
              className="py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
            >
              റദ്ദാക്കുക (Cancel)
            </button>
          </div>
        </div>
      )}

      {/* ELIMINATED BANNER IF PLAYER REACHED MAX SCORE */}
      {me?.status === 'eliminated' && room?.state === 'playing' && (
        <div className="absolute inset-x-0 bottom-24 z-40 px-4 flex justify-center pointer-events-none">
          <div className="bg-rose-950/95 border-2 border-rose-500 text-rose-100 px-5 py-3 rounded-2xl shadow-2xl flex items-center justify-between gap-4 max-w-md w-full pointer-events-auto backdrop-blur-md animate-bounce">
            <div>
              <div className="font-black text-sm flex items-center gap-1.5 text-rose-300">
                <AlertTriangle className="w-4 h-4 text-rose-400" />
                <span>നിങ്ങൾ എലിമിനേറ്റ് ആയി! (Eliminated - Out)</span>
              </div>
              <p className="text-[11px] text-rose-200/80 mt-0.5">
                സ്കോർ മാക്സിമം ({room?.settings?.maxPoints || 80} pts) എത്തിയതിനാൽ അടുത്ത റൗണ്ടുകളിൽ പങ്കെടുക്കാൻ സാധിക്കില്ല.
              </p>
            </div>
            <button
              onClick={onLeaveRoom}
              className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-lg active:scale-95 transition-all flex-shrink-0 cursor-pointer"
            >
              Exit
            </button>
          </div>
        </div>
      )}

      {/* MID-GAME ADD PLAYER MODAL (User requirement: Add new player mid-game with custom or max score) */}
      {showAddPlayerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/85 backdrop-blur-md animate-fadeIn">
          <div className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-2xl p-4 shadow-2xl flex flex-col gap-3">
            <div className="text-center">
              <div className="w-10 h-10 mx-auto rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center justify-center mb-1.5">
                <UserPlus className="w-5 h-5" />
              </div>
              <h3 className="text-base font-black text-white">കളിക്കാരനെ ചേർക്കുക (Add Player)</h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                കളിയുടെ ഇടയിൽ പുതിയ ആളെ ചേർക്കാം.
              </p>
            </div>

            <div className="space-y-2.5 text-left text-xs">
              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">പേര് (Player Name):</label>
                <input
                  type="text"
                  value={newPlayerName}
                  onChange={(e) => setNewPlayerName(e.target.value)}
                  placeholder="ഉദാ: Kiran, Unni"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-medium focus:outline-none focus:border-emerald-500 text-xs"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">തരം (Type):</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewPlayerIsBot(false)}
                    className={`py-1.5 rounded-xl border font-bold text-xs cursor-pointer ${!newPlayerIsBot ? 'bg-emerald-950 border-emerald-400 text-emerald-200' : 'bg-slate-950 border-slate-800 text-slate-400'}`}
                  >
                    Human
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewPlayerIsBot(true)}
                    className={`py-1.5 rounded-xl border font-bold text-xs cursor-pointer ${newPlayerIsBot ? 'bg-indigo-950 border-indigo-400 text-indigo-200' : 'bg-slate-950 border-slate-800 text-slate-400'}`}
                  >
                    🤖 AI Bot
                  </button>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">തുടക്ക സ്കോർ (Starting Score):</label>
                <div className="space-y-1.5">
                  <label className="flex items-center gap-2 cursor-pointer text-[11px] text-slate-300">
                    <input
                      type="radio"
                      name="scoreMode"
                      checked={newPlayerScoreMode === 'max'}
                      onChange={() => setNewPlayerScoreMode('max')}
                      className="accent-emerald-500"
                    />
                    <span>നിലവിലെ പരമാവധി സ്കോർ ({Math.max(...(room?.players?.map(p => p.score) || [0]), 0)} pts)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-[11px] text-slate-300">
                    <input
                      type="radio"
                      name="scoreMode"
                      checked={newPlayerScoreMode === 'custom'}
                      onChange={() => setNewPlayerScoreMode('custom')}
                      className="accent-emerald-500"
                    />
                    <span>സ്വന്തമായി സ്കോർ നൽകുക:</span>
                  </label>
                  {newPlayerScoreMode === 'custom' && (
                    <input
                      type="number"
                      value={newPlayerCustomScore}
                      onChange={(e) => setNewPlayerCustomScore(Number(e.target.value) || 0)}
                      min="0"
                      max="200"
                      className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono text-xs"
                    />
                  )}
                </div>
              </div>
            </div>

            <div className="flex gap-2 pt-2 border-t border-slate-800">
              <button
                onClick={() => setShowAddPlayerModal(false)}
                className="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                റദ്ദാക്കുക
              </button>
              <button
                onClick={() => {
                  const maxScore = Math.max(...(room?.players?.map(p => p.score) || [0]), 0);
                  const initialScore = newPlayerScoreMode === 'max' ? maxScore : newPlayerCustomScore;
                  if (onAddMidGamePlayer) {
                    onAddMidGamePlayer({
                      name: newPlayerName || `Player ${(room?.players?.length || 0) + 1}`,
                      isBot: newPlayerIsBot,
                      initialScore
                    });
                  }
                  setShowAddPlayerModal(false);
                  setNewPlayerName('');
                }}
                className="flex-1 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-slate-950 font-black text-xs shadow-lg cursor-pointer"
              >
                ചേർക്കുക (Add)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ROUND END / MATCH END MODAL - APPETTAN KEE ANNOUNCEMENT */}
      {(room?.state === 'declared' || room?.state === 'round_ended' || room?.state === 'match_ended') && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/85 backdrop-blur-md animate-fadeIn">
          <div className="w-full max-w-md bg-gradient-to-b from-slate-900 via-amber-950/40 to-slate-900 border-2 border-amber-400/90 rounded-3xl p-5 shadow-2xl flex flex-col max-h-[90vh]">
            <div className="text-center py-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-xs font-bold uppercase tracking-wider mb-2 animate-pulse">
                <Sparkles className="w-4 h-4 text-amber-400" />
                റൗണ്ട് വിജയം (Round Victory)
              </div>
              <div className="text-3xl sm:text-4xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-400 tracking-tight animate-bounce drop-shadow-md">
                🔥 അപ്പേട്ടൻ കീ! 🔥
              </div>
              <h2 className="text-base sm:text-lg font-black text-white mt-1">
                🏆 {room.players.find(p => p.id === room.declaredBy)?.name || 'Winner'} ജയിച്ചു! (Rummy Show)
              </h2>
              <p className="text-xs text-amber-300/90 font-medium mt-0.5">
                {room.state === 'match_ended' ? '🎉 മാച്ച് ചാമ്പ്യൻ! (Match Champion)' : `റൗണ്ട് ${room.roundNumber} ഫലം (Results)`}
              </p>
            </div>

            {/* Players Hand and Points Summary */}
            <div className="flex-1 overflow-y-auto space-y-2 my-3">
              {room.players.map(p => {
                const isWinner = p.id === room.declaredBy;
                return (
                  <div
                    key={p.id}
                    className={`p-2.5 rounded-xl border flex items-center justify-between ${
                      isWinner
                        ? 'bg-emerald-950/40 border-emerald-500/70 text-emerald-200'
                        : 'bg-slate-800/60 border-slate-700 text-slate-300'
                    }`}
                  >
                    <div>
                      <div className="font-bold text-xs flex items-center gap-1.5">
                        {p.name}
                        {isWinner && <span className="text-[10px] px-1 bg-emerald-600 text-white rounded font-bold">WINNER</span>}
                        {p.status === 'dropped' && <span className="text-[10px] px-1 bg-amber-900 text-amber-300 rounded font-bold">DROPPED</span>}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Total Score: <span className="font-bold text-slate-200">{p.score} pts</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs font-mono font-black">
                        +{p.roundPoints} <span className="text-[9px] font-normal text-slate-400">pts</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Modal Controls */}
            <div className="pt-3 border-t border-slate-800 flex gap-2">
              <button
                onClick={onOpenScoreboard}
                className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold"
              >
                Scoreboard
              </button>

              {room.state !== 'match_ended' && me?.isHost && (
                me?.status === 'eliminated' ? (
                  <button
                    onClick={onLeaveRoom}
                    className="flex-1 py-2.5 rounded-xl bg-rose-800 hover:bg-rose-700 text-white text-xs font-bold"
                  >
                    പുറത്തുപോകുക (Exit)
                  </button>
                ) : (
                  <button
                    onClick={onNextRound}
                    className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white text-xs font-black shadow-lg"
                  >
                    Next Round (അടുത്ത റൗണ്ട്)
                  </button>
                )
              )}

              {room.state === 'match_ended' && (
                <button
                  onClick={onLeaveRoom}
                  className="flex-1 py-2.5 rounded-xl bg-rose-800 hover:bg-rose-700 text-white text-xs font-bold"
                >
                  Close Room
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
