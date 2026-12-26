'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import useIsTouchDevice from '../../hooks/useIsTouchDevice';
import styles from './DesktopGuide.module.css';
import { isCompactWindowViewport } from '../../utils/compactWindow';

const SEEN_KEY = 'kali:desktop-guide:v1';

/** Optional in-desktop help, never a landing page, modal, or entry gate. */
export default function DesktopGuide({ onDismiss }: { onDismiss?: () => void } = {}) {
  const [open, setOpen] = useState(Boolean(onDismiss));
  const [firstVisit, setFirstVisit] = useState(false);
  const [compact, setCompact] = useState(false);
  const [bottom, setBottom] = useState(0);
  const touchAvailable = useIsTouchDevice();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const id = useId();
  const remember = () => {
    setFirstVisit(false);
    try { window.localStorage.setItem(SEEN_KEY, 'seen'); } catch { /* Private browsing still works. */ }
  };

  useEffect(() => {
    const update = () => {
      setCompact(isCompactWindowViewport(window.innerWidth, window.innerHeight, window.matchMedia('(any-pointer: coarse)').matches));
      const viewport = window.visualViewport;
      setBottom(viewport ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) : 0);
    };
    update();
    window.addEventListener('resize', update);
    window.visualViewport?.addEventListener('resize', update);
    window.visualViewport?.addEventListener('scroll', update);
    return () => {
      window.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('scroll', update);
    };
  }, []);

  useEffect(() => {
    try { setFirstVisit(window.localStorage.getItem(SEEN_KEY) !== 'seen'); } catch { /* No persistence required. */ }
  }, []);
  useEffect(() => {
    if (!open) return;
    close.current?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) { setOpen(false); onDismiss?.(); }
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open, onDismiss]);

  const dismiss = () => { setOpen(false); onDismiss?.(); remember(); trigger.current?.focus({ preventScroll: true }); };
  return <div ref={root} className={`${styles.guide} ${compact ? styles.compact : ''}`} data-guide-compact={compact} style={compact ? { bottom: `calc(${bottom + 7}px + env(safe-area-inset-bottom, 0px))` } : undefined} onKeyDown={(event) => {
    if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); dismiss(); }
  }}>
    {open && <aside id={id} className={styles.panel} aria-label="Using this desktop">
      <div className={styles.heading}><div><span className={styles.eyebrow}>A desktop, in your browser</span><h2>Desktop shortcuts</h2></div><button ref={close} type="button" className={styles.close} onClick={dismiss} aria-label="Close desktop tips">×</button></div>
      <p>Press Alt+F1 to open Applications. Search by name or alias, such as SBOM. Use Recently Used to reopen an app.</p>
      <div className={styles.tip}><span className={styles.symbol} aria-hidden="true">↖</span><div><h3>Mouse and keyboard</h3><p>Right-click the desktop and choose Show default icons. Select a folder and press Enter. Drag a window by its title bar and resize it from a corner.</p></div></div>
      <div className={styles.tip}><span className={styles.symbol} aria-hidden="true">☝</span><div><h3>{touchAvailable ? 'Touch is ready too' : 'Built for touch too'}</h3><p>Tap an app once to open it. On a phone, windows fit your screen automatically. Minimize and use the taskbar to switch apps.</p></div></div>
      <div className={styles.tip}><span className={styles.symbol} aria-hidden="true">⌨</span><div><h3>Keep your place</h3><p>Use Tab and the arrow keys to move through the launcher. Shift+F10 opens actions for an app. Escape closes the menu.</p></div></div>
      <p className={styles.note}>This is a portfolio OS simulation. Browser permissions stay in your control, and security tools are learning environments.</p>
      <button type="button" className={styles.done} onClick={dismiss}>Explore the desktop</button>
    </aside>}
    {!onDismiss && <div className={styles.controls}><button ref={trigger} type="button" className={styles.trigger} aria-label="Desktop tips" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => { remember(); setOpen((value) => !value); }}><span className={styles.question} aria-hidden="true">?</span><span className={compact || (!firstVisit && !open) ? styles.compactLabel : undefined}>{firstVisit ? 'New here? Desktop tips' : 'Desktop tips'}</span></button>{firstVisit && !open && !compact && <button type="button" className={styles.dismissHint} aria-label="Dismiss desktop hint" onClick={remember}>×</button>}</div>}
  </div>;
}
