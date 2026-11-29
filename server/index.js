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
  addMidGamePlayer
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

  return {
    code: room.code,
    hostId: room.hostId,
    settings: room.settings,
    state: room.state,
    roundNumber: room.roundNumber,
    currentTurnPlayerId: room.currentTurnPlayerId,
    turnPhase: room.turnPhase,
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
        // Hand and groups are only revealed to self, or to all once round ends
        hand: (isMe || isRoundOver) ? p.hand : [],
        groups: (isMe || isRoundOver) ? p.groups : [[], [], [], []]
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

// Bot turn logic
function triggerBotTurnIfNeeded(room) {
  if (!room || room.state !== 'playing') return;

  const activePlayer = room.players.find(p => p.id === room.currentTurnPlayerId);
  if (!activePlayer || !activePlayer.isBot || activePlayer.status !== 'active') return;

  setTimeout(() => {
    // Re-verify it is still this bot's turn
    if (room.state !== 'playing' || room.currentTurnPlayerId !== activePlayer.id) return;

    // 1. Draw phase
    // Simple bot logic: draw from discard if it helps, otherwise deck
    const topDiscard = room.discardPile[room.discardPile.length - 1];
    let drawSource = 'deck';
    if (topDiscard && (topDiscard.rank === room.wildJoker?.rank || Math.random() < 0.25)) {
      drawSource = 'discard';
    }

    const drawRes = playerDrawCard({ roomCode: room.code, playerId: activePlayer.id, source: drawSource });
    if (drawRes.error) return;

    broadcastRoom(room);

    // 2. Discard or Declare phase
    setTimeout(() => {
      // Re-group bot cards
      activePlayer.groups = autoGroupCards(activePlayer.hand, room.wildJoker);
      const evalRes = calculateHandScore(activePlayer.groups, room.wildJoker);

      if (evalRes.isValidDeclare) {
        // Declare!
        const finishCard = activePlayer.hand[activePlayer.hand.length - 1];
        playerDeclareHand({ roomCode: room.code, playerId: activePlayer.id, discardCardId: finishCard?.id });
        broadcastRoom(room);
      } else {
        // Discard highest point non-joker card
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

        // Check next turn
        triggerBotTurnIfNeeded(room);
      }
    }, 1500);
  }, 1000);
}

// Socket Connection Handler
io.on('connection', (socket) => {
  let currentRoomCode = null;
  let currentPlayerId = null;

  socket.on('create_room', ({ hostId, hostName, settings }, callback) => {
    const room = createRoom({ hostId, hostName, settings });
    currentRoomCode = room.code;
    currentPlayerId = hostId;
    
    const hostPlayer = room.players.find(p => p.id === hostId);
    if (hostPlayer) hostPlayer.socketId = socket.id;

    socket.join(room.code);
    const sanitized = getSanitizedRoomForPlayer(room, hostId);
    callback({ success: true, room: sanitized });
  });

  socket.on('join_room', ({ roomCode, playerId, playerName }, callback) => {
    const res = joinRoom({ roomCode, playerId, playerName });
    if (res.error) {
      return callback({ success: false, error: res.error });
    }

    currentRoomCode = roomCode;
    currentPlayerId = playerId;
    res.player.socketId = socket.id;

    socket.join(roomCode);
    broadcastRoom(res.room);
    callback({ success: true, room: getSanitizedRoomForPlayer(res.room, playerId) });
  });

  socket.on('update_name', ({ roomCode, playerId, newName }) => {
    const res = updatePlayerName({ roomCode, playerId, newName });
    if (!res.error) {
      broadcastRoom(res.room);
    }
  });

  socket.on('set_ready', ({ roomCode, playerId, isReady }) => {
    const res = setPlayerReady({ roomCode, playerId, isReady });
    if (!res.error) {
      broadcastRoom(res.room);
    }
  });

  socket.on('add_bot', ({ roomCode }) => {
    const room = getRoom(roomCode);
    if (!room || room.players.length >= room.settings.maxPlayers) return;
    const botId = `bot_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const botNames = ['Appu Bot', 'Kuttan Bot', 'Mullayi AI', 'Vava Bot', 'Unni AI'];
    const botName = botNames[room.players.length % botNames.length];
    joinRoom({ roomCode, playerId: botId, playerName: botName, isBot: true });
    broadcastRoom(room);
  });

  socket.on('start_game', ({ roomCode }) => {
    const room = getRoom(roomCode);
    if (!room) return;
    const res = startRound(roomCode);
    if (!res.error) {
      broadcastRoom(res.room);
      triggerBotTurnIfNeeded(res.room);
    }
  });

  socket.on('draw_card', ({ roomCode, playerId, source }) => {
    const res = playerDrawCard({ roomCode, playerId, source });
    if (!res.error) {
      broadcastRoom(res.room);
    } else {
      socket.emit('action_error', res.error);
    }
  });

  socket.on('discard_card', ({ roomCode, playerId, cardId }) => {
    const res = playerDiscardCard({ roomCode, playerId, cardId });
    if (!res.error) {
      if (res.justUnlockedJoker) {
        socket.emit('joker_unlocked_alert', { wildJoker: res.room.wildJoker });
      }
      broadcastRoom(res.room);
      triggerBotTurnIfNeeded(res.room);
    } else {
      socket.emit('action_error', res.error);
    }
  });

  socket.on('drop_round', ({ roomCode, playerId }) => {
    const res = playerDropRound({ roomCode, playerId });
    if (!res.error) {
      broadcastRoom(res.room);
      triggerBotTurnIfNeeded(res.room);
    } else {
      socket.emit('action_error', res.error);
    }
  });

  socket.on('declare_hand', ({ roomCode, playerId, discardCardId }) => {
    const res = playerDeclareHand({ roomCode, playerId, discardCardId });
    if (!res.error) {
      broadcastRoom(res.room);
      if (!res.roundEnded && res.room.state === 'playing') {
        triggerBotTurnIfNeeded(res.room);
      }
    } else {
      socket.emit('action_error', res.error);
    }
  });

  socket.on('approve_show', ({ roomCode, playerId }) => {
    const res = playerApproveShow({ roomCode, playerId });
    if (!res.error) {
      broadcastRoom(res.room);
    } else {
      socket.emit('action_error', res.error);
    }
  });

  socket.on('player_leave_option', ({ roomCode, playerId, option }) => {
    const res = playerLeaveOption({ roomCode, playerId, option });
    if (!res.error) {
      broadcastRoom(res.room);
      if (res.room.state === 'playing') {
        triggerBotTurnIfNeeded(res.room);
      }
    }
  });

  socket.on('add_midgame_player', ({ roomCode, name, isBot, initialScore }) => {
    const res = addMidGamePlayer({ roomCode, name, isBot, initialScore });
    if (!res.error) {
      broadcastRoom(res.room);
    }
  });

  socket.on('update_groups', ({ roomCode, playerId, groups }) => {
    const res = updatePlayerGroups({ roomCode, playerId, groups });
    if (!res.error) {
      if (res.justUnlockedJoker) {
        socket.emit('joker_unlocked_alert', { wildJoker: res.room.wildJoker });
      }
      // Re-send to self to sync calculation
      socket.emit('room_update', getSanitizedRoomForPlayer(res.room, playerId));
    }
  });

  socket.on('next_round', ({ roomCode }) => {
    const res = startRound(roomCode);
    if (!res.error) {
      broadcastRoom(res.room);
      triggerBotTurnIfNeeded(res.room);
    }
  });

  socket.on('close_room', ({ roomCode }) => {
    const room = getRoom(roomCode);
    if (room) {
      io.to(roomCode).emit('room_closed', { message: 'Room has been closed by host' });
      deleteRoom(roomCode);
    }
  });

  socket.on('disconnect', () => {
    if (currentRoomCode) {
      const room = getRoom(currentRoomCode);
      if (room) {
        const player = room.players.find(p => p.id === currentPlayerId);
        if (player) {
          player.socketId = null;
          // If in lobby and not host, remove; if host or in playing state, keep for reconnect
          if (room.state === 'lobby' && !player.isHost) {
            room.players = room.players.filter(p => p.id !== currentPlayerId);
            broadcastRoom(room);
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
