import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import GameLayout from './GameLayout';
import usePersistedState from '../../hooks/usePersistedState';
import usePersistentState from '../../hooks/usePersistentState';
import {
  applyStep,
  chooseMove,
  createGameState,
  getLegalMoves,
} from '../../games/checkers/logic';

const TILE = 50;
const BOARD_PIXELS = TILE * 8;

const Checkers = ({ paused }) => {
  const canvasRef = useRef(null);
  const audioRef = useRef(null);
  const [requireCapture, setRequireCapture] = usePersistedState('checkersRequireCapture', true);
  const mode = requireCapture ? 'forced' : 'relaxed';
  const [game, setGame] = useState(() => createGameState(mode));
  const [selection, setSelection] = useState(null);
  const [cursor, setCursor] = useState(null);
  const [history, setHistory] = useState([]);
  const [hint, setHint] = useState(null);
  const [sound, setSound] = useState(true);
  const [difficulty, setDifficulty] = useState('hard');
  const [wins, setWins] = usePersistentState('checkersWins', { player: 0, ai: 0 },
    (v) => Number.isInteger(v?.player) && Number.isInteger(v?.ai));
  const [winner, setWinner] = useState(null);

  const { board, turnState: { turn, pendingCaptureFrom } } = game;
  const selected = pendingCaptureFrom || selection;
  const legal = useMemo(() => getLegalMoves(game), [game]);
  const moves = useMemo(() => selected
    ? legal.filter((move) => move.from[0] === selected[0] && move.from[1] === selected[1])
    : [], [legal, selected]);
  const capturesAvailable = legal.filter((move) => move.captured).length;
  const movesToDraw = Math.max(0, 40 - game.noCaptureMoves);
  const redPiecesRemaining = board.reduce(
    (sum, row) => sum + row.filter((p) => p && p.color === 'red').length,
    0,
  );
  const blackPiecesRemaining = board.reduce(
    (sum, row) => sum + row.filter((p) => p && p.color === 'black').length,
    0,
  );
  const capturedPieces = {
    red: Math.max(0, 12 - redPiecesRemaining),
    black: Math.max(0, 12 - blackPiecesRemaining),
  };

  useEffect(() => () => { audioRef.current?.close(); }, []);

  const playBeep = useCallback(() => {
    if (!sound) return;
    try {
      const ctx = audioRef.current ??= new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = 500;
      osc.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.1);
    } catch (e) {
      // ignore
    }
  }, [sound]);

  const draw = useCallback(
    (ctx) => {
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#eee' : '#555';
          ctx.fillRect(c * TILE, r * TILE, TILE, TILE);
        }
      }
      if (cursor) {
        ctx.strokeStyle = 'white';
        ctx.lineWidth = 2;
        ctx.strokeRect(cursor[1] * TILE + 1, cursor[0] * TILE + 1, TILE - 2, TILE - 2);
      }
      const sel = selected;
      if (sel) {
        ctx.strokeStyle = 'yellow';
        ctx.lineWidth = 3;
        ctx.strokeRect(sel[1] * TILE + 2, sel[0] * TILE + 2, TILE - 4, TILE - 4);
        for (const m of moves) {
          ctx.strokeStyle = 'lime';
          ctx.strokeRect(m.to[1] * TILE + 6, m.to[0] * TILE + 6, TILE - 12, TILE - 12);
        }
      }
      if (hint) {
        ctx.strokeStyle = 'cyan';
        for (const [row, col] of [hint.from, hint.to]) {
          ctx.strokeRect(col * TILE + 3, row * TILE + 3, TILE - 6, TILE - 6);
        }
      }
      board.forEach((row, r) => {
        row.forEach((piece, c) => {
          if (piece) {
            ctx.beginPath();
            ctx.fillStyle = piece.color === 'red' ? '#e74c3c' : '#111';
            ctx.arc(
              c * TILE + TILE / 2,
              r * TILE + TILE / 2,
              TILE / 2 - 5,
              0,
              Math.PI * 2
            );
            ctx.fill();
            if (piece.king) {
              ctx.fillStyle = 'gold';
              ctx.font = '20px sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText('K', c * TILE + TILE / 2, r * TILE + TILE / 2);
            }
          }
        });
      });
      if (winner) {
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(0, 0, BOARD_PIXELS, BOARD_PIXELS);
        ctx.fillStyle = 'white';
        ctx.font = '32px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(winner === 'draw' ? 'Draw' : `${winner} wins`, BOARD_PIXELS / 2, BOARD_PIXELS / 2);
      } else if (paused) {
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(0, 0, BOARD_PIXELS, BOARD_PIXELS);
        ctx.fillStyle = 'white';
        ctx.font = '32px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Paused', BOARD_PIXELS / 2, BOARD_PIXELS / 2);
      }
    },
    [board, cursor, hint, moves, paused, selected, winner]
  );

  useEffect(() => {
    const context = canvasRef.current?.getContext('2d');
    if (context) draw(context);
  }, [draw]);

  const makeMove = useCallback((move) => {
    const { next, events } = applyStep(game, move);
    // Undo returns to the last human decision, before all jumps and the AI reply.
    if (game.turnState.turn === 'red' && !game.turnState.pendingCaptureFrom) {
      setHistory((h) => [...h, game]);
    }
    setGame(next);
    setHint(null);
    setSelection(null);
    playBeep();
    if (events.winner) {
      const key = events.winner === 'red' ? 'player' : 'ai';
      setWins((w) => ({ ...w, [key]: w[key] + 1 }));
      setWinner(events.winner);
    } else if (events.draw) {
      setWinner('draw');
    }
  }, [game, playBeep, setWins]);

  useEffect(() => {
    if (turn !== 'black' || winner || paused) return;
    const timer = setTimeout(() => {
      const move = difficulty === 'easy'
        ? legal[Math.floor(Math.random() * legal.length)]
        : chooseMove(game, difficulty === 'medium' ? 2 : 3);
      if (move) makeMove(move);
    }, 400);
    return () => clearTimeout(timer);
  }, [turn, winner, paused, game, legal, difficulty, makeMove]);

  const activate = (r, c) => {
    if (paused || winner || turn !== 'red') return;
    setHint(null);
    const move = moves.find((m) => m.to[0] === r && m.to[1] === c);
    if (move) {
      makeMove(move);
    } else if (!pendingCaptureFrom) {
      const canSelect = legal.some((m) => m.from[0] === r && m.from[1] === c);
      setSelection(canSelect ? [r, c] : null);
    }
  };

  const handleClick = (event) => {
    const rect = canvasRef.current.getBoundingClientRect();
    setCursor(null);
    activate(
      Math.floor(8 * (event.clientY - rect.top) / rect.height),
      Math.floor(8 * (event.clientX - rect.left) / rect.width),
    );
  };

  const handleKeyDown = (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const [r, c] = cursor || selected || [5, 0];
    const targets = {
      ArrowUp: [Math.max(0, r - 1), c],
      ArrowDown: [Math.min(7, r + 1), c],
      ArrowLeft: [r, Math.max(0, c - 1)],
      ArrowRight: [r, Math.min(7, c + 1)],
    };
    if (Object.hasOwn(targets, event.key)) setCursor(targets[event.key]);
    else if (event.key === 'Enter' || event.key === ' ') activate(r, c);
    else return;
    event.preventDefault();
    event.stopPropagation();
  };

  const undo = () => {
    if (!history.length) return;
    if (winner && winner !== 'draw') {
      const key = winner === 'red' ? 'player' : 'ai';
      setWins((w) => ({ ...w, [key]: Math.max(0, w[key] - 1) }));
    }
    const previous = history[history.length - 1];
    setGame(previous);
    setRequireCapture(previous.rules.mode === 'forced');
    setHistory((h) => h.slice(0, -1));
    setSelection(null);
    setWinner(null);
    setHint(null);
  };

  const reset = () => {
    setGame(createGameState(mode));
    setSelection(null);
    setWinner(null);
    setHistory([]);
    setHint(null);
  };

  const status = winner === 'draw' ? 'Draw' : winner ? `${winner} wins`
    : pendingCaptureFrom ? `${turn} must finish the capture.`
    : `It's ${turn === 'red' ? "Red's" : "Black's"} move.`;

  return (
    <div className="h-full w-full flex flex-col items-center overflow-auto bg-ub-cool-grey text-white p-4">
      <div className="mb-4 w-full max-w-lg rounded border border-gray-700 bg-gray-900/50 p-3 text-sm">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-300">Match briefing</p>
        <p className="mt-2" aria-live="polite">{status}</p>
        <p className="mt-2 text-gray-300">You play red. Tap a piece and a destination, or use the arrow keys and Enter. Hint highlights a legal move.</p>
        {requireCapture && (
          <p className="mt-2 text-gray-300">Forced capture is active.</p>
        )}
        <div className="mt-3 flex flex-wrap gap-4 text-gray-300">
          <span>Captures available: {capturesAvailable}</span>
          <span>Moves to draw: {movesToDraw}</span>
          <span>Captured pieces: R {capturedPieces.red} | B {capturedPieces.black}</span>
        </div>
      </div>
      <div className="w-56 mb-4">
        <input
          type="range"
          min="0"
          max="2"
          aria-label="Difficulty"
          value={[ 'easy', 'medium', 'hard' ].indexOf(difficulty)}
          onChange={(e) =>
            setDifficulty(['easy', 'medium', 'hard'][parseInt(e.target.value, 10)])
          }
          className="w-full"
        />
        <div className="flex justify-between text-xs">
          <span>Easy</span>
          <span>Medium</span>
          <span>Hard</span>
        </div>
      </div>
      <canvas
        ref={canvasRef}
        width={BOARD_PIXELS}
        height={BOARD_PIXELS}
        onClick={handleClick}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onFocus={() => setCursor(selected || [5, 0])}
        onBlur={() => setCursor(null)}
        role="img"
        aria-label="Checkers board"
        className="mb-2 aspect-square w-full max-w-[400px] shrink-0 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400"
      />
      <label className="mb-2 text-sm">
        <input
          type="checkbox"
          aria-label="Require capture"
          checked={requireCapture}
          disabled={Boolean(pendingCaptureFrom || winner)}
          onChange={(e) => {
            const required = e.target.checked;
            setRequireCapture(required);
            setGame({ ...game, rules: { ...game.rules, mode: required ? 'forced' : 'relaxed' } });
            setSelection(null);
            setHint(null);
          }}
          className="mr-1"
        />
        Require capture
      </label>
      <div className="mb-2 flex flex-wrap justify-center gap-2">
        <button
          className="px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded"
          onClick={reset}
        >
          Reset
        </button>
        <button
          className="px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded"
          onClick={undo}
          disabled={!history.length}
        >
          Undo
        </button>
        <button
          className="px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded"
          onClick={() => setSound((s) => !s)}
        >
          {sound ? 'Sound On' : 'Sound Off'}
        </button>
        <button
          className="px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded"
          disabled={Boolean(paused || turn !== 'red' || winner)}
          onClick={() => setHint(chooseMove(game, 3))}
        >
          Hint
        </button>
      </div>
      <div className="text-sm">Wins: You {wins.player} - AI {wins.ai}</div>
    </div>
  );
};

export default function CheckersApp({ windowMeta } = {}) {
  const [paused, setPaused] = useState(false);
  const isFocused = windowMeta?.isFocused ?? true;
  return (
    <GameLayout gameId="checkers" onPauseChange={setPaused} isFocused={isFocused}>
      <Checkers paused={paused || !isFocused} />
    </GameLayout>
  );
}
