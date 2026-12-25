import { getMaskedWord, HangmanState } from './model';

const BASE_WIDTH = 420;
const BASE_HEIGHT = 260;

const BG_COLOR = '#0b0f16';
const STROKE_COLOR = '#cbd5e1';
const TEXT_COLOR = '#e2e8f0';
const MUTED_TEXT = '#94a3b8';
const SUCCESS_COLOR = '#22c55e';
const FAILURE_COLOR = '#ef4444';

// A deterministic night scene also appears in exported challenge images.
const drawLandscape = (ctx: CanvasRenderingContext2D) => {
  const sky = ctx.createLinearGradient(0, 0, 0, BASE_HEIGHT);
  sky.addColorStop(0, '#101938');
  sky.addColorStop(.58, '#30538a');
  sky.addColorStop(1, '#ae82aa');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);
  for (let i = 1; i <= 44; i++) {
    ctx.fillStyle = i % 3 === 0 ? '#fff4cf' : '#c1ebff99';
    ctx.fillRect((i * 137) % BASE_WIDTH, (i * i * 23) % 146, i % 4 ? 1.5 : 3, 1.6);
  }
  ctx.beginPath();
  ctx.arc(62, 66, 25, 0, Math.PI * 2);
  ctx.fillStyle = '#ffe8ab';
  ctx.fill();
  const ridge = (color: string, points: number[][]) => {
    ctx.beginPath();
    ctx.moveTo(0, BASE_HEIGHT);
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.lineTo(BASE_WIDTH, BASE_HEIGHT);
    ctx.fillStyle = color;
    ctx.fill();
  };
  ridge('#475888', [[0,127],[50,163],[115,101],[178,173],[217,144],[289,185],[374,109],[420,149]]);
  ridge('#233762', [[0,173],[96,137],[170,186],[215,175],[302,210],[380,154],[420,143]]);
  for (const [x, y] of [[18,137],[41,162],[75,151],[355,176],[393,132],[417,154]]) {
    ctx.fillStyle = '#152846';
    for (let level = 0; level < 3; level++) {
      const span = 10 + level * 7;
      ctx.beginPath();
      ctx.moveTo(x, y + level * 17);
      ctx.lineTo(x - span, y + level * 17 + 38);
      ctx.lineTo(x + span, y + level * 17 + 38);
      ctx.fill();
    }
    ctx.fillRect(x - 2, y + 66, 4, 58);
  }
  ridge('#101d35', [[0,191],[60,211],[147,214],[257,217],[334,213],[420,191]]);
};

const PARTS = [
  (ctx: CanvasRenderingContext2D) => {
    ctx.beginPath();
    ctx.arc(300, 90, 18, 0, Math.PI * 2);
    ctx.stroke();
  },
  (ctx: CanvasRenderingContext2D) => {
    ctx.beginPath();
    ctx.moveTo(300, 108);
    ctx.lineTo(300, 160);
    ctx.stroke();
  },
  (ctx: CanvasRenderingContext2D) => {
    ctx.beginPath();
    ctx.moveTo(300, 120);
    ctx.lineTo(275, 140);
    ctx.stroke();
  },
  (ctx: CanvasRenderingContext2D) => {
    ctx.beginPath();
    ctx.moveTo(300, 120);
    ctx.lineTo(325, 140);
    ctx.stroke();
  },
  (ctx: CanvasRenderingContext2D) => {
    ctx.beginPath();
    ctx.moveTo(300, 160);
    ctx.lineTo(282, 195);
    ctx.stroke();
  },
  (ctx: CanvasRenderingContext2D) => {
    ctx.beginPath();
    ctx.moveTo(300, 160);
    ctx.lineTo(318, 195);
    ctx.stroke();
  },
];

const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(max, n));

export interface HangmanRendererSnapshot {
  game: HangmanState;
  paused: boolean;
}

export interface HangmanRendererColors {
  bg: string;
  stroke: string;
  text: string;
  muted: string;
  success: string;
  failure: string;
  overlay: string;
}

export const createHangmanRenderer = ({
  canvas,
  getSnapshot,
  prefersReducedMotion,
  colors,
}: {
  canvas: HTMLCanvasElement;
  getSnapshot: () => HangmanRendererSnapshot;
  prefersReducedMotion: () => boolean;
  colors?: Partial<HangmanRendererColors>;
}) => {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  const resolveColors = (): HangmanRendererColors => {
    if (typeof window === 'undefined') {
      return {
        bg: BG_COLOR,
        stroke: STROKE_COLOR,
        text: TEXT_COLOR,
        muted: MUTED_TEXT,
        success: SUCCESS_COLOR,
        failure: FAILURE_COLOR,
        overlay: 'rgba(0,0,0,0.6)',
        ...colors,
      };
    }
    const styles = getComputedStyle(canvas);
    const fromVar = (name: string, fallback: string) =>
      styles.getPropertyValue(name).trim() || fallback;
    return {
      bg: fromVar('--kali-surface', BG_COLOR),
      stroke: fromVar('--kali-text', STROKE_COLOR),
      text: fromVar('--kali-text', TEXT_COLOR),
      muted: fromVar('--kali-text-muted', MUTED_TEXT),
      success: fromVar('--color-success', SUCCESS_COLOR),
      failure: fromVar('--color-danger', FAILURE_COLOR),
      overlay: fromVar('--color-overlay-soft', 'rgba(0,0,0,0.6)'),
      ...colors,
    };
  };

  let raf = 0;
  let cancelled = false;
  let lastWord = '';
  let lastWrong = 0;
  let wrongChangedAt = performance.now();
  let gameStartAt = performance.now();

  const drawLine = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    progress: number,
  ) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 + (x2 - x1) * progress, y1 + (y2 - y1) * progress);
    ctx.stroke();
  };

  const render = (t: number) => {
    if (cancelled) return;
    raf = 0;

    const { game, paused } = getSnapshot();
    if (game.word !== lastWord) {
      lastWord = game.word;
      lastWrong = game.wrong;
      gameStartAt = t;
      wrongChangedAt = t;
    }
    if (game.wrong !== lastWrong) {
      lastWrong = game.wrong;
      wrongChangedAt = t;
    }

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.width / dpr;
    const height = canvas.height / dpr;
    const scale = Math.min(width / BASE_WIDTH, height / BASE_HEIGHT);
    const offsetX = (width - BASE_WIDTH * scale) / 2;
    const offsetY = (height - BASE_HEIGHT * scale) / 2;

    ctx.setTransform(
      dpr * scale,
      0,
      0,
      dpr * scale,
      offsetX * dpr,
      offsetY * dpr,
    );

    const palette = resolveColors();

    ctx.clearRect(0, 0, BASE_WIDTH, BASE_HEIGHT);
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);
    drawLandscape(ctx);

    ctx.strokeStyle = palette.stroke;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const elapsed = (t - gameStartAt) / 1000;
    const partElapsed = (t - wrongChangedAt) / 1000;
    const gallowsProgress = prefersReducedMotion()
      ? 1
      : clamp(elapsed / 0.55, 0, 1);
    for (const [color, width] of [['#513349', 16], ['#ce8e63', 11], ['#ecb87b', 4]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      drawLine(97, 216, 246, 216, gallowsProgress);
      drawLine(150, 216, 150, 40, gallowsProgress);
      drawLine(150, 40, 309, 40, gallowsProgress);
      drawLine(150, 90, 200, 40, gallowsProgress);
    }
    ctx.strokeStyle = '#f9d69d';
    ctx.lineWidth = 4;
    drawLine(300, 40, 300, 70, gallowsProgress);

    // Five-guess rounds draw both legs on the last miss. Eight-guess rounds
    // add a face over the final two misses.
    const shown = clamp(game.wrong === game.maxWrong ? PARTS.length : game.wrong, 0, PARTS.length);
    ctx.strokeStyle = '#f1f7ff';
    ctx.lineWidth = 6;
    for (let i = 0; i < shown; i += 1) {
      const isLatest = i === shown - 1;
      const p = prefersReducedMotion()
        ? 1
        : clamp((isLatest ? partElapsed : 1) / 0.25, 0, 1);
      ctx.save();
      ctx.globalAlpha = p;
      ctx.setLineDash(p === 1 ? [] : [8, 10]);
      PARTS[i](ctx);
      ctx.restore();
    }
    if (game.wrong > 6) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(293, 84, 4, 4);
      ctx.fillRect(303, 84, 4, 4);
      if (game.wrong > 7) drawLine(295, 97, 305, 97, 1);
    }

    if (game.word) {
      const masked = getMaskedWord(game);
      const padX = 24;
      const usable = BASE_WIDTH - padX * 2;
      const len = masked.length || 1;
      const spacing = Math.min(usable / len, 34);
      const startX = (BASE_WIDTH - spacing * len) / 2 + spacing / 2;

      ctx.font = `bold ${Math.min(spacing * 1.18, 18)}px monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let i = 0; i < len; i += 1) {
        const x = startX + i * spacing;
        const y = 239;
        const char = masked[i];
        const show = char !== '_';
        ctx.fillStyle = show ? palette.text : palette.muted;
        ctx.fillText(show ? char : '_', x, y);
      }
    }

    if (paused && game.status === 'playing') {
      ctx.fillStyle = palette.overlay;
      ctx.fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);
      ctx.fillStyle = palette.text;
      ctx.font = 'bold 22px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', BASE_WIDTH / 2, BASE_HEIGHT / 2);
    }

    if (game.status === 'won' || game.status === 'lost') {
      ctx.fillStyle =
        game.status === 'won'
          ? 'rgba(34,197,94,0.25)'
          : 'rgba(239,68,68,0.25)';
      ctx.fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);
      ctx.fillStyle = game.status === 'won' ? palette.success : palette.failure;
      ctx.font = 'bold 22px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        game.status === 'won' ? 'YOU WIN' : 'GAME OVER',
        BASE_WIDTH / 2,
        36,
      );
    }

    if (!paused && !prefersReducedMotion() && (elapsed < .55 || partElapsed < .25)) {
      raf = requestAnimationFrame(render);
    }
  };

  const invalidate = () => {
    if (!raf && !cancelled) raf = requestAnimationFrame(render);
  };
  canvas.addEventListener('hangman-redraw', invalidate);
  invalidate();
  return () => {
    cancelled = true;
    canvas.removeEventListener('hangman-redraw', invalidate);
    if (raf) cancelAnimationFrame(raf);
  };
};
