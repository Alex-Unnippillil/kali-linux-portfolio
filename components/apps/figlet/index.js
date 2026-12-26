import React, { useState, useEffect, useRef, useCallback } from 'react';
import { toPng } from 'html-to-image';
import { fetchServerFonts, readFigletOptions, writeFigletOptions } from '../../../apps/figlet/options';
import AlignmentControls from '../../../apps/figlet/components/AlignmentControls';
import FontDropdown from '../../../apps/figlet/components/FontDropdown';

const FigletApp = () => {
  const [text, setText] = useState('');
  const [fonts, setFonts] = useState([]); // {name, preview, mono}
  const [font, setFont] = useState('');
  const [monoOnly, setMonoOnly] = useState(false);
  const [output, setOutput] = useState('');
  const [rawOutput, setRawOutput] = useState('');
  const [theme, setTheme] = useState('dark');
  const [fontSize, setFontSize] = useState(16);
  const [lineHeight, setLineHeight] = useState(1);
  const [width, setWidth] = useState(80);
  const [layout, setLayout] = useState('default');
  const [kerning, setKerning] = useState(0); // letter spacing
  const [gradient, setGradient] = useState(0);
  const [align, setAlign] = useState('left');
  const [padding, setPadding] = useState(0);
  const [wrap, setWrap] = useState(false);
  const [announce, setAnnounce] = useState('');
  const workerRef = useRef(null);
  const renderId = useRef(0);
  const uploadId = useRef(0);
  const frameRef = useRef(null);
  const announceTimer = useRef(null);
  const preRef = useRef(null);
  const uploadedFonts = useRef({});
  const [serverFontNames, setServerFontNames] = useState([]);

  const [fontsReady, setFontsReady] = useState(false);
  const [error, setError] = useState('');
  const fontReady = fonts.some(item => item.name === font);

  useEffect(() => {
    const options = readFigletOptions(window.location.search);
    setText(options.text);
    if (options.font) setFont(options.font);
    setFontSize(options.size);
    setLineHeight(options.line);
    setWidth(options.width);
    setLayout(options.layout);
    setAlign(options.align);
    setGradient(options.gradient);
    setKerning(options.kerning);
    setPadding(options.pad);
  }, [setFont]);

  useEffect(() => {
    if (typeof window !== 'undefined' && typeof Worker === 'function') {
      const controller = new AbortController();
      const { signal } = controller;
      const sharedFont = readFigletOptions(location.search).font;
      try {
        workerRef.current = new Worker(new URL('./worker.js', import.meta.url));
      } catch {
        setError('Unable to start the FIGlet renderer. Check browser permissions and reopen this window.');
        return undefined;
      }
      workerRef.current.onerror = () => setError('Unable to load the FIGlet renderer.');
      workerRef.current.onmessage = (e) => {
        if (signal.aborted) return;
        if (e.data?.type === 'ready') {
          setFontsReady(true);
          return;
        }
        if (e.data?.type === 'invalid') {
          setError('Unable to read this font. Select another FIGlet font.');
          setFont('Standard');
          return;
        }
        if (e.data?.type === 'font') {
          if (e.data.select) setFont(e.data.font);
          setFonts((prev) => [
            ...prev.filter(item => item.name !== e.data.font),
            { name: e.data.font, preview: e.data.preview, mono: e.data.mono },
          ]);
        } else if (e.data?.type === 'render') {
          if (e.data.id !== renderId.current) return;
          setRawOutput(e.data.output);
          setAnnounce('Preview updated');
          clearTimeout(announceTimer.current);
          announceTimer.current = setTimeout(() => setAnnounce(''), 2000);
        }
      };

      (async () => {
        try {
          if (navigator?.storage?.getDirectory) {
            const dir = await navigator.storage.getDirectory();
            const handle = await dir.getFileHandle('figlet-last-font.json');
            const file = await handle.getFile();
            const saved = JSON.parse(await file.text());
            if (signal.aborted) return;
            if (saved.data) {
              uploadedFonts.current[saved.font] = saved.data;
              workerRef.current.postMessage({ type: 'load', name: saved.font, data: saved.data });
            }
            if (saved.font && !sharedFont) setFont(saved.font);
          }
        } catch {
          /* ignore */
        }

        try {
          const list = await fetchServerFonts(signal);
          if (signal.aborted) return;
          for (const { name, data } of list) {
            uploadedFonts.current[name] = data;
            workerRef.current?.postMessage({ type: 'load', name, data });
          }
          setServerFontNames(list.map(item => item.name));
        } catch {
          // Optional server fonts are unavailable offline.
        }
        if (!signal.aborted) workerRef.current?.postMessage({ type: 'ready' });
      })();

      return () => {
        controller.abort();
        workerRef.current?.terminate();
        workerRef.current = null;
        if (frameRef.current) cancelAnimationFrame(frameRef.current);
        clearTimeout(announceTimer.current);
      };
    }
    setError('FIGlet requires browser support for Web Workers.');
    return undefined;
  }, [setFont]);

  const updateFiglet = useCallback(() => {
    if (text.trim() && workerRef.current && fontReady && Number.isInteger(width) && width >= 20 && width <= 200) {
      workerRef.current.postMessage({ type: 'render', id: renderId.current, text, font, width, layout });
    }
  }, [text, font, width, layout, fontReady]);

  useEffect(() => {
    renderId.current += 1;
    setRawOutput('');
    setAnnounce('');
    if (frameRef.current) cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(updateFiglet);
    return () => cancelAnimationFrame(frameRef.current);
  }, [updateFiglet]);

  useEffect(() => {
    if (!rawOutput) {
      setOutput('');
      return;
    }
    const lines = rawOutput.split('\n').map((l) => l.replace(/\s+$/, ''));
    const max = lines.reduce((m, l) => Math.max(m, l.length), 0);
    const transformed = lines
      .map((line) => {
        let result = line;
        if (align === 'right') {
          result = ' '.repeat(max - line.length) + line;
        } else if (align === 'center') {
          const space = Math.floor((max - line.length) / 2);
          result = ' '.repeat(space) + line;
        } else if (align === 'justify') {
          const words = line.trim().split(/ +/);
          if (words.length > 1) {
            const totalSpaces = max - words.reduce((sum, w) => sum + w.length, 0);
            const gaps = words.length - 1;
            const even = Math.floor(totalSpaces / gaps);
            const extra = totalSpaces % gaps;
            result = words
              .map((w, i) =>
                w + (i < gaps ? ' '.repeat(even + (i < extra ? 1 : 0)) : '')
              )
              .join('');
          }
        }
        return ' '.repeat(padding) + result;
      })
      .join('\n');
    setOutput(transformed);
  }, [rawOutput, align, padding]);

  const selectAll = () => {
    if (!preRef.current) return;
    const sel = window.getSelection();
    if (!sel) return;
    const range = document.createRange();
    range.selectNodeContents(preRef.current);
    sel.removeAllRanges();
    sel.addRange(range);
  };

  const copyAll = async () => {
    if (!preRef.current) return;
    selectAll();
    try {
      await navigator.clipboard.writeText(output);
      setAnnounce('Copied to clipboard');
    } catch {
      setAnnounce('Copy failed. Select the preview and copy manually.');
    }
    clearTimeout(announceTimer.current);
    announceTimer.current = setTimeout(() => setAnnounce(''), 2000);
  };

  const exportPNG = () => {
    if (!preRef.current) return;
    toPng(preRef.current)
      .then((dataUrl) => {
        const link = document.createElement('a');
        link.download = 'figlet.png';
        link.href = dataUrl;
        link.click();
        setAnnounce('Downloaded PNG');
        clearTimeout(announceTimer.current);
        announceTimer.current = setTimeout(() => setAnnounce(''), 2000);
      })
      .catch(() => {
        setAnnounce('PNG export failed. Try downloading the text file.');
      });
  };

  const exportText = () => {
    if (!output) return;
    const blob = new Blob([output], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = 'figlet.txt';
    link.href = url;
    link.click();
    URL.revokeObjectURL(url);
    setAnnounce('Downloaded text');
    clearTimeout(announceTimer.current);
    announceTimer.current = setTimeout(() => setAnnounce(''), 2000);
  };

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const name = file.name.replace(/\.flf$/i, '');
    const id = ++uploadId.current;
    e.target.value = '';
    try {
      const data = await file.text();
      if (!workerRef.current || id !== uploadId.current) return;
      uploadedFonts.current[name] = data;
      setError('');
      workerRef.current.postMessage({ type: 'load', name, data, select: true });
    } catch {
      if (id === uploadId.current) setError('Unable to read the selected file.');
    }
  };

  const displayedFonts = fonts.filter((f) => !monoOnly || f.mono);

  useEffect(() => {
    if (fonts.length && (!font || (fontsReady && !fontReady))) {
      setFont(fonts.find(item => item.name === 'Standard')?.name ?? fonts[0].name);
    }
  }, [fonts, font, fontReady, fontsReady, setFont]);

  useEffect(() => {
    if (!fontsReady || !fontReady) return;
    const timer = setTimeout(() => writeFigletOptions({
      text, font, size: fontSize, line: lineHeight, width, layout, align, pad: padding, gradient, kerning,
    }), 200);
    return () => clearTimeout(timer);
  }, [text, font, fontSize, lineHeight, width, layout, align, gradient, kerning, padding, fontsReady, fontReady]);

  useEffect(() => {
    if (!fontsReady || !fontReady || !navigator?.storage?.getDirectory) return;
    (async () => {
      try {
        const dir = await navigator.storage.getDirectory();
        const handle = await dir.getFileHandle('figlet-last-font.json', { create: true });
        const writable = await handle.createWritable();
        const data = uploadedFonts.current[font]
          ? { font, data: uploadedFonts.current[font] }
          : { font };
        await writable.write(JSON.stringify(data));
        await writable.close();
      } catch {
        /* ignore */
      }
    })();
  }, [font, fontsReady, fontReady]);

  return (
    <div className="flex flex-col h-full w-full overflow-auto bg-ub-cool-grey text-white font-mono">
      {error && <p className="p-3 text-amber-100 bg-amber-950" role="alert">{error}</p>}
      <div className="shrink-0 p-3 flex flex-wrap gap-3 bg-slate-900 items-center accent-sky-400 [&_button]:min-h-9 [&_button]:px-3 [&_button:disabled]:opacity-50 [&_input]:max-w-full [&_select]:min-h-8">
        <input
          type="text"
          className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-600 focus:border-sky-400 text-white"
          placeholder="Type a message to preview your banner"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Text to convert"
        />
        <label className="flex items-center gap-1 text-sm">
          <input
            type="checkbox"
            checked={monoOnly}
            onChange={() => setMonoOnly((m) => !m)}
            aria-label="Show monospace fonts only"
          />
          Monospace only
        </label>
        <FontDropdown
          fonts={displayedFonts}
          value={font}
          onChange={setFont}
        />
        <input
          type="file"
          accept=".flf"
          onChange={handleUpload}
          className="text-sm"
          aria-label="Upload font"
        />
        {serverFontNames.length > 0 && (
          <select
            value=""
            onChange={(e) => setFont(e.target.value)}
            className="px-1 bg-gray-700 text-white"
            aria-label="Select uploaded font"
          >
            <option value="" disabled>
              Uploaded Fonts
            </option>
            {serverFontNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        )}
        <label className="flex items-center gap-1 text-sm">
          Size
          <input
            type="range"
            min="8"
            max="72"
            value={fontSize}
            onChange={(e) => setFontSize(Number(e.target.value))}
            aria-label="Font size"
          />
        </label>
        <label className="flex items-center gap-1 text-sm">
          Line
          <input
            type="range"
            min="0.8"
            max="2"
            step="0.1"
            value={lineHeight}
            onChange={(e) => setLineHeight(Number(e.target.value))}
            aria-label="Line height"
          />
        </label>
        <label className="flex items-center gap-1 text-sm">
          Width
          <input
            type="number"
            min="20"
            max="200"
            value={width}
            onChange={(e) => setWidth(Number(e.target.value))}
            onBlur={() => setWidth(Math.max(20, Math.min(200, Math.round(width))))}
            className="w-16 px-1 bg-gray-700 text-white"
            aria-label="Width"
          />
        </label>
        <label className="flex items-center gap-1 text-sm">
          Layout
          <select
            value={layout}
            onChange={(e) => setLayout(e.target.value)}
            className="px-1 bg-gray-700 text-white"
            aria-label="Layout"
          >
            <option value="default">Default</option>
            <option value="full">Full</option>
            <option value="fitted">Fitted</option>
            <option value="smush">Smush</option>
          </select>
        </label>
        <label className="flex items-center gap-1 text-sm">
          Gradient
          <input
            type="range"
            min="0"
            max="360"
            value={gradient}
            onChange={(e) => setGradient(Number(e.target.value))}
            aria-label="Gradient hue"
          />
        </label>
        <label className="flex items-center gap-1 text-sm">
          Kerning
          <input
            type="range"
            min="-2"
            max="10"
            step="0.1"
            value={kerning}
            onChange={(e) => setKerning(Number(e.target.value))}
            aria-label="Kerning"
          />
        </label>
        <button type="button" className="rounded-lg bg-slate-700 px-3 py-2 text-sm text-white hover:bg-slate-600" onClick={() => {
          setWidth(80);
          setLayout('default');
          setKerning(0);
          setAlign('left');
          setPadding(0);
          setLineHeight(1);
        }}>Reset formatting</button>
        <AlignmentControls
          align={align}
          setAlign={setAlign}
          padding={padding}
          setPadding={setPadding}
        />
        <button
          onClick={() => setWrap((w) => !w)}
          className="px-2 bg-gray-700 hover:bg-gray-600 rounded text-white"
          aria-label="Toggle wrap"
          aria-pressed={wrap}
        >
          {wrap ? 'No Wrap' : 'Wrap'}
        </button>
        <button
          onClick={copyAll}
          disabled={!output}
          className="px-2 bg-blue-700 hover:bg-blue-600 rounded text-white"
          aria-label="Copy all"
        >
          Copy All
        </button>
        <button
          onClick={exportPNG}
          disabled={!output}
          className="px-2 bg-green-700 hover:bg-green-600 rounded text-white"
          aria-label="Export PNG"
        >
          PNG
        </button>
        <button
          onClick={exportText}
          disabled={!output}
          className="px-2 bg-purple-700 hover:bg-purple-600 rounded text-white"
          aria-label="Export text file"
        >
          TXT
        </button>
        <label className="flex items-center gap-1 text-sm">
          Theme
          <select
            value={theme}
            onChange={(e) => setTheme(e.target.value)}
            className="px-1 bg-gray-700 text-white"
            aria-label="Theme"
          >
            <option value="dark">Green on Black</option>
            <option value="light">Black on Green</option>
          </select>
        </label>
      </div>
      <div className="flex-1 min-h-36 overflow-auto bg-black">
        {!text.trim() && !error && <p className="p-4 text-sm text-sky-200">Type above to preview a banner, then copy it or save a PNG or TXT file.</p>}
        {text.trim() && (!Number.isInteger(width) || width < 20 || width > 200) && (
          <p role="alert" className="p-4 text-amber-200">Choose a whole width from 20 to 200.</p>
        )}
        <pre
          ref={preRef}
          aria-label="ASCII preview"
          className={`min-w-full p-2 font-mono transition-colors motion-reduce:transition-none ${
            wrap ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'
          }`}
          style={{
            fontSize: `${fontSize}px`,
            lineHeight,
            letterSpacing: `${kerning}px`,
            ...(theme === 'dark' && !gradient
              ? { backgroundColor: '#000', color: '#0f0' }
              : theme === 'light'
              ? { backgroundColor: '#0f0', color: '#000' }
              : {
                  backgroundColor: '#000',
                  backgroundImage: `linear-gradient(to right, hsl(${gradient},100%,50%), hsl(${(gradient + 120) % 360},100%,50%))`,
                  WebkitBackgroundClip: 'text',
                  color: 'transparent',
                }),
          }}
        >
          {output}
        </pre>
      </div>
      <div className="p-2 text-xs text-right">
        About this feature:{' '}
        <a
          href="http://www.figlet.org/"
          target="_blank"
          rel="noopener noreferrer"
          className="underline"
        >
          FIGlet
        </a>
      </div>
      <div aria-live="polite" className="min-h-4 px-2 text-xs">
        {announce}
      </div>
    </div>
  );
};

export default FigletApp;
export const displayFiglet = () => <FigletApp />;
