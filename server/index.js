import express from 'express';
import http from 'http';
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
  addMidGamePlayer,
  handlePlayerTurnTimeout
} from './roomManager.js';
import { getLocalIpAddress, generateQrDataUrl } from './networkHelper.js';
import { autoGroupCards, calculateHandScore } from './rummyEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  },
  // Generous mobile-friendly timeouts so brief app switches / network blips don't drop players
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

// Serve static frontend files if built
app.use(express.static(path.join(__dirname, '../dist')));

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

// Helper to sanitize room data for a specific player (hiding other players' hands and blind joker)
function getSanitizedRoomForPlayer(room, playerId) {
  if (!room) return null;

  const thisPlayer = room.players.find(p => p.id === playerId);
  const isRoundOver = room.state === 'round_ended' || room.state === 'match_ended' || room.state === 'declared';
  const canSeeJoker = isRoundOver || room.settings.jokerMode === 'open' || (thisPlayer && thisPlayer.hasUnlockedJoker);
  const now = Date.now();
  const timeoutSec = Number(room.settings?.turnTimeout ?? 30);
  const elapsedMs = Math.max(0, now - (room.turnStartTime || now));
  const turnRemainingMs = Math.max(0, timeoutSec * 1000 - elapsedMs);

  return {
    code: room.code,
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
    winner: room.winner,
    players: room.players.map(p => {
      const isMe = p.id === playerId;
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
        isBot: p.isBot,
        connected: p.isBot ? true : Boolean(p.socketId),
        lives: p.lives !== undefined ? p.lives : Number(room.settings?.maxLives ?? 5),
        lastDrawnCardId: p.lastDrawnCardId || null,
        // Hand and groups are only revealed to self, or to all once round ends
        hand: (isMe || isRoundOver) ? p.hand : [],
        groups: (isMe || isRoundOver) ? p.groups : []
      };
    })
  };
}

// Broadcast room state to all players in the room, personalized per player
function broadcastRoom(room) {
  if (!room) return;
  for (const player of room.players) {
    if (player.socketId) {
      const sanitized = getSanitizedRoomForPlayer(room, player.id);
      io.to(player.socketId).emit('room_update', sanitized);
    }
  }
}

// Active room turn timers, bot timers, and lobby disconnect grace timers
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

// Always keep player's socket bound to their room so updates are never lost after mobile reconnects
function bindPlayerSocket(room, playerId, socket) {
  if (!room || !playerId || !socket) return null;
  const player = room.players.find(p => p.id === playerId);
  if (!player) return null;

  clearLobbyDisconnectTimer(room.code, playerId);
  player.socketId = socket.id;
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
  // Add a 2-second grace buffer on the server so last-second network latency never causes false timeouts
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

    console.log(`[Turn Timeout] Room ${room.code} - Player ${activePlayer.name} timed out!`);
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

// Bot turn logic (properly guarded against duplicate timers)
function triggerBotTurnIfNeeded(room) {
  if (!room || room.state !== 'playing') return;

  const activePlayer = room.players.find(p => p.id === room.currentTurnPlayerId);
  if (!activePlayer || !activePlayer.isBot || activePlayer.status !== 'active') return;

  clearBotTimer(room.code);

  const t1 = setTimeout(() => {
    if (room.state !== 'playing' || room.currentTurnPlayerId !== activePlayer.id) return;

    // 1. Draw phase (only if still in draw phase)
    if (room.turnPhase === 'draw') {
      const topDiscard = room.discardPile[room.discardPile.length - 1];
      let drawSource = 'deck';
      if (topDiscard && (topDiscard.rank === room.wildJoker?.rank || Math.random() < 0.25)) {
        drawSource = 'discard';
      }

      const drawRes = playerDrawCard({ roomCode: room.code, playerId: activePlayer.id, source: drawSource });
      if (drawRes.error) {
        // Fallback draw from closed deck if discard draw failed
        playerDrawCard({ roomCode: room.code, playerId: activePlayer.id, source: 'deck' });
      }
      broadcastRoom(room);
    }

    // 2. Discard or Declare phase
    const t2 = setTimeout(() => {
      if (room.state !== 'playing' || room.currentTurnPlayerId !== activePlayer.id) return;

      activePlayer.groups = autoGroupCards(activePlayer.hand, room.wildJoker);
      const evalRes = calculateHandScore(activePlayer.groups, room.wildJoker);

      if (evalRes.isValidDeclare) {
        const finishCard = activePlayer.hand[activePlayer.hand.length - 1];
        playerDeclareHand({ roomCode: room.code, playerId: activePlayer.id, discardCardId: finishCard?.id });
        broadcastRoom(room);
        if (room.state === 'playing') {
          startTurnTimer(room);
        } else {
          clearTurnTimer(room.code);
        }
      } else {
        let discardTarget = activePlayer.hand[0];
        let maxVal = -1;
        for (const c of activePlayer.hand) {
          if (c.rank !== room.wildJoker?.rank && !c.isPrintedJoker) {
            const val = c.rank === 'A' || c.rank === 'K' || c.rank === 'Q' || c.rank === 'J' ? 10 : parseInt(c.rank) || 5;
            if (val > maxVal) {
              maxVal = val;
              discardTarget = c;
            }
          }
        }
        playerDiscardCard({ roomCode: room.code, playerId: activePlayer.id, cardId: discardTarget?.id });
        broadcastRoom(room);
        startTurnTimer(room);
      }
    }, 1200);

    botTimers.set(room.code, t2);
  }, 900);

  botTimers.set(room.code, t1);
}

// Socket Connection Handler
io.on('connection', (socket) => {
  let currentRoomCode = null;
  let currentPlayerId = null;

  socket.on('create_room', ({ hostId, hostName, settings }, callback) => {
    const room = createRoom({ hostId, hostName, settings });
    currentRoomCode = room.code;
    currentPlayerId = hostId;

    bindPlayerSocket(room, hostId, socket);
    const sanitized = getSanitizedRoomForPlayer(room, hostId);
    if (typeof callback === 'function') {
      callback({ success: true, room: sanitized });
    }
  });

  socket.on('join_room', ({ roomCode, playerId, playerName }, callback) => {
    const normalizedCode = (roomCode || '').trim().toUpperCase();
    const res = joinRoom({ roomCode: normalizedCode, playerId, playerName });
    if (res.error) {
      if (typeof callback === 'function') {
        return callback({ success: false, error: res.error });
      }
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

  // Seamless auto-rejoin after mobile network switch / WhatsApp app switch
  socket.on('rejoin_room', ({ roomCode, playerId }, callback) => {
    const normalizedCode = (roomCode || '').trim().toUpperCase();
    const room = getRoom(normalizedCode);
    if (!room) {
      if (typeof callback === 'function') {
        return callback({ success: false, error: 'Room no longer exists' });
      }
      return;
    }

    const player = bindPlayerSocket(room, playerId, socket);
    if (!player) {
      if (typeof callback === 'function') {
        return callback({ success: false, error: 'Player not found in room' });
      }
      return;
    }

    currentRoomCode = room.code;
    currentPlayerId = playerId;

    broadcastRoom(room);
    if (typeof callback === 'function') {
      callback({ success: true, room: getSanitizedRoomForPlayer(room, playerId) });
    }
  });

  socket.on('update_name', ({ roomCode, playerId, newName }) => {
    const room = getRoom(roomCode);
    if (room) bindPlayerSocket(room, playerId, socket);
    const res = updatePlayerName({ roomCode, playerId, newName });
    if (!res.error) {
      broadcastRoom(res.room);
    }
  });

  socket.on('set_ready', ({ roomCode, playerId, isReady }) => {
    const room = getRoom(roomCode);
    if (room) bindPlayerSocket(room, playerId, socket);
    const res = setPlayerReady({ roomCode, playerId, isReady });
    if (!res.error) {
      broadcastRoom(res.room);
    }
  });

  socket.on('add_bot', ({ roomCode }) => {
    const room = getRoom(roomCode);
    if (!room || room.players.length >= room.settings.maxPlayers) return;
    if (currentPlayerId) bindPlayerSocket(room, currentPlayerId, socket);
    const botId = `bot_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const botNames = ['Appu Bot', 'Kuttan Bot', 'Mullayi AI', 'Vava Bot', 'Unni AI'];
    const botName = botNames[room.players.length % botNames.length];
    joinRoom({ roomCode: room.code, playerId: botId, playerName: botName, isBot: true });
    broadcastRoom(room);
  });

  socket.on('start_game', ({ roomCode }) => {
    const room = getRoom(roomCode);
    if (!room) return;
    if (currentPlayerId) bindPlayerSocket(room, currentPlayerId, socket);
    const res = startRound(room.code);
    if (!res.error) {
      broadcastRoom(res.room);
      startTurnTimer(res.room);
    } else {
      socket.emit('action_error', res.error);
    }
  });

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
      // Immediately resync client state so UI self-heals if out of sync!
      if (room) {
        socket.emit('room_update', getSanitizedRoomForPlayer(room, playerId));
      }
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
      if (room) {
        socket.emit('room_update', getSanitizedRoomForPlayer(room, playerId));
      }
    }
  });

  socket.on('drop_round', ({ roomCode, playerId }) => {
    const room = getRoom(roomCode);
    if (room) bindPlayerSocket(room, playerId, socket);

    const res = playerDropRound({ roomCode, playerId });
    if (!res.error) {
      broadcastRoom(res.room);
      if (res.room.state === 'playing') {
        startTurnTimer(res.room);
      } else {
        clearTurnTimer(res.room.code);
      }
    } else {
      socket.emit('action_error', res.error);
      if (room) {
        socket.emit('room_update', getSanitizedRoomForPlayer(room, playerId));
      }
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
      if (room) {
        socket.emit('room_update', getSanitizedRoomForPlayer(room, playerId));
      }
    }
  });

  socket.on('approve_show', ({ roomCode, playerId }) => {
    const room = getRoom(roomCode);
    if (room) bindPlayerSocket(room, playerId, socket);

    const res = playerApproveShow({ roomCode, playerId });
    if (!res.error) {
      broadcastRoom(res.room);
      clearTurnTimer(res.room.code);
    } else {
      socket.emit('action_error', res.error);
    }
  });

  socket.on('player_leave_option', ({ roomCode, playerId, option }) => {
    const room = getRoom(roomCode);
    const res = playerLeaveOption({ roomCode, playerId, option });
    if (!res.error) {
      broadcastRoom(res.room);
      if (res.room.state === 'playing') {
        startTurnTimer(res.room);
      } else if (room) {
        clearTurnTimer(room.code);
      }
    }
  });

  socket.on('add_midgame_player', ({ roomCode, name, isBot, initialScore }) => {
    const room = getRoom(roomCode);
    if (room && currentPlayerId) bindPlayerSocket(room, currentPlayerId, socket);
    const res = addMidGamePlayer({ roomCode, name, isBot, initialScore });
    if (!res.error) {
      broadcastRoom(res.room);
    }
  });

  socket.on('update_groups', ({ roomCode, playerId, groups }) => {
    const room = getRoom(roomCode);
    if (room) {
      currentRoomCode = room.code;
      currentPlayerId = playerId;
      bindPlayerSocket(room, playerId, socket);
    }

    const res = updatePlayerGroups({ roomCode, playerId, groups });
    if (!res.error) {
      if (res.justUnlockedJoker) {
        socket.emit('joker_unlocked_alert', { wildJoker: res.room.wildJoker });
      }
      // Send updated sanitized state back to self
      socket.emit('room_update', getSanitizedRoomForPlayer(res.room, playerId));
    }
  });

  socket.on('next_round', ({ roomCode }) => {
    const room = getRoom(roomCode);
    if (room && currentPlayerId) bindPlayerSocket(room, currentPlayerId, socket);
    const res = startRound(roomCode);
    if (!res.error) {
      broadcastRoom(res.room);
      startTurnTimer(res.room);
    }
  });

  socket.on('close_room', ({ roomCode }) => {
    const room = getRoom(roomCode);
    if (room) {
      clearTurnTimer(room.code);
      io.to(room.code).emit('room_closed', { message: 'Room has been closed by host' });
      deleteRoom(room.code);
    }
  });

  socket.on('disconnect', () => {
    if (currentRoomCode && currentPlayerId) {
      const room = getRoom(currentRoomCode);
      if (room) {
        const player = room.players.find(p => p.id === currentPlayerId);
        // Only clear if this disconnecting socket is still the active socket for this player
        if (player && player.socketId === socket.id) {
          player.socketId = null;
          broadcastRoom(room);

          // In lobby, give non-host players a 45-second grace period to reconnect (e.g. switching apps)
          if (room.state === 'lobby' && !player.isHost) {
            const key = `${room.code}:${player.id}`;
            clearLobbyDisconnectTimer(room.code, player.id);
            const timer = setTimeout(() => {
              lobbyDisconnectTimers.delete(key);
              const latestRoom = getRoom(room.code);
              if (!latestRoom || latestRoom.state !== 'lobby') return;
              const p = latestRoom.players.find(pl => pl.id === player.id);
              if (p && !p.socketId) {
                latestRoom.players = latestRoom.players.filter(pl => pl.id !== player.id);
                broadcastRoom(latestRoom);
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
  res.sendFile(path.join(__dirname, '../dist/index.html'));
});

server.listen(PORT, '0.0.0.0', () => {
  const localIp = getLocalIpAddress();
  console.log(`=================================================`);
  console.log(`♠ ♥ Rummy-Mullai palam ♦ ♣ Server Running!`);
  console.log(`Local Access:   http://localhost:${PORT}`);
  console.log(`Wi-Fi / Hotspot: http://${localIp}:${PORT}`);
  console.log(`=================================================`);
});
