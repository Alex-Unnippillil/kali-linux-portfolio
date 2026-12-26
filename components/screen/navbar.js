'use client';

import React, { PureComponent } from 'react';
import Image from 'next/image';
import Clock from '../util-components/clock';
import Status from '../util-components/status';

import WhiskerMenu from '../menu/WhiskerMenu';
import PerformanceGraph from '../ui/PerformanceGraph';
import WorkspaceSwitcher from '../panel/WorkspaceSwitcher';
import ShowDesktopButton from '../panel/ShowDesktopButton';
import PanelPopup, { TrayIcon } from '../panel/PanelPopup';
import TaskbarPreviewFlyout from './TaskbarPreviewFlyout';
import styles from './Taskbar.module.css';
import { parsePinnedAppsPayload } from '../../utils/taskbarPayload';

const BADGE_TONE_COLORS = Object.freeze({
        accent: { bg: '#3b82f6', fg: '#020817', glow: 'rgba(59,130,246,0.45)', track: 'rgba(8,15,26,0.82)' },
        info: { bg: '#38bdf8', fg: '#04121f', glow: 'rgba(56,189,248,0.45)', track: 'rgba(8,15,26,0.82)' },
        success: { bg: '#22c55e', fg: '#032014', glow: 'rgba(34,197,94,0.48)', track: 'rgba(8,15,26,0.82)' },
        warning: { bg: '#fbbf24', fg: '#111827', glow: 'rgba(251,191,36,0.45)', track: 'rgba(8,15,26,0.82)' },
        danger: { bg: '#f97316', fg: '#ffffff', glow: 'rgba(249,115,22,0.52)', track: 'rgba(8,15,26,0.82)' },
        neutral: { bg: '#94a3b8', fg: '#0f172a', glow: 'rgba(148,163,184,0.4)', track: 'rgba(8,15,26,0.82)' },
});

const resolveBadgeTone = (tone) => {
        if (typeof tone !== 'string') return BADGE_TONE_COLORS.accent;
        const normalized = tone.trim().toLowerCase();
        return BADGE_TONE_COLORS[normalized] || BADGE_TONE_COLORS.accent;
};

const areWorkspacesEqual = (next, prev) => {
        if (next.length !== prev.length) return false;
        for (let index = 0; index < next.length; index += 1) {
                if (next[index] !== prev[index]) {
                        return false;
                }
        }
        return true;
};

const TASKBAR_PREVIEW_WIDTH = 280;
const TASKBAR_AUTO_SCROLL_THRESHOLD = 32;
const TASKBAR_AUTO_SCROLL_STEP = 12;

const clampIndex = (value, min, max) => Math.min(Math.max(value, min), max);

const reorderList = (list, sourceId, targetId, insertAfter = false) => {
        if (!Array.isArray(list) || list.length === 0) return null;
        if (!sourceId || sourceId === targetId) return null;

        const working = [...list];
        const sourceIndex = working.findIndex((item) => item.id === sourceId);
        if (sourceIndex === -1) return null;

        const [moved] = working.splice(sourceIndex, 1);
        const targetIndex = targetId ? working.findIndex((item) => item.id === targetId) : -1;
        const defaultIndex = insertAfter ? working.length : 0;
        const desiredIndex = targetIndex === -1 ? defaultIndex : (insertAfter ? targetIndex + 1 : targetIndex);
        const insertIndex = clampIndex(desiredIndex, 0, working.length);

        working.splice(insertIndex, 0, moved);
        const unchanged = list.length === working.length && list.every((item, index) => item.id === working[index].id);
        return unchanged ? null : working;
};


const panelIcons = { files: 'files', notepad: 'editor', firefox: 'firefox', terminal: 'terminal' };
const getPanelIcon = (app) => Object.hasOwn(panelIcons, app.id)
        ? `/themes/Kali/desktop/${panelIcons[app.id]}.svg`
        : app.icon;

function scrollTasks(event) {
        if (!event.ctrlKey && !event.deltaX) event.currentTarget.scrollLeft += event.deltaY;
}

const RunningAppsList = React.forwardRef(({ apps, renderItem, onDragOver, onDrop, onDragLeave, dropIndicator }, ref) => {
        if (!apps?.length) return null;

        return (
                <ul
                        ref={ref}
                        className={styles.running}
                        onWheel={scrollTasks}
                        role="list"
                        aria-label="Open applications"
                        onDragOver={onDragOver}
                        onDrop={onDrop}
                        onDragLeave={onDragLeave}
                >
                        {dropIndicator?.section === 'running' ? (
                                <span
                                        aria-hidden="true"
                                        className="taskbar-drop-indicator"
                                        style={{ left: `${dropIndicator.left}px` }}
                                />
                        ) : null}
                        {apps.map((app) => renderItem(app))}
                </ul>
        );
});

RunningAppsList.displayName = 'RunningAppsList';

const PinnedAppsList = React.forwardRef(({ apps, renderItem, onDragOver, onDrop, onDragLeave, dropIndicator }, ref) => {
        const hasItems = Array.isArray(apps) && apps.length > 0;

        return (
                <ul
                        ref={ref}
                        className={styles.pinned}
                        onWheel={scrollTasks}
                        role="list"
                        aria-label="Pinned applications"
                        onDragOver={onDragOver}
                        onDrop={onDrop}
                        onDragLeave={onDragLeave}
                >
                        {dropIndicator?.section === 'pinned' ? (
                                <span
                                        aria-hidden="true"
                                        className="taskbar-drop-indicator"
                                        style={{ left: `${dropIndicator.left}px` }}
                                />
                        ) : null}
                        {hasItems
                                ? apps.map((app) => renderItem(app))
                                : (
                                        <li className="pointer-events-none select-none px-2 text-xs text-white/40">
                                                Drag apps here to pin
                                        </li>
                                )}
                </ul>
        );
});

PinnedAppsList.displayName = 'PinnedAppsList';

const areBadgesEqual = (nextBadge, prevBadge) => {
        if (nextBadge === prevBadge) return true;
        if (!nextBadge || !prevBadge) return false;
        if (nextBadge.type !== prevBadge.type) return false;
        if ((nextBadge.displayValue || prevBadge.displayValue) && nextBadge.displayValue !== prevBadge.displayValue) return false;
        if ((typeof nextBadge.count === 'number' || typeof prevBadge.count === 'number') && nextBadge.count !== prevBadge.count) return false;
        if ((typeof nextBadge.max === 'number' || typeof prevBadge.max === 'number') && nextBadge.max !== prevBadge.max) return false;
        if ((typeof nextBadge.progress === 'number' || typeof prevBadge.progress === 'number')) {
                const progressA = typeof nextBadge.progress === 'number' ? nextBadge.progress : 0;
                const progressB = typeof prevBadge.progress === 'number' ? prevBadge.progress : 0;
                if (Math.abs(progressA - progressB) > 0.0005) {
                        return false;
                }
        }
        if ((nextBadge.label || prevBadge.label) && nextBadge.label !== prevBadge.label) return false;
        if ((nextBadge.tone || prevBadge.tone) && nextBadge.tone !== prevBadge.tone) return false;
        if (Boolean(nextBadge.pulse) !== Boolean(prevBadge.pulse)) return false;
        if (Boolean(nextBadge.persistOnFocus) !== Boolean(prevBadge.persistOnFocus)) return false;
        return true;
};

const areRunningAppsEqual = (next = [], prev = []) => {
        if (next.length !== prev.length) return false;
        for (let index = 0; index < next.length; index += 1) {
                const a = next[index];
                const b = prev[index];
                if (!b) return false;
                if (
                        a.id !== b.id ||
                        a.title !== b.title ||
                        a.icon !== b.icon ||
                        a.isFocused !== b.isFocused ||
                        a.isMinimized !== b.isMinimized ||
                        !areBadgesEqual(a.badge, b.badge)
                ) {
                        return false;
                }
        }
        return true;
};

const arePinnedAppsEqual = (next = [], prev = []) => {
        if (next.length !== prev.length) return false;
        for (let index = 0; index < next.length; index += 1) {
                const a = next[index];
                const b = prev[index];
                if (!b) return false;
                if (
                        a.id !== b.id ||
                        a.title !== b.title ||
                        a.icon !== b.icon ||
                        a.isRunning !== b.isRunning ||
                        a.isFocused !== b.isFocused ||
                        a.isMinimized !== b.isMinimized ||
                        Boolean(a.mobilePinned) !== Boolean(b.mobilePinned)
                ) {
                        return false;
                }
        }
        return true;
};

export default class Navbar extends PureComponent {
        constructor() {
                super();
                this.state = {
                        compact: typeof window !== 'undefined' && window.innerWidth < 768,
                        workspaces: [],
                        activeWorkspace: 0,
                        runningApps: [],
                        preview: null,
                        pinnedApps: [],
                        activeDropdown: null,
                        dropIndicator: null,
                };
                this.runningListRef = React.createRef();
                this.pinnedListRef = React.createRef();
                this.draggingAppId = null;
                this.pendingReorder = null;
                this.previewFlyoutRef = React.createRef();
                this.previewHideTimeout = null;
                this.previewRequestSequence = 0;
                this.previewFocusPending = false;
                this.previewRefreshInterval = null;
                this.previewRefreshInFlight = false;
                this.previewUpdatingTimeout = null;
                this.previewUpdatingMinUntil = 0;
                this.pendingPinnedReorder = null;
                this.draggingSection = null;
                this.navbarRef = React.createRef();
                this.resizeObserver = null;
                this.observedNavbarElement = null;
                this.pendingOffsetUpdate = null;
                this.lastNavbarHeight = null;
                this.previewLifecycle = {
                        state: 'hidden',
                        appId: null,
                        trigger: null,
                };
        }

        isAppRunning = (app) => {
                const appId = app?.id;
                if (!appId) return false;
                const runningApps = this.state?.runningApps || [];
                return runningApps.some((item) => item?.id === appId) || app.isRunning === true;
        };

        componentDidMount() {
                if (typeof window !== 'undefined') {
                        window.addEventListener('workspace-state', this.handleWorkspaceStateUpdate);
                        window.addEventListener('taskbar-preview-response', this.handlePreviewResponse);
                        window.dispatchEvent(new CustomEvent('workspace-request'));
                        window.addEventListener('resize', this.handleWindowResize);
                        window.addEventListener('orientationchange', this.handleWindowResize);
                        this.initializeResizeObserver();
                        this.scheduleDesktopOffsetUpdate();
                }
                if (typeof document !== 'undefined') {
                        document.addEventListener('keydown', this.handleDocumentKeyDown);
                }
        }

        componentWillUnmount() {
                if (typeof window !== 'undefined') {
                        window.removeEventListener('workspace-state', this.handleWorkspaceStateUpdate);
                        window.removeEventListener('taskbar-preview-response', this.handlePreviewResponse);
                        window.removeEventListener('resize', this.handleWindowResize);
                        window.removeEventListener('orientationchange', this.handleWindowResize);
                }
                if (typeof document !== 'undefined') {
                        document.removeEventListener('keydown', this.handleDocumentKeyDown);
                }
                this.clearPreviewHideTimeout();
                this.stopPreviewAutoRefresh();
                this.teardownResizeObserver();
                this.resetDesktopOffset();
        }

        componentDidUpdate() {
                this.initializeResizeObserver();
                this.scheduleDesktopOffsetUpdate();
        }

        initializeResizeObserver = () => {
                if (typeof window === 'undefined') return;
                const ResizeObserverCtor = window.ResizeObserver;
                if (typeof ResizeObserverCtor !== 'function') return;
                const target = this.navbarRef?.current;
                if (!target) return;
                if (!this.resizeObserver) {
                        this.resizeObserver = new ResizeObserverCtor(() => {
                                this.scheduleDesktopOffsetUpdate();
                        });
                }
                if (this.observedNavbarElement && this.observedNavbarElement !== target && typeof this.resizeObserver.unobserve === 'function') {
                        this.resizeObserver.unobserve(this.observedNavbarElement);
                }
                if (typeof this.resizeObserver.observe === 'function') {
                        this.resizeObserver.observe(target);
                        this.observedNavbarElement = target;
                }
        };

        teardownResizeObserver = () => {
                if (this.resizeObserver && typeof this.resizeObserver.disconnect === 'function') {
                        this.resizeObserver.disconnect();
                        this.resizeObserver = null;
                }
                this.observedNavbarElement = null;
                if (this.pendingOffsetUpdate && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
                        window.cancelAnimationFrame(this.pendingOffsetUpdate);
                }
                this.pendingOffsetUpdate = null;
        };

        handleWindowResize = () => {
                this.hidePreview();
                this.setState(({ activeDropdown }) => ({
                        compact: window.innerWidth < 768,
                        activeDropdown: activeDropdown === 'start-menu' ? activeDropdown : null,
                }));
                this.scheduleDesktopOffsetUpdate();
        };

        scheduleDesktopOffsetUpdate = () => {
                if (typeof window === 'undefined') return;
                if (this.pendingOffsetUpdate !== null && typeof window.cancelAnimationFrame === 'function') {
                        window.cancelAnimationFrame(this.pendingOffsetUpdate);
                        this.pendingOffsetUpdate = null;
                }
                if (typeof window.requestAnimationFrame === 'function') {
                        this.pendingOffsetUpdate = window.requestAnimationFrame(() => {
                                this.pendingOffsetUpdate = null;
                                this.updateDesktopOffset();
                        });
                } else {
                        this.updateDesktopOffset();
                }
        };

        resetDesktopOffset = () => {
                if (typeof document !== 'undefined' && document.documentElement?.style) {
                        document.documentElement.style.removeProperty('--desktop-navbar-height');
                }
                if (this.navbarRef?.current?.parentElement?.style) {
                        this.navbarRef.current.parentElement.style.removeProperty('--desktop-navbar-height');
                }
                this.lastNavbarHeight = null;
        };

        updateDesktopOffset = () => {
                if (typeof window === 'undefined') return;
                const element = this.navbarRef?.current;
                if (!element || typeof element.getBoundingClientRect !== 'function') return;
                const rect = element.getBoundingClientRect();
                if (!rect) return;
                const height = rect.height;
                if (!Number.isFinite(height) || height <= 0) return;
                const normalizedHeight = Math.round(height * 1000) / 1000;
                if (this.lastNavbarHeight !== null && Math.abs(this.lastNavbarHeight - normalizedHeight) < 0.5) {
                        return;
                }
                this.lastNavbarHeight = normalizedHeight;
                const value = `${normalizedHeight}px`;
                if (element.parentElement && element.parentElement.style && typeof element.parentElement.style.setProperty === 'function') {
                        element.parentElement.style.setProperty('--desktop-navbar-height', value);
                }
                if (typeof document !== 'undefined' && document.documentElement?.style && typeof document.documentElement.style.setProperty === 'function') {
                        document.documentElement.style.setProperty('--desktop-navbar-height', value);
                }
        };

        escapeAttributeValue = (value) => {
                if (typeof value !== 'string') return '';
                if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
                        return CSS.escape(value);
                }
                return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
        };

        getTaskbarButtonElement = (appId) => {
                if (!appId) return null;
                const selectorValue = this.escapeAttributeValue(appId);
                const selector = `button[data-app-id="${selectorValue}"]`;
                return this.pinnedListRef.current?.querySelector(selector)
                        || this.runningListRef.current?.querySelector(selector)
                        || null;
        };

        computePreviewPosition = (rect) => {
                if (!rect) return { top: 0, left: 0 };
                const offset = 2;
                const viewportWidth = typeof window !== 'undefined' ? window.innerWidth || 0 : 0;
                const center = rect.left + rect.width / 2;
                const halfWidth = TASKBAR_PREVIEW_WIDTH / 2;
                let left = viewportWidth ? viewportWidth / 2 : center;
                if (viewportWidth) {
                        const min = halfWidth + 8;
                        const max = viewportWidth - halfWidth - 8;
                        if (min <= max) {
                                left = Math.min(Math.max(center, min), max);
                        }
                }
                const top = rect.bottom + offset;
                return { top, left };
        };

        dispatchPreviewRequest = (appId, requestId, bustCache = false) => {
                if (typeof window === 'undefined') return;
                window.dispatchEvent(
                        new CustomEvent('taskbar-preview-request', {
                                detail: { appId, requestId, bustCache },
                        }),
                );
        };

        clearPreviewHideTimeout = () => {
                if (this.previewHideTimeout) {
                        clearTimeout(this.previewHideTimeout);
                        this.previewHideTimeout = null;
                }
        };

        setPreviewLifecycleState = (nextState, meta = {}) => {
                const current = this.previewLifecycle || {};
                const next = {
                        ...current,
                        ...meta,
                        state: nextState || current.state,
                };
                const unchanged = current.state === next.state
                        && current.appId === next.appId
                        && current.trigger === next.trigger;
                if (unchanged) {
                        return;
                }
                this.previewLifecycle = next;
        };

        requestPreviewOpen = (app, target, options = {}) => {
                if (!app || !target || this.state.activeDropdown) return;
                this.setPreviewLifecycleState('visible', { appId: app.id, trigger: options.trigger || 'hover' });
                this.clearPreviewHideTimeout();
                this.openPreviewForApp(app, target, options);
        };

        requestPreviewHide = (reason = 'blur') => {
                if (this.previewLifecycle?.state === 'hidden') return;
                this.setPreviewLifecycleState('pendingHide', { trigger: reason });
                this.schedulePreviewHide();
        };

        schedulePreviewHide = () => {
                this.clearPreviewHideTimeout();
                const appId = this.state.preview?.appId;
                if (!appId) return;
                this.previewHideTimeout = setTimeout(() => {
                        this.previewHideTimeout = null;
                        if (this.state.preview?.appId !== appId) return;
                        const flyout = this.previewFlyoutRef.current;
                        const trigger = this.getTaskbarButtonElement(appId);
                        const focused = document.activeElement;
                        // Passive pointer/blur events must not dismiss controls still in use.
                        // Recheck at expiry because thumbnail layout and focus can change.
                        if ([flyout, trigger].some((element) => element
                                && (element.contains(focused) || element.matches(':hover')))) {
                                this.setPreviewLifecycleState('visible', { trigger: 'interaction-retained' });
                                return;
                        }
                        this.hidePreview();
                }, 120);
        };

        hidePreview = () => {
                this.clearPreviewHideTimeout();
                this.setPreviewLifecycleState('hidden', { appId: null, trigger: null });
                this.previewFocusPending = false;
                this.stopPreviewAutoRefresh();
                this.clearPreviewUpdatingTimeout();
                this.setState((prevState) => (prevState.preview ? { preview: null } : null));
        };

        clearPreviewUpdatingTimeout = () => {
                if (this.previewUpdatingTimeout) {
                        clearTimeout(this.previewUpdatingTimeout);
                        this.previewUpdatingTimeout = null;
                }
        };

        setPreviewUpdating = (value, options = {}) => {
                const { minDurationMs = 900, requestId, appId } = options || {};
                this.clearPreviewUpdatingTimeout();
                if (value) {
                        this.previewUpdatingMinUntil = Date.now() + (Number.isFinite(minDurationMs) ? minDurationMs : 900);
                        this.setState((prevState) => {
                                const current = prevState.preview;
                                if (!current) return null;
                                if (appId && current.appId !== appId) return null;
                                if (requestId != null && current.requestId !== requestId) return null;
                                if (current.updating === true) return null;
                                return { preview: { ...current, updating: true } };
                        });
                        return;
                }

                const delay = Math.max(0, (this.previewUpdatingMinUntil || 0) - Date.now());
                if (delay > 0) {
                        const expectedAppId = appId || this.state.preview?.appId;
                        const expectedRequestId = requestId ?? this.state.preview?.requestId;
                        this.previewUpdatingTimeout = setTimeout(() => {
                                this.previewUpdatingTimeout = null;
                                this.setState((prevState) => {
                                        const current = prevState.preview;
                                        if (!current) return null;
                                        if (expectedAppId && current.appId !== expectedAppId) return null;
                                        if (expectedRequestId != null && current.requestId !== expectedRequestId) return null;
                                        if (current.updating !== true) return null;
                                        return { preview: { ...current, updating: false } };
                                });
                        }, delay);
                } else {
                        this.setState((prevState) => {
                                const current = prevState.preview;
                                if (!current) return null;
                                if (appId && current.appId !== appId) return null;
                                if (requestId != null && current.requestId !== requestId) return null;
                                if (current.updating !== true) return null;
                                return { preview: { ...current, updating: false } };
                        });
                }
        };

        startPreviewAutoRefresh = () => {
                if (typeof window === 'undefined') return;
                if (this.previewRefreshInterval) return;
                // Keep this fairly conservative to avoid hammering html-to-image.
                this.previewRefreshInterval = window.setInterval(() => {
                        const current = this.state.preview;
                        if (!current || !current.appId) return;
                        if (this.previewRefreshInFlight) return;
                        // Avoid stacking refresh requests if we're still waiting on the prior response.
                        this.previewRefreshInFlight = true;

                        const requestId = ++this.previewRequestSequence;
                        this.previewUpdatingMinUntil = Date.now() + 900;
                        this.setState((prevState) => {
                                const existing = prevState.preview;
                                if (!existing || existing.appId !== current.appId) return null;
                                return {
                                        preview: {
                                                ...existing,
                                                requestId,
                                                // Keep showing the last image while we refresh.
                                                updating: true,
                                        },
                                };
                        }, () => {
                                this.dispatchPreviewRequest(current.appId, requestId, true);
                        });
                }, 5000);
        };

        stopPreviewAutoRefresh = () => {
                if (!this.previewRefreshInterval) return;
                clearInterval(this.previewRefreshInterval);
                this.previewRefreshInterval = null;
                this.previewRefreshInFlight = false;
                this.previewUpdatingMinUntil = 0;
        };

        handlePreviewResponse = (event) => {
                const detail = event?.detail || {};
                const { appId, requestId, preview } = detail;
                const active = this.state.preview;
                if (!active || active.appId !== appId || active.requestId !== requestId) return;
                if (!appId || requestId === undefined || requestId === null) {
                        return;
                }

                this.setState((prevState) => {
                        const current = prevState.preview;
                        if (!current || current.appId !== appId || current.requestId !== requestId) {
                                return null;
                        }
                        return {
                                preview: {
                                        ...current,
                                        image: preview || null,
                                        status: preview ? 'ready' : 'empty',
                                },
                        };
                }, () => {
                        if (this.state.preview?.appId !== appId || this.state.preview?.requestId !== requestId) return;
                        this.previewRefreshInFlight = false;
                        // If we were refreshing, keep the "Updating…" label on-screen long enough to read.
                        if (this.state.preview?.updating) {
                                this.setPreviewUpdating(false, { appId, requestId });
                        }
                        // Start the periodic refresh loop after we have an initial preview.
                        if (this.state.preview) {
                                this.startPreviewAutoRefresh();
                        }
                        if (this.previewFocusPending && this.previewFlyoutRef.current) {
                                this.previewFocusPending = false;
                                this.previewFlyoutRef.current.querySelector('[data-preview-activate]')?.focus({ preventScroll: true });
                        }
                        this.previewFocusPending = false;
                });
        };

        handleDocumentKeyDown = (event) => {
                if (event.key !== 'Escape') return;
                const { preview } = this.state;
                if (!preview) return;

                const target = event?.target;
                const isNode = target && typeof target === 'object' && 'nodeType' in target;
                const previewNode = this.previewFlyoutRef.current;
                const taskbarButton = this.getTaskbarButtonElement(preview.appId);
                if (isNode) {
                        const nodeTarget = target;
                        const buttonContains = typeof taskbarButton?.contains === 'function' && taskbarButton.contains(nodeTarget);
                        if (previewNode?.contains(nodeTarget) || buttonContains) {
                                event.preventDefault();
                        }
                }

                this.hidePreview();
        };

        openPreviewForApp = (app, target, options = {}) => {
                if (!app || !target || typeof target.getBoundingClientRect !== 'function') return;
                // Only show previews for open/running applications.
                if (!this.isAppRunning(app)) return;

                const rect = target.getBoundingClientRect();
                const position = this.computePreviewPosition(rect);
                const previous = this.state.preview;
                const sameApp = previous && previous.appId === app.id;

                let status = sameApp ? previous.status : 'loading';
                let image = sameApp ? previous.image : null;
                let requestId = sameApp ? previous.requestId : null;
                let shouldRequest = false;

                if (!sameApp) {
                        shouldRequest = true;
                } else if (options.forceRefresh) {
                        shouldRequest = true;
                } else if (!image && status !== 'loading') {
                        shouldRequest = true;
                }

                if (shouldRequest) {
                        requestId = ++this.previewRequestSequence;
                        status = 'loading';
                        image = null;
                }

                this.previewFocusPending = Boolean(options.shouldFocus);
                this.clearPreviewHideTimeout();

                this.setState({
                        preview: {
                                appId: app.id,
                                appTitle: app.title,
                                position,
                                status: status || 'loading',
                                image: image || null,
                                requestId,
                                updating: false,
                        },
                }, () => {
                        // Keyboard actions work immediately, even if a thumbnail never arrives.
                        if (this.previewFocusPending && this.previewFlyoutRef.current) {
                                this.previewFlyoutRef.current.querySelector('[data-preview-activate]')?.focus();
                                this.previewFocusPending = false;
                        }
                        if (shouldRequest) {
                                this.dispatchPreviewRequest(app.id, requestId, Boolean(options.forceRefresh));
                        } else {
                                this.startPreviewAutoRefresh();
                        }
                });
        };

        handlePreviewMouseEnter = () => {
                if (this.state.preview?.appId) {
                        this.setPreviewLifecycleState('visible', { appId: this.state.preview.appId, trigger: 'flyout-hover' });
                }
                this.clearPreviewHideTimeout();
        };

        handlePreviewMouseLeave = (event) => {
                const related = event?.relatedTarget;
                const currentAppId = this.state.preview?.appId;
                const taskbarButton = this.getTaskbarButtonElement(currentAppId);
                const isTaskbarTarget = typeof related?.getAttribute === 'function' && related.getAttribute('data-context') === 'taskbar';
                // Check if related is a Node before calling contains
                if (related && related instanceof Node && (this.previewFlyoutRef.current?.contains(related) || taskbarButton?.contains(related) || isTaskbarTarget)) {
                        return;
                }
                this.requestPreviewHide('flyout-leave');
        };

        handlePreviewFocus = () => {
                if (this.state.preview?.appId) {
                        this.setPreviewLifecycleState('visible', { appId: this.state.preview.appId, trigger: 'flyout-focus' });
                }
                this.clearPreviewHideTimeout();
        };

        handlePreviewBlur = (event) => {
                const related = event?.relatedTarget;
                if (related && related instanceof Node) {
                        if (this.previewFlyoutRef.current?.contains(related)) {
                                return;
                        }
                        const currentAppId = this.state.preview?.appId;
                        const taskbarButton = this.getTaskbarButtonElement(currentAppId);
                        if (taskbarButton === related) {
                                return;
                        }
                }
                this.requestPreviewHide('flyout-blur');
        };

        focusTaskbarButton = (appId) => {
                const button = this.getTaskbarButtonElement(appId);
                if (!button) return;
                // Returning from Escape must not immediately open the same preview again.
                this.suppressPreviewFocus = true;
                button.focus({ preventScroll: true });
                this.suppressPreviewFocus = false;
                button.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
        };

        handlePreviewKeyDown = (event) => {
                if (event.key === 'Escape') {
                        event.stopPropagation();
                        event.preventDefault();
                        const appId = this.state.preview?.appId;
                        this.hidePreview();
                        this.focusTaskbarButton(appId);
                }
        };

        handlePreviewAction = (action) => {
                const appId = this.state.preview?.appId;
                if (!appId) return;
                if (action === 'close') {
                        // Move focus before the app's taskbar button can be removed.
                        const buttons = Array.from(this.navbarRef.current?.querySelectorAll('button[data-context="taskbar"]') || []);
                        const index = buttons.findIndex((button) => button.dataset.appId === appId);
                        const next = buttons[index + 1] || buttons[index - 1];
                        if (next) this.focusTaskbarButton(next.dataset.appId);
                        else this.navbarRef.current?.querySelector('button')?.focus();
                } else {
                        this.focusTaskbarButton(appId);
                }
                this.hidePreview();
                this.dispatchTaskbarCommand({ appId, action });
        };

        handleRunningAppsChange = (runningApps) => {
                const { preview } = this.state;
                if (!preview) return;
                const nextApp = runningApps.find((item) => item.id === preview.appId);
                if (!nextApp) {
                        this.hidePreview();
                        return;
                }
                const button = this.getTaskbarButtonElement(preview.appId);
                if (!button) {
                        this.hidePreview();
                        return;
                }
                this.requestPreviewOpen(nextApp, button, { forceRefresh: true, trigger: 'refresh' });
        };

        handleAppButtonMouseEnter = (event, app) => {
                if (!this.isAppRunning(app)) return;
                this.requestPreviewOpen(app, event.currentTarget, { trigger: 'hover' });
        };

        handleAppButtonMouseLeave = (event) => {
                const related = event?.relatedTarget;
                const isTaskbarTarget = typeof related?.getAttribute === 'function' && related.getAttribute('data-context') === 'taskbar';
                const isRelatedNode = related instanceof Node;
                if (related && ((isRelatedNode && this.previewFlyoutRef.current?.contains(related)) || isTaskbarTarget)) {
                        return;
                }
                this.requestPreviewHide('hover-out');
        };

        handleAppButtonFocus = (event, app) => {
                if (this.suppressPreviewFocus || !this.isAppRunning(app)) return;
                this.requestPreviewOpen(app, event.currentTarget, { trigger: 'focus' });
        };

        handleAppButtonBlur = (event) => {
                const related = event?.relatedTarget;
                if (related && related instanceof Node && this.previewFlyoutRef.current?.contains(related)) {
                        return;
                }
                this.requestPreviewHide('blur');
        };

        handleWorkspaceStateUpdate = (event) => {
                const detail = event?.detail || {};
                const { workspaces, activeWorkspace } = detail;
                const nextWorkspaces = Array.isArray(workspaces) ? workspaces : [];
                const nextActiveWorkspace = typeof activeWorkspace === 'number' ? activeWorkspace : 0;
                const nextRunningApps = Array.isArray(detail.runningApps) ? detail.runningApps : [];
                const nextPinnedApps = parsePinnedAppsPayload(detail.pinnedApps);

                const focusedId = this.state.runningApps.find(app => app.isFocused)?.id;
                let runningAppsChanged = false;

                this.setState((previousState) => {
                        const workspacesChanged = !areWorkspacesEqual(nextWorkspaces, previousState.workspaces);
                        const activeChanged = previousState.activeWorkspace !== nextActiveWorkspace;
                        runningAppsChanged = !areRunningAppsEqual(nextRunningApps, previousState.runningApps);
                        const pinnedAppsChanged = !arePinnedAppsEqual(nextPinnedApps, previousState.pinnedApps);

                        if (!workspacesChanged && !activeChanged && !runningAppsChanged && !pinnedAppsChanged) {
                                return null;
                        }

                        return {
                                workspaces: workspacesChanged ? nextWorkspaces : previousState.workspaces,
                                activeWorkspace: nextActiveWorkspace,
                                runningApps: runningAppsChanged ? nextRunningApps : previousState.runningApps,
                                pinnedApps: pinnedAppsChanged ? nextPinnedApps : previousState.pinnedApps,
                        };
                }, () => {
                        if (runningAppsChanged) {
                                this.handleRunningAppsChange(nextRunningApps);
                                const focused = nextRunningApps.find(app => app.isFocused && !app.isMinimized);
                                if (focused && focused.id !== focusedId) {
                                        this.getTaskbarButtonElement(focused.id)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
                                }
                        }
                });
        };

        dispatchTaskbarCommand = (detail) => {
                if (typeof window === 'undefined') return;
                window.dispatchEvent(new CustomEvent('taskbar-command', { detail }));
        };

        handleAppButtonClick = (app) => {
                this.hidePreview();
                const detail = { appId: app.id, action: 'toggle' };
                this.dispatchTaskbarCommand(detail);
        };

        handleAppButtonKeyDown = (event, app) => {
                // Traverse pinned and unpinned apps as one taskbar; don't consume OS shortcuts.
                if (!event.altKey && !event.ctrlKey && !event.metaKey
                        && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
                        const buttons = Array.from(this.navbarRef.current?.querySelectorAll('button[data-context="taskbar"]') || []);
                        const index = buttons.indexOf(event.currentTarget);
                        if (!buttons.length || index < 0) return;
                        event.preventDefault();
                        event.stopPropagation();
                        if (event.shiftKey && event.key.startsWith('Arrow')) {
                                const forward = event.key === 'ArrowRight';
                                const neighbor = buttons[index + (forward ? 1 : -1)];
                                const list = event.currentTarget.closest('ul');
                                if (neighbor && list?.contains(neighbor)) {
                                        const reorder = list === this.pinnedListRef.current ? this.reorderPinnedApps : this.reorderRunningApps;
                                        reorder(app.id, neighbor.dataset.appId, forward);
                                }
                                return;
                        }
                        const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
                                : (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
                        buttons[nextIndex].focus();
                        buttons[nextIndex].scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
                        return;
                }
                if (event.key === 'ArrowDown') {
                        if (!this.isAppRunning(app)) return;
                        event.preventDefault();
                        this.requestPreviewOpen(app, event.currentTarget, { forceRefresh: true, shouldFocus: true, trigger: 'keyboard' });
                        return;
                }
                if (event.key === 'Escape' && this.state.preview) {
                        event.preventDefault();
                        this.hidePreview();
                        return;
                }
                if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        this.handleAppButtonClick(app);
                }
        };

        renderRunningApps = () => {
                const { runningApps, pinnedApps } = this.state;
                if (!runningApps.length) return null;

                const pinnedIds = new Set(this.state.compact ? [] : pinnedApps.map((item) => item.id));
                const visibleApps = runningApps.filter((app) => !pinnedIds.has(app.id));
                if (!visibleApps.length) return null;

                return (
                        <RunningAppsList
                                ref={this.runningListRef}
                                apps={visibleApps}
                                renderItem={this.renderRunningAppItem}
                                onDragOver={this.handleTaskbarDragOver}
                                onDrop={this.handleTaskbarDrop}
                                onDragLeave={this.handleListDragLeave}
                                dropIndicator={this.state.dropIndicator}
                        />
                );
        };

        renderRunningAppItem = (app) => (
                <li
                        key={app.id}
                        className="flex"
                        draggable
                        data-app-id={app.id}
                        role="listitem"
                        onDragStart={(event) => this.handleAppDragStart(event, app)}
                        onDragOver={this.handleAppDragOver}
                        onDrop={(event) => this.handleAppDrop(event, app.id)}
                        onDragEnd={this.handleAppDragEnd}
                >
                        {this.renderTaskbarButton(app, 'running')}
                </li>
        );

        renderPinnedApps = () => {
                const { pinnedApps = [] } = this.state;
                if (this.state.compact) return null;

                return (
                        <PinnedAppsList
                                ref={this.pinnedListRef}
                                apps={pinnedApps}
                                renderItem={this.renderPinnedAppItem}
                                onDragOver={this.handlePinnedDragOver}
                                onDrop={this.handlePinnedContainerDrop}
                                onDragLeave={this.handleListDragLeave}
                                dropIndicator={this.state.dropIndicator}
                        />
                );
        };

        renderPinnedAppItem = (app) => (
                <li
                        key={app.id}
                        className="flex"
                        draggable
                        data-app-id={app.id}
                        role="listitem"
                        onDragStart={(event) => this.handlePinnedDragStart(event, app)}
                        onDragOver={this.handlePinnedDragOver}
                        onDrop={(event) => this.handlePinnedDrop(event, app.id)}
                        onDragEnd={this.handlePinnedDragEnd}
                >
                        {this.renderTaskbarButton(app, 'pinned')}
                </li>
        );

        renderAppBadge = (badge) => {
                if (!badge || typeof badge !== 'object') return null;

                const tone = resolveBadgeTone(badge.tone);
                const style = {
                        '--taskbar-badge-bg': tone.bg,
                        '--taskbar-badge-fg': tone.fg,
                        '--taskbar-badge-glow': tone.glow,
                        '--taskbar-badge-track': tone.track,
                };
                const shouldPulse = Boolean(badge.pulse);
                const classes = ['taskbar-badge'];
                if (shouldPulse) {
                        classes.push('taskbar-badge--pulse');
                }

                const resolvedLabel = typeof badge.label === 'string' && badge.label.trim()
                        ? badge.label.trim()
                        : undefined;

                if (badge.type === 'count') {
                        classes.push('taskbar-badge--count');
                        const displayValue = typeof badge.displayValue === 'string' && badge.displayValue.trim()
                                ? badge.displayValue.trim()
                                : (typeof badge.count === 'number' ? String(badge.count) : '');
                        if (!displayValue) return null;
                        const label = resolvedLabel
                                || (() => {
                                        const numeric = Number(displayValue.replace(/\D+/g, ''));
                                        if (Number.isFinite(numeric)) {
                                                return numeric === 1 ? '1 notification' : `${displayValue} notifications`;
                                        }
                                        return `${displayValue} updates`;
                                })();

                        return (
                                <span
                                        className={classes.join(' ')}
                                        style={style}
                                        role="status"
                                        aria-label={label}
                                        title={label}
                                >
                                        <span aria-hidden="true">{displayValue}</span>
                                </span>
                        );
                }

                if (badge.type === 'ring') {
                        classes.push('taskbar-badge--ring');
                        const progress = typeof badge.progress === 'number' ? Math.max(0, Math.min(1, badge.progress)) : 0;
                        style['--taskbar-badge-progress'] = `${Math.round(progress * 360)}deg`;
                        const displayValue = typeof badge.displayValue === 'string' && badge.displayValue.trim()
                                ? badge.displayValue.trim()
                                : `${Math.round(progress * 100)}%`;
                        const label = resolvedLabel || `${displayValue} complete`;

                        return (
                                <span
                                        className={classes.join(' ')}
                                        style={style}
                                        role="status"
                                        aria-label={label}
                                        title={label}
                                >
                                        <span className="taskbar-badge__value" aria-hidden="true">{displayValue}</span>
                                </span>
                        );
                }

                classes.push('taskbar-badge--dot');
                const label = resolvedLabel || 'Attention needed';

                return (
                        <span
                                className={classes.join(' ')}
                                style={style}
                                role="status"
                                aria-label={label}
                                title={label}
                        />
                );
        };

        renderTaskbarButton = (app, section) => {
                // The running-window summary is authoritative, including for pinned apps.
                const running = this.state.runningApps.find((item) => item.id === app.id);
                const windowApp = running || app;
                const isRunning = Boolean(running) || section === 'running' || Boolean(app.isRunning);
                const isMinimized = isRunning && Boolean(windowApp.isMinimized);
                const isFocused = isRunning && !isMinimized && Boolean(windowApp.isFocused);
                const isActive = isFocused;
                const windowState = !isRunning ? 'closed' : isMinimized ? 'minimized' : isFocused ? 'focused' : 'running';
                const actionLabel = !isRunning ? 'Open' : isMinimized ? 'Restore' : isFocused ? 'Minimize' : 'Switch to';
                const badge = windowApp.badge || app.badge;
                const badgeNode = this.renderAppBadge(badge);
                const buttonLabel = badge?.label ? `${app.title} — ${badge.label}` : app.title;

                return (
                        <button
                                type="button"
                                aria-label={buttonLabel}
                                title={`${actionLabel} ${app.title}`}
                                aria-pressed={isActive}
                                aria-keyshortcuts="Shift+ArrowLeft Shift+ArrowRight"
                                aria-describedby={`taskbar-state-${app.id}`}
                                data-window-state={windowState}
                                data-context="taskbar"
                                data-app-id={app.id}
                                data-active={isActive ? 'true' : 'false'}
                                onClick={() => this.handleAppButtonClick(app)}
                                onContextMenu={() => this.hidePreview()}
                                onKeyDown={(event) => this.handleAppButtonKeyDown(event, app)}
                                onMouseEnter={(event) => this.handleAppButtonMouseEnter(event, app)}
                                onMouseLeave={this.handleAppButtonMouseLeave}
                                onFocus={(event) => this.handleAppButtonFocus(event, app)}
                                onBlur={this.handleAppButtonBlur}
                                className={styles.button}
                        >
                                <span className="relative inline-flex items-center justify-center">
                                        <Image
                                                src={getPanelIcon(app)}
                                                alt=""
                                                width={24}
                                                height={24}
                                                className={styles.icon}
                                                draggable={false}
                                        />
                                        {badgeNode}
                                        {isRunning && (
                                                <span
                                                        aria-hidden="true"
                                                        data-testid="running-indicator"
                                                        className={styles.indicator}
                                                />
                                        )}
                                </span>
                                {section === 'running' && <span className={styles.appTitle}>{app.title}</span>}
                                <span id={`taskbar-state-${app.id}`} className="sr-only">
                                        {windowState === 'closed' ? 'Pinned, not running' : windowState}. {actionLabel} window. Shift and left or right arrow to reorder.
                                </span>
                        </button>
                );
        };

        setDropIndicator = (nextIndicator) => {
                this.setState((prevState) => {
                        const current = prevState.dropIndicator;
                        if (!nextIndicator && !current) return null;
                        if (!nextIndicator || !current) return { dropIndicator: nextIndicator || null };
                        const unchanged = current.section === nextIndicator.section
                                && current.left === nextIndicator.left;
                        return unchanged ? null : { dropIndicator: nextIndicator };
                });
        };

        clearDropIndicator = () => {
                this.setDropIndicator(null);
        };

        shouldShowDropIndicator = (section, source) => {
                if (!section || !source?.id) return false;
                if (section === 'running') {
                        return source.section === 'running';
                }
                if (section === 'pinned') {
                        return source.section === 'pinned'
                                || source.section === 'running'
                                || source.section === 'launcher'
                                || source.section === 'desktop'
                                || !source.section;
                }
                return false;
        };

        resolveDropIndicatorLeft = (list, targetElement, insertAfter) => {
                if (!list || typeof list.getBoundingClientRect !== 'function') return 0;
                const listRect = list.getBoundingClientRect();
                let edge = null;
                if (targetElement && typeof targetElement.getBoundingClientRect === 'function' && targetElement !== list) {
                        const targetRect = targetElement.getBoundingClientRect();
                        edge = insertAfter ? targetRect.right : targetRect.left;
                } else {
                        const items = list.querySelectorAll('[data-app-id]');
                        if (items.length) {
                                const target = insertAfter ? items[items.length - 1] : items[0];
                                const rect = target.getBoundingClientRect();
                                edge = insertAfter ? rect.right : rect.left;
                        } else {
                                edge = listRect.left + 8;
                        }
                }
                if (edge === null) {
                        edge = listRect.left;
                }
                const left = edge - listRect.left + list.scrollLeft;
                return Math.max(0, Math.min(left, list.scrollWidth));
        };

        updateDropIndicator = (event, section, options = {}) => {
                const { targetElement, insertAfter } = options || {};
                const listRef = section === 'pinned' ? this.pinnedListRef : this.runningListRef;
                const list = listRef?.current;
                if (!list) return;
                const source = this.getDragSource(event);
                if (!this.shouldShowDropIndicator(section, source)) {
                        this.clearDropIndicator();
                        return;
                }
                const left = this.resolveDropIndicatorLeft(list, targetElement || list, insertAfter);
                this.setDropIndicator({ section, left });
        };

        handleAutoScroll = (event, list) => {
                if (!list || typeof list.getBoundingClientRect !== 'function') return;
                const rect = list.getBoundingClientRect();
                const distanceLeft = event.clientX - rect.left;
                const distanceRight = rect.right - event.clientX;
                if (distanceLeft < TASKBAR_AUTO_SCROLL_THRESHOLD) {
                        list.scrollLeft = Math.max(0, list.scrollLeft - TASKBAR_AUTO_SCROLL_STEP);
                } else if (distanceRight < TASKBAR_AUTO_SCROLL_THRESHOLD) {
                        list.scrollLeft = Math.min(list.scrollWidth, list.scrollLeft + TASKBAR_AUTO_SCROLL_STEP);
                }
        };

        handleListDragLeave = (event) => {
                const related = event?.relatedTarget;
                if (related && event.currentTarget?.contains?.(related)) {
                        return;
                }
                this.clearDropIndicator();
        };

        handleTaskbarDragOver = (event) => {
                event.preventDefault();
                if (event.dataTransfer) {
                        event.dataTransfer.dropEffect = 'move';
                }
                const list = this.runningListRef?.current;
                const rect = list?.getBoundingClientRect?.();
                const insertAfter = rect ? (event.clientX - rect.left) > rect.width / 2 : true;
                this.updateDropIndicator(event, 'running', { targetElement: list, insertAfter });
                this.handleAutoScroll(event, list);
        };

        handleTaskbarDrop = (event) => {
                event.preventDefault();
                const source = this.getDragSource(event);
                this.clearDropIndicator();
                if (!source.id) return;
                if (source.section === 'pinned') {
                        this.dispatchTaskbarCommand({ action: 'unpin', appId: source.id });
                        return;
                }
                if (source.section === 'running') {
                        this.reorderRunningApps(source.id, null, true);
                        return;
                }
                this.pinAppFromDrag(source.id, null, true);
        };

        handleAppDragStart = (event, app) => {
                this.draggingAppId = app.id;
                this.draggingSection = 'running';
                if (event.dataTransfer) {
                        event.dataTransfer.effectAllowed = 'move';
                        event.dataTransfer.setData('application/x-taskbar-app-id', app.id);
                        event.dataTransfer.setData('application/x-taskbar-section', 'running');
                        event.dataTransfer.setData('application/x-taskbar-app-id-legacy', `running|${app.id}`);
                }
        };

        handleAppDragOver = (event) => {
                event.preventDefault();
                event.stopPropagation();
                if (event.dataTransfer) {
                        event.dataTransfer.dropEffect = 'move';
                }
                const rect = event.currentTarget?.getBoundingClientRect?.();
                const insertAfter = !rect || !Number.isFinite(event.clientX) || (event.clientX - rect.left) > rect.width / 2;
                this.updateDropIndicator(event, 'running', { targetElement: event.currentTarget, insertAfter });
                this.handleAutoScroll(event, this.runningListRef?.current);
        };

        handleAppDrop = (event, targetId) => {
                event.preventDefault();
                event.stopPropagation();
                const source = this.getDragSource(event);
                this.clearDropIndicator();
                if (!source.id) return;
                if (source.section === 'pinned') {
                        this.dispatchTaskbarCommand({ action: 'unpin', appId: source.id });
                        return;
                }
                const rect = event.currentTarget?.getBoundingClientRect?.();
                const insertAfter = !rect || !Number.isFinite(event.clientX) || (event.clientX - rect.left) > rect.width / 2;
                if (source.section === 'running') {
                        this.reorderRunningApps(source.id, targetId, insertAfter);
                        return;
                }
                this.pinAppFromDrag(source.id, null, true);
        };

        handleAppDragEnd = () => {
                this.draggingAppId = null;
                this.draggingSection = null;
                this.clearDropIndicator();
        };

        handlePinnedDragStart = (event, app) => {
                this.draggingAppId = app.id;
                this.draggingSection = 'pinned';
                if (event.dataTransfer) {
                        event.dataTransfer.effectAllowed = 'move';
                        event.dataTransfer.setData('application/x-taskbar-app-id', app.id);
                        event.dataTransfer.setData('application/x-taskbar-section', 'pinned');
                        event.dataTransfer.setData('application/x-taskbar-app-id-legacy', `pinned|${app.id}`);
                }
        };

        handlePinnedDragOver = (event) => {
                event.preventDefault();
                event.stopPropagation();
                if (event.dataTransfer) {
                        event.dataTransfer.dropEffect = 'move';
                }
                const rect = event.currentTarget?.getBoundingClientRect?.();
                const insertAfter = !rect || !Number.isFinite(event.clientX) || (event.clientX - rect.left) > rect.width / 2;
                const list = this.pinnedListRef?.current;
                const targetElement = event.currentTarget?.dataset?.appId ? event.currentTarget : list;
                this.updateDropIndicator(event, 'pinned', { targetElement, insertAfter });
                this.handleAutoScroll(event, list);
        };

        handlePinnedDrop = (event, targetId) => {
                event.preventDefault();
                event.stopPropagation();
                const source = this.getDragSource(event);
                this.clearDropIndicator();
                if (!source.id) return;
                const rect = event.currentTarget?.getBoundingClientRect?.();
                const insertAfter = !rect || !Number.isFinite(event.clientX) || (event.clientX - rect.left) > rect.width / 2;
                if (source.section === 'running') {
                        this.pinAppFromDrag(source.id, targetId, insertAfter);
                        return;
                }
                if (source.section === 'pinned') {
                        this.reorderPinnedApps(source.id, targetId, insertAfter);
                        return;
                }
                this.pinAppFromDrag(source.id, targetId, insertAfter);
        };

        handlePinnedContainerDrop = (event) => {
                event.preventDefault();
                const source = this.getDragSource(event);
                this.clearDropIndicator();
                if (!source.id) return;
                if (source.section === 'running') {
                        this.pinAppFromDrag(source.id, null, true);
                        return;
                }
                if (source.section === 'pinned') {
                        this.reorderPinnedApps(source.id, null, true);
                        return;
                }
                this.pinAppFromDrag(source.id, null, true);
        };

        handlePinnedDragEnd = () => {
                this.draggingAppId = null;
                this.draggingSection = null;
                this.clearDropIndicator();
        };

        getDragSource = (event) => {
                const transfer = event.dataTransfer;
                if (transfer) {
                        const explicit = transfer.getData('application/x-taskbar-app-id');
                        const section = transfer.getData('application/x-taskbar-section');
                        const plain = transfer.getData('text/plain');
                        const legacy = transfer.getData('application/x-taskbar-app-id-legacy');
                        if (explicit) {
                                if (section) {
                                        return { id: explicit, section };
                                }
                                if (explicit.includes('|')) {
                                        const [legacySection, id] = explicit.split('|');
                                        return { id, section: legacySection };
                                }
                                if (legacy) {
                                        const [legacySection, id] = legacy.split('|');
                                        return { id: id || explicit, section: legacySection || 'running' };
                                }
                                return { id: explicit, section: 'running' };
                        }
                        if (plain) {
                                return { id: plain, section: section || 'launcher' };
                        }
                }
                if (this.draggingAppId) {
                        return { id: this.draggingAppId, section: this.draggingSection || 'running' };
                }
                return { id: null, section: null };
        };

        pinAppFromDrag = (sourceId, targetId, insertAfter = false) => {
                const detail = {
                        action: 'pin',
                        appId: sourceId,
                };
                if (targetId) {
                        detail.targetId = targetId;
                }
                if (insertAfter) {
                        detail.insertAfter = true;
                }
                this.dispatchTaskbarCommand(detail);
        };

        reorderPinnedApps = (sourceId, targetId, insertAfter = false) => {
                if (!sourceId) return;
                this.pendingPinnedReorder = null;
                this.setState((prevState) => {
                        const updated = reorderList(prevState.pinnedApps, sourceId, targetId, insertAfter);
                        if (!updated) return null;
                        this.pendingPinnedReorder = updated.map((item) => item.id);
                        return { pinnedApps: updated };
                }, () => {
                        if (this.pendingPinnedReorder) {
                                this.dispatchTaskbarCommand({ action: 'reorderPinned', order: this.pendingPinnedReorder });
                                this.pendingPinnedReorder = null;
                        }
                });
        };

        reorderRunningApps = (sourceId, targetId, insertAfter = false) => {
                if (!sourceId) return;
                this.pendingReorder = null;
                this.setState((prevState) => {
                        const updated = reorderList(prevState.runningApps, sourceId, targetId, insertAfter);
                        if (!updated) return null;
                        this.pendingReorder = updated.map((item) => item.id);
                        return { runningApps: updated };
                }, () => {
                        if (this.pendingReorder) {
                                this.dispatchTaskbarCommand({ action: 'reorder', order: this.pendingReorder });
                                this.pendingReorder = null;
                        }
                });
        };

        handleWorkspaceSelect = (workspaceId) => {
                if (typeof workspaceId !== 'number') return;
                this.hidePreview();
                this.setState({ activeDropdown: null });
                if (typeof window !== 'undefined') {
                        window.dispatchEvent(new CustomEvent('workspace-select', { detail: { workspaceId } }));
                }
        };

        handleDropdownToggle = (id, open) => {
                this.hidePreview();
                this.setState(({ activeDropdown }) => {
                        const show = open ?? activeDropdown !== id;
                        if (!show && activeDropdown !== id) return null;
                        return { activeDropdown: show ? id : null };
                });
        };

        openPanelApp = (appId) => {
                this.hidePreview();
                this.setState({ activeDropdown: null });
                this.dispatchTaskbarCommand({ appId, action: 'open' });
        };

        lockSession = () => {
                this.hidePreview();
                this.setState({ activeDropdown: null });
                this.props.lockScreen();
        };

        render() {
                const { workspaces, activeWorkspace, preview, activeDropdown } = this.state;
                const pinnedApps = this.renderPinnedApps();
                const runningApps = this.renderRunningApps();
                return (
                        <div
                                ref={this.navbarRef}
                                className={`main-navbar-vp ${styles.panel}`}
                                role="navigation"
                                aria-label="Desktop taskbar"
                        >
                                <WhiskerMenu
                                        isOpen={activeDropdown === 'start-menu'}
                                        onToggle={() => this.handleDropdownToggle('start-menu')}
                                        onSession={() => this.handleDropdownToggle('session', true)}
                                />
                                <span className={styles.separator} aria-hidden />
                                <ShowDesktopButton />
                                {pinnedApps}
                                <PanelPopup
                                        label="Quick launch and open windows"
                                        title="Pinned applications"
                                        icon={<svg width="10" height="6" viewBox="0 0 10 6" aria-hidden><path d="M1 1l4 4 4-4" stroke="currentColor" strokeWidth="1.5" fill="none" /></svg>}
                                        className={styles.quick}
                                        align="left"
                                        isOpen={activeDropdown === 'quick'}
                                        onToggle={(open) => this.handleDropdownToggle('quick', open)}
                                >
                                        {this.state.pinnedApps.length === 0 && <p>Right-click a task to pin it here.</p>}
                                        {this.state.pinnedApps.map(app => (
                                                <button type="button" key={app.id} onClick={() => this.openPanelApp(app.id)}>
                                                        <Image src={getPanelIcon(app)} width={20} height={20} alt="" />
                                                        {app.title}
                                                </button>
                                        ))}
                                        {this.state.runningApps.length > 0 && <><hr /><h3>Open windows</h3></>}
                                        {this.state.runningApps.map(app => (
                                                <button type="button" key={app.id} onClick={() => this.openPanelApp(app.id)}>
                                                        <Image src={getPanelIcon(app)} width={20} height={20} alt="" />
                                                        {app.title}{app.isMinimized && ' (minimized)'}
                                                </button>
                                        ))}
                                </PanelPopup>
                                <span className={styles.separator} aria-hidden />
                                <WorkspaceSwitcher
                                        workspaces={workspaces}
                                        activeWorkspace={activeWorkspace}
                                        onSelect={this.handleWorkspaceSelect}
                                        isOpen={activeDropdown === 'workspace'}
                                        onToggle={(open) => this.handleDropdownToggle('workspace', open)}
                                />
                                <span className={styles.separator} aria-hidden />
                                <div className={styles.tasks}>{runningApps}</div>
                                <button type="button" className={styles.graph}
                                        aria-label="Open Resource Monitor"
                                        title="Browser timer delay · Open Resource Monitor"
                                        onClick={() => this.openPanelApp('resource-monitor')}>
                                        <PerformanceGraph />
                                </button>
                                <Status activeDropdown={activeDropdown} onDropdownToggle={this.handleDropdownToggle}
                                        openSettings={() => this.openPanelApp('settings')} />
                                <Clock onlyTime showCalendar variant="minimal" isOpen={activeDropdown === 'clock'}
                                        onToggle={(open) => this.handleDropdownToggle('clock', open)} />
                                <span className={styles.separator} aria-hidden />
                                <button type="button" className={styles.lock} title="Lock portfolio session"
                                        aria-label="Lock portfolio session" onClick={this.lockSession}>
                                        <TrayIcon name="lock" />
                                </button>
                                <PanelPopup
                                        title="Portfolio session" label="Session actions"
                                        icon={<TrayIcon name="logout" />}
                                        isOpen={activeDropdown === 'session'}
                                        onToggle={(open) => this.handleDropdownToggle('session', open)}
                                >
                                        <button type="button" onClick={() => this.openPanelApp('settings')}>Settings</button>
                                        <button type="button" onClick={this.lockSession}>Lock session</button>
                                        <button type="button" onClick={() => window.location.reload()}>Restart desktop</button>
                                        <button type="button" onClick={() => {
                                                this.setState({ activeDropdown: null });
                                                this.props.shutDown();
                                        }}>Exit desktop</button>
                                        <hr />
                                        <p>Restart reloads this page. Save your work first. Exit hides the desktop until you resume.</p>
                                </PanelPopup>
                                <TaskbarPreviewFlyout
                                        ref={this.previewFlyoutRef}
                                        visible={Boolean(preview)}
                                        title={preview?.appTitle}
                                        image={preview?.image}
                                        status={preview?.status}
                                        updating={preview?.updating}
                                        isMinimized={Boolean(this.state.runningApps.find((app) => app.id === preview?.appId)?.isMinimized)}
                                        onActivate={() => this.handlePreviewAction('open')}
                                        onMinimize={() => this.handlePreviewAction('minimize')}
                                        onClose={() => this.handlePreviewAction('close')}
                                        position={preview?.position}
                                        onMouseEnter={this.handlePreviewMouseEnter}
                                        onMouseLeave={this.handlePreviewMouseLeave}
                                        onFocus={this.handlePreviewFocus}
                                        onBlur={this.handlePreviewBlur}
                                        onKeyDown={this.handlePreviewKeyDown}
                                />
                        </div>
                );
        }


}
