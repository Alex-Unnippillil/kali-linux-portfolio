"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import styles from "./playfield.module.css";
import GameLayout from "../../components/apps/GameLayout";
import DpsCharts from "../games/tower-defense/components/DpsCharts";
import RangeUpgradeTree from "../games/tower-defense/components/RangeUpgradeTree";
import { ENEMY_TYPES, TargetingMode, Tower } from "../games/tower-defense";
import {
  createTowerDefenseEngine,
  getUpgradeCost,
  Vec,
} from "../games/tower-defense/engine";
import { createTowerDefenseRenderer } from "../games/tower-defense/renderer";
import useGameLoop from "../../components/apps/Games/common/useGameLoop";

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

const buildPath = (points: Vec[]): Vec[] => {
  if (!points.length) return [];
  const cells: Vec[] = [{ ...points[0] }];
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const next = points[i];
    const dx = Math.sign(next.x - prev.x);
    const dy = Math.sign(next.y - prev.y);
    let cursor = { ...prev };
    while (cursor.x !== next.x || cursor.y !== next.y) {
      cursor = { x: cursor.x + dx, y: cursor.y + dy };
      cells.push({ ...cursor });
    }
  }
  return cells;
};

const QUICK_PLAY_PRESETS = [
  {
    id: "straight",
    name: "Straight Shot",
    summary: "Short lane with fast scouting waves.",
    pathCells: buildPath([
      { x: 0, y: 4 },
      { x: 9, y: 4 },
    ]),
    waveConfig: [
      ["fast", "fast", "fast", "tank"],
      ["fast", "tank", "fast", "fast", "tank"],
      ["tank", "tank", "fast", "fast", "fast", "tank"],
    ] as (keyof typeof ENEMY_TYPES)[][],
    spawnInterval: 0.8,
    startingGold: 35,
    startingLives: 12,
  },
  {
    id: "corner",
    name: "Corner Crawl",
    summary: "Longer path that favors patient builds.",
    pathCells: buildPath([
      { x: 0, y: 1 },
      { x: 9, y: 1 },
      { x: 9, y: 8 },
    ]),
    waveConfig: [
      ["fast", "fast", "tank"],
      ["tank", "fast", "tank", "fast", "fast"],
      ["tank", "tank", "tank"],
    ] as (keyof typeof ENEMY_TYPES)[][],
    spawnInterval: 1.1,
    startingGold: 40,
    startingLives: 8,
  },
  {
    id: "zigzag",
    name: "Zigzag Drift",
    summary: "Bends and turns with mixed pressure.",
    pathCells: buildPath([
      { x: 0, y: 2 },
      { x: 6, y: 2 },
      { x: 6, y: 6 },
      { x: 2, y: 6 },
      { x: 2, y: 9 },
      { x: 9, y: 9 },
    ]),
    waveConfig: [
      ["fast", "fast", "fast", "fast"],
      ["tank", "fast", "tank", "fast"],
      ["fast", "tank", "tank", "fast", "fast"],
    ] as (keyof typeof ENEMY_TYPES)[][],
    spawnInterval: 0.9,
    startingGold: 38,
    startingLives: 10,
  },
];


const TARGETING_MODES: TargetingMode[] = [
  "first",
  "last",
  "strong",
  "weak",
  "closest",
];

const TARGETING_LABELS: Record<TargetingMode, string> = {
  first: "First",
  last: "Last",
  strong: "Strong",
  weak: "Weak",
  closest: "Closest",
};

const getNextTargetingMode = (current: TargetingMode): TargetingMode => {
  const index = TARGETING_MODES.indexOf(current);
  if (index < 0) return TARGETING_MODES[0];
  return TARGETING_MODES[(index + 1) % TARGETING_MODES.length];
};

interface TowerDefenseProps {
  windowMeta?: {
    isFocused?: boolean;
  };
}

const TowerDefense = ({ windowMeta }: TowerDefenseProps = {}) => {
  const isFocused = windowMeta?.isFocused ?? true;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [renderer] = useState(createTowerDefenseRenderer);
  const [engine] = useState(() => createTowerDefenseEngine({}));
  const [uiState, setUiState] = useState(() => engine.getUiState());

  const [selected, setSelected] = useState<number | null>(null);
  const selectedRef = useRef<number | null>(selected);
  const hoveredRef = useRef<number | null>(null);
  const cursorRef = useRef<Vec>({ x: 0, y: 0 });
  const canvasFocusedRef = useRef(false);

  const [layoutPaused, setLayoutPaused] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [waveJson, setWaveJson] = useState("");
  const [selectedPresetIndex, setSelectedPresetIndex] = useState(0);
  const presetSelectRef = useRef<HTMLSelectElement>(null);

  const uiUpdateRef = useRef(0);
  const scroller = useRef<HTMLDivElement>(null);
  const editor = useRef<HTMLElement>(null);

  const showMap = () => {
    if (scroller.current) scroller.current.scrollTop = 0;
    canvasRef.current?.focus({ preventScroll: true });
  };

  const showDesigner = () => {
    const root = scroller.current;
    if (!root || !editor.current) return;
    root.scrollTop += editor.current.getBoundingClientRect().top - root.getBoundingClientRect().top;
    editor.current.focus({ preventScroll: true });
  };

  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  const waveConfigJson = JSON.stringify(uiState.waveConfig, null, 2);
  // UI snapshots clone the wave list. Only replace drafts after an actual edit.
  useEffect(() => setWaveJson(waveConfigJson), [waveConfigJson]);

  useEffect(() => {
    return () => {
      if (toastTimeoutRef.current) {
        clearTimeout(toastTimeoutRef.current);
      }
    };
  }, []);

  const syncUiState = useCallback(() => {
    const snapshot = engine.getUiState();
    setUiState(snapshot);
  }, [engine]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
    }
    toastTimeoutRef.current = setTimeout(() => {
      setToast(null);
    }, 2400);
  }, []);

  const applyPreset = useCallback(
    (index: number) => {
      const preset = QUICK_PLAY_PRESETS[index];
      if (!preset) return;
      const result = engine.dispatch({
        type: "apply-preset",
        pathCells: preset.pathCells,
        waveConfig: preset.waveConfig,
        spawnInterval: preset.spawnInterval,
        startingGold: preset.startingGold,
        startingLives: preset.startingLives,
        editing: false,
      });
      if (!result.ok && result.toast) showToast(result.toast);
      setSelected(null);
      setSelectedPresetIndex(index);
      syncUiState();
    },
    [engine, showToast, syncUiState],
  );

  useEffect(() => {
    applyPreset(0);
  }, [applyPreset]);

  const getCanvasCell = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    // Map CSS coordinates to cells independent of the backing pixel density.
    const x = Math.floor(((clientX - rect.left) * uiState.gridSize) / rect.width);
    const y = Math.floor(((clientY - rect.top) * uiState.gridSize) / rect.height);
    if (x < 0 || y < 0 || x >= uiState.gridSize || y >= uiState.gridSize) {
      return null;
    }
    return { x, y };
  };

  const handlePlacement = (cell: Vec) => {
    const result = engine.dispatch({ type: "place-tower", cell });
    if (!result.ok) {
      if (result.toast) showToast(result.toast);
      return;
    }
    syncUiState();
    setSelected(engine.getState().towers.length - 1);
  };

  const handleCanvasClick = (e: React.MouseEvent) => {
    const coords = getCanvasCell(e.clientX, e.clientY);
    if (!coords) return;
    cursorRef.current = coords;
    const state = engine.getState();
    if (state.editing) {
      const result = engine.dispatch({
        type: "add-path-cell",
        cell: coords,
      });
      if (!result.ok && result.toast) showToast(result.toast);
      syncUiState();
      return;
    }
    const existing = state.towers.findIndex(
      (tower) => tower.x === coords.x && tower.y === coords.y,
    );
    if (existing >= 0) {
      setSelected(existing);
      return;
    }
    handlePlacement(coords);
  };

  const handleCanvasMove = (e: React.MouseEvent) => {
    const coords = getCanvasCell(e.clientX, e.clientY);
    if (!coords) {
      hoveredRef.current = null;
      draw();
      return;
    }
    const idx = engine
      .getState()
      .towers.findIndex((t) => t.x === coords.x && t.y === coords.y);
    hoveredRef.current = idx >= 0 ? idx : null;
    draw();
  };

  const handleCanvasLeave = () => {
    hoveredRef.current = null;
    draw();
  };

  const sellTower = (index: number) => {
    const result = engine.dispatch({ type: "sell-tower", index });
    if (!result.ok && result.toast) showToast(result.toast);
    setSelected(null);
    syncUiState();
  };

  const handleCanvasContext = (e: React.MouseEvent) => {
    e.preventDefault();
    const coords = getCanvasCell(e.clientX, e.clientY);
    if (!coords) return;
    const idx = engine
      .getState()
      .towers.findIndex(
        (tower) => tower.x === coords.x && tower.y === coords.y,
      );
    if (idx < 0) return;
    sellTower(idx);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      const current = cursorRef.current;
      const next = { ...current };
      if (e.key === "ArrowUp")
        next.y = clamp(current.y - 1, 0, uiState.gridSize - 1);
      if (e.key === "ArrowDown")
        next.y = clamp(current.y + 1, 0, uiState.gridSize - 1);
      if (e.key === "ArrowLeft")
        next.x = clamp(current.x - 1, 0, uiState.gridSize - 1);
      if (e.key === "ArrowRight")
        next.x = clamp(current.x + 1, 0, uiState.gridSize - 1);
      cursorRef.current = next;
      draw();
      return;
    }

    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const current = cursorRef.current;
      if (uiState.editing) {
        const result = engine.dispatch({
          type: "add-path-cell",
          cell: current,
        });
        if (!result.ok && result.toast) showToast(result.toast);
        syncUiState();
      } else {
        const existing = engine
          .getState()
          .towers.findIndex(
            (tower) => tower.x === current.x && tower.y === current.y,
          );
        if (existing >= 0) {
          setSelected(existing);
        } else {
          handlePlacement(current);
        }
      }
      return;
    }

    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      if (uiState.editing) {
        const result = engine.dispatch({ type: "undo-path-cell" });
        if (!result.ok && result.toast) showToast(result.toast);
        syncUiState();
      } else if (selectedRef.current !== null) {
        sellTower(selectedRef.current);
      }
      return;
    }

    if (e.key === "Escape") {
      e.preventDefault();
      setSelected(null);
      return;
    }

    if (e.key.toLowerCase() === "t" && selectedRef.current !== null) {
      e.preventDefault();
      const tower = engine.getState().towers[selectedRef.current];
      if (!tower) return;
      const targeting = getNextTargetingMode(tower.targeting);
      engine.dispatch({
        type: "set-tower-targeting",
        index: selectedRef.current,
        targeting,
      });
      syncUiState();
      showToast(`Targeting: ${TARGETING_LABELS[targeting].toUpperCase()}`);
      return;
    }
  };

  const addWave = () => {
    const waves = [...uiState.waveConfig, []];
    engine.dispatch({ type: "set-wave-config", waves });
    syncUiState();
  };

  const addEnemyToWave = (
    index: number,
    type: keyof typeof ENEMY_TYPES,
  ) => {
    const waves = uiState.waveConfig.map((wave) => [...wave]);
    waves[index].push(type);
    engine.dispatch({ type: "set-wave-config", waves });
    syncUiState();
  };

  const importWaves = () => {
    try {
      const data = JSON.parse(waveJson);
      const result = engine.dispatch({ type: "set-wave-config", waves: data });
      if (!result.ok) {
        showToast(result.toast || "Invalid wave configuration.");
        return;
      }
      syncUiState();
      showToast("Waves imported.");
    } catch {
      showToast("Invalid wave JSON.");
    }
  };

  const exportWaves = async () => {
    setWaveJson(waveConfigJson);
    try {
      await navigator.clipboard.writeText(waveConfigJson);
      showToast("Wave JSON copied to clipboard.");
    } catch {
      showToast("Copy the wave JSON manually from the editor.");
    }
  };

  const resetRun = () => {
    engine.dispatch({ type: "reset-run" });
    setSelected(null);
    syncUiState();
  };

  const startRun = () => {
    const { route, routeError } = engine.getState();
    if (routeError || route.length < 2) {
      showToast("Finish a valid route before launching waves.");
      return;
    }
    const result = engine.dispatch({ type: "start-run" });
    if (!result.ok && result.toast) {
      showToast(result.toast);
      return;
    }
    syncUiState();
  };

  const returnToBuild = () => {
    engine.dispatch({ type: "reset-run" });
    engine.dispatch({ type: "set-editing", editing: false });
    setSelected(null);
    syncUiState();
  };

  const clearRoute = () => {
    engine.dispatch({ type: "reset-run" });
    engine.dispatch({ type: "clear-path-cells" });
    engine.dispatch({ type: "set-editing", editing: true });
    setSelected(null);
    syncUiState();
  };

  const clearTowers = () => {
    engine.dispatch({ type: "clear-towers" });
    setSelected(null);
    syncUiState();
  };

  const undoRoute = () => {
    const result = engine.dispatch({ type: "undo-path-cell" });
    if (!result.ok && result.toast) showToast(result.toast);
    syncUiState();
  };

  const upgrade = (type: "range" | "damage") => {
    if (selectedRef.current === null) return;
    const result = engine.dispatch({
      type: "upgrade-tower",
      index: selectedRef.current,
      upgrade: type,
    });
    if (!result.ok && result.toast) showToast(result.toast);
    syncUiState();
  };

  const inProgress = uiState.runStatus === "running" || uiState.runStatus === "countdown";
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) {
      renderer.render(ctx, engine.getState(), {
        hoveredIndex: hoveredRef.current,
        selectedIndex: selectedRef.current,
        cursor: cursorRef.current,
        showCursor: canvasFocusedRef.current,
      });
    }
  }, [engine, renderer]);

  useEffect(() => {
    if (isFocused && !layoutPaused && !inProgress) draw();
  }, [draw, isFocused, layoutPaused, inProgress, selected, uiState]);

  // The engine already uses 120 Hz physics steps. Submit just one map per
  // browser frame, including when a slow display requires several steps.
  useGameLoop((delta) => {
    const before = engine.getState().stats.elapsedMs;
    engine.tick(delta);
    if (engine.getState().stats.elapsedMs !== before) draw();
    uiUpdateRef.current += delta;
    if (uiUpdateRef.current >= 0.25 || engine.getState().runStatus !== uiState.runStatus) {
      uiUpdateRef.current = 0;
      syncUiState();
    }
  }, isFocused && !layoutPaused && inProgress);

  const selectedTower = useMemo(
    () => (selected !== null ? uiState.towers[selected] : null),
    [selected, uiState.towers],
  );

  const getTowerSellValue = (tower: Tower) => {
    let total = uiState.baseTowerCost;
    for (let lvl = 1; lvl < tower.level; lvl += 1) {
      total += getUpgradeCost(lvl);
    }
    return Math.max(1, Math.floor(total * 0.6));
  };

  const modeLabel = uiState.editing
    ? "Path Editing"
    : uiState.runStatus === "running"
    ? "Defense Active"
    : uiState.runStatus === "countdown"
    ? "Wave Countdown"
    : "Planning";

  const waveStatus = uiState.runStatus === "victory"
    ? "All waves cleared"
    : uiState.runStatus === "defeat"
    ? "Base overrun"
    : uiState.countdown !== null
    ? `Next wave in ${Math.ceil(uiState.countdown)}s`
    : uiState.runStatus === "running"
    ? `${uiState.enemies.length} enemies active`
    : `${uiState.waveConfig.length} wave${
        uiState.waveConfig.length === 1 ? "" : "s"
      } queued`;

  const instructions = uiState.editing
    ? "Tap adjacent cells from the entrance to the shield. Press Enter to paint with the keyboard."
    : selectedTower
    ? "Choose a target or upgrade your tower."
    : `Tap the grass near the road to build a tower (${uiState.baseTowerCost} gold). Stop enemies before they reach the shield.`;

  const routeValid = uiState.route.length >= 2 && !uiState.routeError;

  const showOverlay =
    uiState.runStatus === "victory" || uiState.runStatus === "defeat";

  return (
    <GameLayout
      gameId="tower-defense"
      onPauseChange={setLayoutPaused}
      pauseHotkeys={["p"]}
      isFocused={isFocused}
    >
      <div className={styles.game}>
        <div ref={scroller} className={styles.scroller}>
          {toast && (
            <div className={styles.notification} role="status">
              <span>{toast}</span>
            </div>
          )}
          <div className={styles.stage}>
            <div className={styles.field}>
              <canvas
                width={420}
                height={420}
                ref={canvasRef}
                className={styles.map}
                aria-label="Tower defense map canvas"
                onClick={handleCanvasClick}
                onContextMenu={handleCanvasContext}
                onMouseMove={handleCanvasMove}
                onMouseLeave={handleCanvasLeave}
                onKeyDown={handleKeyDown}
                onFocus={() => {
                  canvasFocusedRef.current = true;
                  draw();
                }}
                onBlur={() => {
                  canvasFocusedRef.current = false;
                  draw();
                }}
                tabIndex={0}
              />
              {showOverlay && (
                <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/70 p-4 text-center text-[color:var(--kali-text)]">
                  <div className="w-full max-w-sm space-y-3 rounded-lg border border-[color:var(--kali-border)] bg-[color:var(--kali-panel)]/95 p-4 shadow-kali-panel">
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-[color:var(--kali-text)]">
                      {uiState.runStatus === "victory" ? "Victory" : "Game Over"}
                    </h3>
                    <p className="text-[0.7rem] text-[color:var(--kali-text)] opacity-80">
                      {uiState.runStatus === "victory"
                        ? "All waves cleared. Review your run stats below."
                        : "Lives depleted. Adjust your build or route and try again."}
                    </p>
                    <div className="rounded-md border border-[color:var(--kali-border)] bg-[color:var(--kali-panel)]/80 p-3 text-[0.65rem] text-[color:var(--kali-text)]">
                      <p>Waves cleared: {uiState.stats.wavesCleared}</p>
                      <p>Enemies defeated: {uiState.stats.enemiesDefeated}</p>
                      <p>Enemies leaked: {uiState.stats.enemiesLeaked}</p>
                      <p>
                        Time: {(uiState.stats.elapsedMs / 1000).toFixed(1)}s
                      </p>
                    </div>
                    <div className="flex flex-wrap justify-center gap-2 text-[0.7rem]">
                      <button
                        type="button"
                        className="rounded-md border border-[color:var(--kali-border)] bg-kali-control px-3 py-1 font-semibold text-black transition hover:brightness-110"
                        onClick={startRun}
                      >
                        Restart
                      </button>
                      <button
                        type="button"
                        className="rounded-md border border-[color:var(--kali-border)] bg-[color:var(--kali-panel-highlight)] px-3 py-1 font-semibold text-[color:var(--kali-text)] transition hover:bg-[color:var(--kali-panel)]"
                        onClick={returnToBuild}
                      >
                        Return to Build
                      </button>
                      <button
                        type="button"
                        className="rounded-md border border-[color:var(--kali-border)] bg-[color:var(--kali-panel-highlight)] px-3 py-1 font-semibold text-[color:var(--kali-text)] transition hover:bg-[color:var(--kali-panel)]"
                        onClick={() => presetSelectRef.current?.focus()}
                      >
                        Change Preset
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
            <section className={styles.hud} aria-label="Defense controls">
              <div className={styles.status}>
                <span>{modeLabel}</span>
                <strong>{uiState.lives} lives · {uiState.gold} gold</strong>
              </div>
              <div className={styles.wave} data-testid="tower-defense-wave">
                <strong>Wave {uiState.waveNumber}</strong>
                <span>{waveStatus}</span>
              </div>
              <div className={styles.row}>
                <button
                  type="button"
                  className={styles.primary}
                  onClick={startRun}
                  disabled={!routeValid || inProgress}
                >
                  Start Waves
                </button>
                <button type="button" onClick={resetRun}>Reset Run</button>
              </div>
              {uiState.routeError && <p className="text-amber-200">{uiState.routeError}</p>}
              <p className="text-slate-300">{instructions}</p>
              {selectedTower && selected !== null && !uiState.editing && (
                <div className={styles.upgrades}>
                  <strong>Tower · Lv {selectedTower.level}</strong>
                  <span>Range {selectedTower.range.toFixed(1)} · Damage {selectedTower.damage.toFixed(1)}</span>
                  <div className={styles.row}>
                    <button
                      type="button"
                      onClick={() => upgrade("range")}
                      disabled={uiState.gold < getUpgradeCost(selectedTower.level)}
                    >
                      Increase Range ({getUpgradeCost(selectedTower.level)}g)
                    </button>
                    <button
                      type="button"
                      onClick={() => upgrade("damage")}
                      disabled={uiState.gold < getUpgradeCost(selectedTower.level)}
                    >
                      Increase Damage ({getUpgradeCost(selectedTower.level)}g)
                    </button>
                  </div>
                  <span>Targeting · T to cycle</span>
                  <div className={styles.row}>
                    {TARGETING_MODES.map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        aria-pressed={selectedTower.targeting === mode}
                        onClick={() => {
                          if (selectedRef.current === null) return;
                          engine.dispatch({
                            type: "set-tower-targeting",
                            index: selectedRef.current,
                            targeting: mode,
                          });
                          syncUiState();
                        }}
                      >
                        {TARGETING_LABELS[mode]}
                      </button>
                    ))}
                  </div>
                  <div className={styles.row}>
                    <button type="button" onClick={() => sellTower(selected)} title="Right-click or Delete to sell">
                      Sell for {getTowerSellValue(selectedTower)}g
                    </button>
                    <button type="button" onClick={() => setSelected(null)}>Done</button>
                  </div>
                </div>
              )}
              <div className={styles.row}>
                <button
                  type="button"
                  onClick={() => {
                    engine.dispatch({ type: "set-editing", editing: !uiState.editing });
                    setSelected(null);
                    syncUiState();
                  }}
                  disabled={inProgress}
                >
                  {uiState.editing ? "Finish Editing" : "Edit Route"}
                </button>
                <button type="button" onClick={showDesigner}>Wave Designer</button>
              </div>
              {uiState.editing && (
                <div className={styles.row}>
                  <button type="button" onClick={undoRoute} disabled={inProgress || !uiState.pathCells.length}>
                    Undo Route
                  </button>
                  <button type="button" onClick={clearRoute} disabled={inProgress}>Clear Route</button>
                </div>
              )}
              <label htmlFor="preset-select" className="text-slate-200">Preset</label>
              <div className={styles.row}>
                <select
                  id="preset-select"
                  ref={presetSelectRef}
                  value={QUICK_PLAY_PRESETS[selectedPresetIndex]?.id}
                  onChange={(e) => {
                    const index = QUICK_PLAY_PRESETS.findIndex(
                      (preset) => preset.id === e.target.value,
                    );
                    if (index >= 0) setSelectedPresetIndex(index);
                  }}
                  disabled={inProgress}
                >
                  {QUICK_PLAY_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.name}
                    </option>
                  ))}
                </select>
                <button type="button" onClick={() => applyPreset(selectedPresetIndex)} disabled={inProgress}>
                  Apply Preset
                </button>
              </div>
              <p className="text-xs text-slate-300">{QUICK_PLAY_PRESETS[selectedPresetIndex]?.summary}</p>
            </section>
          </div>
          <section ref={editor} tabIndex={-1} className={styles.designer} aria-label="Wave editor">
            <div className={styles.row}>
              <h2 className="grow font-semibold">Wave Designer</h2>
              <button type="button" onClick={showMap}>Back to map</button>
            </div>
            <div className={styles.row}>
              {!uiState.editing && (
                <>
                  <button type="button" onClick={undoRoute} disabled={inProgress || !uiState.pathCells.length}>
                    Undo Route
                  </button>
                  <button type="button" onClick={() => { clearRoute(); showMap(); }} disabled={inProgress}>Clear Route</button>
                </>
              )}
              <button type="button" onClick={clearTowers}>Clear Towers</button>
            </div>
            <p className="mt-1 text-[0.7rem] text-[color:var(--kali-text)] opacity-80">
              Queue enemy types for each wave. Empty waves advance automatically, and spawn pacing is adjustable below.
            </p>
            <div className="mt-3 max-h-56 space-y-2 overflow-y-auto pr-1">
              {uiState.waveConfig.map((wave, i) => (
                <div
                  key={i}
                  className="rounded border border-[color:var(--kali-border)]/70 bg-[color:var(--kali-panel)]/70 p-2"
                >
                  <div className="flex items-center justify-between gap-2 text-[0.7rem] font-medium uppercase tracking-wide text-[color:var(--kali-text)] opacity-80">
                    <span>Wave {i + 1}</span>
                    <span className="font-normal normal-case text-[color:var(--kali-text)] opacity-70">
                      {wave.length ? wave.join(", ") : "empty"}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1 text-[0.65rem]">
                    {(Object.keys(ENEMY_TYPES) as (keyof typeof ENEMY_TYPES)[]).map((t) => (
                      <button
                        key={t}
                        type="button"
                        className="rounded border border-[color:var(--kali-border)]/60 bg-[color:var(--kali-panel-highlight)] px-2 py-1 font-semibold uppercase tracking-wide text-[color:var(--color-primary)] transition hover:bg-[color:color-mix(in_srgb,var(--color-primary)_25%,var(--kali-panel))]"
                        disabled={inProgress}
                        onClick={() => addEnemyToWave(i, t)}
                      >
                        +{t}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <button
              type="button"
              className="mt-3 w-full rounded-md border border-dashed border-[color:var(--kali-border)] bg-[color:var(--kali-panel)]/80 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-[color:var(--kali-text)] transition hover:bg-[color:var(--kali-panel)]"
              disabled={inProgress}
              onClick={addWave}
            >
              Add Wave
            </button>
            <label
              className="mt-4 block text-xs font-semibold uppercase tracking-wide text-[color:var(--kali-text)] opacity-70"
              htmlFor="spawn-interval"
            >
              Spawn Interval ({uiState.spawnInterval.toFixed(1)}s)
            </label>
            <input
              id="spawn-interval"
              aria-label="Spawn interval"
              type="range"
              min={0.4}
              max={1.8}
              step={0.1}
              value={uiState.spawnInterval}
              onChange={(e) => {
                engine.dispatch({
                  type: "set-spawn-interval",
                  value: Number(e.target.value),
                });
                syncUiState();
              }}
              className="mt-2 w-full accent-[color:var(--color-primary)]"
            />
            <label
              className="mt-4 block text-xs font-semibold uppercase tracking-wide text-[color:var(--kali-text)] opacity-70"
              htmlFor="wave-json-editor"
            >
              Wave JSON
            </label>
            <textarea
              id="wave-json-editor"
              aria-label="Wave configuration JSON"
              className="mt-2 h-28 w-full rounded-md border border-[color:var(--kali-border)] bg-[color:var(--kali-panel)]/90 p-2 font-mono text-[0.65rem] text-[color:var(--kali-text)] focus:border-[color:var(--color-primary)] focus:outline-none"
              value={waveJson}
              onChange={(e) => setWaveJson(e.target.value)}
            />
            <div className={styles.row}>
              <button type="button" onClick={exportWaves}>Export Waves</button>
              <button type="button" disabled={inProgress} onClick={importWaves}>Import Waves</button>
            </div>
            {selectedTower && <RangeUpgradeTree tower={selectedTower} />}
            {!uiState.editing && <DpsCharts towers={uiState.towers} />}
          </section>
        </div>
      </div>
    </GameLayout>
  );
};

export default TowerDefense;
