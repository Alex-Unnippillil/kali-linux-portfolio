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
  const [frozen, setFrozen] = useState<string | null>(null);
  const visibleLogs = frozen ?? logs;
  const [sample, setSample] = useState(false);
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
    if (sample) clearOutput();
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
    if (frozen === null && autoScroll && outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [visibleLogs, frozen, autoScroll]);

  useEffect(() => {
    if (!sample) return;
    const remaining = ['[00:03] 22.0 °C   47% RH', '[00:04] 22.1 °C   46% RH', '[00:05] Sample complete'];
    const timers = remaining.map((line, index) => setTimeout(() => {
      const next = '\r\n' + line;
      setLogs(previous => previous + next);
      setBytesReceived(previous => previous + new TextEncoder().encode(next).byteLength);
    }, (index + 1) * 1000));
    return () => timers.forEach(clearTimeout);
  }, [sample]);

  const showSample = () => {
    const lines = ['[00:00] Sensor ready', '[00:01] 21.8 °C   48% RH', '[00:02] 21.9 °C   47% RH'].join('\r\n');
    setSample(true);
    setLogs(lines);
    setBytesReceived(new TextEncoder().encode(lines).byteLength);
    setError('');
  };

  const clearOutput = () => {
    setSample(false);
    setFrozen(null);
    setLogs('');
    setBytesReceived(0);
  };

  return (
    <div className="flex h-full w-full flex-col overflow-auto bg-[#091321] p-3 text-emerald-300 font-mono">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {!port ? (
          <button
            onClick={connect}
            disabled={!supported || busy}
            className="rounded-md bg-sky-300 px-3 py-2 text-slate-950 font-semibold hover:bg-sky-200 disabled:opacity-50"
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
          onClick={() => setFrozen(frozen === null ? logs : null)}
          disabled={!logs && !port && frozen === null}
          className="rounded-md bg-slate-700 px-3 py-2 text-white hover:bg-slate-600 disabled:opacity-50"
        >
          {frozen === null ? 'Pause display' : 'Resume display'}
        </button>
        <button
          onClick={clearOutput}
          className="rounded-md bg-slate-700 px-3 py-2 text-white hover:bg-slate-600"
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
        <span role="status">Status: {sample ? 'Sample data' : port ? 'Connected' : 'Disconnected'}{frozen !== null && ' · Display paused'}</span>
        <span>Baud: {baudRate}</span>
        <span>Bytes received: {bytesReceived}</span>
      </div>
      {!supported && (
        <p className="mb-2 text-sm text-yellow-400">
          Web Serial API not supported in this browser.
        </p>
      )}
      {error && <FormError className="mb-2 mt-0">{error}</FormError>}
      {!logs && !port && !busy && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-slate-300">
          <span>Preview sensor readings without a device.</span>
          <button onClick={showSample} className="rounded-md border border-sky-400/60 px-3 py-2 text-sky-200 hover:bg-slate-800">Load sample</button>
        </div>
      )}
      <pre
        aria-label="Serial output"
        tabIndex={0}
        ref={outputRef}
        className="min-h-24 flex-1 overflow-auto whitespace-pre-wrap break-words rounded border border-green-900/70 bg-black/80 p-2"
      >
        {visibleLogs || 'No data'}
      </pre>
    </div>
  );
};

export default SerialTerminalApp;
export const displaySerialTerminal = () => <SerialTerminalApp />;
