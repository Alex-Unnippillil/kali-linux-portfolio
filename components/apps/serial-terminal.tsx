import React, { useEffect, useState, useRef } from 'react';
import FormError from '../ui/FormError';

interface SerialPort {
  readonly readable: ReadableStream<Uint8Array> | null;
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
}

interface Serial {
  requestPort(): Promise<SerialPort>;
  addEventListener(type: 'disconnect', listener: (ev: Event & { readonly target: SerialPort }) => void): void;
  removeEventListener(type: 'disconnect', listener: (ev: Event & { readonly target: SerialPort }) => void): void;
}

type NavigatorSerial = Navigator & { serial: Serial };

const SerialTerminalApp: React.FC = () => {
  const supported = typeof navigator !== 'undefined' && 'serial' in navigator;
  const [port, setPort] = useState<SerialPort | null>(null);
  const [logs, setLogs] = useState('');
  const [baudRate, setBaudRate] = useState(9600);
  const [bytesReceived, setBytesReceived] = useState(0);
  const [autoScroll, setAutoScroll] = useState(true);
  const [error, setError] = useState('');
  const mounted = useRef(false);
  const opening = useRef(false);
  const [busy, setBusy] = useState(false);
  const readerRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null);
  const outputRef = useRef<HTMLPreElement | null>(null);
  const maxLogChars = 8000;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      void readerRef.current?.cancel().catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (!supported || !port) return;
    const handleDisconnect = (e: Event & { readonly target: SerialPort }) => {
      if (e.target !== port) return;
      setError('Device disconnected.');
      void readerRef.current?.cancel().catch(() => {});
    };
    const nav = navigator as NavigatorSerial;
    nav.serial.addEventListener('disconnect', handleDisconnect);
    return () => nav.serial.removeEventListener('disconnect', handleDisconnect);
  }, [supported, port]);

  const readLoop = async (p: SerialPort) => {
    // The same task owns the read lock and port, including during cancellation.
    // Decode across chunk boundaries and count bytes before converting to text.
    try {
      if (!mounted.current) return;
      if (!p.readable) throw new Error('The port does not provide a readable stream.');
      const decoder = new TextDecoder();
      const reader = p.readable.getReader();
      readerRef.current = reader;
      setPort(p);
      setBusy(false);
      while (mounted.current) {
        const { value, done } = await reader.read();
        if (!mounted.current) break;
        const text = done ? decoder.decode() : decoder.decode(value, { stream: true });
        if (text) setLogs(previous => (previous + text).slice(-maxLogChars));
        if (done) break;
        setBytesReceived(previous => previous + value.byteLength);
      }
    } catch {
      if (mounted.current) setError('Unable to read from this port. Check the connection.');
    } finally {
      readerRef.current?.releaseLock();
      readerRef.current = null;
      try {
        await p.close();
      } catch {
        if (mounted.current) setError('Could not close the serial port cleanly.');
      }
      if (mounted.current) setPort(null);
    }
  };

  const connect = async () => {
    if (!supported || opening.current) return;
    opening.current = true;
    setBusy(true);
    setError('');
    try {
      const p = await (navigator as NavigatorSerial).serial.requestPort();
      if (!mounted.current) return;
      await p.open({ baudRate });
      await readLoop(p);
    } catch (err) {
      if (!mounted.current) return;
      const e = err as DOMException;
      if (e.name === 'NotAllowedError') {
        setError('Permission to access serial port was denied.');
      } else if (e.name === 'NotFoundError') {
        setError('No port selected.');
      } else {
        setError(e.message || 'Failed to open serial port.');
      }
    } finally {
      opening.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const disconnect = async () => {
    setBusy(true);
    try {
      await readerRef.current?.cancel();
    } catch {
      if (mounted.current) setError('Unable to stop reading the port.');
    }
  };

  useEffect(() => {
    if (autoScroll && outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [logs, autoScroll]);

  const clearOutput = () => {
    setLogs('');
    setBytesReceived(0);
  };

  return (
    <div className="relative h-full w-full overflow-auto bg-black p-4 text-green-400 font-mono">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {!port ? (
          <button
            onClick={connect}
            disabled={!supported || busy}
            className="rounded bg-gray-700 px-2 py-1 text-white disabled:opacity-50"
          >
            {busy ? 'Connecting…' : 'Connect'}
          </button>
        ) : (
          <button
            onClick={disconnect}
            disabled={busy}
            className="rounded bg-red-700 px-2 py-1 text-white"
          >
            Disconnect
          </button>
        )}
        <button
          onClick={clearOutput}
          className="rounded bg-gray-800 px-2 py-1 text-white"
        >
          Clear Output
        </button>
        <label htmlFor="baudRate" className="text-xs text-green-200">
          Baud
        </label>
        <select
          id="baudRate"
          value={baudRate}
          onChange={(event) => setBaudRate(Number(event.target.value))}
          disabled={busy || Boolean(port)}
          className="rounded border border-green-700 bg-black px-2 py-1 text-xs text-green-200 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {[9600, 19200, 38400, 57600, 115200].map((rate) => (
            <option key={rate} value={rate}>
              {rate}
            </option>
          ))}
        </select>
        <label className="ml-1 inline-flex items-center gap-1 text-xs text-green-200">
          <input
            type="checkbox"
            aria-label="Auto-scroll output"
            checked={autoScroll}
            onChange={(event) => setAutoScroll(event.target.checked)}
          />
          Auto-scroll
        </label>
      </div>
      <div className="mb-2 flex flex-wrap items-center gap-3 text-xs text-green-300">
        <span>Status: {port ? 'Connected' : 'Disconnected'}</span>
        <span>Baud: {baudRate}</span>
        <span>Bytes received: {bytesReceived}</span>
      </div>
      {!supported && (
        <p className="mb-2 text-sm text-yellow-400">
          Web Serial API not supported in this browser.
        </p>
      )}
      {error && <FormError className="mb-2 mt-0">{error}</FormError>}
      <pre
        ref={outputRef}
        className="h-[calc(100%-7rem)] overflow-auto whitespace-pre-wrap break-words rounded border border-green-900/70 bg-black/80 p-2"
      >
        {logs || 'No data'}
      </pre>
    </div>
  );
};

export default SerialTerminalApp;
export const displaySerialTerminal = () => <SerialTerminalApp />;
