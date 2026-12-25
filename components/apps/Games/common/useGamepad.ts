import { useEffect, useState } from 'react';
import { readGamepads } from '../../../../utils/gamepad';

export interface GamepadState {
  buttons: number[];
  axes: number[];
  connected: boolean;
}

const idle: GamepadState = { buttons: [], axes: [], connected: false };

/** Poll only while active. A stationary or disconnected pad needs no React update. */
export default function useGamepad(enabled = true): GamepadState {
  const [state, setState] = useState(idle);

  useEffect(() => {
    if (!enabled) {
      setState(idle);
      return;
    }
    let raf: number;
    let previous = idle;
    const read = () => {
      const pad = readGamepads().find(Boolean);
      if (pad) {
        if (!previous.connected || previous.buttons.length !== pad.buttons.length ||
            previous.axes.length !== pad.axes.length ||
            pad.buttons.some((button, i) => previous.buttons[i] !== button.value) ||
            pad.axes.some((value, i) => previous.axes[i] !== value)) {
          previous = {
            buttons: pad.buttons.map((button) => button.value),
            axes: Array.from(pad.axes),
            connected: true,
          };
          setState(previous);
        }
      } else if (previous.connected) {
        previous = idle;
        setState(idle);
      }
      raf = requestAnimationFrame(read);
    };
    raf = requestAnimationFrame(read);
    return () => cancelAnimationFrame(raf);
  }, [enabled]);

  return state;
}
