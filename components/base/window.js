"use client";

import React, { Component, useCallback, useEffect, useRef, useState } from 'react';
import Draggable from 'react-draggable';
import { isCompactWindowViewport, compactWindowBounds } from '../../utils/compactWindow';
import Settings from '../apps/settings';
import { getAppGuide } from '../../data/appGuides';
import QuickGuide from './QuickGuide';
import ErrorBoundary from '../core/ErrorBoundary';
import { logPageView } from '../../utils/analytics';
import { SnapOverlayContext } from '../desktop/SnapOverlay';
import {
    clampWindowPositionWithinViewport,
    clampWindowTopPosition,
    DEFAULT_WINDOW_TOP_OFFSET,
    measureSafeAreaInset,
    measureSnapBottomInset,
    measureWindowTopOffset,
} from '../../utils/windowLayout';
import { computeSnapRegions, resolvePointerSnapCandidate } from '../../utils/windowSnap';
import styles from './window.module.css';
import { DESKTOP_TOP_PADDING } from '../../utils/uiConstants';

const EDGE_THRESHOLD_MIN = 48;
const EDGE_THRESHOLD_MAX = 160;
const EDGE_THRESHOLD_RATIO = 0.05;
const SNAP_COMMIT_THRESHOLD_MIN = 24;
const SNAP_COMMIT_THRESHOLD_MAX = 96;
const SNAP_COMMIT_THRESHOLD_RATIO = 0.02;
const SNAP_DWELL_MS = 80;
const SNAP_HYSTERESIS_PX = 16;
const DRAG_BOUNDS_PADDING = 96;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

const DEFAULT_MIN_WIDTH = 20;
const DEFAULT_MIN_HEIGHT = 20;

const parsePxValue = (value) => {
    if (typeof value !== 'string') return null;
    const parsed = parseFloat(value);
    return Number.isFinite(parsed) ? parsed : null;
};

const normalizePercentageDimension = (value, fallback) => {
    if (typeof value !== 'number') return fallback;
    if (!Number.isFinite(value)) return fallback;
    if (value <= 0) return fallback;
    return value;
};

const computeEdgeThreshold = (size, ratio = EDGE_THRESHOLD_RATIO) =>
    clamp(size * ratio, EDGE_THRESHOLD_MIN, EDGE_THRESHOLD_MAX);

const computeSnapCommitThreshold = (size) =>
    clamp(size * SNAP_COMMIT_THRESHOLD_RATIO, SNAP_COMMIT_THRESHOLD_MIN, SNAP_COMMIT_THRESHOLD_MAX);

const getViewportMetrics = () => {
    if (typeof window === 'undefined') {
        return { width: 0, height: 0, left: 0, top: 0 };
    }

    const fallbackWidth = typeof window.innerWidth === 'number' ? window.innerWidth : 0;
    const fallbackHeight = typeof window.innerHeight === 'number' ? window.innerHeight : 0;
    const visualViewport = window.visualViewport;

    if (visualViewport) {
        const width = Number.isFinite(visualViewport.width) ? visualViewport.width : fallbackWidth;
        const height = Number.isFinite(visualViewport.height) ? visualViewport.height : fallbackHeight;
        const left = Number.isFinite(visualViewport.offsetLeft) ? visualViewport.offsetLeft : 0;
        const top = Number.isFinite(visualViewport.offsetTop) ? visualViewport.offsetTop : 0;
        return {
            width: width || fallbackWidth,
            height: height || fallbackHeight,
            left,
            top,
        };
    }

    return { width: fallbackWidth, height: fallbackHeight, left: 0, top: 0 };
};

const percentOf = (value, total) => {
    if (!total) return 0;
    return (value / total) * 100;
};

const SNAP_LABELS = {
    left: 'Snap left half',
    right: 'Snap right half',
    top: 'Snap full screen',
    'top-left': 'Snap top-left quarter',
    'top-right': 'Snap top-right quarter',
    'bottom-left': 'Snap bottom-left quarter',
    'bottom-right': 'Snap bottom-right quarter',
};

const getSnapLabel = (position) => {
    if (!position) return 'Snap window';
    return SNAP_LABELS[position] || 'Snap window';
};


const scheduleTimeout = (callback, delay) => {
    if (typeof window !== 'undefined' && typeof window.setTimeout === 'function') {
        return window.setTimeout(callback, delay);
    }
    return setTimeout(callback, delay);
};

const clearScheduledTimeout = (handle) => {
    if (handle == null) return;
    if (typeof window !== 'undefined' && typeof window.clearTimeout === 'function') {
        window.clearTimeout(handle);
    } else {
        clearTimeout(handle);
    }
};

const scheduleAnimationFrame = (callback) => {
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
        return window.requestAnimationFrame(callback);
    }
    return setTimeout(() => callback(Date.now()), 16);
};

const cancelScheduledAnimationFrame = (handle) => {
    if (handle == null) return;
    if (typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(handle);
    } else {
        clearTimeout(handle);
    }
};

export class Window extends Component {
    static contextType = SnapOverlayContext;
    static defaultProps = {
        snapGrid: [8, 8],
        minWidth: DEFAULT_MIN_WIDTH,
        minHeight: DEFAULT_MIN_HEIGHT,
    };

    constructor(props) {
        super(props);
        this.id = null;
        this.guideTrigger = React.createRef();
        const { width: viewportWidth, height: viewportHeight, left: viewportLeft, top: viewportTop } = getViewportMetrics();
        const isPortrait = viewportHeight > viewportWidth;
        const initialTopInset = typeof window !== 'undefined'
            ? measureWindowTopOffset()
            : DEFAULT_WINDOW_TOP_OFFSET;
        const minWidth = normalizePercentageDimension(props.minWidth, DEFAULT_MIN_WIDTH);
        const minHeight = normalizePercentageDimension(props.minHeight, DEFAULT_MIN_HEIGHT);
        const requestedWidth = typeof props.defaultWidth === 'number'
            ? props.defaultWidth
            : (isPortrait ? 90 : 60);
        const requestedHeight = typeof props.defaultHeight === 'number'
            ? props.defaultHeight
            : 85;
        this.startX =
            props.initialX ??
            (isPortrait ? window.innerWidth * 0.05 : 60);
        this.startY = clampWindowTopPosition(props.initialY, initialTopInset);

        this.state = {
            cursorType: "cursor-default",
            guideOpen: false,
            width: Math.max(requestedWidth, minWidth),
            height: Math.max(requestedHeight, minHeight),
            closed: false,
            maximized: false,
            preMaximizeBounds: null,
            parentSize: {
                height: 100,
                width: 100
            },
            safeAreaTop: initialTopInset,
            snapped: null,
            lastSize: null,
            grabbed: false,
            minWidth,
            minHeight,
            resizing: null,
            position: {
                x: this.startX,
                y: this.startY,
            },
        };
        this.windowRef = React.createRef();
        this._usageTimeout = null;
        this._uiExperiments = process.env.NEXT_PUBLIC_UI_EXPERIMENTS === 'true';
        this._menuOpener = null;
        this._resizeSession = null;
        this._dragFrame = null;
        this._pendingDragUpdate = null;
        this._lastViewportMetrics = null;
        this._lastSnapBottomInset = null;
        this._lastSafeAreaBottom = null;
        this._positionSyncFrame = null;
        this._snapPreviewTimer = null;
        this._snapPreviewPending = null;
        this._snapPreviewActive = null;
        this._snapRegionsCache = null;
        this._livePosition = { x: this.startX, y: this.startY };
        this._isUnmounted = false;
        this._hasRestoredLayout = false;
    }

    isCompactViewport = () => {
        const { width, height } = getViewportMetrics();
        const coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
        return isCompactWindowViewport(width, height, coarse);
    }

    notifySizeChange = () => {
        if (this.isCompactViewport()) return;
        if (typeof this.props.onSizeChange === 'function') {
            const { width, height } = this.state;
            const targetId = this.id ?? this.props.id;
            this.props.onSizeChange(targetId, width, height);
        }
    }

    componentDidMount() {
        this._isUnmounted = false;
        this.id = this.props.id;
        this.setDefaultWindowDimenstion();
        this.restorePersistentLayout();

        logPageView(`/${this.id}`, 'Custom Title');

        // on window resize, resize boundary
        window.addEventListener('resize', this.resizeBoundries);
        window.visualViewport?.addEventListener?.('resize', this.resizeBoundries);
        window.visualViewport?.addEventListener?.('scroll', this.resizeBoundries);
        // Listen for context menu events to toggle inert background
        window.addEventListener('context-menu-open', this.setInertBackground);
        window.addEventListener('context-menu-close', this.removeInertBackground);
        const root = this.getWindowNode();
        root?.addEventListener('super-arrow', this.handleSuperArrow);
        root?.addEventListener('super-action', this.handleSuperAction);
        if (this._uiExperiments) {
            this.scheduleUsageCheck();
        }
        this.schedulePositionSync();
        if (this.props.isFocused) {
            this.focusWindow();
        }
    }

    componentDidUpdate(prevProps) {
        if (this.state.guideOpen && (this.props.inactive || this.props.minimized ||
            (prevProps.isFocused && !this.props.isFocused))) {
            this.dismissGuide();
        }
        if (!prevProps.isFocused && this.props.isFocused) {
            this.focusWindow();
        }

        if (prevProps.minWidth === this.props.minWidth && prevProps.minHeight === this.props.minHeight) {
            return;
        }

        const minWidth = normalizePercentageDimension(this.props.minWidth, DEFAULT_MIN_WIDTH);
        const minHeight = normalizePercentageDimension(this.props.minHeight, DEFAULT_MIN_HEIGHT);

        const minWidthChanged = this.state.minWidth !== minWidth;
        const minHeightChanged = this.state.minHeight !== minHeight;
        const widthNeedsUpdate = this.state.width < minWidth;
        const heightNeedsUpdate = this.state.height < minHeight;
        const lastSizeNeedsUpdate = this.state.lastSize
            ? (this.state.lastSize.width < minWidth || this.state.lastSize.height < minHeight)
            : false;
        const preBoundsNeedsUpdate = this.state.preMaximizeBounds
            ? (this.state.preMaximizeBounds.width < minWidth || this.state.preMaximizeBounds.height < minHeight)
            : false;

        if (!minWidthChanged && !minHeightChanged && !widthNeedsUpdate && !heightNeedsUpdate && !lastSizeNeedsUpdate && !preBoundsNeedsUpdate) {
            return;
        }

        this.setState((prevState) => {
            const updates = {};
            if (minWidthChanged) {
                updates.minWidth = minWidth;
            }
            if (minHeightChanged) {
                updates.minHeight = minHeight;
            }
            if (widthNeedsUpdate) {
                updates.width = Math.max(prevState.width, minWidth);
            }
            if (heightNeedsUpdate) {
                updates.height = Math.max(prevState.height, minHeight);
            }
            if (lastSizeNeedsUpdate && prevState.lastSize) {
                updates.lastSize = {
                    width: Math.max(prevState.lastSize.width, minWidth),
                    height: Math.max(prevState.lastSize.height, minHeight),
                };
            }
            if (preBoundsNeedsUpdate && prevState.preMaximizeBounds) {
                updates.preMaximizeBounds = {
                    ...prevState.preMaximizeBounds,
                    width: Math.max(prevState.preMaximizeBounds.width, minWidth),
                    height: Math.max(prevState.preMaximizeBounds.height, minHeight),
                };
            }
            return updates;
        }, () => {
            this.resizeBoundries();
            if (widthNeedsUpdate || heightNeedsUpdate) {
                this.notifySizeChange();
            }
        });
    }

    componentWillUnmount() {
        this._isUnmounted = true;
        this.hideSnapPreview();
        logPageView('/desktop', 'Custom Title');

        window.removeEventListener('resize', this.resizeBoundries);
        window.visualViewport?.removeEventListener?.('resize', this.resizeBoundries);
        window.visualViewport?.removeEventListener?.('scroll', this.resizeBoundries);
        window.removeEventListener('context-menu-open', this.setInertBackground);
        window.removeEventListener('context-menu-close', this.removeInertBackground);
        const root = this.getWindowNode();
        root?.removeEventListener('super-arrow', this.handleSuperArrow);
        root?.removeEventListener('super-action', this.handleSuperAction);
        if (this._usageTimeout) {
            clearTimeout(this._usageTimeout);
        }
        if (this._dragFrame) {
            cancelScheduledAnimationFrame(this._dragFrame);
            this._dragFrame = null;
        }
        if (this._positionSyncFrame) {
            cancelScheduledAnimationFrame(this._positionSyncFrame);
            this._positionSyncFrame = null;
        }
        if (this._snapPreviewTimer) {
            clearScheduledTimeout(this._snapPreviewTimer);
            this._snapPreviewTimer = null;
        }
        this._pendingDragUpdate = null;
        this.cancelResizeSession();
        this._resizeSession = null;
    }

    schedulePositionSync = () => {
        if (this._positionSyncFrame !== null) {
            cancelScheduledAnimationFrame(this._positionSyncFrame);
        }
        this._positionSyncFrame = scheduleAnimationFrame(() => {
            this._positionSyncFrame = null;
            if (this._isUnmounted) return;
            const node = this.getWindowNode();
            if (!node) return;
            const { x, y } = this.readStoredPosition(node);
            this.updateTransformVariables(node, x, y);
            this.updatePositionState(x, y);
        });
    }

    setDefaultWindowDimenstion = () => {
        const { width: viewportWidth, height: viewportHeight } = getViewportMetrics();
        const isMobile = viewportWidth < 640;
        const isPortrait = viewportHeight > viewportWidth;

        // Resolve responsive dimensions
        const resolveResponsive = (responsiveProp, defaultProp, fallbackMobile, fallbackDesktop) => {
            if (responsiveProp && typeof responsiveProp === 'object') {
                if (this.isCompactViewport() && typeof responsiveProp.desktop === 'number') return responsiveProp.desktop;
                if (isMobile && typeof responsiveProp.mobile === 'number') {
                    return responsiveProp.mobile;
                }
                if (!isMobile && typeof responsiveProp.desktop === 'number') {
                    return responsiveProp.desktop;
                }
            }
            if (typeof defaultProp === 'number') {
                return defaultProp;
            }
            return isMobile ? fallbackMobile : fallbackDesktop;
        };

        const resolvedWidth = resolveResponsive(
            this.props.responsiveWidth,
            this.props.defaultWidth,
            isPortrait ? 90 : 95,  // mobile fallback
            60                      // desktop fallback
        );
        const resolvedHeight = resolveResponsive(
            this.props.responsiveHeight,
            this.props.defaultHeight,
            isPortrait ? 85 : 80,  // mobile fallback
            85                      // desktop fallback
        );

        // A percent alone can leave less than half a board on small screens.
        // These are first-open preferences. Stored layouts are restored next,
        // and the normal drag and resize limits continue to apply.
        const preferredWidth = this.props.responsiveWidth?.preferredPixels;
        const preferredHeight = this.props.responsiveHeight?.preferredPixels;
        const fit = !this.isCompactViewport() && viewportWidth > 0 && viewportHeight > 0;
        const width = fit && preferredWidth > 0
            ? Math.max(this.state.minWidth, resolvedWidth, Math.min(88, percentOf(preferredWidth, viewportWidth)))
            : Math.max(resolvedWidth, this.state.minWidth);
        let height = Math.max(resolvedHeight, this.state.minHeight);
        if (fit && preferredHeight > 0) {
            const available = viewportHeight - measureWindowTopOffset()
                - measureSnapBottomInset() - Math.max(0, measureSafeAreaInset('bottom'));
            height = Math.max(this.state.minHeight, Math.min(
                percentOf(available, viewportHeight),
                Math.max(height, percentOf(preferredHeight, viewportHeight)),
            ));
        }

        if (isMobile || isPortrait) {
            this.startX = window.innerWidth * 0.05;
        }

        this.setState(
            { height, width, preMaximizeBounds: null },
            () => {
                this.resizeBoundries();
                this.notifySizeChange();
            }
        );
    }

    resizeBoundries = (event) => {
        const hasWindow = typeof window !== 'undefined';
        const { width: viewportWidth, height: viewportHeight, left: viewportLeft, top: viewportTop } = getViewportMetrics();
        const topInset = hasWindow
            ? measureWindowTopOffset()
            : DEFAULT_WINDOW_TOP_OFFSET;
        const windowHeightPx = viewportHeight * (this.state.height / 100.0);
        const windowWidthPx = viewportWidth * (this.state.width / 100.0);
        const safeAreaBottom = Math.max(0, measureSafeAreaInset('bottom'));
        const snapBottomInset = measureSnapBottomInset();
        const availableVertical = Math.max(viewportHeight - topInset - snapBottomInset - safeAreaBottom, 0);
        const availableHorizontal = Math.max(viewportWidth - windowWidthPx, 0);
        const maxTop = Math.max(availableVertical - windowHeightPx, 0);

        this._lastViewportMetrics = {
            width: viewportWidth,
            height: viewportHeight,
            left: viewportLeft,
            top: viewportTop,
        };
        this._lastSnapBottomInset = snapBottomInset;
        this._lastSafeAreaBottom = safeAreaBottom;

        const compact = this.isCompactViewport();
        const fitted = {};
        if (event?.type === 'resize' && !compact && viewportWidth && viewportHeight) {
            const width = Math.min(this.state.width, 100);
            const height = this.state.maximized ? percentOf(availableVertical, viewportHeight) : Math.min(this.state.height, percentOf(availableVertical, viewportHeight));
            const position = clampWindowPositionWithinViewport(this.state.position,
                { width: viewportWidth * width / 100, height: viewportHeight * height / 100 },
                { viewportWidth, viewportHeight, viewportLeft, viewportTop, topOffset: topInset, snapBottomInset, bottomInset: safeAreaBottom });
            if (position) { fitted.position = position; this.updateTransformVariables(this.getWindowNode(), position.x, position.y); }
            fitted.width = width;
            fitted.height = height;
        }
        this.setState({
            ...fitted,
            compact,
            compactBounds: compactWindowBounds({ width: viewportWidth, height: viewportHeight, left: viewportLeft, top: viewportTop }, topInset, snapBottomInset + safeAreaBottom, { left: measureSafeAreaInset('left'), right: measureSafeAreaInset('right') }),
            availableHeight: availableVertical,
            parentSize: {
                height: maxTop,
                width: availableHorizontal,
            },
            safeAreaTop: topInset,
            viewportOffset: { left: viewportLeft, top: viewportTop },

        }, () => {
            if (fitted.position) {
                this.props.onPositionChange?.(this.id ?? this.props.id, fitted.position.x, fitted.position.y);
            }
            if (this._uiExperiments) {
                this.scheduleUsageCheck();
            }
        });
    }

    computeContentUsage = () => {
        const root = this.getWindowNode();
        if (!root) return 100;
        const container = root.querySelector('.windowMainScreen');
        if (!container) return 100;
        const inner = container.firstElementChild || container;
        const innerRect = inner.getBoundingClientRect();
        const containerRect = container.getBoundingClientRect();
        const area = containerRect.width * containerRect.height;
        if (area === 0) return 100;
        return (innerRect.width * innerRect.height) / area * 100;
    }

    scheduleUsageCheck = () => {
        if (this._usageTimeout) {
            clearTimeout(this._usageTimeout);
        }
        this._usageTimeout = setTimeout(() => {
            const usage = this.computeContentUsage();
            if (usage < 65) {
                this.optimizeWindow();
            }
        }, 200);
    }

    optimizeWindow = () => {
        const root = this.getWindowNode();
        if (!root) return;
        const container = root.querySelector('.windowMainScreen');
        if (!container) return;

        container.style.padding = '0px';

        const shrink = () => {
            const usage = this.computeContentUsage();
            if (usage >= 80) return;
            this.setState(prev => ({
                width: Math.max(prev.width - 1, prev.minWidth),
                height: Math.max(prev.height - 1, prev.minHeight),
                preMaximizeBounds: null,
            }), () => {
                this.notifySizeChange();
                if (this.computeContentUsage() < 80) {
                    setTimeout(shrink, 50);
                }
            });
        };
        shrink();
    }

    getOverlayRoot = () => {
        if (this.props.overlayRoot) {
            if (typeof this.props.overlayRoot === 'string') {
                return document.getElementById(this.props.overlayRoot);
            }
            return this.props.overlayRoot;
        }
        return document.getElementById('__next');
    }

    getWindowNode = () => {
        if (this.windowRef.current) {
            return this.windowRef.current;
        }
        if (this.id) {
            return document.getElementById(this.id);
        }
        return null;
    }

    readStoredPosition = (node) => {
        let x = null;
        let y = null;
        if (node) {
            const style = node.style;
            if (style && typeof style.getPropertyValue === 'function') {
                const storedX = parsePxValue(style.getPropertyValue('--window-transform-x'));
                const storedY = parsePxValue(style.getPropertyValue('--window-transform-y'));
                if (storedX !== null) {
                    x = storedX;
                }
                if (storedY !== null) {
                    y = storedY;
                }
            }
            if ((x === null || y === null) && typeof node.style?.transform === 'string') {
                const match = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec(node.style.transform);
                if (match) {
                    const parsedX = parseFloat(match[1]);
                    const parsedY = parseFloat(match[2]);
                    if (x === null && Number.isFinite(parsedX)) {
                        x = parsedX;
                    }
                    if (y === null && Number.isFinite(parsedY)) {
                        y = parsedY;
                    }
                }
            }
            if ((x === null || y === null) && typeof node.getBoundingClientRect === 'function') {
                const rect = node.getBoundingClientRect();
                if (rect) {
                    if (x === null && Number.isFinite(rect.left)) {
                        x = rect.left;
                    }
                    if (y === null && Number.isFinite(rect.top)) {
                        y = rect.top;
                    }
                }
            }
        }

        if (x === null || y === null) {
            const position = this.state?.position;
            if (x === null && position && Number.isFinite(position.x)) {
                x = position.x;
            }
            if (y === null && position && Number.isFinite(position.y)) {
                y = position.y;
            }
        }

        if (x === null || !Number.isFinite(x)) {
            x = typeof this.startX === 'number' ? this.startX : 0;
        }
        if (y === null || !Number.isFinite(y)) {
            y = typeof this.startY === 'number' ? this.startY : 0;
        }

        return { x, y };
    }

    getLayoutStorageKey = () => {
        const id = this.id ?? this.props.id;
        if (!id) return null;
        return `window-layout:${id}`;
    }

    readPersistentLayout = () => {
        if (typeof window === 'undefined') return null;
        const key = this.getLayoutStorageKey();
        if (!key) return null;
        try {
            const raw = window.localStorage.getItem(key);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== 'object') return null;
            const { width, height, position, maximized, snapped, lastSize, preMaximizeBounds } = parsed;
            const normalizedWidth = normalizePercentageDimension(width, null);
            const normalizedHeight = normalizePercentageDimension(height, null);
            const normalizedPosition = position && typeof position === 'object' ? {
                x: Number.isFinite(position.x) ? position.x : null,
                y: Number.isFinite(position.y) ? position.y : null,
            } : null;
            if (
                normalizedWidth === null
                || normalizedHeight === null
                || !normalizedPosition
                || normalizedPosition.x === null
                || normalizedPosition.y === null
            ) {
                return null;
            }
            const normalizedLastSize = lastSize && typeof lastSize === 'object' ? {
                width: normalizePercentageDimension(lastSize.width, null),
                height: normalizePercentageDimension(lastSize.height, null),
            } : null;
            const normalizedPreBounds = preMaximizeBounds && typeof preMaximizeBounds === 'object' ? {
                width: normalizePercentageDimension(preMaximizeBounds.width, null),
                height: normalizePercentageDimension(preMaximizeBounds.height, null),
                x: Number.isFinite(preMaximizeBounds.x) ? preMaximizeBounds.x : null,
                y: Number.isFinite(preMaximizeBounds.y) ? preMaximizeBounds.y : null,
            } : null;
            return {
                width: normalizedWidth,
                height: normalizedHeight,
                position: normalizedPosition,
                maximized: Boolean(maximized),
                snapped: typeof snapped === 'string' ? snapped : null,
                lastSize: normalizedLastSize,
                preMaximizeBounds: normalizedPreBounds,
            };
        } catch (error) {
            return null;
        }
    }

    persistLayout = () => {
        if (typeof window === 'undefined' || this.isCompactViewport()) return;
        const key = this.getLayoutStorageKey();
        if (!key) return;
        const node = this.getWindowNode();
        const position = this.readStoredPosition(node);
        const layout = {
            width: Math.max(this.state.width, this.state.minWidth),
            height: Math.max(this.state.height, this.state.minHeight),
            position: {
                x: position.x,
                y: position.y,
            },
            maximized: Boolean(this.state.maximized),
            snapped: this.state.snapped || null,
            lastSize: this.state.lastSize || null,
            preMaximizeBounds: this.state.preMaximizeBounds || null,
        };
        try {
            window.localStorage.setItem(key, JSON.stringify(layout));
        } catch (error) {
            // ignore storage write errors
        }
    }

    restorePersistentLayout = () => {
        if (this._hasRestoredLayout) return;
        const stored = this.readPersistentLayout();
        if (!stored) return;
        this._hasRestoredLayout = true;

        const {
            width,
            height,
            position,
            maximized,
            snapped,
            lastSize,
            preMaximizeBounds,
        } = stored;

        const { width: viewportWidth, height: viewportHeight, left: viewportLeft, top: viewportTop } = getViewportMetrics();
        const topInset = measureWindowTopOffset();
        const snapBottomInset = measureSnapBottomInset();
        const safeAreaBottom = Math.max(0, measureSafeAreaInset('bottom'));
        const normalizedWidth = Math.max(width, this.state.minWidth);
        const normalizedHeight = Math.max(height, this.state.minHeight);
        const size = {
            width: (viewportWidth * normalizedWidth) / 100,
            height: (viewportHeight * normalizedHeight) / 100,
        };
        const clampedPosition = this.isCompactViewport() ? position : clampWindowPositionWithinViewport(
            { x: position.x, y: position.y },
            size,
            {
                viewportWidth,
                viewportHeight,
                viewportLeft,
                viewportTop,
                topOffset: topInset,
                bottomInset: safeAreaBottom,
                snapBottomInset,
            },
        ) || { x: position.x, y: position.y };

        const node = this.getWindowNode();
        const applyPosition = (x, y) => {
            if (!node) return;
            this.updateTransformVariables(node, x, y);
        };

        if (maximized) {
            const baseBounds = preMaximizeBounds && typeof preMaximizeBounds.width === 'number'
                && typeof preMaximizeBounds.height === 'number'
                ? preMaximizeBounds
                : { width: normalizedWidth, height: normalizedHeight, x: clampedPosition.x, y: clampedPosition.y };
            this.setState({
                width: Math.max(baseBounds.width, this.state.minWidth),
                height: Math.max(baseBounds.height, this.state.minHeight),
                preMaximizeBounds: baseBounds,
                maximized: false,
                snapped: null,
                position: { x: baseBounds.x ?? clampedPosition.x, y: baseBounds.y ?? clampedPosition.y },
            }, () => {
                applyPosition(baseBounds.x ?? clampedPosition.x, baseBounds.y ?? clampedPosition.y);
                this.maximizeWindow();
                this.persistLayout();
            });
            return;
        }

        if (snapped) {
            const fallbackSize = lastSize && typeof lastSize.width === 'number' && typeof lastSize.height === 'number'
                ? lastSize
                : { width: normalizedWidth, height: normalizedHeight };
            this.setState({
                width: Math.max(fallbackSize.width, this.state.minWidth),
                height: Math.max(fallbackSize.height, this.state.minHeight),
                lastSize: fallbackSize,
                maximized: false,
                snapped: null,
                position: { x: clampedPosition.x, y: clampedPosition.y },
            }, () => {
                applyPosition(clampedPosition.x, clampedPosition.y);
                this.snapWindow(snapped);
                this.persistLayout();
            });
            return;
        }

        this.setState({
            width: normalizedWidth,
            height: normalizedHeight,
            maximized: false,
            snapped: null,
            position: { x: clampedPosition.x, y: clampedPosition.y },
        }, () => {
            applyPosition(clampedPosition.x, clampedPosition.y);
            this.resizeBoundries();
            this.notifySizeChange();
        });
    }

    resolveDragNode = (dragData) => {
        if (dragData && dragData.node) {
            return dragData.node;
        }
        return this.getWindowNode();
    }

    resolveDragCoordinates = (dragData, node) => {
        let x = typeof dragData?.x === 'number' && Number.isFinite(dragData.x) ? dragData.x : null;
        let y = typeof dragData?.y === 'number' && Number.isFinite(dragData.y) ? dragData.y : null;

        if (x === null || y === null) {
            const position = this.state?.position;
            if (position && typeof position.x === 'number' && Number.isFinite(position.x) && x === null) {
                x = position.x;
            }
            if (position && typeof position.y === 'number' && Number.isFinite(position.y) && y === null) {
                y = position.y;
            }
        }

        if (x !== null && y !== null) {
            return { x, y };
        }

        if (node) {
            const style = node.style;
            if (style && typeof style.getPropertyValue === 'function') {
                const storedX = parsePxValue(style.getPropertyValue('--window-transform-x'));
                const storedY = parsePxValue(style.getPropertyValue('--window-transform-y'));
                if (storedX !== null) {
                    x = storedX;
                }
                if (storedY !== null) {
                    y = storedY;
                }
            }
            const transform = node.style?.transform;
            if ((x === null || y === null) && typeof transform === 'string' && transform.includes('translate')) {
                const match = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec(transform);
                if (match) {
                    const parsedX = parseFloat(match[1]);
                    const parsedY = parseFloat(match[2]);
                    if (x === null && Number.isFinite(parsedX)) {
                        x = parsedX;
                    }
                    if (y === null && Number.isFinite(parsedY)) {
                        y = parsedY;
                    }
                }
            }
        }

        return {
            x: Number.isFinite(x) ? x : 0,
            y: Number.isFinite(y) ? y : 0,
        };
    }

    readNodeRect = (node) => {
        if (!node || typeof node.getBoundingClientRect !== 'function') return null;
        const rect = node.getBoundingClientRect();
        return {
            left: rect.left,
            top: rect.top,
            right: rect.right,
            bottom: rect.bottom,
            width: rect.width,
            height: rect.height,
        };
    }

    getCachedViewportMetrics = () => {
        if (this._lastViewportMetrics) {
            return this._lastViewportMetrics;
        }
        const metrics = getViewportMetrics();
        this._lastViewportMetrics = metrics;
        return metrics;
    }

    getCachedSnapBottomInset = () => {
        if (typeof this._lastSnapBottomInset === 'number') {
            return this._lastSnapBottomInset;
        }
        const measured = measureSnapBottomInset();
        this._lastSnapBottomInset = measured;
        return measured;
    }

    getCachedSafeAreaBottom = () => {
        if (typeof this._lastSafeAreaBottom === 'number') {
            return this._lastSafeAreaBottom;
        }
        const measured = Math.max(0, measureSafeAreaInset('bottom'));
        this._lastSafeAreaBottom = measured;
        return measured;
    }

    getCachedSnapRegions = () => {
        const { width: viewportWidth, height: viewportHeight, left: viewportLeft, top: viewportTop } = this.getCachedViewportMetrics();
        const topInset = this.state.safeAreaTop ?? DEFAULT_WINDOW_TOP_OFFSET;
        const snapBottomInset = this.getCachedSnapBottomInset();
        const safeAreaBottom = this.getCachedSafeAreaBottom();
        const key = [
            viewportWidth,
            viewportHeight,
            viewportLeft,
            viewportTop,
            topInset,
            snapBottomInset,
            safeAreaBottom,
        ].join('|');

        if (this._snapRegionsCache && this._snapRegionsCache.key === key) {
            return this._snapRegionsCache.regions;
        }

        const regions = computeSnapRegions(
            {
                width: viewportWidth,
                height: viewportHeight,
                left: viewportLeft,
                top: viewportTop,
            },
            {
                topInset,
                snapBottomInset,
                safeAreaBottom,
            },
        );

        this._snapRegionsCache = { key, regions };
        return regions;
    }

    getCurrentBounds = () => {
        const node = this.getWindowNode();
        const position = this.readStoredPosition(node);

        return {
            width: Math.max(this.state.width, this.state.minWidth),
            height: Math.max(this.state.height, this.state.minHeight),
            x: position.x,
            y: position.y,
        };
    }

    setTransformMotionPreset = (node, preset) => {
        if (!node) return;
        const durationVars = {
            maximize: '--window-motion-duration-maximize',
            restore: '--window-motion-duration-restore',
            snap: '--window-motion-duration-snap',
        };
        const easingVars = {
            maximize: '--window-motion-ease-maximize',
            restore: '--window-motion-ease-restore',
            snap: '--window-motion-ease-snap',
        };
        const duration = durationVars[preset] || durationVars.restore;
        const easing = easingVars[preset] || easingVars.restore;
        node.style.setProperty('--window-motion-transform-duration', `var(${duration})`);
        node.style.setProperty('--window-motion-transform-easing', `var(${easing})`);
    }

    activateOverlay = () => {
        const root = this.getOverlayRoot();
        if (root) {
            root.setAttribute('inert', '');
        }
        this._menuOpener = document.activeElement;
    }

    deactivateOverlay = () => {
        const root = this.getOverlayRoot();
        if (root) {
            root.removeAttribute('inert');
        }
        if (this._menuOpener && typeof this._menuOpener.focus === 'function') {
            this._menuOpener.focus();
        }
        this._menuOpener = null;
    }

    changeCursorToMove = () => {
        this.focusWindow();
        if (this.state.maximized) {
            this.restoreWindow();
        }
        if (this.state.snapped) {
            this.unsnapWindow();
        }
        this.setState({ cursorType: "cursor-move", grabbed: true })
    }

    changeCursorToDefault = () => {
        this.setState({ cursorType: "cursor-default", grabbed: false })
    }

    getSnapGrid = () => {
        const fallback = [8, 8];
        if (!Array.isArray(this.props.snapGrid)) {
            return fallback;
        }

        const [gridX, gridY] = this.props.snapGrid;
        const normalize = (size, fallbackSize) => {
            if (typeof size !== 'number') return fallbackSize;
            if (!Number.isFinite(size)) return fallbackSize;
            if (size <= 0) return fallbackSize;
            return size;
        };

        const normalizedX = normalize(gridX, fallback[0]);
        const normalizedY = normalize(gridY, fallback[1]);
        return [normalizedX, normalizedY];
    }

    snapToGrid = (value, axis = 'x') => {
        if (!this.props.snapEnabled) return value;
        const [gridX, gridY] = this.getSnapGrid();
        const size = axis === 'y' ? gridY : gridX;
        if (!size) return value;
        return Math.round(value / size) * size;
    }

    setWinowsPosition = (positionOverride = null) => {
        const node = this.getWindowNode();
        if (!node) return;
        const position = this.readStoredPosition(node);
        const overrideX = positionOverride && Number.isFinite(positionOverride.x) ? positionOverride.x : null;
        const overrideY = positionOverride && Number.isFinite(positionOverride.y) ? positionOverride.y : null;
        const baseX = overrideX ?? position.x;
        const basePositionY = overrideY ?? position.y;
        const topInset = this.state.safeAreaTop ?? DEFAULT_WINDOW_TOP_OFFSET;
        const viewportLeft = this.state.viewportOffset?.left ?? 0;
        const viewportTop = this.state.viewportOffset?.top ?? 0;
        const relativeX = baseX - viewportLeft;
        const snappedRelativeX = this.snapToGrid(relativeX, 'x');
        const minX = viewportLeft;
        const maxX = viewportLeft + this.state.parentSize.width;
        const absoluteX = Math.min(Math.max(snappedRelativeX + viewportLeft, minX), maxX);
        const relativeY = basePositionY - (viewportTop + topInset);
        const snappedRelativeY = this.snapToGrid(relativeY, 'y');
        const minY = viewportTop + topInset;
        const maxY = minY + this.state.parentSize.height;
        const snappedBaseY = snappedRelativeY + minY;
        const absoluteY = Math.min(Math.max(clampWindowTopPosition(snappedBaseY, minY), minY), maxY);
        const roundedX = Number(absoluteX.toFixed(1));
        const roundedY = Number(absoluteY.toFixed(1));
        this.updateTransformVariables(node, roundedX, roundedY);
        this.updatePositionState(roundedX, roundedY);

        if (this.props.onPositionChange) {
            const targetId = this.id ?? this.props.id;
            this.props.onPositionChange(targetId, roundedX, roundedY);
        }

        this.notifySizeChange();
    }

    unsnapWindow = () => {
        if (!this.state.snapped) return;
        const node = this.getWindowNode();
        if (node) {
            this.setTransformMotionPreset(node, 'snap');
            const x = node.style.getPropertyValue('--window-transform-x');
            const y = node.style.getPropertyValue('--window-transform-y');
            if (x && y) {
                node.style.transform = `translate(${x},${y})`;
                const parsedX = parsePxValue(x);
                const parsedY = parsePxValue(y);
                if (parsedX !== null && parsedY !== null) {
                    this.updatePositionState(parsedX, parsedY);
                }
            }
        }
        if (this.state.lastSize) {
            const lastWidth = Math.max(this.state.lastSize.width, this.state.minWidth);
            const lastHeight = Math.max(this.state.lastSize.height, this.state.minHeight);
            this.setState({
                width: lastWidth,
                height: lastHeight,
                snapped: null,
                preMaximizeBounds: null,
            }, () => {
                this.resizeBoundries();
                this.notifySizeChange();
                this.persistLayout();
            });
        } else {
            this.setState({ snapped: null, preMaximizeBounds: null }, () => {
                this.resizeBoundries();
                this.notifySizeChange();
                this.persistLayout();
            });
        }
    }

    snapWindow = (position) => {
        this.setWinowsPosition();
        this.focusWindow();
        const { width: viewportWidth, height: viewportHeight, left: viewportLeft, top: viewportTop } = this.getCachedViewportMetrics();
        const topInset = this.state.safeAreaTop ?? DEFAULT_WINDOW_TOP_OFFSET;
        if (!viewportWidth || !viewportHeight) return;
        const snapBottomInset = this.getCachedSnapBottomInset();
        const safeAreaBottom = this.getCachedSafeAreaBottom();
        const regions = computeSnapRegions(
            {
                width: viewportWidth,
                height: viewportHeight,
                left: viewportLeft,
                top: viewportTop,
            },
            {
                topInset,
                snapBottomInset,
                safeAreaBottom,
            },
        );
        const region = regions[position];
        if (!region) return;
        const previousWidth = Math.max(this.state.width, this.state.minWidth);
        const previousHeight = Math.max(this.state.height, this.state.minHeight);
        const node = this.getWindowNode();
        const clampedPosition = clampWindowPositionWithinViewport(
            { x: region.left, y: region.top },
            { width: region.width, height: region.height },
            {
                viewportWidth,
                viewportHeight,
                viewportLeft,
                viewportTop,
                topOffset: topInset,
                bottomInset: safeAreaBottom,
                snapBottomInset,
            },
        ) || { x: region.left, y: region.top };

        let translateX = clampedPosition.x;
        let translateY = clampedPosition.y;
        let containerWidth = viewportWidth;
        let containerHeight = viewportHeight;
        let parentRect = null;

        if (node) {
            const offsetParent = node.offsetParent;
            if (offsetParent && typeof offsetParent.getBoundingClientRect === 'function') {
                parentRect = offsetParent.getBoundingClientRect();
            }
        }

        const parentLeft = parentRect && Number.isFinite(parentRect.left) ? parentRect.left : 0;
        const parentTop = parentRect && Number.isFinite(parentRect.top) ? parentRect.top : 0;
        const parentWidth = parentRect && Number.isFinite(parentRect.width) && parentRect.width > 0
            ? parentRect.width
            : null;
        const parentHeight = parentRect && Number.isFinite(parentRect.height) && parentRect.height > 0
            ? parentRect.height
            : null;

        translateX -= parentLeft;
        translateY -= parentTop;

        if (parentWidth) {
            containerWidth = parentWidth;
        }
        if (parentHeight) {
            containerHeight = parentHeight;
        }

        const minTranslateX = viewportLeft - parentLeft;
        const maxTranslateX = minTranslateX + Math.max(viewportWidth - region.width, 0);
        const minTranslateY = viewportTop + topInset - parentTop;
        const availableVertical = Math.max(viewportHeight - topInset - snapBottomInset - safeAreaBottom, 0);
        const maxTranslateY = minTranslateY + Math.max(availableVertical - region.height, 0);

        translateX = clamp(translateX, minTranslateX, maxTranslateX);
        translateY = clamp(translateY, minTranslateY, maxTranslateY);

        if (node) {
            this.setTransformMotionPreset(node, 'snap');
            node.style.transform = `translate(${translateX}px, ${translateY}px)`;
            this.updateTransformVariables(node, translateX, translateY);
            this.updatePositionState(translateX, translateY);
        }

        const widthBase = containerWidth || viewportWidth || region.width || 1;
        const heightBase = containerHeight || viewportHeight || region.height || 1;
        const snappedWidthPercent = Math.max(percentOf(region.width, widthBase), this.state.minWidth);
        const snappedHeightPercent = Math.max(percentOf(region.height, heightBase), this.state.minHeight);
        this.setState({
            snapped: position,
            lastSize: { width: previousWidth, height: previousHeight },
            width: snappedWidthPercent,
            height: snappedHeightPercent,
            preMaximizeBounds: null,
        }, () => {
            this.resizeBoundries();
            this.notifySizeChange();
            this.persistLayout();
        });
    }

    setInertBackground = () => {
        const root = this.getWindowNode();
        if (root) {
            root.setAttribute('inert', '');
        }
    }

    removeInertBackground = () => {
        const root = this.getWindowNode();
        if (root) {
            root.removeAttribute('inert');
        }
    }

    clearSnapPreviewTimer = () => {
        if (this._snapPreviewTimer) {
            clearScheduledTimeout(this._snapPreviewTimer);
            this._snapPreviewTimer = null;
        }
    }

    showSnapPreview = (candidate) => {
        if (!candidate) return;
        const label = getSnapLabel(candidate.position);
        const overlay = this.context || {};
        if (typeof overlay.showPreview === 'function') {
            overlay.showPreview({
                rect: candidate.previewRect,
                label,
                ownerWindowId: this.id,
                position: candidate.position,
            });
        }
        this._snapPreviewActive = candidate;
        const node = this.getWindowNode();
        if (node) {
            node.classList.add(styles.windowFrameSnapReady);
        }
    }

    hideSnapPreview = () => {
        const overlay = this.context || {};
        if (typeof overlay.hidePreview === 'function') {
            overlay.hidePreview(this.id);
        }
        this._snapPreviewActive = null;
        this._snapPreviewPending = null;
        this.clearSnapPreviewTimer();
        const node = this.getWindowNode();
        if (node) {
            node.classList.remove(styles.windowFrameSnapReady);
        }
    }

    resolvePointerPosition = (event, dragData, node) => {
        const pointerEvent = event || dragData?.event;
        if (pointerEvent) {
            if (typeof pointerEvent.clientX === 'number' && typeof pointerEvent.clientY === 'number') {
                return { x: pointerEvent.clientX, y: pointerEvent.clientY };
            }
            const touches = pointerEvent.touches || pointerEvent.changedTouches;
            if (touches && touches.length) {
                const touch = touches[0];
                if (touch && typeof touch.clientX === 'number' && typeof touch.clientY === 'number') {
                    return { x: touch.clientX, y: touch.clientY };
                }
            }
        }
        if (dragData && typeof dragData.clientX === 'number' && typeof dragData.clientY === 'number') {
            return { x: dragData.clientX, y: dragData.clientY };
        }
        if (node && typeof node.getBoundingClientRect === 'function') {
            const rect = node.getBoundingClientRect();
            if (rect) {
                return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
            }
        }
        return null;
    }

    resolveRectSnapCandidate = (rect, thresholdX, thresholdY) => {
        if (!rect) return null;
        const { width: viewportWidth, height: viewportHeight, left: viewportLeft, top: viewportTop } = this.getCachedViewportMetrics();
        if (!viewportWidth || !viewportHeight) return null;

        const regions = this.getCachedSnapRegions();
        const topInset = this.state.safeAreaTop ?? DEFAULT_WINDOW_TOP_OFFSET;
        const snapBottomInset = this.getCachedSnapBottomInset();
        const safeAreaBottom = this.getCachedSafeAreaBottom();

        const topEdge = viewportTop + topInset;
        const bottomEdge = viewportTop + viewportHeight - snapBottomInset - safeAreaBottom;
        const leftEdge = viewportLeft;
        const rightEdge = viewportLeft + viewportWidth;

        const nearTop = rect.top <= topEdge + thresholdY;
        const nearBottom = rect.bottom >= bottomEdge - thresholdY;
        const nearLeft = rect.left <= leftEdge + thresholdX;
        const nearRight = rect.right >= rightEdge - thresholdX;

        if (nearTop && nearLeft && regions['top-left'].width > 0 && regions['top-left'].height > 0) {
            return { position: 'top-left', previewRect: regions['top-left'] };
        }
        if (nearTop && nearRight && regions['top-right'].width > 0 && regions['top-right'].height > 0) {
            return { position: 'top-right', previewRect: regions['top-right'] };
        }
        if (nearBottom && nearLeft && regions['bottom-left'].width > 0 && regions['bottom-left'].height > 0) {
            return { position: 'bottom-left', previewRect: regions['bottom-left'] };
        }
        if (nearBottom && nearRight && regions['bottom-right'].width > 0 && regions['bottom-right'].height > 0) {
            return { position: 'bottom-right', previewRect: regions['bottom-right'] };
        }
        if (nearTop && regions.top.height > 0) {
            return { position: 'top', previewRect: regions.top };
        }
        if (nearLeft && regions.left.width > 0) {
            return { position: 'left', previewRect: regions.left };
        }
        if (nearRight && regions.right.width > 0) {
            return { position: 'right', previewRect: regions.right };
        }

        return null;
    }

    resolveSnapCandidateForPointer = (pointer, thresholdX, thresholdY, previousCandidate, hysteresisPadding) => {
        const { width: viewportWidth, height: viewportHeight, left: viewportLeft, top: viewportTop } = this.getCachedViewportMetrics();
        if (!viewportWidth || !viewportHeight || !pointer) return null;
        const topInset = this.state.safeAreaTop ?? DEFAULT_WINDOW_TOP_OFFSET;
        const snapBottomInset = this.getCachedSnapBottomInset();
        const safeAreaBottom = this.getCachedSafeAreaBottom();
        return resolvePointerSnapCandidate({
            viewport: {
                width: viewportWidth,
                height: viewportHeight,
                left: viewportLeft,
                top: viewportTop,
            },
            insets: {
                topInset,
                snapBottomInset,
                safeAreaBottom,
            },
            pointer,
            thresholds: { x: thresholdX, y: thresholdY },
            previousCandidate,
            hysteresisPadding,
        });
    }

    updateSnapPreview = (pointer, rectFallback) => {
        if (this._isUnmounted) return;
        const { width: viewportWidth, height: viewportHeight } = this.getCachedViewportMetrics();
        if (!viewportWidth || !viewportHeight) return;
        const horizontalThreshold = computeEdgeThreshold(viewportWidth);
        const verticalThreshold = computeEdgeThreshold(viewportHeight);

        let resolvedCandidate = null;
        if (pointer) {
            const previousCandidate = this._snapPreviewActive || this._snapPreviewPending;
            resolvedCandidate = this.resolveSnapCandidateForPointer(
                pointer,
                horizontalThreshold,
                verticalThreshold,
                previousCandidate,
                SNAP_HYSTERESIS_PX,
            );
        } else if (rectFallback) {
            resolvedCandidate = this.resolveRectSnapCandidate(rectFallback, horizontalThreshold, verticalThreshold);
        }

        if (!resolvedCandidate) {
            if (this._snapPreviewActive || this._snapPreviewPending) {
                this.hideSnapPreview();
            }
            return;
        }

        const activePosition = this._snapPreviewActive?.position;
        if (activePosition === resolvedCandidate.position) {
            this.showSnapPreview(resolvedCandidate);
            return;
        }

        const pendingPosition = this._snapPreviewPending?.position;
        this._snapPreviewPending = resolvedCandidate;
        if (pendingPosition !== resolvedCandidate.position) {
            this.clearSnapPreviewTimer();
            this._snapPreviewTimer = scheduleTimeout(() => {
                if (this._snapPreviewPending?.position === resolvedCandidate.position) {
                    this.showSnapPreview(resolvedCandidate);
                }
            }, SNAP_DWELL_MS);
        }
    }

    updatePositionState = (x, y) => {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        this._livePosition = { x, y };
        this.setState((prevState) => {
            const prevPosition = prevState.position;
            if (prevPosition && prevPosition.x === x && prevPosition.y === y) {
                return null;
            }
            return {
                position: {
                    x,
                    y,
                },
            };
        });
    }

    updateTransformVariables = (node, x, y) => {
        if (!node) return;
        node.style.transform = `translate(${x}px, ${y}px)`;
        node.style.setProperty('--window-transform-x', `${x}px`);
        node.style.setProperty('--window-transform-y', `${y}px`);
    }

    setLivePosition = (x, y) => {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        this._livePosition = { x, y };
    }

    scheduleDragUpdate = (event, dragData) => {
        if (this._isUnmounted) return;
        const node = this.resolveDragNode(dragData);
        if (!node) {
            this._pendingDragUpdate = null;
            return;
        }

        const coordinates = this.resolveDragCoordinates(dragData, node);
        const resisted = this.getResistedPosition(coordinates);
        const pointer = this.resolvePointerPosition(event, dragData, node);
        this._pendingDragUpdate = {
            node,
            x: resisted.x,
            y: resisted.y,
            pointer,
        };

        if (this._dragFrame !== null) {
            return;
        }

        this._dragFrame = scheduleAnimationFrame(() => {
            this._dragFrame = null;
            const pending = this._pendingDragUpdate;
            this._pendingDragUpdate = null;
            if (!pending || !pending.node || this._isUnmounted) {
                return;
            }
            this.updateTransformVariables(pending.node, pending.x, pending.y);
            this.setLivePosition(pending.x, pending.y);
            const rectFallback = pending.pointer ? null : this.readNodeRect(pending.node);
            this.updateSnapPreview(pending.pointer, rectFallback);
        });
    }

    flushPendingDragUpdate = () => {
        if (this._dragFrame !== null) {
            cancelScheduledAnimationFrame(this._dragFrame);
            this._dragFrame = null;
        }
        const pending = this._pendingDragUpdate;
        this._pendingDragUpdate = null;
        if (!pending || !pending.node || this._isUnmounted) {
            return;
        }
        this.updateTransformVariables(pending.node, pending.x, pending.y);
        this.setLivePosition(pending.x, pending.y);
    }

    getResistedPosition = (data) => {
        if (!data) return { x: 0, y: 0 };
        const threshold = 30;
        const resistance = 0.35; // how much to slow near edges
        let { x, y } = data;
        const viewportLeft = this.state.viewportOffset?.left ?? 0;
        const viewportTop = this.state.viewportOffset?.top ?? 0;
        const topBound = viewportTop + (this.state.safeAreaTop ?? 0);
        const maxX = viewportLeft + this.state.parentSize.width;
        const maxY = topBound + this.state.parentSize.height;

        const resist = (pos, min, max) => {
            if (max <= min) return min;
            if (pos < min) return min;
            if (pos < min + threshold) return min + (pos - min) * resistance;
            if (pos > max) return max;
            if (pos > max - threshold) return max - (max - pos) * resistance;
            return pos;
        }

        x = resist(x, viewportLeft, maxX);
        y = resist(y, topBound, maxY);
        return { x, y };
    }

    handleDrag = (e, data) => {
        this.scheduleDragUpdate(e, data);
    }

    handleDragStart = (e, data) => {
        if (e?.cancelable && (e.type === 'touchstart' || e.pointerType === 'touch')) {
            e.preventDefault();
        }
        this.changeCursorToMove();
        this.hideSnapPreview();
        const node = this.resolveDragNode(data);
        const coordinates = this.resolveDragCoordinates(data, node);
        const resisted = this.getResistedPosition(coordinates);
        this.updateTransformVariables(node, resisted.x, resisted.y);
        this.setLivePosition(resisted.x, resisted.y);
    }

    handleStop = (event, data) => {
        this.flushPendingDragUpdate();
        this.changeCursorToDefault();
        this.hideSnapPreview();
        const node = this.getWindowNode();
        const { width: viewportWidth, height: viewportHeight } = this.getCachedViewportMetrics();
        if (viewportWidth && viewportHeight) {
            const commitThresholdX = computeSnapCommitThreshold(viewportWidth);
            const commitThresholdY = computeSnapCommitThreshold(viewportHeight);
            const pointer = this.resolvePointerPosition(event, data, node);
            let commitCandidate = null;
            if (pointer) {
                commitCandidate = this.resolveSnapCandidateForPointer(pointer, commitThresholdX, commitThresholdY, null, 0);
            } else if (node && typeof node.getBoundingClientRect === 'function') {
                const rect = node.getBoundingClientRect();
                commitCandidate = this.resolveRectSnapCandidate(rect, commitThresholdX, commitThresholdY);
            }
            if (commitCandidate?.position) {
                this.snapWindow(commitCandidate.position);
                return;
            }
        }
        if (this._livePosition) {
            this.updatePositionState(this._livePosition.x, this._livePosition.y);
        }
        this.persistLayout();
    }

    beginResize = (direction, event) => {
        if (this.props.resizable === false) return;
        if (this.state.maximized) return;
        if (!event || (typeof event.button === 'number' && event.button !== 0)) {
            return;
        }

        const node = this.getWindowNode();
        if (!node) return;

        const { width: viewportWidth, height: viewportHeight, left: viewportLeft, top: viewportTop } = getViewportMetrics();
        if (!viewportWidth || !viewportHeight) {
            return;
        }

        const rect = node.getBoundingClientRect();
        const storedPosition = this.readStoredPosition(node);
        const baseX = storedPosition.x;
        const baseY = storedPosition.y;
        const topOffset = this.state.safeAreaTop ?? DEFAULT_WINDOW_TOP_OFFSET;
        const safeAreaBottom = Math.max(0, measureSafeAreaInset('bottom'));
        const snapBottomInset = measureSnapBottomInset();

        this._lastViewportMetrics = {
            width: viewportWidth,
            height: viewportHeight,
            left: viewportLeft,
            top: viewportTop,
        };
        this._lastSafeAreaBottom = safeAreaBottom;
        this._lastSnapBottomInset = snapBottomInset;

        this.focusWindow();
        this.hideSnapPreview();
        this.setState({
            resizing: direction,
            snapped: null,
            preMaximizeBounds: null,
        });

        this._resizeSession = {
            direction,
            pointerId: event.pointerId,
            startPointerX: event.clientX,
            startPointerY: event.clientY,
            startWidth: rect.width,
            startHeight: rect.height,
            startX: baseX,
            startY: baseY,
            currentX: baseX,
            currentY: baseY,
            viewportWidth,
            viewportHeight,
            viewportLeft,
            viewportTop,
            handle: event.currentTarget,
            didResize: false,
            topOffset,
            safeAreaBottom,
            snapBottomInset,
        };

        if (typeof event.preventDefault === 'function') {
            event.preventDefault();
        }
        if (typeof event.stopPropagation === 'function') {
            event.stopPropagation();
        }

        if (typeof event.currentTarget?.setPointerCapture === 'function' && typeof event.pointerId === 'number') {
            try {
                event.currentTarget.setPointerCapture(event.pointerId);
            } catch (error) {
                // Ignore pointer capture errors in unsupported environments
            }
        }

        window.addEventListener('pointermove', this.handleResizePointerMove, { passive: false });
        window.addEventListener('pointerup', this.handleResizePointerUp, true);
        window.addEventListener('pointercancel', this.handleResizePointerUp, true);
    }

    cancelResizeSession = () => {
        if (!this._resizeSession) return;
        window.removeEventListener('pointermove', this.handleResizePointerMove);
        window.removeEventListener('pointerup', this.handleResizePointerUp, true);
        window.removeEventListener('pointercancel', this.handleResizePointerUp, true);
        const handle = this._resizeSession.handle;
        if (handle && typeof handle.releasePointerCapture === 'function' && typeof this._resizeSession.pointerId === 'number') {
            try {
                handle.releasePointerCapture(this._resizeSession.pointerId);
            } catch (error) {
                // Ignore errors if pointer capture was not set
            }
        }
    }

    handleResizePointerMove = (event) => {
        if (!this._resizeSession) return;
        if (typeof this._resizeSession.pointerId === 'number' && event.pointerId !== this._resizeSession.pointerId) {
            return;
        }
        if (typeof event.preventDefault === 'function') {
            event.preventDefault();
        }

        const {
            direction,
            startPointerX,
            startPointerY,
            startWidth,
            startHeight,
            startX,
            startY,
            viewportWidth,
            viewportHeight,
            viewportLeft,
            viewportTop,
            topOffset,
            safeAreaBottom,
            snapBottomInset,
        } = this._resizeSession;

        if (!viewportWidth || !viewportHeight) {
            return;
        }

        const deltaX = event.clientX - startPointerX;
        const deltaY = event.clientY - startPointerY;

        const previousWidthPercent = this._resizeSession.currentWidth;
        const previousHeightPercent = this._resizeSession.currentHeight;
        const previousX = this._resizeSession.currentX;
        const previousY = this._resizeSession.currentY;

        const minWidthPx = Math.max((this.state.minWidth / 100) * viewportWidth, 1);
        const minHeightPx = Math.max((this.state.minHeight / 100) * viewportHeight, 1);

        let widthPx = startWidth;
        let heightPx = startHeight;
        let translateX = startX;
        let translateY = startY;

        if (direction.includes('e')) {
            widthPx = startWidth + deltaX;
        }
        if (direction.includes('s')) {
            heightPx = startHeight + deltaY;
        }
        if (direction.includes('w')) {
            widthPx = startWidth - deltaX;
            translateX = startX + deltaX;
        }
        if (direction.includes('n')) {
            heightPx = startHeight - deltaY;
            translateY = startY + deltaY;
        }

        widthPx = Math.max(widthPx, minWidthPx);
        heightPx = Math.max(heightPx, minHeightPx);

        if (direction.includes('w')) {
            translateX = startX + (startWidth - widthPx);
        }
        if (direction.includes('n')) {
            translateY = startY + (startHeight - heightPx);
        }

        const sessionTopOffset = typeof topOffset === 'number' && Number.isFinite(topOffset)
            ? topOffset
            : (this.state.safeAreaTop ?? DEFAULT_WINDOW_TOP_OFFSET);
        const sessionSafeBottom = typeof safeAreaBottom === 'number' && Number.isFinite(safeAreaBottom)
            ? safeAreaBottom
            : this.getCachedSafeAreaBottom();
        const sessionSnapBottomInset = typeof snapBottomInset === 'number' && Number.isFinite(snapBottomInset)
            ? snapBottomInset
            : this.getCachedSnapBottomInset();

        const clampedPosition = clampWindowPositionWithinViewport(
            { x: translateX, y: translateY },
            { width: widthPx, height: heightPx },
            {
                viewportWidth,
                viewportHeight,
                viewportLeft,
                viewportTop,
                topOffset: sessionTopOffset,
                bottomInset: sessionSafeBottom,
                snapBottomInset: sessionSnapBottomInset,
            },
        );

        if (clampedPosition) {
            translateX = clampedPosition.x;
            translateY = clampedPosition.y;
        }

        const node = this.getWindowNode();
        if (node) {
            this.updateTransformVariables(node, translateX, translateY);
            this.updatePositionState(translateX, translateY);
        }

        const horizontalPercent = viewportWidth ? (widthPx / viewportWidth) * 100 : this.state.width;
        const verticalPercent = viewportHeight ? (heightPx / viewportHeight) * 100 : this.state.height;

        const clampedWidthPercent = Math.min(100, Math.max(horizontalPercent, this.state.minWidth));
        const clampedHeightPercent = Math.min(100, Math.max(verticalPercent, this.state.minHeight));

        this._resizeSession.currentX = translateX;
        this._resizeSession.currentY = translateY;
        this._resizeSession.currentWidth = clampedWidthPercent;
        this._resizeSession.currentHeight = clampedHeightPercent;

        const widthChanged = (direction.includes('e') || direction.includes('w'))
            ? (typeof previousWidthPercent === 'number'
                ? Math.abs(previousWidthPercent - clampedWidthPercent) > 0.05
                : true)
            : false;
        const heightChanged = (direction.includes('n') || direction.includes('s'))
            ? (typeof previousHeightPercent === 'number'
                ? Math.abs(previousHeightPercent - clampedHeightPercent) > 0.05
                : true)
            : false;
        const positionChanged = (typeof previousX === 'number' && typeof previousY === 'number')
            ? (Math.abs(previousX - translateX) > 0.5 || Math.abs(previousY - translateY) > 0.5)
            : true;

        if (!this._resizeSession.didResize) {
            this._resizeSession.didResize = widthChanged || heightChanged || positionChanged;
        }

        this.setState((prevState) => {
            const updates = { resizing: prevState.resizing ?? direction };
            let changed = false;
            if (direction.includes('e') || direction.includes('w')) {
                if (Math.abs(prevState.width - clampedWidthPercent) > 0.05) {
                    updates.width = clampedWidthPercent;
                    changed = true;
                }
            }
            if (direction.includes('n') || direction.includes('s')) {
                if (Math.abs(prevState.height - clampedHeightPercent) > 0.05) {
                    updates.height = clampedHeightPercent;
                    changed = true;
                }
            }
            if (!changed) {
                return null;
            }
            updates.preMaximizeBounds = null;
            return updates;
        });
    }

    handleResizePointerUp = (event) => {
        if (!this._resizeSession) return;
        if (typeof this._resizeSession.pointerId === 'number' && event.pointerId !== this._resizeSession.pointerId) {
            return;
        }

        const session = this._resizeSession;
        const didResize = session?.didResize;
        this.cancelResizeSession();
        this._resizeSession = null;

        this.setState({ resizing: null }, () => {
            if (didResize) {
                this.resizeBoundries();
                this.notifySizeChange();
                this.persistLayout();
            }
        });
    }

    focusWindow = () => {
        if (this.props.inactive || this.props.minimized || this.state.closed) return;
        this.props.focus(this.id);
        const node = this.getWindowNode();
        if (!node || typeof node.focus !== 'function') return;
        const alreadyFocused = typeof document !== 'undefined' && node.contains(document.activeElement);
        if (!alreadyFocused) {
            node.focus({ preventScroll: true });
        }
    }

    handleTitleBarDoubleClick = (event) => {
        if (this.state.compact) return;
        if (event) {
            event.preventDefault();
            event.stopPropagation();
        }
        if (this.props.allowMaximize === false) return;
        if (this.state.maximized) {
            this.restoreWindow();
        } else {
            this.maximizeWindow();
        }
    }

    minimizeWindow = () => {
        this.setWinowsPosition();
        this.props.hasMinimised(this.id);
        this.persistLayout();
    }

    restoreWindow = () => {
        const node = this.getWindowNode();
        if (!node) return;
        const storedBounds = this.state.preMaximizeBounds;
        const hasStoredBounds = storedBounds
            && typeof storedBounds.width === 'number'
            && typeof storedBounds.height === 'number';

        const style = node.style;
        const fallbackX = style && typeof style.getPropertyValue === 'function'
            ? parsePxValue(style.getPropertyValue('--window-transform-x'))
            : null;
        const fallbackY = style && typeof style.getPropertyValue === 'function'
            ? parsePxValue(style.getPropertyValue('--window-transform-y'))
            : null;
        const { width: viewportWidth, height: viewportHeight, left: viewportLeft, top: viewportTop } = getViewportMetrics();
        const safeTop = this.state.safeAreaTop ?? DEFAULT_WINDOW_TOP_OFFSET;
        const targetX = hasStoredBounds && Number.isFinite(storedBounds.x)
            ? storedBounds.x
            : (fallbackX !== null ? fallbackX : this.startX);
        const targetYRaw = hasStoredBounds && Number.isFinite(storedBounds.y)
            ? storedBounds.y
            : (fallbackY !== null ? fallbackY : this.startY);
        const targetY = clampWindowTopPosition(targetYRaw, safeTop);
        const widthPercent = hasStoredBounds && Number.isFinite(storedBounds.width)
            ? storedBounds.width
            : this.state.width;
        const heightPercent = hasStoredBounds && Number.isFinite(storedBounds.height)
            ? storedBounds.height
            : this.state.height;
        const size = {
            width: (viewportWidth * Math.max(widthPercent, this.state.minWidth)) / 100,
            height: (viewportHeight * Math.max(heightPercent, this.state.minHeight)) / 100,
        };
        const clampedPosition = clampWindowPositionWithinViewport(
            { x: targetX, y: targetY },
            size,
            {
                viewportWidth,
                viewportHeight,
                viewportLeft,
                viewportTop,
                topOffset: safeTop,
                bottomInset: this.getCachedSafeAreaBottom(),
                snapBottomInset: this.getCachedSnapBottomInset(),
            },
        ) || { x: targetX, y: targetY };

        if (hasStoredBounds) {
            const width = Math.max(storedBounds.width, this.state.minWidth);
            const height = Math.max(storedBounds.height, this.state.minHeight);
            this.setState({
                width,
                height,
                maximized: false,
                preMaximizeBounds: null,
            }, () => {
                this.resizeBoundries();
                this.notifySizeChange();
                this.persistLayout();
            });
        } else {
            this.setDefaultWindowDimenstion();
            this.setState({ maximized: false, preMaximizeBounds: null }, () => {
                this.persistLayout();
            });
        }

        const endTransform = `translate(${clampedPosition.x}px,${clampedPosition.y}px)`;
        const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        this.setTransformMotionPreset(node, 'restore');
        if (style && typeof style.setProperty === 'function') {
            style.setProperty('--window-transform-x', `${clampedPosition.x}px`);
            style.setProperty('--window-transform-y', `${clampedPosition.y}px`);
        } else if (style) {
            style['--window-transform-x'] = `${clampedPosition.x}px`;
            style['--window-transform-y'] = `${clampedPosition.y}px`;
        }
        this.updatePositionState(clampedPosition.x, clampedPosition.y);
        if (prefersReducedMotion) {
            node.style.transform = endTransform;
            return;
        }

        node.style.transform = endTransform;
    }

    maximizeWindow = () => {
        if (this.props.allowMaximize === false) return;
        if (this.state.maximized) {
            this.restoreWindow();
        }
        else {
            this.focusWindow();
            const node = this.getWindowNode();
            this.setWinowsPosition();
            // translate window to maximize position
            const { height: viewportHeight, top: viewportTop } = getViewportMetrics();
            const measuredTopOffset = measureWindowTopOffset();
            const snapBottomInset = measureSnapBottomInset();
            const safeAreaBottom = Math.max(0, measureSafeAreaInset('bottom'));
            let containerTopOffset = measuredTopOffset;
            let translateBase = viewportTop + DESKTOP_TOP_PADDING;
            const offsetParent = node && node.offsetParent && typeof node.offsetParent.getBoundingClientRect === 'function'
                ? node.offsetParent
                : null;
            const parentRect = offsetParent?.getBoundingClientRect();
            if (parentRect) {
                const parentTopOffset = Math.max(parentRect.top - viewportTop, 0);
                containerTopOffset = Math.max(containerTopOffset, parentTopOffset);
                translateBase = parentRect.top;
            }
            const availableHeight = Math.max(
                0,
                viewportHeight - containerTopOffset - snapBottomInset - safeAreaBottom,
            );
            const heightPercent = percentOf(availableHeight, viewportHeight);
            const preBounds = this.getCurrentBounds();
            if (node) {
                this.setTransformMotionPreset(node, 'maximize');
                const translateYOffset = Math.max(0, (viewportTop + containerTopOffset) - translateBase);
                const transformValue = `translate(0px, ${translateYOffset}px)`;
                node.style.transform = transformValue;
                const { style } = node;
                if (style && typeof style.setProperty === 'function') {
                    style.setProperty('--window-transform-x', '0px');
                    style.setProperty('--window-transform-y', `${translateYOffset}px`);
                } else if (style) {
                    style['--window-transform-x'] = '0px';
                    style['--window-transform-y'] = `${translateYOffset}px`;
                }
                this.updatePositionState(0, translateYOffset);
            }
            this.setState({ maximized: true, height: heightPercent, width: 100, preMaximizeBounds: preBounds }, () => {
                this.notifySizeChange();
                this.persistLayout();
            });
        }
    }

    closeWindow = () => {
        if (this.props.canClose?.(this.id ?? this.props.id) === false) return;
        this.setWinowsPosition();
        this.setState({ closed: true, preMaximizeBounds: null }, () => {
            this.deactivateOverlay();
            // Commit before another launcher action can target this closing instance.
            const targetId = this.id ?? this.props.id;
            if (targetId) this.props.closed?.(targetId);
        });
    }

    dismissGuide = () => {
        this.setState({ guideOpen: false });
    }

    closeGuide = () => {
        this.setState({ guideOpen: false }, () => {
            if (this.props.inactive || this.props.minimized) return;
            this.guideTrigger.current?.focus({ preventScroll: true });
        });
    }

    toggleGuide = () => {
        if (this.state.guideOpen) this.closeGuide();
        else this.setState({ guideOpen: true });
    }

    handleTitleBarKeyDown = (e) => {
        const target = e.target;
        if (typeof Element !== 'undefined' && target instanceof Element) {
            if (target.closest('[data-window-controls], [data-guide-trigger]')) {
                return;
            }
        }
        if (e.key === ' ' || e.key === 'Space' || e.key === 'Enter') {
            e.preventDefault();
            e.stopPropagation();
            if (this.state.grabbed) {
                this.handleStop();
            } else {
                this.changeCursorToMove();
            }
        } else if (this.state.grabbed) {
            const step = 10;
            let dx = 0, dy = 0;
            if (e.key === 'ArrowLeft') dx = -step;
            else if (e.key === 'ArrowRight') dx = step;
            else if (e.key === 'ArrowUp') dy = -step;
            else if (e.key === 'ArrowDown') dy = step;
            if (dx !== 0 || dy !== 0) {
                e.preventDefault();
                e.stopPropagation();
                const node = this.getWindowNode();
                if (node) {
                    const fallbackPosition = this.state.position || { x: 0, y: 0 };
                    const baseX = Number.isFinite(fallbackPosition.x) ? fallbackPosition.x : 0;
                    const baseY = Number.isFinite(fallbackPosition.y) ? fallbackPosition.y : 0;
                    const x = baseX + dx;
                    const y = baseY + dy;
                    this.setWinowsPosition({ x, y });
                    const rect = this.readNodeRect(node);
                    this.updateSnapPreview(null, rect);
                }
            }
        }
    }

    releaseGrab = () => {
        if (this.state.grabbed) {
            this.handleStop();
        }
    }

    handleKeyDown = (e) => {
        // App content owns Escape, selection, game and editor shortcuts.
        if (this.props.inactive || this.props.minimized || e.defaultPrevented || e.nativeEvent?.isComposing) return;
        if (e.target?.closest?.('[data-guide-trigger]')) {
            if (e.key === 'Escape' && this.state.guideOpen) {
                e.preventDefault();
                e.stopPropagation();
                this.closeGuide();
            }
            return;
        }
        const inApp = e.target?.closest?.('.windowMainScreen,input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"]');
        if (inApp || (e.key === 'Escape' && e.target !== e.currentTarget && !e.target?.closest?.('[data-window-titlebar]'))) return;
        if (e.key === 'Escape') {
            this.closeWindow();
        } else if (e.key === 'Tab') {
            this.focusWindow();
        } else if (e.altKey) {
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                e.stopPropagation();
                this.unsnapWindow();
            } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                e.stopPropagation();
                this.snapWindow('left');
            } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                e.stopPropagation();
                this.snapWindow('right');
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                e.stopPropagation();
                this.snapWindow('top');
            }
            this.focusWindow();
        } else if (e.shiftKey) {
            const step = 1;
            if (e.key === 'ArrowLeft') {
                e.preventDefault();
                e.stopPropagation();
                this.setState(prev => ({
                    width: Math.max(prev.width - step, prev.minWidth),
                    preMaximizeBounds: null,
                }), () => {
                    this.resizeBoundries();
                    this.notifySizeChange();
                });
            } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                e.stopPropagation();
                this.setState(prev => ({
                    width: Math.min(prev.width + step, 100),
                    preMaximizeBounds: null,
                }), () => {
                    this.resizeBoundries();
                    this.notifySizeChange();
                });
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                e.stopPropagation();
                this.setState(prev => ({
                    height: Math.max(prev.height - step, prev.minHeight),
                    preMaximizeBounds: null,
                }), () => {
                    this.resizeBoundries();
                    this.notifySizeChange();
                });
            } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                e.stopPropagation();
                this.setState(prev => ({
                    height: Math.min(prev.height + step, 100),
                    preMaximizeBounds: null,
                }), () => {
                    this.resizeBoundries();
                    this.notifySizeChange();
                });
            }
            this.focusWindow();
        }
    }

    handleSuperArrow = (e) => {
        const key = e.detail;
        if (key === 'ArrowLeft') {
            if (this.state.snapped === 'left') this.unsnapWindow();
            else this.snapWindow('left');
        } else if (key === 'ArrowRight') {
            if (this.state.snapped === 'right') this.unsnapWindow();
            else this.snapWindow('right');
        } else if (key === 'ArrowUp') {
            this.maximizeWindow();
        } else if (key === 'ArrowDown') {
            if (this.state.maximized) {
                this.restoreWindow();
            } else if (this.state.snapped) {
                this.unsnapWindow();
            }
        }
    }

    handleSuperAction = (event) => {
        const action = event.detail;
        if (action === 'minimize') {
            this.minimizeWindow();
        } else if (action === 'toggle-maximize') {
            this.maximizeWindow();
        }
    }

    render() {
        const compact = this.state.compact;
        const compactBounds = this.state.compactBounds;
        const snapGrid = this.getSnapGrid();

        const viewportLeft = this.state.viewportOffset?.left ?? 0;
        const viewportTop = this.state.viewportOffset?.top ?? 0;
        const boundsTop = viewportTop + this.state.safeAreaTop;
        const boundsRight = viewportLeft + this.state.parentSize.width;
        const boundsBottom = boundsTop + this.state.parentSize.height;

        const hidden = Boolean(this.props.inactive || this.props.minimized);
        const isFocused = !hidden && this.props.isFocused;
        const guide = this.props.id && getAppGuide(this.props.id);
        const guideOpen = Boolean(guide && !hidden && this.state.guideOpen);
        const guideId = 'quick-guide-' + this.props.id;
        const windowState = this.props.minimized
            ? 'minimized'
            : (this.state.maximized
                ? 'maximized'
                : (this.state.snapped
                    ? `snapped-${this.state.snapped}`
                    : 'active'));

        return (
            <>
                <Draggable
                    nodeRef={this.windowRef}
                    axis="both"
                    handle="[data-window-drag-handle]"
                    cancel={`.${styles.windowControls}, [data-guide-trigger], [data-resize-handle]`}
                    grid={this.props.snapEnabled ? snapGrid : [1, 1]}
                    scale={1}
                    onStart={this.handleDragStart}
                    onStop={this.handleStop}
                    onDrag={this.handleDrag}
                    allowAnyClick={false}
                    defaultPosition={{ x: this.startX, y: this.startY }}
                    position={compact ? { x: compactBounds.x, y: compactBounds.y } : this.state.position}
                    disabled={compact}
                    bounds={{
                        left: viewportLeft - DRAG_BOUNDS_PADDING,
                        top: boundsTop - DRAG_BOUNDS_PADDING,
                        right: boundsRight + DRAG_BOUNDS_PADDING,
                        bottom: boundsBottom + DRAG_BOUNDS_PADDING,
                    }}
                >
                    <div
                        ref={this.windowRef}
                        style={{
                            position: 'absolute',
                            display: this.props.inactive ? 'none' : undefined,
                            width: compact ? compactBounds.width : `${this.state.width}%`,
                            height: compact ? compactBounds.height : `${this.state.height}%`,
                            minWidth: compact ? 0 : `${this.state.minWidth}%`,
                            minHeight: compact ? 0 : `${this.state.minHeight}%`,
                            maxWidth: '100%',
                            maxHeight: this.state.availableHeight || undefined,
                            zIndex: this.props.zIndex,
                        }}
                        className={[
                            this.state.cursorType,
                            this.state.closed ? 'closed-window' : '',
                            this.props.minimized ? styles.windowFrameMinimized : '',
                            this.state.grabbed ? 'opacity-70' : '',
                            'opened-window overflow-hidden min-w-1/4 min-h-1/4 main-window absolute flex flex-col window-shadow',
                            styles.windowFrame,
                            compact ? styles.windowFrameCompact : '',
                            isFocused ? styles.windowFrameActive : styles.windowFrameInactive,
                            this.state.maximized ? styles.windowFrameMaximized : '',
                            this.state.resizing ? styles.windowFrameResizing : '',
                        ].filter(Boolean).join(' ')}
                        id={this.id}
                        role="dialog"
                        data-window-state={compact && !this.props.minimized ? 'compact' : windowState}
                        data-window-compact={compact ? 'true' : undefined}
                        data-window-focused={isFocused ? 'true' : 'false'}
                        inert={hidden || undefined}
                        aria-hidden={hidden}
                        aria-label={this.props.title}
                        tabIndex={0}
                        onKeyDown={this.handleKeyDown}
                        onPointerDown={this.focusWindow}
                        onFocus={this.focusWindow}
                    >
                        {!compact && this.props.resizable !== false && !this.state.maximized && (
                            <>
                                <WindowEdgeHandle direction="n" onResizeStart={this.beginResize} active={this.state.resizing === 'n'} />
                                <WindowEdgeHandle direction="s" onResizeStart={this.beginResize} active={this.state.resizing === 's'} />
                                <WindowEdgeHandle direction="e" onResizeStart={this.beginResize} active={this.state.resizing === 'e'} />
                                <WindowEdgeHandle direction="w" onResizeStart={this.beginResize} active={this.state.resizing === 'w'} />
                                <WindowCornerHandle direction="nw" onResizeStart={this.beginResize} active={this.state.resizing === 'nw'} />
                                <WindowCornerHandle direction="ne" onResizeStart={this.beginResize} active={this.state.resizing === 'ne'} />
                                <WindowCornerHandle direction="se" onResizeStart={this.beginResize} active={this.state.resizing === 'se'} />
                                <WindowCornerHandle direction="sw" onResizeStart={this.beginResize} active={this.state.resizing === 'sw'} />
                            </>
                        )}
                        <WindowTopBar
                            icon={this.props.icon}
                            title={this.props.title}
                            guideTrigger={guide ? this.guideTrigger : null}
                            onGuide={this.toggleGuide}
                            guideOpen={guideOpen}
                            guideId={guideId}
                            onKeyDown={this.handleTitleBarKeyDown}
                            onBlur={this.releaseGrab}
                            grabbed={this.state.grabbed}
                            onPointerDown={this.focusWindow}
                            onDoubleClick={this.handleTitleBarDoubleClick}
                            controls={(
                                <WindowEditButtons
                                    minimize={this.minimizeWindow}
                                    maximize={this.maximizeWindow}
                                    isMaximised={this.state.maximized}
                                    close={this.closeWindow}
                                    id={this.id}
                                    allowMaximize={!compact && this.props.allowMaximize !== false}
                                />
                            )}
                        />
                        {guideOpen && (
                            <QuickGuide
                                id={guideId}
                                appId={this.props.id}
                                title={this.props.title}
                                guide={guide}
                                trigger={this.guideTrigger}
                                onClose={this.closeGuide}
                                onDismiss={this.dismissGuide}
                            />
                        )}
                        <ErrorBoundary windowTitle={this.props.title || this.id}>
                            {(this.id === "settings"
                                ? <Settings context={this.props.context} />
                                : <WindowMainScreen screen={this.props.screen} title={this.props.title}
                                    addFolder={this.props.id === "terminal" ? this.props.addFolder : null}
                                    openApp={this.props.openApp}
                                    context={this.props.context}
                                    windowMeta={{ windowId: this.props.id, isFocused: isFocused && !guideOpen, isMinimized: hidden }} />)}
                        </ErrorBoundary>
                    </div>
                </Draggable >
            </>
        )
    }
}

export default Window

// Window's title bar
export function WindowTopBar({
    icon, title, onKeyDown, onBlur, grabbed, onPointerDown, onDoubleClick, controls,
    guideTrigger, onGuide, guideOpen, guideId,
}) {
    const appIcon = icon && <img src={icon} width="16" height="16" alt="" draggable={false} />;
    return (
        <div
            className={`${styles.windowTitlebar} bg-ub-window-title text-white select-none`}
            tabIndex={0}
            role="group"
            aria-label={`${title} window title bar`}
            aria-grabbed={grabbed}
            onKeyDown={onKeyDown}
            onBlur={onBlur}
            onPointerDown={onPointerDown}
            onDoubleClick={onDoubleClick}
            data-window-titlebar=""
            data-window-drag-handle=""
        >
            <span className={styles.windowTitleBalancer}>
                {guideTrigger ? (
                    <button
                        type="button"
                        ref={guideTrigger}
                        className={styles.guideTrigger}
                        data-guide-trigger=""
                        title={`Quick guide for ${title}`}
                        aria-label={`Quick guide for ${title}`}
                        aria-expanded={guideOpen}
                        aria-controls={guideOpen ? guideId : undefined}
                        onClick={onGuide}
                        onDoubleClick={(event) => event.stopPropagation()}
                    >
                        {appIcon}
                        <span aria-hidden="true">?</span>
                    </button>
                ) : appIcon}
            </span>
            <div className={`${styles.windowTitle} text-sm font-bold`} title={title}>
                {title}
            </div>
            {controls}
        </div>
    )
}

// Window resize handles
const edgeDirectionClassMap = {
    n: styles.windowResizeHandleNorth,
    s: styles.windowResizeHandleSouth,
    e: styles.windowResizeHandleEast,
    w: styles.windowResizeHandleWest,
};

const cornerDirectionClassMap = {
    nw: styles.windowResizeHandleCornerNorthWest,
    ne: styles.windowResizeHandleCornerNorthEast,
    se: styles.windowResizeHandleCornerSouthEast,
    sw: styles.windowResizeHandleCornerSouthWest,
};

export function WindowEdgeHandle({ direction, onResizeStart, active }) {
    const handlePointerDown = useCallback((event) => {
        if (typeof onResizeStart === 'function') {
            onResizeStart(direction, event);
        }
    }, [direction, onResizeStart]);

    const classes = [
        styles.windowResizeHandle,
        styles.windowResizeHandleEdge,
        edgeDirectionClassMap[direction] || '',
        active ? styles.windowResizeHandleActive : '',
    ].filter(Boolean).join(' ');

    return (
        <div
            role="presentation"
            aria-hidden="true"
            tabIndex={-1}
            className={classes}
            data-resize-handle="edge"
            data-resize-direction={direction}
            onPointerDown={handlePointerDown}
        />
    );
}

export function WindowCornerHandle({ direction, onResizeStart, active }) {
    const handlePointerDown = useCallback((event) => {
        if (typeof onResizeStart === 'function') {
            onResizeStart(direction, event);
        }
    }, [direction, onResizeStart]);

    const classes = [
        styles.windowResizeHandle,
        styles.windowResizeHandleCorner,
        cornerDirectionClassMap[direction] || '',
        active ? styles.windowResizeHandleActive : '',
    ].filter(Boolean).join(' ');

    return (
        <div
            role="presentation"
            aria-hidden="true"
            tabIndex={-1}
            className={classes}
            data-resize-handle="corner"
            data-resize-direction={direction}
            onPointerDown={handlePointerDown}
        />
    );
}

// Stable icon types preserve the native click target.
const iconProps = {
    className: styles.windowControlIcon,
    viewBox: '0 0 16 16',
    'aria-hidden': true,
    focusable: 'false',
};

const MinimizeIcon = () => (
    <svg {...iconProps}>
        <line x1="3" y1="8" x2="13" y2="8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
);

const MaximizeIcon = () => (
    <svg {...iconProps}>
        <rect
            x="3"
            y="3"
            width="10"
            height="10"
            rx="1.6"
            stroke="currentColor"
            strokeWidth="1.4"
            fill="none"
        />
    </svg>
);

const RestoreIcon = () => (
    <svg {...iconProps}>
        <rect
            x="5"
            y="3"
            width="8"
            height="6.5"
            rx="1.4"
            stroke="currentColor"
            strokeWidth="1.2"
            fill="none"
        />
        <rect
            x="3"
            y="6.5"
            width="8"
            height="6.5"
            rx="1.4"
            stroke="currentColor"
            strokeWidth="1.2"
            fill="none"
        />
    </svg>
);

const CloseIcon = () => (
    <svg {...iconProps}>
        <line x1="4" y1="4" x2="12" y2="12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <line x1="12" y1="4" x2="4" y2="12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
);

// Window's Edit Buttons
export function WindowEditButtons(props) {
    const allowMaximize = props.allowMaximize !== false;
    const isMaximized = Boolean(props.isMaximised);
    const minimizeAriaLabel = 'Window minimize';
    const maximizeAriaLabel = isMaximized ? 'Restore window size' : 'Window maximize';
    const closeAriaLabel = 'Window close';
    const controlsRef = useRef(null);
    const [pressedControl, setPressedControl] = useState(null);

    useEffect(() => {
        const node = controlsRef.current;
        if (typeof window === 'undefined' || !node) {
            return undefined;
        }

        const titlebar = node.closest('[data-window-titlebar]');
        if (!titlebar) {
            return undefined;
        }

        const setWidth = () => {
            titlebar.style.setProperty('--window-controls-width', `${node.offsetWidth}px`);
        };

        setWidth();

        if (typeof ResizeObserver === 'function') {
            const observer = new ResizeObserver(() => setWidth());
            observer.observe(node);
            return () => {
                observer.disconnect();
                titlebar.style.removeProperty('--window-controls-width');
            };
        }

        const handleResize = () => setWidth();
        window.addEventListener('resize', handleResize);
        return () => {
            window.removeEventListener('resize', handleResize);
            titlebar.style.removeProperty('--window-controls-width');
        };
    }, []);

    const resetPressedControl = useCallback(() => {
        setPressedControl(null);
    }, []);

    const handleMaximize = (event) => {
        if (!allowMaximize) {
            event?.preventDefault?.();
            return;
        }
        if (typeof props.maximize === 'function') {
            props.maximize(event);
        }
    };

    // Native buttons already synthesize one click for mouse, touch, pen and keyboard.
    // Acting on pointerup as well can double-toggle after focus/layout changes.
    const handlePointerDown = useCallback((control) => (event) => {
        event.stopPropagation();
        if (event.isPrimary === false || (event.button !== undefined && event.button !== 0)) return;
        setPressedControl(control);
    }, []);

    const handlePointerUp = useCallback(() => (event) => {
        event.stopPropagation();
        setPressedControl(null);
    }, []);

    const handleButtonClick = useCallback((handler) => (event) => {
        event.stopPropagation();
        setPressedControl(null);
        if (typeof handler === 'function') handler(event);
    }, []);

    return (
        <div
            ref={controlsRef}
            className={styles.windowControls}
            role="group"
            aria-label="Window controls"
            onPointerDown={(event) => event.stopPropagation()}
            onMouseDown={(event) => event.stopPropagation()}
            onTouchStart={(event) => event.stopPropagation()}
            onDoubleClick={(event) => event.stopPropagation()}
            data-window-controls=""
        >
            <button
                type="button"
                aria-label={minimizeAriaLabel}
                title="Minimize"
                className={`${styles.windowControlButton} ${pressedControl === 'minimize' ? styles.windowControlButtonPressed : ''}`.trim()}
                onPointerDown={handlePointerDown('minimize')}
                onPointerUp={handlePointerUp()}
                onPointerLeave={resetPressedControl}
                onPointerCancel={resetPressedControl}
                onBlur={resetPressedControl}
                onClick={handleButtonClick(props.minimize)}
            >
                <MinimizeIcon />
            </button>
            <button
                type="button"
                aria-label={maximizeAriaLabel}
                title={isMaximized ? 'Restore' : 'Maximize'}
                className={[
                    styles.windowControlButton,
                    allowMaximize ? '' : styles.windowControlButtonDisabled,
                    pressedControl === 'maximize' ? styles.windowControlButtonPressed : '',
                ].filter(Boolean).join(' ')}
                onClick={handleButtonClick(handleMaximize)}
                disabled={!allowMaximize}
                aria-disabled={!allowMaximize}
                onPointerDown={allowMaximize ? handlePointerDown('maximize') : undefined}
                onPointerUp={allowMaximize ? handlePointerUp() : undefined}
                onPointerLeave={resetPressedControl}
                onPointerCancel={resetPressedControl}
                onBlur={resetPressedControl}
            >
                {isMaximized ? <RestoreIcon /> : <MaximizeIcon />}
            </button>
            <button
                type="button"
                id={`close-${props.id}`}
                aria-label={closeAriaLabel}
                title="Close"
                className={[styles.windowControlButton, styles.windowControlButtonClose, pressedControl === 'close' ? styles.windowControlButtonPressed : ''].filter(Boolean).join(' ')}
                onPointerDown={handlePointerDown('close')}
                onPointerUp={handlePointerUp()}
                onPointerLeave={resetPressedControl}
                onPointerCancel={resetPressedControl}
                onBlur={resetPressedControl}
                onClick={handleButtonClick(props.close)}
            >
                <CloseIcon />
            </button>
        </div>
    )
}

// Window's Main Screen
export class WindowMainScreen extends Component {
    constructor() {
        super();
        this.state = {
            setDarkBg: false,
        }
    }
    componentDidMount() {
        this.backgroundTimer = setTimeout(() => {
            this.setState({ setDarkBg: true });
        }, 3000);
    }
    componentWillUnmount() { clearTimeout(this.backgroundTimer); }
    render() {
        return (
            <div className={"w-full flex-grow min-h-0 z-20 max-h-full overflow-y-auto windowMainScreen" + (this.state.setDarkBg ? " bg-ub-drk-abrgn " : " bg-ub-cool-grey")}>
                {this.props.screen(this.props.addFolder, this.props.openApp, this.props.context, this.props.windowMeta)}
            </div>
        )
    }
}
