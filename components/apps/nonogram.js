import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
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
  const puzzle = useMemo(() => getDailyPuzzle("nonogram", puzzles), []);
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
    canvas.width = CLUE_SPACE + width * CELL_SIZE + 1;
    canvas.height = CLUE_SPACE + height * CELL_SIZE + 1;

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
      ctx.clearRect(0, 0, canvas.width, canvas.height);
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
        ctx.fillStyle = rowErrors[i] ? "#b91c1c" : "#15803d";
        ctx.fillRect(0, CLUE_SPACE + i * CELL_SIZE, CLUE_SPACE * p, CELL_SIZE);
      });
      colProgress.current.forEach((p, j) => {
        ctx.fillStyle = colErrors[j] ? "#b91c1c" : "#1e40af";
        ctx.fillRect(CLUE_SPACE + j * CELL_SIZE, 0, CELL_SIZE, CLUE_SPACE * p);
      });

      ctx.fillStyle = "#000";
      ctx.font = "16px monospace";

      // row clues
      ctx.textAlign = "right";
      rows.forEach((clues, i) => {
        const text = clues.join(" ");
        const xEnd = CLUE_SPACE - 4;
        const y = CLUE_SPACE + i * CELL_SIZE + CELL_SIZE * 0.7;
        const pulse = rowPulse.current[i];
        if (rowErrors[i]) {
          ctx.fillStyle = "#b91c1c";
        } else if (pulse > 0) {
          const intensity = 0.5 + 0.5 * Math.sin((pulse / 30) * Math.PI * 4);
          ctx.fillStyle = `rgba(34,197,94,${intensity})`;
        } else {
          ctx.fillStyle = "#000";
        }
        ctx.fillText(text, xEnd, y);
        const textWidth = ctx.measureText(text).width;
        const progress = rowCross.current[i];
        if (progress > 0) {
          ctx.strokeStyle = "#a00";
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
              ctx.fillStyle = "#b91c1c";
            } else if (pulse > 0) {
              const intensity =
                0.5 + 0.5 * Math.sin((pulse / 30) * Math.PI * 4);
              ctx.fillStyle = `rgba(59,130,246,${intensity})`;
            } else {
              ctx.fillStyle = "#000";
            }
            ctx.fillText(String(c), x, y);
          });
        const progress = colCross.current[j];
        if (progress > 0) {
          const topY = CLUE_SPACE - 4 - (clues.length - 1) * 16 - 8;
          const bottomY = CLUE_SPACE - 4 + 8;
          ctx.strokeStyle = "#a00";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x, topY);
          ctx.lineTo(x, topY + (bottomY - topY) * progress);
          ctx.stroke();
          ctx.lineWidth = 1;
          ctx.strokeStyle = "#000";
        }
      });

      // grid lines
      ctx.strokeStyle = "#000";
      for (let i = 0; i <= height; i++) {
        ctx.beginPath();
        ctx.moveTo(CLUE_SPACE, CLUE_SPACE + i * CELL_SIZE);
        ctx.lineTo(CLUE_SPACE + width * CELL_SIZE, CLUE_SPACE + i * CELL_SIZE);
        ctx.stroke();
      }
      for (let j = 0; j <= width; j++) {
        ctx.beginPath();
        ctx.moveTo(CLUE_SPACE + j * CELL_SIZE, CLUE_SPACE);
        ctx.lineTo(CLUE_SPACE + j * CELL_SIZE, CLUE_SPACE + height * CELL_SIZE);
        ctx.stroke();
      }

      // cells
      gridRef.current.forEach((row, i) => {
        row.forEach((cell, j) => {
          const x = CLUE_SPACE + j * CELL_SIZE;
          const y = CLUE_SPACE + i * CELL_SIZE;
          if (cell === 1) {
            ctx.fillStyle = solution[i][j] === 1 ? "#222" : "#b91c1c";
            ctx.fillRect(x + 1, y + 1, CELL_SIZE - 1, CELL_SIZE - 1);
          } else if (cell === -1) {
            ctx.strokeStyle = "#a00";
            ctx.beginPath();
            ctx.moveTo(x + 4, y + 4);
            ctx.lineTo(x + CELL_SIZE - 4, y + CELL_SIZE - 4);
            ctx.moveTo(x + CELL_SIZE - 4, y + 4);
            ctx.lineTo(x + 4, y + CELL_SIZE - 4);
            ctx.stroke();
            ctx.strokeStyle = "#000";
          }
        });
      });

      if (paused) {
        ctx.fillStyle = "rgba(0,0,0,0.5)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "#fff";
        ctx.textAlign = "center";
        ctx.fillText("Paused", canvas.width / 2, canvas.height / 2);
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
  ]);

  // mouse interaction
  const painting = useRef(false);
  const dragValue = useRef(0);
  const dragStart = useRef({ i: 0, j: 0 });
  const dragAxis = useRef(null);

  const getCell = useCallback((e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvasRef.current.width - CLUE_SPACE;
    const y = ((e.clientY - rect.top) / rect.height) * canvasRef.current.height - CLUE_SPACE;
    return {
      i: Math.floor(y / CELL_SIZE),
      j: Math.floor(x / CELL_SIZE),
    };
  }, []);

  const handleMouseDown = useCallback(
    (e) => {
      e.preventDefault();
      const { i, j } = getCell(e);
      if (i < 0 || i >= height || j < 0 || j >= width) return;
      painting.current = true;
      dragStart.current = { i, j };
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
      setCellValue(ni, nj, dragValue.current);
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

  return (
    <div className="h-full w-full flex flex-col items-center overflow-auto bg-ub-cool-grey text-white select-none p-3">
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
      <div className="mb-2">
        Time: {time}s{highScore !== null && ` | Best: ${highScore}s`}
        {` | Mistakes: ${mistakes}`}
      </div>
      {completed && <p role="status" className="mb-2 font-bold text-emerald-300">Puzzle solved!</p>}
      <canvas
        aria-label="Nonogram puzzle"
        ref={canvasRef}
        onPointerDown={handleMouseDown}
        onPointerMove={handleMouseMove}
        onContextMenu={(e) => e.preventDefault()}
        className="bg-gray-200 max-w-full shrink-0 touch-none rounded"
      />
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <button
          className="px-3 py-1 bg-gray-700 hover:bg-gray-600 rounded"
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
          onClick={() => setSound((s) => !s)}
        >
          Sound: {sound ? "On" : "Off"}
        </button>
        <button
          className={`px-3 py-1 rounded ${preventIllegal ? "bg-gray-700 hover:bg-gray-600" : "bg-gray-500"
            }`}
          onClick={() => setPreventIllegal((p) => !p)}
        >
          Strict: {preventIllegal ? "On" : "Off"}
        </button>
      </div>
    </div>
  );
};

export default Nonogram;
