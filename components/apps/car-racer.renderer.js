const WIDTH = 300;
const HEIGHT = 400;
const LANE = 100;

// Pure canvas paths work on both the worker and the main-thread fallback.
function polygon(ctx, color, points) {
  ctx.beginPath();
  ctx.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function paintCar(ctx, { lane, y, height }, color, boost = false, traffic = false) {
  ctx.save();
  ctx.translate((lane + 0.5) * LANE, y);
  ctx.scale(traffic ? 0.85 : 1, height / 50);

  ctx.fillStyle = '#02061999';
  ctx.fillRect(-15, 4, 32, 49);
  ctx.fillStyle = '#090d19';
  for (const x of [-17, 12]) {
    ctx.fillRect(x, 8, 5, 12);
    ctx.fillRect(x, 33, 5, 12);
  }
  const enamel = ctx.createLinearGradient(-15, 0, 15, 0);
  enamel.addColorStop(0, '#172436');
  enamel.addColorStop(0.13, color);
  enamel.addColorStop(0.24, '#e4fcff');
  enamel.addColorStop(0.32, color);
  enamel.addColorStop(0.84, color);
  enamel.addColorStop(1, '#182239');
  polygon(ctx, enamel, [-14, 8, -10, 1, -5, 0, 5, 0, 10, 1, 14, 8, 15, 45, 11, 50, -11, 50, -15, 45]);
  if (!traffic) {
    ctx.fillStyle = '#eaffff';
    ctx.fillRect(-2, 0, 4, 48);
    ctx.fillRect(4, 0, 1, 48);
  }
  polygon(ctx, '#101b30', [-12, 22, -9, 12, 9, 12, 12, 22, 8, 20, -8, 20]);
  polygon(ctx, '#72bfe1', [-10, 18, -8, 13, 5, 13, -3, 18]);
  polygon(ctx, '#182742', [-9, 34, 9, 34, 12, 41, -12, 41]);
  ctx.fillStyle = '#293f5a';
  ctx.fillRect(-7, 35, 14, 2);
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#142236';
    ctx.fillRect(side * 11 - 1, 23, 2, 10);
    ctx.fillStyle = '#efffff';
    ctx.fillRect(side * 9 - 2, 4, 5, 3);
    ctx.fillStyle = '#ff3958';
    ctx.fillRect(side * 9 - 3, 45, 6, 3);
    if (boost) {
      const x = side * 7;
      polygon(ctx, '#22d3ee', [x - 4, 50, x, 61, x + 4, 50]);
      polygon(ctx, '#f0ffff', [x - 2, 50, x, 57, x + 2, 50]);
    }
  }
  if (!traffic) {
    ctx.fillStyle = '#0d1b2c';
    ctx.fillRect(-16, 41, 32, 4);
    ctx.fillStyle = '#94fff8';
    ctx.fillRect(-13, 41, 26, 1);
  }
  ctx.restore();
}

export function drawRace(ctx, state) {
  if (!ctx) return;
  const scale = (ctx.canvas?.width || WIDTH) / WIDTH;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  const asphalt = ctx.createLinearGradient(0, 0, WIDTH, 0);
  asphalt.addColorStop(0, '#11172b');
  asphalt.addColorStop(0.5, '#303e57');
  asphalt.addColorStop(1, '#11172b');
  ctx.fillStyle = asphalt;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const offset = state.offset % 80;
  for (const side of [0, 1]) {
    const edge = side * (WIDTH - 16);
    ctx.fillStyle = '#080e1c';
    ctx.fillRect(edge, 0, 16, HEIGHT);
    ctx.fillStyle = state.boost ? '#6afff6' : '#fc7959';
    ctx.fillRect(edge + (side ? 0 : 12), 0, 4, HEIGHT);
    for (let y = offset - 80; y < HEIGHT; y += 40) {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(edge + (side ? 0 : 12), y, 4, 18);
      ctx.fillStyle = '#48809c';
      ctx.fillRect(edge + (side ? 6 : 3), y, 6, 5);
    }
    for (let y = offset - 80; y < HEIGHT; y += 80) {
      ctx.fillStyle = '#acbed3';
      ctx.fillRect(LANE * (side + 1) - 1.5, y, 3, 33);
    }
  }
  ctx.fillStyle = '#050e201f';
  for (let lane = 0; lane < 3; lane++) {
    for (const dx of [33, 59]) ctx.fillRect(lane * LANE + dx, 0, 8, HEIGHT);
  }
  if (state.ghost && state.ghost.lane !== state.car.lane) {
    ctx.globalAlpha = 0.3;
    paintCar(ctx, state.ghost, '#f4faff');
    ctx.globalAlpha = 1;
  }
  for (const rival of state.obstacles) paintCar(ctx, rival, '#fbbf24', false, true);
  const laneX = (state.car.lane + 0.5) * LANE;
  const y = state.car.y;
  const beam = ctx.createLinearGradient(0, y - 55, 0, y);
  beam.addColorStop(0, 'rgba(126,227,255,0)');
  beam.addColorStop(1, state.boost ? '#55f8fd99' : '#caecff40');
  polygon(ctx, beam, [laneX - 24, y - 55, laneX + 24, y - 55, laneX + 12, y + 4, laneX - 12, y + 4]);
  paintCar(ctx, state.car, state.carColor, state.boost);
}
