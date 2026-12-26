"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSettings } from '../../hooks/useSettings';
import BackgroundImage from '../util-components/background-image';
import styles from './SessionScreen.module.css';

const UNLOCK_KEYS = ['Enter', ' ', 'Spacebar', 'Escape'];

function LockClock() {
    const { workspacePreferences: { clockFormat, showSeconds } } = useSettings();
    const [now, setNow] = useState(() => new Date());
    const date = useMemo(() => new Intl.DateTimeFormat(undefined, {
        weekday: 'long', month: 'long', day: 'numeric',
    }), []);
    const time = useMemo(() => new Intl.DateTimeFormat(undefined, {
        hour: showSeconds ? '2-digit' : 'numeric',
        minute: '2-digit',
        second: showSeconds ? '2-digit' : undefined,
        hour12: clockFormat === 'system' ? undefined : clockFormat === '12',
    }), [clockFormat, showSeconds]);

    // Keep the date and digits on the same tick, including across midnight.
    useEffect(() => {
        const interval = showSeconds ? 1000 : 60000;
        let timer;
        function update() {
            clearTimeout(timer);
            if (document.hidden) return;
            const current = new Date();
            setNow(current);
            timer = window.setTimeout(update, interval - current.getTime() % interval);
        }
        update();
        document.addEventListener('visibilitychange', update);
        return () => {
            clearTimeout(timer);
            document.removeEventListener('visibilitychange', update);
        };
    }, [showSeconds]);

    return (
        <time className={styles.clock} dateTime={now.toISOString()}>
            <span className={styles.time} data-seconds={showSeconds}>
                {time.formatToParts(now).map(({ type, value }) =>
                    type === 'dayPeriod' ? <span key={type} className={styles.period}>{value}</span> : value
                )}
            </span>
            <span className={styles.date}>{date.format(now)}</span>
        </time>
    );
}

export default function LockScreen({ isLocked, unLockScreen }) {
    const { desktopTheme, workspacePreferences, highContrast } = useSettings();
    const unlockButtonRef = useRef(null);

    useEffect(() => {
        if (!isLocked) return undefined;

        const focusResume = () => unlockButtonRef.current?.focus({ preventScroll: true });
        const removeListeners = () => {
            window.removeEventListener('click', handleUnlock);
            window.removeEventListener('keydown', handleKeyDown, true);
        };
        function handleUnlock() {
            removeListeners();
            unLockScreen?.();
        }
        function handleKeyDown(event) {
            // Keep shell and app shortcuts from firing behind the lock screen.
            event.stopPropagation();
            if (event.key === 'Tab') {
                event.preventDefault();
                focusResume();
            } else if (event.shiftKey && event.key === 'F10') {
                event.preventDefault();
            } else if (UNLOCK_KEYS.includes(event.key)) {
                event.preventDefault();
                handleUnlock();
            }
        }
        focusResume();
        window.addEventListener('click', handleUnlock, { once: true });
        window.addEventListener('keydown', handleKeyDown, true);
        return removeListeners;
    }, [isLocked, unLockScreen]);

    if (!isLocked) return null;

    return (
        <div
            id="ubuntu-lock-screen"
            className={`${styles.surface} ${styles.lock}`}
            data-opaque={workspacePreferences.reduceTransparency || highContrast || undefined}
            onContextMenu={(event) => event.preventDefault()}
            role="dialog"
            aria-label="Portfolio locked"
            aria-modal="true"
            aria-describedby="resume-shortcuts"
        >
            <div className={styles.wallpaper} aria-hidden="true">
                <BackgroundImage theme={desktopTheme} paused />
            </div>
            <div className={styles.session}>
                <LockClock />
                <div className={styles.account}>
                    <img src="/themes/Kali/desktop/avatar.svg" alt="" width={54} height={54} draggable={false} />
                    <div className={styles.profile}>
                        <strong>Alex Unnippillil</strong>
                        <span>
                            <img src="/themes/Kali/desktop/lock.svg" alt="" width={14} height={14} draggable={false} />
                            Portfolio locked
                        </span>
                    </div>
                    <button
                        type="button"
                        ref={unlockButtonRef}
                        aria-keyshortcuts="Enter Space Escape"
                        aria-label="Resume portfolio"
                        className={styles.primary}
                    >
                        Resume
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M4 12h16m-6-6 6 6-6 6" />
                        </svg>
                    </button>
                </div>
                <p className={styles.hint} aria-hidden="true">
                    <span className={styles.pointerHint}>Click anywhere or press <kbd>Enter</kbd></span>
                    <span className={styles.touchHint}>Tap anywhere to resume</span>
                </p>
                <span id="resume-shortcuts" className="sr-only">Press Enter, Space, or Escape to resume.</span>
            </div>
        </div>
    );
}
