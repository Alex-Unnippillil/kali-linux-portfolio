"use client";

import React, { useEffect, useRef } from 'react';
import { useSettings } from '../../hooks/useSettings';
import styles from './SessionScreen.module.css';

// The shell controls readiness. The light sweeps at the original three-beat
// cadence without simulating completed work or delaying the desktop.
export const BOOT_MESSAGE_INTERVAL_MS = 360;

function StartupScreen({ visible, isShutDown, turnOn, reduceMotion }) {
    const startRef = useRef(null);
    const isVisible = visible || isShutDown;
    const isBooting = Boolean(visible && !isShutDown);

    useEffect(() => {
        if (isShutDown) startRef.current?.focus({ preventScroll: true });
    }, [isShutDown]);

    return (
        <div
            className={`${styles.surface} ${styles.startup} ${isVisible ? 'visible' : 'invisible'}`}
            role={isShutDown ? 'region' : 'status'}
            aria-label={isShutDown ? 'Kali desktop powered off' : undefined}
            aria-live={isShutDown ? undefined : 'polite'}
            aria-busy={isBooting}
            aria-hidden={!isVisible}
            data-reduced-motion={reduceMotion || undefined}
            hidden={!isVisible}
        >
            {isVisible && (
                <div className={styles.startupContent}>
                    <img
                        className={styles.dragon}
                        src="/themes/Yaru/status/icons8-kali-linux.svg"
                        width={148}
                        height={148}
                        alt=""
                        draggable={false}
                    />
                    <h1 className={styles.wordmark}>Kali <span>Linux</span></h1>
                    {isShutDown ? (
                        <>
                            <p className={styles.message}>Desktop powered off</p>
                            <button
                                ref={startRef}
                                className={styles.primary}
                                type="button"
                                onClick={turnOn}
                                aria-label="Start Kali desktop"
                            >
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                                    <path d="M12 2v10M6.5 5.5a9 9 0 1 0 11 0" />
                                </svg>
                                Start desktop
                            </button>
                            <nav className={styles.links} aria-label="Alex Unnippillil’s profiles">
                                <a href="https://www.linkedin.com/in/unnippillil/" rel="noopener noreferrer" target="_blank">LinkedIn</a>
                                <a href="https://github.com/Alex-Unnippillil" rel="noopener noreferrer" target="_blank">GitHub</a>
                            </nav>
                        </>
                    ) : (
                        <>
                            <p className={styles.message}>Starting Kali desktop…</p>
                            <div
                                className={styles.progress}
                                role="progressbar"
                                aria-label="Starting Kali desktop"
                                style={{ '--sweep-duration': `${3 * BOOT_MESSAGE_INTERVAL_MS}ms` }}
                            />
                        </>
                    )}
                </div>
            )}
        </div>
    );
}

// Also used by the server-rendered fallback while the desktop bundle loads.
export function BootSplash() {
    return <StartupScreen visible />;
}

export default function BootingScreen({ visible, isShutDown, turnOn, disableMessageSequence }) {
    const { reducedMotion } = useSettings();
    return (
        <StartupScreen
            visible={visible}
            isShutDown={isShutDown}
            turnOn={turnOn}
            reduceMotion={reducedMotion || disableMessageSequence}
        />
    );
}
