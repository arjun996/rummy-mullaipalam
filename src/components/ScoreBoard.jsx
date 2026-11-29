import React from 'react';
import { X, Trophy, AlertTriangle, ShieldCheck } from 'lucide-react';

export default function ScoreBoard({ isOpen, onClose, room, players = [], roundHistory = [], maxPoints = 101 }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/75 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-lg bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-4 py-3 bg-slate-800/80 border-b border-slate-700/80 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-400" />
            <div>
              <h3 className="font-bold text-slate-100 text-sm sm:text-base">Match Scoreboard (പോയിന്റ് പട്ടിക)</h3>
              <p className="text-[11px] text-slate-400">
                {maxPoints > 0 ? `Pool ${maxPoints} Points • Elimination at ${maxPoints}` : 'Single Round Match'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Current Standing Summary */}
        <div className="p-3 bg-slate-950/60 border-b border-slate-800">
          <div className="text-xs font-semibold text-slate-400 mb-2 uppercase tracking-wider">
            Current Standings (നിലവിലെ സ്ഥിതി)
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {players.map((p, idx) => {
              const effectiveMax = (maxPoints && Number(maxPoints) > 0) ? Number(maxPoints) : 80;
              const isEliminated = p.status === 'eliminated' || (maxPoints > 0 && p.score >= effectiveMax);
              return (
                <div
                  key={p.id || idx}
                  className={`p-2 rounded-xl border flex flex-col justify-between ${
                    isEliminated
                      ? 'bg-rose-950/20 border-rose-800/40 text-rose-300'
                      : p.status === 'dropped'
                      ? 'bg-amber-950/20 border-amber-800/40 text-amber-300'
                      : 'bg-emerald-950/20 border-emerald-800/40 text-emerald-200'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs truncate max-w-[70px]">{p.name}</span>
                    {isEliminated ? (
                      <span className="text-[9px] px-1 bg-rose-900/60 text-rose-300 rounded font-bold">OUT (MAX)</span>
                    ) : (
                      <span className="text-[9px] px-1 bg-emerald-900/60 text-emerald-300 rounded font-bold">IN</span>
                    )}
                  </div>
                  <div className="mt-1 flex items-baseline justify-between">
                    <span className="text-[10px] text-slate-400">Total:</span>
                    <span className={`text-base font-extrabold ${isEliminated ? 'text-rose-400' : 'text-slate-100'}`}>
                      {p.score} <span className="text-[10px] font-normal">pts</span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Round by Round History Table */}
        <div className="flex-1 overflow-y-auto p-3">
          <div className="text-xs font-semibold text-slate-400 mb-2 uppercase tracking-wider">
            Round-by-Round Breakdown
          </div>

          {roundHistory.length === 0 ? (
            <div className="py-8 text-center text-slate-500 text-xs">
              No rounds completed yet. Points will record after each round!
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-800">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-slate-800/60 text-slate-400 text-[11px] uppercase border-b border-slate-800">
                  <tr>
                    <th className="py-2 px-3">Round</th>
                    <th className="py-2 px-3">Winner</th>
                    {players.map(p => (
                      <th key={p.id} className="py-2 px-3 text-center">{p.name}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {roundHistory.map((rh, rIdx) => (
                    <tr key={rIdx} className="hover:bg-slate-800/30">
                      <td className="py-2 px-3 font-bold text-slate-200">R{rh.round}</td>
                      <td className="py-2 px-3">
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                          <Trophy className="w-3 h-3 text-amber-400" />
                          {rh.winnerName}
                        </span>
                      </td>
                      {players.map(p => {
                        const rec = rh.scores?.find(s => s.playerId === p.id);
                        const pts = (rec && rec.roundPoints !== undefined && rec.roundPoints !== null) ? rec.roundPoints : '-';
                        return (
                          <td key={p.id} className="py-2 px-3 text-center font-mono">
                            <span
                              className={`px-1.5 py-0.5 rounded ${
                                pts === 0
                                  ? 'bg-emerald-900/60 text-emerald-300 font-bold'
                                  : Number(pts) >= 80
                                  ? 'bg-rose-900/60 text-rose-300 font-bold'
                                  : 'text-slate-300'
                              }`}
                            >
                              {pts}
                            </span>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-slate-950 border-t border-slate-800 flex justify-between items-center text-[11px] text-slate-400">
          <span>Winner is the last surviving player under {maxPoints || 'single match'} points.</span>
          <button
            onClick={onClose}
            className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-white rounded-lg font-medium"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
