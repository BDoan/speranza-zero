import { Act, actOf, bind, KEY_LIST, keysChanged, keysOf, learn, resetKeys } from '../controls/keys';
import { cap } from './caps';
import { el } from './dom';
import { button } from './parts';

/** Keys that belong to the browser or to the system. */
const TAKEN = /^(F5|F1[12]|Meta|OS|ContextMenu|PrintScreen|Fn)/;

const hush = (e: Event): void => {
  e.preventDefault();
  e.stopImmediatePropagation();
};

/** Waits for the next key or button of the mouse. Esc, or a click beside `at`, leaves things as they are. */
function next(at: HTMLElement, then: (code: string | null) => void): void {
  const end = (code: string | null): void => {
    window.removeEventListener('keydown', key, true);
    window.removeEventListener('mousedown', down, true);
    then(code);
  };
  const key = (e: KeyboardEvent): void => {
    if (!at.isConnected) return end(null);
    hush(e);
    if (e.repeat || !e.code || TAKEN.test(e.code)) return;
    learn(e);
    // Letting go of the space bar would click the button that has the focus.
    window.addEventListener('keyup', hush, { capture: true, once: true });
    end(e.code === 'Escape' ? null : e.code);
  };
  const down = (e: MouseEvent): void => {
    if (!at.isConnected || (e.button === 0 && !at.contains(e.target as Node))) return end(null);
    hush(e);
    // The end of this press must not click anything, nor leave the page.
    const rest = ['mouseup', 'click', 'auxclick', 'contextmenu'];
    const still = (r: Event): void => {
      hush(r);
      if (r.type === 'mouseup') setTimeout(() => rest.forEach((k) => window.removeEventListener(k, still, true)), 60);
    };
    for (const k of rest) window.addEventListener(k, still, true);
    end(`Mouse${e.button}`);
  };
  window.addEventListener('keydown', key, true);
  window.addEventListener('mousedown', down, true);
}

/** Every key, each with a click away another one. */
export function keyList(click: (kind?: string) => void): HTMLElement[] {
  const again: (() => void)[] = [];
  /** Draws all keys again and lets those that are new light up. */
  const draw = (news: Act[] = []): void => {
    again.forEach((f) => f());
    for (const act of news) lines.get(act)?.classList.add('new');
    back.hidden = !keysChanged();
  };
  const lines = new Map<Act, HTMLElement>();
  const slot = (act: Act, n: number, name: string): HTMLElement => {
    const b = el('button.slot-key', { 'data-act': act, 'data-n': n });
    again.push(() => {
      const code = keysOf(act)[n];
      b.classList.remove('wait');
      b.innerHTML = code ? cap(code) : '';
      b.setAttribute('aria-label', `${name}: ${code ? 'change this key' : 'give it another key'}`);
    });
    b.addEventListener('click', () => {
      click();
      b.classList.add('wait');
      b.textContent = 'PRESS A KEY';
      next(b, (code) => {
        if (!code) return draw();
        // A key that did something else goes there with the old one.
        const other = actOf(code);
        click(bind(act, n, code) ? 'deny' : 'ui');
        draw(other && other !== act ? [act, other] : [act]);
      });
    });
    return b;
  };
  const back = button('KEYS AS BEFORE', () => {
    click('back');
    resetKeys();
    draw();
  });
  const rows = KEY_LIST.flatMap(([title, acts]) => [
    el('h3', {}, title),
    ...acts.map(([act, name]) => {
      const e = el('div.key-line', {}, el('span', {}, name), slot(act, 0, name), slot(act, 1, name));
      lines.set(act, e);
      again.push(() => {
        e.classList.remove('new');
        e.classList.toggle('none', keysOf(act).every((k) => !k));
      });
      return e;
    })
  ]);
  draw();
  return [...rows, back];
}
