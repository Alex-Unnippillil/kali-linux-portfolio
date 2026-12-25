const defaults = {
  text: '', font: '', size: 16, line: 1, width: 80, layout: 'default', align: 'left',
  gradient: 0, kerning: 0, pad: 0,
};

export function readFigletOptions(search: string) {
  const params = new URLSearchParams(search);
  const number = (name: keyof typeof defaults, min: number, max: number, integer = false) => {
    const raw = params.get(name);
    const value = Number(raw);
    if (!raw?.trim() || !Number.isFinite(value) || value < min || value > max ||
      (integer && !Number.isInteger(value))) return Number(defaults[name]);
    return value;
  };
  const layout = params.get('layout') ?? '';
  const align = params.get('align') ?? '';
  return {
    text: params.get('text') || defaults.text,
    font: params.get('font') || defaults.font,
    size: number('size', 8, 72, true),
    line: number('line', 0.8, 2),
    width: number('width', 20, 200, true),
    gradient: number('gradient', 0, 360),
    kerning: number('kerning', -2, 10),
    pad: number('pad', 0, 200, true),
    layout: ['full', 'fitted', 'smush'].includes(layout) ? layout : defaults.layout,
    align: ['center', 'right', 'justify'].includes(align) ? align : defaults.align,
  };
}

export function writeFigletOptions(options: typeof defaults) {
  // Keep Next's navigation state and the desktop's app selection intact.
  const url = new URL(location.href);
  for (const key of Object.keys(defaults) as (keyof typeof defaults)[]) {
    if (options[key] === defaults[key]) url.searchParams.delete(key);
    else url.searchParams.set(key, String(options[key]));
  }
  if (url.href !== location.href) history.replaceState(history.state, '', url.href);
}

type FontData = { name: string; data: string };

export async function fetchServerFonts(signal: AbortSignal): Promise<FontData[]> {
  if (process.env.NEXT_PUBLIC_STATIC_EXPORT === 'true') return [];
  const res = await fetch('/api/figlet/fonts', { signal });
  if (!res.ok) return [];
  const { fonts } = await res.json();
  return Array.isArray(fonts)
    ? fonts.filter(font => typeof font?.name === 'string' && typeof font.data === 'string')
    : [];
}
