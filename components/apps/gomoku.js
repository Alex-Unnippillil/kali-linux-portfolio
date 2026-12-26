import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import styles from './gomoku.module.css';
import GameLayout from './GameLayout';
import usePersistentState from '../../hooks/usePersistentState';
import {
  BOARD_SIZE,
  createEmptyBoard,
  checkWinner,
  isBoardFull,
  chooseAiMove,
  createDefaultStats,
  isGomokuStats,
  applyResultToStats,
  oppositePlayer,
  DIFFICULTIES,
} from '../../apps/games/gomoku/logic';

const PLAYER_LABELS = {
  black: 'Black',
  white: 'White',
};

const DIFFICULTY_LABELS = {
  casual: 'Casual',
  balanced: 'Balanced',
  advanced: 'Advanced',
};

const MODE_OPTIONS = [
  { id: 'ai', label: 'AI Match' },
  { id: 'local', label: 'Local (2 players)' },
];

const HUMAN_COLOR_OPTIONS = [
  { id: 'black', label: 'Play First (Black)' },
  { id: 'white', label: 'Play Second (White)' },
];

const coordinate = ({ row, col }) => `${String.fromCharCode(65 + col)}${row + 1}`;
const buildKey = (row, col) => `${row}-${col}`;

const Gomoku = ({ windowMeta } = {}) => {
  const isFocused = windowMeta?.isFocused ?? true;
  const [paused, setPaused] = useState(false);
  const [stats, setStats] = usePersistentState(
    'gomoku:stats',
    createDefaultStats,
    isGomokuStats,
  );
  const [mode, setMode] = usePersistentState(
    'gomoku:mode',
    'ai',
    (value) => value === 'ai' || value === 'local',
  );
  const [difficulty, setDifficulty] = usePersistentState(
    'gomoku:difficulty',
    'balanced',
    (value) => DIFFICULTIES.includes(value),
  );
  const [humanColor, setHumanColor] = usePersistentState(
    'gomoku:human',
    'black',
    (value) => value === 'black' || value === 'white',
  );
  const [soundEnabled, setSoundEnabled] = usePersistentState(
    'gomoku:sound',
    true,
    (value) => typeof value === 'boolean',
  );

  const [board, setBoard] = useState(() => createEmptyBoard());
  const [currentPlayer, setCurrentPlayer] = useState('black');
  const [winner, setWinner] = useState(null);
  const [winningLine, setWinningLine] = useState([]);
  const [message, setMessage] = useState('Black to move');
  const [lastMove, setLastMove] = useState(null);

  const aiColor = mode === 'ai' ? oppositePlayer(humanColor) : null;
  const aiThinking = currentPlayer === aiColor && !winner && isFocused && !paused;
  const audioRef = useRef(null);

  const winningCells = useMemo(() => {
    if (!winningLine || winningLine.length === 0) return new Set();
    return new Set(winningLine.map((cell) => buildKey(cell.row, cell.col)));
  }, [winningLine]);

  const layoutScore = mode === 'ai' ? stats.ai.streak : undefined;
  const layoutHighScore = stats.ai.bestStreak;

  useEffect(() => () => { audioRef.current?.close(); }, []);

  const playStoneSound = useCallback(() => {
    if (!soundEnabled || typeof window === 'undefined') return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    let ctx;
    try {
      ctx = audioRef.current || new Ctx();
    } catch {
      return;
    }
    audioRef.current = ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, ctx.currentTime);
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.2);
  }, [soundEnabled]);

  const resetBoard = useCallback(
    (nextPlayer = 'black') => {
      setBoard(createEmptyBoard());
      setCurrentPlayer(nextPlayer);
      setWinner(null);
      setWinningLine([]);
      setMessage(`${PLAYER_LABELS[nextPlayer]} to move`);
      setLastMove(null);
    },
    [],
  );

  useEffect(() => resetBoard('black'), [mode, humanColor, difficulty, resetBoard]);

  const finishRound = useCallback(
    (result) => {
      setWinner(result);
      if (result === 'draw') {
        setMessage('Draw game');
      } else {
        setMessage(`${PLAYER_LABELS[result]} wins!`);
      }
      setStats((prev) => applyResultToStats(prev, mode, result, humanColor));
    },
    [humanColor, mode, setStats],
  );

  const handleMove = useCallback(
    (row, col, player) => {
      if (winner || board[row][col] !== null) return;
      if (mode === 'ai' && aiColor && player !== humanColor && player !== aiColor) return;
      const nextBoard = board.map((r) => r.slice());
      nextBoard[row][col] = player;
      setBoard(nextBoard);
      setLastMove({ row, col, player });
      playStoneSound();
      const winResult = checkWinner(nextBoard, row, col, player);
      if (winResult) {
        setWinningLine(winResult.line);
        finishRound(player);
        return;
      }
      if (isBoardFull(nextBoard)) {
        finishRound('draw');
        return;
      }
      const nextPlayer = oppositePlayer(player);
      setCurrentPlayer(nextPlayer);
      setMessage(`${PLAYER_LABELS[nextPlayer]} to move`);
    },
    [aiColor, board, finishRound, humanColor, mode, playStoneSound, winner],
  );

  const isHumanTurn = isFocused && !paused && !winner && currentPlayer !== aiColor;

  const handleClick = (row, col) => {
    if (!isHumanTurn || aiThinking) return;
    handleMove(row, col, currentPlayer);
  };

  useEffect(() => {
    if (!aiThinking) return;
    const timer = setTimeout(() => {
      const move = chooseAiMove(board, aiColor, humanColor, difficulty);
      if (move) {
        handleMove(move.row, move.col, aiColor);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [aiThinking, aiColor, board, difficulty, handleMove, humanColor]);

  const boardStyle = useMemo(
    () => ({ gridTemplateColumns: `repeat(${BOARD_SIZE}, minmax(0, 1fr))` }),
    [],
  );

  const boardId = React.useId();
  const renderCell = (cell, row, col) => {
    const key = buildKey(row, col);
    const isWinning = winningCells.has(key);
    const isLastMove = lastMove && lastMove.row === row && lastMove.col === col;
    return (
      <button
        key={key}
        type="button"
        className={styles.point}
        data-win={isWinning || undefined}
        data-player={currentPlayer}
        data-star={[3, 7, 11].includes(row) && [3, 7, 11].includes(col) || undefined}
        aria-describedby={cell ? boardId + key : undefined}
        aria-label={`Place stone at row ${row + 1}, column ${col + 1}`}
        onClick={() => handleClick(row, col)}
        disabled={Boolean(cell) || !isHumanTurn || aiThinking || Boolean(winner)}
      >
        {cell && (
          <span className={styles.stone} data-color={cell} data-last={isLastMove || undefined}>
            <span className="sr-only" id={boardId + key}>{PLAYER_LABELS[cell]}{isLastMove && ', last move'}</span>
          </span>
        )}
      </button>
    );
  };

  const resetStats = () => {
    setStats(createDefaultStats());
  };

  const aiSummary = `You (${PLAYER_LABELS[humanColor]}) vs AI (${PLAYER_LABELS[aiColor || 'white']})`;

  return (
    <GameLayout gameId="gomoku" score={layoutScore} highScore={layoutHighScore} isFocused={isFocused} onPauseChange={setPaused}>
      <div className={styles.shell}>
        <div className={styles.layout}>
          <div className={styles.board}>
            <div className="grid" style={boardStyle}>
              {board.map((row, rIdx) =>
                row.map((cell, cIdx) => renderCell(cell, rIdx, cIdx)),
              )}
            </div>
          </div>
          <div className={styles.options}>
            <div role="status">
              <div className="text-base font-semibold">{message}</div>
              {lastMove && <div className="text-sm text-slate-200">Last move {coordinate(lastMove)}</div>}
              {winningLine.length > 0 && (
                <div className="text-sm text-cyan-200">Winning line {coordinate(winningLine[0])} to {coordinate(winningLine[winningLine.length - 1])}</div>
              )}
            </div>
            <div className="text-sm text-slate-300">{aiThinking ? 'AI is thinking…' : 'Line up five stones to win.'}</div>
            {mode === 'ai' && <div className="text-xs text-slate-300">{aiSummary}</div>}
            <div className={styles.pickers}>
              <label className="flex items-center gap-2 text-sm">
                <span className="uppercase tracking-wide text-gray-300">Mode</span>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value)}
                  className="rounded bg-gray-800 px-2 py-1 text-white"
                >
                  {MODE_OPTIONS.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              {mode === 'ai' && (
                <label className="flex items-center gap-2 text-sm">
                  <span className="uppercase tracking-wide text-gray-300">Difficulty</span>
                  <select
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value)}
                    className="rounded bg-gray-800 px-2 py-1 text-white"
                  >
                    {DIFFICULTIES.map((id) => (
                      <option key={id} value={id}>
                        {DIFFICULTY_LABELS[id]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {mode === 'ai' && (
                <label className="flex items-center gap-2 text-sm">
                  <span className="uppercase tracking-wide text-gray-300">Side</span>
                  <select
                    value={humanColor}
                    onChange={(e) => setHumanColor(e.target.value)}
                    className="rounded bg-gray-800 px-2 py-1 text-white"
                  >
                    {HUMAN_COLOR_OPTIONS.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="rounded bg-gray-800 px-3 py-1 text-sm hover:bg-gray-700"
                onClick={() => resetBoard('black')}
              >
                Reset Board
              </button>
              <button
                type="button"
                className="rounded bg-gray-800 px-3 py-1 text-sm hover:bg-gray-700"
                onClick={() => setSoundEnabled((value) => !value)}
              >
                Sound {soundEnabled ? 'On' : 'Off'}
              </button>
              <button
                type="button"
                className="rounded bg-gray-800 px-3 py-1 text-sm hover:bg-gray-700"
                onClick={resetStats}
              >
                Clear Stats
              </button>
            </div>
            <div className={styles.stats}>
              {mode === 'ai' ? (
                <>
                  <div className="flex justify-between">
                    <span>You</span>
                    <span>{stats.ai.playerWins}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>AI</span>
                    <span>{stats.ai.aiWins}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Draws</span>
                    <span>{stats.ai.draws}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Current Streak</span>
                    <span>{stats.ai.streak}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Best Streak</span>
                    <span>{stats.ai.bestStreak}</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex justify-between">
                    <span>Black Wins</span>
                    <span>{stats.local.blackWins}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>White Wins</span>
                    <span>{stats.local.whiteWins}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Draws</span>
                    <span>{stats.local.draws}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between text-gray-300">
                <span>Total Games</span>
                <span>{stats.totalGames}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </GameLayout>
  );
};

export default Gomoku;
