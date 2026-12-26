import React, { useState, useEffect, useRef } from "react";
import seedrandom from "seedrandom";
import usePersistentState from "../../hooks/usePersistentState";
import useOPFS from "../../hooks/useOPFSJson";
import { copyToClipboard } from "../../utils/clipboard";

// Approximate pixel size of each grid cell for SVG overlay calculations
const CELL_SIZE = 32;
const GAP_SIZE = 4; // grid gap-1 in pixels

const DEFAULT_LISTS = {
  animales: { language: "es", words: ["GATO", "PERRO", "LEON", "CABALLO", "RANA", "MONO", "OSO", "ZORRO"] },
  animaux: { language: "fr", words: ["CHAT", "CHIEN", "LION", "CHEVAL", "SINGE", "OURS", "RENARD", "TIGRE"] },
  tiere: { language: "de", words: ["KATZE", "HUND", "FUCHS", "PFERD", "AFFE", "HASE", "TIGER", "WOLF"] },
  tech: {
    language: "en",
    words: [
      "REACT",
      "CODE",
      "TAILWIND",
      "NODE",
      "JAVASCRIPT",
      "HTML",
      "CSS",
      "PYTHON",
    ],
  },
  animals: {
    language: "en",
    words: ["DOG", "CAT", "EAGLE", "TIGER", "HORSE", "SHARK", "SNAKE", "LION"],
  },
  fruits: {
    language: "en",
    words: [
      "APPLE",
      "BANANA",
      "ORANGE",
      "GRAPE",
      "MANGO",
      "LEMON",
      "PEACH",
      "CHERRY",
    ],
  },
  colors: {
    language: "en",
    words: [
      "RED",
      "BLUE",
      "GREEN",
      "YELLOW",
      "PURPLE",
      "ORANGE",
      "BLACK",
      "WHITE",
    ],
  },
};

const ALPHABETS = {
  en: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  es: "ABCDEFGHIJKLMNÑOPQRSTUVWXYZ",
  fr: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  de: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
};

const DIFFICULTIES = {
  easy: { size: 10, count: 5 },
  medium: { size: 12, count: 8 },
  hard: { size: 15, count: 10 },
};

const MIN_TIME_LIMIT = 30;
const MAX_TIME_LIMIT = 600;

const parseBooleanParam = (value) => {
  if (value === null) return undefined;
  const normalized = String(value).toLowerCase();
  if (normalized === "1" || normalized === "true") return true;
  if (normalized === "0" || normalized === "false") return false;
  return undefined;
};

const cleanWordToken = (word, alphabet) => {
  if (!word) return "";
  const allowed = new Set(alphabet.split(""));
  const upper = word.trim().toUpperCase();
  return upper
    .split("")
    .filter((ch) => allowed.has(ch))
    .join("");
};

export const parseWordSearchPermalink = (urlOrQuery) => {
  const raw = String(urlOrQuery || "");
  const query = raw.includes("?") ? raw.split("?")[1] : raw;
  const params = new URLSearchParams(query);
  const parsed = {};

  const seed = params.get("seed")?.trim();
  if (seed) parsed.seed = seed;

  const difficulty = params.get("difficulty");
  if (difficulty && Object.hasOwn(DIFFICULTIES, difficulty)) {
    parsed.difficulty = difficulty;
  }

  const language = params.get("lang");
  if (language && Object.hasOwn(ALPHABETS, language)) {
    parsed.language = language;
  }

  const diagonals = parseBooleanParam(params.get("diagonals"));
  if (diagonals !== undefined) parsed.diagonals = diagonals;

  const challenge = parseBooleanParam(params.get("challenge"));
  if (challenge !== undefined) parsed.challenge = challenge;

  const rawLimit = Number(params.get("limit"));
  if (
    Number.isFinite(rawLimit) &&
    rawLimit >= MIN_TIME_LIMIT &&
    rawLimit <= MAX_TIME_LIMIT
  ) {
    parsed.timeLimit = rawLimit;
  }

  const listName = params.get("list")?.trim();
  if (listName) parsed.listName = listName;

  const alphabet = ALPHABETS[parsed.language || "en"];
  const rawWords = params.get("words");
  if (rawWords !== null) {
    const words = rawWords
      .split(",")
      .map((word) => cleanWordToken(word, alphabet))
      .filter(Boolean);
    if (words.length) {
      parsed.wordsOverride = words;
    }
  }

  return parsed;
};

const pickWords = (count, list, rng, lists, language) => {
  let pool;
  if (list && Object.hasOwn(lists, list) && lists[list]?.language === language) {
    pool = lists[list].words;
  } else {
    const available = Object.values(lists).filter(
      (l) => !language || l.language === language,
    );
    const chosen = available[Math.floor(rng() * available.length)]?.words || [];
    pool = chosen;
  }
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, count);
};
const randomLetter = (rng, alphabet) =>
  alphabet[Math.floor(rng() * alphabet.length)];

const ORTHO_DIRECTIONS = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
];

const DIAG_DIRECTIONS = [
  { dx: 1, dy: 1 },
  { dx: -1, dy: -1 },
  { dx: 1, dy: -1 },
  { dx: -1, dy: 1 },
];

const ALL_DIRECTIONS = [...ORTHO_DIRECTIONS, ...DIAG_DIRECTIONS];

export const generatePuzzle = (
  size,
  words,
  rng,
  alphabet,
  diagonals = true,
) => {
  const grid = Array.from({ length: size }, () => Array(size).fill(""));
  const placements = {};

  new Set(words).forEach((word) => {
    if (!word || word.length > size) return;
    let placed = false;
    for (let attempt = 0; attempt < 100 && !placed; attempt++) {
      const dirs = diagonals ? ALL_DIRECTIONS : ORTHO_DIRECTIONS;
      const dir = dirs[Math.floor(rng() * dirs.length)];
      // For a negative direction the first letter needs room before it.
      const origin = (delta) => {
        const span = Math.abs(delta) * (word.length - 1);
        return (delta < 0 ? span : 0) + Math.floor(rng() * (size - span));
      };
      const row = origin(dir.dy);
      const col = origin(dir.dx);

      let fits = true;
      for (let i = 0; i < word.length; i++) {
        const r = row + dir.dy * i;
        const c = col + dir.dx * i;
        if (grid[r][c] && grid[r][c] !== word[i]) {
          fits = false;
          break;
        }
      }

      if (fits) {
        for (let i = 0; i < word.length; i++) {
          const r = row + dir.dy * i;
          const c = col + dir.dx * i;
          grid[r][c] = word[i];
        }
        placements[word] = { row, col, dx: dir.dx, dy: dir.dy };
        placed = true;
      }
    }
  });

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!grid[r][c]) grid[r][c] = randomLetter(rng, alphabet);
    }
  }

  return { grid, placements, words: Object.keys(placements) };
};

const getPath = (start, end) => {
  if (!start || !end) return [];
  const [sr, sc] = start;
  const [er, ec] = end;
  const dx = Math.sign(ec - sc);
  const dy = Math.sign(er - sr);
  const len = Math.max(Math.abs(ec - sc), Math.abs(er - sr));
  if (dx !== 0 && dy !== 0 && Math.abs(ec - sc) !== Math.abs(er - sr))
    return [];
  const path = [];
  for (let i = 0; i <= len; i++) {
    path.push([sr + dy * i, sc + dx * i]);
  }
  return path;
};

const WordSearch = ({ windowMeta } = {}) => {
  const isFocused = windowMeta?.isFocused ?? true;
  const [difficulty, setDifficulty] = usePersistentState(
    "wordsearch-difficulty",
    "easy",
  );
  const [listName, setListName] = usePersistentState(
    "wordsearch-list",
    "random",
  );
  const [language, setLanguage] = usePersistentState(
    "wordsearch-language",
    "en",
  );
  const [seed, setSeed] = usePersistentState("wordsearch-seed", () =>
    Math.random().toString(36).slice(2, 10),
  );
  const [customLists, setCustomLists, listsReady] = useOPFS(
    "wordsearch-lists.json",
    {},
  );
  const allLists = { ...DEFAULT_LISTS, ...customLists };
  const { size: SIZE } = DIFFICULTIES[difficulty] || DIFFICULTIES.easy;
  const [bestTimes, setBestTimes] = usePersistentState(
    "wordsearch-best-times",
    {},
  );
  const [sound, setSound] = usePersistentState("wordsearch-sound", true);
  const [diagonals, setDiagonals] = usePersistentState(
    "wordsearch-diagonals",
    true,
  );
  const [challenge, setChallenge] = usePersistentState(
    "wordsearch-challenge",
    false,
  );
  const [timeLimit, setTimeLimit] = usePersistentState(
    "wordsearch-time-limit",
    120,
  );
  const [streak, setStreak] = usePersistentState("wordsearch-streak", 0);
  const [newListName, setNewListName] = useState("");
  const [newListWords, setNewListWords] = useState("");
  const [newListLang, setNewListLang] = useState("en");

  const [puzzle, setPuzzle] = useState({ grid: [], placements: {}, words: [] });
  const { grid, placements, words } = puzzle;
  const GRID_PIXELS = SIZE * (CELL_SIZE + GAP_SIZE) - GAP_SIZE;
  const [foundWords, setFoundWords] = useState([]);
  const [foundCells, setFoundCells] = useState([]);
  const [time, setTime] = useState(challenge ? timeLimit : 0);
  const [manualPause, setPaused] = useState(false);
  const solved = words.length > 0 && foundWords.length === words.length;
  const paused = manualPause || !isFocused || solved;
  const [start, setStart] = useState(null);
  const [end, setEnd] = useState(null);
  const [selecting, setSelecting] = useState(false);
  const selection = getPath(start, end);
  const [pending, setPending] = useState(false);
  const [focusIndex, setFocusIndex] = useState(0);
  const [hintCells, setHintCells] = useState([]);
  const [lassos, setLassos] = useState([]);
  const polyRefs = useRef([]);
  const prefersReducedMotion = useRef(false);
  const [announcement, setAnnouncement] = useState("");
  const [shareFallbackUrl, setShareFallbackUrl] = useState("");
  const timerRef = useRef(null);
  const gridRef = useRef(null);
  const hintTimer = useRef(null);
  const winTimer = useRef(null);
  const activeSeed = useRef(seed);

  useEffect(() => () => {
    clearTimeout(hintTimer.current);
    clearTimeout(winTimer.current);
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      prefersReducedMotion.current = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
    }
  }, []);

  useEffect(() => {
    if (!listsReady) return;
    const parsed =
      typeof window !== "undefined"
        ? parseWordSearchPermalink(window.location.search)
        : {};
    reset({ failed: false, ...parsed, seed: parsed.seed || seed });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listsReady]);

  const playBeep = () => {
    if (!sound) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = 600;
      osc.start();
      setTimeout(() => {
        osc.stop();
        ctx.close();
      }, 150);
    } catch {
      // ignore audio errors
    }
  };

  useEffect(() => {
    if (!paused && words.length) {
      timerRef.current = setInterval(
        () => setTime((t) => (challenge ? t - 1 : t + 1)),
        1000,
      );
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [paused, challenge, words.length]);

  useEffect(() => {
    if (challenge && time <= 0 && words.length && !paused) {
      setStreak(0);
      reset({ failed: true });
      setAnnouncement("Time’s up. Try a fresh puzzle!");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [challenge, time]);

  useEffect(() => {
    if (words.length && foundWords.length === words.length) {
      setPaused(true);
      const elapsed = challenge ? timeLimit - time : time;
      setBestTimes((bt) => {
        const best = bt[difficulty];
        if (best === undefined || elapsed < best) {
          return { ...bt, [difficulty]: elapsed };
        }
        return bt;
      });
      setStreak((s) => s + 1);
      winTimer.current = setTimeout(() => reset({ failed: false }), 1500);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foundWords, words, time, difficulty, setBestTimes]);

  useEffect(() => {
    if (!lassos.length || prefersReducedMotion.current) return;
    const poly = polyRefs.current[lassos.length - 1];
    if (!poly?.getTotalLength) return;
    let frame;
    const length = poly.getTotalLength();
    poly.style.strokeDasharray = length;
    poly.style.strokeDashoffset = length;
    let begin;
    const animate = (ts) => {
      if (begin === undefined) begin = ts;
      const progress = Math.min((ts - begin) / 600, 1);
      poly.style.strokeDashoffset = length * (1 - progress);
      if (progress < 1) frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [lassos]);

  const handleMouseDown = (r, c) => {
    if (paused) return;
    if (!pending) setStart([r, c]);
    setEnd([r, c]);
    setSelecting(true);
  };

  const handleMouseEnter = (r, c) => {
    if (paused) return;
    if (selecting) setEnd([r, c]);
  };

  const clearSelection = () => {
    setSelecting(false);
    setPending(false);
    setStart(null);
    setEnd(null);
  };

  const finishSelection = (path) => {
    if (paused || !path.length) {
      clearSelection();
      return;
    }
    const letters = path.map(([r, c]) => grid[r][c]).join("");
    const reverse = letters.split("").reverse().join("");
    const isDiagonal = path.length > 1 && path[0][0] !== path[1][0] && path[0][1] !== path[1][1];
    const match = (diagonals || !isDiagonal) && words.find((w) => w === letters || w === reverse);
    if (match && !foundWords.includes(match)) {
      setFoundWords([...foundWords, match]);
      setFoundCells([...foundCells, ...path]);
      setLassos((ls) => [...ls, { word: match, path }]);
      setAnnouncement(`${match} found`);
      playBeep();
    } else if (!pending && path.length === 1) {
      // A single tap selects the first letter. A second tap finishes the word.
      setStart(path[0]);
      setEnd(path[0]);
      setSelecting(false);
      setPending(true);
      return;
    }
    clearSelection();
  };

  const handlePointer = (e) => {
    if (paused || e.pointerType === "mouse" || !e.isPrimary) return;
    const rect = gridRef.current.getBoundingClientRect();
    const c = Math.floor(((e.clientX - rect.left) / rect.width) * SIZE);
    const r = Math.floor(((e.clientY - rect.top) / rect.height) * SIZE);
    if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) {
      if (e.type === "pointerup") clearSelection();
      return;
    }
    if (e.type === "pointerdown") {
      // touch-action: none keeps the gesture in the grid. Prevent duplicate mouse events.
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      handleMouseDown(r, c);
    } else if (selecting && e.type === "pointerup") {
      finishSelection(getPath(start, [r, c]));
    } else if (selecting) {
      handleMouseEnter(r, c);
    }
  };

  const handleCellKey = (e, r, c) => {
    if (paused || e.altKey || e.metaKey || e.ctrlKey) return;
    const index = r * SIZE + c;
    const adjacent = {
      ArrowLeft: c ? index - 1 : index,
      ArrowRight: c + 1 < SIZE ? index + 1 : index,
      ArrowUp: r ? index - SIZE : index,
      ArrowDown: r + 1 < SIZE ? index + SIZE : index,
    };
    if (Object.hasOwn(adjacent, e.key)) {
      gridRef.current.children[adjacent[e.key]].focus();
    } else if (e.key === "Escape") {
      clearSelection();
    } else if (e.key === " " || e.key === "Enter") {
      if (!e.repeat) finishSelection(getPath(start ?? [r, c], [r, c]));
    } else {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
  };

  const showHint = () => {
    const remaining = words.filter((w) => !foundWords.includes(w));
    if (!remaining.length) return;
    const word = remaining[Math.floor(Math.random() * remaining.length)];
    const { row, col, dx, dy } = placements[word];
    const cells = [];
    for (let i = 0; i < word.length; i++) {
      const r = row + dy * i;
      const c = col + dx * i;
      cells.push([r, c]);
    }
    setAnnouncement(`Find ${word}`);
    setHintCells(cells);
    clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => setHintCells([]), 1000);
  };

  const addList = async () => {
    if (!newListName.trim() || !newListWords.trim()) return;
    const name = newListName.trim();
    const submitted = [...new Set(newListWords.split(",")
      .map((w) => cleanWordToken(w, ALPHABETS[newListLang]))
      .filter(Boolean))];
    const wordsArr = submitted.filter(word => word.length <= SIZE);
    const omitted = submitted.filter(word => word.length > SIZE);
    if (!wordsArr.length) {
      setAnnouncement(`Use words with 1 to ${SIZE} letters.`);
      return;
    }
    if (Object.hasOwn(DEFAULT_LISTS, name) || name === "random") {
      setAnnouncement("Choose another list name.");
      return;
    }
    const saved = await setCustomLists({
      ...customLists,
      [name]: { language: newListLang, words: wordsArr },
    });
    const result = saved ? `Saved ${name}. Select it in Word list.` : `${name} is available for this session only.`;
    setAnnouncement(omitted.length ? `${result} Omitted ${omitted.join(", ")} because the board fits at most ${SIZE} letters.` : result);
    setNewListName("");
    setNewListWords("");
  };

  const share = () => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.searchParams.set("seed", activeSeed.current);
    if (!url.pathname.includes("/apps/word_search")) url.searchParams.set("app", "word-search");
    url.searchParams.set("difficulty", difficulty);
    url.searchParams.set("diagonals", diagonals ? "1" : "0");
    url.searchParams.set("challenge", challenge ? "1" : "0");
    url.searchParams.set("limit", String(timeLimit));
    url.searchParams.set("list", listName);
    url.searchParams.set("lang", language);
    if (words.length) {
      url.searchParams.set("words", words.join(","));
    } else {
      url.searchParams.delete("words");
    }
    const permalink = url.toString();
    copyToClipboard(permalink).then((copied) => {
      if (copied) {
        setShareFallbackUrl("");
        setAnnouncement("Link copied to clipboard");
        return;
      }
      setShareFallbackUrl(permalink);
      setAnnouncement("Unable to copy link");
    });
  };

  function reset(options = {}) {
    const {
      failed = true,
      seed: seedOverride,
      diagonals: diagonalsOverride,
      difficulty: difficultyOverride,
      language: languageOverride,
      challenge: challengeOverride,
      timeLimit: timeLimitOverride,
      listName: listNameOverride,
      wordsOverride,
    } = options;

    const requestedDifficulty = difficultyOverride ?? difficulty;
    const effectiveDifficulty = Object.hasOwn(DIFFICULTIES, requestedDifficulty) ? requestedDifficulty : "easy";
    const effectiveLanguage =
      Object.hasOwn(ALPHABETS, languageOverride ?? language) ? languageOverride ?? language : "en";
    const effectiveChallenge =
      challengeOverride !== undefined ? challengeOverride : challenge;
    const effectiveTimeLimit =
      timeLimitOverride !== undefined ? timeLimitOverride : timeLimit;
    const effectiveDiagonals =
      diagonalsOverride !== undefined ? diagonalsOverride : diagonals;
    const requestedListName =
      listNameOverride !== undefined ? listNameOverride : listName;
    const effectiveListName =
      requestedListName === "random" || allLists[requestedListName]?.language === effectiveLanguage
        ? requestedListName
        : "random";
    const { size: effectiveSize, count: effectiveWordCount } =
      DIFFICULTIES[effectiveDifficulty] || DIFFICULTIES.easy;

    const s = seedOverride || Math.random().toString(36).slice(2, 10);
    clearTimeout(winTimer.current);
    clearTimeout(hintTimer.current);
    activeSeed.current = s;
    setSeed(s);
    if (effectiveDifficulty !== difficulty) {
      setDifficulty(effectiveDifficulty);
    }
    if (effectiveLanguage !== language) {
      setLanguage(effectiveLanguage);
    }
    if (challengeOverride !== undefined && effectiveChallenge !== challenge) {
      setChallenge(effectiveChallenge);
    }
    if (timeLimitOverride !== undefined && effectiveTimeLimit !== timeLimit) {
      setTimeLimit(effectiveTimeLimit);
    }
    if (diagonalsOverride !== undefined && effectiveDiagonals !== diagonals) {
      setDiagonals(effectiveDiagonals);
    }
    if (effectiveListName !== listName) {
      setListName(effectiveListName);
    }

    const rng = seedrandom(s);
    const chosenWords =
      wordsOverride && wordsOverride.length
        ? wordsOverride
        : pickWords(
            effectiveWordCount,
            effectiveListName === "random" ? undefined : effectiveListName,
            seedrandom(`list:${s}`),
            allLists,
            effectiveLanguage,
          );

    const next = generatePuzzle(
      effectiveSize,
      chosenWords,
      rng,
      ALPHABETS[effectiveLanguage] || ALPHABETS.en,
      effectiveDiagonals,
    );
    setPuzzle(next);
    setAnnouncement(next.words.length
      ? ""
      : "No words fit this grid. Select a different list or difficulty.");
    setFoundWords([]);
    setFoundCells([]);
    setTime(effectiveChallenge ? effectiveTimeLimit : 0);
    setHintCells([]);
    setStart(null);
    setEnd(null);
    setFocusIndex(0);
    setPending(false);
    setShareFallbackUrl("");
    setLassos([]);
    polyRefs.current = [];
    setSelecting(false);
    setPaused(false);
    if (failed) setStreak(0);
  }

  return (
    <div className="search-game h-full w-full overflow-auto text-white select-none">
      <div className="search-layout">
        <div
          className="board relative aspect-square"
          style={{ "--size": SIZE }}
          onMouseLeave={() => { if (selecting) finishSelection(selection); }}
        >
          <div
            ref={gridRef}
            role="group"
            aria-label="Letter grid"
            className="letters grid h-full w-full"
            style={{
              gridTemplateColumns: `repeat(${SIZE}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${SIZE}, minmax(0, 1fr))`,
              touchAction: "none",
            }}
            onPointerDown={handlePointer}
            onPointerMove={handlePointer}
            onPointerUp={handlePointer}
            onPointerCancel={clearSelection}
          >
            {grid.map((row, r) =>
              row.map((letter, c) => {
                const isSelected = selection.some(
                  ([sr, sc]) => sr === r && sc === c,
                );
                const isFound = foundCells.some(
                  ([sr, sc]) => sr === r && sc === c,
                );
                const isHint = hintCells.some(
                  ([sr, sc]) => sr === r && sc === c,
                );
                return (
                  <button
                    type="button"
                    key={`${r}-${c}`}
                    tabIndex={focusIndex === r * SIZE + c ? 0 : -1}
                    aria-label={`${letter}, row ${r + 1}, column ${c + 1}${isFound ? ", found" : ""}`}
                    aria-pressed={isSelected}
                    onFocus={() => setFocusIndex(r * SIZE + c)}
                    onKeyDown={(e) => handleCellKey(e, r, c)}
                    onMouseDown={(e) => { if (!e.button) handleMouseDown(r, c); }}
                    onMouseEnter={() => handleMouseEnter(r, c)}
                    onMouseUp={() => { if (selecting) finishSelection(getPath(start, [r, c])); }}
                    data-state={isSelected ? "selected" : isHint ? "hint" : isFound ? "found" : undefined}
                  >
                    {letter}
                  </button>
                );
              }),
            )}
          </div>
          <svg
            className="absolute top-0 left-0 pointer-events-none"
            width="100%"
            height="100%"
            viewBox={`0 0 ${GRID_PIXELS} ${GRID_PIXELS}`}
          >
            {lassos.map((l, i) => (
              <polyline
                key={l.word}
                ref={(el) => { polyRefs.current[i] = el; }}
                points={l.path
                  .map(
                    ([r, c]) =>
                      `${c * (CELL_SIZE + GAP_SIZE) + CELL_SIZE / 2},${
                        r * (CELL_SIZE + GAP_SIZE) + CELL_SIZE / 2
                      }`,
                  )
                  .join(" ")}
                stroke="#98ffd4"
                strokeWidth="22"
                strokeOpacity=".18"
                fill="none"
                strokeLinecap="round"
              />
            ))}
          </svg>
          {manualPause && !solved && <div className="paused">Paused</div>}
        </div>
        <div className="controls">
          <div className="stats">
            <div>
              Time: {time}s{" "}
              {bestTimes[difficulty] !== undefined &&
                `| Best: ${bestTimes[difficulty]}s`}
            </div>
            <div>
              Found: {foundWords.length}/{words.length}
            </div>
            <div>Streak: {streak}</div>
          </div>
          <div className="list">
            {words.map((w) => (
              <div
                key={w}
                className={
                  foundWords.includes(w) ? "line-through text-green-400" : ""
                }
              >
                {w}
              </div>
            ))}
          </div>
          <p role="status" className="mb-2 text-sm text-amber-200">
            {solved ? "Puzzle solved!" : pending ? "Select the last letter." : announcement || "Drag or tap both ends of a word."}
          </p>
          <div className="actions">
            <button
              className="px-4 py-1 bg-gray-700 hover:bg-gray-600"
              onClick={showHint}
              disabled={paused || !words.length}
            >
              Hint
            </button>
            <button
              className="px-4 py-1 bg-gray-700 hover:bg-gray-600"
              onClick={() => reset({ failed: !solved })}
            >
              New Puzzle
            </button>
            <button
              className="px-4 py-1 bg-gray-700 hover:bg-gray-600"
              disabled={solved}
              onClick={() => { clearSelection(); setPaused((p) => !p); }}
            >
              {manualPause ? "Resume" : "Pause"}
            </button>
            <button
              className="px-4 py-1 bg-gray-700 hover:bg-gray-600"
              onClick={() => setSound((s) => !s)}
            >
              {sound ? "Sound Off" : "Sound On"}
            </button>
          </div>
          <div className="options">
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={diagonals}
                aria-label="Allow diagonals"
                onChange={(e) => {
                  const checked = e.target.checked;
                  setDiagonals(checked);
                  reset({ failed: true, diagonals: checked });
                }}
              />
              <span>Allow Diagonals</span>
            </label>
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={challenge}
                aria-label="Timed mode"
                onChange={(e) => reset({ challenge: e.target.checked })}
              />
              <span>Timed Mode</span>
            </label>
            {challenge && (
              <select
                className="px-2 py-1 text-black"
                value={timeLimit}
                aria-label="Time limit"
                onChange={(e) => reset({ timeLimit: Number(e.target.value) })}
              >
                <option value={60}>60s</option>
                <option value={120}>120s</option>
                <option value={180}>180s</option>
              </select>
            )}
            <div className="flex gap-1">
              <input
                className="min-w-0 px-2 py-1 text-black flex-1"
                value={seed}
                aria-label="Puzzle seed"
                onChange={(e) => setSeed(e.target.value)}
              />
              <button
                className="px-2 py-1 bg-gray-700 hover:bg-gray-600"
                onClick={() => reset({ failed: true, seed })}
              >
                Load
              </button>
            </div>
            {shareFallbackUrl && (
              <input
                className="px-2 py-1 text-black"
                value={shareFallbackUrl}
                readOnly
                aria-label="Share link"
              />
            )}
            <div className="flex gap-1">
              <button
                className="flex-1 px-4 py-1 bg-gray-700 hover:bg-gray-600"
                onClick={share}
              >
                Share
              </button>
              <button
                className="flex-1 px-4 py-1 bg-gray-700 hover:bg-gray-600"
                onClick={() => window.print()}
              >
                Print
              </button>
            </div>
            <select
              className="px-2 py-1 text-black"
              value={language}
              aria-label="Language"
              onChange={(e) => reset({ language: e.target.value, listName: "random" })}
            >
              <option value="en">English</option>
              <option value="es">Spanish</option>
              <option value="fr">French</option>
              <option value="de">German</option>
            </select>
            <select
              className="px-2 py-1 text-black"
              aria-label="Word list"
              value={listName}
              onChange={(e) => {
                const name = e.target.value;
                reset({ listName: name, language: allLists[name]?.language ?? language });
              }}
            >
              <option value="random">Random List</option>
              {Object.keys(allLists).map((t) => (
                <option key={t} value={t}>
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </option>
              ))}
            </select>
            <select
              className="px-2 py-1 text-black"
              value={difficulty}
              aria-label="Difficulty"
              onChange={(e) => reset({ difficulty: e.target.value })}
            >
              {Object.keys(DIFFICULTIES).map((d) => (
                <option key={d} value={d}>
                  {d.charAt(0).toUpperCase() + d.slice(1)}
                </option>
              ))}
            </select>
            <div className="border border-gray-600 p-2 flex flex-col gap-1">
              <p>Make a word list</p>
              <input
                className="px-1 text-black"
                placeholder="List name"
                value={newListName}
                aria-label="Custom list name"
                onChange={(e) => setNewListName(e.target.value)}
              />
              <select
                className="px-2 py-1 text-black"
                aria-label="Custom list language"
                value={newListLang}
                onChange={(e) => setNewListLang(e.target.value)}
              >
                <option value="en">English</option>
                <option value="es">Spanish</option>
                <option value="fr">French</option>
                <option value="de">German</option>
              </select>
              <textarea
                className="px-1 text-black"
                placeholder="Comma separated words"
                value={newListWords}
                aria-label="Custom list words"
                onChange={(e) => setNewListWords(e.target.value)}
              />
              <button
                className="px-2 py-1 bg-gray-700 hover:bg-gray-600"
                onClick={addList}
              >
                Save List
              </button>
            </div>
          </div>
        </div>
      </div>
      <style jsx>{`
        .search-game { container: search / size; background: radial-gradient(circle at 22% 8%, #173650, #0a192a 65%); }
        .search-layout { padding: 12px; display: grid; grid-template-columns: minmax(0,1fr); justify-items: center; gap: 14px; }
        .board { width: min(100%, 440px); align-self: start; container-type: inline-size; }
        .letters { gap: 2px; }
        .letters button {
          border: 1px solid #355574; border-radius: min(2cqw,7px); background: linear-gradient(#284561,#20384f);
          color: #eff6ff; font: 650 clamp(11px, 47cqw / var(--size), 26px) system-ui;
          box-shadow: 0 2px 0 #020a16; padding: 0; line-height: 1;
        }
        .letters button:hover { border-color: #9bd8fa; }
        .letters button:focus-visible { outline: 2px solid white; outline-offset: -2px; }
        .letters button[data-state=found] { color: #c1ffeb; background: #075754; border-color: #238881; }
        .letters button[data-state=selected] { color: #0b1b30; background: #8cdcff; border-color: #c3edff; }
        .letters button[data-state=hint] { color: #211b06; background: #ffdb7e; border-color: #ffeb97; }
        .paused { position: absolute; inset: 0; background: #091527ed; display: grid; place-items: center; font-size: 22px; }
        .controls { width: min(100%,440px); font-size: 14px; min-width: 0; }
        .stats { display: flex; justify-content: space-between; gap: 4px 10px; flex-wrap: wrap; color: #bfdfef; font-variant-numeric: tabular-nums; }
        .stats > div:nth-child(2) { font-weight: 600; color: #84f1d7; }
        .list { display: flex; flex-wrap: wrap; gap: 5px; margin: 10px 0; }
        .list > div { padding: 5px 9px; border-radius: 7px; background: #11263e; border: 1px solid #2b475e; font-weight: 600; letter-spacing: .04em; overflow-wrap: anywhere; }
        .list .line-through { background: #083936; border-color: #124e4b; color: #8afadd; }
        .actions, .options { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 6px; }
        .options { margin-top: 12px; padding-top: 10px; border-top: 1px solid #ffffff1c; color: #c6deef; }
        .options > div, .options > input, .options > select[aria-label="Word list"],
        .options > select[aria-label="Time limit"] { grid-column: 1/-1; min-width: 0; border-radius: 8px; }
        .options > select[aria-label="Language"], .options > select[aria-label="Difficulty"] { grid-row: 1; }
        .options > select[aria-label="Word list"] { grid-row: 2; }
        .options > label { font-size: 13px; }
        .controls button, .options select, .options input:not([type=checkbox]), textarea {
          border: 1px solid #355472; border-radius: 8px; padding: 5px 8px; min-height: 35px; min-width: 0;
          color: white; background: #162d44; accent-color: #5bdebd;
        }
        .controls button { background: #243e5a; font-weight: 600; }
        .actions button:first-child { color: #042a25; background: #63e2c6; }
        .controls button:hover { filter: brightness(1.2); }
        .controls button:disabled { opacity: .55; }
        @container search (min-width: 560px) {
          .search-layout { grid-template-columns: minmax(270px, min(56cqw, max(270px, 92cqh), 620px)) minmax(212px,320px); justify-content: center; }
          .board { width: 100%; position: sticky; top: 10px; }
        }
        @container search (min-width: 460px) and (max-height: 310px) {
          .search-layout { padding: 8px; grid-template-columns: clamp(146px,100cqh - 16px,46cqw) minmax(210px,370px); justify-content: center; }
          .board { width: 100%; position: sticky; top: 8px; }
          .letters button { font-size: clamp(11px,6.7cqh,16px); min-width: 0; min-height: 0; width: 100%; height: 100%; }
        }
        @media (prefers-reduced-motion: no-preference) {
          .letters button { transition: background-color .14s ease; }
          .letters button[data-state=found] { animation: pop .16s ease-out; }
          @keyframes pop { from { transform: scale(.87); } }
        }
      `}</style>
    </div>
  );
};

export default WordSearch;
