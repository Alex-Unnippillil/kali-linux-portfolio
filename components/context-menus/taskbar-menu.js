import React, { useRef } from 'react';
import useFocusTrap from '../../hooks/useFocusTrap';
import useRovingTabIndex from '../../hooks/useRovingTabIndex';

function TaskbarMenu({
    active, pinned, isRunning = true, minimized, isMaximized, allowMaximize = true,
    supportsNewWindow, workspaces = [], activeWorkspace, onMinimize, onMaximize,
    onRestore, onPin, onUnpin, onNewWindow, onMoveWorkspace, onClose, onCloseMenu,
}) {
    const menuRef = useRef(null);
    useFocusTrap(menuRef, active);
    useRovingTabIndex(menuRef, active, 'vertical');

    const run = (command) => {
        command?.();
        onCloseMenu?.();
    };

    return (
        <div id="taskbar-menu" role="menu" aria-label="Task actions"
            aria-hidden={!active} ref={menuRef}
            onKeyDown={event => {
                if (event.key !== 'Escape') return;
                event.stopPropagation();
                onCloseMenu?.();
            }}
            className={`context-menu-bg absolute w-52 ${active ? 'block' : 'hidden'}`}
        >
            {(!isRunning || supportsNewWindow) && (
                <button type="button" onClick={() => run(onNewWindow)} role="menuitem"
                    aria-label={isRunning ? 'Open new window' : 'Open application'}>
                    {isRunning ? 'New window' : 'Open'}
                </button>
            )}
            <button type="button" onClick={() => run(pinned ? onUnpin : onPin)} role="menuitem">
                {pinned ? 'Unpin from taskbar' : 'Pin to taskbar'}
            </button>
            {isRunning && (
                <>
                    <button type="button" role="menuitem" onClick={() => run(onMinimize)}
                        aria-label={minimized ? 'Restore Window' : 'Minimize Window'}>
                        {minimized ? 'Restore' : 'Minimize'}
                    </button>
                    {!minimized && (
                        <button type="button" role="menuitem" onClick={() => run(isMaximized ? onRestore : onMaximize)}
                            aria-label={isMaximized ? 'Restore Window size' : 'Maximize Window'}
                            disabled={!allowMaximize} className="disabled:opacity-50">
                            {isMaximized ? 'Restore size' : 'Maximize'}
                        </button>
                    )}
                    {workspaces.length > 1 && (
                        <div className="my-1 border-y border-white/10 py-1" role="group" aria-label="Move to workspace">
                            <p className="px-2 py-1 text-xs text-white/70">Move to workspace</p>
                            {workspaces.map(workspace => {
                                const label = workspace.label || `Workspace ${workspace.id + 1}`;
                                return (
                                    <button type="button" key={workspace.id} role="menuitem"
                                        onClick={() => run(() => onMoveWorkspace?.(workspace.id))}
                                        aria-label={`Move to ${label}`} disabled={workspace.id === activeWorkspace}
                                        className="disabled:opacity-50">
                                        {label}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                    <button type="button" role="menuitem" onClick={() => run(onClose)} aria-label="Close Window">
                        Close
                    </button>
                </>
            )}
        </div>
    );
}

export default TaskbarMenu;
