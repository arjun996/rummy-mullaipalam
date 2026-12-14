import {
  createKazhuthaDeck,
  sortKazhuthaHand,
  getPlayableKazhuthaCards,
  findHighestLeadSuitPlay
} from './kazhuthaEngine.js';
import { pickRandomBotNames } from './rummyEngine.js';

const kazhuthaRooms = new Map();

export function getKazhuthaRoom(code) {
  if (!code) return null;
  return kazhuthaRooms.get(code.toUpperCase()) || null;
}

export function deleteKazhuthaRoom(code) {
  if (!code) return false;
  return kazhuthaRooms.delete(code.toUpperCase());
}

export function createKazhuthaRoom({ hostId, hostName, settings }) {
  const roomCode = Math.random().toString(36).substring(2, 8).toUpperCase();

  const room = {
    code: roomCode,
    gameType: 'kazhutha',
    hostId,
    createdAt: Date.now(),
    settings: {
      maxPlayers: Number(settings?.maxPlayers ?? 4),
      turnTimeout: Number(settings?.turnTimeout ?? 25),
      botDifficulty: settings?.botDifficulty || 'medium',
      deckCount: Number(settings?.deckCount ?? 1),
    },
    players: [
      {
        id: hostId,
        name: hostName || 'Player 1',
        socketId: null,
        isHost: true,
        isReady: true,
        hand: [],
        status: 'active', // 'active' | 'escaped'
        escapeRank: null,
        kazhuthaCount: 0,
        isBot: false,
        hasExited: false,
      }
    ],
    roundNumber: 0,
    state: 'lobby', // 'lobby' | 'playing' | 'round_ended'
    trick: [], // [{ playerId, playerName, card }]
    trickStarterIds: [], // active player ids participating in current trick
    leadSuit: null,
    isFirstTrickOfRound: true,
    currentTurnPlayerId: null,
    turnStartTime: Date.now(),
    discardedCount: 0,
    discardedCards: [],
    knownVoids: {},
    lastEventBanner: null, // { type: 'vettu' | 'cleared' | 'escaped', text }
    pendingTrickResolution: null,
    kazhuthaPlayerId: null,
    kazhuthaPlayerName: null,
    roundHistory: []
  };

  kazhuthaRooms.set(roomCode, room);
  return room;
}

export function joinKazhuthaRoom({ roomCode, playerId, playerName, isBot = false }) {
  const room = getKazhuthaRoom(roomCode);
  if (!room) return { error: 'Room not found' };

  const existing = room.players.find(p => p.id === playerId);
  if (existing) {
    if (playerName && !isBot) existing.name = playerName;
    existing.hasExited = false;
    return { room, player: existing, isRejoin: true };
  }

  if (room.state !== 'lobby') {
    return { error: 'Match already in progress' };
  }

  if (room.players.length >= room.settings.maxPlayers) {
    return { error: 'Room is full' };
  }

  const newPlayer = {
    id: playerId,
    name: playerName || `Player ${room.players.length + 1}`,
    socketId: null,
    isHost: false,
    isReady: Boolean(isBot),
    hand: [],
    status: 'active',
    escapeRank: null,
    kazhuthaCount: 0,
    isBot: Boolean(isBot),
    hasExited: false,
  };

  room.players.push(newPlayer);
  return { room, player: newPlayer };
}

export function transferKazhuthaHostIfNeeded(room, excludePlayerId = null) {
  if (!room) return null;
  const currentHost = room.players.find(p => p.isHost || p.id === room.hostId);
  const needsTransfer = !currentHost || currentHost.id === excludePlayerId || currentHost.hasExited || currentHost.isBot;
  if (!needsTransfer) return null;

  const candidates = room.players.filter(p => !p.isBot && !p.hasExited && p.id !== excludePlayerId);
  const nextHost = candidates.find(p => p.socketId) || candidates[0] || null;
  for (const p of room.players) p.isHost = false;
  if (nextHost) {
    nextHost.isHost = true;
    room.hostId = nextHost.id;
    return nextHost;
  }
  room.hostId = null;
  return null;
}

export function startKazhuthaRound(roomCode) {
  const room = getKazhuthaRoom(roomCode);
  if (!room) return { error: 'Room not found' };

  const participants = room.players.filter(p => !p.hasExited);
  if (participants.length < 2) {
    return { error: 'Need at least 2 players to start Kazhutha Kali' };
  }

  room.roundNumber += 1;
  room.state = 'playing';
  room.trick = [];
  room.leadSuit = null;
  room.isFirstTrickOfRound = true;
  room.discardedCount = 0;
  room.discardedCards = [];
  room.knownVoids = {};
  room.lastEventBanner = null;
  room.pendingTrickResolution = null;
  room.kazhuthaPlayerId = null;
  room.kazhuthaPlayerName = null;

  // Use 1 deck for up to 6 players, 2 decks for 7+
  const deckCount = participants.length >= 7 ? 2 : (room.settings.deckCount || 1);
  const deck = createKazhuthaDeck(deckCount);

  for (const p of room.players) {
    p.hand = [];
    p.escapeRank = null;
    p.status = p.hasExited ? 'escaped' : 'active';
  }

  // Deal all cards evenly clockwise
  let idx = 0;
  while (deck.length > 0) {
    participants[idx % participants.length].hand.push(deck.pop());
    idx++;
  }

  for (const p of participants) {
    p.hand = sortKazhuthaHand(p.hand);
  }

  // Find Ace of Spades holder to lead first trick!
  const aceOwner = participants.find(p => p.hand.some(c => c.suit === 'S' && c.rank === 'A')) || participants[0];
  room.currentTurnPlayerId = aceOwner.id;
  room.trickStarterIds = participants.map(p => p.id);
  room.turnStartTime = Date.now();

  return { room };
}

function getNextActiveClockwise(room, fromPlayerId, excludeIds = new Set()) {
  const n = room.players.length;
  const startIdx = room.players.findIndex(p => p.id === fromPlayerId);
  if (startIdx === -1) return null;

  for (let offset = 1; offset <= n; offset++) {
    const candidate = room.players[(startIdx + offset) % n];
    if (candidate.status === 'active' && candidate.hand.length > 0 && !excludeIds.has(candidate.id)) {
      return candidate;
    }
  }
  return null;
}

export function playKazhuthaCard({ roomCode, playerId, cardId }) {
  const room = getKazhuthaRoom(roomCode);
  if (!room || room.state !== 'playing') return { error: 'Game not in playing state' };
  if (room.pendingTrickResolution) return { error: 'Resolving current trick...' };
  if (room.currentTurnPlayerId !== playerId) return { error: 'Not your turn' };

  const player = room.players.find(p => p.id === playerId);
  if (!player || player.status !== 'active') return { error: 'Player is not active' };

  const playable = getPlayableKazhuthaCards(player.hand, room.leadSuit, room.isFirstTrickOfRound);
  const chosenCard = playable.find(c => c.id === cardId);
  if (!chosenCard) {
    return { error: 'ഈ കാർഡ് ഇടാൻ കഴിയില്ല! ഒരേ സ്യൂട്ട് (Lead Suit) ഉണ്ടെങ്കിൽ അത് തന്നെ ഇടണം.' };
  }

  // Remove card from hand & place on trick table
  player.hand = player.hand.filter(c => c.id !== cardId);

  const isFirstInTrick = room.trick.length === 0;
  if (isFirstInTrick) {
    room.leadSuit = chosenCard.suit;
    room.trickStarterIds = room.players
      .filter(p => p.status === 'active' && (p.hand.length > 0 || p.id === playerId))
      .map(p => p.id);
  }

  room.trick.push({
    playerId: player.id,
    playerName: player.name,
    card: chosenCard
  });

  // Check if this play is a VETTU (Cut off-suit)!
  if (!isFirstInTrick && chosenCard.suit !== room.leadSuit) {
    // Record publicly observed void: cutter has 0 cards of leadSuit
    if (!room.knownVoids) room.knownVoids = {};
    if (!room.knownVoids[player.id]) room.knownVoids[player.id] = [];
    if (!room.knownVoids[player.id].includes(room.leadSuit)) {
      room.knownVoids[player.id].push(room.leadSuit);
    }

    const victimPlay = findHighestLeadSuitPlay(room.trick, room.leadSuit);
    const victimId = victimPlay ? victimPlay.playerId : room.trick[0].playerId;
    const victimName = victimPlay ? victimPlay.playerName : room.trick[0].playerName;

    room.lastEventBanner = {
      type: 'vettu',
      text: `💥 വെട്ട്! ${player.name} വെട്ടി — ${victimName} ${room.trick.length} കാർഡുകൾ എടുക്കണം!`
    };
    room.pendingTrickResolution = {
      type: 'vettu',
      victimId,
      victimName,
      cutterId: player.id,
      cutterName: player.name
    };
    return { room, needsTrickResolution: true, resolutionType: 'vettu' };
  }

  // Check if ALL expected players in this trick have now played!
  const playedIds = new Set(room.trick.map(t => t.playerId));
  const nextPlayer = getNextActiveClockwise(room, playerId, playedIds);

  if (!nextPlayer || playedIds.size >= room.trickStarterIds.length) {
    // Everyone followed suit -> Trick cleared (തള്ളി)! Highest lead-suit card leads next!
    const highestPlay = findHighestLeadSuitPlay(room.trick, room.leadSuit);
    const nextLeaderId = highestPlay ? highestPlay.playerId : playerId;
    const nextLeaderName = highestPlay ? highestPlay.playerName : player.name;

    room.lastEventBanner = {
      type: 'cleared',
      text: `✅ തള്ളി! അടുത്ത കാർഡ്: ${nextLeaderName}`
    };
    room.pendingTrickResolution = {
      type: 'cleared',
      nextLeaderId,
      nextLeaderName
    };
    return { room, needsTrickResolution: true, resolutionType: 'cleared' };
  }

  // Advance to next clockwise player in this trick
  room.currentTurnPlayerId = nextPlayer.id;
  room.turnStartTime = Date.now();
  return { room, needsTrickResolution: false };
}

export function resolveKazhuthaTrick(roomCode) {
  const room = getKazhuthaRoom(roomCode);
  if (!room || !room.pendingTrickResolution) return { room };

  const res = room.pendingTrickResolution;
  room.pendingTrickResolution = null;
  room.isFirstTrickOfRound = false;

  let preferredLeaderId = null;

  if (res.type === 'vettu') {
    // Victim picks up ALL cards from the trick!
    const victim = room.players.find(p => p.id === res.victimId);
    if (victim) {
      const pickedCards = room.trick.map(t => t.card);
      victim.hand = sortKazhuthaHand([...victim.hand, ...pickedCards]);
      victim.status = 'active';
      victim.escapeRank = null;
      preferredLeaderId = victim.id;
      // Victim now holds suits from the picked-up trick -> clear those from victim's knownVoids
      if (room.knownVoids && room.knownVoids[victim.id]) {
        const pickedSuits = new Set(pickedCards.map(c => c.suit));
        room.knownVoids[victim.id] = room.knownVoids[victim.id].filter(s => !pickedSuits.has(s));
      }
    }
  } else {
    // Cleared! All trick cards leave the round permanently
    room.discardedCount += room.trick.length;
    if (!room.discardedCards) room.discardedCards = [];
    room.discardedCards.push(...room.trick.map(t => t.card));
    preferredLeaderId = res.nextLeaderId;
  }

  room.trick = [];
  room.leadSuit = null;

  // Mark any players with 0 cards as ESCAPED (രക്ഷപ്പെട്ടു!)
  let escapedCount = room.players.filter(p => p.status === 'escaped' && !p.hasExited).length;
  for (const p of room.players) {
    if (p.status === 'active' && p.hand.length === 0) {
      p.status = 'escaped';
      escapedCount += 1;
      p.escapeRank = escapedCount;
    }
  }

  // Check if ONLY 1 active player remains -> KAZHUTHA (DONKEY)!
  const stillPlaying = room.players.filter(p => p.status === 'active' && p.hand.length > 0);
  if (stillPlaying.length <= 1) {
    const loser = stillPlaying[0] || null;
    room.state = 'round_ended';
    room.currentTurnPlayerId = null;
    if (loser) {
      loser.kazhuthaCount = (loser.kazhuthaCount || 0) + 1;
      room.kazhuthaPlayerId = loser.id;
      room.kazhuthaPlayerName = loser.name;
    }
    room.roundHistory.push({
      round: room.roundNumber,
      kazhuthaId: loser?.id || null,
      kazhuthaName: loser?.name || 'None'
    });
    return { room, roundEnded: true, loser };
  }

  // Pick next leader: preferredLeader if still active with cards, else next clockwise active player!
  const preferred = room.players.find(p => p.id === preferredLeaderId && p.status === 'active' && p.hand.length > 0);
  const nextLeader = preferred || getNextActiveClockwise(room, preferredLeaderId || stillPlaying[0].id) || stillPlaying[0];

  room.currentTurnPlayerId = nextLeader.id;
  room.trickStarterIds = stillPlaying.map(p => p.id);
  room.turnStartTime = Date.now();

  return { room, roundEnded: false };
}

export function exitKazhuthaRoom({ roomCode, playerId }) {
  const room = getKazhuthaRoom(roomCode);
  if (!room) return { error: 'Room not found' };

  const player = room.players.find(p => p.id === playerId);
  if (!player) return { error: 'Player not found' };

  player.socketId = null;

  if (room.state === 'lobby') {
    room.players = room.players.filter(p => p.id !== playerId);
    const remainingHumans = room.players.filter(p => !p.isBot && !p.hasExited);
    if (remainingHumans.length === 0) {
      deleteKazhuthaRoom(room.code);
      return { roomDeleted: true };
    }
    const newHost = transferKazhuthaHostIfNeeded(room, playerId);
    return { room, newHost };
  }

  // Mid-game exit: if player still has cards, convert them to an AI Bot so the cards stay in the 52-card deck!
  player.hasExited = true;
  if (player.status === 'active' && player.hand.length > 0) {
    player.isBot = true;
    player.name = `${player.name} (Bot)`;
  }

  const newHost = transferKazhuthaHostIfNeeded(room, playerId);

  const remainingHumans = room.players.filter(p => !p.isBot && !p.hasExited);
  if (remainingHumans.length === 0) {
    deleteKazhuthaRoom(room.code);
    return { roomDeleted: true };
  }

  return { room, newHost };
}

export function addBotToKazhuthaRoom(roomCode) {
  const room = getKazhuthaRoom(roomCode);
  if (!room || room.state !== 'lobby' || room.players.length >= room.settings.maxPlayers) {
    return { error: 'Cannot add bot' };
  }
  const existingNames = room.players.map(p => p.name);
  const [botName] = pickRandomBotNames(1, existingNames);
  const botId = `kz_bot_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  return joinKazhuthaRoom({ roomCode: room.code, playerId: botId, playerName: botName, isBot: true });
}
