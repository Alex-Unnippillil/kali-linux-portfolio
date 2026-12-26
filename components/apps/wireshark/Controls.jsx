import React, { useEffect, useRef, useState } from 'react';
import s from './Viewer.module.css';

const paths = {
  play: 'M3 20Q5 6 21 3Q15 9 20 20Z',
  stop: 'M4 4H20V20H4Z',
  reload: 'M20 8a9 9 0 1 0 1 7M20 2v6h-6',
  open: 'M2 19V4h8l3 3h8v4M2 19l4-8h16l-4 8z',
  save: 'M4 3h13l3 3v15H4zM8 3v7h8V3M8 21v-7h8v7',
  clear: 'M4 3h12l4 4v14H4ZM8 10l8 8m0-8-8 8',
  find: 'M16 16l6 6M18 10a8 8 0 1 0-16 0a8 8 0 1 0 16 0',
  prev: 'M10 5l-8 7 8 7v-5h11v-4H10z',
  next: 'M14 5l8 7-8 7v-5H3v-4h11z',
  first: 'M3 3h18M5 13l7-7 7 7h-5v8h-4v-8z',
  last: 'M3 21h18M5 11l7 7 7-7h-5V3h-4v8z',
  color: 'M3 3h18v18H3zM4 7h16M4 12h16M4 17h16',
  zoom: 'M16 16l6 6M18 10a8 8 0 1 0-16 0a8 8 0 1 0 16 0M6 10h8m-4-4v8',
  shrink: 'M16 16l6 6M18 10a8 8 0 1 0-16 0a8 8 0 1 0 16 0M6 10h8',
  fit: 'M2 4h20M2 20h20M8 7v10m8-10v10M4 12h16m-4-3 4 3-4 3M8 9l-4 3 4 3',
  flag: 'M6 3h12v18l-6-5-6 5z',
  chart: 'M3 3v18h18M7 18V9h3v9m2 0V4h3v14m2 0v-6h3v6',
};
export const Icon = ({ name }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    width="18"
    height="18"
    fill={
      ['play', 'stop', 'open', 'prev', 'next', 'first', 'last', 'flag'].includes(name)
        ? 'currentColor'
        : 'none'
    }
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinejoin="round"
    strokeLinecap="round"
  >
    <path d={paths[name]} />
  </svg>
);

export function MenuBar({ menus, filename }) {
  const box = useRef(null),
    panel = useRef(null);
  const [open, show] = useState(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e) => {
      if (!box.current?.contains(e.target)) show(null);
    };
    document.addEventListener('pointerdown', outside, true);
    return () => document.removeEventListener('pointerdown', outside, true);
  }, [open]);
  const keys = Object.keys(menus);
  const trigger = () => box.current.querySelectorAll('[aria-haspopup]')[keys.indexOf(open)];
  const close = () => {
    trigger()?.focus();
    show(null);
  };
  const keyDown = (e) => {
    const options = [...(panel.current?.querySelectorAll('button:enabled') || [])];
    const idx = options.indexOf(document.activeElement);
    if (e.key === 'Escape' && open) close();
    else if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      const buttons = [...box.current.querySelectorAll('[aria-haspopup]')];
      const i = buttons.indexOf(trigger() || document.activeElement);
      const next = (i + (e.key === 'ArrowLeft' ? -1 : 1) + keys.length) % keys.length;
      buttons[next].focus();
      if (open) show(keys[next]);
    } else if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
      if (!open) document.activeElement.click();
      else
        options[
          (idx + (e.key === 'ArrowDown' ? 1 : idx === -1 ? 0 : -1) + options.length) % options.length
        ]?.focus();
    } else return;
    e.stopPropagation();
    e.preventDefault();
  };
  return (
    <div
      ref={box}
      onKeyDown={keyDown}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) show(null);
      }}
      className={s.menu}
    >
      <div>
        {keys.map((k) => (
          <button
            key={k}
            type="button"
            aria-expanded={k === open}
            aria-haspopup="menu"
            onClick={() => show(k === open ? null : k)}
          >
            {k}
          </button>
        ))}
        <span title={filename}>{filename}</span>
      </div>
      {open && (
        <section
          ref={panel}
          role="menu"
          aria-label={open}
          style={{
            left:
              'min(' +
              Math.max(0, (trigger()?.offsetLeft || 0) - box.current.firstChild.scrollLeft) +
              'px, max(0px, 100% - 235px))',
          }}
        >
          {menus[open].map(([name, run, disabled]) => (
            <button
              key={name}
              role="menuitem"
              type="button"
              disabled={disabled}
              onClick={() => {
                close();
                run();
              }}
            >
              {name}
            </button>
          ))}
        </section>
      )}
    </div>
  );
}

export function Splitter({ name, position, onChange }) {
  const drag = useRef();
  return (
    <div
      className={s.split}
      role="separator"
      aria-label={name}
      aria-orientation="horizontal"
      tabIndex={0}
      aria-valuenow={Math.round(position)}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { y: e.clientY, start: position };
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId) && drag.current)
          onChange(
            drag.current.start +
              ((e.clientY - drag.current.y) * 100) / e.currentTarget.parentElement.clientHeight,
          );
      }}
      onKeyDown={(e) => {
        if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
          e.preventDefault();
          e.stopPropagation();
          onChange(position + (e.key === 'ArrowUp' ? -3 : 3));
        }
      }}
    />
  );
}

export function Popup({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const old = document.activeElement;
    ref.current?.focus();
    return () => old?.focus?.();
  }, []);
  function onKeyDown(e) {
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    if (e.defaultPrevented || e.key !== 'Tab') return;
    const elements = [
      ...ref.current.querySelectorAll(
        'button:enabled, a[href], select:enabled, input:enabled:not([type=file])',
      ),
    ];
    const first = elements[0],
      last = elements.at(-1);
    if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) {
      e.preventDefault();
      last?.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first?.focus();
    }
  }
  return (
    <div
      className={s.backdrop}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) {
          e.preventDefault();
          close();
        }
      }}
    >
      <section
        ref={ref}
        className={s.popup}
        aria-label={title}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        onKeyDown={onKeyDown}
      >
        <header>
          <strong>{title}</strong>
          <button onClick={close} aria-label="Close panel">
            ×
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
