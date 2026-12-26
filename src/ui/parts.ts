import { isGear } from '../systems/armory';
import { LootItem } from '../types/game';
import { el, esc, money } from './dom';
import { isNew, isWanted, show } from './finds';
import { icon } from './icons';

/** On a thing that was never carried home before. */
export const NEW = '<mark class="new">NEW</mark>';

/** On a thing that the player has starred something for. */
export const WANTED = `<mark class="star">${icon('star')}</mark>`;

interface Tiles {
  chosen?: string | null;
  onTap?: (i: LootItem) => void;
  cls?: string;
  /** What was never carried home before, when the scrapbook does not know it any more. */
  fresh?: (i: LootItem) => boolean;
  /** What gets a star: in the valley what is still missing, on the shelves what is put by. */
  star?: (i: LootItem) => boolean;
}

/** The picture of a thing; a tap shows it from close up. */
export function picture(i: LootItem, onTap: () => void): HTMLElement {
  const b = show(el('button.pic', { 'aria-label': 'Look closer', click: onTap }), i);
  if (!isGear(i)) b.insertAdjacentHTML('beforeend', `<u>${icon('zoom')}</u>`);
  return b;
}

/** Things in a grid, each as wide and tall as it is in the bag. */
export function grid(items: LootItem[], cols: number, rows: number, opts: Tiles = {}): HTMLElement {
  const g = el(`div.grid${opts.cls ?? ''}`, { style: `--cols:${cols};--rows:${rows}` });
  const over: LootItem[] = [];
  const used = new Set<string>();
  for (const i of items) {
    const w = i.rotated ? i.h : i.w;
    const h = i.rotated ? i.w : i.h;
    const at = `${i.gx},${i.gy}`;
    if (i.gx === undefined || i.gy === undefined || used.has(at)) {
      over.push(i);
      continue;
    }
    for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) used.add(`${i.gx + x},${i.gy + y}`);
    g.append(tile(i, `grid-column:${i.gx + 1} / span ${w};grid-row:${i.gy + 1} / span ${h}`, opts));
  }
  // More than the shelves hold: the rest stands in front.
  over.forEach((i) => g.append(tile(i, `grid-column:auto / span ${Math.min(cols, i.w)};grid-row:auto / span ${i.h}`, opts)));
  return g;
}

function tile(i: LootItem, style: string, opts: Tiles): HTMLElement {
  const b = el(`button.tile.${i.rarity}${opts.chosen === i.id ? '.chosen' : ''}`, { style, 'data-item': i.id, 'data-name': i.name, 'aria-label': `${i.name}, worth ${i.value}` });
  show(b, i).append(el('small', {}, money(i.value)));
  if ((opts.fresh ?? isNew)(i)) b.insertAdjacentHTML('beforeend', NEW);
  if ((opts.star ?? isWanted)(i)) b.insertAdjacentHTML('beforeend', WANTED);
  if (opts.onTap) b.addEventListener('click', () => opts.onTap!(i));
  return b;
}

/** One line with a thing and what it is worth. */
export function row(i: LootItem, onTap: (i: LootItem) => void): HTMLElement {
  const b = el(`button.line.${i.rarity}`, { 'data-item': i.id });
  b.append(show(el('i'), i), el('span', {}, i.name), el('b', {}, money(i.value)));
  if (isNew(i)) b.firstElementChild!.insertAdjacentHTML('beforeend', NEW);
  if (isWanted(i)) b.firstElementChild!.insertAdjacentHTML('beforeend', WANTED);
  b.addEventListener('click', () => onTap(i));
  return b;
}

export function button(label: string, onTap: () => void, cls = '', ico?: string): HTMLElement {
  const b = el(`button.btn${cls}`, { click: onTap });
  b.innerHTML = `${ico ? icon(ico) : ''}<span>${esc(label)}</span>`;
  if (ico === 'x' && !label) b.setAttribute('aria-label', 'Close');
  return b;
}

/** A switch with a name. */
export function toggle(label: string, get: () => boolean, set: (v: boolean) => void, hint = ''): HTMLElement {
  const b = el('button.switch', { role: 'switch' });
  const draw = (): void => {
    b.setAttribute('aria-checked', String(get()));
    b.innerHTML = `<span>${esc(label)}${hint ? `<small>${esc(hint)}</small>` : ''}</span><i></i>`;
  };
  b.addEventListener('click', () => {
    set(!get());
    draw();
  });
  draw();
  return b;
}

/** A slider with a name and its number. */
export function slider(label: string, get: () => number, set: (v: number) => void, min: number, max: number, step: number, show: (v: number) => string = (v) => String(+v.toFixed(3)), start?: number): HTMLElement {
  const input = el('input', { type: 'range', min, max, step, value: get(), 'aria-label': label }) as HTMLInputElement;
  const out = el('b');
  const box = el('label.slide', {}, el('span', {}, label), out, input);
  const draw = (): void => {
    out.textContent = show(get());
    input.style.setProperty('--k', String((get() - min) / (max - min)));
    if (start !== undefined) out.classList.toggle('changed', Math.abs(get() - start) > 1e-6);
  };
  input.addEventListener('input', () => {
    set(Number(input.value));
    draw();
  });
  draw();
  return box;
}

/** A row of choices of which one is on. */
export function choice<T extends string>(items: { id: T; label: string; icon?: string; sub?: string }[], get: () => T, set: (v: T) => void, cls = ''): HTMLElement {
  const box = el(`div.choice${cls}`, { role: 'radiogroup' });
  const draw = (): void => {
    box.replaceChildren(
      ...items.map((i) => {
        const b = el(`button${get() === i.id ? '.on' : ''}`, { role: 'radio', 'aria-checked': String(get() === i.id), 'data-id': i.id });
        b.innerHTML = `${i.icon ? icon(i.icon) : ''}<span>${esc(i.label)}</span>${i.sub ? `<small>${esc(i.sub)}</small>` : ''}`;
        b.addEventListener('click', () => {
          if (get() === i.id) return;
          set(i.id);
          draw();
        });
        return b;
      })
    );
  };
  draw();
  return box;
}

/** The lower edge of a list fades while there is more to see below it. Call it once the list is on the page. */
export function fades(list: HTMLElement | null): void {
  if (!list) return;
  list.onscroll = () => {
    // Measured by hand: while the parts of a page still slide in, the browser counts them where they are now.
    const kids = [...list.children] as HTMLElement[];
    const long = kids.length ? Math.max(...kids.map((k) => k.offsetTop + k.offsetHeight)) - kids[0].offsetTop : 0;
    const edge = parseFloat(getComputedStyle(list).paddingTop);
    list.classList.toggle('cut', edge + long - list.scrollTop - list.clientHeight > 4);
  };
  list.dispatchEvent(new Event('scroll'));
}

export function progress(share: number, cls = ''): HTMLElement {
  return el(`div.bar${cls}`, {}, el('i', { style: `transform:scaleX(${Math.max(0, Math.min(1, share)).toFixed(3)})` }));
}
