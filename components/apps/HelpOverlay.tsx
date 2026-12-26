import React, { useEffect, useRef } from "react";
import Image from "next/image";
import { coverFor } from "./arcade/catalog";
import styles from "./GameControls.module.css";
import InputRemap from "./Games/common/input-remap/InputRemap";
import { formatGameKey, shortGameKey } from "../../utils/gameInput";
import useInputMapping from "./Games/common/input-remap/useInputMapping";

interface HelpOverlayProps {
  gameId: string;
  onClose: () => void;
}

interface Instruction {
  objective: string;
  controls: string;
  actions?: Record<string, string>;
}

export const GAME_INSTRUCTIONS: Record<string, Instruction> = {
  "2048": {
    objective: "Reach the 2048 tile by merging numbers.",
    controls: "Swipe or use {left} {up} {down} {right}. Equal tiles merge once per turn.",
    actions: {
      up: "ArrowUp",
      down: "ArrowDown",
      left: "ArrowLeft",
      right: "ArrowRight",
    },
  },
  asteroids: {
    objective: "Destroy asteroids without crashing your ship.",
    controls:
      "Turn with {left} and {right}, thrust with {thrust}, hold {fire} to shoot and press {hyperspace} to warp. On touch, steer on the left and use the action buttons on the right.",
    actions: {
      left: "ArrowLeft",
      right: "ArrowRight",
      thrust: "ArrowUp",
      fire: " ",
      hyperspace: "h",
    },
  },
  battleship: {
    objective: "Sink all enemy ships before they sink yours.",
    controls: "Click cells to place ships and fire shots.",
  },
  blackjack: {
    objective: "Get as close to 21 as possible without busting.",
    controls: "Use on-screen buttons to hit or stand.",
    actions: {
      deal: "Enter",
      hit: "h",
      stand: "s",
      double: "d",
      split: "p",
      surrender: "r",
      chip1: "1",
      chip5: "2",
      chip25: "3",
      chip100: "4",
    },
  },
  breakout: {
    objective: "Clear all bricks with the ball.",
    controls:
      "Drag or press {left} and {right} to move the paddle. Tap or press {fire} to launch the ball and release magnet catches.",
    actions: {
      left: "ArrowLeft",
      right: "ArrowRight",
      fire: " ",
    },
  },
  "car-racer": {
    objective: "Avoid other cars and stay on the road.",
    controls: "Left and right steer. Up boosts speed. Space or P pauses.",
  },
  "lane-runner": {
    objective: "Dodge obstacles by switching lanes and survive as speed ramps up.",
    controls:
      "Swipe or press {left} and {right} to change lanes. Press {pause} to pause or {restart} to restart. Enable tilt controls in Settings.",
    actions: {
      left: "ArrowLeft",
      right: "ArrowRight",
      pause: " ",
      restart: "r",
    },
  },
  checkers: {
    objective: "Capture all opponent pieces or block their moves.",
    controls: "Click a piece then a destination square.",
  },
  chess: {
    objective: "Checkmate the opposing king.",
    controls: "Click or drag pieces to legal squares.",
  },
  "connect-four": {
    objective: "Get four of your discs in a row.",
    controls:
      "Left/Right select column, Enter/Space drops. Click/tap any column to drop (or tap twice if Confirm move is enabled).",
  },
  frogger: {
    objective: "Cross the road and river, then land on each glowing pad.",
    controls:
      "Swipe, tap a direction or use {left} {up} {down} {right} to hop. Dodge traffic and ride the logs across the river.",
    actions: {
      up: "ArrowUp",
      down: "ArrowDown",
      left: "ArrowLeft",
      right: "ArrowRight",
      pause: "p",
      restart: "r",
    },
  },
  hangman: {
    objective: "Guess the word before the hangman is complete.",
    controls: "Type letters or use the on-screen keyboard.",
  },
  memory: {
    objective: "Match all pairs of cards.",
    controls:
      "Click two cards to reveal and match. Arrow keys move focus, Enter/Space flips, P pauses, R resets, Escape toggles pause.",
  },
  minesweeper: {
    objective: "Clear the board without hitting mines.",
    controls:
      "Left-click to reveal, right-click or F to flag. Arrow keys move, Enter or Space reveals, P pauses, N resets.",
  },
  pacman: {
    objective: "Eat all pellets while avoiding ghosts.",
    controls:
      "Arrow keys, swipe, or gamepad to move. Space starts. Escape pauses.",
  },
  platformer: {
    objective: "Reach the end of the level.",
    controls: "Arrow keys move, up to jump.",
  },
  pong: {
    objective: "Hit the ball past your opponent.",
    controls: "Use arrow keys or W/S to move the paddle.",
  },
  reversi: {
    objective: "Control the most discs on the board.",
    controls: "Click a square to place a disc and flip others.",
  },
  simon: {
    objective: "Repeat the sequence of lights and sounds.",
    controls:
      "Click the pads in order, or use 1-4 / Q-W-A-S. N starts a new game and Space/Enter activates focused pads.",
  },
  snake: {
    objective: "Grow by eating food and avoid collisions.",
    controls: "Arrow keys or swipe to move, Space to pause, R to restart.",
  },
  sokoban: {
    objective: "Push all boxes onto target squares.",
    controls:
      "Use arrow keys to move and push boxes. U/Z/Backspace to undo, Y to redo, R to reset.",
  },
  solitaire: {
    objective: "Move all cards to the foundation piles.",
    controls: "Click and drag cards to new positions.",
  },
  tictactoe: {
    objective: "Place three marks in a row to win.",
    controls: "Click a square to place your mark.",
  },
  tetris: {
    objective: "Clear lines by completing horizontal rows.",
    controls: "Arrow keys move, up rotates, space drops.",
  },
  "tower-defense": {
    objective: "Stop enemies before they reach the goal.",
    controls:
      "Place towers beside the path. Tap a tower to select it. Right-click or press Delete to sell. Press P to pause.",
  },
  "word-search": {
    objective: "Find all listed words in the grid.",
    controls: "Click or swipe across letters to select words.",
  },
  wordle: {
    objective: "Guess the hidden word in six tries.",
    controls: "Type letters and press Enter to submit.",
  },
  nonogram: {
    objective: "Fill cells according to row and column clues.",
    controls: "Left-click to fill, right-click to mark empty.",
  },
  "space-invaders": {
    objective: "Defeat the alien waves.",
    controls:
      "Move with {left} and {right}. Hold {fire} to shoot. Press {pause} to pause and {restart} to restart.",
    actions: {
      left: "ArrowLeft",
      right: "ArrowRight",
      fire: " ",
      pause: "p",
      restart: "r",
    },
  },
  sudoku: {
    objective: "Fill the grid so each row, column, and box has 1-9.",
    controls:
      "Click a cell then type a number. Toggle Notes or hold Shift for pencil marks. Conflicts highlight automatically. Choose a difficulty and use Hint for human strategies.",
  },
  "flappy-bird": {
    objective:
      "Fly through the gaps between pipes.",
    controls:
      "Tap the field or press {flap} to flap. Press {pause} to pause. Short, steady taps keep you level. Try practice mode in Settings.",
    actions: {
      flap: "Space",
      pause: "Escape",
    },
  },
  "candy-crush": {
    objective: "Match three candies to clear them.",
    controls:
      "Swap adjacent candies by dragging or clicking. Use the overlay to pause or mute, and the booster buttons to shuffle or detonate color bombs.",
  },
  gomoku: {
    objective: "Get five stones in a row before your opponent.",
    controls:
      "Click a grid intersection to place a stone. Use the toolbar to switch between local and AI play, adjust difficulty, toggle sound, or reset the board.",
  },
  pinball: {
    objective: "Score points by hitting targets.",
    controls: "Left/right arrows control flippers, space to launch.",
  },
};

const HelpOverlay: React.FC<HelpOverlayProps> = ({ gameId, onClose }) => {
  const info = GAME_INSTRUCTIONS[gameId];
  const [mapping, setKey] = useInputMapping(gameId, info?.actions || {});
  const overlayRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const node = overlayRef.current;
    if (!node) return;
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      if (document.activeElement === document.body || node.contains(document.activeElement)) {
        previous?.focus({ preventScroll: true });
      }
    };
  }, [gameId]);

  if (!info) return null;
  const cover = coverFor(gameId);
  const title = gameId.replace(/(^|[-_])(\w)/g, (_, gap, initial) =>
    (gap ? " " : "") + initial.toUpperCase(),
  );

  const handleKey = (event: React.KeyboardEvent<HTMLDivElement>) => {
    // Let the remapper consume Escape first when listening for a replacement.
    event.stopPropagation();
    if (event.key === "Escape" || event.key === "?") {
      event.preventDefault();
      onClose();
    } else if (event.key === "Tab") {
      const controls = Array.from(
        event.currentTarget.querySelectorAll<HTMLElement>("button:enabled,summary"),
      ).filter(item => item.matches("summary") || !item.closest("details:not([open])"));
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    }
  };

  return (
    <div ref={overlayRef} className={styles.shade} role="dialog"
      aria-label={gameId + " Help"} aria-modal="true" onKeyDown={handleKey}>
      <div className={styles.card}>
        <div className={styles.heading}>
          {cover && <Image src={cover} alt="" width={544} height={320} unoptimized />}
          <div>
            <h2>{title} Help</h2>
            <p>{info.objective}</p>
          </div>
        </div>
        <p className={styles.instructions}>
          {info.controls.replace(/\{(\w+)\}/g, (_, action) => shortGameKey(mapping[action]))}
        </p>
        <button type="button" ref={closeRef} className={styles.primary} onClick={onClose}>
          Close
        </button>
        {info.actions && (
          <details className={styles.keys}>
            <summary>Customize keys</summary>
            <p className="sr-only">
              {Object.entries(mapping).map(([a, k]) => a + ": " + formatGameKey(k)).join(", ")}
            </p>
            <InputRemap
              mapping={mapping}
              setKey={setKey as (action: string, key: string) => string | null}
              actions={info.actions}
            />
          </details>
        )}
      </div>
    </div>
  );
};

export default HelpOverlay;
