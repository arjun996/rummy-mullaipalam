import React, { useState, useEffect } from 'react';
import GameTable from './GameTable';
import ScoreBoard from './ScoreBoard';
import {
  createShoe,
  isCardJoker,
  calculateHandScore,
  hasAnyPureSequence,
  isPureSequence,
  evaluateGroup,
  autoGroupCards,
  reshuffleDiscardPileIntoDeck
} from '../utils/rummyEngine';
import {
  playDrawSound,
  playDiscardSound,
  playJokerUnlockSound,
  playWinSound,
  playDropSound,
  toggleSound,
  isSoundEnabled
} from '../utils/audio';

export default function OfflineGame({ onExit, initialSettings, playerName }) {
  const [soundOn, setSoundOn] = useState(isSoundEnabled());
  const [showScoreboard, setShowScoreboard] = useState(false);

  const [room, setRoom] = useState(() => {
    const settings = {
      jokerMode: initialSettings?.jokerMode || 'blind',
      firstDrop: Number(initialSettings?.firstDrop ?? 20),
      middleDrop: Number(initialSettings?.middleDrop ?? 40),
      maxPoints: Number(initialSettings?.maxPoints ?? 101),
      maxPlayers: Number(initialSettings?.maxPlayers ?? 4),
      deckCount: Number(initialSettings?.deckCount ?? 2),
    };

    const shoe = createShoe(settings.deckCount);
    const wildJoker = shoe.pop();

    const humanPlayer = {
      id: 'player_me',
      name: playerName || 'You',
      isHost: true,
      isReady: true,
      score: 0,
      roundPoints: 0,
      hand: shoe.splice(0, 13),
      groups: [[], [], [], []],
      status: 'active',
      hasUnlockedJoker: settings.jokerMode === 'open',
      turnsPlayedThisRound: 0,
      isBot: false,
      lastDrawnCardId: null,
    };
    humanPlayer.groups = autoGroupCards(humanPlayer.hand, wildJoker);
    // User requirement: If dealt hand already contains an arranged pure sequence, unlock joker immediately before turn!
    if (settings.jokerMode === 'blind' && humanPlayer.groups.some(g => isPureSequence(g, wildJoker))) {
      humanPlayer.hasUnlockedJoker = true;
    }

    const botNames = ['Appu Bot', 'Kuttan Bot', 'Mullayi AI'];
    const botPlayers = botNames.map((bName, idx) => {
      const bHand = shoe.splice(0, 13);
      return {
        id: `bot_${idx + 1}`,
        name: bName,
        isHost: false,
        isReady: true,
        score: 0,
        roundPoints: 0,
        hand: bHand,
        groups: autoGroupCards(bHand, wildJoker),
        status: 'active',
        hasUnlockedJoker: settings.jokerMode === 'open',
        turnsPlayedThisRound: 0,
        isBot: true,
      };
    });

    const topDiscard = shoe.pop();

    return {
      code: 'OFFLINE',
      hostId: 'player_me',
      settings,
      players: [humanPlayer, ...botPlayers],
      roundNumber: 1,
      state: 'playing',
      deckCount: shoe.length,
      deck: shoe,
      discardPile: [topDiscard],
      topDiscard,
      wildJoker,
      currentTurnPlayerId: 'player_me',
      turnPhase: 'draw',
      roundHistory: [],
      declaredBy: null,
      winner: null,
    };
  });

  const me = room.players.find(p => p.id === 'player_me');

  // Bot Turn Automation (Ensuring human player 'player_me' is NEVER auto-played)
  useEffect(() => {
    if (room.state !== 'playing') return;
    if (room.currentTurnPlayerId === 'player_me') return; // NEVER automate human player!

    const targetBotId = room.currentTurnPlayerId;
    const botPlayer = room.players.find(p => p.id === targetBotId && p.isBot);
    if (!botPlayer || botPlayer.status !== 'active') return;

    let isCancelled = false;

    // 1. Bot Draw Phase
    const timer1 = setTimeout(() => {
      if (isCancelled) return;
      setRoom(prev => {
        if (prev.currentTurnPlayerId !== targetBotId) return prev;
        const next = { ...prev };
        const activeBot = next.players.find(p => p.id === targetBotId && p.isBot);
        if (!activeBot || activeBot.status !== 'active') return prev;

        let drawn = null;
        if (next.deck.length > 0) {
          drawn = next.deck.pop();
        } else if (next.discardPile.length > 1) {
          // Deck empty! Reshuffle discard pile into new deck
          const reshuffled = reshuffleDiscardPileIntoDeck(next.discardPile);
          next.deck = reshuffled.newDeck;
          next.discardPile = reshuffled.newDiscardPile;
          next.topDiscard = reshuffled.topDiscard;
          drawn = next.deck.pop();
        } else {
          // Fallback fresh shoe
          const extraShoe = createShoe(next.settings?.deckCount || 2);
          next.deck = extraShoe;
          drawn = next.deck.pop();
        }

        if (drawn) {
          activeBot.hand.push(drawn);
          activeBot.groups = autoGroupCards(activeBot.hand, next.wildJoker);
          next.turnPhase = 'discard';
          next.deckCount = next.deck.length;
        }
        return next;
      });

      // 2. Bot Discard or Declare Phase
      const timer2 = setTimeout(() => {
        if (isCancelled) return;
        setRoom(prev => {
          if (prev.currentTurnPlayerId !== targetBotId) return prev;
          const next = { ...prev };
          const activeBot = next.players.find(p => p.id === targetBotId && p.isBot);
          if (!activeBot || activeBot.status !== 'active') return prev;

          // Check if Bot can declare
          activeBot.groups = autoGroupCards(activeBot.hand, next.wildJoker);
          const evalScore = calculateHandScore(activeBot.groups, next.wildJoker);

          if (evalScore.isValidDeclare) {
            // Bot declares! Move to show_review so player can rearrange hand to reduce points
            activeBot.roundPoints = 0;
            next.state = 'show_review';
            next.declaredBy = activeBot.id;
            next.winner = activeBot;
            return next;
          }

          // Discard highest point non-joker card
          let discardCard = activeBot.hand[0];
          let maxVal = -1;
          for (const c of activeBot.hand) {
            if (c.rank !== next.wildJoker?.rank && !c.isPrintedJoker) {
              const val = c.rank === 'A' || c.rank === 'K' || c.rank === 'Q' || c.rank === 'J' ? 10 : parseInt(c.rank) || 5;
              if (val > maxVal) {
                maxVal = val;
                discardCard = c;
              }
            }
          }

          const cIdx = activeBot.hand.findIndex(c => c.id === discardCard?.id);
          if (cIdx !== -1) {
            const [disc] = activeBot.hand.splice(cIdx, 1);
            next.discardPile.push(disc);
            next.topDiscard = disc;
            activeBot.turnsPlayedThisRound += 1;
            activeBot.groups = autoGroupCards(activeBot.hand, next.wildJoker);
          }

          // Advance turn to next active player
          const activePlayers = next.players.filter(p => p.status === 'active');
          const currentIdx = activePlayers.findIndex(p => p.id === targetBotId);
          const nextIdx = (currentIdx + 1) % activePlayers.length;
          next.currentTurnPlayerId = activePlayers[nextIdx].id;
          next.turnPhase = 'draw';

          return next;
        });
      }, 1200);
    }, 1000);

    return () => {
      isCancelled = true;
      clearTimeout(timer1);
    };
  }, [room.currentTurnPlayerId, room.turnPhase, room.state]);

  // Actions for Human Player
  const handleDraw = (source) => {
    let capturedDrawnId = null;
    setRoom(prev => {
      const next = { ...prev };
      if (next.currentTurnPlayerId !== 'player_me' || next.turnPhase !== 'draw') {
        return prev;
      }

      const player = next.players.find(p => p.id === 'player_me');
      if (!player || player.hand.length >= 14) {
        return prev; // Already drew
      }

      let drawn = null;
      if (source === 'discard') {
        if (next.discardPile.length > 0) {
          drawn = next.discardPile.pop();
          next.topDiscard = next.discardPile[next.discardPile.length - 1] || null;
        }
      } else {
        if (next.deck.length > 0) {
          drawn = next.deck.pop();
          next.deckCount = next.deck.length;
        } else if (next.discardPile.length > 1) {
          // Deck empty! Reshuffle discard pile into new deck!
          const reshuffled = reshuffleDiscardPileIntoDeck(next.discardPile);
          next.deck = reshuffled.newDeck;
          next.discardPile = reshuffled.newDiscardPile;
          next.topDiscard = reshuffled.topDiscard;
          drawn = next.deck.pop();
          next.deckCount = next.deck.length;
        } else {
          // Fresh shoe fallback so game never gets stuck
          const extraShoe = createShoe(next.settings?.deckCount || 2);
          next.deck = extraShoe;
          drawn = next.deck.pop();
          next.deckCount = next.deck.length;
        }
      }

      if (drawn) {
        capturedDrawnId = drawn.id;
        player.lastDrawnCardId = drawn.id;
        player.hand.push(drawn);
        // Place drawn card cleanly on the far right without disrupting existing valid melds
        player.groups = (player.groups || []).filter(g => g.length > 0);
        if (player.groups.length === 0) {
          player.groups = [[drawn]];
        } else {
          const lastGrp = player.groups[player.groups.length - 1];
          const lastEval = evaluateGroup(lastGrp, next.wildJoker);
          if (lastEval === 'invalid' && lastGrp.length < 6) {
            lastGrp.push(drawn);
          } else {
            player.groups.push([drawn]);
          }
        }
        next.turnPhase = 'discard';
      }

      return next;
    });
    return capturedDrawnId;
  };

  const handleDiscard = (cardId) => {
    setRoom(prev => {
      const next = { ...prev };
      if (next.currentTurnPlayerId !== 'player_me' || next.turnPhase !== 'discard') {
        return prev; // Must draw first!
      }

      const player = next.players.find(p => p.id === 'player_me');
      if (!player || player.hand.length !== 14) {
        return prev; // Can only discard when holding 14 cards!
      }

      const idx = player.hand.findIndex(c => c.id === cardId);
      if (idx === -1) return prev;

      const [disc] = player.hand.splice(idx, 1);
      for (const g of player.groups) {
        const gIdx = g.findIndex(c => c.id === cardId);
        if (gIdx !== -1) {
          g.splice(gIdx, 1);
          break;
        }
      }
      player.groups = player.groups.filter(g => g.length > 0);

      // Sync hand with groups
      player.hand = player.groups.flat();

      next.discardPile.push(disc);
      next.topDiscard = disc;
      player.lastDrawnCardId = null;
      player.turnsPlayedThisRound += 1;

      // Check Blind Joker Unlock for Human Player!
      // Must hold exactly 13 cards and have pure sequence
      if (next.settings.jokerMode === 'blind' && !player.hasUnlockedJoker) {
        if (player.hand.length === 13 && hasAnyPureSequence(player.hand, next.wildJoker)) {
          player.hasUnlockedJoker = true;
        }
      }

      // Advance turn
      const activePlayers = next.players.filter(p => p.status === 'active');
      const currentIdx = activePlayers.findIndex(p => p.id === next.currentTurnPlayerId);
      const nextIdx = (currentIdx + 1) % activePlayers.length;
      next.currentTurnPlayerId = activePlayers[nextIdx].id;
      next.turnPhase = 'draw';

      return next;
    });
  };

  const handleDrop = () => {
    setRoom(prev => {
      const next = { ...prev };
      const player = next.players.find(p => p.id === 'player_me');
      const dropPts = player.turnsPlayedThisRound === 0 ? next.settings.firstDrop : next.settings.middleDrop;
      player.status = 'dropped';
      player.roundPoints = dropPts;
      player.score += dropPts;

      const maxScore = (next.settings?.maxPoints && Number(next.settings.maxPoints) > 0) ? Number(next.settings.maxPoints) : 80;
      if (next.settings?.maxPoints > 0 && player.score >= maxScore) {
        player.status = 'eliminated';
      }

      // Check remaining active players
      const activePlayers = next.players.filter(p => p.status === 'active');
      if (activePlayers.length <= 1) {
        const winner = activePlayers[0];
        if (winner) winner.roundPoints = 0;
        next.state = 'round_ended';
        next.winner = winner;

        const surviving = next.players.filter(p => p.status !== 'eliminated' && p.score < maxScore);
        if (surviving.length <= 1) {
          next.state = 'match_ended';
          next.winner = surviving[0] || winner;
        }

        next.roundHistory.push({
          round: next.roundNumber,
          winnerId: winner?.id,
          winnerName: winner ? winner.name : 'Unknown',
          reason: 'All other players dropped',
          scores: next.players.map(p => ({
            playerId: p.id,
            name: p.name,
            roundPoints: p.roundPoints,
            totalScore: p.score,
            status: p.status,
          }))
        });
      } else {
        next.currentTurnPlayerId = activePlayers[0].id;
        next.turnPhase = 'draw';
      }

      return next;
    });
  };

  const handleDeclare = (discardCardId) => {
    setRoom(prev => {
      const next = { ...prev };
      const player = next.players.find(p => p.id === 'player_me');

      if (discardCardId) {
        const cIdx = player.hand.findIndex(c => c.id === discardCardId);
        if (cIdx !== -1) {
          const [finishCard] = player.hand.splice(cIdx, 1);
          for (const g of player.groups) {
            const gIdx = g.findIndex(c => c.id === discardCardId);
            if (gIdx !== -1) {
              g.splice(gIdx, 1);
              break;
            }
          }
          next.discardPile.push(finishCard);
          next.topDiscard = finishCard;
        }
      }

      const evalRes = calculateHandScore(player.groups, next.wildJoker);
      if (evalRes.isValidDeclare) {
        player.roundPoints = 0;
        next.state = 'show_review';
        next.declaredBy = player.id;
        next.winner = player;
      } else {
        // Wrong show
        alert('Wrong Show! Penalty 80 points!');
        player.status = 'dropped';
        player.roundPoints = 80;
        player.score += 80;
        const activePlayers = next.players.filter(p => p.status === 'active');
        next.currentTurnPlayerId = activePlayers[0]?.id;
        next.turnPhase = 'draw';
      }

      return next;
    });
  };

  // User requirement: Review & Approve Show before calculating scores and starting next round
  const handleApproveShow = () => {
    setRoom(prev => {
      const next = { ...prev };
      if (next.state !== 'show_review') return prev;

      for (const p of next.players) {
        if (p.id !== next.declaredBy && p.status === 'active') {
          if (p.isBot) {
            p.groups = autoGroupCards(p.hand, next.wildJoker);
          }
          const pEval = calculateHandScore(p.groups, next.wildJoker);
          p.roundPoints = pEval.points;
          p.score += pEval.points;
        } else if (p.id === next.declaredBy) {
          p.roundPoints = 0;
        }
      }

      const winner = next.players.find(p => p.id === next.declaredBy);
      next.state = 'round_ended';
      next.winner = winner;

      const maxScore = (next.settings?.maxPoints && Number(next.settings.maxPoints) > 0) ? Number(next.settings.maxPoints) : 80;
      for (const p of next.players) {
        if (p.score >= maxScore) {
          p.status = 'eliminated';
        }
      }

      // Check if match ended
      const surviving = next.players.filter(p => p.status !== 'eliminated' && p.score < maxScore);
      if (surviving.length <= 1) {
        next.state = 'match_ended';
        next.winner = surviving[0] || winner;
      }

      next.roundHistory.push({
        round: next.roundNumber,
        winnerId: next.declaredBy,
        winnerName: winner ? winner.name : 'Unknown',
        reason: 'Valid Show by ' + (winner ? winner.name : 'Unknown'),
        scores: next.players.map(p => ({
          playerId: p.id,
          name: p.name,
          roundPoints: p.roundPoints,
          totalScore: p.score,
          status: p.status,
        }))
      });

      return next;
    });
  };

  // User requirement: Player leave option (auto-play by bot vs complete elimination)
  const handlePlayerLeaveOption = ({ playerId, option }) => {
    setRoom(prev => {
      const next = { ...prev };
      const player = next.players.find(p => p.id === playerId);
      if (!player) return prev;

      if (option === 'auto') {
        player.isBot = true;
        player.name = player.name + ' (Bot)';
      } else {
        // User requirement: When quitting/leaving completely, score becomes MAX points
        const maxScore = (next.settings?.maxPoints && Number(next.settings.maxPoints) > 0) ? Number(next.settings.maxPoints) : 80;
        player.score = maxScore;
        player.roundPoints = maxScore;
        player.status = 'eliminated';
        if (next.currentTurnPlayerId === playerId) {
          const activePlayers = next.players.filter(p => p.status === 'active');
          if (activePlayers.length > 0) {
            next.currentTurnPlayerId = activePlayers[0].id;
            next.turnPhase = 'draw';
          }
        }
      }

      const activeRemaining = next.players.filter(p => p.status === 'active');
      if (activeRemaining.length <= 1) {
        const winner = activeRemaining[0];
        if (winner) winner.roundPoints = 0;
        next.state = 'round_ended';
        next.winner = winner;

        const maxScore = (next.settings?.maxPoints && Number(next.settings.maxPoints) > 0) ? Number(next.settings.maxPoints) : 80;
        const surviving = next.players.filter(p => p.status !== 'eliminated' && p.score < maxScore);
        if (surviving.length <= 1) {
          next.state = 'match_ended';
          next.winner = surviving[0] || winner;
        }

        next.roundHistory.push({
          round: next.roundNumber,
          winnerId: winner?.id,
          winnerName: winner ? winner.name : 'Unknown',
          reason: 'All other players left',
          scores: next.players.map(p => ({
            playerId: p.id,
            name: p.name,
            roundPoints: p.roundPoints,
            totalScore: p.score,
            status: p.status,
          }))
        });
      }

      return next;
    });

    if (playerId === 'player_me' && option === 'remove') {
      onExit();
    }
  };

  // User requirement: Mid-game player addition with custom or current max score
  const handleAddMidGamePlayer = ({ name, isBot = false, initialScore = 0 }) => {
    setRoom(prev => {
      const next = { ...prev };
      const newId = `player_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

      const newPlayer = {
        id: newId,
        name: name || `Player ${next.players.length + 1}`,
        isHost: false,
        isReady: true,
        score: Number(initialScore) || 0,
        roundPoints: 0,
        hand: [],
        groups: [[], [], [], []],
        status: 'active',
        hasUnlockedJoker: next.settings.jokerMode === 'open',
        turnsPlayedThisRound: 0,
        isBot: Boolean(isBot),
      };

      next.players.push(newPlayer);
      return next;
    });
  };

  const handleUpdateGroups = (newGroups) => {
    setRoom(prev => {
      const next = { ...prev };
      const player = next.players.find(p => p.id === 'player_me');
      if (player) {
        player.groups = newGroups;
        player.hand = newGroups.flat();

        // User requirement: Immediate Joker Reveal Before Turn!
        // If holding 13 cards and player arranges a pure sequence, unlock joker immediately!
        if (next.settings.jokerMode === 'blind' && !player.hasUnlockedJoker) {
          if (newGroups.some(g => isPureSequence(g, next.wildJoker))) {
            player.hasUnlockedJoker = true;
            playJokerUnlockSound();
          }
        }
      }
      return next;
    });
  };

  const handleNextRound = () => {
    setRoom(prev => {
      const next = { ...prev };
      next.roundNumber += 1;
      next.state = 'playing';
      next.declaredBy = null;

      const shoe = createShoe(next.settings.deckCount || 2);
      next.wildJoker = shoe.pop();

      const maxScore = (next.settings?.maxPoints && Number(next.settings.maxPoints) > 0) ? Number(next.settings.maxPoints) : 80;
      for (const p of next.players) {
        if (p.status === 'eliminated' || (next.settings.maxPoints > 0 && p.score >= maxScore)) {
          p.status = 'eliminated';
        } else {
          p.status = 'active';
          p.roundPoints = 0;
          p.turnsPlayedThisRound = 0;
          p.hand = shoe.splice(0, 13);
          p.groups = autoGroupCards(p.hand, next.wildJoker);
          p.hasUnlockedJoker = next.settings.jokerMode === 'open' || p.groups.some(g => isPureSequence(g, next.wildJoker));
        }
      }

      const top = shoe.pop();
      next.discardPile = [top];
      next.topDiscard = top;
      next.deck = shoe;
      next.deckCount = shoe.length;

      // User requirement: Orderly starting player rotation (next round starting card comes to next player in cyclic order)
      const activeList = next.players.filter(p => p.status === 'active');
      const starterIndex = (next.roundNumber - 1) % activeList.length;
      next.currentTurnPlayerId = activeList[starterIndex].id;
      next.turnPhase = 'draw';

      return next;
    });
  };

  return (
    <div className="h-full flex flex-col">
      <GameTable
        room={{
          ...room,
          wildJoker: (room.settings.jokerMode === 'open' || me.hasUnlockedJoker || room.state !== 'playing')
            ? room.wildJoker
            : null
        }}
        playerId="player_me"
        onDrawCard={handleDraw}
        onDiscardCard={handleDiscard}
        onDropRound={handleDrop}
        onDeclareHand={handleDeclare}
        onUpdateGroups={handleUpdateGroups}
        onApproveShow={handleApproveShow}
        onPlayerLeaveOption={handlePlayerLeaveOption}
        onAddMidGamePlayer={handleAddMidGamePlayer}
        onNextRound={handleNextRound}
        onOpenScoreboard={() => setShowScoreboard(true)}
        soundEnabled={soundOn}
        onToggleSound={() => {
          const newState = !soundOn;
          setSoundOn(newState);
          toggleSound(newState);
        }}
        onLeaveRoom={onExit}
      />

      <ScoreBoard
        isOpen={showScoreboard}
        onClose={() => setShowScoreboard(false)}
        room={room}
        players={room.players}
        roundHistory={room.roundHistory}
        maxPoints={room.settings.maxPoints}
      />
    </div>
  );
}
