import React, { useEffect, useRef, useState } from 'react';
import s from './Toolkit.module.css';
import c from './ReviewTools.module.css';

class ImageInputError extends Error {}

type Preview = {
  url: string;
  format: string;
  originalSize: number;
  copySize: number;
  width: number;
  height: number;
  stored?: [number, number];
};
const size = (bytes: number) => bytes.toLocaleString('en-US') + ' bytes';

async function formatOf(file: File) {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'JPEG';
  if (bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71) return 'PNG';
  const header = String.fromCharCode(...bytes);
  if (header.startsWith('RIFF') && header.endsWith('WEBP')) return 'WebP';
  return null;
}

// Read only the encoded frame size. The browser applies orientation when
// decoding. Skip metadata segments without displaying their contents.
async function jpegFrame(file: File): Promise<[number, number] | undefined> {
  const view = new DataView(await file.slice(0, 1024 * 1024).arrayBuffer());
  let pos = 2;
  while (pos + 9 <= view.byteLength && view.getUint8(pos) === 255) {
    const marker = view.getUint8(pos + 1);
    if (marker === 0xda || marker === 0xd9) break;
    const length = view.getUint16(pos + 2);
    if (length < 2) break;
    if ([0xc0, 0xc1, 0xc2, 0xc3].includes(marker) && length >= 7) {
      return [view.getUint16(pos + 7), view.getUint16(pos + 5)];
    }
    pos += length + 2;
  }
}

function sample(ctx: CanvasRenderingContext2D) {
  const sky = ctx.createLinearGradient(0, 0, 0, 360);
  sky.addColorStop(0, '#2065bc');
  sky.addColorStop(1, '#92ebf9');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 640, 360);
  ctx.fillStyle = '#fff2bf';
  ctx.beginPath();
  ctx.arc(468, 108, 43, 0, Math.PI * 2);
  ctx.fill();
  ['#2879ab', '#175688', '#113656'].forEach((fill, i) => {
    ctx.beginPath();
    ctx.moveTo(0, 360);
    for (let x = 0; x <= 640; x += 40) {
      ctx.lineTo(x, 187 + i * 53 + 41 * Math.sin(x / 89 + i * 2.1) + 15 * Math.cos(x / 32));
    }
    ctx.lineTo(640, 360);
    ctx.fillStyle = fill;
    ctx.fill();
  });
}

async function prepare(file: File | null) {
  if (file && file.size > 12 * 1024 * 1024) throw new ImageInputError('Choose a file up to 12 MiB.');
  const format = file ? await formatOf(file) : 'PNG';
  if (!format) throw new ImageInputError('Choose a JPEG, PNG or WebP image.');
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new ImageInputError('Image processing requires canvas support in this browser.');
  const stored = format === 'JPEG' && file ? await jpegFrame(file) : undefined;
  if (file) {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    try {
      if (bitmap.width > 8192 || bitmap.height > 8192 || bitmap.width * bitmap.height > 16000000) {
        throw new ImageInputError('Choose a photo up to 16 megapixels and 8,192 pixels per side.');
      }
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      ctx.drawImage(bitmap, 0, 0);
    } finally {
      bitmap.close();
    }
  } else {
    canvas.width = 640;
    canvas.height = 360;
    sample(ctx);
  }
  const copy = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!copy) throw new ImageInputError('The PNG could not be created. Try a smaller image.');
  return { format, width: canvas.width, height: canvas.height, stored, copy };
}

export default function ReviewImage() {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    let url = '';
    setPreview(null);
    setError('');
    prepare(file).then(({ format, width, height, stored, copy }) => {
      if (!active) return;
      url = URL.createObjectURL(copy);
      setPreview({ format, width, height, stored, url, copySize: copy.size, originalSize: file?.size ?? copy.size });
    }).catch(reason => {
      if (!active) return;
      setError(reason instanceof ImageInputError ? reason.message : 'Unable to read this image. Try another JPEG, PNG or WebP.');
    });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);

  return (
    <div className={s.columns}>
      <section className={s.panel + ' ' + s.stack}>
        <div className={s.toolbar}>
          <h2>Image preview</h2>
          {file && <button type="button" onClick={() => {
            if (input.current) input.current.value = '';
            setFile(null);
          }}>Use sample</button>}
        </div>
        {error ? <p role="alert" className={s.warn}>{error}</p> : preview ?
          <img className={c.preview} alt={file ? 'Selected local image' : 'Sample mountain landscape'} src={preview.url} /> :
          <p role="status">Preparing the preview…</p>}
        <label>Choose a local image
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" aria-label="Choose a local image"
            onChange={e => {
              const selected = e.target.files?.[0];
              setFile(selected ?? null);
            }} />
        </label>
        <p className={s.muted}>JPEG, PNG or WebP · 12 MiB and 16 MP maximum. Files stay in this browser.</p>
      </section>
      <section className={s.panel + ' ' + s.stack}>
        <h2>{file?.name || 'Mountain sample.png'}</h2>
        {preview ? <>
          <dl className={c.properties}>
            <div><dt>Source format</dt><dd>{preview.format}</dd></div>
            <div><dt>Source dimensions</dt><dd>{preview.stored?.[0] ?? preview.width} × {preview.stored?.[1] ?? preview.height} px</dd></div>
            <div><dt>PNG dimensions</dt><dd>{preview.width} × {preview.height} px · {preview.stored && preview.stored[0] !== preview.width ? 'Rotated' : 'Same size'}</dd></div>
            <div><dt>Original size</dt><dd>{size(preview.originalSize)}</dd></div>
            <div><dt>PNG size</dt><dd>{size(preview.copySize)}</dd></div>
          </dl>
          <a className={s.primary + ' ' + c.download} download="private-copy.png" href={preview.url}>Download clean PNG</a>
        </> : <p className={s.muted}>A valid image is needed to prepare a copy.</p>}
        <p className={s.note}>The new PNG keeps one frame and omits original EXIF, GPS and comments. Check visible details before sharing.</p>
      </section>
    </div>
  );
}
