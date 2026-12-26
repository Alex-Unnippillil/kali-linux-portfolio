import React from 'react';

export const manifestLimit = 64 * 1024;
export const logLimit = 1024 * 1024;

export function exceedsLimit(text: string, limit: number) {
  return text.length > limit || new TextEncoder().encode(text).length > limit;
}

type InputProps = {
  kind: 'log' | 'manifest';
  disabled: boolean;
  setReading: (reading: boolean) => void;
  onLoad: (text: string) => void;
  onError: (message: string) => void;
};

/** A one-shot import. Clearing the input lets the same file be selected again. */
export function EvidenceInput({ kind, disabled, setReading, onLoad, onError }: InputProps) {
  const log = kind === 'log';
  const label = log ? 'Import log file' : 'Import manifest';
  return (
    <label>{label}
      <input type="file" aria-label={label} disabled={disabled}
        accept={log ? '.txt,.log,text/plain' : '.txt,.sha256,.sha256sum,text/plain'}
        onChange={async event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          if (file.size > (log ? logLimit : manifestLimit)) {
            onError(log ? 'The log exceeds 1 MiB.' : 'The manifest exceeds 64 KiB.');
            return;
          }
          setReading(true);
          try {
            const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
            if (text.includes('\0')) throw new Error('Binary input');
            onLoad(text);
          } catch {
            onError('Cannot import this file. Choose a readable UTF-8 text file.');
          } finally {
            setReading(false);
          }
        }} />
    </label>
  );
}
