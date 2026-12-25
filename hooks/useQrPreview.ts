import { useEffect, useRef, useState } from 'react';
import QRCode, { type QRCodeRenderersOptions } from 'qrcode';

const empty = { png: '', svg: '', error: '' };

export default function useQrPreview(text: string, opts: QRCodeRenderersOptions, enabled = true) {
  const [preview, setPreview] = useState(empty);
  const worker = useRef<Worker | null>(null);
  const sequence = useRef(0);

  useEffect(() => {
    if (!enabled || typeof Worker !== 'function' || typeof OffscreenCanvas !== 'function') return;
    try {
      worker.current = new Worker(new URL('../workers/qrEncode.worker.ts', import.meta.url));
    } catch {
      return;
    }
    return () => {
      worker.current?.terminate();
      worker.current = null;
    };
  }, [enabled]);

  useEffect(() => {
    const id = ++sequence.current;
    const value = text || ' ';
    let active = true;
    setPreview(empty);
    if (!enabled) return;
    const encodeLocally = async () => {
      try {
        const [png, svg] = await Promise.all([
          QRCode.toDataURL(value, opts),
          QRCode.toString(value, { ...opts, type: 'svg' }),
        ]);
        if (active) setPreview({ png, svg, error: '' });
      } catch {
        if (active) setPreview({ ...empty, error: 'Could not generate QR. Try shorter content.' });
      }
    };
    const timeout = setTimeout(() => {
      const current = worker.current;
      if (!current) {
        void encodeLocally();
        return;
      }
      current.onmessage = ({ data }) => {
        if (!active || data.id !== id) return;
        if (data.png && data.svg) setPreview({ png: data.png, svg: data.svg, error: '' });
        else void encodeLocally();
      };
      current.onerror = () => {
        current.terminate();
        worker.current = null;
        if (active) void encodeLocally();
      };
      current.postMessage({ id, text: value, opts });
    }, 200);
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [enabled, opts, text]);

  return preview;
}
