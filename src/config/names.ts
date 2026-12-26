/**
 * Every name the player can read, in one place. Ids inside the code, item ids and the keys of saved
 * games keep their old spelling so that saves from before still load.
 */
export const GAME = {
  title: 'LAST LIFT OUT',
  short: 'Last Lift Out',
  tagline: 'Go down. Take what you can. Catch the last lift.',
  /** People who go down into the valley, you and your rivals. */
  lifter: 'Lifter',
  lifters: 'Lifters',
  /** Home, up on the mountain. */
  town: 'Cresta',
  map: 'Stillwater Dam',
  hotel: 'Grand Hotel',
  /** Inside the dam. */
  hall: 'Machine Hall',
  machines: 'Wardens'
} as const;

export const WARDEN = {
  skitter: 'Skitter',
  shrike: 'Shrike',
  cinder: 'Cinder',
  wrecker: 'Wrecker',
  mauler: 'Mauler',
  bulwark: 'Bulwark'
} as const;

export const GUN_NAMES = {
  carbine74: 'RIDGE CARBINE',
  vesper9: 'VESPER-9 SMG',
  ferro308: 'LONGHAND .308',
  kestrel12: 'KNOCKER-12',
  twiceshy: 'TWICE SHY',
  bellringer: 'BELLRINGER',
  sawtooth: 'SAWTOOTH',
  cloudburst: 'CLOUDBURST',
  livewire: 'LIVE WIRE',
  millrace: 'MILLRACE',
  hush: 'HUSH',
  riveter: 'RIVETER',
  stoker: 'STOKER',
  breakwater: 'BREAKWATER',
  clerk9: 'CLERK 9',
  biscuit45: 'BISCUIT TIN',
  farmhand30: 'FARMHAND .30',
  gatecrash12: 'GATECRASHER',
  postman5: 'POSTMAN',
  porter60: 'PORTER',
  peashooter: 'PEA SHOOTER',
  lastword: 'LAST WORD',
  partypopper: 'PARTY POPPER',
  cryforhelp: 'CRY FOR HELP'
} as const;

/** Everybody who goes down into the valley. What they look like is written in `src/entities/look.ts`. */
export const LIFTERS = [
  'Mara', 'Ilse', 'Bruno', 'Tove', 'Osk', 'Ludo', 'Petra', 'Anselm', 'Rike', 'Joss', 'Nico', 'Hedda', 'Vik', 'Lenz', 'Sanna', 'Corin',
  'Amaya', 'Zuri', 'Noor', 'Yun', 'Greta', 'Oona', 'Dalia', 'Suri', 'Imani', 'Wanda', 'Mei', 'Carla', 'Signe', 'Tamsin', 'Ngozi', 'Runa',
  'Vesna', 'Otto', 'Kofi', 'Haru', 'Emil', 'Idris', 'Tadeo', 'Sven', 'Baptiste', 'Goran', 'Jin', 'Mato', 'Ulf', 'Casimir', 'Dario', 'Femi'
];
const order = LIFTERS.map((name) => ({ name, at: Math.random() }))
  .sort((a, b) => a.at - b.at)
  .map((x) => x.name);
let turn = 0;
/** A call name for a rival. Everybody has had a turn before the first one comes back. */
export const callName = (): string => order[turn++ % order.length];
/** Those who come next. */
export const nextNames = (n: number): string[] => Array.from({ length: n }, (_, i) => order[(turn + i) % order.length]);
/** Some cannot come yet. The next `n` for whom `can` says yes go first, and the others are right behind them. */
export function letPass(n: number, can: (name: string) => boolean): void {
  const line = nextNames(order.length);
  const first = line.filter(can).slice(0, n);
  order.splice(0, order.length, ...first, ...line.filter((x) => !first.includes(x)));
  turn = 0;
}
