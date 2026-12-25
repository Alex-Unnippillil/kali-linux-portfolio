"use client";

import { useEffect, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import { marked } from 'marked';

interface HelpPanelProps {
  appId: string;
  docPath?: string;
  embedded?: boolean;
}

export default function HelpPanel({ appId, docPath, embedded = false }: HelpPanelProps) {
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [html, setHtml] = useState("<p>Loading...</p>");

  useEffect(() => {
    if (!open) return;
    const path = docPath || `/docs/apps/${appId}.md`;
    const controller = new AbortController();
    fetch(path, { signal: controller.signal })
      .then((res) => (res.ok ? res.text() : ""))
      .then((md) => {
        if (!md) {
          setHtml("<p>No help available.</p>");
          return;
        }
        const rendered = DOMPurify.sanitize(marked.parse(md) as string);
        setHtml(rendered);
      })
      .catch(() => { if (!controller.signal.aborted) setHtml("<p>No help available.</p>"); });
    return () => controller.abort();
  }, [open, appId, docPath]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const frame = button.current?.closest('[data-window-state]');
      if (frame && !frame.contains(e.target as Node)) return;
      const target = e.target as HTMLElement;
      const isInput =
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable;
      if (isInput) return;
      if (e.key === "?" || (e.key === "/" && e.shiftKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onEscape = (event: KeyboardEvent) => {
      const frame = button.current?.closest('[data-window-state]');
      if (frame && !frame.contains(event.target as Node)) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [open]);

  const toggle = () => setOpen((o) => !o);

  const buttonClassName = embedded
    ? 'absolute top-2 right-2 z-10 bg-gray-700 text-white rounded-full w-8 h-8 flex items-center justify-center focus-visible:outline-none focus-visible:ring focus-visible:ring-white/70'
    : 'fixed top-2 right-2 z-40 bg-gray-700 text-white rounded-full w-8 h-8 flex items-center justify-center focus-visible:outline-none focus-visible:ring focus-visible:ring-white/70';
  const overlayClassName = embedded
    ? 'absolute inset-0 bg-black/60 z-20 flex items-start justify-end p-4'
    : 'fixed inset-0 bg-black bg-opacity-50 z-50 flex items-start justify-end p-4';
  const panelClassName = embedded
    ? 'bg-white text-black p-4 rounded max-w-md w-full h-full overflow-auto shadow-xl'
    : 'bg-white text-black p-4 rounded max-w-md w-full h-full overflow-auto';

  return (
    <>
      <button
        type="button"
        ref={button}
        aria-label="Help"
        aria-expanded={open}
        onClick={toggle}
        className={buttonClassName}
      >
        ?
      </button>
      {open && (
        <div
          className={overlayClassName}
          onClick={toggle}
        >
          <div
            className={panelClassName}
            onClick={(e) => e.stopPropagation()}
          >
            <button type="button" className="mb-3 rounded bg-slate-800 px-3 py-2 text-white" onClick={() => { setOpen(false); button.current?.focus(); }}>Close help</button>
            <div dangerouslySetInnerHTML={{ __html: html }} />
          </div>
        </div>
      )}
    </>
  );
}
