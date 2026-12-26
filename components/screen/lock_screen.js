"use client";

import React, { useCallback, useEffect, useRef } from 'react';
import Clock from '../util-components/clock';
import { useSettings } from '../../hooks/useSettings';
import KaliWallpaper from '../util-components/kali-wallpaper';

const UNLOCK_KEYS = ['Enter', ' ', 'Spacebar', 'Escape'];

export default function LockScreen({ isLocked, bgImgName, unLockScreen }) {

    const { bgImageName, useKaliWallpaper } = useSettings();
    const effectiveBgImageName = bgImageName || bgImgName || 'wall-2';
    const useKaliTheme = useKaliWallpaper || effectiveBgImageName === 'kali-gradient';
    const containerRef = useRef(null);
    const unlockButtonRef = useRef(null);

    const focusLockTarget = useCallback(() => {
        const focusEl = unlockButtonRef.current || containerRef.current;
        if (focusEl && typeof focusEl.focus === 'function') {
            focusEl.focus({ preventScroll: true });
        }
    }, []);

    useEffect(() => {
        if (typeof window === 'undefined') {
            return undefined;
        }

        if (!isLocked) {
            return undefined;
        }

        const removeListeners = () => {
            window.removeEventListener('click', handleUnlock);
            window.removeEventListener('keydown', handleKeyDown);
        };

        const handleUnlock = () => {
            removeListeners();
            unLockScreen?.();
        };

        const handleKeyDown = (event) => {
            if (!isLocked) return;

            if (event.key === 'Tab') {
                event.preventDefault();
                focusLockTarget();
                return;
            }

            if (['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) {
                return;
            }

            if (UNLOCK_KEYS.includes(event.key)) {
                event.preventDefault();
                handleUnlock();
            }
        };

        focusLockTarget();

        window.addEventListener('click', handleUnlock, { once: true });
        window.addEventListener('keydown', handleKeyDown);

        return () => {
            removeListeners();
        };
    }, [focusLockTarget, isLocked, unLockScreen]);

    // Mount only while locked. A sliding cover can intercept the first desktop
    // click on resume, and hidden clocks would keep ticking in the background.
    if (!isLocked) return null;
    const wallpaperClass = 'absolute inset-0 h-full w-full blur-sm';

    return (
        <div
            id="ubuntu-lock-screen"
            ref={containerRef}
            style={{ zIndex: 10000 }}
            onContextMenu={(event) => event.preventDefault()}
            onKeyDown={(event) => {
                if (event.shiftKey && event.key === 'F10') event.preventDefault();
            }}
            role="dialog"
            aria-label="Portfolio locked"
            aria-modal="true"
            tabIndex={-1}
            className="absolute inset-0 bg-black select-none overflow-hidden">
            {useKaliTheme
                ? <KaliWallpaper className={wallpaperClass} />
                : <img src={`/wallpapers/${effectiveBgImageName}.webp`} alt="" className={`${wallpaperClass} object-cover`} />}
            <div className="w-full h-full z-50 overflow-hidden relative flex flex-col justify-center items-center bg-black/60 text-white">
                <button
                    type="button"
                    ref={unlockButtonRef}
                    className="order-last mt-6 rounded bg-blue-600 px-5 py-2 focus-visible:outline"
                >
                    Resume portfolio
                </button>
                <span className="sr-only">Press Enter, Space, or Escape to unlock.</span>
                <div className=" text-7xl">
                    <Clock onlyTime={true} />
                </div>
                <div className="mt-4 text-xl font-medium">
                    <Clock onlyDay={true} />
                </div>
                <div className=" mt-16 text-base">
                    Portfolio paused · Click or press Enter to resume
                </div>
            </div>
        </div>
    );
}
