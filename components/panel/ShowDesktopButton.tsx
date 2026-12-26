'use client';

import Image from "next/image";
import { useEffect, useSyncExternalStore } from 'react';
import { createShowDesktopController, type DesktopSnapshot } from '../../utils/showDesktopController';
import styles from './ShowDesktopButton.module.css';

const controller = createShowDesktopController((detail) => {
  window.dispatchEvent(new CustomEvent('taskbar-command', { detail }));
});
const initial = { showing: false, busy: false, available: false };
let users = 0;
function onWorkspace(event: Event) {
  const detail = (event as CustomEvent<DesktopSnapshot>).detail;
  if (!detail || !Number.isInteger(detail.activeWorkspace) || !Array.isArray(detail.runningApps)) return;
  controller.update({
    activeWorkspace: detail.activeWorkspace,
    runningApps: detail.runningApps.filter((app) => app && typeof app.id === 'string'),
  });
}

/** Shared state keeps the desktop and phone controls synchronized across rotation. */
export default function ShowDesktopButton() {
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, () => initial);
  useEffect(() => {
    if (users++ === 0) window.addEventListener('workspace-state', onWorkspace);
    window.dispatchEvent(new CustomEvent('workspace-request'));
    return () => {
      if (--users === 0) {
        window.removeEventListener('workspace-state', onWorkspace);
        controller.reset();
      }
    };
  }, []);
  const label = state.showing ? 'Restore windows' : 'Show desktop';
  return (
    <button
      type="button"
      className={styles.button}
      aria-label={label}
      title={label}
      aria-pressed={state.showing}
      aria-busy={state.busy}
      disabled={state.busy || !state.available}
      onClick={() => controller.toggle()}
    >
      <Image src="/themes/Kali/desktop/show-desktop.svg" width={24} height={24} alt="" draggable={false} />
    </button>
  );
}
