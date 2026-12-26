import React, { useEffect, useRef, useState } from 'react';

interface Props {
  onResult: (text: string) => void;
  /** Local PNG data URL produced by the generator, decoded like a user upload. */
  initialImage?: string;
}

const Scan: React.FC<Props> = ({ onResult, initialImage }) => {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | string | null>(initialImage?.startsWith('data:image/png;') ? initialImage : null);
  const [preview, setPreview] = useState('');
  const [message, setMessage] = useState('');

  const choose = (next?: File) => {
    if (!next) return;
    onResult('');
    setPreview('');
    if (!next.type.startsWith('image/')) {
      setFile(null);
      setMessage('Choose an image file.');
      return;
    }
    setMessage('Reading image…');
    setFile(next);
  };

  useEffect(() => {
    if (!file) return;
    let active = true;
    const url = typeof file === 'string' ? file : URL.createObjectURL(file);
    setMessage('Reading image…');
    setPreview(url);
    const decode = async () => {
      const image = new Image();
      image.src = url;
      await image.decode();
      if (!active) return;
      // Native detection may support other barcode formats but not QR.
      if ('BarcodeDetector' in window) {
        try {
          const detector = new (window as any).BarcodeDetector({ formats: ['qr_code'] });
          const codes = await detector.detect(image);
          if (!active) return;
          if (codes[0]?.rawValue) return codes[0].rawValue as string;
        } catch {
          // Fall through to the bundled QR decoder.
        }
      }
      const { default: jsQR } = await import('jsqr');
      if (!active) return;
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 2048 / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Image processing unavailable');
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      return jsQR(pixels.data, canvas.width, canvas.height)?.data;
    };

    decode().then(text => {
      if (!active) return;
      setMessage(text ? 'QR code decoded' : 'No QR code found');
      if (text) onResult(text);
    }).catch(() => {
      if (active) setMessage('Unable to read this image. Try a PNG or JPEG.');
    });
    return () => {
      active = false;
      if (typeof file !== 'string') URL.revokeObjectURL(url);
    };
  }, [file, onResult]);

  return (
    <div
      onDragOver={event => event.preventDefault()}
      onDrop={event => { event.preventDefault(); choose(event.dataTransfer.files[0]); }}
      className="flex min-h-36 w-full flex-1 flex-col items-center justify-center gap-2 overflow-auto rounded-xl border-2 border-dashed border-slate-500 bg-slate-900 p-3 text-center text-sm text-slate-100"
    >
      {preview ? <img src={preview} alt="Selected QR image" className="min-h-0 max-h-32 max-w-full object-contain" /> : <p>Drop a QR image here</p>}
      <input
        ref={input} aria-label="QR image file" type="file" accept="image/*" hidden
        onChange={event => { choose(event.currentTarget.files?.[0]); event.currentTarget.value = ''; }}
      />
      <button type="button" className="min-h-10 rounded-lg border border-sky-500 px-4 text-sky-200 hover:bg-sky-950 focus-visible:ring-2" onClick={() => input.current?.click()}>
        Choose image
      </button>
      <p role="status" className="text-xs text-slate-300">{message}</p>
    </div>
  );
};

export default Scan;
