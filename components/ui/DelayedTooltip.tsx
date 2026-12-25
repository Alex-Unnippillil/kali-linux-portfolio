import React, {
  ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

type TriggerProps = {
  ref: (node: HTMLElement | null) => void;
  onMouseEnter: (event: React.MouseEvent<HTMLElement>) => void;
  onMouseLeave: (event: React.MouseEvent<HTMLElement>) => void;
  onFocus: (event: React.FocusEvent<HTMLElement>) => void;
  onBlur: (event: React.FocusEvent<HTMLElement>) => void;
};

type DelayedTooltipProps = {
  content: ReactNode;
  delay?: number;
  children: (triggerProps: TriggerProps) => React.ReactElement;
};

const useIsomorphicLayoutEffect =
  // eslint-disable-next-line no-top-level-window/no-top-level-window-or-document
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

const DEFAULT_OFFSET = 8;
// A newly focused item takes priority over a stationary pointer left on
// another tile when a search filter changes.
let dismissCurrent: (() => void) | null = null;

const DelayedTooltip: React.FC<DelayedTooltipProps> = ({
  content,
  delay = 300,
  children,
}) => {
  const triggerRef = useRef<HTMLElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const timerRef = useRef<number | null>(null);
  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const hide = useCallback(() => {
    clearTimer();
    setVisible(false);
  }, [clearTimer]);

  const show = useCallback(() => {
    dismissCurrent?.();
    dismissCurrent = hide;
    timerRef.current = window.setTimeout(() => {
      setVisible(true);
    }, delay);
  }, [hide, delay]);

  useEffect(() => () => {
    if (dismissCurrent === hide) dismissCurrent = null;
    clearTimer();
  }, [clearTimer, hide]);

  useEffect(() => {
    if (!visible) return;
    const dismiss = (event: KeyboardEvent) => { if (event.key === 'Escape') hide(); };
    document.addEventListener('keydown', dismiss);
    return () => document.removeEventListener('keydown', dismiss);
  }, [visible, hide]);

  useIsomorphicLayoutEffect(() => {
    if (!visible || !triggerRef.current || !tooltipRef.current) {
      return;
    }
    const triggerRect = triggerRef.current.getBoundingClientRect();
    const tooltipRect = tooltipRef.current.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    let top = triggerRect.bottom + DEFAULT_OFFSET;
    let left =
      triggerRect.left + triggerRect.width / 2 - tooltipRect.width / 2;

    if (left < DEFAULT_OFFSET) {
      left = DEFAULT_OFFSET;
    }
    if (left + tooltipRect.width > viewportWidth - DEFAULT_OFFSET) {
      left = viewportWidth - tooltipRect.width - DEFAULT_OFFSET;
    }

    if (top + tooltipRect.height > viewportHeight - DEFAULT_OFFSET) {
      top = triggerRect.top - tooltipRect.height - DEFAULT_OFFSET;
      if (top < DEFAULT_OFFSET) {
        top = Math.max(
          DEFAULT_OFFSET,
          viewportHeight - tooltipRect.height - DEFAULT_OFFSET,
        );
      }
    }

    setPosition({ top, left });
  }, [visible, content]);

  const triggerProps: TriggerProps = {
    ref: (node) => {
      triggerRef.current = node;
    },
    onMouseEnter: () => {
      show();
    },
    onMouseLeave: () => {
      hide();
    },
    onFocus: () => {
      show();
    },
    onBlur: () => {
      hide();
    },
  };

  return (
    <>
      {children(triggerProps)}
      {visible
        ? createPortal(
          <div
            ref={tooltipRef}
            role="tooltip"
            data-delayed-tooltip="true"
            style={{
              position: 'fixed',
              top: position.top,
              left: position.left,
              maxWidth: "min(20rem, calc(100vw - 16px))",
              zIndex: 1000,
            }}
            className="pointer-events-none max-w-xs rounded-md border border-gray-500/60 bg-ub-grey/95 px-3 py-2 text-xs text-white shadow-xl backdrop-blur"
          >
            {content}
          </div>,
          document.body,
        )
        : null}
    </>
  );
};

export default DelayedTooltip;
