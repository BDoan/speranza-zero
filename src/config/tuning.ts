/**
 * Every number that decides how the game feels, in one place. The pause menu shows them as sliders
 * (TUNE), so they can be set by feel on the phone; COPY gives the changed ones as text.
 */
export interface Dial {
  v: number;
  readonly start: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly tab: string;
  readonly label: string;
}

const dial = (v: number, min: number, max: number, step: number, tab: string, label: string): Dial => ({ v, start: v, min, max, step, tab, label });

export const T = {
  // Moving
  jog: dial(5.4, 3, 8, 0.1, 'Moving', 'Run speed'),
  sprint: dial(7.7, 5, 11, 0.1, 'Moving', 'Sprint speed'),
  crouch: dial(2.5, 1, 4, 0.1, 'Moving', 'Crouch speed'),
  aimWalk: dial(3.1, 1.5, 5, 0.1, 'Moving', 'Speed while aiming'),
  rollDist: dial(5.2, 3, 8, 0.2, 'Moving', 'Roll distance'),
  accel: dial(13, 5, 30, 1, 'Moving', 'Quickness of starts and stops'),
  // Camera
  camBack: dial(2.75, 1.8, 5, 0.05, 'Camera', 'Distance'),
  camSide: dial(0.62, 0.2, 1.1, 0.02, 'Camera', 'Over the shoulder'),
  camUp: dial(1.62, 1.2, 2.1, 0.02, 'Camera', 'Height'),
  fov: dial(64, 50, 85, 1, 'Camera', 'Width of view'),
  aimBack: dial(1.25, 0.8, 2.4, 0.05, 'Camera', 'Distance while aiming'),
  look: dial(1, 0.3, 2.5, 0.05, 'Camera', 'Look speed'),
  lookAim: dial(0.55, 0.2, 1.2, 0.05, 'Camera', 'Look speed while aiming'),
  // Guns
  recoil: dial(1, 0, 2.5, 0.05, 'Guns', 'Recoil'),
  shake: dial(1, 0, 2.5, 0.05, 'Guns', 'Camera shake'),
  damage: dial(1, 0.4, 3, 0.05, 'Guns', 'Your damage'),
  hitStop: dial(0.035, 0, 0.12, 0.005, 'Guns', 'Freeze on a kill (seconds)'),
  // Aim help
  assist: dial(1, 0, 1.6, 0.05, 'Aim help', 'Strength'),
  slow: dial(0.5, 0, 0.8, 0.05, 'Aim help', 'Slows down over a target'),
  pull: dial(1, 0, 2.5, 0.05, 'Aim help', 'Follows a target'),
  snap: dial(1, 0, 1.5, 0.05, 'Aim help', 'Turns to a target when you aim'),
  bend: dial(1.6, 0, 4, 0.1, 'Aim help', 'Bends bullets (degrees)'),
  // Enemies
  foeDamage: dial(1, 0.2, 2.5, 0.05, 'Enemies', 'Damage they do'),
  foeHealth: dial(1, 0.4, 2.5, 0.05, 'Enemies', 'Health'),
  foeAim: dial(1, 0.4, 2, 0.05, 'Enemies', 'How well they aim'),
  foeSight: dial(1, 0.4, 2, 0.05, 'Enemies', 'How far they see'),
  foeSpeed: dial(1, 0.6, 1.6, 0.05, 'Enemies', 'Speed'),
  foeCount: dial(1, 0.4, 2, 0.1, 'Enemies', 'How many (next raid)')
};

const KEY = 'sz_tuning_v1';

export function loadTuning(): void {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, number>;
    for (const [k, d] of Object.entries(T)) if (typeof saved[k] === 'number') d.v = Math.max(d.min, Math.min(d.max, saved[k]));
  } catch {
    // Nothing saved, or storage is closed: the built-in numbers stay.
  }
}

export function saveTuning(): void {
  try {
    const out: Record<string, number> = {};
    for (const [k, d] of Object.entries(T)) if (d.v !== d.start) out[k] = d.v;
    localStorage.setItem(KEY, JSON.stringify(out));
  } catch {
    // Storage is closed: the numbers last until the page is reloaded.
  }
}

/** The changed numbers as text to paste into a chat. */
export function tuningText(): string {
  const lines = Object.entries(T)
    .filter(([, d]) => d.v !== d.start)
    .map(([k, d]) => `${d.tab} / ${d.label}: ${d.start} -> ${+d.v.toFixed(3)} (${k})`);
  return lines.length ? `Last Lift Out, tuned by feel on the phone:\n${lines.join('\n')}` : 'Last Lift Out: nothing changed.';
}

/** Settings that are a matter of taste. */
export interface Options {
  autoFire: boolean;
  autoSprint: boolean;
  gyro: boolean;
  shakeOff: boolean;
  leftHanded: boolean;
  haptics: boolean;
  detail: 'auto' | 'low' | 'medium' | 'high';
  /** What AUTO found right for this phone the last time. */
  autoDetail: 'low' | 'medium' | 'high';
  /** Up to 120 pictures a second instead of 60. */
  fast: boolean;
  /** A line with speed numbers on the screen. */
  speed: boolean;
  volume: number;
  music: number;
  /** Of the picture, 1 as it is meant. More of it helps in daylight. */
  bright: number;
  /** The player's lifter comments on everything. */
  quips: boolean;
  /** For a mouse: its speed, its speed while aiming against that, and whether pushing it away looks down. */
  mouse: number;
  mouseAim: number;
  mouseFlip: boolean;
  /** How much near misses of a mouse are bent onto an enemy. Thumbs have 1 and a lot of other help. */
  mouseHelp: number;
  /** Keys that count while they are held down, or from one press to the next. */
  aimKey: 'hold' | 'tap';
  sprintKey: 'hold' | 'tap' | 'always';
  crouchKey: 'hold' | 'tap';
  /** The keys that were changed, a first and a second one for each thing they do. */
  keys: Record<string, (string | null)[]>;
  /** On a computer a raid fills the whole screen. */
  full: boolean;
}

export const options: Options = {
  autoFire: false,
  autoSprint: true,
  gyro: false,
  shakeOff: false,
  leftHanded: false,
  haptics: true,
  detail: 'auto',
  autoDetail: 'high',
  fast: false,
  speed: false,
  volume: 0.9,
  music: 0.6,
  bright: 1,
  quips: true,
  mouse: 1,
  mouseAim: 1,
  mouseFlip: false,
  mouseHelp: 0.3,
  aimKey: 'hold',
  sprintKey: 'hold',
  crouchKey: 'tap',
  keys: {},
  full: true
};

const OPT = 'sz_options_v1';

export function loadOptions(): void {
  try {
    Object.assign(options, JSON.parse(localStorage.getItem(OPT) ?? '{}'));
  } catch {
    // Built-in choices stay.
  }
}

export function saveOptions(): void {
  try {
    localStorage.setItem(OPT, JSON.stringify(options));
  } catch {
    // Lasts until the page is reloaded.
  }
}

/** A short buzz of the phone, where the browser allows it. */
export function buzz(pattern: number | number[]): void {
  if (!options.haptics) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Not on this device.
  }
}
