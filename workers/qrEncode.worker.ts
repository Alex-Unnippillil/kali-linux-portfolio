import QRCode, { type QRCodeRenderersOptions } from 'qrcode';

interface EncodeRequest {
  id: number;
  text: string;
  opts: QRCodeRenderersOptions;
}

self.onmessage = async ({ data }: MessageEvent<EncodeRequest>) => {
  const { id, text, opts } = data;
  try {
    // qrcode.toDataURL creates an HTML canvas via document, unavailable here.
    // Pass the renderer our own worker canvas and encode its pixels directly.
    const canvas = new OffscreenCanvas(1, 1);
    await QRCode.toCanvas(canvas as unknown as HTMLCanvasElement, text, opts);
    const blob = await canvas.convertToBlob({ type: 'image/png' });
    const svg = await QRCode.toString(text, { ...opts, type: 'svg' });
    const reader = new FileReader();
    reader.onload = () => self.postMessage({ id, png: reader.result, svg });
    reader.onerror = () => self.postMessage({ id, fallback: true });
    reader.readAsDataURL(blob);
  } catch {
    self.postMessage({ id, fallback: true });
  }
};

export {};
