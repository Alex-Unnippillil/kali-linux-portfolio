import React, { useState, useRef, useEffect, useCallback } from 'react';
import DOMPurify from 'dompurify';

const escapeText = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

// Preset character sets and color palettes
const presetCharSets = {
  standard: '@#S%?*+;:,.',
  blocks: '█▓▒░ ',
  binary: '01',
};

const palettes = {
  grayscale: [
    [0, 0, 0],
    [85, 85, 85],
    [170, 170, 170],
    [255, 255, 255],
  ],
  ansi16: [
    [0, 0, 0],
    [128, 0, 0],
    [0, 128, 0],
    [128, 128, 0],
    [0, 0, 128],
    [128, 0, 128],
    [0, 128, 128],
    [192, 192, 192],
    [128, 128, 128],
    [255, 0, 0],
    [0, 255, 0],
    [255, 255, 0],
    [0, 0, 255],
    [255, 0, 255],
    [0, 255, 255],
    [255, 255, 255],
  ],
};

export default function AsciiArt() {
  const [asciiHtml, setAsciiHtml] = useState('');
  const [plainAscii, setPlainAscii] = useState('');
  const [ansiAscii, setAnsiAscii] = useState('');
  const [charSet, setCharSet] = useState(presetCharSets.standard);
  const [message, setMessage] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [paletteName, setPaletteName] = useState('grayscale');
  const [cellSize, setCellSize] = useState(8);
  const [useColor, setUseColor] = useState(true);
  const [altText, setAltText] = useState('');
  const [typingMode, setTypingMode] = useState(false);
  const [contrast, setContrast] = useState(1);
  const [brightness, setBrightness] = useState(0);
  const [density, setDensity] = useState(presetCharSets.standard.length);
  const [imgSrc, setImgSrc] = useState(null);
  const [font, setFont] = useState('monospace');
  const undoStack = useRef([]);
  const redoStack = useRef([]);
  const [colors, setColors] = useState(null);
  const canvasRef = useRef(null);
  const editorRef = useRef(null);
  const [imageFile, setImageFile] = useState(null);
  const frameRef = useRef(null);
  const prefersReducedMotion = useRef(false);
  const fonts = ['monospace', 'Courier New', 'Fira Code'];

  // Load saved preferences
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const savedSet = window.localStorage.getItem('ascii_char_set');
      const savedPalette = window.localStorage.getItem('ascii_palette');
      if (savedSet) setCharSet(savedSet);
      if (savedPalette && Object.hasOwn(palettes, savedPalette)) setPaletteName(savedPalette);
      setLoaded(true);
    } catch {
      setMessage('Preferences are unavailable. Changes will last for this session.');
    }
    prefersReducedMotion.current = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem('ascii_char_set', charSet);
      window.localStorage.setItem('ascii_palette', paletteName);
    } catch {
      setMessage('Could not save preferences on this device.');
    }
  }, [charSet, paletteName, loaded]);

  useEffect(() => {
    if (!imageFile) {
      setImgSrc(null);
      return;
    }
    const url = URL.createObjectURL(imageFile);
    setImgSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  // Preload default font
  useEffect(() => {
    if (document?.fonts) document.fonts.load('10px monospace');
  }, []);

  useEffect(() => {
    if (font !== 'monospace' && document?.fonts) {
      document.fonts.load(`10px ${font}`);
    }
  }, [font]);

  // Canvas will be used for processing and exporting

  const processFile = useCallback(async (isCurrent) => {
    if (!imageFile || !charSet || cellSize < 4 || cellSize > 32 || !Number.isInteger(cellSize)) return;
    const chars = Array.from(charSet);
    const count = Math.min(chars.length, Math.max(density, 2));
    const effectiveCharSet = Array.from({ length: count }, (_, i) =>
      chars[Math.round(i * (chars.length - 1) / Math.max(count - 1, 1))],
    );
    const bitmap = await createImageBitmap(imageFile);
    const width = Math.max(1, Math.floor(bitmap.width / cellSize));
    const height = Math.max(1, Math.floor(bitmap.height / cellSize));
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    try {
      if (!isCurrent() || !ctx) return;
      if (bitmap.width * bitmap.height > 4_000_000) {
        setMessage('Choose an image up to four megapixels.');
        return;
      }
      canvas.width = width;
      canvas.height = height;
      ctx.drawImage(bitmap, 0, 0, width, height);
    } finally {
      bitmap.close();
    }
    setMessage('');
    setColors(null);
    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;
    const colorsArr = new Uint8ClampedArray(width * height * 3);
    const gray = new Float32Array(width * height);

    for (let i = 0; i < width * height; i += 1) {
      const idx = i * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      let val = 0.299 * r + 0.587 * g + 0.114 * b;
      val += brightness;
      val = (val - 128) * contrast + 128;
      gray[i] = Math.max(0, Math.min(255, val));
    }

    const paletteArr = palettes[paletteName] || [];
    const mapToPalette = (r, g, b) => {
      if (!paletteArr.length) return [r, g, b];
      let best = paletteArr[0];
      let bestDist = Infinity;
      for (let i = 0; i < paletteArr.length; i += 1) {
        const p = paletteArr[i];
        const dr = r - p[0];
        const dg = g - p[1];
        const db = b - p[2];
        const dist = dr * dr + dg * dg + db * db;
        if (dist < bestDist) {
          bestDist = dist;
          best = p;
        }
      }
      return best;
    };

    setPlainAscii('');
    setAsciiHtml('');
    setAnsiAscii('');

    let y = 0;
    const step = () => {
      const start = performance.now();
      let plainChunk = '';
      let htmlChunk = '';
      let ansiChunk = '';
      while (y < height && performance.now() - start < 16) {
        let plainRow = '';
        let htmlRow = '';
        let ansiRow = '';
        for (let x = 0; x < width; x += 1) {
          const idx = y * width + x;
          // Diffused error can push a channel outside the valid intensity range.
          const gx = Math.max(0, Math.min(255, gray[idx]));
          const charIndex = Math.round((gx / 255) * (effectiveCharSet.length - 1));
          const newPixel = (charIndex / Math.max(1, effectiveCharSet.length - 1)) * 255;
          const error = gx - newPixel;
          if (x + 1 < width) gray[idx + 1] += error * (7 / 16);
          if (y + 1 < height) {
            if (x > 0) gray[idx + width - 1] += error * (3 / 16);
            gray[idx + width] += error * (5 / 16);
            if (x + 1 < width) gray[idx + width + 1] += error * (1 / 16);
          }
          const pixelIndex = idx * 4;
          let r = data[pixelIndex];
          let g = data[pixelIndex + 1];
          let b = data[pixelIndex + 2];
          [r, g, b] = mapToPalette(r, g, b);
          const cIdx = idx * 3;
          colorsArr[cIdx] = r;
          colorsArr[cIdx + 1] = g;
          colorsArr[cIdx + 2] = b;
          const ch = effectiveCharSet[effectiveCharSet.length - 1 - charIndex];
          plainRow += ch;
          if (useColor) {
            htmlRow += `<span style="color: rgb(${r},${g},${b})">${escapeText(ch)}</span>`;
            ansiRow += `\u001b[38;2;${r};${g};${b}m${ch}`;
          } else {
            htmlRow += escapeText(ch);
            ansiRow += ch;
          }
        }
        plainChunk += `${plainRow}\n`;
        htmlChunk += `${htmlRow}<br/>`;
        ansiChunk += `${ansiRow}\u001b[0m\n`;
        y += 1;
      }
      if (plainChunk) {
        setPlainAscii((p) => p + plainChunk);
        setAsciiHtml((h) => h + DOMPurify.sanitize(htmlChunk));
        setAnsiAscii((a) => a + ansiChunk);
      }
      if (y < height) {
        frameRef.current = requestAnimationFrame(step);
      } else {
        const update = () => {
          setColors({ data: colorsArr, width, height });
          setAltText(`ASCII art ${width}x${height}`);
        };
        if (prefersReducedMotion.current) {
          update();
        } else {
          frameRef.current = requestAnimationFrame(update);
        }
      }
    };
    frameRef.current = requestAnimationFrame(step);
  }, [imageFile, charSet, density, cellSize, paletteName, useColor, contrast, brightness]);

  const validSize = Number.isInteger(cellSize) && cellSize >= 4 && cellSize <= 32;
  const dimensions = React.useMemo(() => {
    if (!plainAscii) return { width: 0, lines: 0 };
    const lines = plainAscii.replace(/\r?\n$/, '').split(/\r?\n/);
    const width = lines.reduce((longest, line) => Math.max(longest, Array.from(line).length), 0);
    return { width, lines: lines.length };
  }, [plainAscii]);
  const canExport = !!plainAscii && (!imageFile || (!!colors && validSize && !!charSet));

  const handleFile = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = '';
    if (!file.type.startsWith('image/') || file.size > 2 * 1024 * 1024) {
      setMessage('Choose an image up to 2 MB.');
      return;
    }
    undoStack.current = [];
    redoStack.current = [];
    setTypingMode(false);
    setMessage('');
    setImageFile(file);
  };

  useEffect(() => {
    let active = true;
    if (imageFile) {
      setColors(null);
      setPlainAscii('');
      setAsciiHtml('');
      setAnsiAscii('');
      setAltText('');
    }
    void processFile(() => active).catch(() => {
      if (active) setMessage('This image could not be processed. Choose a different image.');
    });
    return () => {
      active = false;
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    };
  }, [processFile, imageFile]);

  const copyAscii = async () => {
    try {
      await navigator.clipboard.writeText(plainAscii);
      setMessage('Copied text.');
    } catch {
      setMessage('Clipboard unavailable. Select the output and copy manually.');
    }
  };

  const downloadAnsi = useCallback(() => {
    if (!ansiAscii) return;
    const blob = new Blob([ansiAscii], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ascii-art.ans';
    link.click();
    URL.revokeObjectURL(url);
  }, [ansiAscii]);

  const downloadTxt = useCallback(() => {
    if (!plainAscii) return;
    const blob = new Blob([plainAscii], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ascii-art.txt';
    link.click();
    URL.revokeObjectURL(url);
  }, [plainAscii]);

  const downloadPng = useCallback(async () => {
    if (!plainAscii || cellSize < 4 || cellSize > 32) return;
    const lines = plainAscii.replace(/\n$/, '').split('\n').map(line => Array.from(line));
    const width = colors?.width ?? lines.reduce((max, line) => Math.max(max, line.length), 1);
    const height = colors?.height ?? lines.length;
    if (width * height * cellSize * cellSize > 16_000_000) {
      setMessage('This image is too large to export. Reduce the cell size or text length.');
      return;
    }
    const canvas = canvasRef.current;
    canvas.width = width * cellSize;
    canvas.height = height * cellSize;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (document?.fonts) {
      await document.fonts.load(`${cellSize}px ${font}`);
    }
    ctx.font = `${cellSize}px ${font}`;
    ctx.textBaseline = 'top';
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const cIdx = (y * width + x) * 3;
        ctx.fillStyle = useColor && colors
          ? `rgb(${colors.data[cIdx]},${colors.data[cIdx + 1]},${colors.data[cIdx + 2]})`
          : '#FFFFFF';
        const ch = lines[y]?.[x] ?? ' ';
        ctx.fillText(ch, x * cellSize, y * cellSize);
      }
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    for (let x = 0; x <= width; x += 1) {
      ctx.beginPath();
      ctx.moveTo(x * cellSize + 0.5, 0);
      ctx.lineTo(x * cellSize + 0.5, height * cellSize);
      ctx.stroke();
    }
    for (let y = 0; y <= height; y += 1) {
      ctx.beginPath();
      ctx.moveTo(0, y * cellSize + 0.5);
      ctx.lineTo(width * cellSize, y * cellSize + 0.5);
      ctx.stroke();
    }
    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = 'ascii-art.png';
    link.click();
  }, [plainAscii, colors, cellSize, useColor, font]);

  // Typing mode handlers
  const toggleTypingMode = () => {
    setMessage('');
    setTypingMode(!typingMode);
    setAltText('Custom ASCII art typing mode');
  };

  const applyText = (text) => {
    setImageFile(null);
    setColors(null);
    setPlainAscii(text);
    setAnsiAscii(text);
    setAsciiHtml(escapeText(text).replace(/\n/g, '<br/>'));
  };

  const handleEditorChange = (e) => {
    undoStack.current.push(plainAscii);
    redoStack.current = [];
    applyText(e.target.value);
  };

  const undo = () => {
    if (!undoStack.current.length) return;
    redoStack.current.push(plainAscii);
    const prev = undoStack.current.pop();
    applyText(prev);
  };

  const redo = () => {
    if (!redoStack.current.length) return;
    undoStack.current.push(plainAscii);
    const next = redoStack.current.pop();
    applyText(next);
  };

  const handleEditorKeyDown = (e) => {
    if (e.ctrlKey || e.metaKey) {
      if (e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
      } else if (e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      }
    }
  };

  const playAltText = () => {
    if (!altText) return;
    if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
      setMessage(altText);
      return;
    }
    const utter = new SpeechSynthesisUtterance(altText);
    window.speechSynthesis.speak(utter);
  };

  return (
    <div className="h-full w-full flex flex-col p-4 bg-slate-950 text-white overflow-auto accent-sky-400 [&_button]:min-h-9 [&_button:disabled]:opacity-40 [&_input]:min-w-0 [&_label]:max-w-full [&_select]:min-h-9 [&_select]:rounded-lg">
      <div className="mb-3 flex shrink-0 flex-wrap items-center gap-3 rounded-xl bg-slate-900 p-3 text-sm">
        <p className="w-full text-sky-200">Choose an image up to 2 MB and 4 megapixels, or start in Typing Mode.</p>
        <input
          type="file"
          accept="image/*"
          aria-label="Choose an image"
          onChange={handleFile}
          className="max-w-full file:rounded-lg file:bg-sky-300 file:border-0 file:px-3 file:py-2 file:mr-2"
        />
        <label className="flex items-center gap-2">
          Charset:
          <input
            type="text"
            aria-label="Charset"
            value={charSet}
            onChange={(e) =>
              setCharSet(e.target.value.slice(0, 256))
            }
            className="px-1 bg-gray-700"
          />
        </label>
        <label className="flex items-center gap-2">
          Preset:
          <select
            onChange={(e) => {
              const chars = presetCharSets[e.target.value];
              setCharSet(chars);
              setDensity(chars.length);
            }}
            className="bg-gray-700"
            value={Object.keys(presetCharSets).find(key => presetCharSets[key] === charSet) ?? 'custom'}
          >
            <option value="custom" disabled>Custom</option>
            {Object.keys(presetCharSets).map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2">
          Cell:
          <input
            type="number"
            min="4"
            max="32"
            aria-label="Cell size"
            value={cellSize}
            onChange={(e) => setCellSize(Number(e.target.value))}
            onBlur={() => setCellSize(Math.max(4, Math.min(32, Math.round(cellSize))))}
            className="w-16 px-1 bg-gray-700"
          />
        </label>
        <label className="flex items-center gap-2">
          Brightness:
          <input
            type="range"
            min="-100"
            max="100"
            step="10"
            value={brightness}
            onChange={(e) => setBrightness(Number(e.target.value))}
            className="w-24"
            aria-label="Brightness"
          />
        </label>
        <label className="flex items-center gap-2">
          Contrast:
          <input
            type="range"
            min="0.5"
            max="2"
            step="0.1"
            value={contrast}
            onChange={(e) => setContrast(Number(e.target.value))}
            className="w-24"
            aria-label="Contrast"
          />
        </label>
        <label className="flex items-center gap-2">
          Density:
          <input
            type="range"
            min="2"
            max={Math.max(2, Array.from(charSet).length)}
            value={Math.min(density, Math.max(2, Array.from(charSet).length))}
            onChange={(e) => setDensity(Number(e.target.value))}
            className="w-24"
            aria-label="Character density"
          />
        </label>
        <label className="flex items-center gap-2">
          Palette:
          <select
            value={paletteName}
            onChange={(e) => setPaletteName(e.target.value)}
            className="bg-gray-700"
          >
            {Object.keys(palettes).map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2">
          Font:
          <select
            value={font}
            onChange={(e) => setFont(e.target.value)}
            className="bg-gray-700"
          >
            {fonts.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2">
          Color
          <input
            type="checkbox"
            aria-label="Color"
            checked={useColor}
            onChange={(e) => setUseColor(e.target.checked)}
          />
        </label>
        <button
          type="button"
          onClick={copyAscii}
          disabled={!canExport}
          className="px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded"
        >
          Copy Text
        </button>
        <button
          type="button"
          onClick={downloadAnsi}
          disabled={!canExport}
          className="px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded"
        >
          ANSI
        </button>
        <button
          type="button"
          onClick={downloadTxt}
          disabled={!canExport}
          className="px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded"
        >
          TXT
        </button>
        <button
          type="button"
          onClick={downloadPng}
          disabled={!canExport || !validSize}
          className="px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded"
        >
          Export PNG
        </button>
        <button
          type="button"
          onClick={toggleTypingMode}
          className="px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded"
        >
          {typingMode ? 'Image Mode' : 'Typing Mode'}
        </button>
        {typingMode && (
          <>
            <button
              type="button"
              onClick={undo}
              disabled={!undoStack.current.length}
              className="px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded"
            >
              Undo
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={!redoStack.current.length}
              className="px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded"
            >
              Redo
            </button>
          </>
        )}
        <button
          type="button"
          onClick={playAltText}
          disabled={!altText}
          title="Read image description aloud"
          className="px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded"
        >
          Alt
        </button>
      </div>
      {message && <p role="status" className="mb-2">{message}</p>}
      {!validSize && <p role="alert">Choose a whole cell size between 4 and 32.</p>}
      {!charSet && <p role="alert">Enter at least one character to convert an image.</p>}
      <div className="shrink-0 text-xs tabular-nums text-sky-200" aria-label="ASCII dimensions" role="status">
        {dimensions.width} characters wide · {dimensions.lines} {dimensions.lines === 1 ? 'line' : 'lines'}
      </div>
      {imgSrc && !typingMode && (
        <img
          src={imgSrc}
          alt="original image preview"
          className="max-h-48 mb-2 object-contain"
        />
      )}
      {typingMode ? (
        <textarea
          ref={editorRef}
          aria-label="ASCII editor"
          value={plainAscii}
          onChange={handleEditorChange}
          onKeyDown={handleEditorKeyDown}
          className="min-h-36 flex-1 font-mono bg-gray-800 text-white resize-none"
          style={{
            lineHeight: `${cellSize}px`,
            fontSize: `${cellSize}px`,
            backgroundSize: `${cellSize}px ${cellSize}px`,
            backgroundImage:
              'linear-gradient(0deg, transparent calc(100% - 1px), rgba(255,255,255,0.1) calc(100% - 1px)), linear-gradient(90deg, transparent calc(100% - 1px), rgba(255,255,255,0.1) calc(100% - 1px))',
          }}
        />
      ) : (
        <pre
          aria-label="ASCII preview"
          className="min-h-32 rounded-xl border border-slate-700 bg-slate-900 p-3 font-mono whitespace-pre overflow-auto flex-1"
          dangerouslySetInnerHTML={{ __html: asciiHtml }}
        />
      )}
      <canvas aria-label="ASCII conversion canvas" ref={canvasRef} className="hidden w-full h-full" />
      <div className="sr-only" aria-live="polite">
        {altText}
      </div>
    </div>
  );
}

