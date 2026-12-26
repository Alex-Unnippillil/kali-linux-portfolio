import { useEffect, useRef } from 'react';

// Optional local artwork. A missing frame must never delay a round or change
// the simulation. Keep the list stable and redraw still previews on load.
export default function useSpriteFrames(names: readonly string[]) {
  const frames = useRef<HTMLImageElement[]>([]);
  const repaint = useRef<(() => void) | null>(null);
  useEffect(() => {
    const loaded: HTMLImageElement[] = [];
    frames.current = loaded;
    const images = names.map((name, i) => {
      const image = new Image();
      image.onload = () => {
        if (!image.naturalWidth) return;
        loaded[i] = image;
        repaint.current?.();
      };
      image.src = '/games/sprites/' + name + '.webp';
      return image;
    });
    return () => {
      for (const image of images) image.onload = null;
      frames.current = [];
    };
  }, [names]);
  return { frames, repaint };
}
