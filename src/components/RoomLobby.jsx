import React, { useState, useEffect } from 'react';
import {
  Users,
  Copy,
  Check,
  Play,
  QrCode,
  Eye,
  EyeOff,
  UserCheck,
  Bot,
  Settings,
  Edit2,
  Wifi,
  Sparkles,
  RotateCcw
} from 'lucide-react';
import { hardRefreshApp } from '../utils/reload';

export default function RoomLobby({
  room,
  playerId,
  onStartGame,
  onToggleReady,
  onUpdateName,
  onAddBot,
  onLeaveRoom
}) {
  const [copied, setCopied] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [tempName, setTempName] = useState('');
  const [showQrModal, setShowQrModal] = useState(false);
  const [networkInfo, setNetworkInfo] = useState(null);

  const me = room?.players?.find(p => p.id === playerId);
  const isHost = me?.isHost;
  const isKazhutha = room?.gameType === 'kazhutha';

  useEffect(() => {
    if (me?.name) setTempName(me.name);
  }, [me?.name]);

  const copyRoomCode = () => {
    if (room?.code) {
      navigator.clipboard?.writeText(room.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleNameSave = () => {
    if (tempName.trim()) {
      onUpdateName(tempName.trim());
      setEditingName(false);
    }
  };

  const loadNetworkInfo = async () => {
    try {
      const res = await fetch(`/api/network-info?code=${room?.code || ''}`);
      if (res.ok) {
        const data = await res.json();
        setNetworkInfo(data);
        setShowQrModal(true);
      }
    } catch {
      setShowQrModal(true);
    }
  };

  const canStart =
    isHost &&
    room?.players?.length >= 2 &&
    room?.players?.every(p => p.isReady || p.isHost);

  return (
    <div className="flex-1 flex flex-col max-w-xl mx-auto w-full p-4 overflow-y-auto">
      {/* Title Header */}
      <div className="text-center my-2">
        <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-semibold uppercase tracking-wider mb-1 ${
          isKazhutha
            ? 'bg-amber-900/50 border-amber-500/40 text-amber-300'
            : 'bg-emerald-900/50 border-emerald-500/40 text-emerald-300'
        }`}>
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          {isKazhutha ? '🫏 Kazhutha Kali - Mullayi Palam' : 'Rummy - Mullayi Palam'}
        </div>
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-400">
          {isKazhutha ? 'കഴുത കളി - മുള്ളായി പാലം' : 'റമ്മി - മുള്ളായി പാലം'}
        </h1>
        <p className="text-xs text-slate-300 mt-0.5">
          {isKazhutha
            ? 'Kerala Donkey Card Game • Multiplayer & Local Hotspot'
            : '13 Cards Indian Rummy • Multiplayer & Local Hotspot'}
        </p>
      </div>

      {/* Room Code Card */}
      <div className="mt-3 p-4 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 border border-slate-700/80 shadow-xl flex items-center justify-between">
        <div>
          <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider">
            Room Code (റൂം കോഡ്)
          </span>
          <div className="text-2xl sm:text-3xl font-black text-amber-400 tracking-widest font-mono">
            {room?.code || '------'}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={copyRoomCode}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 text-xs font-medium active:scale-95 transition-all"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-amber-400" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <button
            onClick={loadNetworkInfo}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-800/60 hover:bg-emerald-700/80 text-emerald-200 border border-emerald-600/50 text-xs font-medium active:scale-95 transition-all"
            title="Scan Wi-Fi / Hotspot QR Code"
          >
            <QrCode className="w-4 h-4" />
            <span className="hidden sm:inline">Wi-Fi Join</span>
          </button>
          <button
            onClick={hardRefreshApp}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600 text-xs font-medium active:scale-95 transition-all"
            title="Hard Refresh / Update App (പുതിയ അപ്‌ഡേറ്റ് എടുക്കുക)"
          >
            <RotateCcw className="w-4 h-4 text-emerald-400" />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* Rules & Match Settings Summary */}
      <div className="mt-3 p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 text-xs">
        <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800 text-slate-300 font-semibold">
          <span className="flex items-center gap-1.5 text-amber-300">
            <Settings className="w-3.5 h-3.5" /> {isKazhutha ? 'Kazhutha Kali Rules' : 'Room Game Rules'}
          </span>
          <span className="text-slate-400 text-[11px]">
            {isKazhutha
              ? `${room?.settings?.deckCount || 1} Deck • Max ${room?.settings?.maxPlayers || 4} Players`
              : room?.settings?.maxPoints === 0
              ? 'Single Match (1 Round)'
              : `Pool Match (${room?.settings?.maxPoints} pts)`}
          </span>
        </div>

        {isKazhutha ? (
          <>
            <div className="grid grid-cols-3 gap-2 text-slate-300">
              <div className="p-2 rounded-xl bg-slate-800/50 border border-slate-700/40">
                <div className="text-slate-400 text-[10px]">Decks (കാർഡ്)</div>
                <div className="font-bold text-teal-300 mt-0.5">
                  {room?.settings?.deckCount || 1} Deck ({(room?.settings?.deckCount || 1) * 52})
                </div>
              </div>
              <div className="p-2 rounded-xl bg-slate-800/50 border border-slate-700/40">
                <div className="text-slate-400 text-[10px]">Turn Timer</div>
                <div className="font-bold text-amber-300 mt-0.5">⏱️ {room?.settings?.turnTimeout || 25}s</div>
              </div>
              <div className="p-2 rounded-xl bg-slate-800/50 border border-slate-700/40">
                <div className="text-slate-400 text-[10px]">AI Bot Level</div>
                <div className="font-bold text-indigo-300 mt-0.5 uppercase">🤖 {room?.settings?.botDifficulty || 'medium'}</div>
              </div>
            </div>
            <div className="mt-2 text-[11px] text-amber-200 bg-amber-950/40 border border-amber-800/40 p-2 rounded-xl">
              🫏 <b>നിയമം:</b> ♠ A ഉള്ളയാൾ കളി തുടങ്ങും. ഒരേ സ്യൂട്ട് ഇല്ലെങ്കിൽ ഏത് കാർഡ് ഇട്ടും <b>വെട്ടാം (Vettu)</b> — അപ്പോൾ ഏറ്റവും വലിയ കാർഡ് ഇട്ടയാൾ എല്ലാം എടുക്കണം. കയ്യിലെ കാർഡുകൾ ആദ്യം തീർത്ത് രക്ഷപ്പെടൂ!
            </div>
          </>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-slate-300">
              <div className="p-2 rounded-xl bg-slate-800/50 border border-slate-700/40">
                <div className="text-slate-400 text-[10px]">Joker Visibility</div>
                <div className="font-bold flex items-center gap-1 mt-0.5">
                  {room?.settings?.jokerMode === 'blind' ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5 text-indigo-400" />
                      <span className="text-indigo-300">Blind Joker (രഹസ്യം)</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-300">Open Joker (തുറന്നത്)</span>
                    </>
                  )}
                </div>
              </div>
              <div className="p-2 rounded-xl bg-slate-800/50 border border-slate-700/40">
                <div className="text-slate-400 text-[10px]">First / Middle Drop</div>
                <div className="font-bold text-amber-300 mt-0.5">
                  {room?.settings?.firstDrop} / {room?.settings?.middleDrop} pts
                </div>
              </div>
              <div className="p-2 rounded-xl bg-slate-800/50 border border-slate-700/40">
                <div className="text-slate-400 text-[10px]">Elimination Max</div>
                <div className="font-bold text-rose-300 mt-0.5">
                  {room?.settings?.maxPoints > 0 ? `${room?.settings?.maxPoints} pts` : 'No Pool (1 Game)'}
                </div>
              </div>
              <div className="p-2 rounded-xl bg-slate-800/50 border border-slate-700/40">
                <div className="text-slate-400 text-[10px]">Decks (കാർഡുകൾ)</div>
                <div className="font-bold text-teal-300 mt-0.5">
                  {room?.settings?.deckCount || 2} Decks ({(room?.settings?.deckCount || 2) * 53} cards)
                </div>
              </div>
              <div className="p-2 rounded-xl bg-slate-800/50 border border-slate-700/40">
                <div className="text-slate-400 text-[10px]">Turn Timer (സമയം)</div>
                <div className="font-bold text-amber-300 mt-0.5 flex items-center gap-1">
                  <span>⏱️ {room?.settings?.turnTimeout || 30}s</span>
                </div>
              </div>
              <div className="p-2 rounded-xl bg-slate-800/50 border border-slate-700/40">
                <div className="text-slate-400 text-[10px]">Lives (ലൈഫുകൾ)</div>
                <div className="font-bold text-rose-300 mt-0.5 flex items-center gap-1">
                  <span>❤️ {room?.settings?.maxLives || 5} Lives</span>
                </div>
              </div>
            </div>
            {room?.settings?.jokerMode === 'blind' && (
              <div className="mt-2 text-[11px] text-indigo-300 bg-indigo-950/40 border border-indigo-800/40 p-2 rounded-xl">
                💡 <b>Blind Joker നിയമം:</b> Joker കാണാൻ player pure sequence ഉണ്ടാക്കി, വലിച്ചതിന് ശേഷം ഒരു കാർഡ് ഒഴിവാക്കി കയ്യിൽ കൃത്യം 13 കാർഡ് ആകുമ്പോൾ മാത്രം Joker reveal ആകും!
              </div>
            )}
          </>
        )}
      </div>

      {/* Players List */}
      <div className="mt-3 flex-1 flex flex-col">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-300 px-1 mb-2">
          <span className="flex items-center gap-1.5">
            <Users className="w-4 h-4 text-emerald-400" />
            Players ({room?.players?.length || 0}/{room?.settings?.maxPlayers || 4})
          </span>
          {isHost && room?.players?.length < room?.settings?.maxPlayers && (
            <button
              onClick={onAddBot}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-900/60 hover:bg-indigo-800 text-indigo-200 border border-indigo-700/50 text-[11px] font-medium transition-all"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>+ Add Bot</span>
            </button>
          )}
        </div>

        <div className="space-y-2">
          {room?.players?.map((player) => {
            const isMe = player.id === playerId;
            return (
              <div
                key={player.id}
                className={`p-3 rounded-2xl border flex items-center justify-between transition-all ${
                  isMe
                    ? 'bg-slate-800/90 border-emerald-500/50 shadow-md ring-1 ring-emerald-500/20'
                    : 'bg-slate-900/70 border-slate-800'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-sm ${
                      player.isBot
                        ? 'bg-indigo-950 text-indigo-300 border border-indigo-700/60'
                        : isMe
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {player.isBot ? '🤖' : player.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      {isMe && editingName ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            value={tempName}
                            onChange={(e) => setTempName(e.target.value)}
                            className="px-2 py-0.5 text-xs bg-slate-950 border border-emerald-500 rounded text-white w-28 focus:outline-none"
                            maxLength={16}
                            autoFocus
                          />
                          <button
                            onClick={handleNameSave}
                            className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] rounded font-bold"
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        <>
                          <span className="font-bold text-slate-100 text-xs sm:text-sm">
                            {player.name}
                          </span>
                          {isMe && (
                            <button
                              onClick={() => setEditingName(true)}
                              className="text-slate-400 hover:text-emerald-400 p-0.5"
                              title="Change your name"
                            >
                              <Edit2 className="w-3 h-3" />
                            </button>
                          )}
                        </>
                      )}
                      {player.isHost && (
                        <span className="px-1.5 py-0.2 rounded bg-amber-950/80 border border-amber-600/50 text-amber-300 text-[10px] font-bold">
                          HOST
                        </span>
                      )}
                      {isMe && !player.isHost && (
                        <span className="text-[10px] text-emerald-400 font-semibold">(You)</span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {player.isBot ? 'AI Bot Player' : 'Live Player'}
                    </div>
                  </div>
                </div>

                <div>
                  {player.isHost ? (
                    <span className="px-2.5 py-1 rounded-xl bg-amber-500/20 text-amber-300 text-xs font-bold border border-amber-500/30">
                      Room Host
                    </span>
                  ) : player.isReady ? (
                    <span className="px-2.5 py-1 rounded-xl bg-emerald-500/20 text-emerald-300 text-xs font-bold border border-emerald-500/30 flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5" /> Ready
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 rounded-xl bg-slate-800 text-slate-400 text-xs font-medium border border-slate-700">
                      Not Ready
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Action Controls */}
      <div className="mt-4 pt-3 border-t border-slate-800 flex gap-2">
        {!isHost && (
          <button
            onClick={() => onToggleReady(!me?.isReady)}
            className={`flex-1 py-3 px-4 rounded-xl font-bold text-sm transition-all active:scale-95 flex items-center justify-center gap-2 ${
              me?.isReady
                ? 'bg-amber-600 hover:bg-amber-500 text-white'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            <span>{me?.isReady ? 'Cancel Ready' : 'I am Ready (തയ്യാറാണ്)'}</span>
          </button>
        )}

        {isHost && (
          <button
            onClick={onStartGame}
            disabled={!canStart}
            className={`flex-1 py-3 px-4 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 shadow-lg ${
              canStart
                ? 'bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white cursor-pointer active:scale-95 ring-2 ring-emerald-400/40'
                : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
            }`}
          >
            <Play className="w-4 h-4 fill-current" />
            <span>
              {room?.players?.length < 2
                ? 'Need 2+ Players to Start'
                : !room?.players?.every(p => p.isReady || p.isHost)
                ? 'Waiting for Players to Ready'
                : 'Start Game (കളി തുടങ്ങുക)'}
            </span>
          </button>
        )}

        <button
          onClick={onLeaveRoom}
          className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-rose-950/60 hover:text-rose-300 hover:border-rose-700/50 text-slate-400 border border-slate-700 font-semibold text-xs active:scale-95 transition-all"
        >
          Exit
        </button>
      </div>

      {/* Local Wi-Fi / Hotspot QR Modal */}
      {showQrModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-2xl p-5 shadow-2xl text-center">
            <div className="flex items-center justify-center gap-2 text-emerald-400 font-bold mb-2">
              <Wifi className="w-5 h-5" />
              <span>Same Wi-Fi / Hotspot Connect</span>
            </div>
            <p className="text-xs text-slate-300 mb-4 leading-relaxed">
              മറ്റുള്ളവരുടെ മൊബൈലിൽ ഇന്റർനെറ്റ് ഇല്ലെങ്കിലും, ഒരേ Wi-Fi അല്ലെങ്കിൽ ഫോൺ Hotspot കണക്ട് ചെയ്ത ശേഷം ഈ QR Code ക്യാമറ വെച്ച് സ്കാൻ ചെയ്താൽ കളിയിൽ ചേരാം!
            </p>

            {networkInfo?.qrCode ? (
              <div className="bg-white p-3 rounded-2xl inline-block shadow-inner mb-3">
                <img src={networkInfo.qrCode} alt="QR Code" className="w-48 h-48 mx-auto" />
              </div>
            ) : (
              <div className="py-8 text-slate-400 text-xs">Generating QR...</div>
            )}

            <div className="text-xs font-mono text-emerald-300 bg-slate-950 p-2 rounded-xl border border-slate-800 select-all mb-4">
              {networkInfo?.url || 'http://localhost:3000'}
            </div>

            <button
              onClick={() => setShowQrModal(false)}
              className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
