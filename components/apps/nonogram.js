import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
} from "react";
import {
  validateSolution,
  puzzles,
  findHint,
  autoFillLines,
} from "./nonogramUtils";
import usePersistentState from "../../hooks/usePersistentState";
import { getDailyPuzzle } from "../../utils/dailyPuzzle";

// visual settings
const CELL_SIZE = 30;
const CLUE_SPACE = 60; // space for row/column clues around grid

const Nonogram = ({ windowMeta } = {}) => {
  const isFocused = windowMeta?.isFocused ?? true;
  const audioRef = useRef(null);
  const [puzzle, setPuzzle] = useState(() => getDailyPuzzle("nonogram", puzzles));
  const [cursor, setCursor] = useState(null);
  const cellInfoId = React.useId();
  const { rows, cols, grid: solution } = puzzle;
  const height = rows.length;
  const width = cols.length;

  // progress tracking
  const [rowTargets, setRowTargets] = useState(Array(height).fill(0));
  const [colTargets, setColTargets] = useState(Array(width).fill(0));
  const [rowErrors, setRowErrors] = useState(Array(height).fill(false));
  const [colErrors, setColErrors] = useState(Array(width).fill(false));
  const rowProgress = useRef(Array(height).fill(0));
  const colProgress = useRef(Array(width).fill(0));
  const rowCross = useRef(Array(height).fill(0));
  const colCross = useRef(Array(width).fill(0));
  const rowPulse = useRef(Array(height).fill(0));
  const colPulse = useRef(Array(width).fill(0));
  const prevRow = useRef(Array(height).fill(0));
  const prevCol = useRef(Array(width).fill(0));
  const [liveMessage, setLiveMessage] = useState("");
  const [reduceMotion, setReduceMotion] = useState(false);

  // grid: 0 empty, 1 filled, -1 marked
  const [grid, setGrid] = useState(() =>
    Array(height)
      .fill(0)
      .map(() => Array(width).fill(0)),
  );
  const gridRef = useRef(grid);
  useEffect(() => {
    gridRef.current = grid;
  }, [grid]);

  const canvasRef = useRef(null);
  const animationRef = useRef();

  const [mode, setMode] = useState("paint"); // paint or mark
  const [manualPause, setPaused] = useState(false);
  const paused = manualPause || !isFocused;
  const [sound, setSound] = useState(true);
  const [preventIllegal, setPreventIllegal] = useState(false);
  const [time, setTime] = useState(0);
  const [highScore, setHighScore] = usePersistentState("nonogramHighScore", null,
    (v) => Number.isFinite(v) && v >= 0);
  const [mistakes, setMistakes] = useState(0);
  const startTime = useRef(Date.now());
  const [completed, setCompleted] = useState(false);
  const pauseStarted = useRef(null);

  useEffect(() => () => { audioRef.current?.close(); }, []);

  useEffect(() => {
    if (completed) return;
    if (paused) {
      pauseStarted.current = Date.now();
      return;
    }
    if (pauseStarted.current !== null) {
      startTime.current += Date.now() - pauseStarted.current;
      pauseStarted.current = null;
    }
    const clock = setInterval(() => {
      setTime(Math.floor((Date.now() - startTime.current) / 1000));
    }, 250);
    return () => clearInterval(clock);
  }, [paused, completed]);

  const playSound = useCallback(() => {
    if (!sound) return;
    try {
      const ctx = audioRef.current ??= new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      osc.frequency.value = 880;
      osc.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.05);
    } catch {
      /* ignore */
    }
  }, [sound]);

  const setCellValue = useCallback(
    (i, j, value, assist = false) => {
      if (paused || completed || gridRef.current[i][j] === value) return;
      if ((value === 1 && solution[i][j] !== 1) || (value === -1 && solution[i][j] === 1)) {
        setMistakes((m) => m + 1);
        if (preventIllegal) return;
      }
      const updated = gridRef.current.map((row) => row.slice());
      updated[i][j] = value;
      // Reserve the solver for hints so ordinary moves leave the puzzle to the player.
      const next = assist ? autoFillLines(updated, rows, cols) : updated;
      gridRef.current = next;
      setGrid(next);
      if (validateSolution(next, rows, cols)) {
        setCompleted(true);
        const elapsed = Math.floor((Date.now() - startTime.current) / 1000);
        setTime(elapsed);
        setHighScore((best) => best === null ? elapsed : Math.min(best, elapsed));
      }
      playSound();
    },
    [paused, completed, preventIllegal, solution, playSound, rows, cols, setHighScore],
  );

  const reset = useCallback(() => {
    setGrid(
      Array(height)
        .fill(0)
        .map(() => Array(width).fill(0)),
    );
    startTime.current = Date.now();
    setTime(0);
    pauseStarted.current = null;
    setCompleted(false);
    setLiveMessage("");
    setPaused(false);
    setMistakes(0);
  }, [height, width]);

  // respect reduced motion preference
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handler = () => setReduceMotion(mq.matches);
    handler();
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  // update progress targets when grid changes
  useEffect(() => {
    const newRowTargets = rows.map((_, i) => {
      let correct = 0;
      let total = 0;
      let error = false;
      for (let j = 0; j < width; j++) {
        if (solution[i][j] === 1) {
          total += 1;
          if (grid[i][j] === 1) correct += 1;
        } else if (grid[i][j] === 1) {
          correct -= 1;
          error = true;
        }
      }
      return {
        target: total ? Math.max(0, Math.min(1, correct / total)) : 1,
        error,
      };
    });
    const newColTargets = cols.map((_, j) => {
      let correct = 0;
      let total = 0;
      let error = false;
      for (let i = 0; i < height; i++) {
        if (solution[i][j] === 1) {
          total += 1;
          if (grid[i][j] === 1) correct += 1;
        } else if (grid[i][j] === 1) {
          correct -= 1;
          error = true;
        }
      }
      return {
        target: total ? Math.max(0, Math.min(1, correct / total)) : 1,
        error,
      };
    });
    setRowTargets(newRowTargets.map((r) => r.target));
    setColTargets(newColTargets.map((c) => c.target));
    setRowErrors(newRowTargets.map((r) => r.error));
    setColErrors(newColTargets.map((c) => c.error));
    let message = "";
    newRowTargets.forEach(({ target }, i) => {
      if (target === 1 && prevRow.current[i] < 1) {
        message = `Row ${i + 1} solved`;
        rowPulse.current[i] = 30;
      }
      prevRow.current[i] = target;
    });
    newColTargets.forEach(({ target }, j) => {
      if (target === 1 && prevCol.current[j] < 1) {
        message = `Column ${j + 1} solved`;
        colPulse.current[j] = 30;
      }
      prevCol.current[j] = target;
    });
    if (message) setLiveMessage(message);
  }, [grid, rows, cols, height, width, solution]);

  // canvas drawing with rAF
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const pixelsWide = CLUE_SPACE + width * CELL_SIZE;
    const pixelsHigh = CLUE_SPACE + height * CELL_SIZE;
    canvas.width = pixelsWide * 3;
    canvas.height = pixelsHigh * 3;
    ctx.scale(3, 3);

    let lastTick = performance.now();
    const render = (timestamp) => {
      const frames = Math.max(0, (timestamp - lastTick) * 0.06);
      lastTick = timestamp;
      let animating = false;
      const approach = (value, target, rate) => {
        if (reduceMotion || Math.abs(target - value) < 0.001) return target;
        animating = true;
        return value + (target - value) * (1 - (1 - rate) ** frames);
      };
      const pulse = (value) => {
        if (!value || reduceMotion) return 0;
        animating = true;
        return Math.max(0, value - frames);
      };
      ctx.clearRect(0, 0, pixelsWide, pixelsHigh);
      // animate progress toward targets
      rowProgress.current = rowProgress.current.map((p, i) => {
        const target = rowTargets[i];
        return approach(p, target, 0.1);
      });
      colProgress.current = colProgress.current.map((p, j) => {
        const target = colTargets[j];
        return approach(p, target, 0.1);
      });
      rowCross.current = rowCross.current.map((p, i) => {
        const target = rowTargets[i] === 1 ? 1 : 0;
        return approach(p, target, 0.2);
      });
      colCross.current = colCross.current.map((p, j) => {
        const target = colTargets[j] === 1 ? 1 : 0;
        return approach(p, target, 0.2);
      });
      rowPulse.current = rowPulse.current.map(pulse);
      colPulse.current = colPulse.current.map(pulse);

      // draw progress bars
      rowProgress.current.forEach((p, i) => {
        ctx.fillStyle = rowErrors[i] ? "#572739" : "#125045";
        ctx.fillRect(0, CLUE_SPACE + i * CELL_SIZE, CLUE_SPACE * p, CELL_SIZE);
      });
      colProgress.current.forEach((p, j) => {
        ctx.fillStyle = colErrors[j] ? "#572739" : "#125045";
        ctx.fillRect(CLUE_SPACE + j * CELL_SIZE, 0, CELL_SIZE, CLUE_SPACE * p);
      });

      ctx.font = "600 15px monospace";

      // row clues
      ctx.textAlign = "right";
      rows.forEach((clues, i) => {
        const text = clues.join(" ");
        const xEnd = CLUE_SPACE - 4;
        const y = CLUE_SPACE + i * CELL_SIZE + CELL_SIZE * 0.7;
        const pulse = rowPulse.current[i];
        if (rowErrors[i]) {
          ctx.fillStyle = "#ff9ba6";
        } else if (pulse > 0) {
          const intensity = 0.85 + 0.15 * Math.sin((pulse / 30) * Math.PI * 4);
          ctx.fillStyle = `rgba(104,255,215,${intensity})`;
        } else {
          ctx.fillStyle = "#def4ff";
        }
        ctx.fillText(text, xEnd, y);
        const textWidth = ctx.measureText(text).width;
        const progress = rowCross.current[i];
        if (progress > 0) {
          ctx.strokeStyle = "#7ce5c8";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(xEnd - textWidth, y - 8);
          ctx.lineTo(xEnd - textWidth + textWidth * progress, y - 8);
          ctx.stroke();
          ctx.lineWidth = 1;
          ctx.strokeStyle = "#000";
        }
      });

      // column clues
      ctx.textAlign = "center";
      cols.forEach((clues, j) => {
        const x = CLUE_SPACE + j * CELL_SIZE + CELL_SIZE / 2;
        const pulse = colPulse.current[j];
        clues
          .slice()
          .reverse()
          .forEach((c, idx) => {
            const y = CLUE_SPACE - 4 - idx * 16;
            if (colErrors[j]) {
              ctx.fillStyle = "#ff9ba6";
            } else if (pulse > 0) {
              const intensity =
                0.85 + 0.15 * Math.sin((pulse / 30) * Math.PI * 4);
              ctx.fillStyle = `rgba(104,255,215,${intensity})`;
            } else {
              ctx.fillStyle = "#def4ff";
            }
            ctx.fillText(String(c), x, y);
          });
        const progress = colCross.current[j];
        if (progress > 0) {
          const topY = CLUE_SPACE - 4 - (clues.length - 1) * 16 - 8;
          const bottomY = CLUE_SPACE - 4 + 8;
          ctx.strokeStyle = "#7ce5c8";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x, topY);
          ctx.lineTo(x, topY + (bottomY - topY) * progress);
          ctx.stroke();
          ctx.lineWidth = 1;
          ctx.strokeStyle = "#000";
        }
      });

      gridRef.current.forEach((row, i) => {
        row.forEach((cell, j) => {
          const x = CLUE_SPACE + j * CELL_SIZE;
          const y = CLUE_SPACE + i * CELL_SIZE;
          const correct = solution[i][j] === 1;
          const focus = cursor?.i === i && cursor?.j === j;
          const inset = focus ? 3 : 1;
          if (focus) {
            ctx.fillStyle = "#f9d58c";
            ctx.fillRect(x, y, CELL_SIZE, CELL_SIZE);
          }
          const edge = CELL_SIZE - 2 * inset;
          ctx.fillStyle = cell === 1 ? correct ? "#41dcb4" : "#f78786" : "#233d59";
          ctx.fillRect(x + inset, y + inset, edge, edge);
          ctx.fillStyle = "#ffffff24";
          ctx.fillRect(x + inset, y + inset, edge, 2);
          ctx.fillStyle = "#05122142";
          ctx.fillRect(x + inset, y + CELL_SIZE - inset - 3, edge, 3);
          if (cell === -1) {
            ctx.strokeStyle = correct ? "#ff9ba6" : "#9ebdda";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(x + 9, y + 9);
            ctx.lineTo(x + CELL_SIZE - 9, y + CELL_SIZE - 9);
            ctx.moveTo(x + CELL_SIZE - 9, y + 9);
            ctx.lineTo(x + 9, y + CELL_SIZE - 9);
            ctx.stroke();
            ctx.lineWidth = 1;
          }
        });
      });

      if (paused) {
        ctx.fillStyle = "rgba(0,0,0,0.5)";
        ctx.fillRect(0, 0, pixelsWide, pixelsHigh);
        ctx.fillStyle = "#fff";
        ctx.textAlign = "center";
        ctx.fillText("Paused", pixelsWide / 2, pixelsHigh / 2);
      }
      if (animating) animationRef.current = requestAnimationFrame(render);
    };

    animationRef.current = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animationRef.current);
  }, [
    rows,
    cols,
    paused,
    height,
    width,
    rowTargets,
    colTargets,
    rowErrors,
    colErrors,
    reduceMotion,
    solution,
    cursor,
    grid,
  ]);

  // mouse interaction
  const painting = useRef(false);
  const dragValue = useRef(0);
  const dragStart = useRef({ i: 0, j: 0 });
  const dragAxis = useRef(null);
  const lastCell = useRef(null);

  const getCell = useCallback((e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height || !Number.isFinite(e.clientX + e.clientY)) return { i: -1, j: -1 };
    const x = ((e.clientX - rect.left) / rect.width) * (CLUE_SPACE + width * CELL_SIZE) - CLUE_SPACE;
    const y = ((e.clientY - rect.top) / rect.height) * (CLUE_SPACE + height * CELL_SIZE) - CLUE_SPACE;
    return {
      i: Math.floor(y / CELL_SIZE),
      j: Math.floor(x / CELL_SIZE),
    };
  }, [height, width]);

  const handleMouseDown = useCallback(
    (e) => {
      e.preventDefault();
      const { i, j } = getCell(e);
      if (i < 0 || i >= height || j < 0 || j >= width) return;
      painting.current = true;
      setCursor(null);
      dragStart.current = { i, j };
      lastCell.current = { i, j };
      dragAxis.current = null;
      const current = gridRef.current[i][j];
      if (e.button === 2) dragValue.current = current === -1 ? 0 : -1;
      else if (mode === "paint") dragValue.current = current === 1 ? 0 : 1;
      else dragValue.current = current === -1 ? 0 : -1;
      setCellValue(i, j, dragValue.current);
    },
    [getCell, height, width, mode, setCellValue],
  );

  const handleMouseMove = useCallback(
    (e) => {
      if (!painting.current) return;
      const { i, j } = getCell(e);
      if (i < 0 || i >= height || j < 0 || j >= width) return;
      if (dragAxis.current === null) {
        if (i !== dragStart.current.i || j !== dragStart.current.j) {
          dragAxis.current =
            Math.abs(i - dragStart.current.i) >
              Math.abs(j - dragStart.current.j)
              ? "col"
              : "row";
        } else {
          return;
        }
      }
      let ni = i;
      let nj = j;
      if (dragAxis.current === "row") ni = dragStart.current.i;
      else if (dragAxis.current === "col") nj = dragStart.current.j;
      // Interpolate missing pointer events on quick brush strokes.
      while (lastCell.current.i !== ni || lastCell.current.j !== nj) {
        lastCell.current.i += Math.sign(ni - lastCell.current.i);
        lastCell.current.j += Math.sign(nj - lastCell.current.j);
        setCellValue(lastCell.current.i, lastCell.current.j, dragValue.current);
      }
    },
    [getCell, height, width, setCellValue],
  );

  useEffect(() => {
    const up = () => {
      painting.current = false;
    };
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, []);

  const handleHint = useCallback(() => {
    const hint = findHint(rows, cols, gridRef.current);
    if (hint) setCellValue(hint.i, hint.j, hint.value, true);
    else setLiveMessage("Check your marked cells for a contradiction.");
  }, [rows, cols, setCellValue]);

  const focused = cursor && grid[cursor.i]?.[cursor.j];
  const handleKey = (e) => {
    if (paused || completed || e.altKey || e.ctrlKey || e.metaKey) return;
    const { i, j } = cursor ?? { i: 0, j: 0 };
    const arrows = {
      ArrowUp: [i - 1, j],
      ArrowDown: [i + 1, j],
      ArrowLeft: [i, j - 1],
      ArrowRight: [i, j + 1],
    };
    if (Object.hasOwn(arrows, e.key)) {
      const [r, c] = arrows[e.key];
      const next = { i: Math.min(height - 1, Math.max(r, 0)), j: Math.min(width - 1, Math.max(c, 0)) };
      setCursor(next);
      setLiveMessage("");
    } else if ([" ", "Enter", "x", "X"].includes(e.key)) {
      if (!e.repeat) {
        const ink = mode === "mark" || e.key.toLowerCase() === "x" ? -1 : 1;
        setCellValue(i, j, grid[i][j] === ink ? 0 : ink);
      }
    } else {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div className="pixel-puzzle h-full w-full overflow-auto text-white select-none">
      <div className="play">
      <div id={cellInfoId} className="sr-only" aria-live="polite" aria-atomic="true">
          {cursor && <><span>{`Row ${cursor.i + 1}, column ${cursor.j + 1}, ${focused === 1 ? 'painted' : focused === -1 ? 'marked' : 'empty'}`}</span>
            {'. Row clues ' + (rows[cursor.i]?.join(', ') || 'none') + '. Column clues ' + (cols[cursor.j]?.join(', ') || 'none')}
          </>}
        </div>
        <div className="sr-only" aria-live="polite">
        {liveMessage}
      </div>
      <div className="sr-only">
        {rowTargets.map((p, i) => (
          <div
            key={`r${i}`}
            role="progressbar"
            aria-valuenow={Math.round(p * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Row ${i + 1} progress`}
            aria-valuetext={rowErrors[i] ? "error" : undefined}
          />
        ))}
        {colTargets.map((p, i) => (
          <div
            key={`c${i}`}
            role="progressbar"
            aria-valuenow={Math.round(p * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Column ${i + 1} progress`}
            aria-valuetext={colErrors[i] ? "error" : undefined}
          />
        ))}
      </div>
      <canvas
        aria-label="Nonogram puzzle"
          aria-describedby={cellInfoId}
        ref={canvasRef}
        onPointerDown={handleMouseDown}
        onPointerMove={handleMouseMove}
        onContextMenu={(e) => e.preventDefault()}
        tabIndex={0}
        onFocus={() => setCursor({ i: 0, j: 0 })}
        onBlur={() => setCursor(null)}
        onKeyDown={handleKey}
        className="max-w-full touch-none"
      />
      <div className="controls">
      <p className="stats">
        Time: {time}s{highScore !== null && ` | Best: ${highScore}s`}
        {` | Mistakes: ${mistakes}`}
      </p>
      {completed ? (
        <div className="victory">
          <p role="status" className="font-bold text-emerald-300">Puzzle solved!</p>
          <button type="button" onClick={() => {
            setPuzzle(puzzles[(puzzles.indexOf(puzzle) + 1) % puzzles.length]);
            reset();
          }}>Next puzzle</button>
        </div>
      ) : (
        <p className="rules">
          {liveMessage.startsWith('Check') ? liveMessage : 'Paint a block for each number. Leave a gap between blocks. Drag to paint, tap again to erase.'}
        </p>
      )}
      <div className="tools">

        <button
          className="px-3 py-1 bg-gray-700 hover:bg-gray-600 rounded"
          aria-pressed={mode === "mark"}
          onClick={() => setMode(mode === "paint" ? "mark" : "paint")}
        >
          Mode: {mode === "paint" ? "Paint" : "Mark"}
        </button>
        <button
          className="px-3 py-1 bg-gray-700 hover:bg-gray-600 rounded"
          onClick={reset}
        >
          Reset
        </button>
        <button
          className="px-3 py-1 bg-gray-700 hover:bg-gray-600 rounded"
          disabled={paused || completed}
          onClick={handleHint}
        >
          Hint
        </button>
        <button
          className="px-3 py-1 bg-gray-700 hover:bg-gray-600 rounded"
          disabled={completed}
          onClick={() => setPaused((p) => !p)}
        >
          {manualPause ? "Resume" : "Pause"}
        </button>
        <button
          className={`px-3 py-1 rounded ${sound ? "bg-gray-700 hover:bg-gray-600" : "bg-gray-500"
            }`}
          aria-pressed={sound}
          onClick={() => setSound((s) => !s)}
        >
          Sound: {sound ? "On" : "Off"}
        </button>
        <button
          className={`px-3 py-1 rounded ${preventIllegal ? "bg-gray-700 hover:bg-gray-600" : "bg-gray-500"
            }`}
          title="Prevent incorrect moves"
          aria-pressed={preventIllegal}
          onClick={() => setPreventIllegal((p) => !p)}
        >
          Strict: {preventIllegal ? "On" : "Off"}
        </button>
      </div>
      <p className="keys">Arrows to move · Space to paint · X to mark</p>
      </div>
      </div>
      <style jsx>{`
        .pixel-puzzle { container: nonogram / size; background: radial-gradient(circle at 25% 15%, #193e51, #091525 70%); }
        .play { display: grid; place-items: center; justify-content: center; min-height: 100%; gap: 16px; padding: 14px; }
        canvas { width: min(100%, max(240px, 54cqh), 460px); background: #101f31; cursor: crosshair;
          border-radius: 12px; box-shadow: 0 0 0 1px #33536f, 0 8px 24px #030d1a88; }
        canvas:focus-visible, button:focus-visible { outline: 2px solid #f9d58c; outline-offset: 3px; }
        .controls { width: min(100%,360px); text-align: center; font-size: 14px; }
        .stats { color: #92ebd2; font-weight: 600; font-variant-numeric: tabular-nums; }
        .rules { margin: 10px 0; color: #c8ddf1; }
        .keys { margin-top: 12px; color: #a3b8d2; font-size: 12px; }
        .tools { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 7px; }
        button { background: linear-gradient(#263f59,#1a334e); border: 1px solid #355472; border-radius: 9px; min-height: 40px;
          font-weight: 600; padding-inline: 6px; box-shadow: 0 2px 0 #060d1c; }
        .tools button:first-child, .victory button { background: #57dfbc; color: #052827; }
        .tools button:first-child[aria-pressed=true] { background: #f9d58c; color: #352300; }
        button:hover { filter: brightness(1.18); }
        button:active { transform: translateY(1px); }
        button:disabled { opacity: .55; }
        .victory { margin: 10px 0; display: grid; gap: 8px; }
        @container nonogram (min-width: 580px) {
          .play { grid-template-columns: minmax(270px, min(56cqw, max(270px, 90cqh), 480px)) minmax(214px, 282px); }
          canvas { width: 100%; }
        }
        @container nonogram (min-width: 460px) and (max-height: 325px) {
          .play { grid-template-columns: clamp(146px,100cqh - 16px,46cqw) minmax(208px,345px); padding: 8px; align-items: start; }
          canvas { width: 100%; position: sticky; top: 8px; }
          .rules { margin: 5px 0; }
          button { min-height: 32px; }
        }
      `}</style>
    </div>
  );
};

export default Nonogram;
