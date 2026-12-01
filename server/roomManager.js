import { createShoe, isCardJoker, calculateHandScore, hasAnyPureSequence, isPureSequence, evaluateGroup, autoGroupCards, reshuffleDiscardPileIntoDeck, pickRandomBotNames } from './rummyEngine.js';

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
      // Deal 13 cards to each active player
      player.hand = shoe.splice(0, 13);
      player.groups = autoGroupCards(player.hand, room.wildJoker);
      // In open mode, everyone unlocks joker right away. In blind mode, unlocked immediately if dealt hand has a pure sequence.
      player.hasUnlockedJoker = room.settings.jokerMode === 'open' || player.groups.some(g => isPureSequence(g, room.wildJoker));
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
    // Closed deck
    if (room.deck.length === 0) {
      // Reshuffle discard pile except top card
      if (room.discardPile.length <= 1) {
        // Fallback: create fresh deck if shoe completely exhausted
        const extraShoe = createShoe(room.settings?.deckCount || 2);
        room.deck = extraShoe;
      } else {
        const top = room.discardPile.pop();
        room.deck = [...room.discardPile];
        // Fisher-yates
        for (let i = room.deck.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [room.deck[i], room.deck[j]] = [room.deck[j], room.deck[i]];
        }
        room.discardPile = [top];
      }
    }
    drawnCard = room.deck.pop();
  }

  player.hand.push(drawnCard);
  player.lastDrawnCardId = drawnCard.id;

  // Place newly drawn card cleanly on the far right without disrupting existing valid melds
  player.groups = (player.groups || []).filter(g => g.length > 0);
  if (player.groups.length === 0) {
    player.groups = [[drawnCard]];
  } else {
    const lastGrp = player.groups[player.groups.length - 1];
    const lastEval = evaluateGroup(lastGrp, room.wildJoker);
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

export function playerDropRound({ roomCode, playerId }) {
  const room = getRoom(roomCode);
  if (!room || room.state !== 'playing') return { error: 'Game not in playing state' };
  if (room.currentTurnPlayerId !== playerId) return { error: 'Can only drop on your turn' };
  if (room.turnPhase !== 'draw') return { error: 'Cannot drop after drawing card' };

  const player = room.players.find(p => p.id === playerId);
  if (!player || player.status !== 'active') return { error: 'Invalid player' };

  // Calculate drop points: First drop if 0 turns played, otherwise middle drop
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
    // The only remaining active player wins the round
    const roundWinner = remainingActive[0];
    roundWinner.roundPoints = 0;
    endRound(room, roundWinner.id, 'All other players dropped');
    return { room, roundEnded: true, winner: roundWinner };
  }

  advanceTurn(room);
  return { room, player, dropPoints };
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
      // Remove from groups
      for (const group of player.groups) {
        const idx = group.findIndex(c => c.id === discardCardId);
        if (idx !== -1) {
          group.splice(idx, 1);
          break;
        }
      }
      room.discardPile.push(finishCard);
    }
  }

  // Evaluate declaring player's groups
  const evalResult = calculateHandScore(player.groups, room.wildJoker);

  if (evalResult.isValidDeclare) {
    // Valid Declaration! Move to show_review phase so other players can rearrange hand to reduce points!
    player.roundPoints = 0;
    room.state = 'show_review';
    room.declaredBy = playerId;
    room.winner = player;
    return { room, valid: true, evalResult, winner: player, showReview: true };
  } else {
    // Invalid Declaration / Wrong Show: penalty of 80 points!
    player.status = 'dropped';
    player.roundPoints = 80;
    player.score += 80;

    // Check if only 1 active player remains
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

function advanceTurn(room) {
  const activePlayers = room.players.filter(p => p.status === 'active');
  if (activePlayers.length <= 1) return;

  let currentIndex = activePlayers.findIndex(p => p.id === room.currentTurnPlayerId);
  if (currentIndex === -1) currentIndex = 0;

  const nextIndex = (currentIndex + 1) % activePlayers.length;
  room.currentTurnPlayerId = activePlayers[nextIndex].id;
  room.turnPhase = 'draw';
  room.turnStartTime = Date.now();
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
      if (room.deck.length === 0) {
        if (room.discardPile.length <= 1) {
          const extraShoe = createShoe(room.settings?.deckCount || 2);
          room.deck = extraShoe;
        } else {
          const top = room.discardPile.pop();
          room.deck = [...room.discardPile];
          for (let i = room.deck.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [room.deck[i], room.deck[j]] = [room.deck[j], room.deck[i]];
          }
          room.discardPile = [top];
        }
      }
      drawnCard = room.deck.pop();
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

  // Check if player arranged a pure sequence before their turn (13 cards -> unlock blind joker)
  let justUnlockedJoker = false;
  if (room.settings.jokerMode === 'blind' && !player.hasUnlockedJoker) {
    if (player.hand.length === 13 && sanitizedGroups.some(g => isPureSequence(g, room.wildJoker))) {
      player.hasUnlockedJoker = true;
      justUnlockedJoker = true;
    }
  }

  return { room, player, justUnlockedJoker };
}

// User requirement: Review & Approve Show before calculating scores and ending round
export function playerApproveShow({ roomCode, playerId }) {
  const room = getRoom(roomCode);
  if (!room || room.state !== 'show_review') return { error: 'Not in show review state' };

  // Calculate final points for all active players based on their arranged groups
  for (const p of room.players) {
    if (p.id !== room.declaredBy && p.status === 'active') {
      if (p.isBot) {
        p.groups = autoGroupCards(p.hand, room.wildJoker);
      }
      const pEval = calculateHandScore(p.groups, room.wildJoker);
      p.roundPoints = pEval.points;
      p.score += pEval.points;
    } else if (p.id === room.declaredBy) {
      p.roundPoints = 0;
    }
  }

  const winner = room.players.find(p => p.id === room.declaredBy);
  endRound(room, room.declaredBy, 'Valid Show by ' + (winner ? winner.name : 'Unknown'));
  return { room, roundEnded: true, winner };
}

// User requirement: Player leave option (auto-play by bot vs complete elimination)
export function playerLeaveOption({ roomCode, playerId, option }) {
  const room = getRoom(roomCode);
  if (!room) return { error: 'Room not found' };

  const player = room.players.find(p => p.id === playerId);
  if (!player) return { error: 'Player not found' };

  if (option === 'auto') {
    player.isBot = true;
    player.name = player.name + ' (Bot)';
  } else {
    // User requirement: When a player quits/leaves completely, assign MAX points
    const maxScore = (room.settings?.maxPoints && Number(room.settings.maxPoints) > 0) ? Number(room.settings.maxPoints) : 80;
    player.score = maxScore;
    player.roundPoints = maxScore;
    player.status = 'eliminated';
    if (room.currentTurnPlayerId === playerId && room.state === 'playing') {
      advanceTurn(room);
    }
  }

  const remainingActive = room.players.filter(p => p.status === 'active');
  if (remainingActive.length <= 1) {
    const winner = remainingActive[0];
    if (winner) winner.roundPoints = 0;
    endRound(room, winner?.id, 'All other players left');
    return { room, player, roundEnded: true, winner };
  }

  return { room, player };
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
