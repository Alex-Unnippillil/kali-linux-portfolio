import React, { useEffect, useRef, useState } from 'react';
import useFocusTrap from '../../hooks/useFocusTrap';

const iconSizes = ['small', 'medium', 'large'];
const itemClass = 'flex min-h-[34px] w-full items-center justify-between rounded px-3 py-1.5 text-left hover:bg-slate-600/75 focus-visible:bg-sky-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300';

function notify(body) {
    window.dispatchEvent(new CustomEvent('system-notification', {
        detail: { appId: 'system', title: 'Desktop', body, priority: 'normal' },
    }));
}

function Divider() {
    return <div role="separator" className="mx-2 my-1 border-t border-slate-500/50" />;
}

function Action({ label, onClick, disabled = false }) {
    return (
        <button role="menuitem" type="button" className={itemClass + ' disabled:cursor-not-allowed disabled:text-slate-400'}
            disabled={disabled} onClick={onClick}>
            {label}
        </button>
    );
}

export default function DesktopMenu(props) {
    const menu = useRef(null);
    const [fullscreen, setFullscreen] = useState(false);
    const [supported, setSupported] = useState(false);
    const [hydrated, setHydrated] = useState(false);
    useFocusTrap(menu, props.active);

    useEffect(() => {
        setHydrated(true);
        const sync = () => {
            setFullscreen(Boolean(document.fullscreenElement));
            setSupported(Boolean(document.fullscreenElement ||
                (document.fullscreenEnabled !== false && document.documentElement.requestFullscreen)));
        };
        sync();
        document.addEventListener('fullscreenchange', sync);
        return () => document.removeEventListener('fullscreenchange', sync);
    }, []);

    const toggleFullscreen = async () => {
        try {
            if (document.fullscreenElement) await document.exitFullscreen();
            else await document.documentElement.requestFullscreen();
        } catch {
            notify('The browser blocked the full screen request.');
        }
    };

    const clearSession = async () => {
        if (!window.confirm('Close all windows and reload the desktop? Unsaved changes may be lost. Saved app data will be kept.')) return;
        try {
            if (props.clearSession) await props.clearSession();
            else window.localStorage.removeItem('desktop-session');
            window.location.reload();
        } catch {
            notify('The desktop session could not be cleared. Your windows are still open.');
        }
    };

    const handleKey = (event) => {
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            props.onClose?.();
            return;
        }
        // Include radio items in the same navigation order as the commands.
        if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        const items = Array.from(menu.current.querySelectorAll('button:not(:disabled)'));
        const index = items.indexOf(document.activeElement);
        const step = event.key === 'ArrowDown' ? 1 : -1;
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
            : (index + step + items.length) % items.length;
        items[next]?.focus();
    };

    const settings = (section, setting) => props.openApp('settings', { section, setting });
    const display = hydrated && props.iconSizeBucketLabel ? props.iconSizeBucketLabel : 'current display';
    return (
        <div id="desktop-menu" ref={menu} role="menu" aria-label="Desktop context menu"
            aria-hidden={!props.active} onKeyDown={handleKey}
            className={(props.active ? 'block' : 'hidden') + ' context-menu-bg absolute w-60 cursor-default'}>
            <Action label="New Folder" onClick={props.addNewFolder} />
            <Action label="Create Shortcut" onClick={props.openShortcutSelector} />
            <Divider />
            <div role="group" aria-label="Icon size">
                <p className="px-3 py-1 text-xs text-slate-300">Icon size · {display}</p>
                {iconSizes.map(size => {
                    const selected = (props.iconSizePreset || 'medium') === size;
                    return (
                        <button key={size} type="button" role="menuitemradio" aria-checked={selected}
                            className={itemClass + (selected ? ' text-sky-300' : '')}
                            onClick={() => props.setIconSizePreset(size, { bucketId: props.iconSizeBucket })}>
                            {size[0].toUpperCase() + size.slice(1)} Icons
                            {selected && <span aria-hidden="true">✓</span>}
                        </button>
                    );
                })}
            </div>
            <Divider />
            <button type="button" role="menuitemcheckbox" aria-checked={Boolean(props.showDefaultFolders)}
                className={itemClass} onClick={props.toggleDefaultFolders}>
                Show default icons {props.showDefaultFolders && <span aria-hidden="true">{String.fromCharCode(10003)}</span>}
            </button>
            <Action label="Desktop tips" onClick={props.showTips} />
            <Action label="Open Clipboard Manager" onClick={() => props.openApp('clipboard-manager')} />
            <Action label="Open Files" onClick={() => props.openApp('files')} />
            <Action label="Open in Terminal" onClick={() => props.openApp('terminal')} />
            <Divider />
            <Action label="Change Background" onClick={() => settings('appearance', 'wallpaper')} />
            <Action label="Display Settings" onClick={() => settings('display')} />
            <Action label="Settings" onClick={() => settings('home')} />
            <Divider />
            <Action label={!supported ? 'Full Screen Unavailable' : fullscreen ? 'Exit Full Screen' : 'Enter Full Screen'}
                disabled={!supported} onClick={toggleFullscreen} />
            <Action label="Clear Session" onClick={clearSession} />
        </div>
    );
}
