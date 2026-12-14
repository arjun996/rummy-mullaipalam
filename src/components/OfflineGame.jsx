import React, { useState, useEffect } from 'react';
import GameTable from './GameTable';
import ScoreBoard from './ScoreBoard';
import {
  createShoe,
  dealBalancedHand,
  isCardJoker,
  calculateHandScore,
  hasAnyPureSequence,
  isPureSequence,
  evaluateGroup,
  autoGroupCards,
  reshuffleDiscardPileIntoDeck,
  pickRandomBotNames,
  chooseBotDrawSource,
  chooseBotActionAfterDraw
} from '../utils/rummyEngine';

function getNextActivePlayerId(players, fromPlayerId) {
  const n = players.length;
  if (n <= 1) return null;
  const startIdx = players.findIndex(p => p.id === fromPlayerId);
  const baseIdx = startIdx === -1 ? 0 : startIdx;
  for (let offset = 1; offset <= n; offset++) {
    const cand = players[(baseIdx + offset) % n];
    if (cand && cand.status === 'active') return cand.id;
  }
  return null;
}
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
  const [isPaused, setIsPaused] = useState(false);

  const [room, setRoom] = useState(() => {
    const settings = {
      jokerMode: initialSettings?.jokerMode || 'blind',
      firstDrop: Number(initialSettings?.firstDrop ?? 20),
      middleDrop: Number(initialSettings?.middleDrop ?? 40),
      maxPoints: Number(initialSettings?.maxPoints ?? 101),
      maxPlayers: Number(initialSettings?.maxPlayers ?? 4),
      deckCount: Number(initialSettings?.deckCount ?? 2),
      botDifficulty: initialSettings?.botDifficulty || 'medium', // 'easy' | 'medium' | 'pro'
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
      hand: dealBalancedHand(shoe, 13, 1),
      groups: [[], [], [], []],
      status: 'active',
      hasUnlockedJoker: settings.jokerMode === 'open',
      turnsPlayedThisRound: 0,
      isBot: false,
      lastDrawnCardId: null,
    };
    // CRITICAL: In Blind Joker mode, NEVER pass wildJoker into autoGroupCards before the player unlocks the Joker!
    const hasDealtPure = hasAnyPureSequence(humanPlayer.hand, null);
    humanPlayer.hasUnlockedJoker = settings.jokerMode === 'open' || hasDealtPure;
    humanPlayer.groups = autoGroupCards(humanPlayer.hand, humanPlayer.hasUnlockedJoker ? wildJoker : null);

    const botNames = pickRandomBotNames(3, [playerName || 'You']);
    const botPlayers = botNames.map((bName, idx) => {
      const bHand = dealBalancedHand(shoe, 13, 1);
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

  // Bot Turn Automation (Smart Easy / Medium / Pro AI + Pause support!)
  useEffect(() => {
    if (isPaused) return;
    if (room.state !== 'playing') return;
    if (room.currentTurnPlayerId === 'player_me') return; // NEVER automate human player!

    const targetBotId = room.currentTurnPlayerId;
    const botPlayer = room.players.find(p => p.id === targetBotId && p.isBot);
    if (!botPlayer || botPlayer.status !== 'active') return;

    let isCancelled = false;
    let timer2 = null;

    // 1. Smart Bot Draw Phase (only if still in draw phase)
    const timer1 = setTimeout(() => {
      if (isCancelled) return;
      setRoom(prev => {
        if (prev.state !== 'playing' || prev.currentTurnPlayerId !== targetBotId) return prev;
        const next = { ...prev, players: prev.players.map(p => ({ ...p, hand: [...p.hand] })) };
        const activeBot = next.players.find(p => p.id === targetBotId && p.isBot);
        if (!activeBot || activeBot.status !== 'active') return prev;

        if (next.turnPhase === 'draw' && activeBot.hand.length === 13) {
          const difficulty = next.settings?.botDifficulty || 'medium';
          const topDisc = next.discardPile[next.discardPile.length - 1] || null;
          const drawSource = chooseBotDrawSource(activeBot.hand, topDisc, next.wildJoker, difficulty);

          let drawn = null;
          if (drawSource === 'discard' && next.discardPile.length > 0) {
            next.discardPile = [...next.discardPile];
            drawn = next.discardPile.pop();
            next.topDiscard = next.discardPile[next.discardPile.length - 1] || null;
          } else {
            next.deck = [...next.deck];
            if (next.deck.length === 0) {
              if (next.discardPile.length > 1) {
                const reshuffled = reshuffleDiscardPileIntoDeck(next.discardPile);
                next.deck = reshuffled.newDeck;
                next.discardPile = reshuffled.newDiscardPile;
                next.topDiscard = reshuffled.topDiscard;
              } else {
                next.deck = createShoe(next.settings?.deckCount || 2);
              }
            }
            drawn = next.deck.pop();
            // Immediately auto-replenish if deck just hit 0 so draw pile NEVER runs empty!
            if (next.deck.length === 0 && next.discardPile.length > 1) {
              const reshuffled = reshuffleDiscardPileIntoDeck(next.discardPile);
              next.deck = reshuffled.newDeck;
              next.discardPile = reshuffled.newDiscardPile;
              next.topDiscard = reshuffled.topDiscard;
            }
          }

          if (drawn) {
            activeBot.hand.push(drawn);
            activeBot.groups = autoGroupCards(activeBot.hand, next.wildJoker);
            next.turnPhase = 'discard';
            next.deckCount = next.deck.length;
          }
        }
        return next;
      });

      // 2. Smart Bot Discard or Declare Phase
      timer2 = setTimeout(() => {
        if (isCancelled) return;
        setRoom(prev => {
          if (prev.state !== 'playing' || prev.currentTurnPlayerId !== targetBotId) return prev;
          const next = { ...prev, players: prev.players.map(p => ({ ...p, hand: [...p.hand] })) };
          const activeBot = next.players.find(p => p.id === targetBotId && p.isBot);
          if (!activeBot || activeBot.status !== 'active') return prev;

          const difficulty = next.settings?.botDifficulty || 'medium';
          const decision = chooseBotActionAfterDraw(activeBot.hand, next.wildJoker, difficulty);

          if (decision.shouldDeclare && decision.discardCard) {
            // Bot WINS & Declares! Remove the 14th finish card onto discard pile and trigger show_review
            const finishIdx = activeBot.hand.findIndex(c => c.id === decision.discardCard.id);
            if (finishIdx !== -1) {
              const [finishCard] = activeBot.hand.splice(finishIdx, 1);
              next.discardPile = [...next.discardPile, finishCard];
              next.topDiscard = finishCard;
            }
            activeBot.groups = decision.bestGroups;
            activeBot.roundPoints = 0;
            next.declaredBy = activeBot.id;
            next.winner = activeBot;

            const humanP = next.players.find(p => p.id === 'player_me');
            if (!humanP || humanP.status !== 'active') {
              for (const p of next.players) {
                if (p.id !== activeBot.id && p.status === 'active') {
                  p.groups = autoGroupCards(p.hand, next.wildJoker);
                  const pEval = calculateHandScore(p.groups, next.wildJoker);
                  p.roundPoints = pEval.points;
                  p.score += pEval.points;
                }
              }
              const maxScore = (next.settings?.maxPoints && Number(next.settings.maxPoints) > 0) ? Number(next.settings.maxPoints) : 80;
              for (const p of next.players) {
                if (next.settings?.maxPoints > 0 && p.score >= maxScore) {
                  p.status = 'eliminated';
                }
              }
              next.state = 'round_ended';
              const surviving = next.players.filter(p => p.status !== 'eliminated' && (next.settings.maxPoints === 0 || p.score < maxScore));
              if (surviving.length <= 1) {
                next.state = 'match_ended';
                next.winner = surviving[0] || activeBot;
              }
              next.roundHistory = [
                ...next.roundHistory,
                {
                  round: next.roundNumber,
                  winnerId: activeBot.id,
                  winnerName: activeBot.name,
                  reason: 'Valid Show by ' + activeBot.name,
                  scores: next.players.map(p => ({
                    playerId: p.id,
                    name: p.name,
                    roundPoints: p.roundPoints,
                    totalScore: p.score,
                    status: p.status,
                  }))
                }
              ];
            } else {
              next.state = 'show_review';
              next.approvedPlayerIds = next.players
                .filter(p => p.status === 'active' && p.isBot)
                .map(p => p.id);
            }
            return next;
          }

          const discardCard = decision.discardCard || activeBot.hand[0];
          const cIdx = activeBot.hand.findIndex(c => c.id === discardCard?.id);
          if (cIdx !== -1) {
            const [disc] = activeBot.hand.splice(cIdx, 1);
            next.discardPile = [...next.discardPile, disc];
            next.topDiscard = disc;
            activeBot.turnsPlayedThisRound += 1;
            activeBot.groups = decision.bestGroups || autoGroupCards(activeBot.hand, next.wildJoker);
          }

          // Advance turn strictly clockwise to next active player
          const nextId = getNextActivePlayerId(next.players, targetBotId);
          if (nextId) {
            next.currentTurnPlayerId = nextId;
            next.turnPhase = 'draw';
          }

          return next;
        });
      }, 950);
    }, 750);

    return () => {
      isCancelled = true;
      clearTimeout(timer1);
      if (timer2) clearTimeout(timer2);
    };
  }, [room.currentTurnPlayerId, room.state, isPaused]);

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
        next.deck = [...next.deck];
        if (next.deck.length === 0) {
          if (next.discardPile.length > 1) {
            const reshuffled = reshuffleDiscardPileIntoDeck(next.discardPile);
            next.deck = reshuffled.newDeck;
            next.discardPile = reshuffled.newDiscardPile;
            next.topDiscard = reshuffled.topDiscard;
          } else {
            next.deck = createShoe(next.settings?.deckCount || 2);
          }
        }
        drawn = next.deck.pop();
        // Immediately auto-replenish from discarded cards if deck just emptied
        if (next.deck.length === 0 && next.discardPile.length > 1) {
          const reshuffled = reshuffleDiscardPileIntoDeck(next.discardPile);
          next.deck = reshuffled.newDeck;
          next.discardPile = reshuffled.newDiscardPile;
          next.topDiscard = reshuffled.topDiscard;
        }
        next.deckCount = next.deck.length;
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
          const visibleWild = (next.settings.jokerMode === 'open' || player.hasUnlockedJoker) ? next.wildJoker : null;
          const lastEval = evaluateGroup(lastGrp, visibleWild);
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

      // Advance turn strictly clockwise in full players list
      const nextId = getNextActivePlayerId(next.players, next.currentTurnPlayerId);
      if (nextId) {
        next.currentTurnPlayerId = nextId;
        next.turnPhase = 'draw';
      }

      return next;
    });
  };

  const handleDrop = () => {
    setRoom(prev => {
      if (prev.state !== 'playing') return prev;
      // Drop allowed ONLY on your own turn BEFORE drawing a card!
      if (prev.currentTurnPlayerId !== 'player_me' || prev.turnPhase !== 'draw') return prev;

      const next = { ...prev, players: prev.players.map(p => ({ ...p })) };
      const player = next.players.find(p => p.id === 'player_me');
      if (!player || player.status !== 'active') return prev;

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

        next.roundHistory = [
          ...next.roundHistory,
          {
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
          }
        ];
      } else {
        const nextId = getNextActivePlayerId(next.players, 'player_me');
        if (nextId) {
          next.currentTurnPlayerId = nextId;
          next.turnPhase = 'draw';
        }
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
        next.declaredBy = player.id;
        // All opponents in offline mode are bots -> auto-group and finalize round immediately!
        for (const p of next.players) {
          if (p.id !== player.id && p.status === 'active') {
            p.groups = autoGroupCards(p.hand, next.wildJoker);
            const pEval = calculateHandScore(p.groups, next.wildJoker);
            p.roundPoints = pEval.points;
            p.score += pEval.points;
          }
        }
        const maxScore = (next.settings?.maxPoints && Number(next.settings.maxPoints) > 0) ? Number(next.settings.maxPoints) : 80;
        for (const p of next.players) {
          if (next.settings?.maxPoints > 0 && p.score >= maxScore) {
            p.status = 'eliminated';
          }
        }
        next.state = 'round_ended';
        next.winner = player;
        const surviving = next.players.filter(p => p.status !== 'eliminated' && (next.settings.maxPoints === 0 || p.score < maxScore));
        if (surviving.length <= 1) {
          next.state = 'match_ended';
          next.winner = surviving[0] || player;
        }
        next.roundHistory = [
          ...next.roundHistory,
          {
            round: next.roundNumber,
            winnerId: player.id,
            winnerName: player.name,
            reason: 'Valid Show by ' + player.name,
            scores: next.players.map(p => ({
              playerId: p.id,
              name: p.name,
              roundPoints: p.roundPoints,
              totalScore: p.score,
              status: p.status,
            }))
          }
        ];
      } else {
        // Wrong show
        alert('Wrong Show! Penalty 80 points!');
        player.status = 'dropped';
        player.roundPoints = 80;
        player.score += 80;
        const nextId = getNextActivePlayerId(next.players, player.id);
        if (nextId) {
          next.currentTurnPlayerId = nextId;
          next.turnPhase = 'draw';
        }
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
          const nextId = getNextActivePlayerId(next.players, playerId);
          if (nextId) {
            next.currentTurnPlayerId = nextId;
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

      const existingNames = next.players.map(p => p.name);
      const resolvedName = (name && name.trim())
        ? name.trim()
        : (isBot ? pickRandomBotNames(1, existingNames)[0] : `Player ${next.players.length + 1}`);

      const newPlayer = {
        id: newId,
        name: resolvedName,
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

        // Blind Joker rule: NEVER reveal while holding 14 cards (during discard phase)!
        // Must hold exactly 13 cards (either before drawing, or AFTER discarding down to 13 cards).
        const inDiscardPhase = next.currentTurnPlayerId === 'player_me' && next.turnPhase === 'discard';
        if (next.settings.jokerMode === 'blind' && !player.hasUnlockedJoker && !inDiscardPhase) {
          if (player.hand.length === 13 && newGroups.some(g => isPureSequence(g, next.wildJoker))) {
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
          p.hand = dealBalancedHand(shoe, 13, 1);
          const hasDealtPure = hasAnyPureSequence(p.hand, null);
          p.hasUnlockedJoker = next.settings.jokerMode === 'open' || hasDealtPure;
          const visibleWild = (p.isBot || p.hasUnlockedJoker) ? next.wildJoker : null;
          p.groups = autoGroupCards(p.hand, visibleWild);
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
          wildJoker: (room.settings.jokerMode === 'open' || me.hasUnlockedJoker || me.status === 'eliminated' || room.state !== 'playing')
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
        isOffline={true}
        isPaused={isPaused}
        onTogglePause={() => setIsPaused(prev => !prev)}
        onChangeBotDifficulty={(level) => {
          setRoom(prev => ({
            ...prev,
            settings: { ...prev.settings, botDifficulty: level }
          }));
        }}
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
