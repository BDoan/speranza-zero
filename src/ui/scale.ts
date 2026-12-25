import type { Device } from '../controls/input';

/**
 * How large the interface is drawn. On the phone its pixels are the pixels of the page. A big window, as on a computer,
 * gets the whole layer larger, so that it can be read from a chair; everything in it goes on counting in its own pixels.
 * That is why the styles take shares of the layer (cqw, cqh, cqmin) and not of the window (vw, vh, vmin).
 */
export const ui = {
  /** Pixels of the page for one of the interface. */
  k: 1,
  /** Size of the layer in its own pixels. */
  w: 1,
  h: 1,
  /** What the player plays with: it decides which signs are shown. */
  device: 'touch' as Device
};

/** A window larger than this both ways makes things grow. */
const WIDE = 1280;
const TALL = 760;

/** Fits the layer to the window. */
export function fitLayer(layer: HTMLElement): void {
  const w = Math.max(1, window.innerWidth);
  const h = Math.max(1, window.innerHeight);
  ui.k = Math.max(1, Math.min(3, w / WIDE, h / TALL));
  ui.w = w / ui.k;
  ui.h = h / ui.k;
  const s = layer.style;
  if (ui.k === 1) s.width = s.height = s.transform = '';
  else {
    s.width = `${ui.w}px`;
    s.height = `${ui.h}px`;
    s.transform = `scale(${ui.k})`;
  }
}

/** Thumbs have buttons on the glass; for a mouse or a gamepad the styles in pc.css count. */
export function playWith(layer: HTMLElement, device: Device): void {
  ui.device = device;
  layer.classList.toggle('desk', device !== 'touch');
}

/** Where an element is, in pixels of the interface. */
export function placeOf(e: Element): { x: number; y: number; w: number; h: number } {
  const r = e.getBoundingClientRect();
  return { x: r.x / ui.k, y: r.y / ui.k, w: r.width / ui.k, h: r.height / ui.k };
}
