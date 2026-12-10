import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import RoomLobby from './components/RoomLobby';
import GameTable from './components/GameTable';
import ScoreBoard from './components/ScoreBoard';
import OfflineGame from './components/OfflineGame';
import KazhuthaTable from './components/KazhuthaTable';
import OfflineKazhutha from './components/OfflineKazhutha';
import RotatePrompt, { requestLandscapeLock } from './components/RotatePrompt';
import { toggleSound, isSoundEnabled } from './utils/audio';
import { hardRefreshApp, checkAndAutoUpdate } from './utils/reload';
import {
  Sparkles,
  Wifi,
  Users,
  Play,
  PlusCircle,
  LogIn,
  Settings,
  Eye,
  EyeOff,
  User,
  Gamepad2,
  AlertCircle,
  RotateCcw,
  LogOut
} from 'lucide-react';

// Connect to current origin Socket.io server with resilient mobile auto-reconnection
const socket = io('/', {
  autoConnect: true,
  transports: ['websocket', 'polling'],
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 500,
  reconnectionDelayMax: 3000
});

export default function App() {
  const [mode, setMode] = useState('menu'); // 'menu' | 'lobby' | 'playing' | 'offline' | 'offline_kazhutha'
  const [selectedGame, setSelectedGame] = useState('rummy'); // 'rummy' | 'kazhutha'
  const [playerId] = useState(() => {
    let id = localStorage.getItem('rummy_player_id');
    if (!id) {
      id = 'usr_' + Math.random().toString(36).substring(2, 9);
      localStorage.setItem('rummy_player_id', id);
    }
    return id;
  });

  const [playerName, setPlayerName] = useState(() => {
    return localStorage.getItem('rummy_player_name') || 'Player ' + Math.floor(Math.random() * 90 + 10);
  });

  // Room creation / join state
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [room, setRoom] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [soundOn, setSoundOn] = useState(isSoundEnabled());
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [showQuitConfirmModal, setShowQuitConfirmModal] = useState(false);

  // Refs for reliable mobile reconnection, exit-guard & double-tap action locking
  const activeRoomCodeRef = useRef(null);
  const creatingRoomRef = useRef(false);
  const drawLockRef = useRef(false);
  const discardLockRef = useRef(false);

  // Auto-detect deployed updates on load so users never need manual hard refresh!
  useEffect(() => {
    checkAndAutoUpdate();
  }, []);

  // Intercept back button during game or lobby to prevent site from abruptly closing
  useEffect(() => {
    if (mode === 'playing' || mode === 'offline' || mode === 'offline_kazhutha' || mode === 'lobby') {
      // Push history state to capture back button/gesture
      window.history.pushState({ inGame: true }, '', window.location.href);

      const onPopState = () => {
        // Prevent default back behavior: re-push state and show Quit confirmation
        window.history.pushState({ inGame: true }, '', window.location.href);
        setShowQuitConfirmModal(true);
      };

      const onBeforeUnload = (e) => {
        e.preventDefault();
        e.returnValue = '';
        return '';
      };

      window.addEventListener('popstate', onPopState);
      window.addEventListener('beforeunload', onBeforeUnload);

      return () => {
        window.removeEventListener('popstate', onPopState);
        window.removeEventListener('beforeunload', onBeforeUnload);
      };
    }
  }, [mode]);

  const exitToHomeCleanly = () => {
    const codeToLeave = activeRoomCodeRef.current || room?.code;
    // Immediately clear client room lock BEFORE emitting so any in-flight room_update is strictly ignored!
    activeRoomCodeRef.current = null;
    creatingRoomRef.current = false;
    sessionStorage.removeItem('rummy_active_room');
    setShowQuitConfirmModal(false);
    setShowScoreboard(false);
    setRoom(null);
    setMode('menu');

    if (codeToLeave && codeToLeave !== 'OFFLINE') {
      socket.emit('leave_room', { roomCode: codeToLeave, playerId });
    }
  };

  const handleConfirmQuit = () => {
    exitToHomeCleanly();
  };

  const handleCancelQuit = () => {
    setShowQuitConfirmModal(false);
  };

  // PWA Install State
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstallable, setIsInstallable] = useState(false);
  const [showIosPrompt, setShowIosPrompt] = useState(false);

  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setIsInstallable(true);
    };
    window.addEventListener('beforeinstallprompt', handler);

    // If already running in standalone PWA window, don't show prompt
    if (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone) {
      setIsInstallable(false);
    } else {
      setIsInstallable(true);
    }

    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallPwa = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice?.outcome === 'accepted') {
        setIsInstallable(false);
      }
      setDeferredPrompt(null);
    } else {
      const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
      if (isIos) {
        setShowIosPrompt(true);
      } else {
        alert('ആപ്പ് ഇൻസ്റ്റാൾ ചെയ്യാൻ ബ്രൗസർ മെനുവിൽ നിന്ന് "Install App" അല്ലെങ്കിൽ "Add to Home Screen" തിരഞ്ഞെടുക്കുക.');
      }
    }
  };

  // Host configuration settings
  const [hostSettings, setHostSettings] = useState({
    jokerMode: 'blind', // 'blind' or 'open'
    firstDrop: 20,
    middleDrop: 40,
    maxPoints: 101, // 101, 201, or 0 (Single match)
    maxPlayers: 4,
    deckCount: 2, // 2 decks (default), 3 decks, etc.
    turnTimeout: 30, // 30 seconds default
    maxLives: 5, // 5 lives default
    botDifficulty: 'medium', // 'easy' | 'medium' | 'pro'
  });

  // Save player name to local storage
  const handleNameChange = (newName) => {
    setPlayerName(newName);
    localStorage.setItem('rummy_player_name', newName);
    if (room?.code) {
      socket.emit('update_name', { roomCode: room.code, playerId, newName });
    }
  };

  // Check URL query param for instant join (e.g. from scanned Wi-Fi QR code)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('join');
    if (code) {
      setJoinCodeInput(code.toUpperCase());
    }
  }, []);

  // Socket event listeners + automatic seamless mobile reconnect / tab-return resync
  useEffect(() => {
    const syncRoomIfActive = () => {
      const code = activeRoomCodeRef.current || sessionStorage.getItem('rummy_active_room');
      if (code && socket.connected) {
        socket.emit('rejoin_room', { roomCode: code, playerId }, (res) => {
          if (res?.success && res.room) {
            activeRoomCodeRef.current = res.room.code;
            setRoom(res.room);
            setMode(res.room.state === 'lobby' ? 'lobby' : 'playing');
          } else if (res && !res.success && !activeRoomCodeRef.current) {
            sessionStorage.removeItem('rummy_active_room');
          }
        });
      }
    };

    const onConnect = () => {
      console.log('Connected to server with socket id:', socket.id);
      syncRoomIfActive();
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkAndAutoUpdate();
        if (!socket.connected) {
          socket.connect();
        } else {
          syncRoomIfActive();
        }
      }
    };

    const onRoomUpdate = (updatedRoom) => {
      drawLockRef.current = false;
      discardLockRef.current = false;
      if (!updatedRoom?.code) return;

      // STRICT EXIT GUARD: ignore stale room broadcasts if player has exited to Home!
      if (!creatingRoomRef.current && activeRoomCodeRef.current !== updatedRoom.code) {
        return;
      }

      activeRoomCodeRef.current = updatedRoom.code;
      creatingRoomRef.current = false;
      sessionStorage.setItem('rummy_active_room', updatedRoom.code);
      setRoom(updatedRoom);
      if (updatedRoom.state === 'lobby') {
        setMode('lobby');
      } else {
        setMode('playing');
      }
    };

    const onHostChanged = (data) => {
      if (!data?.newHostName) return;
      const msg = data.newHostId === playerId
        ? '👑 നിങ്ങൾ ഇപ്പോൾ പുതിയ Room Host ആണ്!'
        : `👑 പുതിയ ഹോസ്റ്റ്: ${data.newHostName}`;
      setInfoMessage(msg);
      setTimeout(() => setInfoMessage(''), 4000);
    };

    const onActionError = (err) => {
      drawLockRef.current = false;
      discardLockRef.current = false;
      setErrorMessage(err);
      setTimeout(() => setErrorMessage(''), 3500);
    };

    const onTurnTimeout = (data) => {
      drawLockRef.current = false;
      discardLockRef.current = false;
      if (data.playerId === playerId) {
        if (data.action === 'dropped') {
          setErrorMessage('നിങ്ങളുടെ ലൈഫുകൾ തീർന്നു! നിങ്ങൾ ഡ്രോപ്പ് ആയി! (All lives lost - dropped)');
        } else {
          setErrorMessage(`സമയം കഴിഞ്ഞു! 1 ലൈഫ് കുറഞ്ഞു. ബാക്കി: ${data.livesLeft} ലൈഫ്`);
        }
      } else {
        if (data.action === 'dropped') {
          setErrorMessage(`${data.playerName} ലൈഫ് തീർന്ന് ഡ്രോപ്പ് ആയി!`);
        } else {
          setErrorMessage(`${data.playerName} സമയം കഴിഞ്ഞു (ബാക്കി: ${data.livesLeft} ലൈഫ്)`);
        }
      }
      setTimeout(() => setErrorMessage(''), 4000);
    };

    const onRoomClosed = () => {
      activeRoomCodeRef.current = null;
      creatingRoomRef.current = false;
      sessionStorage.removeItem('rummy_active_room');
      setShowScoreboard(false);
      setRoom(null);
      setMode('menu');
      setInfoMessage('റൂം ക്ലോസ് ചെയ്തു. ഹോം സ്ക്രീനിലേക്ക് മടങ്ങി.');
      setTimeout(() => setInfoMessage(''), 3500);
    };

    socket.on('connect', onConnect);
    socket.on('room_update', onRoomUpdate);
    socket.on('host_changed', onHostChanged);
    socket.on('action_error', onActionError);
    socket.on('turn_timeout', onTurnTimeout);
    socket.on('room_closed', onRoomClosed);
    document.addEventListener('visibilitychange', onVisibilityChange);

    // If already connected on mount (e.g. after refresh), attempt to restore active room
    if (socket.connected) {
      syncRoomIfActive();
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('room_update', onRoomUpdate);
      socket.off('host_changed', onHostChanged);
      socket.off('action_error', onActionError);
      socket.off('turn_timeout', onTurnTimeout);
      socket.off('room_closed', onRoomClosed);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [playerId]);

  // Create Room (supports both Rummy & Kazhutha Kali!)
  const handleCreateRoom = () => {
    creatingRoomRef.current = true;
    const payloadSettings = selectedGame === 'kazhutha'
      ? {
          maxPlayers: hostSettings.maxPlayers,
          turnTimeout: hostSettings.turnTimeout,
          botDifficulty: hostSettings.botDifficulty,
          deckCount: hostSettings.deckCount === 2 ? 2 : 1
        }
      : hostSettings;

    socket.emit('create_room', {
      hostId: playerId,
      hostName: playerName,
      gameType: selectedGame,
      settings: payloadSettings
    }, (res) => {
      creatingRoomRef.current = false;
      if (res?.success) {
        activeRoomCodeRef.current = res.room.code;
        sessionStorage.setItem('rummy_active_room', res.room.code);
        setRoom(res.room);
        setMode('lobby');
        setShowCreateModal(false);
      }
    });
  };

  // Join Room (automatically detects Rummy or Kazhutha room!)
  const handleJoinRoom = () => {
    const code = joinCodeInput.trim().toUpperCase();
    if (!code) return;
    activeRoomCodeRef.current = code;
    socket.emit('join_room', {
      roomCode: code,
      playerId,
      playerName
    }, (res) => {
      if (res?.success) {
        activeRoomCodeRef.current = res.room.code;
        sessionStorage.setItem('rummy_active_room', res.room.code);
        setRoom(res.room);
        setMode(res.room.state === 'lobby' ? 'lobby' : 'playing');
      } else {
        activeRoomCodeRef.current = null;
        setErrorMessage(res?.error || 'Failed to join room');
        setTimeout(() => setErrorMessage(''), 3500);
      }
    });
  };

  const handleStartGame = () => {
    if (!room?.code) return;
    requestLandscapeLock();
    socket.emit('start_game', { roomCode: room.code });
  };

  const handleToggleReady = (isReady) => {
    if (!room?.code) return;
    socket.emit('set_ready', { roomCode: room.code, playerId, isReady });
  };

  const handleAddBot = () => {
    if (!room?.code) return;
    socket.emit('add_bot', { roomCode: room.code });
  };

  const handleDrawCard = (source) => {
    if (!room?.code || drawLockRef.current) return;
    drawLockRef.current = true;
    setTimeout(() => { drawLockRef.current = false; }, 1500);
    socket.emit('draw_card', { roomCode: room.code, playerId, source });
  };

  const handleDiscardCard = (cardId) => {
    if (!room?.code || discardLockRef.current) return;
    discardLockRef.current = true;
    setTimeout(() => { discardLockRef.current = false; }, 1500);
    socket.emit('discard_card', { roomCode: room.code, playerId, cardId });
  };

  const handleDropRound = () => {
    if (!room?.code) return;
    socket.emit('drop_round', { roomCode: room.code, playerId });
  };

  const handleDeclareHand = (discardCardId) => {
    if (!room?.code) return;
    socket.emit('declare_hand', { roomCode: room.code, playerId, discardCardId });
  };

  // Optimistic 0ms instant group update for buttery lag-free card arranging!
  const handleUpdateGroups = (groups) => {
    if (!room?.code) return;
    setRoom(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        players: prev.players.map(p =>
          p.id === playerId ? { ...p, groups } : p
        )
      };
    });
    socket.emit('update_groups', { roomCode: room.code, playerId, groups });
  };

  const handleNextRound = () => {
    if (!room?.code) return;
    socket.emit('next_round', { roomCode: room.code });
  };

  const handleLeaveRoom = () => {
    exitToHomeCleanly();
  };

  return (
    <div className="h-full w-full flex flex-col bg-slate-950 text-slate-100 overflow-hidden font-sans">
      {/* STRICT LANDSCAPE-ONLY GATE ONCE A MATCH STARTS */}
      <RotatePrompt isMatchActive={mode === 'playing' || mode === 'offline' || mode === 'offline_kazhutha'} />

      {/* ERROR TOAST */}
      {errorMessage && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-50 bg-rose-600 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-2xl flex items-center gap-2 animate-bounce">
          <AlertCircle className="w-4 h-4" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* INFO / HOST-CHANGE TOAST */}
      {infoMessage && (
        <div className="fixed top-12 left-1/2 -translate-x-1/2 z-50 bg-emerald-600 text-white px-4 py-2 rounded-xl text-xs font-black shadow-2xl flex items-center gap-2 border border-emerald-300">
          <span>{infoMessage}</span>
        </div>
      )}

      {/* 1. MAIN MENU SCREEN */}
      {mode === 'menu' && (
        <div className="flex-1 flex flex-col max-w-md mx-auto w-full p-4 overflow-y-auto gap-3">
          {/* Header Branding */}
          <div className="text-center mt-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-900/60 border border-emerald-500/40 text-emerald-300 text-xs font-bold uppercase tracking-wider mb-2 shadow-sm">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              Rummy - Mullayi Palam
            </div>
            <h1 className="text-3xl sm:text-4xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-400 tracking-tight drop-shadow-md">
              റമ്മി - മുള്ളായി പാലം
            </h1>
            <p className="text-xs text-slate-300 mt-1 font-medium">
              13 Cards Rummy • Online, Hotspot & Offline Solo Play
            </p>
            <div className="mt-2 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={hardRefreshApp}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-900/90 hover:bg-slate-800 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold shadow-md cursor-pointer active:scale-95 transition-all"
                title="സൈറ്റ് പുതിയ വേർഷനിലേക്ക് അപ്‌ഡേറ്റ് ചെയ്യുക (Clear Cache & Refresh)"
              >
                <RotateCcw className="w-3 h-3 text-emerald-400" />
                <span>അപ്‌ഡേറ്റ് എടുക്കുക / Hard Refresh</span>
              </button>
            </div>
          </div>

          {/* Player Name Profile Box */}
          <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 shadow-lg">
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 mb-1.5">
              <User className="w-3.5 h-3.5 text-emerald-400" /> Your Player Name (നിങ്ങളുടെ പേര്)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={playerName}
                onChange={(e) => handleNameChange(e.target.value)}
                maxLength={16}
                placeholder="Enter player name"
                className="flex-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm font-bold text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* PWA App Install Card */}
          {isInstallable && (
            <div className="p-3 rounded-2xl bg-gradient-to-r from-amber-950/80 via-slate-900 to-emerald-950/80 border border-amber-500/50 shadow-lg flex items-center justify-between gap-3 animate-fadeIn">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/40 flex items-center justify-center font-bold text-lg flex-shrink-0">
                  📲
                </div>
                <div className="text-left">
                  <div className="text-xs font-black text-amber-300">ആപ്പ് ആയി ഇൻസ്റ്റാൾ ചെയ്യാം (Install App)</div>
                  <div className="text-[10px] text-slate-300">ഹോം സ്ക്രീനിൽ ആപ്ലിക്കേഷൻ പോലെ വെച്ച് കളിക്കാം</div>
                </div>
              </div>
              <button
                onClick={handleInstallPwa}
                className="px-3 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 hover:from-amber-400 hover:to-yellow-300 text-slate-950 font-black text-xs shadow-md active:scale-95 transition-all flex items-center gap-1 cursor-pointer flex-shrink-0"
              >
                <span>ഇൻസ്റ്റാൾ</span>
              </button>
            </div>
          )}

          {/* Quick Rotate to Landscape Button */}
          <button
            onClick={async () => {
              try {
                if (!document.fullscreenElement) {
                  await document.documentElement.requestFullscreen?.();
                }
                if (screen.orientation && screen.orientation.lock) {
                  await screen.orientation.lock('landscape');
                }
              } catch (err) {}
            }}
            className="p-3 rounded-2xl bg-gradient-to-r from-blue-950/70 via-slate-900 to-indigo-950/70 border border-blue-400/50 hover:border-blue-300 text-blue-200 text-xs font-bold flex items-center justify-between gap-2 shadow-lg active:scale-95 transition-all cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <span className="text-xl">🔄</span>
              <div className="text-left">
                <div className="text-xs font-bold text-white">സ്ക്രീൻ ലാൻഡ്‌സ്‌കേപ്പ് ആക്കുക</div>
                <div className="text-[10px] text-blue-300">Rotate to Landscape & Fullscreen</div>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-blue-500/20 text-blue-300 border border-blue-400/40 text-[10px] font-black uppercase">
              Rotate ⛶
            </span>
          </button>

          {/* iOS Safari Guide Modal */}
          {showIosPrompt && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
              <div className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-2xl p-4 shadow-2xl flex flex-col gap-3 text-center">
                <div className="text-2xl">📱</div>
                <h4 className="text-sm font-black text-white">iPhone / iPad-ൽ ഇൻസ്റ്റാൾ ചെയ്യാൻ:</h4>
                <div className="text-xs text-slate-300 space-y-2 text-left bg-slate-950 p-3 rounded-xl border border-slate-800">
                  <p>1. Safari ബ്രൗസറിന്റെ താഴെയുള്ള <b>Share ബട്ടൺ</b> (📤) അമർത്തുക.</p>
                  <p>2. മെനു സ്ക്രോൾ ചെയ്ത് <b>'Add to Home Screen'</b> തിരഞ്ഞെടുക്കുക.</p>
                  <p>3. മുകളിൽ വലതുവശത്ത് <b>'Add'</b> അമർത്തുക.</p>
                </div>
                <button
                  onClick={() => setShowIosPrompt(false)}
                  className="w-full py-2 bg-emerald-600 text-white rounded-xl font-bold text-xs cursor-pointer"
                >
                  മനസ്സിലായി (OK)
                </button>
              </div>
            </div>
          )}

          {/* Action Cards: Game Selector (Rummy / Kazhutha), Create Room, Join Room, Offline Play */}
          <div className="space-y-3">
            {/* GAME SELECTOR TABS: RUMMY vs KAZHUTHA KALI */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-900 border border-slate-800 shadow-lg">
              <button
                type="button"
                onClick={() => setSelectedGame('rummy')}
                className={`py-2.5 px-3 rounded-xl font-black text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  selectedGame === 'rummy'
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-500 text-white shadow-lg ring-1 ring-emerald-300/60'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span className="text-base leading-none">🃏</span>
                <div className="text-left leading-tight">
                  <div>റമ്മി (Rummy)</div>
                  <div className="text-[9px] font-semibold opacity-80">13 Cards Indian</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedGame('kazhutha')}
                className={`py-2.5 px-3 rounded-xl font-black text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  selectedGame === 'kazhutha'
                    ? 'bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 text-slate-950 shadow-lg ring-1 ring-amber-200/80'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span className="text-base leading-none">🫏</span>
                <div className="text-left leading-tight">
                  <div>കഴുത കളി</div>
                  <div className="text-[9px] font-bold opacity-80">Kazhutha (Donkey)</div>
                </div>
              </button>
            </div>

            {/* Create Room Button */}
            <button
              onClick={() => setShowCreateModal(true)}
              className={`w-full py-4 px-4 rounded-2xl text-white font-black text-sm shadow-xl active:scale-95 transition-all flex items-center justify-between cursor-pointer ${
                selectedGame === 'kazhutha'
                  ? 'bg-gradient-to-r from-amber-600 via-orange-600 to-rose-600 hover:from-amber-500 hover:to-rose-500'
                  : 'bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-500 hover:to-teal-500'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center text-xl">
                  {selectedGame === 'kazhutha' ? '🫏' : <PlusCircle className="w-6 h-6 text-white" />}
                </div>
                <div className="text-left">
                  <div className="text-sm font-bold">
                    {selectedGame === 'kazhutha' ? 'Create Kazhutha Room (കഴുത റൂം)' : 'Create Private Room (റമ്മി റൂം)'}
                  </div>
                  <div className="text-[10px] text-white/85">
                    {selectedGame === 'kazhutha'
                      ? 'കൂട്ടുകാരുമായി ഓൺലൈൻ കഴുത കളി റൂം ഉണ്ടാക്കുക'
                      : 'റൂം ഉണ്ടാക്കുക (Blind / Open Joker, First/Mid Drop, Points)'}
                  </div>
                </div>
              </div>
              <Play className="w-4 h-4 fill-current opacity-80" />
            </button>

            {/* Join Room Box */}
            <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 shadow-lg">
              <div className="text-xs font-bold text-slate-300 mb-2 flex items-center gap-1.5">
                <LogIn className="w-4 h-4 text-amber-400" />
                Join Existing Room (റമ്മി / കഴുത കോഡ് അടിച്ച് കയറുക)
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                  placeholder="ROOM CODE"
                  maxLength={6}
                  className="flex-1 px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm font-mono font-bold tracking-widest text-amber-400 uppercase focus:outline-none focus:border-amber-500"
                />
                <button
                  onClick={handleJoinRoom}
                  disabled={!joinCodeInput.trim()}
                  className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-600 text-slate-950 font-black text-xs active:scale-95 transition-all cursor-pointer"
                >
                  Join
                </button>
              </div>
            </div>

            {/* Offline Solo Practice vs Bots (Supports BOTH Rummy & Kazhutha!) */}
            <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 shadow-lg space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className={`w-9 h-9 rounded-xl border flex items-center justify-center flex-shrink-0 ${
                    selectedGame === 'kazhutha'
                      ? 'bg-amber-950 text-amber-300 border-amber-700/60 text-lg'
                      : 'bg-indigo-950 text-indigo-400 border-indigo-800/50'
                  }`}>
                    {selectedGame === 'kazhutha' ? '🫏' : <Gamepad2 className="w-5 h-5" />}
                  </div>
                  <div className="text-left">
                    <div className="text-xs font-bold text-slate-100">
                      {selectedGame === 'kazhutha' ? 'Play Offline Kazhutha vs Bots' : 'Play Offline Rummy vs AI Bots'}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {selectedGame === 'kazhutha'
                        ? 'ഇന്റർനെറ്റ് ഇല്ലാതെ കഴുത കളി ബോട്ടുകൾക്കൊപ്പം കളിക്കാം'
                        : 'ബോട്ട് ലെവൽ തിരഞ്ഞെടുത്ത് ഓഫ്‌ലൈൻ റമ്മി കളിക്കാം'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    requestLandscapeLock();
                    setMode(selectedGame === 'kazhutha' ? 'offline_kazhutha' : 'offline');
                  }}
                  className={`px-4 py-2 rounded-xl text-white font-black text-xs shadow-md active:scale-95 transition-all cursor-pointer flex items-center gap-1 ${
                    selectedGame === 'kazhutha'
                      ? 'bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-slate-950'
                      : 'bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500'
                  }`}
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Play</span>
                </button>
              </div>

              {/* Bot Difficulty Selector Pills */}
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'easy', label: 'Easy', desc: 'തുടക്കക്കാർക്ക്' },
                  { id: 'medium', label: 'Medium', desc: 'സാധാരണ' },
                  { id: 'pro', label: 'Pro 🔥', desc: 'കടുത്ത കളി' }
                ].map(lvl => (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => setHostSettings({ ...hostSettings, botDifficulty: lvl.id })}
                    className={`py-1.5 px-2 rounded-xl border text-center transition-all cursor-pointer active:scale-95 ${
                      hostSettings.botDifficulty === lvl.id
                        ? lvl.id === 'pro'
                          ? 'bg-rose-950/90 border-rose-400 text-rose-200 ring-1 ring-rose-400/50'
                          : lvl.id === 'medium'
                          ? 'bg-amber-950/90 border-amber-400 text-amber-200 ring-1 ring-amber-400/50'
                          : 'bg-emerald-950/90 border-emerald-400 text-emerald-200 ring-1 ring-emerald-400/50'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-[11px] font-black leading-tight">{lvl.label}</div>
                    <div className="text-[9px] opacity-80">{lvl.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Footer Info */}
          <div className="mt-4 pt-2 border-t border-slate-900 text-center text-[10px] text-slate-400 flex items-center justify-center gap-2">
            <Wifi className="w-3 h-3 text-emerald-400" />
            <span>Supports Wi-Fi Hotspot Local Network & Online Play</span>
          </div>
        </div>
      )}

      {/* 2. CREATE ROOM MODAL (HOST SETTINGS FOR RUMMY OR KAZHUTHA) */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-2xl p-4 shadow-2xl flex flex-col max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Settings className={`w-5 h-5 ${selectedGame === 'kazhutha' ? 'text-amber-400' : 'text-emerald-400'}`} />
                <h3 className="font-black text-sm text-white">
                  {selectedGame === 'kazhutha' ? '🫏 Kazhutha Room (കഴുത സെറ്റിംഗ്സ്)' : '🃏 Rummy Room (റൂം സെറ്റിംഗ്സ്)'}
                </h3>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-white text-xs px-2 py-1 cursor-pointer"
              >
                Cancel
              </button>
            </div>

            <div className="space-y-3.5 my-3 text-xs">
              {selectedGame === 'rummy' && (
                <>
                  {/* 1. Joker Visibility Mode */}
                  <div>
                    <label className="font-bold text-slate-300 block mb-1">
                      1. Joker Visibility (ജോക്കർ കാണിക്കൽ)
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setHostSettings({ ...hostSettings, jokerMode: 'blind' })}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          hostSettings.jokerMode === 'blind'
                            ? 'bg-indigo-950 border-indigo-400 text-indigo-200 ring-1 ring-indigo-400/50'
                            : 'bg-slate-950 border-slate-800 text-slate-400'
                        }`}
                      >
                        <div className="font-bold flex items-center gap-1">
                          <EyeOff className="w-3.5 h-3.5 text-indigo-400" /> Blind Joker
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          സെറ്റ് ആയാൽ മാത്രം കാണാം
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setHostSettings({ ...hostSettings, jokerMode: 'open' })}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          hostSettings.jokerMode === 'open'
                            ? 'bg-emerald-950 border-emerald-400 text-emerald-200 ring-1 ring-emerald-400/50'
                            : 'bg-slate-950 border-slate-800 text-slate-400'
                        }`}
                      >
                        <div className="font-bold flex items-center gap-1">
                          <Eye className="w-3.5 h-3.5 text-emerald-400" /> Open Joker
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          എല്ലാവർക്കും തുടക്കത്തിലെ കാണാം
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* 2. Customizable First Drop & Middle Drop Points */}
                  <div className="grid grid-cols-2 gap-2.5 p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-bold text-slate-300 text-[11px]">First Drop</label>
                        <span className="text-[10px] text-amber-400 font-bold">{hostSettings.firstDrop}p</span>
                      </div>
                      <input
                        type="number"
                        min={5}
                        max={80}
                        value={hostSettings.firstDrop}
                        onChange={(e) => {
                          const v = Math.min(80, Math.max(0, parseInt(e.target.value) || 0));
                          setHostSettings({ ...hostSettings, firstDrop: v });
                        }}
                        className="w-full px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-white font-bold text-xs focus:outline-none focus:border-amber-400"
                      />
                      <div className="flex gap-1 mt-1.5">
                        {[10, 20, 25].map(pts => (
                          <button
                            key={pts}
                            type="button"
                            onClick={() => setHostSettings({ ...hostSettings, firstDrop: pts })}
                            className={`flex-1 py-0.5 rounded-md border text-[10px] font-bold cursor-pointer ${
                              hostSettings.firstDrop === pts
                                ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                                : 'bg-slate-900 border-slate-800 text-slate-400'
                            }`}
                          >
                            {pts}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-bold text-slate-300 text-[11px]">Middle Drop</label>
                        <span className="text-[10px] text-rose-400 font-bold">{hostSettings.middleDrop}p</span>
                      </div>
                      <input
                        type="number"
                        min={10}
                        max={80}
                        value={hostSettings.middleDrop}
                        onChange={(e) => {
                          const v = Math.min(80, Math.max(0, parseInt(e.target.value) || 0));
                          setHostSettings({ ...hostSettings, middleDrop: v });
                        }}
                        className="w-full px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-white font-bold text-xs focus:outline-none focus:border-rose-400"
                      />
                      <div className="flex gap-1 mt-1.5">
                        {[30, 40, 50].map(pts => (
                          <button
                            key={pts}
                            type="button"
                            onClick={() => setHostSettings({ ...hostSettings, middleDrop: pts })}
                            className={`flex-1 py-0.5 rounded-md border text-[10px] font-bold cursor-pointer ${
                              hostSettings.middleDrop === pts
                                ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                                : 'bg-slate-900 border-slate-800 text-slate-400'
                            }`}
                          >
                            {pts}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* 3. Elimination Max Points (Manual Input & Presets) */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-bold text-slate-300">
                        Match Elimination Points (എലിമിനേഷൻ പോയിന്റ്)
                      </label>
                      <span className="text-[10px] text-amber-400 font-bold">
                        {hostSettings.maxPoints === 0 ? 'Single Deal (1 Round)' : `${hostSettings.maxPoints} pts`}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 mb-2">
                      <div className="relative flex-1">
                        <input
                          type="number"
                          min={0}
                          max={1000}
                          value={hostSettings.maxPoints === 0 ? '' : hostSettings.maxPoints}
                          onChange={(e) => {
                            const val = e.target.value === '' ? 0 : Math.max(0, parseInt(e.target.value) || 0);
                            setHostSettings({ ...hostSettings, maxPoints: val });
                          }}
                          placeholder="Enter points (e.g. 101, 201, 300)"
                          className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white font-bold text-xs focus:outline-none focus:border-amber-400"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setHostSettings({ ...hostSettings, maxPoints: 0 })}
                        className={`px-3 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                          hostSettings.maxPoints === 0
                            ? 'bg-amber-500 text-slate-950 border-amber-400'
                            : 'bg-slate-950 border-slate-800 text-slate-400'
                        }`}
                      >
                        1 Round Only
                      </button>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5">
                      {[80, 101, 150, 201].map(pts => (
                        <button
                          key={pts}
                          type="button"
                          onClick={() => setHostSettings({ ...hostSettings, maxPoints: pts })}
                          className={`py-1 rounded-lg border text-center text-[11px] font-bold cursor-pointer ${
                            hostSettings.maxPoints === pts
                              ? 'bg-amber-500/20 text-amber-300 border-amber-500/60'
                              : 'bg-slate-950/60 border-slate-800 text-slate-400'
                          }`}
                        >
                          {pts} Pool
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {/* 4. Number of Players (Manual Input & Stepper) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-slate-300">
                    Number of Players (കളിക്കാരുടെ എണ്ണം: 2 - 6)
                  </label>
                  <span className="text-[10px] text-emerald-400 font-bold">
                    {hostSettings.maxPlayers} Players
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={2}
                    max={6}
                    value={hostSettings.maxPlayers}
                    onChange={(e) => {
                      const val = Math.min(6, Math.max(2, parseInt(e.target.value) || 2));
                      setHostSettings({ ...hostSettings, maxPlayers: val });
                    }}
                    className="w-20 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white font-bold text-xs text-center focus:outline-none focus:border-emerald-400"
                  />
                  <div className="flex-1 flex gap-1">
                    {[2, 3, 4, 5, 6].map(num => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setHostSettings({ ...hostSettings, maxPlayers: num })}
                        className={`flex-1 py-1.5 rounded-xl border text-center font-bold text-xs ${
                          hostSettings.maxPlayers === num
                            ? 'bg-emerald-600 text-white border-emerald-400'
                            : 'bg-slate-950 border-slate-800 text-slate-400'
                        }`}
                      >
                        {num}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 5. Deck Count (ഡെക്ക് എണ്ണം) */}
              <div>
                <label className="font-bold text-slate-300 block mb-1">
                  ഡെക്ക് എണ്ണം (Deck Count / Total Cards)
                </label>
                {selectedGame === 'kazhutha' ? (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setHostSettings({ ...hostSettings, deckCount: 1 })}
                      className={`p-2 rounded-xl border text-center font-bold text-xs cursor-pointer ${
                        hostSettings.deckCount !== 2
                          ? 'bg-amber-950 border-amber-400 text-amber-200 ring-1 ring-amber-400/50'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      1 Deck (52 cards)
                    </button>
                    <button
                      type="button"
                      onClick={() => setHostSettings({ ...hostSettings, deckCount: 2 })}
                      className={`p-2 rounded-xl border text-center font-bold text-xs cursor-pointer ${
                        hostSettings.deckCount === 2
                          ? 'bg-amber-950 border-amber-400 text-amber-200 ring-1 ring-amber-400/50'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      2 Decks (104 cards)
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setHostSettings({ ...hostSettings, deckCount: 2 })}
                      className={`p-2 rounded-xl border text-center font-bold text-xs cursor-pointer ${
                        hostSettings.deckCount === 2
                          ? 'bg-emerald-950 border-emerald-400 text-emerald-200 ring-1 ring-emerald-400/50'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      2 Decks (106 cards)
                    </button>
                    <button
                      type="button"
                      onClick={() => setHostSettings({ ...hostSettings, deckCount: 3 })}
                      className={`p-2 rounded-xl border text-center font-bold text-xs cursor-pointer ${
                        hostSettings.deckCount === 3
                          ? 'bg-emerald-950 border-emerald-400 text-emerald-200 ring-1 ring-emerald-400/50'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      3 Decks (159 cards)
                    </button>
                    <button
                      type="button"
                      onClick={() => setHostSettings({ ...hostSettings, deckCount: 1 })}
                      className={`p-2 rounded-xl border text-center font-bold text-xs cursor-pointer ${
                        hostSettings.deckCount === 1
                          ? 'bg-emerald-950 border-emerald-400 text-emerald-200 ring-1 ring-emerald-400/50'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      1 Deck (53 cards)
                    </button>
                  </div>
                )}
              </div>

              {/* 7. AI Bot Level (ബോട്ടുകളുടെ ലെവൽ) */}
              <div>
                <label className="font-bold text-slate-300 block mb-1">
                  🤖 AI Bot Difficulty (ബോട്ട് ലെവൽ)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'easy', label: 'Easy' },
                    { id: 'medium', label: 'Medium' },
                    { id: 'pro', label: 'Pro 🔥' }
                  ].map(lvl => (
                    <button
                      key={lvl.id}
                      type="button"
                      onClick={() => setHostSettings({ ...hostSettings, botDifficulty: lvl.id })}
                      className={`p-2 rounded-xl border text-center font-bold text-xs cursor-pointer ${
                        hostSettings.botDifficulty === lvl.id
                          ? 'bg-indigo-950 border-indigo-400 text-indigo-200 ring-1 ring-indigo-400/50'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      {lvl.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 6. Turn Timer (ടേൺ സമയം) & Lives (Rummy only) */}
              <div className={`grid ${selectedGame === 'rummy' ? 'grid-cols-2' : 'grid-cols-1'} gap-2 p-2.5 rounded-xl bg-slate-950/70 border border-slate-800`}>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-bold text-slate-300 text-[11px]">
                      ⏱️ Turn Time (സമയം)
                    </label>
                    <span className="text-[10px] text-amber-400 font-bold">
                      {hostSettings.turnTimeout}s
                    </span>
                  </div>
                  <select
                    value={hostSettings.turnTimeout}
                    onChange={(e) => setHostSettings({ ...hostSettings, turnTimeout: Number(e.target.value) })}
                    className="w-full p-2 bg-slate-900 border border-slate-700 rounded-xl text-white font-bold text-xs focus:outline-none focus:border-amber-400"
                  >
                    <option value={15}>15s (Fast)</option>
                    <option value={20}>20s</option>
                    <option value={30}>30s (Default)</option>
                    <option value={45}>45s</option>
                    <option value={60}>60s (Slow)</option>
                  </select>
                </div>

                {selectedGame === 'rummy' && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-bold text-slate-300 text-[11px]">
                        ❤️ Lives (ലൈഫുകൾ)
                      </label>
                      <span className="text-[10px] text-rose-400 font-bold">
                        {hostSettings.maxLives} Lives
                      </span>
                    </div>
                    <select
                      value={hostSettings.maxLives}
                      onChange={(e) => setHostSettings({ ...hostSettings, maxLives: Number(e.target.value) })}
                      className="w-full p-2 bg-slate-900 border border-slate-700 rounded-xl text-white font-bold text-xs focus:outline-none focus:border-rose-400"
                    >
                      <option value={3}>3 Lives</option>
                      <option value={5}>5 Lives (Default)</option>
                      <option value={7}>7 Lives</option>
                      <option value={10}>10 Lives</option>
                    </select>
                  </div>
                )}
              </div>
            </div>

            <button
              onClick={handleCreateRoom}
              className={`w-full mt-2 py-3 rounded-xl text-white font-black text-xs active:scale-95 transition-all shadow-lg cursor-pointer ${
                selectedGame === 'kazhutha'
                  ? 'bg-gradient-to-r from-amber-600 to-orange-500 hover:from-amber-500 hover:to-orange-400'
                  : 'bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400'
              }`}
            >
              {selectedGame === 'kazhutha' ? 'Confirm & Create Kazhutha Room' : 'Confirm & Create Rummy Room'}
            </button>
          </div>
        </div>
      )}

      {/* 3. LOBBY SCREEN */}
      {mode === 'lobby' && (
        <RoomLobby
          room={room}
          playerId={playerId}
          onStartGame={handleStartGame}
          onToggleReady={handleToggleReady}
          onUpdateName={handleNameChange}
          onAddBot={handleAddBot}
          onLeaveRoom={() => setShowQuitConfirmModal(true)}
        />
      )}

      {/* 4. ACTIVE GAME SCREEN (RUMMY OR KAZHUTHA KALI) */}
      {mode === 'playing' && room?.gameType === 'kazhutha' && (
        <KazhuthaTable
          room={room}
          playerId={playerId}
          onPlayCard={(cardId) => socket.emit('play_kazhutha_card', { roomCode: room.code, playerId, cardId })}
          onNextRound={handleNextRound}
          soundEnabled={soundOn}
          onToggleSound={() => {
            const newState = !soundOn;
            setSoundOn(newState);
            toggleSound(newState);
          }}
          onLeaveRoom={() => setShowQuitConfirmModal(true)}
        />
      )}

      {mode === 'playing' && room?.gameType !== 'kazhutha' && (
        <>
          <GameTable
            room={room}
            playerId={playerId}
            onDrawCard={handleDrawCard}
            onDiscardCard={handleDiscardCard}
            onDropRound={handleDropRound}
            onDeclareHand={handleDeclareHand}
            onUpdateGroups={handleUpdateGroups}
            onApproveShow={() => socket.emit('approve_show', { roomCode: room.code, playerId })}
            onPlayerLeaveOption={({ option }) => {
              if (option === 'remove') {
                exitToHomeCleanly();
              } else {
                socket.emit('player_leave_option', { roomCode: room.code, playerId, option });
              }
            }}
            onAddMidGamePlayer={({ name, isBot, initialScore }) => socket.emit('add_midgame_player', { roomCode: room.code, name, isBot, initialScore })}
            onNextRound={handleNextRound}
            onOpenScoreboard={() => setShowScoreboard(true)}
            soundEnabled={soundOn}
            onToggleSound={() => {
              const newState = !soundOn;
              setSoundOn(newState);
              toggleSound(newState);
            }}
            onLeaveRoom={() => setShowQuitConfirmModal(true)}
          />

          <ScoreBoard
            isOpen={showScoreboard}
            onClose={() => setShowScoreboard(false)}
            room={room}
            players={room?.players}
            roundHistory={room?.roundHistory}
            maxPoints={room?.settings?.maxPoints}
          />
        </>
      )}

      {/* 5. OFFLINE SOLO MODES (RUMMY & KAZHUTHA) */}
      {mode === 'offline' && (
        <OfflineGame
          onExit={() => setShowQuitConfirmModal(true)}
          initialSettings={hostSettings}
          playerName={playerName}
        />
      )}

      {mode === 'offline_kazhutha' && (
        <OfflineKazhutha
          onExit={() => setShowQuitConfirmModal(true)}
          initialSettings={{ ...hostSettings, deckCount: 1 }}
          playerName={playerName}
        />
      )}

      {/* QUIT GAME CONFIRMATION MODAL (Intercepts Back button & Exit click) */}
      {showQuitConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
          <div className="w-full max-w-sm bg-slate-900 border-2 border-slate-700 rounded-3xl p-5 shadow-2xl flex flex-col gap-3 text-center">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-500/20 text-rose-400 border border-rose-500/40 flex items-center justify-center shadow-inner">
              <LogOut className="w-6 h-6" />
            </div>

            <div>
              <h3 className="text-lg font-black text-white">കളി നിർത്തണോ? (Quit Game?)</h3>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                കളിയിൽ നിന്ന് പുറത്തുപോയി ഹോം സ്ക്രീനിലേക്ക് മടങ്ങണോ?
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                (Do you want to quit and return to the home screen?)
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleCancelQuit}
                className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold active:scale-95 transition-all cursor-pointer border border-slate-700"
              >
                അല്ല / No
              </button>
              <button
                type="button"
                onClick={handleConfirmQuit}
                className="py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-red-500 hover:from-rose-500 hover:to-red-400 text-white font-black text-xs shadow-lg active:scale-95 transition-all cursor-pointer"
              >
                അതെ / Yes (Quit)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
