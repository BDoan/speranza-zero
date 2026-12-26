import type { AmmoId } from '../types/game';

/** Three rounds side by side, drawn instead of photographed: all that tells them apart is what they carry on top. */

const INK = '#14110f';

interface Look {
  /** The metal of the case, light and dark, and the ring round it. */
  case: [string, string];
  ring: string;
  /** The bullet, from the shoulders of the case at y = 62 up to about y = 20; the case is 26 wide, with its middle at 0. */
  tip: string;
}

const line = `stroke="${INK}" stroke-width="3" stroke-linejoin="round"`;
const nose = (fill: string, high = 20): string => `<path d="M-11 62V50C-11 38-7 28 0 ${high}C7 28 11 38 11 50V62Z" fill="${fill}" ${line}/>`;
const shine = (color = '#fff', o = 0.45): string => `<path d="M-6 57V50C-6 41-4 35-1 30" fill="none" stroke="${color}" stroke-opacity="${o}" stroke-width="3" stroke-linecap="round"/>`;

const LOOKS: Record<AmmoId, Look> = {
  fmj: { case: ['#e8b85a', '#a8742a'], ring: '#7d5420', tip: nose('#c9763c') + shine() },
  hp_flesh: { case: ['#e8b85a', '#a8742a'], ring: '#7d5420', tip: `<path d="M-11 62V48C-11 40-9 33-6 28H6C9 33 11 40 11 48V62Z" fill="#e2703a" ${line}/><ellipse cy="28" rx="6" ry="3" fill="${INK}"/>` + shine() },
  ap_m: { case: ['#9aa4a8', '#5c666c'], ring: '#f97316', tip: nose('#3a4248', 12) + `<path d="M-11 55H11" stroke="#f97316" stroke-width="5"/>` + shine('#cfe0ea') },
  emp_ion: { case: ['#c8d6de', '#6f8794'], ring: '#38bdf8', tip: nose('#38bdf8') + `<path d="M3 28L-5 43H1L-3 57L7 40H1Z" fill="#f2fdff"/>` },
  hot: {
    case: ['#d9603a', '#8c2c1a'], ring: '#ffb03a',
    tip: `<path d="M-11 62V50C-11 41-6 38-7 27C-1 30 0 24 2 12C9 22 12 34 11 50V62Z" fill="#ff7a1f" ${line}/><path d="M-5 60V53C-5 46-1 44 1 34C5 42 6 48 5 60Z" fill="#ffe27a"/>`
  },
  rubber: { case: ['#7a8b5a', '#46552f'], ring: '#d8e08a', tip: `<circle cy="44" r="18" fill="#e8476a" ${line}/><path d="M-16 38C-6 46 6 46 16 38" fill="none" stroke="#ffd1dc" stroke-width="4"/><circle cx="-6" cy="34" r="3.5" fill="#fff" fill-opacity=".75"/>` },
  honey: {
    case: ['#f2c14a', '#b07a1c'], ring: '#3a2a14',
    tip: nose('#ffb21e') + shine('#fff3c4', 0.8) + `<path d="M-13 60C-8 55 8 55 13 60V72C13 78 7 78 7 72V69C7 66 3 66 3 70V82C3 88-3 88-3 82V70C-3 66-8 67-8 71C-8 76-13 76-13 71Z" fill="#ffc53a" ${line}/>`
  },
  popcorn: {
    case: ['#f4efe2', '#d8d0bc'], ring: '#d8323c',
    tip: `<g fill="#fff3cf" ${line}><circle cx="-8" cy="52" r="10"/><circle cx="9" cy="50" r="10"/><circle cy="37" r="12"/></g><g fill="#f0b93a"><circle cx="-7" cy="53" r="3"/><circle cx="9" cy="48" r="3"/><circle cx="1" cy="36" r="3.5"/></g>`
  }
};

const round = (l: Look, x: number, y: number, tilt: number, striped: boolean): string => {
  const [light, dark] = l.case;
  const stripes = striped ? `<path d="M-7 64V117M1 64V117M9 64V117" stroke="${l.ring}" stroke-width="4"/>` : `<rect x="5" y="63" width="7" height="54" fill="${dark}"/><rect x="-9" y="66" width="4" height="46" rx="2" fill="#fff" fill-opacity=".4"/>`;
  return `<g transform="translate(${x} ${y}) rotate(${tilt} 0 90)"><rect x="-13" y="62" width="26" height="56" rx="2" fill="${light}" ${line}/>${stripes}<rect x="-15" y="117" width="30" height="8" rx="3" fill="${dark}" ${line}/><path d="M-13 107H13" stroke="${l.ring}" stroke-width="5"/>${l.tip}</g>`;
};

const drawn = new Map<AmmoId, string>();

/** The picture of a kind of rounds, as the address of an image. */
export function cartridges(id: AmmoId): string {
  let url = drawn.get(id);
  if (url) return url;
  const l = LOOKS[id];
  const striped = id === 'popcorn';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 160 140">${round(l, 40, 8, -9, striped)}${round(l, 120, 8, 9, striped)}${round(l, 80, 6, 0, striped)}</svg>`;
  drawn.set(id, (url = `data:image/svg+xml,${encodeURIComponent(svg)}`));
  return url;
}
