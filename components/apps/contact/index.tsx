'use client';

import React, { useEffect, useRef, useState } from 'react';
import useOPFSJson from '../../../hooks/useOPFSJson';
import FormError from '../../ui/FormError';
import { copyToClipboard } from '../../../utils/clipboard';
import { openMailto } from '../../../utils/mailto';
import { contactSchema } from '../../../utils/contactSchema';
import AttachmentUploader, {
  MAX_TOTAL_ATTACHMENT_SIZE,
} from '../../../apps/contact/components/AttachmentUploader';
import AttachmentCarousel from '../../../apps/contact/components/AttachmentCarousel';

const sanitize = (str: string) =>
  str.replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]!));

const errorMap: Record<string, string> = {
  storage_failed: 'Your message was not stored. Retry or use email.',
  server_not_configured: 'Message storage is unavailable. Use email instead.',
  rate_limit: 'Too many requests. Please try again later.',
  invalid_input: 'Please check your input and try again.',
  invalid_csrf: 'Security token mismatch. Refresh and retry.',
  invalid_recaptcha: 'Captcha verification failed. Please try again.',
  recaptcha_disabled:
    'Captcha service is not configured. Please use the options above.',

};

export const processContactForm = async (
  data: {
    name: string;
    email: string;
    message: string;
    honeypot: string;
    csrfToken: string;
    recaptchaToken: string;
  },
  fetchImpl: typeof fetch = fetch,
) => {
  try {
    const parsed = contactSchema.parse(data);
    const res = await fetchImpl('/api/contact', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': parsed.csrfToken,
      },
      body: JSON.stringify({
        name: sanitize(parsed.name),
        email: parsed.email,
        message: sanitize(parsed.message),
        honeypot: parsed.honeypot,
        recaptchaToken: parsed.recaptchaToken,
      }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      return {
        success: false,
        error: errorMap[body.code as string] || 'Submission failed',
        code: body.code as string,
      };
    }
    return { success: true };
  } catch {
    return { success: false, error: 'Submission failed' };
  }
};

const DRAFT_FILE = 'contact-draft.json';
const EMAIL = 'alex.unnippillil@hotmail.com';
const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === 'true';

const getRecaptchaToken = (siteKey: string): Promise<string> =>
  new Promise((resolve) => {
    const g: any = (window as any).grecaptcha;
    if (!g || !siteKey) return resolve('');
    g.ready(() => {
      g
        .execute(siteKey, { action: 'submit' })
        .then((token: string) => resolve(token))
        .catch(() => resolve(''));
    });
  });

const ContactApp: React.FC = () => {
  const [draft, saveDraft, ready] = useOPFSJson(DRAFT_FILE, { name: '', email: '', message: '' });
  const name = typeof draft?.name === 'string' ? draft.name : '';
  const email = typeof draft?.email === 'string' ? draft.email : '';
  const message = typeof draft?.message === 'string' ? draft.message : '';
  const [draftWarning, setDraftWarning] = useState(false);
  const [discardFailed, setDiscardFailed] = useState(false);
  const latestSave = useRef(0);
  const updateDraft = (change: Partial<{ name: string; email: string; message: string }>) => {
    const pending = ++latestSave.current;
    setDiscardFailed(false);
    void saveDraft({ name, email, message, ...change }).then((ok: boolean) => {
      if (pending === latestSave.current) setDraftWarning(!ok);
    });
  };
  const [honeypot, setHoneypot] = useState('');
  const [attachments, setAttachments] = useState<File[]>([]);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState<
    { type: 'success' | 'error'; message: string } | null
  >(null);
  const [submitting, setSubmitting] = useState(false);
  const [csrfToken, setCsrfToken] = useState('');
  const [fallback, setFallback] = useState(false);
  const [emailError, setEmailError] = useState('');
  const [messageError, setMessageError] = useState('');
  const [copyStatus, setCopyStatus] = useState('');
  const copy = async (text: string, label: string) => {
    const ok = await copyToClipboard(text);
    setCopyStatus(ok ? label + ' copied.' : 'Clipboard unavailable. Select the text and copy it manually.');
  };

  useEffect(() => {
    if (process.env.NEXT_PUBLIC_STATIC_EXPORT === 'true' || (!DEMO_MODE && !process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY)) {
      setFallback(true);
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    void (async () => {
      try {
        const res = await fetch('/api/contact', { credentials: 'same-origin', signal });
        const data = res.ok && await res.json();
        if (!signal.aborted && data?.csrfToken) {
          setCsrfToken(data.csrfToken);
          return;
        }
      } catch {
        // Keep the draft and offer a local email handoff.
      }
      if (!signal.aborted) setFallback(true);
    })();
    return () => controller.abort();
  }, []);

  const discardDraft = async () => {
    if (!window.confirm('Discard this draft and its attachment previews? The original files will stay on your device.')) return;
    const pending = ++latestSave.current;
    setAttachments([]);
    setHoneypot('');
    setEmailError('');
    setMessageError('');
    setError('');
    setCopyStatus('');
    setBanner(null);
    setDraftWarning(false);
    setDiscardFailed(false);
    const saved = await saveDraft({ name: '', email: '', message: '' });
    if (pending === latestSave.current) setDiscardFailed(!saved);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError('');
    setBanner(null);
    setEmailError('');
    setMessageError('');

    const emailResult = contactSchema.shape.email.safeParse(email);
    const messageResult = contactSchema.shape.message.safeParse(message);
    let hasValidationError = false;
    if (!emailResult.success) {
      setEmailError('Invalid email');
      hasValidationError = true;
    }
    if (!messageResult.success) {
      setMessageError('1-1000 chars');
      hasValidationError = true;
    }
    if (hasValidationError) {
      setBanner({ type: 'error', message: 'Failed to send' });
      setSubmitting(false);
      return;
    }
    const totalSize = attachments.reduce((s, f) => s + f.size, 0);
    if (totalSize > MAX_TOTAL_ATTACHMENT_SIZE) {
      setError(
        `Attachments exceed the ${
          MAX_TOTAL_ATTACHMENT_SIZE / (1024 * 1024)
        }MB total limit.`
      );
      setBanner({ type: 'error', message: 'Failed to send' });
      setSubmitting(false);
      return;
    }
    if (fallback || attachments.length) {
      setSubmitting(false);
      openMailto(EMAIL, 'Portfolio enquiry', message);
      return;
    }
    let recaptchaToken = '';
    const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || '';
    let shouldFallback = false;
    if (DEMO_MODE) {
      recaptchaToken = 'demo';
      shouldFallback = false;
    } else if (!shouldFallback && siteKey && (window as any).grecaptcha) {
      recaptchaToken = await getRecaptchaToken(siteKey);
      if (!recaptchaToken) shouldFallback = true;
    } else {
      shouldFallback = true;
    }
    if (shouldFallback) {
      setFallback(true);
      setError('Email service unavailable. Use the options above.');
      setBanner({ type: 'error', message: 'Failed to send' });
      setSubmitting(false);
      return;
    }
    const result = await processContactForm({
      name,
      email,
      message,
      honeypot,
      csrfToken,
      recaptchaToken,
    });
    if (result.success && DEMO_MODE) {
      setBanner({ type: 'success', message: 'Demo complete. Nothing was sent or stored.' });
    } else if (result.success) {
      setBanner({ type: 'success', message: 'Message sent' });
      updateDraft({ name: '', email: '', message: '' });
      setHoneypot('');
    } else {
      const msg = result.error || 'Submission failed';
      setError(msg);
      setBanner({ type: 'error', message: msg });
      if (
        result.code === 'server_not_configured' || result.code === 'storage_failed' ||
        result.error?.toLowerCase().includes('captcha') ||
        result.error === 'Submission failed'
      ) {
        setFallback(true);
      }
    }
    setSubmitting(false);
  };

  return (
    <div className="relative h-full min-w-0 overflow-auto bg-slate-950 text-white p-4">
      <div className="mx-auto max-w-xl">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 pb-3">
        <h1 className="text-xl font-semibold">Contact</h1>
        <a href={`mailto:${EMAIL}`} className="inline-flex items-center gap-2 rounded-lg border border-sky-400/40 px-3 py-2 text-sm text-sky-200 hover:bg-sky-950">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
            <rect x="2" y="4" width="20" height="16" rx="3" /><path d="m3 6 9 7 9-7" />
          </svg>
          Email Alex
        </a>
      </header>
      {banner && (
        <div
          role={banner.type === 'success' ? 'status' : 'alert'}
          className={`mb-4 rounded p-3 text-sm ${
            banner.type === 'success' ? 'bg-green-600' : 'bg-red-600'
          }`}
        >
          {banner.message}
        </div>
      )}
      {fallback && (
        <div className="mb-5 rounded-lg border border-sky-300/20 bg-sky-950/60 p-3 text-sm">
          <p>Direct submission is unavailable. Compose your message here and send it in your email app.</p>
          <p className="mt-1 select-text break-all font-medium text-sky-100">{EMAIL}</p>
          <div className="mt-1 flex flex-wrap gap-x-3 text-sky-200 [&_button]:py-1.5">
          <button
            type="button"
            onClick={() => void copy(EMAIL, 'Address')}
            className="underline mr-2"
          >
            Copy address
          </button>
          <button
            type="button"
            disabled={!message}
            onClick={() => void copy(message, 'Message')}
            className="underline disabled:opacity-50"
          >
            Copy message
          </button>
          <button
            type="button"
            onClick={() => openMailto(EMAIL, '', message)}
            className="underline"
          >
            Open email app
          </button>
          </div>
          {copyStatus && <p role="status" className="mt-1 text-slate-100">{copyStatus}</p>}
        </div>
      )}
      {discardFailed && (
        <p role="alert" className="mb-2 text-amber-300">
          The fields are clear, but the saved draft could not be erased. It may reappear on reopening. Retry Discard draft when storage is available.
        </p>
      )}
      {draftWarning && <p role="status">Draft storage unavailable. Copy your message before closing.</p>}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="relative">
          <input
            disabled={!ready || submitting}
            id="contact-name"
            autoComplete="name"
            maxLength={100}
            aria-label="Name"
            className="peer w-full rounded border border-gray-700 bg-gray-800 px-3 py-3 text-white focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500"
            value={name}
            onChange={(e) => updateDraft({ name: e.target.value })}
            required
            placeholder=" "
          />
          <label
            htmlFor="contact-name"
            className="absolute left-3 -top-2 bg-gray-800 px-1 text-xs text-gray-400 transition-all peer-placeholder-shown:top-3 peer-placeholder-shown:text-base peer-focus:-top-2 peer-focus:text-xs peer-focus:text-blue-400"
          >
            Name
          </label>
        </div>
        <div className="relative">
          <input
            disabled={!ready || submitting}
            id="contact-email"
            autoComplete="email"
            aria-label="Email"
            type="email"
            className="peer w-full rounded border border-gray-700 bg-gray-800 px-3 py-3 text-white focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500"
            value={email}
            onChange={(e) => updateDraft({ email: e.target.value })}
            required
            aria-invalid={!!emailError}
            aria-describedby={emailError ? 'contact-email-error' : undefined}
            placeholder=" "
          />
          <label
            htmlFor="contact-email"
            className="absolute left-3 -top-2 bg-gray-800 px-1 text-xs text-gray-400 transition-all peer-placeholder-shown:top-3 peer-placeholder-shown:text-base peer-focus:-top-2 peer-focus:text-xs peer-focus:text-blue-400"
          >
            Email
          </label>
          {emailError && (
            <FormError id="contact-email-error" className="mt-3">
              {emailError}
            </FormError>
          )}
        </div>
        <div className="relative">
          <textarea
            disabled={!ready || submitting}
            id="contact-message"
            aria-label="Message"
            className="peer w-full rounded border border-gray-700 bg-gray-800 px-3 py-3 text-white focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500"
            rows={4}
            value={message}
            onChange={(e) => { setCopyStatus(''); updateDraft({ message: e.target.value }); }}
            required
            aria-invalid={!!messageError}
            aria-describedby={messageError ? 'contact-message-error' : undefined}
            placeholder=" "
          />
          <label
            htmlFor="contact-message"
            className="absolute left-3 -top-2 bg-gray-800 px-1 text-xs text-gray-400 transition-all peer-placeholder-shown:top-3 peer-placeholder-shown:text-base peer-focus:-top-2 peer-focus:text-xs peer-focus:text-blue-400"
          >
            Message
          </label>
          <p className={`text-right text-xs tabular-nums ${message.length > 1000 ? 'text-amber-300' : 'text-slate-300'}`}>{message.length} / 1000</p>
          {messageError && (
            <FormError id="contact-message-error" className="mt-3">
              {messageError}
            </FormError>
          )}
        </div>
        <p className="text-sm text-gray-300">Files are previewed locally. Attach them in your email app before sending.</p>
        <AttachmentUploader
          attachments={attachments}
          setAttachments={setAttachments}
          onError={setError}
        />
        <AttachmentCarousel
          attachments={attachments}
          onRemove={(i) =>
            setAttachments((prev) => prev.filter((_, idx) => idx !== i))
          }
        />
        <input
          type="text"
          value={honeypot}
          aria-label="Leave this field empty"
          aria-hidden="true"
          onChange={(e) => setHoneypot(e.target.value)}
          className="hidden"
          tabIndex={-1}
          autoComplete="off"
        />
        {error && <FormError className="mt-3">{error}</FormError>}
        <button
          type="submit"
          disabled={submitting || !ready || (!fallback && !csrfToken)}
          className="flex min-h-11 w-full items-center justify-center rounded-lg bg-sky-300 px-4 py-2 font-semibold text-slate-950 hover:bg-sky-200 disabled:opacity-50"
        >
          {submitting ? (
            <span role="status">Sending…</span>
          ) : (
            fallback || attachments.length ? 'Compose email' : DEMO_MODE ? 'Test form' : 'Send'
          )}
        </button>
        <button
          type="button"
          className="rounded-lg border border-white/20 px-4 py-2 text-sm text-gray-200 hover:bg-white/10 disabled:opacity-50"
          disabled={!ready || submitting || !(name || email || message || attachments.length || discardFailed)}
          onClick={() => void discardDraft()}
        >
          Discard draft
        </button>
      </form>
      </div>
    </div>
  );
};

export default ContactApp;
