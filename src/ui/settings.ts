import { faultsTold } from '../systems/faults';
import { Input } from '../controls/input';
import { Dial, options, saveOptions, saveTuning, T } from '../config/tuning';
import { el } from './dom';
import { keyList } from './keyList';
import { button, choice, fades, slider, toggle } from './parts';
import { ui } from './scale';

export interface SettingsActions {
  input: Input;
  /** Sound and picture follow at once. */
  apply(): void;
  movePads(): void;
  forgetPads(): void;
  click(kind?: string): void;
  /** Speed and changed numbers as text. */
  report(): string;
}

const pct = (v: number): string => `${Math.round(v * 100)} %`;

type Set = <K extends keyof typeof options>(k: K) => (v: (typeof options)[K]) => void;
const setter = (a: SettingsActions): Set => (k) => (v) => {
  options[k] = v;
  saveOptions();
  a.apply();
};

/** The switches that matter in a fight, for the pause screen and the settings page. */
export function controlRows(a: SettingsActions): HTMLElement[] {
  const set = setter(a);
  if (ui.device === 'mouse') return mouseRows(set);
  return [
    toggle('Auto-fire', () => options.autoFire, set('autoFire'), 'Shoots by itself while you aim at an enemy'),
    toggle('Auto-sprint', () => options.autoSprint, set('autoSprint'), 'Sprints when the stick is pushed all the way up'),
    slider('Look speed', () => T.look.v, (v) => {
      T.look.v = v;
      saveTuning();
    }, 0.3, 2.5, 0.05, pct),
    slider('Look speed while aiming', () => T.lookAim.v, (v) => {
      T.lookAim.v = v;
      saveTuning();
    }, 0.2, 1.2, 0.05, pct),
    slider('Aim help', () => T.assist.v, (v) => {
      T.assist.v = v;
      saveTuning();
    }, 0, 1.6, 0.05, pct)
  ];
}

/** The same for a mouse and a keyboard. */
function mouseRows(set: Set): HTMLElement[] {
  const HOLD = { id: 'hold', label: 'HOLD' } as const;
  const TAP = { id: 'tap', label: 'PRESS' } as const;
  const field = (label: string, ...kids: HTMLElement[]): HTMLElement => el('div.field', {}, el('span', {}, label), ...kids);
  return [
    slider('Mouse speed', () => options.mouse, set('mouse'), 0.1, 3, 0.05, pct),
    slider('Mouse speed while aiming', () => options.mouseAim, set('mouseAim'), 0.2, 2, 0.05, pct),
    slider('Aim help', () => options.mouseHelp, set('mouseHelp'), 0, 1, 0.05, pct),
    field('Aim', choice([HOLD, TAP], () => options.aimKey, set('aimKey'))),
    field('Sprint', choice([HOLD, TAP, { id: 'always', label: 'ALWAYS' }], () => options.sprintKey, set('sprintKey'))),
    field('Crouch', choice([HOLD, TAP], () => options.crouchKey, set('crouchKey'))),
    toggle('Up is down', () => options.mouseFlip, set('mouseFlip'), 'Push the mouse away to look down'),
    toggle('Full screen in raids', () => options.full, set('full'))
  ];
}

export function moreRows(a: SettingsActions): HTMLElement[] {
  const set = setter(a);
  // A copy on somebody else's page gets nothing from the tilt sensor.
  const thumbs = ui.device === 'touch';
  const tilt = import.meta.env.MODE === 'page' || !thumbs ? [] : [toggle('Aim by tilting', () => options.gyro, (v) => {
    set('gyro')(v);
    if (v) void a.input.allowTilt();
  }, 'Turn the phone to aim finely')];
  return [
    ...tilt,
    ...(thumbs ? [toggle('Left-handed', () => options.leftHanded, set('leftHanded'), 'Stick on the right, buttons on the left'), toggle('Vibration', () => options.haptics, set('haptics'))] : []),
    toggle('Calm camera', () => options.shakeOff, set('shakeOff'), 'No shaking, less kick'),
    slider('Sound', () => options.volume, set('volume'), 0, 1, 0.05, pct),
    slider('Music', () => options.music, set('music'), 0, 1, 0.05, pct),
    toggle('Wisecracks', () => options.quips, set('quips'), 'Your lifter has something to say about everything'),
    el('div.field', {}, el('span', {}, 'Picture'), choice([{ id: 'auto', label: 'AUTO' }, { id: 'low', label: 'LOW' }, { id: 'medium', label: 'MIDDLE' }, { id: 'high', label: 'HIGH' }], () => options.detail, set('detail'))),
    slider('Brightness', () => options.bright, set('bright'), 0.7, 1.6, 0.05, pct),
    ...(thumbs ? [toggle('120 pictures a second', () => options.fast, set('fast'), 'Smoother, but the phone gets warmer')] : []),
    toggle('Show speed numbers', () => options.speed, set('speed'), 'A small line at the top of the screen'),
    copyButton('COPY A SPEED REPORT', a)
  ];
}

/** Puts the report on the clipboard, to paste into a chat. Where that is refused, it shows the text to copy by hand. */
export function copyButton(label: string, a: Pick<SettingsActions, 'click' | 'report'>, cls = '', after?: (ok: boolean) => void): HTMLElement {
  const b = button(label, () => {
    a.click();
    const text = a.report();
    const done = (ok: boolean): void => {
      b.querySelector('span')!.textContent = ok ? 'COPIED' : 'COPY THE TEXT BELOW';
      setTimeout(() => (b.querySelector('span')!.textContent = label), ok ? 1600 : 4000);
      after?.(ok);
      if (ok) return faultsTold();
      const home = b.closest('footer') ?? b;
      home.parentElement?.querySelector('textarea.report')?.remove();
      const box = el('textarea.report', { readonly: '', rows: '6', 'aria-label': 'The report' }) as HTMLTextAreaElement;
      box.value = text;
      home.after(box);
      box.scrollIntoView({ block: 'nearest' });
      box.select();
    };
    const old = (): boolean => {
      const t = el('textarea', { style: 'position:fixed;opacity:0' }) as HTMLTextAreaElement;
      t.value = text;
      document.body.append(t);
      t.select();
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch {
        // Then the text goes on the screen.
      }
      t.remove();
      return ok;
    };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => done(true), () => done(old()));
    else done(old());
  }, cls, 'copy');
  return b;
}

/** The list of keys in the pause menu. */
export function keyPanel(a: SettingsActions, close: () => void): HTMLElement {
  return el(
    'section.panel.tune.keys',
    {},
    el('header', {}, el('i.mk'), el('h2', {}, 'KEYS'), button('', close, '.x', 'x')),
    el('p.note', {}, 'Click a key, then press the one you want instead.'),
    el('div.rows', {}, ...keyList((kind) => a.click(kind))),
    el('footer', {}, button('DONE', close, '.go'))
  );
}

/** Every number behind the feel of the game, on sliders. */
export function tunePanel(a: SettingsActions, close: () => void): HTMLElement {
  const dials = Object.values(T) as Dial[];
  const tabs = [...new Set(dials.map((d) => d.tab))];
  let tab = tabs[0];
  const body = el('div.rows');
  const count = el('small.count');
  const recount = (): void => {
    const n = dials.filter((d) => d.v !== d.start).length;
    count.textContent = n ? `${n} changed` : 'nothing changed yet';
  };
  const fill = (): void => {
    body.replaceChildren(
      ...dials
        .filter((d) => d.tab === tab)
        .map((d) =>
          slider(d.label, () => d.v, (v) => {
            d.v = v;
            saveTuning();
            recount();
          }, d.min, d.max, d.step, undefined, d.start)
        )
    );
    body.scrollTop = 0;
    if (body.isConnected) fades(body);
  };
  const copy = copyButton('COPY', a);
  const box = el(
    'section.panel.tune',
    {},
    el('header', {}, el('i.mk'), el('h2', {}, 'TUNE'), count, button('', close, '.x', 'x')),
    el('p.note', {}, 'Change how the game feels, then play on. COPY puts the changed numbers on the clipboard, to paste into our chat.'),
    choice(tabs.map((t) => ({ id: t, label: t.toUpperCase() })), () => tab, (t) => {
      tab = t;
      a.click();
      fill();
    }, '.tabs'),
    body,
    el('footer', {}, button('RESET ALL', () => {
      for (const d of dials) d.v = d.start;
      saveTuning();
      a.click('back');
      fill();
      recount();
    }), copy, button('DONE', close, '.go'))
  );
  fill();
  recount();
  return box;
}
