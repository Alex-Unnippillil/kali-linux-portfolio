import React, { useEffect, useId, useRef, useState } from 'react';
import lab from './Simulation.module.css';

type Props = {
  /** First-run preference is isolated per application. */
  storageKey: string;
  title: string;
  notice: string;
  /** Offer a local checkpoint on the next visit to this guide. */
  rememberStep?: boolean;
  steps: readonly string[];
  onClose: () => void;
};

export default function SimulationGuide({ title, notice, steps, storageKey, rememberStep = false, onClose }: Props) {
  const [step, setStep] = useState(0);
  const [resumeStep, setResumeStep] = useState(0);
  const checkpointKey = storageKey + ':step';
  useEffect(() => {
    if (!rememberStep) return;
    try {
      const saved = Number(localStorage.getItem(checkpointKey));
      if (Number.isInteger(saved) && saved > 0 && saved < steps.length) setResumeStep(saved);
    } catch {
      // A blocked storage area leaves navigation available.
    }
  }, [rememberStep, checkpointKey, steps.length]);
  const [dismiss, setDismiss] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const heading = useId();
  const description = useId();

  useEffect(() => {
    const previous = document.activeElement;
    dialog.current?.focus({ preventScroll: true });
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    // Some engines blur Next or Prev as soon as it becomes disabled.
    if (document.activeElement === document.body) dialog.current?.focus({ preventScroll: true });
  }, [step]);

  const close = () => {
    if (dismiss) {
      try {
        localStorage.setItem(storageKey, 'true');
      } catch {
        // The lesson must still be accessible with site storage blocked.
      }
    }
    onClose();
  };

  const goTo = (index: number) => {
    setStep(index);
    if (!rememberStep) return;
    setResumeStep(0);
    try {
      if (index === 0) localStorage.removeItem(checkpointKey);
      else localStorage.setItem(checkpointKey, String(index));
    } catch {
      // Progress remains available in this dialog until it closes.
    }
    if (resumeStep) dialog.current?.focus({ preventScroll: true });
  };
  const back = () => goTo(Math.max(0, step - 1));
  const next = () => goTo(Math.min(step + 1, steps.length - 1));
  const handleKey = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Tab') {
      // The first and last steps disable different buttons. Always use the
      // currently available controls, including the opt-out checkbox.
      const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
        'button:enabled, input:enabled',
      ));
      const index = controls.indexOf(document.activeElement as HTMLElement);
      const target = index < 0
        ? (event.shiftKey ? controls.length - 1 : 0)
        : (index + (event.shiftKey ? -1 : 1) + controls.length) % controls.length;
      controls[target]?.focus();
    } else if (event.key === 'ArrowLeft') back();
    else if (event.key === 'ArrowRight') next();
    else if (event.key === 'Escape') close();
    else return;
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <div
      ref={dialog}
      className="absolute inset-0 z-50 flex flex-col overflow-auto bg-black/75 p-3 text-white outline-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby={heading}
      aria-describedby={description}
      tabIndex={-1}
      onKeyDown={handleKey}
    >
      <section className={`${lab.panel} m-auto w-full max-w-md shrink-0 space-y-4 shadow-xl`}>
        <div>
          <p className={lab.caption}>{notice}</p>
          <h2 id={heading} className={lab.title}>{title}</h2>
        </div>
        {resumeStep > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span>Saved at step {resumeStep + 1}</span>
            <button type="button" className={lab.action} onClick={() => goTo(resumeStep)}>Resume</button>
            <button type="button" className={lab.secondary} onClick={() => goTo(0)}>Restart</button>
          </div>
        )}
        <progress aria-label="Lesson progress" value={step + 1} max={steps.length} className="block h-1.5 w-full" />
        <p id={description} aria-live="polite" className={lab.copy}>{steps[step]}</p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" className={lab.secondary} onClick={back} disabled={step === 0}>Prev</button>
          <span>{step + 1} / {steps.length}</span>
          <button type="button" className={lab.secondary} onClick={next} disabled={step === steps.length - 1}>Next</button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-3">
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" aria-label="Don't show again" checked={dismiss} onChange={event => setDismiss(event.target.checked)} />
            Don&apos;t show again
          </label>
          <button type="button" className={lab.action} onClick={close}>Close</button>
        </div>
      </section>
    </div>
  );
}
