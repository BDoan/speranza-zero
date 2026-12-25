import { money } from './dom';

/**
 * How pages come and go. The old page slides off the way the player is going, the parts of the new one follow each
 * other in from the other side. `dir`: 1 to the right or deeper, -1 back, 0 straight up.
 */
export function swap(host: HTMLElement, page: HTMLElement, dir: 1 | -1 | 0): void {
  // A leaf of a book takes longer to turn over.
  const stay = page.classList.contains('turns') ? 430 : 170;
  for (const old of [...host.children] as HTMLElement[]) {
    if (old.classList.contains('out')) {
      old.remove();
      continue;
    }
    old.classList.remove('in');
    old.classList.add('out');
    old.style.setProperty('--dir', String(dir));
    old.inert = true;
    setTimeout(() => old.remove(), stay);
  }
  page.style.setProperty('--dir', String(dir));
  page.classList.add('in');
  stagger(page);
  host.append(page);
  // Later small changes on the page must not play all this again.
  setTimeout(() => page.classList.remove('in'), 950);
}

/** Numbers the parts of a page in the order they come in. */
function stagger(page: HTMLElement): void {
  const parts = page.querySelectorAll<HTMLElement>('[data-in], .head, .stack > *, .cols > *, .page > footer');
  parts.forEach((p, i) => p.style.setProperty('--i', String(Math.min(i, 12))));
}

/** Runs a number up or down to its new value. */
export function count(e: HTMLElement, from: number, to: number, ms = 700, show: (n: number) => string = money): void {
  const run = String(Math.random());
  e.dataset.run = run;
  if (from === to) {
    e.textContent = show(to);
    return;
  }
  const start = performance.now();
  const tick = (): void => {
    if (e.dataset.run !== run) return;
    const k = Math.min(1, (performance.now() - start) / ms);
    e.textContent = show(from + (to - from) * (1 - Math.pow(1 - k, 3)));
    if (k < 1) requestAnimationFrame(tick);
  };
  tick();
}

/** A finger that goes sideways over `e` and lifts off: 1 to the left, for what comes next. The mouse has other ways. */
export function onSwipe(e: HTMLElement, act: (dir: 1 | -1) => void): void {
  let from: PointerEvent | null = null;
  e.addEventListener('pointerdown', (p) => (from = p.isPrimary && p.pointerType !== 'mouse' ? p : null));
  e.addEventListener('pointercancel', () => (from = null));
  e.addEventListener('pointerup', (p) => {
    if (!from) return;
    const dx = p.clientX - from.clientX;
    const dy = p.clientY - from.clientY;
    from = null;
    if (Math.abs(dx) < 46 || Math.abs(dx) < 1.3 * Math.abs(dy)) return;
    // What lies under the finger was not tapped. The browser asks at once or not at all.
    const deaf = (c: Event): void => c.stopPropagation();
    e.addEventListener('click', deaf, true);
    setTimeout(() => e.removeEventListener('click', deaf, true), 80);
    act(dx < 0 ? 1 : -1);
  });
}

/** Plays a CSS animation class again from its beginning. */
export function replay(e: HTMLElement, cls: string): void {
  e.classList.remove(cls);
  void e.offsetWidth;
  e.classList.add(cls);
}
