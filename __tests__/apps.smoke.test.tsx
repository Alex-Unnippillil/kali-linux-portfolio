import React from 'react';
import fs from 'fs';
import path from 'path';
import { render, act, renderHook } from '@testing-library/react';

beforeAll(() => {
  jest.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(null, { status: 503 }));
  jest.spyOn(XMLHttpRequest.prototype, 'send').mockImplementation(() => { throw new Error('Offline test'); });
  jest.spyOn(globalThis, 'WebSocket').mockImplementation(() => { throw new Error('Offline test'); });
  // Extend only the missing drawing APIs on the existing jsdom 2D shim.
  const original = HTMLCanvasElement.prototype.getContext;
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement, type: string) {
    if (type !== '2d') return null;
    return Object.assign(original.call(this, type)!, {
      canvas: this,
      createRadialGradient: () => ({ addColorStop() {} }),
      quadraticCurveTo() {}, bezierCurveTo() {}, roundRect() {}, strokeRect() {},
      ellipse() {}, arcTo() {}, strokeText() {}, resetTransform() {},
    });
  });
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

// Hooks in the desktop run under Next's page router.
jest.mock('next/router', () => {
  const router = { isReady: true, pathname: '/', query: {}, replace: jest.fn().mockResolvedValue(true) };
  return { ...jest.requireActual('next/router'), useRouter: () => router };
});

// Load the same packages using their CJS-compatible distribution files.
jest.mock('marked', () => jest.requireActual(require.resolve('marked').replace('marked.esm.js', 'marked.umd.js')));
jest.mock('phaser', () => jest.requireActual('phaser/dist/phaser.js'));
function mockFont(name: string) {
  const directory = path.dirname(require.resolve('figlet/importable-fonts/Standard.js'));
  return fs.readFileSync(path.resolve(directory, '../fonts', name + '.flf'), 'utf8');
}
jest.mock('figlet/importable-fonts/Standard.js', () => mockFont('Standard'));
jest.mock('figlet/importable-fonts/Slant.js', () => mockFont('Slant'));
jest.mock('figlet/importable-fonts/Big.js', () => mockFont('Big'));

const exportsByFile: Record<string, string> = {
  'asteroids-engine.js': 'createGame',
  'asteroids-utils.js': 'segmentCircleHit',
  'breakoutPresets.js': 'normalizeLayout',
  'candy-crush-logic.ts': 'createBoard',
  'car-racer.renderer.js': 'drawRace',
  'find.worker.shared.js': 'lineMatches',
  'memory_utils.js': 'createThemeDeck',
  'nonogramUtils.js': 'evaluateLine',
  'phaser-template.js': 'startPhaserGame',
  'reversiLogic.js': 'minimax',
};
const props: Record<string, object> = {
  'GameSettingsContext.tsx': { children: <span>Fixture</span> },
  'SimulationBanner.tsx': { toolName: 'Local' },
  'SimulationGuide.tsx': {
    title: 'Lesson', notice: 'Demo', steps: ['First'], storageKey: 'smoke', onClose: jest.fn(),
  },
  'HelpOverlay.tsx': { gameId: '2048', onClose: jest.fn() },
  'GameLayout.js': { gameId: '2048', children: 'Fixture' },
  'GameLayout.tsx': { gameId: '2048', children: 'Fixture' },
};

afterAll(() => { jest.restoreAllMocks(); });

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe('App component smoke tests', () => {
  const appsDir = path.join(process.cwd(), 'components', 'apps');
  const entries = fs.readdirSync(appsDir);

  const targets = entries.flatMap((entry) => {
    const fullPath = path.join(appsDir, entry);
    const stat = fs.statSync(fullPath);

    if (stat.isDirectory()) {
      const candidate = [
        'index.tsx',
        'index.ts',
        'index.jsx',
        'index.js',
        `${entry}.tsx`,
        `${entry}.ts`,
        `${entry}.jsx`,
        `${entry}.js`,
      ].find((file) => fs.existsSync(path.join(fullPath, file)));
      return candidate ? [path.join(fullPath, candidate)] : [];
    }

    return /\.(tsx|ts|jsx|js)$/.test(entry) ? [fullPath] : [];
  });

  for (const file of targets) {
    const name = path.relative(appsDir, file).replace(/\\/g, '/');
    if (/\.worker\.(ts|js)$/.test(name)) {
      it('registers a message handler in ' + name, async () => {
        const previous = self.onmessage;
        const listen = jest.spyOn(self, 'addEventListener');
        try {
          self.onmessage = null;
          await import(file);
          const handler = listen.mock.calls.find(([key]) => key === 'message')?.[1];
          if (handler) self.removeEventListener('message', handler);
          expect(typeof (handler || self.onmessage)).toBe('function');
        } finally {
          self.onmessage = previous;
          listen.mockRestore();
        }
      });
    } else if (name in exportsByFile) {
      it('exports a helper in ' + name, async () => {
        expect(typeof (await import(file))[exportsByFile[name]]).toBe('function');
      });
    } else if (name === 'quadtree.js') {
      it('indexes and clears objects in ' + name, async () => {
        const { default: Quadtree } = await import(file);
        const tree = new Quadtree(0, 0, 100, 100);
        const circle = { x: 20, y: 15, r: 4 };
        tree.insert(circle);
        expect(tree.retrieve(circle)).toContain(circle);
        tree.clear();
        expect(tree.retrieve(circle)).toHaveLength(0);
      });
    } else if (name === 'useGameControls.js') {
      it('mounts and unmounts ' + name, async () => {
        const { default: useControls } = await import(file);
        const { result } = renderHook(() => useControls({ current: null }));
        expect(result.current.keys).toBeDefined();
      });
    } else {
      it('renders ' + name + ' without crashing', async () => {
        const mod = await import(file);
        const Component = name === 'GameSettingsContext.tsx' ? mod.SettingsProvider : mod.default;
        const { container } = render(React.createElement(Component, props[name]));
        // Flush mount effects and dynamic imports before checking the actual DOM.
        await act(async () => {});
        expect(container).not.toBeEmptyDOMElement();
      });
    }
  }
});
