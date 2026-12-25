import React, { useState, useEffect, useRef, useCallback } from 'react';
import usePersistentState from '../../hooks/usePersistentState';
import GameLayout from './GameLayout';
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
  const lineRef = useRef(null);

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

  useEffect(() => {
    if (winLine && lineRef.current?.getTotalLength) {
      const line = lineRef.current;
      const length = line.getTotalLength();
      line.style.transition = 'none';
      line.style.strokeDasharray = String(length);
      line.style.strokeDashoffset = String(length);
      const frame = requestAnimationFrame(() => {
        line.style.transition = 'stroke-dashoffset 0.5s ease';
        line.style.strokeDashoffset = '0';
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [winLine]);

  const currentSkin = SKINS[skin];

  if (player === null) {
    return (
      <div className="h-full w-full flex flex-col items-center overflow-auto bg-ub-cool-grey text-white p-4">
        <div className="mb-4">Size:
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
        <div className="mb-4">Mode:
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
        <div className="mb-4">AI Level:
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
        <div className="mb-4">Skin:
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
        <div className="mb-4">Choose X or O</div>
        <div className="flex space-x-4">
          <button
            className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded"
            onClick={() => startGame('X')}
          >
            {currentSkin.X}
          </button>
          <button
            className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded"
            onClick={() => startGame('O')}
          >
            {currentSkin.O}
          </button>
        </div>
        <div className="mt-4 text-sm">
          <div>Stats for {mode} {size}×{size}:</div>
          <div>
            Wins: {stats[variantKey]?.wins || 0} | Losses: {stats[variantKey]?.losses || 0} | Draws: {stats[variantKey]?.draws || 0}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full w-full flex flex-col items-center overflow-auto bg-ub-cool-grey text-white p-4">
      <div className="mb-2" aria-live="polite">
        {status}
      </div>
      <div className="relative aspect-square max-w-full shrink-0" style={{ width: `${size * 4.5}rem` }}>
        <div
          className="absolute inset-0 grid gap-px bg-gray-500"
          style={{ gridTemplateColumns: `repeat(${size},1fr)`, gridTemplateRows: `repeat(${size},1fr)` }}
        >
          {board.map((cell, idx) => (
            <button
              key={idx}
              aria-label={`Row ${Math.floor(idx / size) + 1}, column ${idx % size + 1}, ${cell || 'empty'}`}
              disabled={Boolean(cell || aiThinking || winner || paused)}
              className="w-full h-full flex items-center justify-center bg-gray-700 text-5xl"
              onClick={() => handleClick(idx)}
            >
              {cell ? currentSkin[cell] : ''}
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
                  ref={lineRef}
                  x1={sx}
                  y1={sy}
                  x2={ex}
                  y2={ey}
                  stroke="red"
                  strokeWidth="10"
                  strokeLinecap="round"
                />
              );
            })()}
          </svg>
        )}
      </div>
      <div className="flex space-x-4 mt-4">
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
      <div className="mt-4 text-sm">
        <div>Stats for {mode} {size}×{size}:</div>
        <div>
          Wins: {stats[variantKey]?.wins || 0} | Losses: {stats[variantKey]?.losses || 0} | Draws: {stats[variantKey]?.draws || 0}
        </div>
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
