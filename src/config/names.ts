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
  millrace: 'MILLRACE'
} as const;

const FIRST = ['Mara', 'Ilse', 'Bruno', 'Tove', 'Osk', 'Ludo', 'Petra', 'Anselm', 'Rike', 'Joss', 'Nico', 'Hedda', 'Vik', 'Lenz', 'Sanna', 'Corin'];
let turn = Math.floor(Math.random() * FIRST.length);
/** A call name for a rival. */
export const callName = (): string => FIRST[turn++ % FIRST.length];
