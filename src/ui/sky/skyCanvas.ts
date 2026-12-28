// Keeps a canvas showing the sky: sizes it, moves the clock and fades from one look to the next.
import { CANVAS_OPTIONS } from './mix';
import { sameLook, SKY_CLOCK_MS, SKY_TICK_MS, type Look } from './look';
import { createPainter, isCalm, type Frame } from './paintSky';

/** Sharper than this can't be seen on a soft background, and costs memory. */
const MAX_PIXEL_RATIO = 2;

export type SkyView = Pick<Frame, 'width' | 'height' | 'scene' | 'moon' | 'still'>;
export type SkyCanvas = { show: (view: SkyView) => void; stop: () => void };

/** The easing of the phone sky's change of look (Reanimated's default). */
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);

export function createSky(canvas: HTMLCanvasElement, fadeMs: number): SkyCanvas {
  const ctx = canvas.getContext('2d', { alpha: false, ...CANVAS_OPTIONS });
  const paint = createPainter(() => document.createElement('canvas'));
  let view: SkyView | null = null;
  let from: Look | null = null;
  let progress = 1;
  let clockMs = 0;
  let last: number | null = null;
  let drawn = 0;
  let frame = 0;

  const draw = () => {
    if (!ctx || !view || !from) return;
    paint(ctx, { ...view, from, fade: ease(progress), clock: clockMs / SKY_CLOCK_MS });
  };

  const moving = () => view !== null && !view.still && (progress < 1 || !isCalm(view.scene.look));

  // The browser calls this only while the page is visible, so a hidden page costs nothing.
  const tick = (now: number) => {
    const delta = last === null ? 0 : Math.min(now - last, 1000);
    last = now;
    clockMs = (clockMs + delta) % SKY_CLOCK_MS;
    const fading = progress < 1;
    if (fading) progress = Math.min(1, progress + delta / fadeMs);
    // A change of look is drawn on every frame; drifting clouds need only about 20 a second.
    if (fading || now - drawn >= SKY_TICK_MS) {
      drawn = now;
      draw();
    }
    frame = moving() ? requestAnimationFrame(tick) : 0;
  };

  return {
    show(next) {
      const look = next.scene.look;
      const before = view?.scene.look ?? look;
      if (!sameLook(before, look)) {
        from = before;
        progress = next.still ? 1 : 0;
      }
      from ??= look;
      view = next;

      const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
      const w = Math.round(next.width * ratio);
      const h = Math.round(next.height * ratio);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw();
      if (frame === 0 && moving()) {
        last = null;
        frame = requestAnimationFrame(tick);
      }
    },
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
    },
  };
}
