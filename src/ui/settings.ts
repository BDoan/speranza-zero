import { Input } from '../controls/input';
import { Dial, options, saveOptions, saveTuning, T, tuningText } from '../config/tuning';
import { el } from './dom';
import { button, choice, slider, toggle } from './parts';

export interface SettingsActions {
  input: Input;
  /** Sound and picture follow at once. */
  apply(): void;
  movePads(): void;
  forgetPads(): void;
  click(kind?: string): void;
}

const pct = (v: number): string => `${Math.round(v * 100)} %`;

/** The switches that matter in a fight, for the pause screen and the settings page. */
export function controlRows(a: SettingsActions): HTMLElement[] {
  const set = <K extends keyof typeof options>(k: K) => (v: (typeof options)[K]): void => {
    options[k] = v;
    saveOptions();
    a.apply();
  };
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

export function moreRows(a: SettingsActions): HTMLElement[] {
  const set = <K extends keyof typeof options>(k: K) => (v: (typeof options)[K]): void => {
    options[k] = v;
    saveOptions();
    a.apply();
  };
  return [
    toggle('Aim by tilting', () => options.gyro, (v) => {
      set('gyro')(v);
      if (v) void a.input.allowTilt();
    }, 'Turn the phone to aim finely'),
    toggle('Left-handed', () => options.leftHanded, set('leftHanded'), 'Stick on the right, buttons on the left'),
    toggle('Vibration', () => options.haptics, set('haptics')),
    toggle('Calm camera', () => options.shakeOff, set('shakeOff'), 'No shaking, less kick'),
    slider('Sound', () => options.volume, set('volume'), 0, 1, 0.05, pct),
    slider('Music', () => options.music, set('music'), 0, 1, 0.05, pct),
    el('div.field', {}, el('span', {}, 'Picture'), choice([{ id: 'auto', label: 'AUTO' }, { id: 'low', label: 'LOW' }, { id: 'medium', label: 'MIDDLE' }, { id: 'high', label: 'HIGH' }], () => options.detail, set('detail')))
  ];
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
  };
  const copy = button('COPY', () => {
    const text = tuningText();
    a.click();
    const done = (ok: boolean): void => {
      copy.querySelector('span')!.textContent = ok ? 'COPIED' : 'COULD NOT COPY';
      setTimeout(() => (copy.querySelector('span')!.textContent = 'COPY'), 1600);
    };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => done(true), () => done(false));
    else done(false);
  }, '', 'copy');
  const box = el(
    'section.panel.tune',
    {},
    el('header', {}, el('h2', {}, 'TUNE'), count, button('', close, '.x', 'x')),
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
