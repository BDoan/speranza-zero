import { WeaponPlatformId } from '../types/game';

/** A gun there is only one of. */
export interface OwnGun {
  /** Whose it is, in small letters: this is what is saved. */
  id: string;
  gun: WeaponPlatformId;
  name: string;
}

/** Who carries what. What it looks like is written in `src/entities/wraps.ts`, under the same id. */
const LIST: [id: string, gun: WeaponPlatformId, name: string][] = [
  ['mara', 'carbine74', 'Unpaid Tab'],
  ['ilse', 'ferro308', 'Count to Three'],
  ['bruno', 'riveter', 'Call-Out Fee'],
  ['tove', 'millrace', 'Leg Day'],
  ['osk', 'vesper9', 'Wet Floor'],
  ['ludo', 'kestrel12', 'Holiday Snaps'],
  ['petra', 'carbine74', 'Last Stop'],
  ['anselm', 'ferro308', 'Déjà Vu'],
  ['rike', 'livewire', 'Power Chord'],
  ['joss', 'kestrel12', 'Plus One'],
  ['nico', 'vesper9', 'Going Viral'],
  ['hedda', 'stoker', 'Slow Cooker'],
  ['vik', 'carbine74', 'Family Ties'],
  ['lenz', 'hush', 'Do Not Disturb'],
  ['sanna', 'carbine74', 'Rough Landing'],
  ['corin', 'sawtooth', 'Timber!'],
  ['amaya', 'ferro308', 'Inner Peace'],
  ['zuri', 'carbine74', 'Bass Drop'],
  ['noor', 'breakwater', 'Wrong Turn'],
  ['yun', 'vesper9', 'House Rules'],
  ['greta', 'livewire', 'Second Chance'],
  ['oona', 'carbine74', 'Participation Trophy'],
  ['dalia', 'vesper9', 'Makeover'],
  ['suri', 'ferro308', 'Nobody Here'],
  ['imani', 'carbine74', 'The Whole Squad'],
  ['wanda', 'twiceshy', 'Rent Is Due'],
  ['mei', 'kestrel12', 'Express Delivery'],
  ['carla', 'bellringer', 'Word of Mouth'],
  ['signe', 'riveter', 'Final Notice'],
  ['tamsin', 'twiceshy', 'Hold My Soup'],
  ['ngozi', 'kestrel12', 'Contempt of Court'],
  ['runa', 'carbine74', 'Heat Wave'],
  ['vesna', 'ferro308', 'Exhibit A'],
  ['otto', 'millrace', 'Long Story'],
  ['kofi', 'vesper9', 'Personal Best'],
  ['haru', 'carbine74', 'Dripping Tap'],
  ['emil', 'kestrel12', 'From One to Ten'],
  ['idris', 'ferro308', 'Cliffhanger'],
  ['tadeo', 'kestrel12', 'Zero Stars'],
  ['sven', 'stoker', 'Bug Spray'],
  ['baptiste', 'vesper9', 'Buy One, Get One'],
  ['goran', 'sawtooth', 'Mmmf'],
  ['jin', 'vesper9', 'Lag'],
  ['mato', 'hush', 'Five More Minutes'],
  ['ulf', 'ferro308', 'Small Business'],
  ['casimir', 'ferro308', 'Monologue'],
  ['dario', 'cloudburst', 'Surprise Party'],
  ['femi', 'breakwater', 'Big Head'],
  ['concierge', 'bellringer', 'Late Checkout'],
  ['bellhop', 'vesper9', 'Excess Baggage']
];

export const OWN_GUNS: Record<string, OwnGun> = Object.fromEntries(LIST.map(([id, gun, name]) => [id, { id, gun, name }]));

/** The gun of the one who is called this: "Mara", "The Concierge". */
export const ownGun = (name: string): OwnGun | undefined => OWN_GUNS[name.replace(/^the /i, '').toLowerCase()];
