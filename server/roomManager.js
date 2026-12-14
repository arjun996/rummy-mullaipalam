import { createShoe, dealBalancedHand, isCardJoker, calculateHandScore, hasAnyPureSequence, isPureSequence, evaluateGroup, autoGroupCards, reshuffleDiscardPileIntoDeck, pickRandomBotNames } from './rummyEngine.js';

// In-memory room storage. Cleared automatically when room is closed or match ends.
const rooms = new Map();

export function createRoom({ hostId, hostName, settings }) {
  const roomCode = Math.random().toString(36).substring(2, 8).toUpperCase();

  const newRoom = {
    code: roomCode,
    hostId,
    createdAt: Date.now(),
    settings: {
      jokerMode: settings?.jokerMode || 'open', // 'open' | 'blind'
      firstDrop: Number(settings?.firstDrop ?? 20),
      middleDrop: Number(settings?.middleDrop ?? 40),
      maxPoints: Number(settings?.maxPoints ?? 101), // 101, 201, or 0 (single deal)
      maxPlayers: Number(settings?.maxPlayers ?? 4),
      deckCount: Number(settings?.deckCount ?? 2), // 1, 2, 3 or 4 decks
      turnTimeout: Number(settings?.turnTimeout ?? 30), // Turn timer in seconds (default 30s)
      maxLives: Number(settings?.maxLives ?? 5), // Max lives / missed turns (default 5 lives)
      botDifficulty: settings?.botDifficulty || 'medium', // 'easy' | 'medium' | 'pro'
    },
    players: [
      {
        id: hostId,
        name: hostName || 'Player 1',
        socketId: null,
        isHost: true,
        isReady: true,
        score: 0, // Cumulative pool score
        roundPoints: 0,
        hand: [],
        groups: [[], [], [], []],
        status: 'active', // 'active' | 'dropped' | 'eliminated'
        hasUnlockedJoker: false,
        turnsPlayedThisRound: 0,
        isBot: false,
        lives: Number(settings?.maxLives ?? 5),
      }
    ],
    roundNumber: 0,
    state: 'lobby', // 'lobby' | 'playing' | 'declared' | 'round_ended' | 'match_ended'
    deck: [],
    discardPile: [],
    wildJoker: null,
    currentTurnPlayerId: null,
    turnPhase: 'draw', // 'draw' | 'discard'
    roundHistory: [], // Stores round-by-round point records
    declaredBy: null,
    declareResult: null,
    winner: null,
  };

  rooms.set(roomCode, newRoom);
  return newRoom;
}

export function getRoom(code) {
  if (!code) return null;
  return rooms.get(code.toUpperCase());
}

export function deleteRoom(code) {
  if (!code) return false;
  return rooms.delete(code.toUpperCase());
}

export function joinRoom({ roomCode, playerId, playerName, isBot = false }) {
  const room = getRoom(roomCode);
  if (!room) return { error: 'Room not found' };

  if (room.state !== 'lobby') {
    // Check if player is rejoining an active room
    const existing = room.players.find(p => p.id === playerId);
    if (existing) {
      return { room, player: existing, isRejoin: true };
    }
    return { error: 'Match already in progress' };
  }

  const existingPlayer = room.players.find(p => p.id === playerId);
  if (existingPlayer) {
    if (playerName) existingPlayer.name = playerName;
    return { room, player: existingPlayer };
  }

  if (room.players.length >= room.settings.maxPlayers) {
    return { error: 'Room is full' };
  }

  const newPlayer = {
    id: playerId,
    name: playerName || `Player ${room.players.length + 1}`,
    socketId: null,
    isHost: false,
    isReady: isBot ? true : false,
    score: 0,
    roundPoints: 0,
    hand: [],
    groups: [[], [], [], []],
    status: 'active',
    hasUnlockedJoker: false,
    turnsPlayedThisRound: 0,
    isBot,
    lives: Number(room.settings.maxLives ?? 5),
  };

  room.players.push(newPlayer);
  return { room, player: newPlayer };
}

export function updatePlayerName({ roomCode, playerId, newName }) {
  const room = getRoom(roomCode);
  if (!room) return { error: 'Room not found' };

  const player = room.players.find(p => p.id === playerId);
  if (!player) return { error: 'Player not found' };

  player.name = newName.trim().slice(0, 16) || player.name;
  return { room, player };
}

export function setPlayerReady({ roomCode, playerId, isReady }) {
  const room = getRoom(roomCode);
  if (!room) return { error: 'Room not found' };

  const player = room.players.find(p => p.id === playerId);
  if (!player) return { error: 'Player not found' };

  player.isReady = Boolean(isReady);
  return { room, player };
}

export function startRound(roomCode) {
  const room = getRoom(roomCode);
  if (!room) return { error: 'Room not found' };

  // Eligible active players (score < maxPoints if pool match)
  const maxScore = (room.settings?.maxPoints && Number(room.settings.maxPoints) > 0) ? Number(room.settings.maxPoints) : 80;
  const activePlayers = room.players.filter(p => {
    if (p.status === 'eliminated') return false;
    if (room.settings.maxPoints > 0 && p.score >= maxScore) {
      p.status = 'eliminated';
      return false;
    }
    return true;
  });

  if (activePlayers.length < 2) {
    return { error: 'Need at least 2 active players to start' };
  }

  room.roundNumber += 1;
  room.state = 'playing';
  room.declaredBy = null;
  room.declareResult = null;
  room.approvedPlayerIds = [];

  // Create and shuffle shoe with customizable deck count
  const shoe = createShoe(room.settings.deckCount || 2);

  // Draw Wild Joker card
  room.wildJoker = shoe.pop();

  // Reset player states for the round
  for (const player of room.players) {
    player.lastDrawnCardId = null;
    if (player.status !== 'eliminated') {
      player.status = 'active';
      player.roundPoints = 0;
      player.turnsPlayedThisRound = 0;
      player.lives = Number(room.settings.maxLives ?? 5);
      // Deal 13 balanced cards (applies to ANY card: strictly caps duplicate pairs to at most 2 per starting hand!)
      player.hand = dealBalancedHand(shoe, 13, 2);
      // In open mode, everyone unlocks joker right away. In blind mode, unlocked only if dealt hand has a pure sequence.
      // CRITICAL: Never pass room.wildJoker to autoGroupCards for a player who has NOT unlocked the Blind Joker yet,
      // otherwise auto-sorting with the secret wild joker would leak which rank is the Joker!
      const hasDealtPure = hasAnyPureSequence(player.hand, null);
      player.hasUnlockedJoker = room.settings.jokerMode === 'open' || hasDealtPure;
      const visibleWild = (player.isBot || player.hasUnlockedJoker) ? room.wildJoker : null;
      player.groups = autoGroupCards(player.hand, visibleWild);
    } else {
      player.hand = [];
      player.groups = [[], [], [], []];
    }
  }

  // First card of discard pile
  const topDiscard = shoe.pop();
  room.discardPile = [topDiscard];
  room.deck = shoe;

  // Decide starting player
  // Turn rotates each round
  const activeList = room.players.filter(p => p.status === 'active');
  const starterIndex = (room.roundNumber - 1) % activeList.length;
  room.currentTurnPlayerId = activeList[starterIndex].id;
  room.turnPhase = 'draw';
  room.turnStartTime = Date.now();

  return { room };
}

// Automatically shuffle all discarded cards (keeping top card) back into deck whenever deck runs out
function ensureDeckReplenished(room) {
  if (!room || room.deck.length > 0) return;
  if (room.discardPile.length > 1) {
    const reshuffled = reshuffleDiscardPileIntoDeck(room.discardPile);
    room.deck = reshuffled.newDeck;
    room.discardPile = reshuffled.newDiscardPile;
  } else {
    // Fallback fresh shoe if virtually all cards are held in hands
    room.deck = createShoe(room.settings?.deckCount || 2);
  }
}

export function playerDrawCard({ roomCode, playerId, source }) {
  const room = getRoom(roomCode);
  if (!room || room.state !== 'playing') return { error: 'Game not in playing state' };
  if (room.currentTurnPlayerId !== playerId) return { error: 'Not your turn' };
  if (room.turnPhase !== 'draw') return { error: 'Already drew a card this turn' };

  const player = room.players.find(p => p.id === playerId);
  if (!player || player.status !== 'active') return { error: 'Invalid player' };
  if (player.hand.length >= 14) return { error: 'Already holding 14 cards' };

  let drawnCard = null;

  if (source === 'discard') {
    if (room.discardPile.length === 0) return { error: 'Discard pile is empty' };
    drawnCard = room.discardPile.pop();
  } else {
    // Closed deck — auto-reshuffle discarded cards before AND immediately after drawing if deck empties!
    ensureDeckReplenished(room);
    drawnCard = room.deck.pop();
    ensureDeckReplenished(room);
  }

  player.hand.push(drawnCard);
  player.lastDrawnCardId = drawnCard.id;

  // Place newly drawn card cleanly on the far right without disrupting existing valid melds
  player.groups = (player.groups || []).filter(g => g.length > 0);
  if (player.groups.length === 0) {
    player.groups = [[drawnCard]];
  } else {
    const lastGrp = player.groups[player.groups.length - 1];
    const visibleWild = (player.isBot || room.settings.jokerMode === 'open' || player.hasUnlockedJoker) ? room.wildJoker : null;
    const lastEval = evaluateGroup(lastGrp, visibleWild);
    if (lastEval === 'invalid' && lastGrp.length < 6) {
      lastGrp.push(drawnCard);
    } else {
      player.groups.push([drawnCard]);
    }
  }

  room.turnPhase = 'discard';
  room.turnStartTime = Date.now();

  return { room, player, drawnCard };
}

export function playerDiscardCard({ roomCode, playerId, cardId }) {
  const room = getRoom(roomCode);
  if (!room || room.state !== 'playing') return { error: 'Game not in playing state' };
  if (room.currentTurnPlayerId !== playerId) return { error: 'Not your turn' };
  if (room.turnPhase !== 'discard') return { error: 'Must draw card first' };

  const player = room.players.find(p => p.id === playerId);
  if (!player || player.status !== 'active') return { error: 'Invalid player' };
  if (player.hand.length !== 14) return { error: 'Can only discard when holding 14 cards' };

  const cardIndex = player.hand.findIndex(c => c.id === cardId);
  if (cardIndex === -1) return { error: 'Card not in hand' };

  const [discardedCard] = player.hand.splice(cardIndex, 1);

  // Remove from groups as well and prune empty groups
  for (const group of player.groups) {
    const idx = group.findIndex(c => c.id === cardId);
    if (idx !== -1) {
      group.splice(idx, 1);
      break;
    }
  }
  player.groups = player.groups.filter(g => g.length > 0);

  room.discardPile.push(discardedCard);
  player.turnsPlayedThisRound += 1;
  player.lastDrawnCardId = null;

  // RULE 3: BLIND JOKER REVEAL CHECK!
  // "jocker kanikkathe kalikkunna kaliyil playerkk jocker vekkathe thanne main set ayal...
  // playerinte kayil 13 card matrame undakan padullu athayath oru card player valich appol set aai
  // total 14 card und ippol 1 set ayath kond playerin jocker ethanenn kanam elijible aai but kayil ninnum
  // oru card ozhivvakanm ennit 13 card akkiya shesham jocker aa playerkk reveal aavanm"
  let justUnlockedJoker = false;
  if (room.settings.jokerMode === 'blind' && !player.hasUnlockedJoker) {
    // Player now has exactly 13 cards in hand
    if (player.hand.length === 13) {
      const hasPure = hasAnyPureSequence(player.hand, room.wildJoker);
      if (hasPure) {
        player.hasUnlockedJoker = true;
        justUnlockedJoker = true;
      }
    }
  }

  // Advance to next active player
  advanceTurn(room);

  return { room, player, discardedCard, justUnlockedJoker };
}

// Helper: Transfer host role cleanly to a live human player if current host leaves or gets eliminated & closes
export function transferHostIfNeeded(room, excludePlayerId = null) {
  if (!room) return null;
  const currentHost = room.players.find(p => p.isHost || p.id === room.hostId);
  const needsTransfer =
    !currentHost ||
    currentHost.id === excludePlayerId ||
    currentHost.hasExited ||
    currentHost.isBot;

  if (!needsTransfer) return null;

  const candidates = room.players.filter(p => !p.isBot && !p.hasExited && p.id !== excludePlayerId);
  const nextHost =
    candidates.find(p => p.status !== 'eliminated' && p.socketId) ||
    candidates.find(p => p.status !== 'eliminated') ||
    candidates.find(p => p.socketId) ||
    candidates[0] ||
    null;

  for (const p of room.players) {
    p.isHost = false;
  }
  if (nextHost) {
    nextHost.isHost = true;
    room.hostId = nextHost.id;
    return nextHost;
  }
  room.hostId = null;
  return null;
}

// Helper: Finalize show_review once ALL active players have approved their arranged cards
function finalizeShowReviewIfComplete(room) {
  if (!room || room.state !== 'show_review') return { allApproved: false };

  const approvedSet = new Set(room.approvedPlayerIds || []);
  const activePlayers = room.players.filter(p => p.status === 'active');

  // Auto-approve bots & declarer if not already recorded
  for (const p of activePlayers) {
    if (p.id === room.declaredBy) {
      p.roundPoints = 0;
      approvedSet.add(p.id);
    } else if (p.isBot && !approvedSet.has(p.id)) {
      p.groups = autoGroupCards(p.hand, room.wildJoker);
      const pEval = calculateHandScore(p.groups, room.wildJoker);
      p.roundPoints = pEval.points;
      approvedSet.add(p.id);
    }
  }
  room.approvedPlayerIds = Array.from(approvedSet);

  const pendingPlayers = activePlayers.filter(p => !approvedSet.has(p.id));
  if (pendingPlayers.length > 0) {
    return {
      allApproved: false,
      approvedCount: activePlayers.length - pendingPlayers.length,
      totalRequired: activePlayers.length,
      pendingNames: pendingPlayers.map(p => p.name)
    };
  }

  // Everyone has approved! Apply locked roundPoints to cumulative score and end round!
  for (const p of activePlayers) {
    if (p.id !== room.declaredBy) {
      if (typeof p.roundPoints !== 'number' || Number.isNaN(p.roundPoints)) {
        const pEval = calculateHandScore(p.groups, room.wildJoker);
        p.roundPoints = pEval.points;
      }
      p.score += p.roundPoints;
    } else {
      p.roundPoints = 0;
    }
  }

  const winner = room.players.find(p => p.id === room.declaredBy);
  endRound(room, room.declaredBy, 'Valid Show by ' + (winner ? winner.name : 'Unknown'));
  return { allApproved: true, roundEnded: true, winner };
}

export function playerDropRound({ roomCode, playerId }) {
  const room = getRoom(roomCode);
  if (!room || room.state !== 'playing') return { error: 'Game not in playing state' };

  // Drop allowed ONLY on the player's own turn BEFORE drawing a card!
  if (room.currentTurnPlayerId !== playerId) {
    return { error: 'നിങ്ങളുടെ ഊഴം വരുമ്പോൾ മാത്രമേ ഡ്രോപ്പ് ചെയ്യാൻ കഴിയൂ (You can only drop on your turn)' };
  }
  if (room.turnPhase !== 'draw') {
    return { error: 'കാർഡ് എടുത്ത ശേഷം ഡ്രോപ്പ് ചെയ്യാൻ കഴിയില്ല (Cannot drop after drawing a card)' };
  }

  const player = room.players.find(p => p.id === playerId);
  if (!player || player.status !== 'active') return { error: 'Invalid player' };

  // First drop if 0 turns played, otherwise middle drop
  const isFirstDrop = player.turnsPlayedThisRound === 0;
  const dropPoints = isFirstDrop
    ? Number(room.settings.firstDrop ?? 20)
    : Number(room.settings.middleDrop ?? 40);

  player.status = 'dropped';
  player.roundPoints = dropPoints;
  player.score += dropPoints;

  const maxScore = (room.settings?.maxPoints && Number(room.settings.maxPoints) > 0) ? Number(room.settings.maxPoints) : 80;
  if (room.settings?.maxPoints > 0 && player.score >= maxScore) {
    player.status = 'eliminated';
  }

  // Check if only 1 active player remains
  const remainingActive = room.players.filter(p => p.status === 'active');
  if (remainingActive.length === 1) {
    const roundWinner = remainingActive[0];
    roundWinner.roundPoints = 0;
    endRound(room, roundWinner.id, 'All other players dropped');
    return { room, roundEnded: true, winner: roundWinner, dropPoints, isFirstDrop };
  }

  advanceTurn(room);
  return { room, player, dropPoints, isFirstDrop, turnAdvanced: true };
}

export function playerDeclareHand({ roomCode, playerId, discardCardId }) {
  const room = getRoom(roomCode);
  if (!room || room.state !== 'playing') return { error: 'Game not in playing state' };
  if (room.currentTurnPlayerId !== playerId) return { error: 'Not your turn' };
  if (room.turnPhase !== 'discard') return { error: 'Must draw card before declaring' };

  const player = room.players.find(p => p.id === playerId);
  if (!player || player.status !== 'active') return { error: 'Invalid player' };

  // The declare discard card
  let finishCard = null;
  if (discardCardId) {
    const cardIndex = player.hand.findIndex(c => c.id === discardCardId);
    if (cardIndex !== -1) {
      [finishCard] = player.hand.splice(cardIndex, 1);
      for (const group of player.groups) {
        const idx = group.findIndex(c => c.id === discardCardId);
        if (idx !== -1) {
          group.splice(idx, 1);
          break;
        }
      }
      player.groups = player.groups.filter(g => g.length > 0);
      room.discardPile.push(finishCard);
    }
  }

  // Evaluate declaring player's groups
  const evalResult = calculateHandScore(player.groups, room.wildJoker);

  if (evalResult.isValidDeclare) {
    player.roundPoints = 0;
    room.state = 'show_review';
    room.declaredBy = playerId;
    room.winner = player;
    room.approvedPlayerIds = [playerId];

    // Auto-approve bots immediately; if all active players are already approved (e.g. solo human vs bots), finalize immediately!
    const check = finalizeShowReviewIfComplete(room);
    if (check.allApproved) {
      return { room, valid: true, evalResult, winner: player, roundEnded: true };
    }
    return { room, valid: true, evalResult, winner: player, showReview: true };
  } else {
    // Invalid Declaration / Wrong Show: penalty of 80 points!
    player.status = 'dropped';
    player.roundPoints = 80;
    player.score += 80;

    const maxScore = (room.settings?.maxPoints && Number(room.settings.maxPoints) > 0) ? Number(room.settings.maxPoints) : 80;
    if (room.settings?.maxPoints > 0 && player.score >= maxScore) {
      player.status = 'eliminated';
    }

    const remainingActive = room.players.filter(p => p.status === 'active');
    if (remainingActive.length === 1) {
      const winner = remainingActive[0];
      winner.roundPoints = 0;
      endRound(room, winner.id, 'Wrong Show by opponent');
      return { room, valid: false, wrongShow: true, roundEnded: true, winner };
    }

    advanceTurn(room);
    return { room, valid: false, wrongShow: true, penalty: 80 };
  }
}

// Walk strictly clockwise in the FULL room.players list from currentTurnPlayerId
// so dropping/timing-out/leaving NEVER skips the immediate next active player!
function advanceTurn(room) {
  const n = room.players.length;
  if (n <= 1) return;

  const startIdx = room.players.findIndex(p => p.id === room.currentTurnPlayerId);
  const baseIdx = startIdx === -1 ? 0 : startIdx;

  for (let offset = 1; offset <= n; offset++) {
    const candidate = room.players[(baseIdx + offset) % n];
    if (candidate && candidate.status === 'active') {
      room.currentTurnPlayerId = candidate.id;
      room.turnPhase = 'draw';
      room.turnStartTime = Date.now();
      return;
    }
  }
}

export function handlePlayerTurnTimeout(roomCode) {
  const room = getRoom(roomCode);
  if (!room || room.state !== 'playing') return null;

  const player = room.players.find(p => p.id === room.currentTurnPlayerId);
  if (!player || player.status !== 'active') return null;

  // Deduct 1 life
  player.lives = Math.max(0, (player.lives ?? (room.settings?.maxLives || 5)) - 1);
  const livesLeft = player.lives;

  if (livesLeft <= 0) {
    // 0 lives left: Auto-Drop the player!
    const dropPoints = player.turnsPlayedThisRound === 0
      ? room.settings.firstDrop
      : room.settings.middleDrop;

    player.status = 'dropped';
    player.roundPoints = dropPoints;
    player.score += dropPoints;

    const maxScore = (room.settings?.maxPoints && Number(room.settings.maxPoints) > 0) ? Number(room.settings.maxPoints) : 80;
    if (room.settings?.maxPoints > 0 && player.score >= maxScore) {
      player.status = 'eliminated';
    }

    // Check if only 1 active player remains
    const remainingActive = room.players.filter(p => p.status === 'active');
    if (remainingActive.length === 1) {
      const roundWinner = remainingActive[0];
      roundWinner.roundPoints = 0;
      endRound(room, roundWinner.id, 'All other players dropped/timed out');
      return {
        room,
        player,
        action: 'dropped',
        livesLeft: 0,
        roundEnded: true,
        winner: roundWinner
      };
    }

    advanceTurn(room);
    return {
      room,
      player,
      action: 'dropped',
      livesLeft: 0,
      dropPoints
    };
  } else {
    // Lives left > 0: Auto-play this turn!
    // 1. If still in draw phase, auto-draw a card from the closed deck
    let drawnCard = null;
    if (room.turnPhase === 'draw') {
      ensureDeckReplenished(room);
      drawnCard = room.deck.pop();
      ensureDeckReplenished(room);
      player.hand.push(drawnCard);

      // Add to player groups safely on the right
      player.groups = (player.groups || []).filter(g => g.length > 0);
      if (player.groups.length === 0) {
        player.groups = [[drawnCard]];
      } else {
        player.groups[player.groups.length - 1].push(drawnCard);
      }
      room.turnPhase = 'discard';
    }

    // 2. Discard a card (when hand has 14 cards)
    let discardedCard = null;
    if (player.hand.length === 14) {
      let discardTarget = drawnCard;
      if (!discardTarget || discardTarget.rank === room.wildJoker?.rank || discardTarget.isPrintedJoker) {
        let maxVal = -1;
        for (const c of player.hand) {
          if (c.rank !== room.wildJoker?.rank && !c.isPrintedJoker) {
            const val = c.rank === 'A' || c.rank === 'K' || c.rank === 'Q' || c.rank === 'J' ? 10 : parseInt(c.rank) || 5;
            if (val > maxVal) {
              maxVal = val;
              discardTarget = c;
            }
          }
        }
      }
      if (!discardTarget) discardTarget = player.hand[0];

      const cIdx = player.hand.findIndex(c => c.id === discardTarget.id);
      if (cIdx !== -1) {
        [discardedCard] = player.hand.splice(cIdx, 1);
        for (const group of player.groups) {
          const gIdx = group.findIndex(c => c.id === discardTarget.id);
          if (gIdx !== -1) {
            group.splice(gIdx, 1);
            break;
          }
        }
        player.groups = player.groups.filter(g => g.length > 0);
      }
      room.discardPile.push(discardedCard);
      player.turnsPlayedThisRound += 1;

      if (room.settings.jokerMode === 'blind' && !player.hasUnlockedJoker && player.hand.length === 13) {
        if (hasAnyPureSequence(player.hand, room.wildJoker)) {
          player.hasUnlockedJoker = true;
        }
      }
    }

    advanceTurn(room);
    return {
      room,
      player,
      action: 'auto_discard',
      livesLeft,
      discardedCard
    };
  }
}

function endRound(room, winnerId, reason) {
  room.state = 'round_ended';
  room.declaredBy = winnerId;
  const winner = room.players.find(p => p.id === winnerId);

  // Record round history
  const roundRecord = {
    round: room.roundNumber,
    winnerId,
    winnerName: winner ? winner.name : 'Unknown',
    reason,
    scores: room.players.map(p => ({
      playerId: p.id,
      name: p.name,
      roundPoints: p.roundPoints,
      totalScore: p.score,
      status: p.status,
    }))
  };
  room.roundHistory.push(roundRecord);

  // Check for Match Winner
  if (room.settings.maxPoints === 0) {
    // Single Deal match ends after 1 round
    room.state = 'match_ended';
    room.winner = winner;
    return;
  }

  // Check pool elimination
  const maxScore = (room.settings?.maxPoints && Number(room.settings.maxPoints) > 0) ? Number(room.settings.maxPoints) : 80;
  for (const p of room.players) {
    if (p.score >= maxScore) {
      p.status = 'eliminated';
    }
  }

  const survivingPlayers = room.players.filter(p => p.status !== 'eliminated' && p.score < maxScore);
  if (survivingPlayers.length <= 1) {
    room.state = 'match_ended';
    room.winner = survivingPlayers[0] || winner;
  } else {
    // If the current host just got eliminated, promote a surviving live human player to host so Next Round can continue!
    const currentHost = room.players.find(p => p.isHost || p.id === room.hostId);
    if (currentHost && currentHost.status === 'eliminated') {
      transferHostIfNeeded(room, currentHost.id);
    }
  }
}

// Update player grouping slots (Server-authoritative: NEVER lose a newly drawn card or resurrect a discarded card!)
export function updatePlayerGroups({ roomCode, playerId, groups }) {
  const room = getRoom(roomCode);
  if (!room) return { error: 'Room not found' };

  const player = room.players.find(p => p.id === playerId);
  if (!player) return { error: 'Player not found' };

  if (!Array.isArray(groups)) return { error: 'Invalid groups' };

  // Build authoritative map of cards actually in player's hand on the server
  const handById = new Map();
  for (const card of player.hand) {
    handById.set(card.id, card);
  }

  const seenIds = new Set();
  const sanitizedGroups = [];

  for (const g of groups) {
    if (!Array.isArray(g)) continue;
    const validCards = [];
    for (const c of g) {
      if (c && c.id && handById.has(c.id) && !seenIds.has(c.id)) {
        validCards.push(handById.get(c.id));
        seenIds.add(c.id);
      }
    }
    if (validCards.length > 0) {
      sanitizedGroups.push(validCards);
    }
  }

  // If server hand has any card missing from client's stale groups (e.g. race with draw_card), preserve it!
  const missingCards = [];
  for (const card of player.hand) {
    if (!seenIds.has(card.id)) {
      missingCards.push(card);
    }
  }
  if (missingCards.length > 0) {
    sanitizedGroups.push(missingCards);
  }

  player.groups = sanitizedGroups;
  player.hand = sanitizedGroups.flat();

  // Check if player arranged a pure sequence while holding strictly 13 cards (NEVER during 14-card discard phase!)
  let justUnlockedJoker = false;
  const inDiscardPhase = room.currentTurnPlayerId === playerId && room.turnPhase === 'discard';
  if (room.settings.jokerMode === 'blind' && !player.hasUnlockedJoker && !inDiscardPhase) {
    if (player.hand.length === 13 && sanitizedGroups.some(g => isPureSequence(g, room.wildJoker))) {
      player.hasUnlockedJoker = true;
      justUnlockedJoker = true;
    }
  }

  return { room, player, justUnlockedJoker };
}

// Per-player Show Approval: Each active player arranges their cards and approves individually.
// Round ends and scoreboard reveals ONLY once ALL active players have approved!
export function playerApproveShow({ roomCode, playerId }) {
  const room = getRoom(roomCode);
  if (!room || room.state !== 'show_review') return { error: 'Not in show review state' };

  const player = room.players.find(p => p.id === playerId);
  if (!player) return { error: 'Player not found' };

  if (!Array.isArray(room.approvedPlayerIds)) {
    room.approvedPlayerIds = [room.declaredBy].filter(Boolean);
  }

  // Calculate and lock this player's points based on their arranged groups
  if (player.status === 'active' && player.id !== room.declaredBy && !room.approvedPlayerIds.includes(playerId)) {
    const pEval = calculateHandScore(player.groups, room.wildJoker);
    player.roundPoints = pEval.points;
    room.approvedPlayerIds.push(playerId);
  }

  const result = finalizeShowReviewIfComplete(room);
  return { room, ...result };
}

// Clean Exit from Room (Works for active, dropped, OUT/eliminated, lobby players, AND migrates host cleanly!)
export function playerExitRoom({ roomCode, playerId, option = 'remove' }) {
  const room = getRoom(roomCode);
  if (!room) return { error: 'Room not found' };

  const player = room.players.find(p => p.id === playerId);
  if (!player) return { error: 'Player not found' };

  // Detach socket immediately so exiting player NEVER gets pulled back into the game
  player.socketId = null;

  if (room.state === 'lobby') {
    room.players = room.players.filter(p => p.id !== playerId);
    const remainingHumans = room.players.filter(p => !p.isBot && !p.hasExited);
    if (remainingHumans.length === 0) {
      deleteRoom(room.code);
      return { roomDeleted: true };
    }
    const newHost = transferHostIfNeeded(room, playerId);
    return { room, newHost };
  }

  if (option === 'auto' && player.status === 'active') {
    player.isBot = true;
    player.name = player.name + ' (Bot)';
    player.hasExited = true;
  } else {
    player.hasExited = true;
    if (player.status === 'active') {
      const maxScore = (room.settings?.maxPoints && Number(room.settings.maxPoints) > 0) ? Number(room.settings.maxPoints) : 80;
      player.score = maxScore;
      player.roundPoints = maxScore;
      player.status = 'eliminated';
      if (room.currentTurnPlayerId === playerId && room.state === 'playing') {
        advanceTurn(room);
      }
    }
  }

  // Migrate host to a live human player if the host exited!
  const newHost = transferHostIfNeeded(room, playerId);

  // If zero human players remain in the room, delete it cleanly
  const remainingHumans = room.players.filter(p => !p.isBot && !p.hasExited);
  if (remainingHumans.length === 0) {
    deleteRoom(room.code);
    return { roomDeleted: true };
  }

  // If in show_review, re-check if all remaining active players have approved
  if (room.state === 'show_review') {
    const check = finalizeShowReviewIfComplete(room);
    return { room, player, newHost, ...check };
  }

  if (room.state === 'playing') {
    const remainingActive = room.players.filter(p => p.status === 'active');
    if (remainingActive.length <= 1) {
      const winner = remainingActive[0];
      if (winner) winner.roundPoints = 0;
      endRound(room, winner?.id, 'All other players left');
      return { room, player, newHost, roundEnded: true, winner };
    }
  }

  return { room, player, newHost };
}

// Legacy alias kept for compatibility
export function playerLeaveOption({ roomCode, playerId, option }) {
  return playerExitRoom({ roomCode, playerId, option });
}

// User requirement: Mid-game player addition with custom or current max score
export function addMidGamePlayer({ roomCode, name, isBot = false, initialScore = 0 }) {
  const room = getRoom(roomCode);
  if (!room) return { error: 'Room not found' };

  const newId = `player_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const existingNames = room.players.map(p => p.name);
  const resolvedName = (name && name.trim())
    ? name.trim()
    : (isBot ? pickRandomBotNames(1, existingNames)[0] : `Player ${room.players.length + 1}`);
  const newPlayer = {
    id: newId,
    name: resolvedName,
    socketId: null,
    isHost: false,
    isReady: true,
    score: Number(initialScore) || 0,
    roundPoints: 0,
    hand: [],
    groups: [[], [], [], []],
    status: 'active',
    hasUnlockedJoker: room.settings.jokerMode === 'open',
    turnsPlayedThisRound: 0,
    isBot: Boolean(isBot),
    lives: Number(room.settings.maxLives ?? 5),
  };

  room.players.push(newPlayer);
  return { room, newPlayer };
}
