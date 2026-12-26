import React, { useEffect, useRef } from 'react';
import type { AppGuide } from '../../data/appGuides';
import styles from './QuickGuide.module.css';

type Props = {
  id: string;
  title: string;
  guide: AppGuide;
  trigger: React.RefObject<HTMLButtonElement | null>;
  onDismiss: () => void;
  onClose: () => void;
};

/** A nonmodal sheet inside its window. The desktop owns the outer Tab loop. */
export default function QuickGuide({ id, title, guide, trigger, onDismiss, onClose }: Props) {
  const panel = useRef<HTMLElement>(null);
  const close = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    close.current?.focus({ preventScroll: true });
    function dismissOutside(event: Event) {
      if (!(event.target instanceof Node)) return;
      if (panel.current?.contains(event.target) || trigger.current?.contains(event.target)) return;
      onDismiss();
    }
    document.addEventListener('pointerdown', dismissOutside, true);
    document.addEventListener('focusin', dismissOutside, true);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside, true);
      document.removeEventListener('focusin', dismissOutside, true);
    };
  }, [onDismiss, trigger]);

  return (
    <aside
      id={id}
      ref={panel}
      className={styles.guide}
      aria-label={title + ' quick guide'}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        } else if (!event.altKey && !event.ctrlKey && !event.metaKey) {
          // Keep guide navigation out of games, editors and title-bar shortcuts.
          event.stopPropagation();
        }
      }}
    >
      <header className={styles.heading}>
        <h2>Quick guide</h2>
        <button type="button" ref={close} onClick={onClose} aria-label="Close quick guide" title="Close quick guide">
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
          </svg>
        </button>
      </header>
      <div className={styles.body} tabIndex={0} role="region" aria-label={title + ' instructions'}>
        <p>{guide.start}</p>
        <p className={styles.tip}><strong>Tip</strong> {guide.tip}</p>
      </div>
    </aside>
  );
}
