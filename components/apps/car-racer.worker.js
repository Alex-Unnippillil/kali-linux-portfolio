import { drawRace } from './car-racer.renderer';

let ctx;
self.onmessage = ({ data }) => {
  if (data.canvas) {
    ctx = data.canvas.getContext('2d');
    if (!ctx) throw new Error('Offscreen 2D canvas is unavailable');
    ctx.imageSmoothingEnabled = false;
  } else {
    drawRace(ctx, data);
  }
};
