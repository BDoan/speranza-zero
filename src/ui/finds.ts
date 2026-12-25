import { assets } from '../assets/loader';
import { gearKey, isGear } from '../systems/armory';
import { LootItem } from '../types/game';
import places from './finds.json';
import { icon, lootIcon } from './icons';

/**
 * Pictures of what lies in cases. The things of the valley and the medicine were photographed beforehand, all in one
 * file (see `tools/art/finds.py`); gear is photographed by the game itself. Until a picture is there, a thing shows its
 * sign.
 */
const AT: Record<string, number[]> = places.at;
/** Kept, so that the browser does not throw the unpacked picture away. */
let sheet: HTMLImageElement | null = null;

/** Fetches the pictures. The game does not wait for them. */
export async function loadFinds(): Promise<void> {
  for (let attempt = 0; attempt < 4 && !sheet; attempt++) {
    if (attempt) await new Promise((ok) => setTimeout(ok, 1500 * attempt));
    const im = new Image();
    im.src = assets.address('finds/finds.webp');
    await im.decode().then(
      () => void (sheet = im),
      () => undefined
    );
  }
}

type Camera = (key: string) => string | Promise<string>;
let camera: Camera | null = null;
/** Photographs of gear by its key in the armory; empty for what has no shape of its own. */
const taken = new Map<string, string>();

/** Whoever can photograph a piece of gear. */
export function photographer(c: Camera): void {
  camera = c;
}

/** One of the things of the valley as SVG text, or its sign. */
export function find(id: string, sign = lootIcon(id)): string {
  const at = AT[id];
  if (!at || !sheet) return icon(sign);
  const [x, y, w, h] = at;
  // The inner frame cuts off the neighbours, the outer one fits the picture into any box.
  return `<svg class="shot w${w} h${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><svg width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}"><image href="${sheet.src}" width="${places.cols}" height="${places.rows}"/></svg></svg>`;
}

const photo = (url: string, cls = ''): string => `<img class="shot${cls}" src="${url}" alt="">`;

/** Puts the photograph of a piece of gear into `host`, and its sign until it has been taken. */
export function showGear<T extends HTMLElement>(host: T, key: string): T {
  const known = taken.get(key);
  host.innerHTML = known ? photo(known) : icon(lootIcon(`gear:${key}`));
  if (known !== undefined || !camera) return host;
  // Taking a picture is work: not while the sheet still slides in.
  const sign = host.firstElementChild!;
  setTimeout(async () => {
    const url = taken.get(key) ?? (await camera!(key));
    taken.set(key, url);
    if (url && sign.isConnected) sign.outerHTML = photo(url, ' late');
  }, 280);
  return host;
}

/** Puts the picture of a thing into `host`. */
export function show<T extends HTMLElement>(host: T, i: LootItem): T {
  if (isGear(i)) return showGear(host, gearKey(i));
  host.innerHTML = find(i.templateId);
  return host;
}
