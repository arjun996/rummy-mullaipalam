import React, { useState, useEffect, useMemo } from 'react';
import CardView, { CardBack } from './CardView';
import {
  isCardJoker,
  calculateHandScore,
  autoGroupCards,
  evaluateGroup,
  RANK_VALUES,
  RANK_ORDER
} from '../utils/rummyEngine';
import {
  playDrawSound,
  playDiscardSound,
  playJokerUnlockSound,
  playWinSound,
  playDropSound,
  playTimerTickSound,
  vibrateMobile
} from '../utils/audio';
import confetti from 'canvas-confetti';
import {
  Trophy,
  Volume2,
  VolumeX,
  CheckCircle2,
  Sparkles,
  Eye,
  EyeOff,
  RotateCcw,
  LogOut,
  UserPlus,
  Smartphone,
  ArrowLeft,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Layers
} from 'lucide-react';

// Circular Avatar with Live Animated SVG Countdown Timer Ring
function AvatarTimerRing({
  name,
  isBot = false,
  isActive = false,
  timeLeft = 30,
  totalTime = 30,
  size = 46,
  isMe = false
}) {
  const strokeWidth = 3.5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const validTotal = Math.max(1, totalTime || 30);
  const progress = isActive ? Math.max(0, Math.min(1, timeLeft / validTotal)) : 0;
  const dashoffset = circumference * (1 - progress);

  const isUrgent = isActive && timeLeft <= 5;
  const isWarning = isActive && timeLeft <= 10 && !isUrgent;
  const strokeColor = isUrgent ? '#ef4444' : isWarning ? '#f59e0b' : '#22c55e';

  const initial = isMe ? 'YOU' : (isBot ? '🤖' : (name?.charAt(0)?.toUpperCase() || 'P'));

  return (
    <div
      className="relative flex items-center justify-center flex-shrink-0 select-none"
      style={{ width: size, height: size }}
    >
      {/* Background & Progress Ring */}
      <svg className="absolute inset-0 w-full h-full -rotate-90 drop-shadow-md" viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={isActive ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.28)'}
          strokeWidth={strokeWidth}
          fill={isMe ? 'rgba(30, 41, 59, 0.95)' : 'rgba(15, 23, 42, 0.9)'}
        />
        {isActive && (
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
        )}
      </svg>

      {/* Inner Avatar Emblem */}
      <div
        className={`relative z-10 flex flex-col items-center justify-center rounded-full leading-none ${
          isMe
            ? 'text-amber-300 font-black'
            : 'text-white font-bold'
        }`}
      >
        <span className={`${isMe ? 'text-[11px] sm:text-xs tracking-wider' : 'text-sm sm:text-base'}`}>
          {initial}
        </span>
        {isActive && (
          <span
            className={`text-[9px] font-black leading-none mt-0.5 ${
              isUrgent ? 'text-red-400 animate-pulse' : 'text-emerald-300'
            }`}
          >
            {timeLeft}s
          </span>
        )}
      </div>
    </div>
  );
}

// Compute opponent seat positions cleanly around the oval table arc
function getOpponentSeatClass(idx, total) {
  if (total === 1) {
    return 'top-0 left-1/2 -translate-x-1/2 -translate-y-1/2';
  }
  if (total === 2) {
    return idx === 0
      ? 'top-[6%] left-[18%] -translate-x-1/2 -translate-y-1/2'
      : 'top-[6%] right-[18%] translate-x-1/2 -translate-y-1/2';
  }
  if (total === 3) {
    if (idx === 0) return 'top-[42%] left-0 -translate-x-1/2 -translate-y-1/2';
    if (idx === 1) return 'top-0 left-1/2 -translate-x-1/2 -translate-y-1/2';
    return 'top-[42%] right-0 translate-x-1/2 -translate-y-1/2';
  }
  if (total === 4) {
    if (idx === 0) return 'top-[48%] left-0 -translate-x-1/2 -translate-y-1/2';
    if (idx === 1) return 'top-[3%] left-[24%] -translate-x-1/2 -translate-y-1/2';
    if (idx === 2) return 'top-[3%] right-[24%] translate-x-1/2 -translate-y-1/2';
    return 'top-[48%] right-0 translate-x-1/2 -translate-y-1/2';
  }
  // 5+ opponents
  const positions = [
    'top-[50%] left-0 -translate-x-1/2 -translate-y-1/2',
    'top-[6%] left-[18%] -translate-x-1/2 -translate-y-1/2',
    'top-0 left-1/2 -translate-x-1/2 -translate-y-1/2',
    'top-[6%] right-[18%] translate-x-1/2 -translate-y-1/2',
    'top-[50%] right-0 translate-x-1/2 -translate-y-1/2'
  ];
  return positions[idx % positions.length];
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
  const opponents = useMemo(
    () => (room?.players || []).filter(p => p.id !== playerId),
    [room?.players, playerId]
  );

  const isMyTurn = room?.currentTurnPlayerId === playerId;
  const isDrawPhase = isMyTurn && room?.turnPhase === 'draw';
  const isDiscardPhase = isMyTurn && room?.turnPhase === 'discard';

  const [selectedCardIds, setSelectedCardIds] = useState([]);
  const [jokerAlert, setJokerAlert] = useState(false);
  const [newlyDrawnCardId, setNewlyDrawnCardId] = useState(null);
  const [validationToast, setValidationToast] = useState(null);

  // Leave & Add Player Modal States
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [showAddPlayerModal, setShowAddPlayerModal] = useState(false);
  const [newPlayerName, setNewPlayerName] = useState('');
  const [newPlayerScoreMode, setNewPlayerScoreMode] = useState('max');
  const [newPlayerCustomScore, setNewPlayerCustomScore] = useState(0);
  const [newPlayerIsBot, setNewPlayerIsBot] = useState(false);

  // Fullscreen Landscape Toggle
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().then(() => {
        try {
          screen.orientation?.lock?.('landscape').catch(() => {});
        } catch {}
      }).catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  // Turn Timer Countdown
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

  // Reset selection when entering draw phase
  useEffect(() => {
    if (isDrawPhase) {
      setNewlyDrawnCardId(null);
      setSelectedCardIds([]);
    }
  }, [isDrawPhase]);

  // Clean non-empty dynamic groups for single-row hand display
  const playerGroups = useMemo(() => {
    const raw = (me?.groups || []).filter(g => Array.isArray(g) && g.length > 0);
    if (raw.length > 0) return raw;
    if (me?.hand && me.hand.length > 0) return [me.hand];
    return [];
  }, [me?.groups, me?.hand]);

  // Real-time hand evaluation
  const handEval = useMemo(
    () => calculateHandScore(playerGroups, room?.wildJoker),
    [playerGroups, room?.wildJoker]
  );

  // Assign authentic Indian Rummy labels to each group ("1st Life", "2nd Life", "Impure Sequence", "Set", or points)
  const groupBadges = useMemo(() => {
    let pureSeen = 0;
    let secondLifeAssigned = false;

    return playerGroups.map((group, idx) => {
      const type = handEval.groupEvals?.[idx]?.type || evaluateGroup(group, room?.wildJoker);

      if (type === 'pure_seq') {
        pureSeen += 1;
        if (pureSeen === 1) {
          return { label: '1st Life', status: 'valid', type };
        }
        if (!secondLifeAssigned) {
          secondLifeAssigned = true;
          return { label: '2nd Life', status: 'valid', type };
        }
        return { label: 'Pure Sequence', status: 'valid', type };
      }

      if (type === 'impure_seq') {
        if (handEval.hasPure && !secondLifeAssigned) {
          secondLifeAssigned = true;
          return { label: '2nd Life', status: 'valid', type };
        }
        return {
          label: 'Impure Sequence',
          status: handEval.hasPure ? 'valid' : 'partial',
          type
        };
      }

      if (type === 'set') {
        return {
          label: 'Set',
          status: handEval.hasPure && handEval.hasSecond ? 'valid' : 'partial',
          type
        };
      }

      // Invalid / Ungrouped cards
      const deadwoodPts = group.reduce((sum, c) => {
        if (isCardJoker(c, room?.wildJoker)) return sum;
        return sum + (RANK_VALUES[c.rank] || 0);
      }, 0);

      return {
        label: group.length >= 2 ? `Invalid (${deadwoodPts})` : '',
        status: 'invalid',
        deadwoodPts,
        type: 'invalid'
      };
    });
  }, [playerGroups, handEval, room?.wildJoker]);

  // Monitor Blind Joker Unlock
  useEffect(() => {
    if (me?.hasUnlockedJoker && room?.settings?.jokerMode === 'blind') {
      playJokerUnlockSound();
      vibrateMobile(100);
      setJokerAlert(true);
      const timer = setTimeout(() => setJokerAlert(false), 4000);
      return () => clearTimeout(timer);
    }
  }, [me?.hasUnlockedJoker, room?.settings?.jokerMode]);

  // Victory Confetti
  useEffect(() => {
    if (room?.state === 'declared' || room?.state === 'round_ended' || room?.state === 'match_ended') {
      if (room?.winner?.id === playerId || room?.declaredBy === playerId) {
        playWinSound();
        try {
          confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
        } catch {}
      }
    }
  }, [room?.state, room?.winner?.id, room?.declaredBy, playerId]);

  const showToast = (type, message) => {
    setValidationToast({ type, message });
    setTimeout(() => setValidationToast(null), 3000);
  };

  // Toggle Card Selection (pops card upward smoothly!)
  const handleCardClick = (card) => {
    setSelectedCardIds(prev => {
      if (prev.includes(card.id)) {
        return prev.filter(id => id !== card.id);
      }
      vibrateMobile(18);
      return [...prev, card.id];
    });
  };

  // Helper: Sort cards nicely if they form a sequence
  const sortGroupNicely = (cards) => {
    const evalType = evaluateGroup(cards, room?.wildJoker);
    if (evalType === 'pure_seq' || evalType === 'impure_seq') {
      const hasAce = cards.some(c => c.rank === 'A');
      const hasKing = cards.some(c => c.rank === 'K');
      const aceHigh = hasAce && hasKing;
      return [...cards].sort((a, b) => {
        const aj = isCardJoker(a, room?.wildJoker);
        const bj = isCardJoker(b, room?.wildJoker);
        if (aj && !bj) return 1;
        if (!aj && bj) return -1;
        if (aj && bj) return 0;
        const va = aceHigh && a.rank === 'A' ? 14 : (RANK_ORDER[a.rank] || 0);
        const vb = aceHigh && b.rank === 'A' ? 14 : (RANK_ORDER[b.rank] || 0);
        return va - vb;
      });
    }
    return cards;
  };

  // GROUP BUTTON: Pulls selected cards into a brand-new group cleanly (classic Rummy app UX!)
  const handleGroupSelected = () => {
    if (selectedCardIds.length === 0) return;

    const allCards = playerGroups.flat();
    const selectedCards = [];
    for (const id of selectedCardIds) {
      const found = allCards.find(c => c.id === id);
      if (found) selectedCards.push(found);
    }
    if (selectedCards.length === 0) return;

    const remainingGroups = playerGroups
      .map(g => g.filter(c => !selectedCardIds.includes(c.id)))
      .filter(g => g.length > 0);

    const arrangedNewGroup = sortGroupNicely(selectedCards);
    const evalType = evaluateGroup(arrangedNewGroup, room?.wildJoker);

    // Put valid sets/sequences towards the left, partial/custom groups on the right
    let nextGroups;
    if (evalType !== 'invalid') {
      playWinSound();
      vibrateMobile(45);
      nextGroups = [arrangedNewGroup, ...remainingGroups];
      const lbl = evalType === 'pure_seq' ? '1st Life / Pure Sequence' : evalType === 'impure_seq' ? 'Sequence' : 'Set';
      showToast('success', `✅ ${lbl} രൂപീകരിച്ചു!`);
    } else {
      playDrawSound();
      vibrateMobile(25);
      nextGroups = [...remainingGroups, arrangedNewGroup];
    }

    setSelectedCardIds([]);
    onUpdateGroups(nextGroups);
  };

  // Move selected card(s) into a specific target group (at optional insertIndex)
  const handleMoveCard = (cardId, toGroupIndex, insertIndex = -1) => {
    const idsToMove = selectedCardIds.includes(cardId) && selectedCardIds.length > 0
      ? selectedCardIds
      : [cardId];

    const allCards = playerGroups.flat();
    const cardsToMove = [];
    for (const id of idsToMove) {
      const c = allCards.find(card => card.id === id);
      if (c && !cardsToMove.some(e => e.id === c.id)) {
        cardsToMove.push(c);
      }
    }
    if (cardsToMove.length === 0) return;

    const updated = playerGroups.map((g, idx) => {
      const filtered = g.filter(c => !idsToMove.includes(c.id));
      if (idx !== toGroupIndex) return filtered;

      const copy = [...filtered];
      if (insertIndex === 0) {
        copy.unshift(...cardsToMove);
      } else if (insertIndex > 0 && insertIndex < copy.length) {
        copy.splice(insertIndex, 0, ...cardsToMove);
      } else {
        copy.push(...cardsToMove);
      }
      return copy;
    }).filter(g => g.length > 0);

    playDrawSound();
    vibrateMobile(25);
    setSelectedCardIds([]);
    onUpdateGroups(updated);
  };

  // Shift a single selected card left or right cleanly (great for mobile touch!)
  const handleShiftSelectedCard = (direction) => {
    if (selectedCardIds.length !== 1) return;
    const targetId = selectedCardIds[0];

    let gIdx = -1;
    let cIdx = -1;
    for (let i = 0; i < playerGroups.length; i++) {
      const found = playerGroups[i].findIndex(c => c.id === targetId);
      if (found !== -1) {
        gIdx = i;
        cIdx = found;
        break;
      }
    }
    if (gIdx === -1) return;

    const newGroups = playerGroups.map(g => [...g]);
    const currentGroup = newGroups[gIdx];
    const [card] = currentGroup.splice(cIdx, 1);

    if (direction === 'left') {
      if (cIdx > 0) {
        currentGroup.splice(cIdx - 1, 0, card);
      } else if (gIdx > 0) {
        newGroups[gIdx - 1].push(card);
      } else {
        currentGroup.unshift(card);
      }
    } else {
      if (cIdx < currentGroup.length) {
        currentGroup.splice(cIdx + 1, 0, card);
      } else if (gIdx < newGroups.length - 1) {
        newGroups[gIdx + 1].unshift(card);
      } else {
        currentGroup.push(card);
      }
    }

    const cleaned = newGroups.filter(g => g.length > 0);
    vibrateMobile(18);
    onUpdateGroups(cleaned);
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

  const handleDropOnCard = (e, toGroupIndex, toCardIndex) => {
    e.preventDefault();
    e.stopPropagation();
    let cardId = null;
    try {
      const raw = e.dataTransfer.getData('text/plain');
      if (raw) cardId = JSON.parse(raw).cardId;
    } catch {}
    if (!cardId && selectedCardIds.length > 0) {
      cardId = selectedCardIds[selectedCardIds.length - 1];
    }
    if (!cardId) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const isLeftHalf = (e.clientX - rect.left) < rect.width / 2;
    handleMoveCard(cardId, toGroupIndex, isLeftHalf ? toCardIndex : toCardIndex + 1);
  };

  const handleDropOnGroup = (e, toGroupIndex) => {
    e.preventDefault();
    e.stopPropagation();
    let cardId = null;
    try {
      const raw = e.dataTransfer.getData('text/plain');
      if (raw) cardId = JSON.parse(raw).cardId;
    } catch {}
    if (!cardId && selectedCardIds.length > 0) {
      cardId = selectedCardIds[selectedCardIds.length - 1];
    }
    if (cardId) {
      handleMoveCard(cardId, toGroupIndex, -1);
    }
  };

  const handleDropOnDiscard = (e) => {
    e.preventDefault();
    if (!isDiscardPhase) return;
    let targetId = selectedCardIds[selectedCardIds.length - 1];
    try {
      const raw = e.dataTransfer.getData('text/plain');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.cardId) targetId = parsed.cardId;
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

  // Detect newly drawn card
  const drawnCardObj = me?.hand?.find(c => c.id === (me?.lastDrawnCardId || newlyDrawnCardId)) ||
    (isDiscardPhase && me?.hand?.length === 14 ? me.hand[me.hand.length - 1] : null);

  // Draw Card
  const handleDraw = (source) => {
    if (!isDrawPhase) {
      if (isDiscardPhase && source === 'discard') {
        if (cardIdToDiscard) {
          handleDiscard();
        } else if (drawnCardObj) {
          playDiscardSound();
          vibrateMobile(40);
          onDiscardCard(drawnCardObj.id);
          setNewlyDrawnCardId(null);
          setSelectedCardIds([]);
        } else {
          showToast('error', 'ഒഴിവാക്കേണ്ട കാർഡ് ടാപ്പ് ചെയ്ത് സെലക്ട് ചെയ്യുക (Tap a card to discard)');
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
      showToast('error', 'ഒഴിവാക്കേണ്ട കാർഡ് ടാപ്പ് ചെയ്ത് സെലക്ട് ചെയ്യുക (Tap a card to discard)');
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
    playDrawSound();
    vibrateMobile(25);
    onUpdateGroups(sortedGroups);
    setSelectedCardIds([]);
  };

  // Drop Round
  const handleDrop = () => {
    if (!isDrawPhase) return;
    const dropPts = me?.turnsPlayedThisRound === 0 ? room?.settings?.firstDrop : room?.settings?.middleDrop;
    if (window.confirm(`Are you sure you want to Drop this round for ${dropPts} points? (ഡ്രോപ്പ് ചെയ്യണോ?)`)) {
      playDropSound();
      onDropRound();
    }
  };

  // Declare / Show
  const handleDeclare = (forcedCardId) => {
    const targetCardId = forcedCardId || cardIdToDiscard || (isDiscardPhase ? drawnCardObj?.id : null);
    if (!targetCardId) {
      showToast('error', 'ഷോ ചെയ്യാൻ 1 കാർഡ് സെലക്ട് ചെയ്യുക (Select 1 card to discard & Show)');
      return;
    }
    onDeclareHand(targetCardId);
    setSelectedCardIds([]);
  };

  const canSeeJoker = room?.wildJoker !== null;
  const isBlindMode = room?.settings?.jokerMode === 'blind';
  const dropPoints = me?.turnsPlayedThisRound === 0
    ? (room?.settings?.firstDrop ?? 20)
    : (room?.settings?.middleDrop ?? 40);

  const canShowNow = isDiscardPhase && (cardIdToDiscard || drawnCardObj);
  const canDiscardNow = isDiscardPhase && Boolean(cardIdToDiscard || drawnCardObj);

  return (
    <div className="flex-1 flex flex-col h-full w-full casino-room-bg overflow-hidden select-none relative text-white">
      {/* ================================================================
          1. CLEAN FLOATING TOP CORNER CONTROLS (Zero clutter / congestion!)
         ================================================================ */}
      <div className="absolute top-0 inset-x-0 px-2.5 sm:px-4 py-1.5 flex items-center justify-between z-30 pointer-events-none">
        {/* Top-Left: Back, Room Info, Joker Mode */}
        <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={handleExitMatch}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#5c1125]/90 hover:bg-[#7a1731] border border-rose-300/35 flex items-center justify-center shadow-lg active:scale-95 transition-all cursor-pointer"
            title="Quit / Back to Home"
          >
            <ArrowLeft className="w-4 h-4 text-white" />
          </button>

          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-black/55 border border-white/15 backdrop-blur-md shadow-md">
            <span className="font-mono font-black text-amber-300 text-xs">{room?.code}</span>
            <span className="text-white/30">•</span>
            <span className="text-[11px] font-bold text-slate-200">R{room?.roundNumber}</span>
          </div>

          <span
            className={`hidden sm:inline-flex items-center gap-1 text-[10px] px-2 py-1 rounded-xl border font-bold backdrop-blur-md ${
              isBlindMode
                ? 'bg-indigo-950/80 border-indigo-400/40 text-indigo-200'
                : 'bg-emerald-950/80 border-emerald-400/40 text-emerald-200'
            }`}
          >
            {isBlindMode ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
            {isBlindMode ? 'Blind' : 'Open'}
          </span>
        </div>

        {/* Top-Right: Sound, Scoreboard, +Player, Rotate */}
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            onClick={toggleFullscreen}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-black/55 hover:bg-black/75 border border-white/15 flex items-center justify-center text-amber-300 shadow-lg active:scale-95 transition-all cursor-pointer"
            title="Fullscreen / Landscape"
          >
            <Smartphone className="w-4 h-4 rotate-90" />
          </button>
          <button
            type="button"
            onClick={onToggleSound}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-black/55 hover:bg-black/75 border border-white/15 flex items-center justify-center shadow-lg active:scale-95 transition-all cursor-pointer"
            title="Toggle Sound"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 text-emerald-400" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
          </button>
          <button
            type="button"
            onClick={() => setShowAddPlayerModal(true)}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#5c1125]/90 hover:bg-[#7a1731] border border-rose-300/35 flex items-center justify-center text-rose-100 shadow-lg active:scale-95 transition-all cursor-pointer"
            title="Add Player"
          >
            <UserPlus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenScoreboard}
            className="h-8 sm:h-9 px-2.5 rounded-xl bg-[#5c1125]/90 hover:bg-[#7a1731] border border-amber-400/50 flex items-center gap-1 text-amber-300 font-bold text-xs shadow-lg active:scale-95 transition-all cursor-pointer"
            title="Scoreboard"
          >
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">Score</span>
          </button>
        </div>
      </div>

      {/* ================================================================
          2. SHOW REVIEW BANNER (When someone declares)
         ================================================================ */}
      {room?.state === 'show_review' && (
        <div className="absolute top-11 inset-x-3 sm:inset-x-10 z-40 p-2.5 sm:p-3 rounded-2xl bg-gradient-to-r from-amber-950/95 via-slate-900/95 to-amber-950/95 border-2 border-amber-400 shadow-2xl flex items-center justify-between gap-3 backdrop-blur-md">
          <div className="flex items-center gap-2 min-w-0">
            <Trophy className="w-5 h-5 text-amber-400 flex-shrink-0 animate-bounce" />
            <div className="truncate">
              <div className="text-xs sm:text-sm font-black text-amber-300 truncate">
                🔥 അപ്പേട്ടൻ കീ! ({room?.players?.find(p => p.id === room.declaredBy)?.name} ജയിച്ചു!)
              </div>
              <div className="text-[10px] text-slate-300 truncate">
                കാർഡുകൾ ഗ്രൂപ്പ് ചെയ്ത് പോയിന്റ് കുറച്ച ശേഷം Approve ചെയ്യുക.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onApproveShow}
            className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-xs shadow-lg active:scale-95 flex items-center gap-1 flex-shrink-0 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Approve ({handEval.points}p)</span>
          </button>
        </div>
      )}

      {/* ================================================================
          3. CENTER STAGE: CLASSIC CRIMSON OVAL CASINO TABLE & OPPONENTS
         ================================================================ */}
      <div className="flex-1 relative flex items-center justify-center px-6 sm:px-14 pt-9 sm:pt-11 pb-2 min-h-0">
        {/* Oval Table Outer Metallic Bevel Rim */}
        <div className="relative w-full max-w-[780px] h-full max-h-[270px] sm:max-h-[340px] landscape:max-h-[235px] md:landscape:max-h-[310px] rounded-[999px] crimson-oval-rim p-[6px] sm:p-[9px] flex items-center justify-center">
          {/* Inner Crimson Velvet Felt */}
          <div className="w-full h-full rounded-[999px] crimson-felt-surface relative flex items-center justify-center">
            {/* Subtle Inner Oval Felt Line Decoration */}
            <div className="absolute inset-3 sm:inset-5 rounded-[999px] border border-amber-300/15 pointer-events-none" />

            {/* OPPONENTS SEATED AROUND THE UPPER RIM OF THE OVAL */}
            {opponents.map((opp, idx) => {
              const isOppTurn = room.currentTurnPlayerId === opp.id;
              const isEliminated = room?.settings?.maxPoints > 0 && opp.score >= room.settings.maxPoints;
              const seatClass = getOpponentSeatClass(idx, opponents.length);

              return (
                <div
                  key={opp.id}
                  className={`absolute ${seatClass} z-20 flex flex-col items-center pointer-events-auto`}
                >
                  {/* Opponent Name Above Avatar */}
                  <div className="px-2 py-[1px] rounded-full bg-black/70 border border-white/15 text-[10px] sm:text-[11px] font-bold text-slate-100 truncate max-w-[82px] sm:max-w-[100px] mb-0.5 shadow">
                    {opp.name}
                  </div>

                  {/* Circular Avatar with Active Timer Ring */}
                  <div className={`rounded-full ${isEliminated || opp.status === 'dropped' ? 'opacity-55 grayscale' : ''}`}>
                    <AvatarTimerRing
                      name={opp.name}
                      isBot={opp.isBot}
                      isActive={isOppTurn && room?.state === 'playing'}
                      timeLeft={timeLeft}
                      totalTime={turnTimeoutSec}
                      size={44}
                    />
                  </div>

                  {/* Compact Info Pill Below Avatar */}
                  <div className="mt-0.5 px-1.5 py-[1px] rounded-full bg-black/80 border border-amber-500/30 text-[9px] font-bold flex items-center gap-1 shadow whitespace-nowrap">
                    {isEliminated ? (
                      <span className="text-rose-400 font-black">OUT</span>
                    ) : opp.status === 'dropped' ? (
                      <span className="text-amber-300 font-black">DROP</span>
                    ) : (
                      <>
                        <span className="text-rose-300">❤️{opp.lives !== undefined ? opp.lives : 5}</span>
                        <span className="text-white/30">•</span>
                        <span className="text-amber-200">{opp.score}p</span>
                      </>
                    )}
                  </div>
                </div>
              );
            })}

            {/* ========================================================
                TABLE CENTER 3 STATIONS:
                [Tilted Wild Joker + Draw Deck]  [SHOW HERE]  [Discard Pile ▶]
               ======================================================== */}
            <div className="flex items-center justify-center gap-5 sm:gap-10 md:gap-14 z-10 -mt-3 sm:-mt-5">
              {/* STATION 1: TILTED WILD JOKER UNDER CLOSED DRAW DECK */}
              <div className="relative flex items-center">
                {/* Wild Joker / Blind Joker peeking out from underneath on the left */}
                <div
                  className="relative -mr-6 sm:-mr-8 -rotate-12 translate-y-0.5 z-0 transition-transform hover:-translate-x-1"
                  title={canSeeJoker ? 'Wild Joker Card' : 'Hidden Blind Joker'}
                >
                  {canSeeJoker ? (
                    <CardView
                      card={room?.wildJoker}
                      isJoker={true}
                      disabled={true}
                      size="sm"
                    />
                  ) : (
                    <CardView
                      isBlindHidden={true}
                      disabled={true}
                      size="sm"
                    />
                  )}
                </div>

                {/* Closed Draw Deck on Top */}
                <div className="relative z-10 flex flex-col items-center">
                  <CardBack
                    count={room?.deckCount ?? 50}
                    isActive={isDrawPhase}
                    onClick={() => handleDraw('deck')}
                    className={`w-12 h-18 sm:w-14 sm:h-20 landscape:w-12 landscape:h-17 ${
                      isDrawPhase ? 'animate-pulse' : ''
                    }`}
                  />
                  {isDrawPhase && (
                    <span className="absolute -bottom-4 whitespace-nowrap text-[8px] sm:text-[9px] font-black text-amber-200 bg-black/75 px-1.5 py-[1px] rounded-full border border-amber-400/60 shadow">
                      TAP DRAW
                    </span>
                  )}
                </div>
              </div>

              {/* STATION 2: CENTER "SHOW HERE" FINISH SLOT */}
              <div
                onClick={() => {
                  if (canShowNow) {
                    handleDeclare();
                  } else {
                    showToast('error', 'ഷോ ചെയ്യാൻ 1 കാർഡ് സെലക്ട് ചെയ്ത് ഇവിടെ ടാപ്പ് ചെയ്യുക');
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
                  if (cid) handleDeclare(cid);
                }}
                className={`w-12 h-18 sm:w-15 sm:h-21 landscape:w-12 landscape:h-17 rounded-lg border-2 flex flex-col items-center justify-center text-center px-1 transition-all cursor-pointer select-none ${
                  handEval.isValidDeclare && isDiscardPhase
                    ? 'border-amber-300 bg-amber-500/35 ring-4 ring-amber-400/70 animate-pulse text-amber-100 shadow-[0_0_24px_rgba(251,191,36,0.7)]'
                    : 'border-white/20 bg-black/25 hover:bg-black/35 text-rose-100/80'
                }`}
                title="SHOW HERE: സെലക്ട് ചെയ്ത കാർഡ് ഇവിടെ ഇട്ട് ഷോ ചെയ്യാം"
              >
                <span className="text-[10px] sm:text-xs font-black tracking-tight leading-tight uppercase drop-shadow">
                  SHOW
                  <br />
                  HERE
                </span>
              </div>

              {/* STATION 3: OPEN DISCARD PILE + GREEN ARROW INDICATOR */}
              <div className="relative flex items-center gap-1.5 sm:gap-2">
                <div
                  onClick={() => handleDraw('discard')}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={handleDropOnDiscard}
                  className={`relative rounded-lg transition-all cursor-pointer active:scale-95 ${
                    isDrawPhase && room?.topDiscard
                      ? 'ring-3 ring-amber-400 shadow-[0_0_18px_rgba(251,191,36,0.65)]'
                      : isDiscardPhase
                      ? 'ring-3 ring-emerald-400 shadow-[0_0_18px_rgba(52,211,153,0.65)]'
                      : ''
                  }`}
                  title={isDrawPhase ? 'Tap to draw open card' : 'Drop or tap to discard'}
                >
                  {room?.topDiscard ? (
                    <CardView
                      card={room.topDiscard}
                      isJoker={isCardJoker(room.topDiscard, room?.wildJoker)}
                      disabled={!isDrawPhase && !isDiscardPhase}
                      size="sm"
                    />
                  ) : (
                    <div className="w-12 h-18 sm:w-14 sm:h-20 landscape:w-12 landscape:h-17 rounded-lg border-2 border-dashed border-white/30 bg-black/25 flex items-center justify-center text-[8px] font-bold uppercase text-white/60 text-center p-1">
                      {isDiscardPhase ? 'DROP' : 'EMPTY'}
                    </div>
                  )}
                </div>

                {/* Classic Green Pointer Arrow right beside Discard Pile */}
                <div
                  className={`w-0 h-0 border-y-[8px] border-y-transparent border-l-[12px] transition-opacity ${
                    isMyTurn
                      ? 'border-l-lime-400 drop-shadow-[0_0_8px_rgba(163,230,53,0.9)] animate-pulse opacity-100'
                      : 'border-l-lime-400/35 opacity-60'
                  }`}
                />
              </div>
            </div>
          </div>
        </div>

        {/* FLOATING RIGHT-EDGE QUICK SORT BUTTON (Exact placement like screenshot!) */}
        <button
          type="button"
          onClick={handleAutoGroup}
          className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 z-30 flex flex-col items-center justify-center w-11 h-12 sm:w-12 sm:h-14 rounded-xl bg-slate-900/85 hover:bg-slate-800 border border-white/25 shadow-xl active:scale-95 transition-all cursor-pointer"
          title="Auto Sort Cards (കാർഡുകൾ ക്രമീകരിക്കുക)"
        >
          <RotateCcw className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-400" />
          <span className="text-[9px] font-black tracking-wide text-white uppercase mt-0.5">SORT</span>
        </button>
      </div>

      {/* ================================================================
          4. FLOATING SINGLE-CARD SHIFT HELPER (When 1 card is selected)
         ================================================================ */}
      {selectedCardIds.length > 0 && (
        <div className="absolute bottom-[132px] sm:bottom-[156px] landscape:bottom-[124px] md:landscape:bottom-[146px] left-1/2 -translate-x-1/2 z-40 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/80 border border-sky-400/50 backdrop-blur-md shadow-xl">
          {selectedCardIds.length === 1 && (
            <>
              <button
                type="button"
                onClick={() => handleShiftSelectedCard('left')}
                className="p-1 rounded-full bg-slate-800 hover:bg-slate-700 text-amber-300 active:scale-90 cursor-pointer"
                title="Move card left"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-[10px] font-bold text-sky-200 px-1">Move / Tap +Add</span>
              <button
                type="button"
                onClick={() => handleShiftSelectedCard('right')}
                className="p-1 rounded-full bg-slate-800 hover:bg-slate-700 text-amber-300 active:scale-90 cursor-pointer"
                title="Move card right"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          {selectedCardIds.length > 1 && (
            <span className="text-[10px] font-bold text-sky-200 px-1">
              {selectedCardIds.length} Selected — Tap <span className="text-emerald-400 font-black">Group</span>
            </span>
          )}
          <button
            type="button"
            onClick={() => setSelectedCardIds([])}
            className="ml-0.5 px-1.5 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[10px] font-bold text-slate-300 cursor-pointer"
            title="Clear selection"
          >
            ✕
          </button>
        </div>
      )}

      {/* ================================================================
          5. HERO SINGLE-ROW PLAYER HAND (Overlapping bottom edge of table!)
             - Ample pt-6 -mt-6 so selected cards pop up with ZERO clipping!
             - Crisp green life/set bars underneath each valid group!
         ================================================================ */}
      <div className="relative z-30 w-full px-2 sm:px-4 pt-8 -mt-8 pb-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="flex items-end justify-center gap-2 sm:gap-3.5 min-w-max mx-auto">
          {playerGroups.map((group, groupIdx) => {
            const badge = groupBadges[groupIdx] || { label: '', status: 'invalid' };
            const hasSelectionFromOther =
              selectedCardIds.length > 0 &&
              selectedCardIds.some(id => !group.some(c => c.id === id));

            return (
              <div
                key={groupIdx}
                onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }}
                onDrop={(e) => handleDropOnGroup(e, groupIdx)}
                className="flex flex-col items-center flex-shrink-0"
              >
                {/* Overlapping Cards Row inside this Group */}
                <div className="flex items-end -space-x-[24px] sm:-space-x-[30px] landscape:-space-x-[24px] md:landscape:-space-x-[28px]">
                  {group.map((card, cardIdx) => {
                    const isSelected = selectedCardIds.includes(card.id);
                    const cardIsJoker = isCardJoker(card, room?.wildJoker);
                    const isNewCard = isDiscardPhase && card.id === drawnCardObj?.id;

                    return (
                      <div
                        key={card.id}
                        draggable={true}
                        onDragStart={(e) => handleDragStart(e, card.id, groupIdx)}
                        onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }}
                        onDrop={(e) => handleDropOnCard(e, groupIdx, cardIdx)}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCardClick(card);
                        }}
                        className={`relative flex-shrink-0 cursor-grab active:cursor-grabbing transition-transform duration-150 ${
                          isSelected ? 'z-50' : 'z-10'
                        }`}
                      >
                        <CardView
                          card={card}
                          isSelected={isSelected}
                          isJoker={cardIsJoker && canSeeJoker}
                          isNewlyDrawn={isNewCard}
                          size="md"
                        />
                      </div>
                    );
                  })}
                </div>

                {/* UNDERNEATH GROUP LABEL BAR (Matches classic green life/set bar in screenshot!) */}
                <div className="w-full mt-[-3px] z-20 flex justify-center min-h-[18px] sm:min-h-[20px]">
                  {hasSelectionFromOther ? (
                    <button
                      type="button"
                      onClick={() => handleMoveCard(selectedCardIds[0], groupIdx, -1)}
                      className="w-full px-2 py-[2px] rounded-b-md rounded-t-[2px] bg-gradient-to-b from-amber-400 to-amber-600 text-slate-950 font-black text-[9px] sm:text-[10px] shadow-md border border-amber-200 cursor-pointer active:scale-95 whitespace-nowrap"
                    >
                      + Add Here
                    </button>
                  ) : badge.status === 'valid' ? (
                    <div className="w-full text-center px-2 py-[2px] rounded-b-md rounded-t-[2px] bg-gradient-to-b from-[#34d399] via-[#16a34a] to-[#15803d] text-white font-black text-[9px] sm:text-[11px] tracking-tight shadow-[0_3px_8px_rgba(0,0,0,0.65)] border-t border-emerald-200/70 whitespace-nowrap">
                      {badge.label}
                    </div>
                  ) : badge.status === 'partial' ? (
                    <div className="w-full text-center px-2 py-[2px] rounded-b-md rounded-t-[2px] bg-gradient-to-b from-amber-500 to-amber-700 text-white font-black text-[9px] sm:text-[10px] tracking-tight shadow-md border-t border-amber-200/60 whitespace-nowrap">
                      {badge.label}
                    </div>
                  ) : badge.label ? (
                    <div className="w-full text-center px-2 py-[2px] rounded-b-md rounded-t-[2px] bg-gradient-to-b from-rose-950/95 to-black/95 text-rose-200 font-bold text-[9px] sm:text-[10px] shadow-md border border-rose-500/40 whitespace-nowrap">
                      {badge.label}
                    </div>
                  ) : (
                    <div className="h-[18px] sm:h-[20px]" />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ================================================================
          6. BOTTOM CONTROL DOCK BAR (Exact classic Rummy console!)
             [Drop] [Show]   |  Points + ❤️ + (YOU Timer Avatar)  |  [Group] [Discard]
         ================================================================ */}
      <div className="relative z-30 w-full px-2 sm:px-5 py-1.5 sm:py-2 bg-gradient-to-b from-[#29132b] via-[#1a0b1d] to-[#100612] border-t border-white/15 shadow-[0_-8px_28px_rgba(0,0,0,0.8)] flex items-center justify-between gap-1.5 sm:gap-3">
        {/* LEFT BUTTONS: Drop & Show */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={handleDrop}
            disabled={!isDrawPhase}
            className={`min-w-[60px] sm:min-w-[82px] h-10 sm:h-11 px-2 sm:px-3 rounded-lg border font-bold flex flex-col items-center justify-center leading-tight transition-all ${
              isDrawPhase
                ? 'bg-gradient-to-b from-[#3d1c2e] to-[#230e19] hover:from-[#4f223b] hover:to-[#2c1120] border-rose-400/50 text-white shadow-md active:scale-95 cursor-pointer'
                : 'bg-black/40 border-white/10 text-white/35 cursor-not-allowed'
            }`}
          >
            <span className="text-[11px] sm:text-xs font-extrabold">Drop</span>
            <span className="text-[9px] sm:text-[10px] text-amber-300/90 font-bold">{dropPoints} pts</span>
          </button>

          <button
            type="button"
            onClick={() => handleDeclare()}
            disabled={!canShowNow}
            className={`min-w-[60px] sm:min-w-[82px] h-10 sm:h-11 px-2 sm:px-3 rounded-lg border font-extrabold text-xs sm:text-sm flex items-center justify-center transition-all ${
              handEval.isValidDeclare && isDiscardPhase
                ? 'bg-gradient-to-b from-amber-300 via-amber-400 to-amber-600 border-white text-slate-950 shadow-[0_0_18px_rgba(251,191,36,0.75)] animate-pulse cursor-pointer active:scale-95'
                : canShowNow
                ? 'bg-gradient-to-b from-[#342138] to-[#1d1020] hover:from-[#462d4b] border-amber-400/40 text-amber-200 cursor-pointer active:scale-95'
                : 'bg-black/40 border-white/10 text-white/35 cursor-not-allowed'
            }`}
          >
            Show
          </button>
        </div>

        {/* CENTER HUB: Points, Lives, Turn Hint & YOU Circular Timer Avatar */}
        <div className="flex items-center gap-2 sm:gap-3 px-2.5 sm:px-4 py-1 rounded-2xl bg-black/45 border border-white/15 shadow-inner">
          <div className="flex flex-col items-start leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] sm:text-xs font-bold text-slate-300">Points</span>
              <span
                className={`text-sm sm:text-base font-black font-mono ${
                  handEval.points === 0
                    ? 'text-emerald-400'
                    : handEval.points <= 20
                    ? 'text-amber-300'
                    : 'text-rose-300'
                }`}
              >
                {handEval.points}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] font-bold">
              <span className="text-rose-300" title="Remaining Lives">
                ❤️ {me?.lives !== undefined ? me.lives : 5}
              </span>
              <span className="text-white/25">•</span>
              <span className={`${isMyTurn ? 'text-amber-300' : 'text-slate-400'} whitespace-nowrap`}>
                {isDrawPhase
                  ? 'Draw card'
                  : isDiscardPhase
                  ? 'Discard 1'
                  : 'Waiting'}
              </span>
            </div>
          </div>

          {/* YOU Circular Avatar with Live Countdown Ring */}
          <AvatarTimerRing
            name="YOU"
            isMe={true}
            isActive={isMyTurn && room?.state === 'playing'}
            timeLeft={timeLeft}
            totalTime={turnTimeoutSec}
            size={44}
          />
        </div>

        {/* RIGHT BUTTONS: Group & Discard */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={handleGroupSelected}
            disabled={selectedCardIds.length === 0}
            className={`min-w-[62px] sm:min-w-[84px] h-10 sm:h-11 px-2 sm:px-3 rounded-lg border font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1 transition-all ${
              selectedCardIds.length > 0
                ? 'bg-gradient-to-b from-emerald-500 to-emerald-700 hover:from-emerald-400 hover:to-emerald-600 border-emerald-200 text-white shadow-[0_0_14px_rgba(16,185,129,0.55)] cursor-pointer active:scale-95'
                : 'bg-gradient-to-b from-[#2f1d33] to-[#190e1c] border-white/15 text-white/45 cursor-not-allowed'
            }`}
          >
            <Layers className="w-3.5 h-3.5 hidden sm:inline" />
            <span>{selectedCardIds.length > 0 ? `Group (${selectedCardIds.length})` : 'Group'}</span>
          </button>

          <button
            type="button"
            onClick={handleDiscard}
            disabled={!canDiscardNow}
            className={`min-w-[64px] sm:min-w-[86px] h-10 sm:h-11 px-2 sm:px-3 rounded-lg border font-extrabold text-xs sm:text-sm flex items-center justify-center transition-all ${
              canDiscardNow
                ? 'bg-gradient-to-b from-amber-400 via-amber-500 to-orange-600 hover:from-amber-300 border-amber-100 text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.65)] cursor-pointer active:scale-95'
                : 'bg-gradient-to-b from-[#2f1d33] to-[#190e1c] border-white/15 text-white/45 cursor-not-allowed'
            }`}
          >
            Discard
          </button>
        </div>
      </div>

      {/* ================================================================
          7. TOASTS & MODALS (Preserved cleanly!)
         ================================================================ */}
      {validationToast && (
        <div
          className={`fixed top-12 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-2xl text-xs font-bold shadow-2xl flex items-center gap-2 border-2 backdrop-blur-md ${
            validationToast.type === 'error'
              ? 'bg-rose-950/95 border-rose-400 text-rose-100'
              : 'bg-emerald-950/95 border-emerald-400 text-emerald-100'
          }`}
        >
          <span>{validationToast.message}</span>
          <button
            type="button"
            onClick={() => setValidationToast(null)}
            className="ml-1 text-white/80 hover:text-white font-black cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {jokerAlert && (
        <div className="fixed top-12 left-1/2 -translate-x-1/2 z-50 bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 text-slate-950 px-5 py-2 rounded-2xl shadow-2xl font-black text-xs sm:text-sm flex items-center gap-2 border-2 border-white animate-bounce">
          <Sparkles className="w-5 h-5 text-slate-950" />
          <span>🎉 രഹസ്യ ജോക്കർ വെളിപ്പെട്ടു! Joker Revealed!</span>
        </div>
      )}

      {/* ELIMINATED BANNER */}
      {me?.status === 'eliminated' && room?.state === 'playing' && (
        <div className="absolute inset-x-0 bottom-20 z-40 px-4 flex justify-center pointer-events-none">
          <div className="bg-rose-950/95 border-2 border-rose-500 text-rose-100 px-5 py-3 rounded-2xl shadow-2xl flex items-center justify-between gap-4 max-w-md w-full pointer-events-auto backdrop-blur-md">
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
              type="button"
              onClick={onLeaveRoom}
              className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-lg flex-shrink-0 cursor-pointer"
            >
              Exit
            </button>
          </div>
        </div>
      )}

      {/* LEAVE MATCH MODAL */}
      {showLeaveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/85 backdrop-blur-md">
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
                type="button"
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
                <div className="text-xs font-bold text-indigo-200">🤖 Auto Play (Bot കളിക്കട്ടെ)</div>
                <div className="text-[10px] text-indigo-300/80 mt-0.5">
                  നിങ്ങളുടെ കാർഡുകൾ ഒരു AI Bot ഏറ്റെടുത്ത് കളി തുടരും.
                </div>
              </button>

              <button
                type="button"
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
                <div className="text-xs font-bold text-rose-200">🚪 പൂർണ്ണമായി ഒഴിവാകുക (Leave Completely)</div>
                <div className="text-[10px] text-rose-300/80 mt-0.5">
                  കളിയിൽ നിന്ന് പുറത്തുപോകും. ബാക്കി കളിക്കാർ കളി തുടരും.
                </div>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowLeaveModal(false)}
              className="py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
            >
              റദ്ദാക്കുക (Cancel)
            </button>
          </div>
        </div>
      )}

      {/* MID-GAME ADD PLAYER MODAL */}
      {showAddPlayerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/85 backdrop-blur-md">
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
                type="button"
                onClick={() => setShowAddPlayerModal(false)}
                className="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                റദ്ദാക്കുക
              </button>
              <button
                type="button"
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

      {/* ROUND END / MATCH END VICTORY MODAL */}
      {(room?.state === 'declared' || room?.state === 'round_ended' || room?.state === 'match_ended') && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/85 backdrop-blur-md">
          <div className="w-full max-w-md bg-gradient-to-b from-slate-900 via-amber-950/40 to-slate-900 border-2 border-amber-400/90 rounded-3xl p-5 shadow-2xl flex flex-col max-h-[90vh]">
            <div className="text-center py-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-xs font-bold uppercase tracking-wider mb-2">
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

            <div className="pt-3 border-t border-slate-800 flex gap-2">
              <button
                type="button"
                onClick={onOpenScoreboard}
                className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
              >
                Scoreboard
              </button>

              {room.state !== 'match_ended' && me?.isHost && (
                me?.status === 'eliminated' ? (
                  <button
                    type="button"
                    onClick={onLeaveRoom}
                    className="flex-1 py-2.5 rounded-xl bg-rose-800 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                  >
                    പുറത്തുപോകുക (Exit)
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onNextRound}
                    className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white text-xs font-black shadow-lg cursor-pointer"
                  >
                    Next Round (അടുത്ത റൗണ്ട്)
                  </button>
                )
              )}

              {room.state === 'match_ended' && (
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="flex-1 py-2.5 rounded-xl bg-rose-800 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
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
