import React, { useState, useEffect, useMemo } from 'react';
import CardView from './CardView';
import {
  getPlayableKazhuthaCards,
  findHighestLeadSuitPlay,
  sortKazhuthaHand
} from '../utils/kazhuthaEngine';
import {
  playDiscardSound,
  playDropSound,
  playWinSound,
  playTimerTickSound,
  vibrateMobile
} from '../utils/audio';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  Smartphone,
  Volume2,
  VolumeX,
  Trophy,
  Pause,
  Play,
  LogOut,
  Sparkles,
  Send
} from 'lucide-react';

const SUIT_META = {
  S: { symbol: '♠', name: 'Spade', color: 'text-slate-100', bg: 'bg-slate-800/90 border-slate-500/60' },
  H: { symbol: '♥', name: 'Heart', color: 'text-rose-400', bg: 'bg-rose-950/90 border-rose-500/60' },
  C: { symbol: '♣', name: 'Club', color: 'text-emerald-300', bg: 'bg-emerald-950/90 border-emerald-500/60' },
  D: { symbol: '♦', name: 'Diamond', color: 'text-amber-300', bg: 'bg-amber-950/90 border-amber-500/60' }
};

function AvatarTimerRing({
  name,
  isBot = false,
  isActive = false,
  timeLeft = 25,
  totalTime = 25,
  size = 42,
  isMe = false,
  disconnected = false
}) {
  const strokeWidth = 3.5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const validTotal = Math.max(1, totalTime || 25);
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
        <span className={`${isMe ? 'text-[10px] sm:text-xs tracking-wider' : 'text-sm'}`}>
          {initial}
        </span>
        {isActive && (
          <span className={`text-[9px] font-black leading-none mt-0.5 ${isUrgent ? 'text-red-400 animate-pulse' : 'text-emerald-300'}`}>
            {timeLeft}s
          </span>
        )}
      </div>
    </div>
  );
}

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
    if (idx === 0) return { pos: 'top-[32%] left-0 -translate-x-1/2 -translate-y-1/2', isTop: false };
    if (idx === 1) return { pos: '-top-2 left-1/2 -translate-x-1/2 -translate-y-full', isTop: true };
    return { pos: 'top-[32%] right-0 translate-x-1/2 -translate-y-1/2', isTop: false };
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

function getTurnArrowAngle(currentTurnPlayerId, playerId, opponents) {
  if (!currentTurnPlayerId || currentTurnPlayerId === playerId) return 90;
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

export default function KazhuthaTable({
  room,
  playerId,
  onPlayCard,
  onNextRound,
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

  const isMyTurn = room?.state === 'playing' && !room?.pendingTrickResolution && room?.currentTurnPlayerId === playerId;
  const [selectedCardId, setSelectedCardId] = useState(null);
  const [showTallyModal, setShowTallyModal] = useState(false);

  const turnTimeoutSec = Number(room?.turnTimeoutSeconds || room?.settings?.turnTimeout || 25);
  const [timeLeft, setTimeLeft] = useState(turnTimeoutSec);

  // Sync turn countdown timer
  useEffect(() => {
    if (room?.state !== 'playing' || room?.pendingTrickResolution) {
      setTimeLeft(turnTimeoutSec);
      return;
    }
    if (isPaused) return;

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
          vibrateMobile(20);
        }
        return remSec;
      });
    };

    updateRemaining();
    const interval = setInterval(updateRemaining, 500);
    return () => clearInterval(interval);
  }, [room?.turnStartTime, room?.turnRemainingMs, room?.currentTurnPlayerId, room?.state, room?.pendingTrickResolution, turnTimeoutSec, isMyTurn, isPaused]);

  // Clear card selection when turn changes
  useEffect(() => {
    if (!isMyTurn) setSelectedCardId(null);
  }, [isMyTurn]);

  // Play sound & confetti when round ends or Vettu happens
  useEffect(() => {
    if (room?.lastEventBanner?.type === 'vettu') {
      playDropSound();
      vibrateMobile(60);
    }
  }, [room?.lastEventBanner?.text]);

  useEffect(() => {
    if (room?.state === 'round_ended') {
      if (room?.kazhuthaPlayerId && room.kazhuthaPlayerId !== playerId) {
        playWinSound();
        try {
          confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 } });
        } catch {}
      } else {
        playDropSound();
      }
    }
  }, [room?.state, room?.kazhuthaPlayerId, playerId]);

  const sortedHand = useMemo(() => sortKazhuthaHand(me?.hand || []), [me?.hand]);

  const playableIds = useMemo(() => {
    if (!isMyTurn) return new Set();
    const list = getPlayableKazhuthaCards(sortedHand, room?.leadSuit, room?.isFirstTrickOfRound);
    return new Set(list.map(c => c.id));
  }, [isMyTurn, sortedHand, room?.leadSuit, room?.isFirstTrickOfRound]);

  // Group sorted hand by suit cleanly for easy scanning
  const suitGroups = useMemo(() => {
    const order = ['S', 'H', 'C', 'D'];
    return order
      .map(s => ({
        suit: s,
        cards: sortedHand.filter(c => c.suit === s)
      }))
      .filter(g => g.cards.length > 0);
  }, [sortedHand]);

  const highestLeadPlay = useMemo(() => {
    if (!room?.trick?.length || !room?.leadSuit) return null;
    return findHighestLeadSuitPlay(room.trick, room.leadSuit);
  }, [room?.trick, room?.leadSuit]);

  const isCuttingTurn = useMemo(() => {
    if (!isMyTurn || !room?.leadSuit) return false;
    return !sortedHand.some(c => c.suit === room.leadSuit);
  }, [isMyTurn, room?.leadSuit, sortedHand]);

  const handleCardTap = (card) => {
    if (!isMyTurn) return;
    if (!playableIds.has(card.id)) {
      vibrateMobile(30);
      return;
    }

    if (selectedCardId === card.id) {
      // Second tap on selected card -> play immediately!
      playDiscardSound();
      vibrateMobile(25);
      onPlayCard(card.id);
      setSelectedCardId(null);
    } else {
      vibrateMobile(15);
      setSelectedCardId(card.id);
    }
  };

  const handlePlaySelected = () => {
    if (!isMyTurn || !selectedCardId || !playableIds.has(selectedCardId)) return;
    playDiscardSound();
    vibrateMobile(25);
    onPlayCard(selectedCardId);
    setSelectedCardId(null);
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().then(() => {
        try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch {}
      }).catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const leadMeta = room?.leadSuit ? SUIT_META[room.leadSuit] : null;
  const activeTurnPlayer = room?.players?.find(p => p.id === room?.currentTurnPlayerId);

  return (
    <div className="flex-1 flex flex-col h-full w-full kazhutha-room-bg overflow-hidden select-none relative text-white">
      {/* 1. TOP FLOATING CONTROLS (Emerald & Antique Gold Kazhutha Theme) */}
      <div className="absolute top-0 inset-x-0 px-2.5 sm:px-4 py-1.5 flex items-center justify-between z-30 pointer-events-none">
        <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={onLeaveRoom}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-teal-950/90 hover:bg-teal-900 border border-teal-400/40 flex items-center justify-center shadow-lg active:scale-95 transition-all cursor-pointer"
            title="Quit / Back to Home"
          >
            <ArrowLeft className="w-4 h-4 text-teal-100" />
          </button>

          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-teal-950/85 border border-amber-400/50 backdrop-blur-md shadow-md">
            <span className="text-xs">🫏</span>
            <span className="font-mono font-black text-amber-300 text-xs">{room?.code}</span>
            <span className="text-teal-300/40">•</span>
            <span className="text-[11px] font-bold text-teal-100">R{room?.roundNumber || 1}</span>
          </div>

          {isOffline && (
            <span className="inline-flex items-center px-2 py-1 rounded-xl bg-teal-950/80 border border-teal-400/40 text-[10px] font-black text-teal-200 uppercase backdrop-blur-md">
              🤖 {room?.settings?.botDifficulty || 'medium'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 pointer-events-auto">
          {isOffline && onTogglePause && (
            <button
              type="button"
              onClick={onTogglePause}
              className="h-8 sm:h-9 px-2.5 rounded-xl bg-amber-500/95 hover:bg-amber-400 border border-amber-200 flex items-center gap-1 text-slate-950 font-black text-xs shadow-lg active:scale-95 transition-all cursor-pointer"
            >
              {isPaused ? <Play className="w-3.5 h-3.5 fill-current" /> : <Pause className="w-3.5 h-3.5 fill-current" />}
              <span className="hidden sm:inline">{isPaused ? 'Resume' : 'Pause'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={toggleFullscreen}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-teal-950/85 hover:bg-teal-900 border border-teal-400/35 flex items-center justify-center text-amber-300 shadow-lg active:scale-95 cursor-pointer"
            title="Fullscreen / Landscape"
          >
            <Smartphone className="w-4 h-4 rotate-90" />
          </button>
          <button
            type="button"
            onClick={onToggleSound}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-teal-950/85 hover:bg-teal-900 border border-teal-400/35 flex items-center justify-center shadow-lg active:scale-95 cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 text-emerald-400" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
          </button>
          <button
            type="button"
            onClick={() => setShowTallyModal(true)}
            className="h-8 sm:h-9 px-2.5 rounded-xl bg-teal-950/90 hover:bg-teal-900 border border-amber-400/55 flex items-center gap-1 text-amber-300 font-bold text-xs shadow-lg active:scale-95 cursor-pointer"
          >
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">🫏 Tally</span>
          </button>
        </div>
      </div>

      {/* 2. CENTER ROYAL EMERALD & TEAKWOOD CLUB TABLE (Completely Distinct from Rummy!) */}
      <div className="flex-1 relative flex items-center justify-center px-7 sm:px-14 pt-11 sm:pt-12 pb-1 min-h-0">
        <div className="relative w-full max-w-[780px] h-full max-h-[250px] sm:max-h-[320px] landscape:max-h-[215px] md:landscape:max-h-[285px] rounded-[34px] sm:rounded-[48px] kazhutha-table-rim p-[6px] sm:p-[8px] flex items-center justify-center">
          <div className="w-full h-full rounded-[28px] sm:rounded-[40px] kazhutha-felt-surface relative flex flex-col items-center justify-center">
            {/* Subtle Antique Brass Inner Inlay Frame & Center Watermark */}
            <div className="absolute inset-2.5 sm:inset-4 rounded-[22px] sm:rounded-[32px] border border-amber-300/25 pointer-events-none" />
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-[0.06] text-7xl sm:text-8xl select-none">
              🫏
            </div>

            {/* OPPONENTS AROUND CLUB TABLE RIM */}
            {opponents.map((opp, idx) => {
              const isOppTurn = room?.currentTurnPlayerId === opp.id && room?.state === 'playing';
              const isEscaped = opp.status === 'escaped';
              const { pos: seatClass, isTop } = getOpponentSeatLayout(idx, opponents.length);
              const isOfflineOpp = opp.connected === false && !opp.isBot;

              if (isTop) {
                return (
                  <div
                    key={opp.id}
                    className={`absolute ${seatClass} z-20 flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#041d1c]/95 border ${
                      isOppTurn ? 'border-amber-400 ring-1 ring-amber-400/60' : isEscaped ? 'border-emerald-400/70' : 'border-teal-400/35'
                    } shadow-lg backdrop-blur-md ${isEscaped ? 'opacity-85' : ''}`}
                  >
                    <AvatarTimerRing
                      name={opp.name}
                      isBot={opp.isBot}
                      isActive={isOppTurn && !room?.pendingTrickResolution}
                      timeLeft={timeLeft}
                      totalTime={turnTimeoutSec}
                      size={32}
                      disconnected={isOfflineOpp}
                    />
                    <div className="flex flex-col items-start leading-tight pr-1">
                      <div className="text-[10px] sm:text-[11px] font-bold text-teal-50 truncate max-w-[88px]">
                        {opp.name}
                      </div>
                      <div className="text-[8.5px] font-bold flex items-center gap-1 whitespace-nowrap">
                        {isEscaped ? (
                          <span className="text-emerald-300 font-black">🎉 #{opp.escapeRank || 1} രക്ഷപ്പെട്ടു</span>
                        ) : (
                          <>
                            <span className="text-amber-300 font-black">🃏 {opp.handCount ?? opp.hand?.length ?? 0}</span>
                            {(opp.kazhuthaCount || 0) > 0 && (
                              <>
                                <span className="text-teal-300/40">•</span>
                                <span className="text-rose-300">🫏{opp.kazhuthaCount}</span>
                              </>
                            )}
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
                  className={`absolute ${seatClass} z-20 flex flex-col items-center`}
                >
                  <div className="px-2 py-[1px] rounded-full bg-[#041d1c]/90 border border-teal-400/35 text-[10px] sm:text-[11px] font-bold text-teal-50 truncate max-w-[85px] mb-0.5 shadow">
                    {opp.name}
                  </div>
                  <AvatarTimerRing
                    name={opp.name}
                    isBot={opp.isBot}
                    isActive={isOppTurn && !room?.pendingTrickResolution}
                    timeLeft={timeLeft}
                    totalTime={turnTimeoutSec}
                    size={38}
                    disconnected={isOfflineOpp}
                  />
                  <div className="mt-0.5 px-1.5 py-[1px] rounded-full bg-[#041d1c]/90 border border-amber-400/40 text-[8.5px] font-bold flex items-center gap-1 shadow whitespace-nowrap">
                    {isEscaped ? (
                      <span className="text-emerald-300 font-black">🎉 #{opp.escapeRank || 1}</span>
                    ) : (
                      <>
                        <span className="text-amber-300 font-black">🃏 {opp.handCount ?? opp.hand?.length ?? 0}</span>
                        {(opp.kazhuthaCount || 0) > 0 && <span className="text-rose-300">🫏{opp.kazhuthaCount}</span>}
                      </>
                    )}
                  </div>
                </div>
              );
            })}

            {/* TOP-LEFT LEAD SUIT BADGE (Zero overlap with center banner!) */}
            <div className="absolute top-2.5 left-4 z-10">
              {leadMeta ? (
                <span className={`px-2.5 py-0.5 rounded-full border text-[10px] sm:text-xs font-black flex items-center gap-1 shadow-md ${leadMeta.bg}`}>
                  <span className={`text-sm leading-none ${leadMeta.color}`}>{leadMeta.symbol}</span>
                  <span className="text-white">{leadMeta.name}</span>
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full bg-black/45 border border-amber-400/45 text-amber-200 text-[10px] font-bold shadow">
                  {room?.isFirstTrickOfRound ? '♠ A തുടങ്ങുക' : 'പുതിയ കളി'}
                </span>
              )}
            </div>

            {/* TOP-RIGHT CLEARED COUNT BADGE */}
            {(room?.discardedCount || 0) > 0 && (
              <div className="absolute top-2.5 right-4 z-10">
                <span className="px-2.5 py-0.5 rounded-full bg-black/45 border border-teal-300/30 text-[10px] font-bold text-teal-100 shadow">
                  തള്ളിയത്: {room.discardedCount}
                </span>
              </div>
            )}

            {/* CLEAN CENTER-TOP FLASH EVENT BANNER (VETTU / CLEARED — never overlaps Lead Suit!) */}
            {room?.lastEventBanner && room?.state === 'playing' && (
              <div className="absolute top-2 left-1/2 -translate-x-1/2 z-30 pointer-events-none">
                <div
                  className={`px-3 py-0.5 rounded-full border-2 text-[10px] sm:text-xs font-black shadow-2xl backdrop-blur-md whitespace-nowrap ${
                    room.lastEventBanner.type === 'vettu'
                      ? 'bg-rose-950/95 border-rose-400 text-amber-300 animate-bounce'
                      : 'bg-teal-950/95 border-amber-400/80 text-amber-200'
                  }`}
                >
                  {room.lastEventBanner.text}
                </div>
              </div>
            )}

            {/* CENTER TRICK CARDS */}
            <div className="flex items-center justify-center gap-2 sm:gap-3.5 z-10 px-4">
              {room?.trick && room.trick.length > 0 ? (
                room.trick.map((play, idx) => {
                  const isCutCard = room.leadSuit && play.card.suit !== room.leadSuit;
                  const isHighest = highestLeadPlay && highestLeadPlay.playerId === play.playerId && highestLeadPlay.card.id === play.card.id;
                  return (
                    <div
                      key={`${play.playerId}_${play.card.id}_${idx}`}
                      className="flex flex-col items-center animate-card-discard"
                    >
                      <div
                        className={`rounded-lg transition-transform ${
                          isCutCard
                            ? 'ring-3 ring-rose-400 shadow-[0_0_22px_rgba(244,63,94,0.9)] -rotate-3 scale-105'
                            : isHighest
                            ? 'ring-3 ring-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.75)]'
                            : ''
                        }`}
                      >
                        <CardView card={play.card} disabled={true} size="sm" />
                      </div>
                      <div
                        className={`mt-1 px-1.5 py-[1px] rounded-full text-[8.5px] sm:text-[9px] font-black max-w-[74px] truncate shadow ${
                          isCutCard
                            ? 'bg-rose-600 text-white'
                            : isHighest
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-[#041d1c]/85 text-teal-100'
                        }`}
                      >
                        {isCutCard ? `💥 ${play.playerName}` : play.playerName}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="px-4 py-2.5 rounded-2xl border-2 border-dashed border-amber-300/30 bg-black/20 text-center">
                  <div className="text-base leading-none mb-1">🫏</div>
                  <div className="text-[10px] sm:text-xs font-bold text-teal-100/90">
                    {isMyTurn
                      ? room?.isFirstTrickOfRound
                        ? 'നിങ്ങളുടെ കയ്യിൽ ♠ A ഉണ്ട്! അത് ഇട്ട് കളി തുടങ്ങുക'
                        : 'നിങ്ങളുടെ ഊഴം! ഏതെങ്കിലും കാർഡ് ഇടുക'
                      : `${activeTurnPlayer?.name || 'Player'} കാർഡ് ഇടാൻ കാത്തിരിക്കുന്നു...`}
                  </div>
                </div>
              )}
            </div>

            {/* DYNAMIC GOLDEN TURN POINTER ARROW + INLINE STATUS HINT AT BOTTOM OF FELT */}
            <div className="absolute bottom-2 inset-x-4 z-10 flex items-center justify-center gap-2 pointer-events-none">
              {room?.state === 'playing' && room?.currentTurnPlayerId && (
                <div
                  className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-black/50 border border-amber-400/70 shadow-[0_0_12px_rgba(251,191,36,0.5)] flex items-center justify-center transition-transform duration-500 ease-out flex-shrink-0"
                  style={{
                    transform: `rotate(${getTurnArrowAngle(room?.currentTurnPlayerId, playerId, opponents)}deg)`
                  }}
                >
                  <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300" fill="currentColor">
                    <path d="M4 10h10V6l7 6-7 6v-4H4z" />
                  </svg>
                </div>
              )}

              {room?.state === 'playing' && me?.status === 'escaped' && (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-950/90 border border-emerald-400 text-emerald-200 text-[10px] font-black shadow">
                  🎉 #{me.escapeRank || 1} ആയി രക്ഷപ്പെട്ടു!
                </span>
              )}

              {isMyTurn && (
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border shadow truncate max-w-[75%] ${
                    isCuttingTurn
                      ? 'bg-rose-950/95 border-rose-400 text-amber-300 animate-pulse'
                      : 'bg-[#041d1c]/90 border-amber-400/60 text-amber-200'
                  }`}
                >
                  {room?.isFirstTrickOfRound && !room?.leadSuit
                    ? '♠ A (Spade Ace) ടാപ്പ് ചെയ്ത് തുടങ്ങുക!'
                    : isCuttingTurn
                    ? '💥 ആ സ്യൂട്ട് ഇല്ല! ഏത് കാർഡ് ഇട്ടും വെട്ടാം!'
                    : selectedCardId
                    ? '✅ വീണ്ടും ടാപ്പ് ചെയ്യുകയോ "ഇടുക" അമർത്തുകയോ ചെയ്യുക'
                    : leadMeta
                    ? `${leadMeta.symbol} ${leadMeta.name} സ്യൂട്ട് കാർഡ് ഇടുക`
                    : 'നിങ്ങളുടെ ഊഴം! ഒരു കാർഡ് ഇടുക'}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 3. BOTTOM PLAYER HAND (Unobstructed 36px top padding so selected cards NEVER clip!) */}
      <div className="relative z-30 w-full px-2 sm:px-4 pt-9 pb-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="flex items-end justify-center gap-2 sm:gap-3.5 min-w-max mx-auto">
          {suitGroups.map(group => {
            const meta = SUIT_META[group.suit];
            return (
              <div key={group.suit} className="flex flex-col items-center flex-shrink-0">
                <div className="flex items-end -space-x-[26px] sm:-space-x-[30px] relative">
                  {group.cards.map(card => {
                    const isPlayable = playableIds.has(card.id);
                    const isSelected = selectedCardId === card.id;
                    const dimmed = isMyTurn && !isPlayable;
                    return (
                      <div
                        key={card.id}
                        onClick={() => handleCardTap(card)}
                        className={`relative flex-shrink-0 transition-all duration-150 ${
                          isSelected
                            ? 'z-50 cursor-pointer'
                            : isPlayable
                            ? 'z-20 hover:-translate-y-1.5 cursor-pointer'
                            : dimmed
                            ? 'z-10 opacity-40 grayscale-[40%] cursor-not-allowed'
                            : 'z-10'
                        }`}
                      >
                        <CardView
                          card={card}
                          isSelected={isSelected}
                          highlight={isPlayable && !isSelected}
                          size="md"
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="w-full text-center px-2 py-[1px] mt-[-2px] rounded-b bg-[#041d1c]/90 border border-teal-400/25 text-[9px] font-black z-20">
                  <span className={meta.color}>{meta.symbol}</span>{' '}
                  <span className="text-teal-200">{group.cards.length}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. SLIM BOTTOM CONTROL DOCK (Matching Emerald & Gold Theme) */}
      <div className="relative z-30 w-full px-2.5 sm:px-4 py-1 bg-gradient-to-b from-[#072622] via-[#041917] to-[#020f0e] border-t border-teal-400/25 shadow-[0_-6px_22px_rgba(0,0,0,0.8)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <div className="px-2.5 py-1 rounded-lg bg-black/45 border border-white/15 font-bold flex items-center gap-1.5">
            <span className="text-amber-300">🃏 {sortedHand.length}</span>
            <span className="text-white/25">|</span>
            <span className="text-rose-300" title="കഴുത ആയ തവണ">🫏 {me?.kazhuthaCount || 0}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 px-3 py-0.5 rounded-xl bg-black/45 border border-white/15 shadow-inner">
          <div className="flex flex-col items-start leading-tight">
            <span className="text-[10px] font-bold text-slate-300">കഴുത കളി</span>
            <span className={`text-[10px] font-black ${isMyTurn ? 'text-amber-300' : me?.status === 'escaped' ? 'text-emerald-300' : 'text-slate-400'}`}>
              {me?.status === 'escaped' ? `Escaped #${me.escapeRank}` : isMyTurn ? 'Your Turn' : 'Waiting'}
            </span>
          </div>
          <AvatarTimerRing
            name="YOU"
            isMe={true}
            isActive={isMyTurn}
            timeLeft={timeLeft}
            totalTime={turnTimeoutSec}
            size={36}
          />
        </div>

        <div className="flex items-center gap-1.5">
          {me?.status === 'escaped' ? (
            <button
              type="button"
              onClick={onLeaveRoom}
              className="h-8 sm:h-9 px-3 rounded-lg bg-rose-700 hover:bg-rose-600 text-white font-black text-xs flex items-center gap-1 cursor-pointer active:scale-95"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Exit</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePlaySelected}
              disabled={!isMyTurn || !selectedCardId}
              className={`min-w-[88px] h-8 sm:h-9 px-3 rounded-lg border font-black text-xs flex items-center justify-center gap-1.5 transition-all ${
                isMyTurn && selectedCardId
                  ? 'bg-gradient-to-b from-amber-400 via-amber-500 to-orange-600 border-amber-100 text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.7)] cursor-pointer active:scale-95'
                  : 'bg-gradient-to-b from-[#2f1d33] to-[#190e1c] border-white/15 text-white/40 cursor-not-allowed'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>ഇടുക (Play)</span>
            </button>
          )}
        </div>
      </div>

      {/* 5. OFFLINE PAUSE MODAL */}
      {isOffline && isPaused && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-sm bg-slate-900 border-2 border-amber-400/70 rounded-3xl p-5 shadow-2xl text-center flex flex-col gap-3.5">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-400/50 flex items-center justify-center">
              <Pause className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-black text-white">കളി നിർത്തിവെച്ചിരിക്കുന്നു</h3>
              <p className="text-xs text-slate-300 mt-0.5">Kazhutha Kali Paused (Offline)</p>
            </div>
            {onChangeBotDifficulty && (
              <div className="text-left bg-slate-950/80 p-3 rounded-2xl border border-slate-800">
                <div className="text-[11px] font-bold text-slate-300 mb-1.5">🤖 AI Bot Level:</div>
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
                      className={`py-1.5 rounded-xl border text-xs font-black cursor-pointer ${
                        (room?.settings?.botDifficulty || 'medium') === lvl.id
                          ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                          : 'bg-slate-900 border-slate-700 text-slate-400'
                      }`}
                    >
                      {lvl.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={onTogglePause}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-sm shadow-lg cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>തുടരുക / Resume</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onTogglePause?.();
                  onLeaveRoom();
                }}
                className="w-full py-2.5 rounded-xl bg-slate-800 text-rose-300 font-bold text-xs cursor-pointer"
              >
                പുറത്തുപോകുക / Quit to Home
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. KAZHUTHA TALLY MODAL */}
      {showTallyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-sm bg-slate-900 border border-amber-400/50 rounded-3xl p-4 shadow-2xl flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div className="font-black text-sm text-amber-300 flex items-center gap-1.5">
                <span>🫏</span> കഴുത സ്കോർബോർഡ് (Donkey Tally)
              </div>
              <button
                type="button"
                onClick={() => setShowTallyModal(false)}
                className="text-slate-400 hover:text-white text-xs font-bold px-2 py-1 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="space-y-1.5 max-h-[55vh] overflow-y-auto">
              {[...(room?.players || [])]
                .sort((a, b) => (a.kazhuthaCount || 0) - (b.kazhuthaCount || 0))
                .map(p => (
                  <div
                    key={p.id}
                    className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between text-xs"
                  >
                    <span className="font-bold text-white">{p.name}</span>
                    <span className={`font-black px-2 py-0.5 rounded-lg ${(p.kazhuthaCount || 0) > 0 ? 'bg-rose-950 text-rose-300 border border-rose-500/40' : 'bg-emerald-950 text-emerald-300 border border-emerald-500/40'}`}>
                      🫏 {p.kazhuthaCount || 0} തവണ
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* 7. ROUND ENDED MODAL (KAZHUTHA ANNOUNCEMENT!) */}
      {room?.state === 'round_ended' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/88 backdrop-blur-md">
          <div className="w-full max-w-lg bg-gradient-to-b from-slate-900 via-[#220a14] to-slate-950 border-2 border-amber-400/90 rounded-3xl p-4 sm:p-5 shadow-2xl flex flex-col max-h-[92vh]">
            <div className="text-center pb-3 border-b border-white/10">
              <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[10px] font-black uppercase mb-1">
                <Sparkles className="w-3 h-3" />
                റൗണ്ട് {room.roundNumber} ഫലം (Kazhutha Kali)
              </div>
              <div className="text-xl sm:text-2xl font-black text-amber-300">
                🫏 {room.kazhuthaPlayerName || 'Player'} കഴുതയായി!
              </div>
              {room.kazhuthaPlayerId === playerId ? (
                <div className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-rose-950 via-red-900/90 to-rose-950 border border-rose-400 shadow-lg">
                  <span className="text-sm sm:text-base font-black text-amber-300">
                    😂 "നിന്നെ കൊണ്ടൊന്നും ആവൂല" 🫏
                  </span>
                </div>
              ) : (
                <div className="mt-1 text-xs font-bold text-emerald-300">
                  🎉 നിങ്ങൾ കഴുത ആകാതെ രക്ഷപ്പെട്ടു!
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 my-3">
              {[...(room.players || [])]
                .sort((a, b) => {
                  if (a.id === room.kazhuthaPlayerId) return 1;
                  if (b.id === room.kazhuthaPlayerId) return -1;
                  return (a.escapeRank || 99) - (b.escapeRank || 99);
                })
                .map(p => {
                  const isKazhutha = p.id === room.kazhuthaPlayerId;
                  return (
                    <div
                      key={p.id}
                      className={`p-2.5 rounded-2xl border flex items-center justify-between gap-2 ${
                        isKazhutha
                          ? 'bg-rose-950/60 border-rose-400/80'
                          : 'bg-slate-900/80 border-slate-700/80'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-base">{isKazhutha ? '🫏' : p.escapeRank === 1 ? '🥇' : p.escapeRank === 2 ? '🥈' : '🥉'}</span>
                        <div>
                          <div className="font-black text-xs sm:text-sm text-white flex items-center gap-1.5">
                            <span>{p.name}</span>
                            {isKazhutha ? (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-rose-600 text-white font-black">കഴുത (DONKEY)</span>
                            ) : (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-600/30 text-emerald-300 font-bold">#{p.escapeRank || 1} രക്ഷപ്പെട്ടു</span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            ആകെ കഴുത ആയത്: <span className="font-bold text-amber-300">{p.kazhuthaCount || 0}</span>
                          </div>
                        </div>
                      </div>
                      {isKazhutha && (p.hand?.length || 0) > 0 && (
                        <div className="text-[10px] font-bold text-rose-200 bg-black/40 px-2 py-1 rounded-lg">
                          ബാക്കി {p.hand.length} കാർഡ്
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>

            <div className="pt-2.5 border-t border-slate-800 flex gap-2">
              <button
                type="button"
                onClick={onLeaveRoom}
                className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
              >
                Home (പുറത്തുപോകുക)
              </button>
              {(isOffline || me?.isHost) && (
                <button
                  type="button"
                  onClick={onNextRound}
                  className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white text-xs font-black shadow-lg cursor-pointer"
                >
                  Next Round (അടുത്ത കളി)
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
