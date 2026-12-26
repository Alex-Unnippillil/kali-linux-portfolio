import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import styles from './checkers/table.module.css';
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

function circle(ctx, x, y, radius, fill) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
  ctx.fillStyle = fill;
  ctx.fill();
}

function paintCounter(ctx, x, y, piece, active) {
  const red = piece.color === 'red';
  const rim = ctx.createLinearGradient(x, y - 20, x, y + 18);
  rim.addColorStop(0, red ? '#ffbea2' : '#a2b2cb');
  rim.addColorStop(0.38, red ? '#ff654e' : '#43536f');
  rim.addColorStop(1, red ? '#a62037' : '#141d30');
  circle(ctx, x, y + 3, 21, '#0006');
  circle(ctx, x, y + 1, 20, red ? '#6e1625' : '#070d18');
  circle(ctx, x, y - 2, 20, rim);
  circle(ctx, x, y - 2, 16, red ? '#a42c31' : '#0b172b');
  circle(ctx, x, y - 1, 15, rim);
  if (piece.king) {
    ctx.beginPath();
    for (const [dx, dy] of [[-10,-8], [-5,-3], [0,-11], [5,-3], [10,-8], [8,5], [-8,5]]) {
      ctx.lineTo(x + dx, y + dy);
    }
    ctx.fillStyle = '#ffe78c';
    ctx.fill();
    ctx.fillRect(x - 8, y + 6, 16, 2);
  }
  if (active) {
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, 2 * Math.PI);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffd380';
    ctx.stroke();
  }
}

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
  const starters = useMemo(() => {
    if (!requireCapture || !capturesAvailable || turn !== 'red') return [];
    return [...new Map(legal.map(({ from }) => [from.join('-'), from])).values()];
  }, [capturesAvailable, legal, requireCapture, turn]);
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
          ctx.fillStyle = (r + c) % 2 === 0 ? '#d5be98' : '#5a4350';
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
        for (const m of moves) {
          const x = (m.to[1] + 0.5) * TILE;
          const y = (m.to[0] + 0.5) * TILE;
          circle(ctx, x, y, 12, '#062d38');
          circle(ctx, x, y, 8, '#72f4dd');
        }
      }
      if (hint) {
        ctx.strokeStyle = 'cyan';
        for (const [row, col] of [hint.from, hint.to]) {
          ctx.strokeRect(col * TILE + 3, row * TILE + 3, TILE - 6, TILE - 6);
        }
      }
      if (!sel && starters.length) {
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#72f4dd';
        for (const [row, col] of starters) {
          ctx.strokeRect(col * TILE + 3, row * TILE + 3, TILE - 6, TILE - 6);
        }
      }
      board.forEach((row, r) => {
        row.forEach((piece, c) => {
          if (piece) {
            paintCounter(ctx, (c + 0.5) * TILE, (r + 0.5) * TILE, piece,
              sel && sel[0] === r && sel[1] === c);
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
    [board, cursor, hint, moves, paused, selected, starters, winner]
  );

  useEffect(() => {
    const context = canvasRef.current?.getContext('2d');
    if (!context) return;
    context.setTransform(2, 0, 0, 2, 0, 0);
    draw(context);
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
    <div className={styles.table}>
      <div className={styles.layout}>
        <canvas
          ref={canvasRef}
          width={BOARD_PIXELS * 2}
          height={BOARD_PIXELS * 2}
          onClick={handleClick}
          tabIndex={0}
          onKeyDown={handleKeyDown}
          onFocus={() => setCursor(selected || [5, 0])}
          onBlur={() => setCursor(null)}
          role="img"
          aria-label="Checkers board"
          className={styles.board}
        />
        <div className={styles.panel}>
          <div aria-live="polite">
            <p className="text-base font-semibold">{status}</p>
            <p className="text-sm text-slate-300">{winner ? 'Reset to play again.' : turn === 'black'
              ? 'Your opponent is thinking…' : selected ? 'Choose a mint dot to move.'
                : capturesAvailable && requireCapture ? `Capture required. Jump with a mint-outlined piece at ${starters.map(([r, c]) => String.fromCharCode(65 + c) + (8 - r)).join(', ')}.`
                  : 'Choose a red piece, then a mint dot.'}</p>
          </div>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <button className={styles.hint} disabled={Boolean(paused || turn !== 'red' || winner)}
              onClick={() => {
                const next = chooseMove(game, 3);
                if (!next) return;
                setSelection(next.from);
                setHint(next);
              }}>Hint</button>
            <button onClick={undo} disabled={!history.length}>Undo</button>
            <button onClick={reset}>Reset</button>
            <button onClick={() => setSound((s) => !s)}>{sound ? 'Sound On' : 'Sound Off'}</button>
          </div>
          <div>
            <input type="range" min="0" max="2" aria-label="Difficulty" aria-valuetext={difficulty}
              value={['easy', 'medium', 'hard'].indexOf(difficulty)}
              onChange={(e) => setDifficulty(['easy', 'medium', 'hard'][Number(e.target.value)])}
              className="w-full" />
            <div className="flex justify-between text-xs text-slate-300">
              <span>Easy</span><span>Medium</span><span>Hard</span>
            </div>
          </div>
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
          <div className="grid gap-1 text-xs text-slate-300">
            <p className="font-semibold uppercase tracking-wide">Match briefing</p>
            <span>Captures available: {capturesAvailable}</span>
            <span>Moves to draw: {movesToDraw}</span>
            <span>Captured pieces: R {capturedPieces.red} | B {capturedPieces.black}</span>
            <span>Wins: You {wins.player} - AI {wins.ai}</span>
          </div>
        </div>
      </div>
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
