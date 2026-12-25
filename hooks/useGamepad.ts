import { useEffect, useState } from 'react';
import { pollTwinStick, TwinStickState } from '../utils/gamepad';

const neutral: TwinStickState = { moveX: 0, moveY: 0, aimX: 0, aimY: 0, fire: false };

export default function useGamepad(deadzone: number = 0.25, enabled = true): TwinStickState {
  const [state, setState] = useState(neutral);

  useEffect(() => {
    if (!enabled || !navigator.getGamepads) {
      setState(neutral);
      return;
    }
    let raf: number;
    let previous: TwinStickState | undefined;
    const read = () => {
      const next = pollTwinStick(deadzone);
      if (!previous || next.moveX !== previous.moveX || next.moveY !== previous.moveY ||
        next.aimX !== previous.aimX || next.aimY !== previous.aimY || next.fire !== previous.fire) {
        previous = next;
        setState(next);
      }
      raf = requestAnimationFrame(read);
    };
    read();
    return () => cancelAnimationFrame(raf);
  }, [deadzone, enabled]);

  return enabled ? state : neutral;
}
