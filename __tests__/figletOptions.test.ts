import { fetchServerFonts, readFigletOptions, writeFigletOptions } from '../apps/figlet/options';

it('keeps the default type size, line height and width when options are missing', () => {
  expect(readFigletOptions('?app=figlet')).toMatchObject({ size: 16, line: 1, width: 80 });
});

it('rejects invalid sizes, padding and arbitrary layouts from shared links', () => {
  expect(readFigletOptions('?line=&size=0&width=-1&pad=Infinity&layout=bad&kerning=4.5')).toMatchObject({
    size: 16, line: 1, width: 80, pad: 0, layout: 'default', kerning: 4.5,
  });
  expect(readFigletOptions('?pad=1000000000').pad).toBe(0);
});

it('round-trips a shared design without losing the desktop app or Next history', () => {
  window.history.replaceState({ route: 'desktop' }, '', '/?app=figlet#demo');
  const options = readFigletOptions('?text=Demo&font=Big&size=18&line=1.5&pad=2&layout=smush');
  writeFigletOptions(options);
  expect(readFigletOptions(location.search)).toEqual(options);
  expect(location.search).toContain('app=figlet');
  expect(location.hash).toBe('#demo');
  expect(history.state).toEqual({ route: 'desktop' });
});

it('requests optional server fonts only in a server build', async () => {
  const previousEnv = process.env;
  const previousFetch = global.fetch;
  const signal = new AbortController().signal;
  const fonts = [{ name: 'Local', data: 'font data' }];
  try {
    process.env = { ...previousEnv, NEXT_PUBLIC_STATIC_EXPORT: 'true' };
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ fonts }) });
    expect(await fetchServerFonts(signal)).toEqual([]);
    expect(global.fetch).not.toHaveBeenCalled();
    process.env.NEXT_PUBLIC_STATIC_EXPORT = 'false';
    expect(await fetchServerFonts(signal)).toEqual(fonts);
    expect(global.fetch).toHaveBeenCalledWith('/api/figlet/fonts', { signal });
  } finally {
    global.fetch = previousFetch;
    process.env = previousEnv;
  }
});
