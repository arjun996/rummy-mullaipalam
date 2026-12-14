import React, { useState, useEffect, useCallback } from 'react';
import KazhuthaTable from './KazhuthaTable';
import {
  createKazhuthaDeck,
  sortKazhuthaHand,
  getPlayableKazhuthaCards,
  findHighestLeadSuitPlay,
  chooseKazhuthaBotCard
} from '../utils/kazhuthaEngine';
import { pickRandomBotNames } from '../utils/rummyEngine';
import { toggleSound, isSoundEnabled } from '../utils/audio';

function dealKazhuthaOfflineRound(existingPlayers, roundNumber, settings) {
  const deck = createKazhuthaDeck(settings.deckCount || 1);
  const players = existingPlayers.map(p => ({
    ...p,
    hand: [],
    status: 'active',
    escapeRank: null
  }));

  let idx = 0;
  while (deck.length > 0) {
    players[idx % players.length].hand.push(deck.pop());
    idx++;
  }

  for (const p of players) {
    p.hand = sortKazhuthaHand(p.hand);
  }

  const aceOwner = players.find(p => p.hand.some(c => c.suit === 'S' && c.rank === 'A')) || players[0];

  return {
    code: 'OFFLINE',
    gameType: 'kazhutha',
    hostId: 'player_me',
    settings,
    players,
    roundNumber,
    state: 'playing',
    trick: [],
    trickStarterIds: players.map(p => p.id),
    leadSuit: null,
    isFirstTrickOfRound: true,
    currentTurnPlayerId: aceOwner.id,
    turnStartTime: Date.now(),
    discardedCount: 0,
    discardedCards: [],
    knownVoids: {},
    lastEventBanner: null,
    pendingTrickResolution: null,
    kazhuthaPlayerId: null,
    kazhuthaPlayerName: null
  };
}

function getNextActiveClockwise(players, fromPlayerId, excludeIds = new Set()) {
  const n = players.length;
  const startIdx = players.findIndex(p => p.id === fromPlayerId);
  if (startIdx === -1) return null;
  for (let offset = 1; offset <= n; offset++) {
    const candidate = players[(startIdx + offset) % n];
    if (candidate.status === 'active' && candidate.hand.length > 0 && !excludeIds.has(candidate.id)) {
      return candidate;
    }
  }
  return null;
}

export default function OfflineKazhutha({ onExit, initialSettings, playerName }) {
  const [soundOn, setSoundOn] = useState(isSoundEnabled());
  const [isPaused, setIsPaused] = useState(false);

  const [room, setRoom] = useState(() => {
    const settings = {
      maxPlayers: Number(initialSettings?.maxPlayers ?? 4),
      turnTimeout: Number(initialSettings?.turnTimeout ?? 25),
      botDifficulty: initialSettings?.botDifficulty || 'medium',
      deckCount: Number(initialSettings?.deckCount ?? 1)
    };
    const totalBots = Math.max(1, Math.min(5, (settings.maxPlayers || 4) - 1));
    const botNames = pickRandomBotNames(totalBots, [playerName || 'You']);
    const initialPlayers = [
      {
        id: 'player_me',
        name: playerName || 'You',
        isHost: true,
        isBot: false,
        kazhuthaCount: 0,
        hand: [],
        status: 'active',
        escapeRank: null
      },
      ...botNames.map((bName, idx) => ({
        id: `kz_bot_${idx + 1}`,
        name: bName,
        isHost: false,
        isBot: true,
        kazhuthaCount: 0,
        hand: [],
        status: 'active',
        escapeRank: null
      }))
    ];
    return dealKazhuthaOfflineRound(initialPlayers, 1, settings);
  });

  const applyPlay = useCallback((actorId, cardId) => {
    setRoom(prev => {
      if (prev.state !== 'playing' || prev.pendingTrickResolution) return prev;
      if (prev.currentTurnPlayerId !== actorId) return prev;

      const nextPlayers = prev.players.map(p => ({ ...p, hand: [...p.hand] }));
      const player = nextPlayers.find(p => p.id === actorId);
      if (!player || player.status !== 'active') return prev;

      const playable = getPlayableKazhuthaCards(player.hand, prev.leadSuit, prev.isFirstTrickOfRound);
      const chosenCard = playable.find(c => c.id === cardId);
      if (!chosenCard) return prev;

      player.hand = player.hand.filter(c => c.id !== cardId);

      const isFirstInTrick = prev.trick.length === 0;
      const leadSuit = isFirstInTrick ? chosenCard.suit : prev.leadSuit;
      const trickStarterIds = isFirstInTrick
        ? nextPlayers.filter(p => p.status === 'active' && (p.hand.length > 0 || p.id === actorId)).map(p => p.id)
        : prev.trickStarterIds;

      const trick = [
        ...prev.trick,
        { playerId: player.id, playerName: player.name, card: chosenCard }
      ];

      // 1. Vettu (Cut off-suit!)
      if (!isFirstInTrick && chosenCard.suit !== leadSuit) {
        const nextKnownVoids = { ...(prev.knownVoids || {}) };
        const existingVoids = nextKnownVoids[player.id] ? [...nextKnownVoids[player.id]] : [];
        if (!existingVoids.includes(leadSuit)) existingVoids.push(leadSuit);
        nextKnownVoids[player.id] = existingVoids;

        const victimPlay = findHighestLeadSuitPlay(trick, leadSuit);
        const victimId = victimPlay ? victimPlay.playerId : trick[0].playerId;
        const victimName = victimPlay ? victimPlay.playerName : trick[0].playerName;
        return {
          ...prev,
          players: nextPlayers,
          trick,
          leadSuit,
          trickStarterIds,
          knownVoids: nextKnownVoids,
          lastEventBanner: {
            type: 'vettu',
            text: `💥 വെട്ട്! ${player.name} വെട്ടി — ${victimName} ${trick.length} കാർഡുകൾ എടുക്കണം!`
          },
          pendingTrickResolution: {
            type: 'vettu',
            victimId,
            victimName
          }
        };
      }

      // 2. Check if all participants in this trick have played
      const playedIds = new Set(trick.map(t => t.playerId));
      const nextPlayer = getNextActiveClockwise(nextPlayers, actorId, playedIds);

      if (!nextPlayer || playedIds.size >= trickStarterIds.length) {
        const highestPlay = findHighestLeadSuitPlay(trick, leadSuit);
        const nextLeaderId = highestPlay ? highestPlay.playerId : actorId;
        const nextLeaderName = highestPlay ? highestPlay.playerName : player.name;
        return {
          ...prev,
          players: nextPlayers,
          trick,
          leadSuit,
          trickStarterIds,
          lastEventBanner: {
            type: 'cleared',
            text: `✅ തള്ളി! അടുത്ത കാർഡ്: ${nextLeaderName}`
          },
          pendingTrickResolution: {
            type: 'cleared',
            nextLeaderId,
            nextLeaderName
          }
        };
      }

      // 3. Continue trick clockwise
      return {
        ...prev,
        players: nextPlayers,
        trick,
        leadSuit,
        trickStarterIds,
        currentTurnPlayerId: nextPlayer.id,
        turnStartTime: Date.now()
      };
    });
  }, []);

  // Resolve pending trick after clear visual pause so players can clearly see the Vettu cut card!
  useEffect(() => {
    if (isPaused || room.state !== 'playing' || !room.pendingTrickResolution) return;
    const delay = room.pendingTrickResolution.type === 'vettu' ? 3200 : 1800;

    const timer = setTimeout(() => {
      setRoom(prev => {
        if (!prev.pendingTrickResolution) return prev;
        const res = prev.pendingTrickResolution;
        const nextPlayers = prev.players.map(p => ({ ...p, hand: [...p.hand] }));
        let discardedCount = prev.discardedCount;
        let discardedCards = [...(prev.discardedCards || [])];
        const nextKnownVoids = { ...(prev.knownVoids || {}) };
        let preferredLeaderId = null;

        if (res.type === 'vettu') {
          const victim = nextPlayers.find(p => p.id === res.victimId);
          if (victim) {
            const pickedCards = prev.trick.map(t => t.card);
            victim.hand = sortKazhuthaHand([...victim.hand, ...pickedCards]);
            victim.status = 'active';
            victim.escapeRank = null;
            preferredLeaderId = victim.id;
            if (nextKnownVoids[victim.id]) {
              const pickedSuits = new Set(pickedCards.map(c => c.suit));
              nextKnownVoids[victim.id] = nextKnownVoids[victim.id].filter(s => !pickedSuits.has(s));
            }
          }
        } else {
          discardedCount += prev.trick.length;
          discardedCards.push(...prev.trick.map(t => t.card));
          preferredLeaderId = res.nextLeaderId;
        }

        let escapedCount = nextPlayers.filter(p => p.status === 'escaped').length;
        for (const p of nextPlayers) {
          if (p.status === 'active' && p.hand.length === 0) {
            p.status = 'escaped';
            escapedCount += 1;
            p.escapeRank = escapedCount;
          }
        }

        const stillPlaying = nextPlayers.filter(p => p.status === 'active' && p.hand.length > 0);
        if (stillPlaying.length <= 1) {
          const loser = stillPlaying[0] || null;
          if (loser) loser.kazhuthaCount = (loser.kazhuthaCount || 0) + 1;
          return {
            ...prev,
            players: nextPlayers,
            trick: [],
            leadSuit: null,
            isFirstTrickOfRound: false,
            discardedCount,
            discardedCards,
            knownVoids: nextKnownVoids,
            pendingTrickResolution: null,
            state: 'round_ended',
            currentTurnPlayerId: null,
            kazhuthaPlayerId: loser?.id || null,
            kazhuthaPlayerName: loser?.name || null
          };
        }

        let nextLeader = nextPlayers.find(p => p.id === preferredLeaderId && p.status === 'active' && p.hand.length > 0);
        if (!nextLeader) {
          nextLeader = getNextActiveClockwise(nextPlayers, preferredLeaderId) || stillPlaying[0];
        }

        return {
          ...prev,
          players: nextPlayers,
          trick: [],
          leadSuit: null,
          isFirstTrickOfRound: false,
          discardedCount,
          discardedCards,
          knownVoids: nextKnownVoids,
          pendingTrickResolution: null,
          currentTurnPlayerId: nextLeader.id,
          trickStarterIds: stillPlaying.map(p => p.id),
          turnStartTime: Date.now()
        };
      });
    }, delay);

    return () => clearTimeout(timer);
  }, [room.pendingTrickResolution, room.state, isPaused]);

  // Smart Bot AI Turn Execution
  useEffect(() => {
    if (isPaused || room.state !== 'playing' || room.pendingTrickResolution) return;
    const activeBot = room.players.find(p => p.id === room.currentTurnPlayerId && p.isBot);
    if (!activeBot || activeBot.status !== 'active') return;

    const timer = setTimeout(() => {
      const remainingAfter = Math.max(0, (room.trickStarterIds?.length || 1) - (room.trick?.length || 0) - 1);
      const chosen = chooseKazhuthaBotCard(
        activeBot.hand,
        room.trick,
        room.leadSuit,
        room.isFirstTrickOfRound,
        remainingAfter,
        room.settings?.botDifficulty || 'medium',
        {
          myId: activeBot.id,
          players: room.players,
          knownVoids: room.knownVoids || {},
          discardedCards: room.discardedCards || [],
          trickStarterIds: room.trickStarterIds || [],
          deckCount: room.settings?.deckCount || 1
        }
      );
      if (chosen) {
        applyPlay(activeBot.id, chosen.id);
      }
    }, 1050);

    return () => clearTimeout(timer);
  }, [room.currentTurnPlayerId, room.state, room.pendingTrickResolution, isPaused, applyPlay]);

  const handleNextRound = () => {
    setRoom(prev => dealKazhuthaOfflineRound(prev.players, (prev.roundNumber || 1) + 1, prev.settings));
  };

  return (
    <div className="h-full flex flex-col">
      <KazhuthaTable
        room={room}
        playerId="player_me"
        onPlayCard={(cardId) => applyPlay('player_me', cardId)}
        onNextRound={handleNextRound}
        soundEnabled={soundOn}
        onToggleSound={() => {
          const next = !soundOn;
          setSoundOn(next);
          toggleSound(next);
        }}
        onLeaveRoom={onExit}
        isOffline={true}
        isPaused={isPaused}
        onTogglePause={() => setIsPaused(p => !p)}
        onChangeBotDifficulty={(level) => {
          setRoom(prev => ({ ...prev, settings: { ...prev.settings, botDifficulty: level } }));
        }}
      />
    </div>
  );
}
