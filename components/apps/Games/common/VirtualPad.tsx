import React from 'react';

interface PadProps {
  onDirection?: (dir: { x: number; y: number }) => void;
  onButton?: (button: string) => void;
  onRelease?: (control: string) => void;
  horizontalOnly?: boolean;
  buttons?: Record<string, string>;
}

const style = 'min-h-11 min-w-11 touch-none select-none rounded-xl border border-slate-500 bg-slate-800 px-2 text-base font-bold text-slate-100 shadow active:bg-cyan-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300';

/** Keep each finger's release separate so firing and steering can overlap. */
export default function VirtualPad({
  onDirection, onButton, onRelease, horizontalOnly = false, buttons = { A: 'A', B: 'B' },
}: PadProps) {
  const control = (id: string, label: string, text: string, press: () => void) => (
    <button
      key={id}
      type="button"
      className={style}
      aria-label={label}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture?.(event.pointerId);
        press();
      }}
      onPointerUp={() => onRelease?.(id)}
      onPointerCancel={() => onRelease?.(id)}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        if (!event.repeat) press();
      }}
      onKeyUp={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onRelease?.(id);
      }}
      onClick={(event) => {
        if (event.detail !== 0) return;
        press();
        onRelease?.(id);
      }}
    >
      {text}
    </button>
  );

  return (
    <div className="flex flex-wrap items-center justify-center gap-3" role="group" aria-label="On-screen controls">
      {onDirection && (
        <div className="flex flex-col items-center gap-1">
          {!horizontalOnly && control('up', 'Move up', '↑', () => onDirection({ x: 0, y: -1 }))}
          <div className="flex gap-1">
            {control('left', 'Move left', '←', () => onDirection({ x: -1, y: 0 }))}
            {control('right', 'Move right', '→', () => onDirection({ x: 1, y: 0 }))}
          </div>
          {!horizontalOnly && control('down', 'Move down', '↓', () => onDirection({ x: 0, y: 1 }))}
        </div>
      )}
      {onButton && Object.entries(buttons).map(([id, label]) =>
        control(id, label, label, () => onButton(id))
      )}
    </div>
  );
}
