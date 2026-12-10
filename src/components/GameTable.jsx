import React, { useState, useEffect, useMemo, useRef } from 'react';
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
  Layers,
  Plus,
  Pause,
  Play
} from 'lucide-react';

// Circular Avatar with Live Animated SVG Countdown Timer Ring
function AvatarTimerRing({
  name,
  isBot = false,
  isActive = false,
  timeLeft = 30,
  totalTime = 30,
  size = 46,
  isMe = false,
  disconnected = false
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
      className={`relative flex items-center justify-center flex-shrink-0 select-none ${disconnected ? 'opacity-60' : ''}`}
      style={{ width: size, height: size }}
    >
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

      <div
        className={`relative z-10 flex flex-col items-center justify-center rounded-full leading-none ${
          isMe ? 'text-amber-300 font-black' : 'text-white font-bold'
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

// Compute opponent seat positions & whether seat is on top rim (rendered compactly above the board!)
function getOpponentSeatLayout(idx, total) {
  if (total === 1) {
    return { pos: '-top-2 left-1/2 -translate-x-1/2 -translate-y-full', isTop: true };
  }
  if (total === 2) {
    return idx === 0
      ? { pos: '-top-2 left-[24%] -translate-x-1/2 -translate-y-full', isTop: true }
      : { pos: '-top-2 right-[24%] translate-x-1/2 -translate-y-full', isTop: true };
  }
  if (total === 3) {
    if (idx === 0) return { pos: 'top-[30%] left-0 -translate-x-1/2 -translate-y-1/2', isTop: false };
    if (idx === 1) return { pos: '-top-2 left-1/2 -translate-x-1/2 -translate-y-full', isTop: true };
    return { pos: 'top-[30%] right-0 translate-x-1/2 -translate-y-1/2', isTop: false };
  }
  if (total === 4) {
    if (idx === 0) return { pos: 'top-[34%] left-0 -translate-x-1/2 -translate-y-1/2', isTop: false };
    if (idx === 1) return { pos: '-top-2 left-[26%] -translate-x-1/2 -translate-y-full', isTop: true };
    if (idx === 2) return { pos: '-top-2 right-[26%] translate-x-1/2 -translate-y-full', isTop: true };
    return { pos: 'top-[34%] right-0 translate-x-1/2 -translate-y-1/2', isTop: false };
  }
  const layouts = [
    { pos: 'top-[36%] left-0 -translate-x-1/2 -translate-y-1/2', isTop: false },
    { pos: '-top-2 left-[22%] -translate-x-1/2 -translate-y-full', isTop: true },
    { pos: '-top-2 left-1/2 -translate-x-1/2 -translate-y-full', isTop: true },
    { pos: '-top-2 right-[22%] translate-x-1/2 -translate-y-full', isTop: true },
    { pos: 'top-[36%] right-0 translate-x-1/2 -translate-y-1/2', isTop: false }
  ];
  return layouts[idx % layouts.length];
}

// Compute directional rotation angle (deg) from center of table toward active player's seat
// 0deg = Right, 90deg = Down (YOU), 180deg = Left, -90deg = Top
function getTurnArrowAngle(currentTurnPlayerId, playerId, opponents) {
  if (!currentTurnPlayerId || currentTurnPlayerId === playerId) {
    return 90; // Points straight DOWN toward YOU!
  }
  const idx = opponents.findIndex(o => o.id === currentTurnPlayerId);
  if (idx === -1) return 90;

  const total = opponents.length;
  if (total === 1) return -90;
  if (total === 2) return idx === 0 ? -138 : -42;
  if (total === 3) {
    if (idx === 0) return 180;
    if (idx === 1) return -90;
    return 0;
  }
  if (total === 4) {
    if (idx === 0) return 176;
    if (idx === 1) return -132;
    if (idx === 2) return -48;
    return 4;
  }
  const angles = [176, -135, -90, -45, 4];
  return angles[idx % angles.length];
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
  onLeaveRoom,
  isOffline = false,
  isPaused = false,
  onTogglePause,
  onChangeBotDifficulty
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
  const [autoSetPressed, setAutoSetPressed] = useState(false);
  // Spectator mode: null = Auto-Follow active turn player; string = locked onto specific playerId
  const [spectatePlayerId, setSpectatePlayerId] = useState(null);

  // Safe In-App Confirmation Modals (Prevent accidental Wrong Show drops & mobile JS freezes!)
  const [showConfirmModal, setShowConfirmModal] = useState(null); // { cardId, card, isValid, points }
  const [showDropConfirmModal, setShowDropConfirmModal] = useState(false);

  // Leave & Add Player Modal States
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [showAddPlayerModal, setShowAddPlayerModal] = useState(false);
  const [newPlayerName, setNewPlayerName] = useState('');
  const [newPlayerScoreMode, setNewPlayerScoreMode] = useState('max');
  const [newPlayerCustomScore, setNewPlayerCustomScore] = useState(0);
  const [newPlayerIsBot, setNewPlayerIsBot] = useState(false);

  // ------------------------------------------------------------------
  // 60FPS LAG-FREE POINTER DRAG-AND-DROP (Works on Mobile Touch & Mouse!)
  // ------------------------------------------------------------------
  const [draggingState, setDraggingState] = useState(null); // { type: 'hand' | 'deck' | 'discard', card, fromGroupIndex, cardId }
  const [hoverZone, setHoverZone] = useState(null); // 'discard' | 'show' | 'new-group' | 'hand' | null
  const [dropTarget, setDropTarget] = useState(null); // { groupIdx, insertIdx } relative to non-dragged cards in group
  const dragGhostRef = useRef(null);
  const dragInfoRef = useRef(null);
  const hoverZoneRef = useRef(null);
  const dropTargetRef = useRef(null);
  const dragLayoutSnapshotRef = useRef(null);
  const discardZoneRef = useRef(null);
  const showZoneRef = useRef(null);
  const newGroupZoneRef = useRef(null);
  const handContainerRef = useRef(null);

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

  // Clock-Skew-Free Turn Timer Countdown (Synced directly to server's turnRemainingMs!)
  const turnTimeoutSec = Number(room?.turnTimeoutSeconds || room?.settings?.turnTimeout || 30);
  const [timeLeft, setTimeLeft] = useState(turnTimeoutSec);

  useEffect(() => {
    if (room?.state !== 'playing') {
      setTimeLeft(turnTimeoutSec);
      return;
    }
    if (isPaused) return;

    // Use server-computed remaining ms if available (eliminates phone clock skew!)
    const initialRemainingMs =
      typeof room?.turnRemainingMs === 'number'
        ? room.turnRemainingMs
        : Math.max(0, turnTimeoutSec * 1000 - Math.max(0, Date.now() - (room?.turnStartTime || Date.now())));

    const localDeadline = Date.now() + initialRemainingMs;

    const updateRemaining = () => {
      const remSec = Math.max(0, Math.ceil((localDeadline - Date.now()) / 1000));
      setTimeLeft(prev => {
        if (isMyTurn && remSec <= 5 && remSec > 0 && remSec !== prev) {
          playTimerTickSound();
          vibrateMobile(25);
        }
        return remSec;
      });
    };

    updateRemaining();
    const interval = setInterval(updateRemaining, 500);
    return () => clearInterval(interval);
  }, [room?.turnStartTime, room?.turnRemainingMs, room?.currentTurnPlayerId, room?.turnPhase, room?.state, turnTimeoutSec, isMyTurn, isPaused]);

  // Reset selection when entering draw phase
  useEffect(() => {
    if (isDrawPhase) {
      setNewlyDrawnCardId(null);
      setSelectedCardIds([]);
    }
  }, [isDrawPhase]);

  const isSpectator = me?.status === 'eliminated';

  // Active players whose hands an OUT player can spectate
  const spectatablePlayers = useMemo(() => {
    return (room?.players || []).filter(
      p => p.id !== playerId && p.status !== 'eliminated'
    );
  }, [room?.players, playerId]);

  // Resolve currently spectated player (defaults to whoever has the active turn!)
  const spectatedPlayer = useMemo(() => {
    if (!isSpectator) return null;
    if (spectatePlayerId) {
      const explicit = spectatablePlayers.find(p => p.id === spectatePlayerId);
      if (explicit) return explicit;
    }
    const currentTurnP = spectatablePlayers.find(p => p.id === room?.currentTurnPlayerId);
    if (currentTurnP) return currentTurnP;
    return spectatablePlayers.find(p => p.status === 'active') || spectatablePlayers[0] || null;
  }, [isSpectator, spectatePlayerId, spectatablePlayers, room?.currentTurnPlayerId]);

  // Show Review per-player approval state
  const activePlayersForApproval = useMemo(
    () => (room?.players || []).filter(p => p.status === 'active'),
    [room?.players]
  );
  const approvedIds = useMemo(
    () => room?.approvedPlayerIds || (room?.declaredBy ? [room.declaredBy] : []),
    [room?.approvedPlayerIds, room?.declaredBy]
  );
  const hasApprovedShow = useMemo(() => {
    if (room?.state !== 'show_review') return false;
    return approvedIds.includes(playerId) || me?.status !== 'active';
  }, [room?.state, approvedIds, playerId, me?.status]);
  const pendingApprovers = useMemo(
    () => activePlayersForApproval.filter(p => !approvedIds.includes(p.id)),
    [activePlayersForApproval, approvedIds]
  );
  const isHandReadOnly = isSpectator || hasApprovedShow;

  // Clean non-empty dynamic groups for single-row hand display (own hand OR spectated player's live hand!)
  const playerGroups = useMemo(() => {
    const targetPlayer = isSpectator ? spectatedPlayer : me;
    if (!targetPlayer) return [];
    const raw = (targetPlayer.groups || []).filter(g => Array.isArray(g) && g.length > 0);
    if (raw.length > 0) return raw;
    if (targetPlayer.hand && targetPlayer.hand.length > 0) {
      return isSpectator ? autoGroupCards(targetPlayer.hand, room?.wildJoker) : [targetPlayer.hand];
    }
    return [];
  }, [isSpectator, spectatedPlayer, me?.groups, me?.hand, room?.wildJoker]);

  // Real-time hand evaluation
  const handEval = useMemo(
    () => calculateHandScore(playerGroups, room?.wildJoker),
    [playerGroups, room?.wildJoker]
  );

  // Assign authentic Indian Rummy labels to each group
  const groupBadges = useMemo(() => {
    let pureSeen = 0;
    let secondLifeAssigned = false;

    return playerGroups.map((group, idx) => {
      const type = handEval.groupEvals?.[idx]?.type || evaluateGroup(group, room?.wildJoker);

      if (type === 'pure_seq') {
        pureSeen += 1;
        if (pureSeen === 1) return { label: '1st Life', status: 'valid', type };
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

  // Toggle Card Selection
  const handleCardClick = (card) => {
    if (isHandReadOnly) return;
    setSelectedCardIds(prev => {
      if (prev.includes(card.id)) {
        return prev.filter(id => id !== card.id);
      }
      vibrateMobile(15);
      return [...prev, card.id];
    });
  };

  // Sort cards cleanly when forming a sequence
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

  // GROUP BUTTON: Pulls selected cards into a brand-new group cleanly
  const handleGroupSelected = (forcedIds = null) => {
    const ids = forcedIds || selectedCardIds;
    if (ids.length === 0) return;

    const allCards = playerGroups.flat();
    const selectedCards = [];
    for (const id of ids) {
      const found = allCards.find(c => c.id === id);
      if (found) selectedCards.push(found);
    }
    if (selectedCards.length === 0) return;

    const remainingGroups = playerGroups
      .map(g => g.filter(c => !ids.includes(c.id)))
      .filter(g => g.length > 0);

    const arrangedNewGroup = sortGroupNicely(selectedCards);
    const evalType = evaluateGroup(arrangedNewGroup, room?.wildJoker);

    let nextGroups;
    if (evalType !== 'invalid') {
      playWinSound();
      vibrateMobile(40);
      nextGroups = [arrangedNewGroup, ...remainingGroups];
      const lbl = evalType === 'pure_seq' ? '1st Life / Pure Sequence' : evalType === 'impure_seq' ? 'Sequence' : 'Set';
      showToast('success', `✅ ${lbl} രൂപീകരിച്ചു!`);
    } else {
      playDrawSound();
      vibrateMobile(20);
      nextGroups = [...remainingGroups, arrangedNewGroup];
    }

    setSelectedCardIds([]);
    onUpdateGroups(nextGroups);
  };

  // Move card(s) into a specific target group at optional insertIndex
  // When isFilteredIndex=true, insertIndex is already relative to the target group after removing moved card(s)
  const handleMoveCard = (cardId, toGroupIndex, insertIndex = -1, isFilteredIndex = false) => {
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
      if (idx !== toGroupIndex) {
        return g.filter(c => !idsToMove.includes(c.id));
      }

      // Compute adjusted insert index if reordering within the same group
      let adjustedIdx = insertIndex;
      if (insertIndex >= 0 && !isFilteredIndex) {
        let removedBefore = 0;
        for (let i = 0; i < Math.min(insertIndex, g.length); i++) {
          if (idsToMove.includes(g[i].id)) removedBefore++;
        }
        adjustedIdx = Math.max(0, insertIndex - removedBefore);
      }

      const filtered = g.filter(c => !idsToMove.includes(c.id));
      const copy = [...filtered];
      if (adjustedIdx === 0) {
        copy.unshift(...cardsToMove);
      } else if (adjustedIdx > 0 && adjustedIdx < copy.length) {
        copy.splice(adjustedIdx, 0, ...cardsToMove);
      } else {
        copy.push(...cardsToMove);
      }
      return copy;
    }).filter(g => g.length > 0);

    playDrawSound();
    vibrateMobile(20);
    setSelectedCardIds([]);
    onUpdateGroups(updated);
  };

  // Shift a single selected card left or right cleanly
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
    vibrateMobile(15);
    onUpdateGroups(cleaned);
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
          handleDiscard(cardIdToDiscard);
        } else if (drawnCardObj) {
          handleDiscard(drawnCardObj.id);
        } else {
          showToast('error', 'ഒഴിവാക്കേണ്ട കാർഡ് ടാപ്പ് ചെയ്ത് സെലക്ട് ചെയ്യുക (Tap a card to discard)');
        }
      }
      return;
    }
    playDrawSound();
    vibrateMobile(28);
    const drawnId = onDrawCard(source);
    if (drawnId) {
      setNewlyDrawnCardId(drawnId);
    }
  };

  // Discard Card
  const handleDiscard = (forcedCardId = null) => {
    if (!isDiscardPhase) return;
    const targetId = forcedCardId || cardIdToDiscard || drawnCardObj?.id;
    if (!targetId) {
      showToast('error', 'ഒഴിവാക്കേണ്ട കാർഡ് ടാപ്പ് ചെയ്ത് സെലക്ട് ചെയ്യുക (Tap a card to discard)');
      return;
    }
    playDiscardSound();
    vibrateMobile(35);
    onDiscardCard(targetId);
    setSelectedCardIds([]);
    setNewlyDrawnCardId(null);
  };

  // Auto Set (Smart optimal arrangement: extracts 1st Life, 2nd Life, Sets minimizing points!)
  const handleAutoGroup = () => {
    const allCards = playerGroups.flat().length > 0 ? playerGroups.flat() : (me?.hand || []);
    if (allCards.length === 0) return;

    setAutoSetPressed(true);
    setTimeout(() => setAutoSetPressed(false), 320);

    const sortedGroups = autoGroupCards(allCards, room?.wildJoker);
    const evalAfter = calculateHandScore(sortedGroups, room?.wildJoker);
    const validMeldCount = evalAfter.groupEvals.filter(g => g.type !== 'invalid' && g.type !== 'empty').length;

    playDrawSound();
    vibrateMobile(30);
    onUpdateGroups(sortedGroups);
    setSelectedCardIds([]);

    if (evalAfter.isValidDeclare) {
      showToast('success', '🏆 Auto Set: Rummy Ready! (0 pts) — Show ചെയ്യാം!');
    } else if (validMeldCount > 0) {
      showToast('success', `✨ Auto Set: ${validMeldCount} സെറ്റ് ക്രമീകരിച്ചു (${evalAfter.points} pts)`);
    } else {
      showToast('success', `✨ കാർഡുകൾ സ്യൂട്ട് അനുസരിച്ച് ക്രമീകരിച്ചു (${evalAfter.points} pts)`);
    }
  };

  // Classic Suit Sort (Groups cards cleanly by Suit & Rank without breaking them into melds)
  const handleSuitSort = () => {
    if (!me?.hand) return;
    const suitOrder = ['S', 'H', 'C', 'D', 'PJ'];
    const buckets = { S: [], H: [], C: [], D: [], PJ: [] };
    for (const c of me.hand) {
      const key = c.isPrintedJoker ? 'PJ' : (c.suit || 'S');
      if (!buckets[key]) buckets[key] = [];
      buckets[key].push(c);
    }
    const groups = [];
    for (const s of suitOrder) {
      if (buckets[s].length > 0) {
        buckets[s].sort((a, b) => (RANK_ORDER[a.rank] || 0) - (RANK_ORDER[b.rank] || 0));
        groups.push(buckets[s]);
      }
    }
    playDrawSound();
    vibrateMobile(18);
    onUpdateGroups(groups);
    setSelectedCardIds([]);
  };

  // Safe Show Request (Checks remaining 13 cards & asks confirmation so nobody accidentally gets Wrong Show dropped!)
  const requestDeclareShow = (forcedCardId = null) => {
    const targetCardId = forcedCardId || cardIdToDiscard || (isDiscardPhase ? drawnCardObj?.id : null);
    if (!targetCardId) {
      showToast('error', 'ഷോ ചെയ്യാൻ 1 കാർഡ് സെലക്ട് ചെയ്യുക (Select 1 card to discard & Show)');
      return;
    }

    const card = me?.hand?.find(c => c.id === targetCardId);
    const remainingGroups = playerGroups
      .map(g => g.filter(c => c.id !== targetCardId))
      .filter(g => g.length > 0);
    const simulatedEval = calculateHandScore(remainingGroups, room?.wildJoker);

    setShowConfirmModal({
      cardId: targetCardId,
      card,
      isValid: simulatedEval.isValidDeclare,
      points: simulatedEval.points
    });
  };

  const confirmDeclareShow = () => {
    if (!showConfirmModal) return;
    const { cardId } = showConfirmModal;
    setShowConfirmModal(null);
    onDeclareHand(cardId);
    setSelectedCardIds([]);
    setNewlyDrawnCardId(null);
  };

  // ------------------------------------------------------------------
  // POINTER EVENT ENGINE FOR LAG-FREE MOBILE TOUCH & MOUSE DRAGGING
  // ------------------------------------------------------------------
  const isPointInsideRect = (x, y, el, pad = 12) => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
  };

  const setHoverZoneSmooth = (nextZone) => {
    if (hoverZoneRef.current !== nextZone) {
      hoverZoneRef.current = nextZone;
      setHoverZone(nextZone);
    }
  };

  const setDropTargetSmooth = (nextTarget) => {
    const prev = dropTargetRef.current;
    if (prev?.groupIdx === nextTarget?.groupIdx && prev?.insertIdx === nextTarget?.insertIdx) {
      return;
    }
    dropTargetRef.current = nextTarget;
    setDropTarget(nextTarget);
  };

  // Capture rock-solid resting card/group rects once when drag starts (eliminates 100% of gap-shift jitter!)
  const captureHandLayoutSnapshot = (draggedCardId) => {
    const container = handContainerRef.current;
    if (!container) return null;
    const handRect = container.getBoundingClientRect();
    const groupEls = Array.from(container.querySelectorAll('[data-group-container-idx]'));
    const groups = groupEls.map(gEl => {
      const r = gEl.getBoundingClientRect();
      const groupIdx = Number(gEl.dataset.groupContainerIdx);
      const cardEls = Array.from(gEl.querySelectorAll('[data-card-id]'))
        .filter(el => el.dataset.cardId !== draggedCardId);
      const cardRects = cardEls.map(el => el.getBoundingClientRect());
      const centers = cardRects.map((cr, i) => {
        const visibleRight = i < cardRects.length - 1 ? Math.max(cr.left + 12, cardRects[i + 1].left) : cr.right;
        return (cr.left + visibleRight) / 2;
      });
      return { groupIdx, left: r.left, right: r.right, centers };
    });
    return { handTop: handRect.top, handBottom: handRect.bottom, groups };
  };

  // Exact geometric drop-slot solver using snapshotted visible centers (0 jitter, works anywhere in hand!)
  const computeHandDropTarget = (clientX, clientY) => {
    const snap = dragLayoutSnapshotRef.current;
    if (!snap || snap.groups.length === 0) return null;

    // Generous vertical band so mobile thumbs releasing slightly above/below cards still drop accurately!
    if (clientY < snap.handTop - 55 || clientY > snap.handBottom + 55) {
      return null;
    }

    // Pick the horizontally closest group
    let bestGroup = null;
    let bestDist = Infinity;
    for (const grp of snap.groups) {
      const dist = clientX < grp.left ? grp.left - clientX : clientX > grp.right ? clientX - grp.right : 0;
      if (dist < bestDist) {
        bestDist = dist;
        bestGroup = grp;
      }
    }
    if (!bestGroup) return null;

    let insertIdx = 0;
    for (let i = 0; i < bestGroup.centers.length; i++) {
      if (clientX > bestGroup.centers[i]) {
        insertIdx = i + 1;
      } else {
        break;
      }
    }

    return { groupIdx: bestGroup.groupIdx, insertIdx };
  };

  // Start Pointer Drag on a Hand Card
  const handleHandCardPointerDown = (e, card, groupIdx) => {
    if (isHandReadOnly) return;
    if (e.button !== undefined && e.button !== 0) return;

    const rect = e.currentTarget.getBoundingClientRect();
    dragInfoRef.current = {
      type: 'hand',
      card,
      cardId: card.id,
      fromGroupIndex: groupIdx,
      startX: e.clientX,
      startY: e.clientY,
      offsetX: rect.width / 2,
      offsetY: rect.height / 2,
      isDragging: false
    };

    const onPointerMove = (ev) => {
      const info = dragInfoRef.current;
      if (!info) return;

      const dx = ev.clientX - info.startX;
      const dy = ev.clientY - info.startY;

      if (!info.isDragging) {
        if (Math.hypot(dx, dy) < 8) return;
        info.isDragging = true;
        // Snapshot resting coordinates BEFORE visual gap preview renders
        dragLayoutSnapshotRef.current = captureHandLayoutSnapshot(info.cardId);
        vibrateMobile(16);
        setDraggingState({
          type: 'hand',
          card: info.card,
          cardId: info.cardId,
          fromGroupIndex: info.fromGroupIndex
        });
      }

      // Direct GPU transform update — 0 React re-renders per pixel!
      if (dragGhostRef.current) {
        const tx = ev.clientX - info.offsetX;
        const ty = ev.clientY - info.offsetY;
        dragGhostRef.current.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(1.08) rotate(-3deg)`;
      }

      // Highlight active drop target smoothly
      if (isDiscardPhase && isPointInsideRect(ev.clientX, ev.clientY, discardZoneRef.current, 22)) {
        setHoverZoneSmooth('discard');
        setDropTargetSmooth(null);
      } else if (isDiscardPhase && isPointInsideRect(ev.clientX, ev.clientY, showZoneRef.current, 18)) {
        setHoverZoneSmooth('show');
        setDropTargetSmooth(null);
      } else if (isPointInsideRect(ev.clientX, ev.clientY, newGroupZoneRef.current, 20)) {
        setHoverZoneSmooth('new-group');
        setDropTargetSmooth(null);
      } else {
        setHoverZoneSmooth(null);
        // Live between-card insertion slot detection!
        const target = computeHandDropTarget(ev.clientX, ev.clientY);
        setDropTargetSmooth(target);
      }
    };

    const onPointerUp = (ev) => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);

      const info = dragInfoRef.current;
      const finalDropTarget = dropTargetRef.current || (info?.isDragging ? computeHandDropTarget(ev.clientX, ev.clientY) : null);
      dragInfoRef.current = null;
      dragLayoutSnapshotRef.current = null;
      setHoverZoneSmooth(null);
      setDropTargetSmooth(null);

      if (!info) return;

      if (!info.isDragging) {
        // Quick Tap -> toggle card pop-up selection!
        handleCardClick(info.card);
        return;
      }

      setDraggingState(null);

      // 1. Dropped on Discard Pile (during Discard Phase)
      if (isDiscardPhase && isPointInsideRect(ev.clientX, ev.clientY, discardZoneRef.current, 24)) {
        handleDiscard(info.cardId);
        return;
      }

      // 2. Dropped on SHOW HERE (during Discard Phase)
      if (isDiscardPhase && isPointInsideRect(ev.clientX, ev.clientY, showZoneRef.current, 20)) {
        requestDeclareShow(info.cardId);
        return;
      }

      // 3. Dropped on "+ New Group" zone -> split card into a new group!
      if (isPointInsideRect(ev.clientX, ev.clientY, newGroupZoneRef.current, 22)) {
        handleGroupSelected([info.cardId]);
        return;
      }

      // 4. Dropped into exact live between-card slot!
      if (finalDropTarget) {
        handleMoveCard(info.cardId, finalDropTarget.groupIdx, finalDropTarget.insertIdx, true);
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  };

  // Start Pointer Drag-to-Draw on Closed Deck or Open Discard Pile (Tap OR Drag down to hand!)
  const handlePilePointerDown = (e, source) => {
    if (e.button !== undefined && e.button !== 0) return;

    // If not draw phase, fall back to standard tap behavior (e.g. tap discard pile in discard phase)
    if (!isDrawPhase) {
      handleDraw(source);
      return;
    }

    if (source === 'discard' && !room?.topDiscard) return;

    const rect = e.currentTarget.getBoundingClientRect();
    dragInfoRef.current = {
      type: source,
      card: source === 'discard' ? room.topDiscard : null,
      startX: e.clientX,
      startY: e.clientY,
      offsetX: rect.width / 2,
      offsetY: rect.height / 2,
      isDragging: false
    };

    const onPointerMove = (ev) => {
      const info = dragInfoRef.current;
      if (!info) return;

      const dx = ev.clientX - info.startX;
      const dy = ev.clientY - info.startY;
      if (!info.isDragging) {
        if (Math.hypot(dx, dy) < 10) return;
        info.isDragging = true;
        vibrateMobile(16);
        setDraggingState({
          type: info.type,
          card: info.card
        });
      }

      if (dragGhostRef.current) {
        const tx = ev.clientX - info.offsetX;
        const ty = ev.clientY - info.offsetY;
        dragGhostRef.current.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(1.06) rotate(3deg)`;
      }

      if (isPointInsideRect(ev.clientX, ev.clientY, handContainerRef.current, 30) || dy > 35) {
        setHoverZoneSmooth('hand');
      } else {
        setHoverZoneSmooth(null);
      }
    };

    const onPointerUp = (ev) => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);

      const info = dragInfoRef.current;
      dragInfoRef.current = null;
      setHoverZoneSmooth(null);
      setDraggingState(null);

      if (!info) return;

      const dy = ev.clientY - info.startY;
      // Either a quick Tap OR dragged downward toward the hand -> Draw the card!
      if (!info.isDragging || dy > 26 || isPointInsideRect(ev.clientX, ev.clientY, handContainerRef.current, 36)) {
        handleDraw(source);
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  };

  const canSeeJoker = room?.wildJoker !== null;
  const isBlindMode = room?.settings?.jokerMode === 'blind';
  const isFirstDrop = (me?.turnsPlayedThisRound || 0) === 0;
  const dropLabel = isFirstDrop ? 'First Drop' : 'Middle Drop';
  const dropShortLabel = isFirstDrop ? '1st Drop' : 'Mid Drop';
  const dropPoints = isFirstDrop
    ? (room?.settings?.firstDrop ?? 20)
    : (room?.settings?.middleDrop ?? 40);

  // Anytime Drop: allowed even BEFORE player's turn (blocked only if already drew 14th card on own turn)
  const canDropNow = !isSpectator && me?.status === 'active' && room?.state === 'playing' && !(isMyTurn && room?.turnPhase === 'discard');
  const canShowNow = !isSpectator && isDiscardPhase && Boolean(cardIdToDiscard || drawnCardObj);
  const canDiscardNow = !isSpectator && isDiscardPhase && Boolean(cardIdToDiscard || drawnCardObj);

  return (
    <div className="flex-1 flex flex-col h-full w-full casino-room-bg overflow-hidden select-none relative text-white">
      {/* ================================================================
          1. CLEAN FLOATING TOP CORNER CONTROLS
         ================================================================ */}
      <div className="absolute top-0 inset-x-0 px-2.5 sm:px-4 py-1.5 flex items-center justify-between z-30 pointer-events-none">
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

          {isOffline && (
            <span className="inline-flex items-center px-2 py-1 rounded-xl bg-black/55 border border-amber-400/40 text-[10px] font-black text-amber-300 uppercase backdrop-blur-md">
              🤖 {room?.settings?.botDifficulty || 'medium'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 pointer-events-auto">
          {isOffline && onTogglePause && (
            <button
              type="button"
              onClick={onTogglePause}
              className="h-8 sm:h-9 px-2.5 rounded-xl bg-amber-500/90 hover:bg-amber-400 border border-amber-200 flex items-center gap-1 text-slate-950 font-black text-xs shadow-lg active:scale-95 transition-all cursor-pointer"
              title={isPaused ? 'Resume Game' : 'Pause Game'}
            >
              {isPaused ? <Play className="w-3.5 h-3.5 fill-current" /> : <Pause className="w-3.5 h-3.5 fill-current" />}
              <span className="hidden sm:inline">{isPaused ? 'Resume' : 'Pause'}</span>
            </button>
          )}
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
          2. SHOW REVIEW BANNER (Per-Player Individual Approval!)
         ================================================================ */}
      {room?.state === 'show_review' && (
        <div className="absolute top-11 inset-x-3 sm:inset-x-10 z-40 p-2 sm:p-3 rounded-2xl bg-gradient-to-r from-amber-950/95 via-slate-900/95 to-amber-950/95 border-2 border-amber-400 shadow-2xl flex items-center justify-between gap-2.5 backdrop-blur-md">
          <div className="flex items-center gap-2 min-w-0">
            <Trophy className="w-5 h-5 text-amber-400 flex-shrink-0 animate-bounce" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-black text-amber-300 flex items-center gap-2 flex-wrap">
                <span className="truncate">
                  🔥 അപ്പേട്ടൻ കീ! ({room?.players?.find(p => p.id === room.declaredBy)?.name} ജയിച്ചു!)
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-[10px] font-black flex-shrink-0">
                  ✅ {activePlayersForApproval.length - pendingApprovers.length}/{activePlayersForApproval.length} Approved
                </span>
              </div>
              <div className="text-[10px] text-slate-300 truncate mt-0.5">
                {!hasApprovedShow
                  ? 'കാർഡുകൾ ഗ്രൂപ്പ് ചെയ്ത് പോയിന്റ് കുറച്ച ശേഷം Approve ചെയ്യുക.'
                  : pendingApprovers.length > 0
                  ? `നിങ്ങൾ Approve ചെയ്തു! കാത്തിരിക്കുന്നു: ${pendingApprovers.map(p => p.name).join(', ')}`
                  : 'എല്ലാവരും Approve ചെയ്തു! സ്കോർ കണക്കാക്കുന്നു...'}
              </div>
            </div>
          </div>

          {!hasApprovedShow ? (
            <button
              type="button"
              onClick={onApproveShow}
              className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-xs shadow-lg active:scale-95 flex items-center gap-1 flex-shrink-0 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Approve ({handEval.points}p)</span>
            </button>
          ) : (
            <div className="px-3 py-1.5 rounded-xl bg-emerald-950/90 border border-emerald-400/60 text-emerald-300 font-black text-xs flex items-center gap-1 flex-shrink-0">
              <CheckCircle2 className="w-4 h-4" />
              <span>{me?.id === room.declaredBy ? 'Declared ✓' : isSpectator ? 'Watching' : 'Approved ✓'}</span>
            </div>
          )}
        </div>
      )}

      {/* ================================================================
          3. CENTER STAGE: CLASSIC CRIMSON OVAL CASINO TABLE & OPPONENTS
         ================================================================ */}
      <div className="flex-1 relative flex items-center justify-center px-7 sm:px-14 pt-11 sm:pt-12 pb-2 min-h-0">
        <div className="relative w-full max-w-[780px] h-full max-h-[260px] sm:max-h-[330px] landscape:max-h-[230px] md:landscape:max-h-[300px] rounded-[999px] crimson-oval-rim p-[6px] sm:p-[8px] flex items-center justify-center">
          <div className="w-full h-full rounded-[999px] crimson-felt-surface relative flex items-center justify-center">
            <div className="absolute inset-3 sm:inset-5 rounded-[999px] border border-amber-300/15 pointer-events-none" />

            {/* OPPONENTS SEATED CLEANLY ABOVE & AROUND THE OVAL RIM (Never covering the red felt!) */}
            {opponents.map((opp, idx) => {
              const isOppTurn = room.currentTurnPlayerId === opp.id;
              const isEliminated = opp.status === 'eliminated' || (room?.settings?.maxPoints > 0 && opp.score >= room.settings.maxPoints);
              const { pos: seatClass, isTop } = getOpponentSeatLayout(idx, opponents.length);
              const isOfflineOpp = opp.connected === false && !opp.isBot;
              const isBeingSpectated = isSpectator && spectatedPlayer?.id === opp.id;
              const canClickToSpectate = isSpectator && !isEliminated;

              if (isTop) {
                // Compact horizontal pill cleanly ABOVE the top rim so the red table stays 100% open!
                return (
                  <div
                    key={opp.id}
                    onClick={() => canClickToSpectate && setSpectatePlayerId(opp.id)}
                    className={`absolute ${seatClass} z-20 flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-black/80 border ${
                      isBeingSpectated
                        ? 'border-cyan-400 ring-2 ring-cyan-400/60'
                        : isOppTurn
                        ? 'border-amber-400 ring-1 ring-amber-400/50'
                        : 'border-white/20'
                    } shadow-lg backdrop-blur-md pointer-events-auto ${canClickToSpectate ? 'cursor-pointer hover:scale-105 transition-transform' : ''} ${isEliminated || opp.status === 'dropped' ? 'opacity-60 grayscale' : ''}`}
                    title={canClickToSpectate ? `Tap to watch ${opp.name}'s cards` : undefined}
                  >
                    <AvatarTimerRing
                      name={opp.name}
                      isBot={opp.isBot}
                      isActive={isOppTurn && room?.state === 'playing'}
                      timeLeft={timeLeft}
                      totalTime={turnTimeoutSec}
                      size={32}
                      disconnected={isOfflineOpp}
                    />
                    <div className="flex flex-col items-start leading-tight pr-1">
                      <div className="text-[10px] sm:text-[11px] font-bold text-slate-100 truncate max-w-[85px] flex items-center gap-1">
                        {isOfflineOpp && <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse flex-shrink-0" />}
                        <span className="truncate">{opp.name}</span>
                        {isBeingSpectated && <Eye className="w-3 h-3 text-cyan-300 flex-shrink-0" />}
                      </div>
                      <div className="text-[8.5px] font-bold flex items-center gap-1 whitespace-nowrap">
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
                  </div>
                );
              }

              return (
                <div
                  key={opp.id}
                  onClick={() => canClickToSpectate && setSpectatePlayerId(opp.id)}
                  className={`absolute ${seatClass} z-20 flex flex-col items-center pointer-events-auto ${canClickToSpectate ? 'cursor-pointer hover:scale-105 transition-transform' : ''}`}
                  title={canClickToSpectate ? `Tap to watch ${opp.name}'s cards` : undefined}
                >
                  <div className={`px-2 py-[1px] rounded-full bg-black/75 border ${isBeingSpectated ? 'border-cyan-400 text-cyan-200' : 'border-white/15 text-slate-100'} text-[10px] sm:text-[11px] font-bold truncate max-w-[82px] sm:max-w-[100px] mb-0.5 shadow flex items-center gap-1`}>
                    {isOfflineOpp && <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse flex-shrink-0" />}
                    <span className="truncate">{opp.name}</span>
                    {isBeingSpectated && <Eye className="w-3 h-3 text-cyan-300 flex-shrink-0" />}
                  </div>

                  <div className={`rounded-full ${isBeingSpectated ? 'ring-2 ring-cyan-400' : ''} ${isEliminated || opp.status === 'dropped' ? 'opacity-55 grayscale' : ''}`}>
                    <AvatarTimerRing
                      name={opp.name}
                      isBot={opp.isBot}
                      isActive={isOppTurn && room?.state === 'playing'}
                      timeLeft={timeLeft}
                      totalTime={turnTimeoutSec}
                      size={38}
                      disconnected={isOfflineOpp}
                    />
                  </div>

                  <div className="mt-0.5 px-1.5 py-[1px] rounded-full bg-black/80 border border-amber-500/30 text-[8.5px] font-bold flex items-center gap-1 shadow whitespace-nowrap">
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

            {/* TABLE CENTER 3 STATIONS */}
            <div className="flex items-center justify-center gap-4 sm:gap-8 md:gap-12 z-10 -mt-2 sm:-mt-3">
              {/* STATION 1: CLEARLY VISIBLE WILD JOKER + DRAGGABLE CLOSED DRAW DECK */}
              <div className="relative flex items-center gap-1.5 sm:gap-2.5">
                <div
                  className="relative flex flex-col items-center -rotate-3 z-0 transition-transform"
                  title={canSeeJoker ? 'Wild Joker Card' : 'Hidden Blind Joker'}
                >
                  {canSeeJoker ? (
                    <CardView
                      card={room?.wildJoker}
                      isJoker={true}
                      disabled={true}
                      size="sm"
                      className="ring-2 ring-amber-300 shadow-[0_0_14px_rgba(251,191,36,0.55)]"
                    />
                  ) : (
                    <CardView
                      isBlindHidden={true}
                      disabled={true}
                      size="sm"
                    />
                  )}
                  <span className="absolute -bottom-3.5 whitespace-nowrap text-[8px] font-black text-amber-300 bg-black/80 px-1.5 py-[1px] rounded-full border border-amber-400/50 shadow pointer-events-none">
                    {canSeeJoker ? 'JOKER' : 'BLIND'}
                  </span>
                </div>

                <div
                  onPointerDown={(e) => handlePilePointerDown(e, 'deck')}
                  className="relative z-10 flex flex-col items-center touch-none"
                >
                  <CardBack
                    isActive={isDrawPhase}
                    className={`w-[50px] h-[72px] sm:w-[58px] sm:h-[82px] ${
                      isDrawPhase ? 'animate-pulse cursor-grab active:cursor-grabbing' : ''
                    }`}
                  />
                  {isDrawPhase && (
                    <span className="absolute -bottom-3.5 whitespace-nowrap text-[8px] sm:text-[9px] font-black text-amber-200 bg-black/80 px-1.5 py-[1px] rounded-full border border-amber-400/60 shadow pointer-events-none">
                      DRAW
                    </span>
                  )}
                </div>
              </div>

              {/* STATION 2: CENTER "SHOW HERE" FINISH SLOT (Touch/Mouse Drop Target) */}
              <div
                ref={showZoneRef}
                onClick={() => {
                  if (canShowNow) {
                    requestDeclareShow();
                  } else {
                    showToast('error', 'ഷോ ചെയ്യാൻ 1 കാർഡ് സെലക്ട് ചെയ്ത് ഇവിടെ ഇടുക (Select or drag 1 card here)');
                  }
                }}
                className={`w-12 h-18 sm:w-15 sm:h-21 landscape:w-12 landscape:h-17 rounded-lg border-2 flex flex-col items-center justify-center text-center px-1 transition-all duration-150 cursor-pointer select-none ${
                  hoverZone === 'show'
                    ? 'scale-110 border-amber-300 bg-amber-400/45 ring-4 ring-amber-300 text-white shadow-[0_0_28px_rgba(251,191,36,0.9)]'
                    : handEval.isValidDeclare && isDiscardPhase
                    ? 'border-amber-300 bg-amber-500/35 ring-4 ring-amber-400/70 animate-pulse text-amber-100 shadow-[0_0_24px_rgba(251,191,36,0.7)]'
                    : draggingState?.type === 'hand' && isDiscardPhase
                    ? 'border-amber-300/80 border-dashed bg-amber-950/45 text-amber-200'
                    : 'border-white/20 bg-black/25 hover:bg-black/35 text-rose-100/80'
                }`}
                title="SHOW HERE: കാർഡ് ഇവിടെ വലിച്ചിട്ട് ഷോ ചെയ്യാം"
              >
                <span className="text-[10px] sm:text-xs font-black tracking-tight leading-tight uppercase drop-shadow">
                  {hoverZone === 'show' ? 'DROP\nSHOW' : 'SHOW\nHERE'}
                </span>
              </div>

              {/* STATION 3: OPEN DISCARD PILE (Tap/Drag to Draw OR Drop to Discard!) */}
              <div className="relative flex items-center gap-1.5 sm:gap-2">
                <div
                  ref={discardZoneRef}
                  onPointerDown={(e) => handlePilePointerDown(e, 'discard')}
                  className={`relative rounded-lg transition-all duration-150 touch-none ${
                    hoverZone === 'discard'
                      ? 'scale-110 ring-4 ring-emerald-300 shadow-[0_0_28px_rgba(52,211,153,0.95)]'
                      : draggingState?.type === 'hand' && isDiscardPhase
                      ? 'ring-3 ring-emerald-400/90 shadow-[0_0_20px_rgba(52,211,153,0.75)]'
                      : isDrawPhase && room?.topDiscard
                      ? 'ring-3 ring-amber-400 shadow-[0_0_18px_rgba(251,191,36,0.65)] cursor-grab'
                      : isDiscardPhase
                      ? 'ring-2 ring-emerald-400/80 shadow-[0_0_14px_rgba(52,211,153,0.5)] cursor-pointer'
                      : ''
                  }`}
                  title={isDrawPhase ? 'Tap or drag open card' : 'Drop card here to discard'}
                >
                  {room?.topDiscard ? (
                    <div key={room.topDiscard.id} className="animate-card-discard">
                      <CardView
                        card={room.topDiscard}
                        isJoker={isCardJoker(room.topDiscard, room?.wildJoker)}
                        disabled={!isDrawPhase && !isDiscardPhase}
                        size="sm"
                      />
                    </div>
                  ) : (
                    <div className="w-12 h-18 sm:w-14 sm:h-20 landscape:w-12 landscape:h-17 rounded-lg border-2 border-dashed border-white/30 bg-black/25 flex items-center justify-center text-[8px] font-bold uppercase text-white/60 text-center p-1">
                      {isDiscardPhase ? 'DROP' : 'EMPTY'}
                    </div>
                  )}

                  {draggingState?.type === 'hand' && isDiscardPhase && (
                    <div className="absolute -bottom-4 left-1/2 -translate-x-1/2 whitespace-nowrap text-[8px] sm:text-[9px] font-black text-emerald-200 bg-black/85 px-1.5 py-[1px] rounded-full border border-emerald-400 shadow pointer-events-none">
                      DROP DISCARD
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* DYNAMIC ROTATING TURN POINTER ARROW */}
            {room?.state === 'playing' && (
              <div
                className="absolute bottom-2 sm:bottom-3 left-1/2 -translate-x-1/2 z-10 flex items-center justify-center pointer-events-none"
                title="Active Player Turn Direction"
              >
                <div
                  className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-black/45 border border-lime-400/50 shadow-[0_0_14px_rgba(163,230,53,0.45)] flex items-center justify-center transition-transform duration-500 ease-out"
                  style={{
                    transform: `rotate(${getTurnArrowAngle(room?.currentTurnPlayerId, playerId, opponents)}deg)`
                  }}
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4 sm:w-5 sm:h-5 text-lime-400 drop-shadow-[0_0_8px_rgba(163,230,53,0.95)]" fill="currentColor">
                    <path d="M4 10h10V6l7 6-7 6v-4H4z" />
                  </svg>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* FLOATING AUTO SET BUTTON (Placed at root z-[45] strictly ABOVE handContainer's transparent top padding so clicks ALWAYS register!) */}
      {!isHandReadOnly && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleAutoGroup();
          }}
          className={`absolute right-2 sm:right-3 bottom-[154px] sm:bottom-[178px] landscape:bottom-[150px] md:landscape:bottom-[168px] z-[45] flex items-center gap-1.5 px-3 h-9 rounded-xl bg-gradient-to-b from-emerald-500 via-emerald-600 to-emerald-800 hover:from-emerald-400 hover:to-emerald-700 border-2 border-emerald-200/90 shadow-[0_6px_18px_rgba(16,185,129,0.5)] active:scale-90 transition-all duration-150 cursor-pointer touch-manipulation ${
            autoSetPressed ? 'scale-90 ring-4 ring-amber-300/80 brightness-125' : ''
          }`}
          title="Auto Set: ഓട്ടോമാറ്റിക് ആയി സെറ്റുകൾ ക്രമീകരിക്കുക"
        >
          <Sparkles className={`w-4 h-4 text-amber-300 transition-transform duration-300 ${autoSetPressed ? 'rotate-180 scale-125' : ''}`} />
          <span className="text-[10px] sm:text-[11px] font-black tracking-tight text-white uppercase drop-shadow">
            Auto Set
          </span>
        </button>
      )}

      {/* LIVE SPECTATOR SWITCHER BAR FOR OUT (ELIMINATED) PLAYERS */}
      {isSpectator && room?.state === 'playing' && (
        <div className="relative z-[42] px-2 sm:px-4 pb-1 flex items-center justify-center">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/90 border border-cyan-400/60 shadow-xl backdrop-blur-md max-w-full overflow-x-auto [scrollbar-width:none]">
            <span className="text-[10px] sm:text-[11px] font-black text-amber-300 whitespace-nowrap flex items-center gap-1 pr-1 border-r border-white/15">
              <Eye className="w-3.5 h-3.5 text-cyan-400" />
              <span>OUT • "നിന്നെ കൊണ്ടൊന്നും ആവൂല"</span>
            </span>
            <button
              type="button"
              onClick={() => setSpectatePlayerId(null)}
              className={`px-2 py-0.5 rounded-full text-[10px] font-black whitespace-nowrap cursor-pointer transition-all ${
                spectatePlayerId === null
                  ? 'bg-cyan-500 text-slate-950 shadow'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
              title="ഓരോരുത്തരുടെയും ഊഴം വരുമ്പോൾ അവരുടെ കാർഡ് ഓട്ടോമാറ്റിക് ആയി കാണാം"
            >
              🎯 Auto Turn
            </button>
            {spectatablePlayers.map(p => {
              const isViewing = spectatedPlayer?.id === p.id;
              const isTheirTurn = room.currentTurnPlayerId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSpectatePlayerId(p.id)}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap cursor-pointer transition-all flex items-center gap-1 ${
                    isViewing
                      ? 'bg-amber-400 text-slate-950 font-black shadow'
                      : 'bg-slate-800/90 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  {isTheirTurn && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />}
                  <span>{p.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ================================================================
          5. HERO SINGLE-ROW PLAYER HAND (Touch + Mouse 60fps Drag & Drop!)
         ================================================================ */}
      <div
        ref={handContainerRef}
        className={`relative z-30 w-full px-2 sm:px-4 pt-8 -mt-8 pb-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden transition-all ${
          hoverZone === 'hand' ? 'ring-2 ring-emerald-400/70 bg-emerald-500/10 rounded-t-2xl' : ''
        }`}
      >
        <div className="flex items-end justify-center gap-2 sm:gap-3.5 min-w-max mx-auto">
          {playerGroups.map((group, groupIdx) => {
            const badge = groupBadges[groupIdx] || { label: '', status: 'invalid' };
            const hasSelectionFromOther =
              selectedCardIds.length > 0 &&
              !draggingState &&
              selectedCardIds.some(id => !group.some(c => c.id === id));

            return (
              <div
                key={groupIdx}
                data-group-container-idx={groupIdx}
                className="flex flex-col items-center flex-shrink-0"
              >
                {/* Overlapping Cards Row inside this Group (Live gap spread & glowing gold bar when dragging!) */}
                <div className="flex items-end -space-x-[24px] sm:-space-x-[30px] landscape:-space-x-[24px] md:landscape:-space-x-[28px] relative">
                  {(() => {
                    const draggedId = draggingState?.type === 'hand' ? draggingState.cardId : null;
                    const nonDraggedCount = group.filter(c => c.id !== draggedId).length;
                    const isTargetGroup = dropTarget && dropTarget.groupIdx === groupIdx;
                    let nonDraggedCounter = 0;

                    return (
                      <>
                        {group.map((card, cardIdx) => {
                          const isSelected = selectedCardIds.includes(card.id);
                          const isBeingDragged = draggedId === card.id;
                          const cardIsJoker = isCardJoker(card, room?.wildJoker);
                          const isNewCard = isDiscardPhase && card.id === drawnCardObj?.id;

                          const currentNonDraggedIdx = isBeingDragged ? -1 : nonDraggedCounter++;
                          const showInsertBarBefore = isTargetGroup && !isBeingDragged && dropTarget.insertIdx === currentNonDraggedIdx;

                          return (
                            <React.Fragment key={card.id}>
                              {showInsertBarBefore && (
                                <div className="w-1.5 h-[80px] sm:h-[94px] rounded-full bg-amber-400 shadow-[0_0_14px_#fbbf24] z-[70] !ml-1.5 !mr-2 flex-shrink-0 animate-pulse pointer-events-none" />
                              )}
                              <div
                                data-card-id={card.id}
                                data-group-idx={groupIdx}
                                data-card-idx={cardIdx}
                                onPointerDown={(e) => handleHandCardPointerDown(e, card, groupIdx)}
                                className={`relative flex-shrink-0 touch-none cursor-grab active:cursor-grabbing transition-all duration-150 ${
                                  isBeingDragged
                                    ? 'opacity-20 scale-90 z-0'
                                    : isSelected
                                    ? 'z-50'
                                    : 'z-10'
                                } ${showInsertBarBefore ? '!ml-0' : ''} ${isNewCard && !isBeingDragged ? 'animate-card-draw' : ''}`}
                              >
                                <CardView
                                  card={card}
                                  isSelected={isSelected && !isBeingDragged}
                                  isJoker={cardIsJoker && canSeeJoker}
                                  isNewlyDrawn={isNewCard}
                                  size="md"
                                />
                              </div>
                            </React.Fragment>
                          );
                        })}

                        {/* Glowing insertion bar at the very end of the group */}
                        {isTargetGroup && dropTarget.insertIdx >= nonDraggedCount && (
                          <div className="w-1.5 h-[80px] sm:h-[94px] rounded-full bg-amber-400 shadow-[0_0_14px_#fbbf24] z-[70] !ml-2 flex-shrink-0 animate-pulse pointer-events-none" />
                        )}
                      </>
                    );
                  })()}
                </div>

                {/* UNDERNEATH GROUP LABEL BAR */}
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

          {/* "+ New Group" Drop Zone appears sleekly while dragging a card! */}
          {draggingState?.type === 'hand' && (
            <div
              ref={newGroupZoneRef}
              className={`w-[54px] h-[84px] sm:w-[64px] sm:h-[100px] mb-[18px] rounded-lg border-2 border-dashed flex flex-col items-center justify-center text-center px-1 transition-all duration-150 flex-shrink-0 ${
                hoverZone === 'new-group'
                  ? 'border-emerald-300 bg-emerald-500/35 scale-105 text-white shadow-lg'
                  : 'border-white/35 bg-black/35 text-slate-300'
              }`}
            >
              <Plus className="w-4 h-4 mb-0.5" />
              <span className="text-[8px] sm:text-[9px] font-black uppercase leading-tight">
                New
                <br />
                Group
              </span>
            </div>
          )}
        </div>
      </div>

      {/* ================================================================
          6. SLIM & COMPACT BOTTOM CONTROL DOCK BAR (OR SPECTATOR BAR FOR OUT PLAYERS)
         ================================================================ */}
      {isSpectator ? (
        <div className="relative z-30 w-full px-3 sm:px-4 py-1.5 bg-gradient-to-b from-[#1e1026] via-[#13081a] to-[#0a040e] border-t border-cyan-500/30 shadow-[0_-6px_22px_rgba(0,0,0,0.85)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded-lg bg-cyan-500/20 border border-cyan-400/50 text-cyan-300 text-[10px] font-black uppercase flex-shrink-0">
              👁️ Spectator
            </span>
            <div className="text-xs font-bold text-slate-200 truncate">
              {spectatedPlayer ? (
                <>
                  കാണുന്നത്: <span className="text-amber-300 font-black">{spectatedPlayer.name}</span>
                  <span className="text-slate-400 ml-1.5 text-[10px]">
                    ({handEval.points} pts{room?.currentTurnPlayerId === spectatedPlayer.id ? ' • Active Turn' : ''})
                  </span>
                </>
              ) : (
                <span>കളി നിരീക്ഷിക്കുന്നു...</span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleExitMatch}
            className="px-3.5 h-8 sm:h-9 rounded-lg bg-gradient-to-r from-rose-600 to-red-500 hover:from-rose-500 hover:to-red-400 border border-rose-300/60 text-white font-black text-xs shadow-lg active:scale-95 transition-all flex items-center gap-1.5 flex-shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Exit (പുറത്തുപോകുക)</span>
          </button>
        </div>
      ) : (
        <div className="relative z-30 w-full px-2 sm:px-4 py-1 bg-gradient-to-b from-[#29132b] via-[#1a0b1d] to-[#100612] border-t border-white/15 shadow-[0_-6px_22px_rgba(0,0,0,0.8)] flex items-center justify-between gap-1.5 sm:gap-2.5">
          {/* LEFT BUTTONS: Anytime Drop (First / Middle) & Show */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => canDropNow && setShowDropConfirmModal(true)}
              disabled={!canDropNow}
              className={`min-w-[60px] sm:min-w-[78px] h-8 sm:h-9 px-2 rounded-lg border font-bold flex flex-col items-center justify-center leading-none transition-all ${
                canDropNow
                  ? 'bg-gradient-to-b from-[#3d1c2e] to-[#230e19] hover:from-[#4f223b] hover:to-[#2c1120] border-rose-400/50 text-white shadow-md active:scale-95 cursor-pointer'
                  : 'bg-black/40 border-white/10 text-white/35 cursor-not-allowed'
              }`}
              title={`${dropLabel} (${dropPoints} pts) — നിങ്ങളുടെ ഊഴത്തിന് മുമ്പും ഡ്രോപ്പ് ചെയ്യാം`}
            >
              <span className="text-[9.5px] sm:text-[10.5px] font-extrabold whitespace-nowrap">{dropShortLabel}</span>
              <span className="text-[8px] sm:text-[9px] text-amber-300/90 font-bold mt-0.5">{dropPoints}p</span>
            </button>

            <button
              type="button"
              onClick={() => requestDeclareShow()}
              disabled={!canShowNow}
              className={`min-w-[54px] sm:min-w-[72px] h-8 sm:h-9 px-2 sm:px-3 rounded-lg border font-extrabold text-[11px] sm:text-xs flex items-center justify-center transition-all ${
                handEval.isValidDeclare && isDiscardPhase
                  ? 'bg-gradient-to-b from-amber-300 via-amber-400 to-amber-600 border-white text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.75)] animate-pulse cursor-pointer active:scale-95'
                  : canShowNow
                  ? 'bg-gradient-to-b from-[#342138] to-[#1d1020] hover:from-[#462d4b] border-amber-400/40 text-amber-200 cursor-pointer active:scale-95'
                  : 'bg-black/40 border-white/10 text-white/35 cursor-not-allowed'
              }`}
            >
              Show
            </button>
          </div>

          {/* CENTER HUB: Compact Points, Lives & YOU Timer Avatar */}
          <div className="flex items-center gap-2 px-2.5 sm:px-3.5 py-0.5 rounded-xl bg-black/45 border border-white/15 shadow-inner">
            <div className="flex flex-col items-start leading-tight">
              <div className="flex items-center gap-1">
                <span className="text-[10px] sm:text-[11px] font-bold text-slate-300">Points</span>
                <span
                  className={`text-xs sm:text-sm font-black font-mono ${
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
              <div className="flex items-center gap-1 text-[9px] font-bold">
                <span className="text-rose-300" title="Remaining Lives">
                  ❤️{me?.lives !== undefined ? me.lives : 5}
                </span>
                <span className="text-white/25">•</span>
                <span className={`${isMyTurn ? 'text-amber-300' : 'text-slate-400'} whitespace-nowrap`}>
                  {me?.status === 'dropped' ? 'Dropped' : isDrawPhase ? 'Draw' : isDiscardPhase ? 'Discard' : 'Wait'}
                </span>
              </div>
            </div>

            <AvatarTimerRing
              name="YOU"
              isMe={true}
              isActive={isMyTurn && room?.state === 'playing'}
              timeLeft={timeLeft}
              totalTime={turnTimeoutSec}
              size={36}
            />
          </div>

          {/* RIGHT BUTTONS: Group & Discard */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleGroupSelected()}
              disabled={selectedCardIds.length === 0 || isHandReadOnly}
              className={`min-w-[56px] sm:min-w-[76px] h-8 sm:h-9 px-2 sm:px-3 rounded-lg border font-extrabold text-[11px] sm:text-xs flex items-center justify-center gap-1 transition-all ${
                selectedCardIds.length > 0 && !isHandReadOnly
                  ? 'bg-gradient-to-b from-emerald-500 to-emerald-700 hover:from-emerald-400 hover:to-emerald-600 border-emerald-200 text-white shadow-[0_0_12px_rgba(16,185,129,0.55)] cursor-pointer active:scale-95'
                  : 'bg-gradient-to-b from-[#2f1d33] to-[#190e1c] border-white/15 text-white/45 cursor-not-allowed'
              }`}
            >
              <Layers className="w-3 h-3 hidden sm:inline" />
              <span>{selectedCardIds.length > 0 ? `Group (${selectedCardIds.length})` : 'Group'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleDiscard()}
              disabled={!canDiscardNow}
              className={`min-w-[58px] sm:min-w-[78px] h-8 sm:h-9 px-2 sm:px-3 rounded-lg border font-extrabold text-[11px] sm:text-xs flex items-center justify-center transition-all ${
                canDiscardNow
                  ? 'bg-gradient-to-b from-amber-400 via-amber-500 to-orange-600 hover:from-amber-300 border-amber-100 text-slate-950 shadow-[0_0_14px_rgba(251,191,36,0.65)] cursor-pointer active:scale-95'
                  : 'bg-gradient-to-b from-[#2f1d33] to-[#190e1c] border-white/15 text-white/45 cursor-not-allowed'
              }`}
            >
              Discard
            </button>
          </div>
        </div>
      )}

      {/* ================================================================
          7. GPU-ACCELERATED FLOATING DRAG GHOST LAYER (60fps Zero Lag!)
         ================================================================ */}
      {draggingState && (
        <div
          ref={dragGhostRef}
          className="drag-ghost-layer"
          style={{
            transform: dragInfoRef.current
              ? `translate3d(${dragInfoRef.current.startX - dragInfoRef.current.offsetX}px, ${dragInfoRef.current.startY - dragInfoRef.current.offsetY}px, 0) scale(1.08) rotate(-3deg)`
              : 'translate3d(-999px, -999px, 0)'
          }}
        >
          {draggingState.type === 'deck' ? (
            <CardBack className="w-[58px] h-[84px] sm:w-[70px] sm:h-[100px]" />
          ) : (
            <CardView
              card={draggingState.card}
              isJoker={isCardJoker(draggingState.card, room?.wildJoker) && canSeeJoker}
              size="md"
              highlight={true}
            />
          )}
        </div>
      )}

      {/* ================================================================
          8. OFFLINE PAUSE OVERLAY + SAFE IN-APP CONFIRMATION MODALS
         ================================================================ */}
      {isOffline && isPaused && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-sm bg-slate-900 border-2 border-amber-400/80 rounded-3xl p-5 shadow-2xl text-center flex flex-col gap-3.5">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-500/20 text-amber-300 border border-amber-400/50 flex items-center justify-center">
              <Pause className="w-6 h-6 fill-current" />
            </div>
            <div>
              <h3 className="text-lg font-black text-white">കളി നിർത്തിവെച്ചിരിക്കുന്നു</h3>
              <p className="text-xs text-slate-300 mt-0.5">Game Paused (Offline Mode)</p>
            </div>

            {onChangeBotDifficulty && (
              <div className="text-left bg-slate-950/80 p-3 rounded-2xl border border-slate-800">
                <div className="text-[11px] font-bold text-slate-300 mb-1.5">
                  🤖 AI Bot Level (ബോട്ട് ലെവൽ മാറ്റാം):
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'easy', label: 'Easy' },
                    { id: 'medium', label: 'Medium' },
                    { id: 'pro', label: 'Pro 🔥' }
                  ].map(lvl => (
                    <button
                      key={lvl.id}
                      type="button"
                      onClick={() => onChangeBotDifficulty(lvl.id)}
                      className={`py-1.5 rounded-xl border text-xs font-black cursor-pointer transition-all active:scale-95 ${
                        (room?.settings?.botDifficulty || 'medium') === lvl.id
                          ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                          : 'bg-slate-900 border-slate-700 text-slate-400 hover:border-slate-600'
                      }`}
                    >
                      {lvl.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={onTogglePause}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-sm shadow-lg active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>തുടരുക / Resume Game</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onTogglePause?.();
                  handleExitMatch();
                }}
                className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-rose-300 font-bold text-xs active:scale-95 transition-all cursor-pointer"
              >
                പുറത്തുപോകുക / Quit to Home
              </button>
            </div>
          </div>
        </div>
      )}

      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div
            className={`w-full max-w-sm rounded-3xl p-5 shadow-2xl border-2 text-center flex flex-col gap-3 ${
              showConfirmModal.isValid
                ? 'bg-slate-900 border-emerald-400'
                : 'bg-slate-950 border-rose-500'
            }`}
          >
            <div
              className={`w-12 h-12 mx-auto rounded-2xl flex items-center justify-center ${
                showConfirmModal.isValid
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-400/50'
                  : 'bg-rose-500/20 text-rose-400 border border-rose-500/50'
              }`}
            >
              {showConfirmModal.isValid ? <Trophy className="w-6 h-6" /> : <AlertTriangle className="w-6 h-6" />}
            </div>

            <div>
              <h3 className="text-base font-black text-white">
                {showConfirmModal.isValid ? '🏆 ശരിയായ ഷോ! (Valid Show!)' : '⚠️ മുന്നറിയിപ്പ്! Wrong Show ആകും!'}
              </h3>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                {showConfirmModal.isValid
                  ? 'നിങ്ങളുടെ 13 കാർഡുകളും ശരിയായി ക്രമീകരിച്ചിരിക്കുന്നു. ഇപ്പോൾ Show ചെയ്യണോ?'
                  : `ഈ കാർഡ് ഒഴിവാക്കിയാലും ബാക്കി ${showConfirmModal.points} പോയിന്റ് ഉണ്ട്. ഇപ്പോൾ Show ചെയ്താൽ 80 പോയിന്റ് പെനാൽറ്റിയും Drop ഉം ആകും!`}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowConfirmModal(null)}
                className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer active:scale-95"
              >
                റദ്ദാക്കുക / Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeclareShow}
                className={`py-2.5 rounded-xl font-black text-xs shadow-lg cursor-pointer active:scale-95 ${
                  showConfirmModal.isValid
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950'
                    : 'bg-gradient-to-r from-rose-600 to-red-500 text-white'
                }`}
              >
                {showConfirmModal.isValid ? 'അതെ, SHOW!' : 'എന്നാലും Show'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showDropConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-sm bg-slate-900 border-2 border-rose-500/70 rounded-3xl p-5 shadow-2xl text-center flex flex-col gap-3">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-500/20 text-rose-400 border border-rose-500/40 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-black text-white">{dropLabel} ചെയ്യണോ?</h3>
              <p className="text-xs text-slate-300 mt-1">
                {dropLabel} ചെയ്താൽ <span className="text-amber-300 font-black">{dropPoints} പോയിന്റ്</span> ലഭിക്കും.
              </p>
              {!isMyTurn && (
                <p className="text-[11px] text-emerald-300 mt-1">
                  നിങ്ങളുടെ ഊഴം വരുന്നതിന് മുമ്പും ഇപ്പോൾ തന്നെ ഡ്രോപ്പ് ചെയ്യാം.
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowDropConfirmModal(false)}
                className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer active:scale-95"
              >
                അല്ല / Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowDropConfirmModal(false);
                  playDropSound();
                  onDropRound();
                }}
                className="py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-red-500 text-white font-black text-xs shadow-lg cursor-pointer active:scale-95"
              >
                {dropShortLabel} ({dropPoints}p)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================
          9. TOASTS & OTHER MODALS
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
                      name: newPlayerName.trim() || (newPlayerIsBot ? '' : `Player ${(room?.players?.length || 0) + 1}`),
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

      {(room?.state === 'declared' || room?.state === 'round_ended' || room?.state === 'match_ended') && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-3 bg-black/88 backdrop-blur-md">
          <div className="w-full max-w-2xl bg-gradient-to-b from-slate-900 via-[#220a14] to-slate-950 border-2 border-amber-400/90 rounded-3xl p-3.5 sm:p-5 shadow-2xl flex flex-col max-h-[94vh]">
            {/* Header with Winner Announcement + Round Wild Joker */}
            <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-white/10">
              <div className="text-left min-w-0">
                <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[10px] font-black uppercase tracking-wider mb-1">
                  <Sparkles className="w-3 h-3 text-amber-400" />
                  {room.state === 'match_ended' ? '🎉 മാച്ച് ചാമ്പ്യൻ' : `റൗണ്ട് ${room.roundNumber} ഫലം`}
                </div>
                <div className="text-lg sm:text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-400 tracking-tight leading-tight">
                  🔥 അപ്പേട്ടൻ കീ! — 🏆 {room.players.find(p => p.id === room.declaredBy)?.name || 'Winner'} ജയിച്ചു!
                </div>
                {(me?.status === 'eliminated' || (room.declaredBy !== playerId && room.winner?.id !== playerId)) && (
                  <div className="mt-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-gradient-to-r from-rose-950 via-red-900/90 to-rose-950 border border-rose-400/80 shadow-lg">
                    <span className="text-sm sm:text-base font-black text-amber-300 tracking-tight drop-shadow">
                      😂 "നിന്നെ കൊണ്ടൊന്നും ആവൂല" {me?.status === 'eliminated' ? '💀 (OUT)' : ''}
                    </span>
                  </div>
                )}
              </div>

              {/* Show Round Wild Joker so everyone can verify every player's sets */}
              {room?.wildJoker && (
                <div className="flex flex-col items-center flex-shrink-0">
                  <CardView card={room.wildJoker} isJoker={true} disabled={true} size="mini" />
                  <span className="text-[8px] font-black text-amber-300 uppercase mt-0.5">Wild Joker</span>
                </div>
              )}
            </div>

            {/* ALL PLAYERS' REVEALED CARD SETS RIGHT BESIDE / UNDER THEIR NAME */}
            <div className="flex-1 overflow-y-auto space-y-2.5 my-2.5 pr-0.5">
              {[...room.players]
                .sort((a, b) => (a.id === room.declaredBy ? -1 : b.id === room.declaredBy ? 1 : (a.roundPoints || 0) - (b.roundPoints || 0)))
                .map(p => {
                  const isWinner = p.id === room.declaredBy;
                  const nonEmptyGroups = (p.groups || []).filter(g => Array.isArray(g) && g.length > 0);
                  const displayGroups = nonEmptyGroups.length > 0
                    ? nonEmptyGroups
                    : (p.hand && p.hand.length > 0 ? autoGroupCards(p.hand, room?.wildJoker) : []);
                  const pEval = calculateHandScore(displayGroups, room?.wildJoker);

                  let pureCounter = 0;
                  let secondDone = false;

                  return (
                    <div
                      key={p.id}
                      className={`p-2.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center gap-2.5 ${
                        isWinner
                          ? 'bg-emerald-950/50 border-emerald-400/80 shadow-[0_0_16px_rgba(16,185,129,0.2)]'
                          : 'bg-slate-900/80 border-slate-700/80'
                      }`}
                    >
                      {/* Player Name & Points Column */}
                      <div className="flex sm:flex-col items-center sm:items-start justify-between sm:justify-center gap-1 sm:w-[130px] flex-shrink-0">
                        <div>
                          <div className="font-black text-xs sm:text-sm text-white flex items-center gap-1.5 flex-wrap">
                            <span className="truncate max-w-[110px]">{p.name}</span>
                            {isWinner && (
                              <span className="text-[9px] px-1.5 py-0.5 bg-emerald-500 text-slate-950 rounded font-black">
                                WINNER
                              </span>
                            )}
                            {p.status === 'dropped' && (
                              <span className="text-[9px] px-1.5 py-0.5 bg-amber-900 text-amber-200 rounded font-bold">
                                DROPPED
                              </span>
                            )}
                            {p.status === 'eliminated' && (
                              <span className="text-[9px] px-1.5 py-0.5 bg-rose-900 text-rose-200 rounded font-bold">
                                OUT
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            Total: <span className="font-bold text-slate-200">{p.score} pts</span>
                          </div>
                        </div>
                        <div
                          className={`text-xs sm:text-sm font-mono font-black px-2 py-0.5 rounded-lg ${
                            isWinner
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                              : 'bg-rose-950/70 text-rose-300 border border-rose-500/30'
                          }`}
                        >
                          +{p.roundPoints} pts
                        </div>
                      </div>

                      {/* Player's Card Sets Row right next to their name! */}
                      <div className="flex-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        {displayGroups.length > 0 ? (
                          <div className="flex items-end gap-2 min-w-max py-0.5">
                            {displayGroups.map((grp, gIdx) => {
                              const gType = pEval.groupEvals?.[gIdx]?.type || evaluateGroup(grp, room?.wildJoker);
                              let gLabel = 'Deadwood';
                              let barClass = 'bg-rose-950/90 text-rose-200 border border-rose-500/40';

                              if (gType === 'pure_seq') {
                                pureCounter += 1;
                                if (pureCounter === 1) gLabel = '1st Life';
                                else if (!secondDone) { secondDone = true; gLabel = '2nd Life'; }
                                else gLabel = 'Pure Seq';
                                barClass = 'bg-emerald-600 text-white';
                              } else if (gType === 'impure_seq') {
                                if (pEval.hasPure && !secondDone) {
                                  secondDone = true;
                                  gLabel = '2nd Life';
                                  barClass = 'bg-emerald-600 text-white';
                                } else {
                                  gLabel = 'Impure Seq';
                                  barClass = pEval.hasPure ? 'bg-emerald-600 text-white' : 'bg-amber-600 text-white';
                                }
                              } else if (gType === 'set') {
                                gLabel = 'Set';
                                barClass = (pEval.hasPure && pEval.hasSecond) ? 'bg-emerald-600 text-white' : 'bg-amber-600 text-white';
                              }

                              return (
                                <div key={gIdx} className="flex flex-col items-center flex-shrink-0">
                                  <div className="flex items-end -space-x-[14px] sm:-space-x-[16px]">
                                    {grp.map((card) => (
                                      <div key={card.id} className="relative flex-shrink-0">
                                        <CardView
                                          card={card}
                                          isJoker={isCardJoker(card, room?.wildJoker)}
                                          disabled={true}
                                          size="mini"
                                        />
                                      </div>
                                    ))}
                                  </div>
                                  <div className={`w-full text-center px-1.5 py-[1px] mt-[-2px] rounded-b text-[8px] font-black whitespace-nowrap z-10 ${barClass}`}>
                                    {gLabel}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="text-[11px] text-slate-400 italic py-2">
                            {p.status === 'dropped' ? 'Dropped round' : 'No cards'}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>

            <div className="pt-2.5 border-t border-slate-800 flex gap-2">
              <button
                type="button"
                onClick={onOpenScoreboard}
                className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
              >
                Scoreboard
              </button>

              {room.state !== 'match_ended' && me?.isHost && me?.status !== 'eliminated' && (
                <button
                  type="button"
                  onClick={onNextRound}
                  className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white text-xs font-black shadow-lg cursor-pointer"
                >
                  Next Round (അടുത്ത റൗണ്ട്)
                </button>
              )}

              {room.state !== 'match_ended' && me?.status === 'eliminated' && (
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="flex-1 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-xs font-black shadow-lg cursor-pointer"
                >
                  പുറത്തുപോകുക (Exit)
                </button>
              )}

              {room.state === 'match_ended' && (
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="flex-1 py-2.5 rounded-xl bg-rose-800 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                >
                  Home (തിരികെ പോകുക)
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
