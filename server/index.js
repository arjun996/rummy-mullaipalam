import express from 'express';
import http from 'http';
import fs from 'fs';
import crypto from 'crypto';
import { Server } from 'socket.io';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  createRoom,
  getRoom,
  deleteRoom,
  joinRoom,
  updatePlayerName,
  setPlayerReady,
  startRound,
  playerDrawCard,
  playerDiscardCard,
  playerDropRound,
  playerDeclareHand,
  updatePlayerGroups,
  playerApproveShow,
  playerLeaveOption,
  playerExitRoom,
  addMidGamePlayer,
  handlePlayerTurnTimeout
} from './roomManager.js';
import {
  createKazhuthaRoom,
  getKazhuthaRoom,
  deleteKazhuthaRoom,
  joinKazhuthaRoom,
  startKazhuthaRound,
  playKazhuthaCard,
  resolveKazhuthaTrick,
  exitKazhuthaRoom,
  addBotToKazhuthaRoom
} from './kazhuthaRoomManager.js';
import { chooseKazhuthaBotCard, getPlayableKazhuthaCards } from './kazhuthaEngine.js';
import { getLocalIpAddress, generateQrDataUrl } from './networkHelper.js';
import { autoGroupCards, chooseBotDrawSource, chooseBotActionAfterDraw, pickRandomBotNames } from './rummyEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Compute built JS bundle name & version hash from dist/index.html so clients ONLY auto-refresh if running a stale bundle!
function computeBuildInfo() {
  try {
    const indexPath = path.join(__dirname, '../dist/index.html');
    if (fs.existsSync(indexPath)) {
      const content = fs.readFileSync(indexPath, 'utf8');
      const version = crypto.createHash('md5').update(content).digest('hex').slice(0, 12);
      const match = content.match(/\/assets\/(index-[^"']+\.js)/);
      const bundle = match ? match[1] : null;
      return { version, bundle };
    }
  } catch {}
  return { version: String(Date.now()), bundle: null };
}
const APP_BUILD_INFO = computeBuildInfo();

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  },
  pingTimeout: 60000,
  pingInterval: 25000,
  connectionStateRecovery: {
    maxDisconnectionDuration: 2 * 60 * 1000,
    skipMiddlewares: true
  }
});

const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Never cache index.html or sw.js so updates propagate immediately
app.use((req, res, next) => {
  if (req.path === '/' || req.path === '/index.html' || req.path === '/sw.js') {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  }
  next();
});

// Serve static frontend files if built
app.use(express.static(path.join(__dirname, '../dist')));

// API: Build Version & Bundle endpoint for update-only automatic refresh
app.get('/api/version', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.json(APP_BUILD_INFO);
});

// API: Get Network Info and QR Code for Local Wi-Fi / Hotspot join
app.get('/api/network-info', async (req, res) => {
  const localIp = getLocalIpAddress();
  const roomCode = req.query.code || '';
  const url = `http://${localIp}:${PORT}${roomCode ? `?join=${roomCode}` : ''}`;
  const qrCode = await generateQrDataUrl(url);

  res.json({
    localIp,
    port: PORT,
    url,
    qrCode
  });
});

// =========================================================================
// RUMMY SANITIZATION & BROADCAST
// =========================================================================
function getSanitizedRoomForPlayer(room, playerId) {
  if (!room) return null;

  const thisPlayer = room.players.find(p => p.id === playerId);
  const isRoundOver = room.state === 'round_ended' || room.state === 'match_ended' || room.state === 'declared';
  // Eliminated (OUT) players become live Spectators who can watch ALL active players' cards!
  const isSpectator = Boolean(thisPlayer && thisPlayer.status === 'eliminated');
  const canSeeJoker = isRoundOver || isSpectator || room.settings.jokerMode === 'open' || (thisPlayer && thisPlayer.hasUnlockedJoker);
  const now = Date.now();
  const timeoutSec = Number(room.settings?.turnTimeout ?? 30);
  const elapsedMs = Math.max(0, now - (room.turnStartTime || now));
  const turnRemainingMs = Math.max(0, timeoutSec * 1000 - elapsedMs);

  return {
    code: room.code,
    gameType: 'rummy',
    hostId: room.hostId,
    settings: room.settings,
    state: room.state,
    roundNumber: room.roundNumber,
    currentTurnPlayerId: room.currentTurnPlayerId,
    turnPhase: room.turnPhase,
    turnStartTime: room.turnStartTime || now,
    serverTime: now,
    turnRemainingMs,
    turnTimeoutSeconds: timeoutSec,
    discardPile: room.discardPile,
    topDiscard: room.discardPile.length > 0 ? room.discardPile[room.discardPile.length - 1] : null,
    deckCount: room.deck.length,
    wildJoker: canSeeJoker ? room.wildJoker : null,
    roundHistory: room.roundHistory,
    declaredBy: room.declaredBy,
    declareResult: room.declareResult,
    approvedPlayerIds: room.approvedPlayerIds || [],
    winner: room.winner,
    players: room.players.map(p => {
      const isMe = p.id === playerId;
      const canSeeCards = isMe || isRoundOver || isSpectator;
      return {
        id: p.id,
        name: p.name,
        isHost: p.isHost,
        isReady: p.isReady,
        score: p.score,
        roundPoints: p.roundPoints,
        status: p.status,
        cardCount: p.hand.length,
        hasUnlockedJoker: p.hasUnlockedJoker,
        turnsPlayedThisRound: p.turnsPlayedThisRound || 0,
        isBot: p.isBot,
        hasExited: Boolean(p.hasExited),
        connected: p.isBot ? true : Boolean(p.socketId),
        lives: p.lives !== undefined ? p.lives : Number(room.settings?.maxLives ?? 5),
        lastDrawnCardId: p.lastDrawnCardId || null,
        hand: canSeeCards ? p.hand : [],
        groups: canSeeCards ? p.groups : []
      };
    })
  };
}

function broadcastRoom(room) {
  if (!room) return;
  for (const player of room.players) {
    if (player.socketId && !player.hasExited) {
      const sanitized = getSanitizedRoomForPlayer(room, player.id);
      io.to(player.socketId).emit('room_update', sanitized);
    }
  }
}

// =========================================================================
// KAZHUTHA KALI SANITIZATION & BROADCAST
// =========================================================================
function getSanitizedKazhuthaRoom(room, playerId) {
  if (!room) return null;
  const now = Date.now();
  const timeoutSec = Number(room.settings?.turnTimeout ?? 25);
  const elapsedMs = Math.max(0, now - (room.turnStartTime || now));
  const turnRemainingMs = Math.max(0, timeoutSec * 1000 - elapsedMs);
  const isRoundOver = room.state === 'round_ended';

  return {
    code: room.code,
    gameType: 'kazhutha',
    hostId: room.hostId,
    settings: room.settings,
    state: room.state,
    roundNumber: room.roundNumber,
    currentTurnPlayerId: room.currentTurnPlayerId,
    turnStartTime: room.turnStartTime || now,
    turnRemainingMs,
    turnTimeoutSeconds: timeoutSec,
    trick: room.trick,
    leadSuit: room.leadSuit,
    isFirstTrickOfRound: room.isFirstTrickOfRound,
    discardedCount: room.discardedCount,
    lastEventBanner: room.lastEventBanner,
    pendingTrickResolution: Boolean(room.pendingTrickResolution),
    kazhuthaPlayerId: room.kazhuthaPlayerId,
    kazhuthaPlayerName: room.kazhuthaPlayerName,
    roundHistory: room.roundHistory,
    players: room.players.map(p => {
      const isMe = p.id === playerId;
      return {
        id: p.id,
        name: p.name,
        isHost: p.isHost,
        isReady: p.isReady,
        status: p.status,
        escapeRank: p.escapeRank,
        kazhuthaCount: p.kazhuthaCount || 0,
        cardCount: p.hand.length,
        isBot: p.isBot,
        hasExited: Boolean(p.hasExited),
        connected: p.isBot ? true : Boolean(p.socketId),
        hand: (isMe || isRoundOver) ? p.hand : []
      };
    })
  };
}

function broadcastKazhuthaRoom(room) {
  if (!room) return;
  for (const player of room.players) {
    if (player.socketId && !player.hasExited) {
      io.to(player.socketId).emit('room_update', getSanitizedKazhuthaRoom(room, player.id));
    }
  }
}

// =========================================================================
// TIMERS & BOT AUTOMATION (RUMMY + KAZHUTHA)
// =========================================================================
const roomTimers = new Map();
const botTimers = new Map();
const lobbyDisconnectTimers = new Map();

function clearLobbyDisconnectTimer(roomCode, playerId) {
  const key = `${roomCode}:${playerId}`;
  if (lobbyDisconnectTimers.has(key)) {
    clearTimeout(lobbyDisconnectTimers.get(key));
    lobbyDisconnectTimers.delete(key);
  }
}

function clearBotTimer(roomCode) {
  if (roomCode && botTimers.has(roomCode)) {
    clearTimeout(botTimers.get(roomCode));
    botTimers.delete(roomCode);
  }
}

function clearTurnTimer(roomCode) {
  if (roomCode && roomTimers.has(roomCode)) {
    clearTimeout(roomTimers.get(roomCode));
    roomTimers.delete(roomCode);
  }
  clearBotTimer(roomCode);
}

function bindPlayerSocket(room, playerId, socket) {
  if (!room || !playerId || !socket) return null;
  const player = room.players.find(p => p.id === playerId);
  if (!player) return null;

  clearLobbyDisconnectTimer(room.code, playerId);
  player.socketId = socket.id;
  player.hasExited = false;
  socket.join(room.code);
  return player;
}

function startTurnTimer(room) {
  if (!room || room.state !== 'playing') {
    if (room?.code) clearTurnTimer(room.code);
    return;
  }

  clearTurnTimer(room.code);

  const activePlayer = room.players.find(p => p.id === room.currentTurnPlayerId);
  if (!activePlayer || activePlayer.status !== 'active') return;

  if (activePlayer.isBot) {
    triggerBotTurnIfNeeded(room);
    return;
  }

  const timeoutSec = Math.max(10, Number(room.settings?.turnTimeout ?? 30));
  const timeoutMs = (timeoutSec + 2) * 1000;
  const expectedTurnStart = room.turnStartTime;
  const expectedPhase = room.turnPhase;

  const timer = setTimeout(() => {
    if (
      room.state !== 'playing' ||
      room.currentTurnPlayerId !== activePlayer.id ||
      room.turnStartTime !== expectedTurnStart ||
      room.turnPhase !== expectedPhase
    ) {
      return;
    }

    const result = handlePlayerTurnTimeout(room.code);
    if (!result) return;

    io.to(room.code).emit('turn_timeout', {
      playerId: activePlayer.id,
      playerName: activePlayer.name,
      livesLeft: result.livesLeft,
      action: result.action,
      discardedCard: result.discardedCard,
      dropPoints: result.dropPoints,
      roundEnded: Boolean(result.roundEnded),
      winner: result.winner
    });

    broadcastRoom(room);

    if (room.state === 'playing') {
      startTurnTimer(room);
    } else {
      clearTurnTimer(room.code);
    }
  }, timeoutMs);

  roomTimers.set(room.code, timer);
}

function triggerBotTurnIfNeeded(room) {
  if (!room || room.state !== 'playing') return;

  const activePlayer = room.players.find(p => p.id === room.currentTurnPlayerId);
  if (!activePlayer || !activePlayer.isBot || activePlayer.status !== 'active') return;

  clearBotTimer(room.code);

  const t1 = setTimeout(() => {
    if (room.state !== 'playing' || room.currentTurnPlayerId !== activePlayer.id) return;

    const difficulty = room.settings?.botDifficulty || 'medium';

    if (room.turnPhase === 'draw') {
      const topDiscard = room.discardPile[room.discardPile.length - 1];
      const drawSource = chooseBotDrawSource(activePlayer.hand, topDiscard, room.wildJoker, difficulty);

      const drawRes = playerDrawCard({ roomCode: room.code, playerId: activePlayer.id, source: drawSource });
      if (drawRes.error) {
        playerDrawCard({ roomCode: room.code, playerId: activePlayer.id, source: 'deck' });
      }
      broadcastRoom(room);
    }

    const t2 = setTimeout(() => {
      if (room.state !== 'playing' || room.currentTurnPlayerId !== activePlayer.id) return;

      const decision = chooseBotActionAfterDraw(activePlayer.hand, room.wildJoker, difficulty);

      if (decision.shouldDeclare && decision.discardCard) {
        activePlayer.groups = decision.bestGroups;
        playerDeclareHand({ roomCode: room.code, playerId: activePlayer.id, discardCardId: decision.discardCard.id });
        broadcastRoom(room);
        if (room.state === 'playing') {
          startTurnTimer(room);
        } else {
          clearTurnTimer(room.code);
        }
      } else {
        const targetId = decision.discardCard?.id || activePlayer.hand[0]?.id;
        playerDiscardCard({ roomCode: room.code, playerId: activePlayer.id, cardId: targetId });
        activePlayer.groups = autoGroupCards(activePlayer.hand, room.wildJoker);
        broadcastRoom(room);
        startTurnTimer(room);
      }
    }, 1050);

    botTimers.set(room.code, t2);
  }, 800);

  botTimers.set(room.code, t1);
}

// Kazhutha Turn Timer & Bot Turn Engine
function scheduleKazhuthaNextStep(room) {
  if (!room || room.state !== 'playing') {
    if (room?.code) clearTurnTimer(room.code);
    return;
  }

  clearTurnTimer(room.code);

  // If a trick just completed or was Vettu'd, pause clearly so players can see the cutting card & result!
  if (room.pendingTrickResolution) {
    const delayMs = room.pendingTrickResolution.type === 'vettu' ? 3200 : 1800;
    const t = setTimeout(() => {
      const resolved = resolveKazhuthaTrick(room.code);
      if (resolved?.room) {
        broadcastKazhuthaRoom(resolved.room);
        if (resolved.room.state === 'playing') {
          scheduleKazhuthaNextStep(resolved.room);
        } else {
          clearTurnTimer(room.code);
        }
      }
    }, delayMs);
    botTimers.set(room.code, t);
    return;
  }

  const activePlayer = room.players.find(p => p.id === room.currentTurnPlayerId);
  if (!activePlayer || activePlayer.status !== 'active') return;

  if (activePlayer.isBot) {
    const t = setTimeout(() => {
      if (room.state !== 'playing' || room.currentTurnPlayerId !== activePlayer.id || room.pendingTrickResolution) return;
      const playedIds = new Set(room.trick.map(x => x.playerId));
      const remainingAfterMe = Math.max(0, room.trickStarterIds.filter(id => !playedIds.has(id) && id !== activePlayer.id).length);
      const card = chooseKazhuthaBotCard(
        activePlayer.hand,
        room.trick,
        room.leadSuit,
        room.isFirstTrickOfRound,
        remainingAfterMe,
        room.settings?.botDifficulty || 'medium',
        {
          myId: activePlayer.id,
          players: room.players,
          knownVoids: room.knownVoids || {},
          discardedCards: room.discardedCards || [],
          trickStarterIds: room.trickStarterIds || [],
          deckCount: room.settings?.deckCount || 1
        }
      );
      if (!card) return;
      playKazhuthaCard({ roomCode: room.code, playerId: activePlayer.id, cardId: card.id });
      broadcastKazhuthaRoom(room);
      scheduleKazhuthaNextStep(room);
    }, 1050);
    botTimers.set(room.code, t);
    return;
  }

  // Human turn timer: auto-play a valid card if timeout expires
  const timeoutSec = Math.max(10, Number(room.settings?.turnTimeout ?? 25));
  const expectedStart = room.turnStartTime;
  const timer = setTimeout(() => {
    if (room.state !== 'playing' || room.currentTurnPlayerId !== activePlayer.id || room.turnStartTime !== expectedStart || room.pendingTrickResolution) {
      return;
    }
    const playable = getPlayableKazhuthaCards(activePlayer.hand, room.leadSuit, room.isFirstTrickOfRound);
    if (playable.length > 0) {
      playKazhuthaCard({ roomCode: room.code, playerId: activePlayer.id, cardId: playable[0].id });
      broadcastKazhuthaRoom(room);
      scheduleKazhuthaNextStep(room);
    }
  }, (timeoutSec + 2) * 1000);
  roomTimers.set(room.code, timer);
}

// Helper to lookup either Rummy or Kazhutha room by code
function findAnyRoom(code) {
  const rummy = getRoom(code);
  if (rummy) return { type: 'rummy', room: rummy };
  const kazhutha = getKazhuthaRoom(code);
  if (kazhutha) return { type: 'kazhutha', room: kazhutha };
  return null;
}

// =========================================================================
// SOCKET CONNECTION HANDLER
// =========================================================================
io.on('connection', (socket) => {
  let currentRoomCode = null;
  let currentPlayerId = null;

  socket.on('create_room', ({ hostId, hostName, settings, gameType = 'rummy' }, callback) => {
    if (gameType === 'kazhutha') {
      const room = createKazhuthaRoom({ hostId, hostName, settings });
      currentRoomCode = room.code;
      currentPlayerId = hostId;
      bindPlayerSocket(room, hostId, socket);
      if (typeof callback === 'function') {
        callback({ success: true, room: getSanitizedKazhuthaRoom(room, hostId) });
      }
      return;
    }

    const room = createRoom({ hostId, hostName, settings });
    currentRoomCode = room.code;
    currentPlayerId = hostId;
    bindPlayerSocket(room, hostId, socket);
    if (typeof callback === 'function') {
      callback({ success: true, room: getSanitizedRoomForPlayer(room, hostId) });
    }
  });

  socket.on('join_room', ({ roomCode, playerId, playerName }, callback) => {
    const normalizedCode = (roomCode || '').trim().toUpperCase();
    const found = findAnyRoom(normalizedCode);
    if (!found) {
      if (typeof callback === 'function') return callback({ success: false, error: 'Room not found' });
      return;
    }

    if (found.type === 'kazhutha') {
      const res = joinKazhuthaRoom({ roomCode: normalizedCode, playerId, playerName });
      if (res.error) {
        if (typeof callback === 'function') return callback({ success: false, error: res.error });
        return;
      }
      currentRoomCode = res.room.code;
      currentPlayerId = playerId;
      bindPlayerSocket(res.room, playerId, socket);
      broadcastKazhuthaRoom(res.room);
      if (typeof callback === 'function') {
        callback({ success: true, room: getSanitizedKazhuthaRoom(res.room, playerId) });
      }
      return;
    }

    const res = joinRoom({ roomCode: normalizedCode, playerId, playerName });
    if (res.error) {
      if (typeof callback === 'function') return callback({ success: false, error: res.error });
      return;
    }

    currentRoomCode = res.room.code;
    currentPlayerId = playerId;
    bindPlayerSocket(res.room, playerId, socket);
    broadcastRoom(res.room);
    if (typeof callback === 'function') {
      callback({ success: true, room: getSanitizedRoomForPlayer(res.room, playerId) });
    }
  });

  socket.on('rejoin_room', ({ roomCode, playerId }, callback) => {
    const normalizedCode = (roomCode || '').trim().toUpperCase();
    const found = findAnyRoom(normalizedCode);
    if (!found) {
      if (typeof callback === 'function') return callback({ success: false, error: 'Room no longer exists' });
      return;
    }

    const player = found.room.players.find(p => p.id === playerId && !p.hasExited);
    if (!player) {
      if (typeof callback === 'function') return callback({ success: false, error: 'Player not found in room' });
      return;
    }

    bindPlayerSocket(found.room, playerId, socket);
    currentRoomCode = found.room.code;
    currentPlayerId = playerId;

    if (found.type === 'kazhutha') {
      broadcastKazhuthaRoom(found.room);
      if (typeof callback === 'function') {
        callback({ success: true, room: getSanitizedKazhuthaRoom(found.room, playerId) });
      }
    } else {
      broadcastRoom(found.room);
      if (typeof callback === 'function') {
        callback({ success: true, room: getSanitizedRoomForPlayer(found.room, playerId) });
      }
    }
  });

  socket.on('update_name', ({ roomCode, playerId, newName }) => {
    const found = findAnyRoom(roomCode);
    if (!found) return;
    bindPlayerSocket(found.room, playerId, socket);
    if (found.type === 'kazhutha') {
      const p = found.room.players.find(pl => pl.id === playerId);
      if (p && newName?.trim()) {
        p.name = newName.trim().slice(0, 16);
        broadcastKazhuthaRoom(found.room);
      }
      return;
    }
    const res = updatePlayerName({ roomCode, playerId, newName });
    if (!res.error) broadcastRoom(res.room);
  });

  socket.on('set_ready', ({ roomCode, playerId, isReady }) => {
    const found = findAnyRoom(roomCode);
    if (!found) return;
    bindPlayerSocket(found.room, playerId, socket);
    if (found.type === 'kazhutha') {
      const p = found.room.players.find(pl => pl.id === playerId);
      if (p) {
        p.isReady = Boolean(isReady);
        broadcastKazhuthaRoom(found.room);
      }
      return;
    }
    const res = setPlayerReady({ roomCode, playerId, isReady });
    if (!res.error) broadcastRoom(res.room);
  });

  socket.on('add_bot', ({ roomCode }) => {
    const found = findAnyRoom(roomCode);
    if (!found) return;
    if (currentPlayerId) bindPlayerSocket(found.room, currentPlayerId, socket);

    if (found.type === 'kazhutha') {
      const res = addBotToKazhuthaRoom(found.room.code);
      if (!res.error) broadcastKazhuthaRoom(found.room);
      return;
    }

    const room = found.room;
    if (room.players.length >= room.settings.maxPlayers) return;
    const botId = `bot_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const existingNames = room.players.map(p => p.name);
    const [botName] = pickRandomBotNames(1, existingNames);
    joinRoom({ roomCode: room.code, playerId: botId, playerName: botName, isBot: true });
    broadcastRoom(room);
  });

  socket.on('start_game', ({ roomCode }) => {
    const found = findAnyRoom(roomCode);
    if (!found) return;
    if (currentPlayerId) bindPlayerSocket(found.room, currentPlayerId, socket);

    if (found.type === 'kazhutha') {
      const res = startKazhuthaRound(found.room.code);
      if (!res.error) {
        broadcastKazhuthaRoom(res.room);
        scheduleKazhuthaNextStep(res.room);
      } else {
        socket.emit('action_error', res.error);
      }
      return;
    }

    const res = startRound(found.room.code);
    if (!res.error) {
      broadcastRoom(res.room);
      startTurnTimer(res.room);
    } else {
      socket.emit('action_error', res.error);
    }
  });

  // RUMMY ACTIONS
  socket.on('draw_card', ({ roomCode, playerId, source }) => {
    const room = getRoom(roomCode);
    if (room) {
      currentRoomCode = room.code;
      currentPlayerId = playerId;
      bindPlayerSocket(room, playerId, socket);
    }
    const res = playerDrawCard({ roomCode, playerId, source });
    if (!res.error) {
      broadcastRoom(res.room);
      startTurnTimer(res.room);
    } else {
      socket.emit('action_error', res.error);
      if (room) socket.emit('room_update', getSanitizedRoomForPlayer(room, playerId));
    }
  });

  socket.on('discard_card', ({ roomCode, playerId, cardId }) => {
    const room = getRoom(roomCode);
    if (room) {
      currentRoomCode = room.code;
      currentPlayerId = playerId;
      bindPlayerSocket(room, playerId, socket);
    }
    const res = playerDiscardCard({ roomCode, playerId, cardId });
    if (!res.error) {
      if (res.justUnlockedJoker) {
        socket.emit('joker_unlocked_alert', { wildJoker: res.room.wildJoker });
      }
      broadcastRoom(res.room);
      startTurnTimer(res.room);
    } else {
      socket.emit('action_error', res.error);
      if (room) socket.emit('room_update', getSanitizedRoomForPlayer(room, playerId));
    }
  });

  socket.on('drop_round', ({ roomCode, playerId }) => {
    const room = getRoom(roomCode);
    if (room) bindPlayerSocket(room, playerId, socket);

    const res = playerDropRound({ roomCode, playerId });
    if (!res.error) {
      broadcastRoom(res.room);
      if (res.room.state === 'playing') {
        if (res.turnAdvanced) {
          startTurnTimer(res.room);
        }
      } else {
        clearTurnTimer(res.room.code);
      }
    } else {
      socket.emit('action_error', res.error);
      if (room) socket.emit('room_update', getSanitizedRoomForPlayer(room, playerId));
    }
  });

  socket.on('declare_hand', ({ roomCode, playerId, discardCardId }) => {
    const room = getRoom(roomCode);
    if (room) bindPlayerSocket(room, playerId, socket);

    const res = playerDeclareHand({ roomCode, playerId, discardCardId });
    if (!res.error) {
      broadcastRoom(res.room);
      if (!res.roundEnded && res.room.state === 'playing') {
        startTurnTimer(res.room);
      } else {
        clearTurnTimer(res.room.code);
      }
    } else {
      socket.emit('action_error', res.error);
      if (room) socket.emit('room_update', getSanitizedRoomForPlayer(room, playerId));
    }
  });

  socket.on('approve_show', ({ roomCode, playerId }) => {
    const room = getRoom(roomCode);
    if (room) bindPlayerSocket(room, playerId, socket);

    const res = playerApproveShow({ roomCode, playerId });
    if (!res.error) {
      broadcastRoom(res.room);
      if (res.allApproved) {
        clearTurnTimer(res.room.code);
      }
    } else {
      socket.emit('action_error', res.error);
    }
  });

  // KAZHUTHA ACTION
  socket.on('play_kazhutha_card', ({ roomCode, playerId, cardId }) => {
    const room = getKazhuthaRoom(roomCode);
    if (room) {
      currentRoomCode = room.code;
      currentPlayerId = playerId;
      bindPlayerSocket(room, playerId, socket);
    }
    const res = playKazhuthaCard({ roomCode, playerId, cardId });
    if (!res.error) {
      broadcastKazhuthaRoom(res.room);
      scheduleKazhuthaNextStep(res.room);
    } else {
      socket.emit('action_error', res.error);
      if (room) socket.emit('room_update', getSanitizedKazhuthaRoom(room, playerId));
    }
  });

  // CLEAN EXIT ROOM (Detaches socket immediately so player NEVER gets pulled back, migrates host cleanly!)
  const handleExitEvent = ({ roomCode, playerId, option = 'remove' }) => {
    const found = findAnyRoom(roomCode);
    if (found) {
      socket.leave(found.room.code);
    }
    currentRoomCode = null;
    currentPlayerId = null;

    if (!found) return;

    if (found.type === 'kazhutha') {
      const res = exitKazhuthaRoom({ roomCode: found.room.code, playerId });
      if (res.roomDeleted) {
        clearTurnTimer(found.room.code);
        return;
      }
      if (!res.error && res.room) {
        if (res.newHost) {
          io.to(res.room.code).emit('host_changed', { newHostId: res.newHost.id, newHostName: res.newHost.name });
        }
        broadcastKazhuthaRoom(res.room);
        if (res.room.state === 'playing') {
          scheduleKazhuthaNextStep(res.room);
        }
      }
      return;
    }

    const res = playerExitRoom({ roomCode: found.room.code, playerId, option });
    if (res.roomDeleted) {
      clearTurnTimer(found.room.code);
      return;
    }
    if (!res.error && res.room) {
      if (res.newHost) {
        io.to(res.room.code).emit('host_changed', { newHostId: res.newHost.id, newHostName: res.newHost.name });
      }
      broadcastRoom(res.room);
      if (res.room.state === 'playing') {
        startTurnTimer(res.room);
      } else {
        clearTurnTimer(res.room.code);
      }
    }
  };

  socket.on('leave_room', handleExitEvent);
  socket.on('player_leave_option', handleExitEvent);

  socket.on('add_midgame_player', ({ roomCode, name, isBot, initialScore }) => {
    const room = getRoom(roomCode);
    if (room && currentPlayerId) bindPlayerSocket(room, currentPlayerId, socket);
    const res = addMidGamePlayer({ roomCode, name, isBot, initialScore });
    if (!res.error) broadcastRoom(res.room);
  });

  socket.on('update_groups', ({ roomCode, playerId, groups }) => {
    const room = getRoom(roomCode);
    if (room) {
      currentRoomCode = room.code;
      currentPlayerId = playerId;
      bindPlayerSocket(room, playerId, socket);
      // Do not overwrite locked groups after player already approved show
      if (room.state === 'show_review' && (room.approvedPlayerIds || []).includes(playerId)) {
        return;
      }
    }
    const res = updatePlayerGroups({ roomCode, playerId, groups });
    if (!res.error) {
      if (res.justUnlockedJoker) {
        socket.emit('joker_unlocked_alert', { wildJoker: res.room.wildJoker });
      }
      socket.emit('room_update', getSanitizedRoomForPlayer(res.room, playerId));
    }
  });

  socket.on('next_round', ({ roomCode }) => {
    const found = findAnyRoom(roomCode);
    if (!found) return;
    if (currentPlayerId) bindPlayerSocket(found.room, currentPlayerId, socket);

    if (found.type === 'kazhutha') {
      const res = startKazhuthaRound(found.room.code);
      if (!res.error) {
        broadcastKazhuthaRoom(res.room);
        scheduleKazhuthaNextStep(res.room);
      }
      return;
    }

    const res = startRound(found.room.code);
    if (!res.error) {
      broadcastRoom(res.room);
      startTurnTimer(res.room);
    }
  });

  socket.on('close_room', ({ roomCode, playerId }) => {
    // Redirect close_room through host-migrating exit when other live humans exist!
    const found = findAnyRoom(roomCode);
    if (!found) return;
    const otherLiveHumans = found.room.players.filter(p => !p.isBot && !p.hasExited && p.id !== (playerId || currentPlayerId));
    if (otherLiveHumans.length > 0 && (playerId || currentPlayerId)) {
      handleExitEvent({ roomCode: found.room.code, playerId: playerId || currentPlayerId, option: 'remove' });
      return;
    }
    clearTurnTimer(found.room.code);
    io.to(found.room.code).emit('room_closed', { message: 'Room has been closed' });
    if (found.type === 'kazhutha') deleteKazhuthaRoom(found.room.code);
    else deleteRoom(found.room.code);
  });

  socket.on('disconnect', () => {
    if (currentRoomCode && currentPlayerId) {
      const found = findAnyRoom(currentRoomCode);
      if (found) {
        const room = found.room;
        const player = room.players.find(p => p.id === currentPlayerId);
        if (player && player.socketId === socket.id) {
          player.socketId = null;
          if (found.type === 'kazhutha') broadcastKazhuthaRoom(room);
          else broadcastRoom(room);

          if (room.state === 'lobby' && !player.isHost) {
            const key = `${room.code}:${player.id}`;
            clearLobbyDisconnectTimer(room.code, player.id);
            const timer = setTimeout(() => {
              lobbyDisconnectTimers.delete(key);
              const latest = findAnyRoom(room.code);
              if (!latest || latest.room.state !== 'lobby') return;
              const p = latest.room.players.find(pl => pl.id === player.id);
              if (p && !p.socketId) {
                latest.room.players = latest.room.players.filter(pl => pl.id !== player.id);
                if (latest.type === 'kazhutha') broadcastKazhuthaRoom(latest.room);
                else broadcastRoom(latest.room);
              }
            }, 45000);
            lobbyDisconnectTimers.set(key, timer);
          }
        }
      }
    }
  });
});

// Fallback to index.html for client-side routing
app.get('*', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.sendFile(path.join(__dirname, '../dist/index.html'));
});

server.listen(PORT, '0.0.0.0', () => {
  const localIp = getLocalIpAddress();
  console.log(`=================================================`);
  console.log(`♠ ♥ Rummy & Kazhutha - Mullayi Palam ♦ ♣ Server Running!`);
  console.log(`Build Version:  ${APP_BUILD_INFO.version} (${APP_BUILD_INFO.bundle || 'dev'})`);
  console.log(`Local Access:   http://localhost:${PORT}`);
  console.log(`Wi-Fi / Hotspot: http://${localIp}:${PORT}`);
  console.log(`=================================================`);
});
