// Movement for the web pager: gliding to a page, and dragging with a mouse. Touch screens and
// trackpads don't need any of this, the browser scrolls for them with inertia of its own.
import { SWIPE_MS } from '../motion/speed';

/** Slows down like a flicked list on a phone: this is how long the speed takes to fall to 1/e. */
const DECAY_MS = 325;
/** Movement in px before a press counts as a drag. */
const SLOP = 6;
/** A flick faster than this (px per ms) turns the page however short it is. */
const FLICK = 0.35;
const STILL = 0.02;

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

/** Scrolls sideways to `to`, then calls `done`. Returns a function that stops it where it is. */
export function glide(el: HTMLElement, to: number, done: () => void): () => void {
  const from = el.scrollLeft;
  const began = performance.now();
  let frame = requestAnimationFrame(function step(now) {
    const t = Math.min(1, Math.max(0, now - began) / SWIPE_MS);
    el.scrollLeft = from + (to - from) * easeOut(t);
    if (t < 1) frame = requestAnimationFrame(step);
    else done();
  });
  return () => cancelAnimationFrame(frame);
}

/** Lets go of a list at `speed` px per ms, and lets it run on until it stops or hits an end. */
export function coast(el: HTMLElement, speed: number): () => void {
  let last = performance.now();
  // Kept apart from scrollTop, which browsers may round to whole pixels.
  let top = el.scrollTop;
  let frame = requestAnimationFrame(function step(now) {
    const dt = Math.max(0, now - last);
    last = now;
    top += speed * dt;
    speed *= Math.exp(-dt / DECAY_MS);
    el.scrollTop = top;
    const end = el.scrollHeight - el.clientHeight;
    if (Math.abs(speed) > STILL && top > 0 && top < end) frame = requestAnimationFrame(step);
  });
  return () => cancelAnimationFrame(frame);
}

/** The list under the pointer that can move up and down, if there is one. */
function listAt(target: Element, within: HTMLElement): HTMLElement | null {
  for (let el: Element | null = target; el && el !== within; el = el.parentElement) {
    if (el.scrollHeight > el.clientHeight + 1) {
      const { overflowY } = getComputedStyle(el);
      if (overflowY === 'auto' || overflowY === 'scroll') return el as HTMLElement;
    }
  }
  return null;
}

type Drag = {
  id: number;
  x: number;
  y: number;
  axis: 'x' | 'y' | null;
  list: HTMLElement | null;
  left: number;
  top: number;
  /** Where the pointer was over the last moments, for the speed on letting go. */
  trail: { t: number; at: number }[];
};

/**
 * Dragging with a mouse, as a finger would: sideways turns the page, up and down moves the list,
 * and both carry on when let go. Returns a function that takes it all away again.
 */
export function dragWithMouse(
  el: HTMLElement,
  pages: { grab: () => void; release: (turn: -1 | 0 | 1) => void },
): () => void {
  let drag: Drag | null = null;
  let stopCoasting = () => {};

  const down = (e: PointerEvent) => {
    stopCoasting();
    const target = e.target as Element;
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    if (target.closest('input, textarea, select, [contenteditable="true"]')) return;
    const list = listAt(target, el);
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      axis: null,
      list,
      left: el.scrollLeft,
      top: list?.scrollTop ?? 0,
      trail: [],
    };
  };

  const move = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.axis) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < SLOP) return;
      drag.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      el.setPointerCapture(e.pointerId);
      if (drag.axis === 'x') pages.grab();
    }
    if (drag.axis === 'x') el.scrollLeft = drag.left - dx;
    else if (drag.list) drag.list.scrollTop = drag.top - dy;
    drag.trail.push({ t: e.timeStamp, at: drag.axis === 'x' ? e.clientX : e.clientY });
    drag.trail = drag.trail.filter((p) => e.timeStamp - p.t < 100);
  };

  const up = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { axis, list, trail, x } = drag;
    drag = null;
    if (!axis) return;
    // The click that ends a drag isn't meant for whatever happens to be under the pointer.
    const swallow = (click: Event) => {
      click.stopPropagation();
      click.preventDefault();
    };
    window.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0);

    const first = trail[0];
    const moved = first && e.timeStamp > first.t;
    const now = axis === 'x' ? e.clientX : e.clientY;
    // Resting before letting go leaves an old trail and so no speed.
    const speed = moved && trail.length > 1 ? (first.at - now) / (e.timeStamp - first.t) : 0;
    if (axis === 'y') {
      if (list && e.type === 'pointerup') stopCoasting = coast(list, speed);
      return;
    }
    const far = (x - e.clientX) / el.clientWidth;
    const turn = Math.abs(speed) > FLICK ? Math.sign(speed) : Math.round(far);
    pages.release(e.type === 'pointerup' ? (Math.max(-1, Math.min(1, turn)) as -1 | 0 | 1) : 0);
  };

  const wheel = () => stopCoasting();
  // Dragging a link or a picture would otherwise start the browser's own drag and drop.
  const noNativeDrag = (e: Event) => e.preventDefault();
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', wheel, { passive: true });
  el.addEventListener('dragstart', noNativeDrag);
  return () => {
    stopCoasting();
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', up);
    el.removeEventListener('wheel', wheel);
    el.removeEventListener('dragstart', noNativeDrag);
  };
}
