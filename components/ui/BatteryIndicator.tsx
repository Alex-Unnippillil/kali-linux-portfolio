"use client";

import { useEffect, useState } from "react";

export const clampLevel = (value: number) => Math.min(1, Math.max(0, value));

export const formatTime = (seconds: number) => {
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
};

interface BatteryReading {
  level: number;
  charging: boolean;
  chargingTime: number;
  dischargingTime: number;
}

type BrowserBattery = EventTarget & BatteryReading;
type BatteryNavigator = Navigator & { getBattery?: () => Promise<BrowserBattery> };
const events = ["levelchange", "chargingchange", "chargingtimechange", "dischargingtimechange"];

/** Read power status only while the panel is open, and never infer AC power. */
export default function BatteryIndicator() {
  const [reading, setReading] = useState<BatteryReading | null>();
  useEffect(() => {
    let active = true;
    let battery: BrowserBattery | undefined;
    const update = () => {
      if (!battery || !active) return;
      const { level, charging, chargingTime, dischargingTime } = battery;
      setReading(Number.isFinite(level) ? { level, charging, chargingTime, dischargingTime } : null);
    };
    const load = async () => {
      try {
        const result = await (navigator as BatteryNavigator).getBattery?.();
        if (!active) return;
        if (!result) return setReading(null);
        battery = result;
        events.forEach(event => result.addEventListener(event, update));
        update();
      } catch {
        if (active) setReading(null);
      }
    };
    void load();
    return () => {
      active = false;
      events.forEach(event => battery?.removeEventListener(event, update));
    };
  }, []);

  if (reading === undefined) return <p role="status">Checking battery…</p>;
  if (!reading) return <p>Battery information is unavailable in this browser.</p>;
  const { level, charging, chargingTime, dischargingTime } = reading;
  const percent = Math.round(clampLevel(level) * 100);
  const time = formatTime(charging ? chargingTime : dischargingTime);
  return (
    <>
      <p role="status">
        {percent}% · {charging ? percent === 100 ? "Fully charged" : "Charging" : "On battery"}
      </p>
      <meter className="w-full" min={0} max={100} value={percent} aria-label="Battery level" />
      {time && <p>{time} {charging ? "until full" : "remaining"}</p>}
    </>
  );
}
