"use client";

import React, { useEffect, useState } from "react";
import { useSettings } from "../../hooks/useSettings";
import { useNotifications } from "../../hooks/useNotifications";
import VolumeControl from "../ui/VolumeControl";
import BatteryIndicator from "../ui/BatteryIndicator";
import NotificationBell from "../ui/NotificationBell";
import PanelPopup, { TrayIcon } from "../panel/PanelPopup";
import styles from "../panel/PanelPopup.module.css";

function Connections({ online, openSettings }) {
  const { allowNetwork, setAllowNetwork, preferencesReady } = useSettings();
  const [message, setMessage] = useState("");
  const share = async () => {
    const data = { title: document.title, url: window.location.href };
    try {
      if (navigator.share && (!navigator.canShare || navigator.canShare(data))) {
        await navigator.share(data);
      } else {
        await navigator.clipboard.writeText(data.url);
        setMessage("Portfolio link copied.");
      }
    } catch (error) {
      if (error.name !== "AbortError") setMessage("Sharing is unavailable. Copy the address from your browser.");
    }
  };
  return (
    <>
      <p>{online ? "Browser online" : "Browser offline"}</p>
      <label>
        <input type="checkbox" aria-label="Optional external requests" disabled={!preferencesReady} checked={allowNetwork}
          onChange={event => setAllowNetwork(event.target.checked)} />
        Optional external requests
      </label>
      <p>Applies to portfolio apps. Approved media and GitHub requests remain available.</p>
      <button type="button" onClick={share}>Share portfolio link</button>
      {message && <p role="status">{message}</p>}
      <button type="button" onClick={openSettings}>Open Settings</button>
    </>
  );
}

function CompactTray({ items }) {
  const [selection, select] = useState("volume");
  const selected = items.find(item => item.id === selection);
  return (
    <>
      <div className={styles.compactItems}>
        {items.map(item => (
          <button key={item.id} type="button" title={item.title} aria-label={item.label}
            aria-pressed={selection === item.id} onClick={() => select(item.id)}>
            {item.icon}
          </button>
        ))}
      </div>
      <h3>{selected.title}</h3>
      {selected.body}
    </>
  );
}

export default function Status({ activeDropdown, onDropdownToggle, openSettings }) {
  const { volume, setVolume, preferencesReady } = useSettings();
  const adjustVolume = event => {
    if (!preferencesReady || event.ctrlKey || event.metaKey || !event.deltaY) return;
    const delta = Math.sign(event.deltaY) * (event.shiftKey ? 2 : 5);
    setVolume(Math.min(100, Math.max(0, volume - delta)));
  };
  const { unreadCount, dndEnabled } = useNotifications();
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine !== false);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  const unread = unreadCount > 0 && !dndEnabled;
  const badge = unread && <span className={styles.unread} aria-hidden />;
  const items = [
    {
      id: "network",
      title: "Network",
      label: `Network · ${online ? "Online" : "Offline"}`,
      icon: <><TrayIcon name="wired" />{!online && <span className={styles.offline} />}</>,
      body: <Connections online={online} openSettings={openSettings} />,
    },
    {
      id: "volume",
      title: "Site volume",
      label: `Volume ${volume ? `${Math.round(volume)}%` : "muted"}`,
      icon: <TrayIcon name={volume ? "volume" : "muted"} />,
      body: <VolumeControl />,
    },
    {
      id: "notifications",
      title: "Notifications",
      label: `Notifications${unread ? ` · ${unreadCount} unread` : ""}`,
      icon: <><TrayIcon name="bell" />{badge}</>,
      body: <NotificationBell />,
    },
    {
      id: "battery",
      title: "Power",
      label: "Power and battery",
      icon: <TrayIcon name="power" />,
      body: <BatteryIndicator />,
    },
  ];

  return (
    <div id="status-bar" className={styles.status}>
      {items.map(({ id, label, icon, title, body }) => (
        <PanelPopup key={id} className={styles.trayItem} label={label} icon={icon} title={title}
          onWheel={id === "volume" ? adjustVolume : undefined}
          isOpen={activeDropdown === id} onToggle={open => onDropdownToggle(id, open)}>
          {body}
        </PanelPopup>
      ))}
      <PanelPopup className={styles.compact} title="System tray" label="System tray"
        isOpen={activeDropdown === "tray"} onToggle={open => onDropdownToggle("tray", open)}
        icon={<><TrayIcon name={volume ? "volume" : "muted"} />{badge}</>}>
        <CompactTray items={items} />
      </PanelPopup>
    </div>
  );
}
