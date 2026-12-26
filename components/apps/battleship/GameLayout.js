import React from 'react';
import ShipPalette from './components/ShipPalette';

const toastAccent = {
  info: 'from-cyan-500/90 via-sky-500/70 to-blue-500/60 border-cyan-300/70',
  success: 'from-emerald-500/90 via-teal-500/70 to-cyan-500/60 border-emerald-300/70',
  warning: 'from-amber-500/90 via-orange-500/70 to-yellow-500/60 border-amber-300/70',
  error: 'from-rose-600/90 via-red-600/80 to-orange-600/60 border-rose-300/70',
};

const StatPill = ({ label, value }) => (
  <div className="flex flex-col rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs uppercase tracking-wide">
    <span className="text-[10px] text-white/60">{label}</span>
    <span className="text-lg font-semibold text-white">{value}</span>
  </div>
);

const GameLayout = ({
  children,
  difficulty,
  onDifficultyChange,
  mode,
  onModeChange,
  onRestart,
  stats,
  showGuessHeat,
  onToggleGuessHeat,
  showAiHeat,
  onToggleAiHeat,
  salvo,
  onSalvoChange,
  fog,
  onFogChange,
  noTouch,
  onNoTouchChange,
  colorblind,
  onColorblindChange,
  toast,
  onDismissToast,
  ships,
  onRotateShip,
  onSelectShip,
  selectedShipId,
  phase,
  battleLog,
  onResetStats,
  helpStats,
}) => {
  const panel = React.useRef(null);
  const stage = React.useRef(null);
  React.useEffect(() => {
    if (stage.current) stage.current.scrollTop = 0;
  }, [phase]);

  const toastClass = toast ? toastAccent[toast.type] ?? toastAccent.info : '';

  return (
    <div ref={stage} className="flex h-full w-full flex-col items-center gap-2 overflow-auto bg-gradient-to-br from-slate-900 via-slate-950 to-cyan-950 p-2 font-ubuntu text-white">
      <div className="flex w-full max-w-5xl items-center gap-2">
        {toast ? (
          <div role="status" aria-live="assertive" className={`flex flex-1 items-center justify-between rounded-lg border bg-slate-900 px-2 py-1 text-xs ${toastClass}`}>
            <div>
              <strong className="sr-only">{toast.title}</strong>
              {toast.message}
            </div>
            <button type="button" className="ml-1 rounded px-2 py-1 hover:bg-white/10" onClick={onDismissToast}>
              Close
            </button>
          </div>
        ) : (
          <p className="flex-1 text-sm text-cyan-100">
            {phase === 'placement' ? 'Move ships or start now.' : phase === 'done' ? 'Battle complete' : 'Select targets, then fire.'}
          </p>
        )}
        <button
          type="button"
          className="rounded border border-cyan-300/40 bg-cyan-950 px-3 py-1 text-sm"
          onClick={() => {
            stage.current.scrollTop += panel.current.getBoundingClientRect().top - stage.current.getBoundingClientRect().top;
            panel.current.focus({ preventScroll: true });
          }}
        >
          Options
        </button>
      </div>
      <div className="flex w-full max-w-5xl flex-col items-center gap-2">{children}</div>

      <section ref={panel} tabIndex={-1} aria-label="Game options" className="w-full max-w-5xl space-y-3 rounded-3xl border border-white/10 bg-slate-900/60 p-4 shadow-[0_30px_60px_rgba(5,12,40,0.45)] backdrop-blur-xl">
        <button type="button" className="rounded bg-cyan-900 px-3 py-2 text-sm" onClick={() => {
          stage.current.scrollTop = 0;
          stage.current.querySelector('button')?.focus({ preventScroll: true });
        }}>
          Back to board
        </button>
        <div className="flex flex-wrap items-start gap-3">
          <div className="grid min-w-0 flex-[2_1_23rem] gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,10rem),1fr))]">
            <label className="flex flex-col rounded-xl border border-white/10 bg-white/5 p-3 text-xs uppercase tracking-wide text-white/70">
              <span className="mb-1">Game Mode</span>
              <select
                className="rounded-lg border border-white/20 bg-slate-950/80 px-3 py-2 text-base font-semibold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                value={mode}
                onChange={(e) => onModeChange(e.target.value)}
              >
                <option value="ai">Vs AI</option>
                <option value="hotseat">Local two-player (hotseat)</option>
              </select>
            </label>
            <label className="flex flex-col rounded-xl border border-white/10 bg-white/5 p-3 text-xs uppercase tracking-wide text-white/70">
              <span className="mb-1">Difficulty</span>
              <select
                className="rounded-lg border border-white/20 bg-slate-950/80 px-3 py-2 text-base font-semibold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                value={difficulty}
                onChange={(e) => onDifficultyChange(e.target.value)}
                disabled={mode !== 'ai'}
              >
                <option value="easy">Easy — Patrol AI</option>
                <option value="medium">Medium — Tactical AI</option>
                <option value="hard">Hard — Monte Carlo AI</option>
              </select>
            </label>
            <div className="flex flex-wrap content-center items-stretch gap-2 rounded-xl border border-white/10 bg-white/5 p-3">
              <button
                type="button"
                className="min-h-11 flex-[1_0_7rem] rounded-lg bg-gradient-to-br from-cyan-500/90 to-blue-600/90 px-3 py-2 text-sm font-semibold uppercase tracking-wide shadow-lg transition hover:from-cyan-400 hover:to-blue-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
                onClick={onRestart}
              >
                Reset Grid
              </button>
              <button
                type="button"
                className="min-h-11 flex-[1_0_7rem] rounded-lg border border-cyan-400/60 bg-slate-950/70 px-3 py-2 text-sm font-semibold uppercase tracking-wide text-cyan-200 transition hover:bg-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
                onClick={() => onToggleGuessHeat(!showGuessHeat)}
                disabled={mode !== 'ai'}
              >
                {showGuessHeat ? 'Hide Targeting Heatmap' : 'Show Targeting Heatmap'}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/5 p-3 text-sm">
              <div className="flex items-center gap-2 rounded-lg border border-white/20 bg-slate-950/60 px-3 py-2">
                <input
                  id="battleship-salvo"
                  type="checkbox"
                  className="h-4 w-4 accent-cyan-400"
                  checked={salvo}
                  onChange={(e) => onSalvoChange(e.target.checked)}
                  aria-label="Toggle salvo mode"
                />
                <label htmlFor="battleship-salvo" className="cursor-pointer text-sm text-white/80">
                  Salvo Mode
                </label>
              </div>
              <div className="flex items-center gap-2 rounded-lg border border-white/20 bg-slate-950/60 px-3 py-2">
                <input
                  id="battleship-heat-ai"
                  type="checkbox"
                  className="h-4 w-4 accent-cyan-400"
                  checked={showAiHeat}
                  onChange={(e) => onToggleAiHeat(e.target.checked)}
                  aria-label="Toggle enemy prediction heatmap"
                  disabled={mode !== 'ai'}
                />
                <label htmlFor="battleship-heat-ai" className="cursor-pointer text-sm text-white/80">
                  Enemy prediction heatmap (cheat)
                </label>
              </div>
              <div className="flex items-center gap-2 rounded-lg border border-white/20 bg-slate-950/60 px-3 py-2">
                <input
                  id="battleship-no-touch"
                  type="checkbox"
                  className="h-4 w-4 accent-cyan-400"
                  checked={noTouch}
                  onChange={(e) => onNoTouchChange(e.target.checked)}
                  aria-label="Toggle no-touch adjacency rule"
                />
                <label htmlFor="battleship-no-touch" className="cursor-pointer text-sm text-white/80">
                  Enforce No-Touch Rule
                </label>
              </div>
              <div className="flex items-center gap-2 rounded-lg border border-white/20 bg-slate-950/60 px-3 py-2">
                <input
                  id="battleship-fog"
                  type="checkbox"
                  className="h-4 w-4 accent-cyan-400"
                  checked={fog}
                  onChange={(e) => onFogChange(e.target.checked)}
                  aria-label="Toggle fog of war"
                />
                <label htmlFor="battleship-fog" className="cursor-pointer text-sm text-white/80">
                  Hide my fleet during battle
                </label>
              </div>
              <div className="flex items-center gap-2 rounded-lg border border-white/20 bg-slate-950/60 px-3 py-2">
                <input
                  id="battleship-colorblind"
                  type="checkbox"
                  className="h-4 w-4 accent-cyan-400"
                  checked={colorblind}
                  onChange={(e) => onColorblindChange(e.target.checked)}
                  aria-label="Toggle colorblind assist"
                />
                <label htmlFor="battleship-colorblind" className="cursor-pointer text-sm text-white/80">
                  Colorblind Assist
                </label>
              </div>
            </div>
          </div>
          <div className="flex min-w-0 flex-[1_1_12rem] flex-col gap-2 rounded-2xl border border-white/10 bg-gradient-to-br from-slate-950/90 via-slate-900/70 to-slate-950/90 p-3">
            <p className="text-xs uppercase tracking-wide text-white/60">Battle Brief</p>
            <div className="flex flex-wrap gap-2">
              <StatPill label="Wins" value={stats?.wins ?? 0} />
              <StatPill label="Losses" value={stats?.losses ?? 0} />
              <StatPill label="Shots" value={stats?.shotsFired ?? 0} />
              <StatPill label="Hit rate" value={`${helpStats?.hitRate ?? 0}%`} />
              <StatPill label="Avg turns" value={helpStats?.avgTurns ?? 0} />
              <StatPill label="Phase" value={phase === 'placement' ? 'Deployment' : phase === 'battle' ? 'Engagement' : 'Debrief'} />
            </div>
            {battleLog ? (
              <p className="text-xs text-white/70">
                Last result: <span className="font-semibold text-white">{battleLog.lastResult ? battleLog.lastResult : '—'}</span>
                {battleLog.lastPlayed ? (
                  <span className="ml-1 text-white/60">
                    ({new Date(battleLog.lastPlayed).toLocaleString()})
                  </span>
                ) : null}
              </p>
            ) : null}
            <p className="text-xs text-white/70">
              Current streak: <span className="font-semibold text-white">{stats?.currentStreak ?? 0}</span>{' '}
              · Best: <span className="font-semibold text-white">{stats?.bestStreak ?? 0}</span>
            </p>
            <div className="flex items-center gap-2 text-xs text-white/70">
              <span>Hotseat wins:</span>
              <span className="font-semibold text-white">P1 {stats?.player1Wins ?? 0}</span>
              <span className="font-semibold text-white">P2 {stats?.player2Wins ?? 0}</span>
            </div>
            <button
              type="button"
              className="rounded-lg border border-rose-300/40 bg-rose-500/10 px-3 py-1 text-xs uppercase tracking-wide text-rose-100 transition hover:bg-rose-500/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
              onClick={onResetStats}
            >
              Reset stats
            </button>
          </div>
        </div>

        <ShipPalette
          ships={ships}
          selectedShipId={selectedShipId}
          onSelectShip={onSelectShip}
          onRotateShip={onRotateShip}
        />

        <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-xs text-white/70">
          <p className="mb-2 text-xs uppercase tracking-wide text-cyan-200/80">Controls</p>
          <ul className="space-y-1">
            <li><strong>Keyboard:</strong> arrows move cursor, Enter selects/place, R rotates, F fires, Esc clears selection.</li>
            <li><strong>Touch:</strong> tap ship to select, tap grid to place/target, use Rotate and Fire buttons.</li>
            <li><strong>Mouse:</strong> drag ships to place, click cells to target.</li>
          </ul>
        </div>
      </section>

    </div>
  );
};

export default GameLayout;
