import Image from "next/image";
import { useEffect, useId, useRef, type ReactNode, type WheelEventHandler } from "react";
import styles from "./PanelPopup.module.css";

type PopupProps = {
  /** Accessible name for the trigger, including its current status. */
  label: string;
  title: string;
  icon: ReactNode;
  isOpen: boolean;
  onToggle: (open: boolean) => void;
  onWheel?: WheelEventHandler<HTMLButtonElement>;
  align?: "left" | "right";
  className?: string;
  children: ReactNode;
};

export function TrayIcon({ name }: { name: string }) {
  return <Image src={`/themes/Kali/desktop/${name}.svg`} width={16} height={16} alt="" draggable={false} />;
}

/** Keep the dismissal target mounted until the pointer is released. */
export function PopupBackdrop({ close }: { close: () => void }) {
  return (
    <div aria-hidden="true" className={styles.backdrop} data-panel-backdrop=""
      onClick={event => { event.stopPropagation(); close(); }}
      onContextMenu={event => { event.preventDefault(); event.stopPropagation(); close(); }} />
  );
}

/** One controlled popover per panel. Closing an old one cannot close a newly opened one. */
export default function PanelPopup({
  label, title, icon, isOpen, onToggle, onWheel, align = "right", className, children,
}: PopupProps) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const change = useRef(onToggle);
  useEffect(() => { change.current = onToggle; }, [onToggle]);

  useEffect(() => {
    if (!isOpen) return;
    const node = panel.current;
    if (!node) return;
    const first = node.querySelector<HTMLElement>("button:not(:disabled), input:not(:disabled)");
    (first || node).focus({ preventScroll: true });
    const outside = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) change.current(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      change.current(false);
      trigger.current?.focus({ preventScroll: true });
    };
    document.addEventListener("keydown", escape, true);
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("keydown", escape, true);
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside);
    };
  }, [isOpen]);

  return (
    <div className={`${styles.root} ${className || ""}`} ref={root}>
      <button type="button" ref={trigger} onWheel={onWheel} className={styles.trigger} title={label}
        aria-label={label} aria-expanded={isOpen} aria-haspopup="dialog"
        aria-controls={isOpen ? id : undefined} onClick={() => onToggle(!isOpen)}>
        {icon}
      </button>
      {isOpen && <PopupBackdrop close={() => {
        onToggle(false);
        trigger.current?.focus({ preventScroll: true });
      }} />}
      {isOpen && (
        <div role="dialog" aria-label={title} tabIndex={-1} ref={panel} id={id}
          className={styles.popup} data-align={align}
          onClick={(event) => event.stopPropagation()}
          onPointerDown={(event) => event.stopPropagation()}>
          <h2>{title}</h2>
          {children}
        </div>
      )}
    </div>
  );
}
