import React, { useState, useEffect, useCallback } from 'react';
import usePersistentState from '../../hooks/usePersistentState';
import GameLayout from './GameLayout';
import styles from './tictactoe.module.css';
import {
  checkWinner,
  createBoard,
  getTurn,
  applyMove,
  chooseAiMove,
} from '../../apps/games/tictactoe/logic';

const SKINS = {
  classic: { X: 'X', O: 'O' },
  emoji: { X: '❌', O: '⭕' },
  animals: { X: '🐱', O: '🐶' },
  fruits: { X: '🍎', O: '🍌' },
};

const TicTacToe = ({ paused }) => {
  const [size, setSize] = useState(3);
  const [mode, setMode] = useState('classic');
  const [skin, setSkin] = useState('classic');
  const [level, setLevel] = useState('hard');
  const [board, setBoard] = useState(() => createBoard(3));
  const [player, setPlayer] = useState(null);
  const ai = player === 'X' ? 'O' : 'X';
  const { winner, line } = checkWinner(board, Math.sqrt(board.length), mode === 'misere');
  const winLine = line.length ? line : null;
  const aiThinking = player && !winner && getTurn(board) === ai;
  const status = winner === 'draw' ? 'Draw'
    : winner ? `${SKINS[skin][winner]} wins`
    : aiThinking ? 'AI thinking...' : `${SKINS[skin][player]}'s turn`;
  const [stats, setStats] = usePersistentState('tictactoeStats', {},
    (value) => value !== null && typeof value === 'object' && !Array.isArray(value));

  const variantKey = `${mode}-${size}`;
  const recordResult = useCallback(
    (res) => {
      setStats((prev) => {
        const cur = prev[variantKey] || { wins: 0, losses: 0, draws: 0 };
        const updated = {
          ...prev,
          [variantKey]: {
            wins: res === 'win' ? cur.wins + 1 : cur.wins,
            losses: res === 'loss' ? cur.losses + 1 : cur.losses,
            draws: res === 'draw' ? cur.draws + 1 : cur.draws,
          },
        };
        return updated;
      });
    },
    [variantKey, setStats]
  );

  const startGame = (p) => {
    setPlayer(p);
    setBoard(createBoard(size));
  };

  const handleClick = (idx) => {
    if (!player || aiThinking || winner || board[idx] || paused) return;
    setBoard(applyMove(board, idx, player));
  };

  useEffect(() => {
    if (!winner) return;
    recordResult(winner === 'draw' ? 'draw' : winner === player ? 'win' : 'loss');
  }, [winner, player, recordResult]);

  useEffect(() => {
    if (!aiThinking || paused) return;
    const timer = setTimeout(() => {
      const move = chooseAiMove(board, ai, { size, mode, difficulty: level });
      if (move >= 0) setBoard(applyMove(board, move, ai));
    }, 200);
    return () => clearTimeout(timer);
  }, [ai, aiThinking, board, level, mode, paused, size]);

  const currentSkin = SKINS[skin];
  const mark = (symbol) => (
    <span className={styles.mark} data-glyph={skin === 'classic' ? symbol : undefined}>
      {currentSkin[symbol]}
    </span>
  );
  const results = (
    <div className="text-center text-xs text-slate-300">
      <div>Stats for {mode} {size}×{size}:</div>
      <div>
        Wins: {stats[variantKey]?.wins || 0} | Losses: {stats[variantKey]?.losses || 0} | Draws: {stats[variantKey]?.draws || 0}
      </div>
    </div>
  );

  if (player === null) {
    return (
      <div className={styles.table}>
        <div className={styles.menu}>
          <div className="text-center text-lg font-semibold">Choose X or O</div>
          <div className={styles.choices}>
            {['X', 'O'].map((symbol) => (
              <div key={symbol} className="grid gap-1 text-center text-sm">
                <button type="button" className={styles.tile} onClick={() => startGame(symbol)}>
                  {mark(symbol)}
                </button>
                {symbol === 'X' ? 'Go first' : 'Go second'}
              </div>
            ))}
          </div>
          <div className={styles.settings}>
            <div>Size
              <select
                aria-label="Board size"
                value={size}
                onChange={(e) => setSize(parseInt(e.target.value, 10))}
                className="bg-gray-700 rounded p-1 ml-2"
              >
                <option value={3}>3×3</option>
                <option value={4}>4×4</option>
              </select>
            </div>
            <div>Mode
              <select
                aria-label="Game mode"
                value={mode}
                onChange={(e) => setMode(e.target.value)}
                className="bg-gray-700 rounded p-1 ml-2"
              >
                <option value="classic">Classic</option>
                <option value="misere">Misère ({size} in a row loses)</option>
              </select>
            </div>
            <div>AI Level
              <select
                aria-label="AI level"
                value={level}
                onChange={(e) => setLevel(e.target.value)}
                className="bg-gray-700 rounded p-1 ml-2"
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </div>
            <div>Skin
              <select
                aria-label="Skin"
                value={skin}
                onChange={(e) => setSkin(e.target.value)}
                className="bg-gray-700 rounded p-1 ml-2"
              >
                {Object.keys(SKINS).map((k) => (
                  <option key={k} value={k}>
                    {k.charAt(0).toUpperCase() + k.slice(1)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {results}
        </div>
      </div>
    );
  }

  return (
    <div className={styles.table}>
      <div className={styles.round}>
        <div className="text-lg font-semibold" aria-live="polite">
          {status}
        </div>
        <div className={styles.board}>
          <div
            className="absolute inset-0 grid gap-1"
            style={{ gridTemplateColumns: `repeat(${size},1fr)`, gridTemplateRows: `repeat(${size},1fr)` }}
          >
            {board.map((cell, idx) => (
              <button
                key={idx}
                aria-label={`Row ${Math.floor(idx / size) + 1}, column ${idx % size + 1}, ${cell || 'empty'}`}
                disabled={Boolean(cell || aiThinking || winner || paused)}
                className={styles.tile}
                data-won={winLine?.includes(idx) || undefined}
                onClick={() => handleClick(idx)}
              >
                {cell && mark(cell)}
              </button>
            ))}
          </div>
          {winLine && (
            <svg
              className="absolute top-0 left-0 w-full h-full pointer-events-none"
              viewBox={`0 0 ${size * 100} ${size * 100}`}
            >
              {(() => {
                const start = winLine[0];
                const end = winLine[winLine.length - 1];
                const sx = (start % size) * 100 + 50;
                const sy = Math.floor(start / size) * 100 + 50;
                const ex = (end % size) * 100 + 50;
                const ey = Math.floor(end / size) * 100 + 50;
                return (
                  <line
                    pathLength="1"
                    className={styles.line}
                    x1={sx}
                    y1={sy}
                    x2={ex}
                    y2={ey}
                    stroke="#ffe390"
                    strokeWidth="10"
                    strokeLinecap="round"
                  />
                );
              })()}
            </svg>
          )}
        </div>
        <div className="flex space-x-4">
          <button
            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded"
            onClick={() => startGame(player)}
          >
            Restart
          </button>
          <button
            className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded"
            onClick={() => startGame(null)}
          >
            Reset
          </button>
        </div>
        {results}
      </div>
    </div>
  );
};

export { checkWinner, minimax } from '../../apps/games/tictactoe/logic';

export default function TicTacToeApp({ windowMeta } = {}) {
  const isFocused = windowMeta?.isFocused ?? true;
  const [paused, setPaused] = useState(false);
  return (
    <GameLayout gameId="tictactoe" isFocused={isFocused} onPauseChange={setPaused}>
      <TicTacToe paused={paused || !isFocused} />
    </GameLayout>
  );
}
