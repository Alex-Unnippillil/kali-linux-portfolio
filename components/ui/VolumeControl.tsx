"use client";

import { useSettings } from "../../hooks/useSettings";
import usePersistentState from "../../hooks/usePersistentState";

/** Updates the same Howler and site sound levels as Settings. */
export default function VolumeControl() {
  const { volume, setVolume, preferencesReady } = useSettings();
  const [previous, setPrevious] = usePersistentState("panel:last-volume", 100,
    (value): value is number => typeof value === "number" && value > 0 && value <= 100);
  const adjust = (value: number) => {
    if (!value && volume > 0) setPrevious(volume);
    setVolume(value);
  };
  return (
    <>
      <label>
        <input type="range" min="0" max="100" step="1" aria-label="Volume level"
          disabled={!preferencesReady} value={volume}
          onChange={event => adjust(Number(event.target.value))} />
        <output>{Math.round(volume)}%</output>
      </label>
      <button type="button" disabled={!preferencesReady} onClick={() => adjust(volume ? 0 : previous)}>
        {volume ? "Mute" : "Unmute"}
      </button>
      <p>Applies to supported portfolio sounds. Embedded players have their own volume.</p>
    </>
  );
}
