import { GAME } from '../../config/names';
import { LobbyView } from '../../engine/lobby';
import { press } from '../caps';
import { el, money } from '../dom';
import { keyList } from '../keyList';
import { button, choice } from '../parts';
import { ui } from '../scale';
import { controlRows, moreRows, tunePanel } from '../settings';
import { Desk, head, Page } from './desk';

type Part = 'controls' | 'more' | 'save' | 'about';

/** Controls, sound and picture, the saved game, and who made what. */
export class OptionsPage implements Page {
  private part: Part = 'controls';
  private tuning = false;

  constructor(private d: Desk) {}

  public enter(): void {
    this.tuning = false;
  }

  public view(): LobbyView {
    return 'valley';
  }

  public draw(): HTMLElement {
    const { a } = this.d;
    if (this.tuning) {
      const t = tunePanel(a, () => {
        this.tuning = false;
        a.click('back');
        this.d.step(-1);
      });
      t.classList.add('page', 'side', 'broad');
      return t;
    }
    const rows = { controls: () => this.controls(), more: () => [...moreRows(a), button('FULL SCREEN', () => a.fullscreen(), '', 'full')], save: () => this.save(), about: () => this.about() }[this.part]();
    return el(
      'section.page.side.broad.settings',
      {},
      head('SETTINGS'),
      choice<Part>([{ id: 'controls', label: 'CONTROLS' }, { id: 'more', label: 'SOUND & PICTURE' }, { id: 'save', label: 'SAVED GAME' }, { id: 'about', label: 'THANKS' }], () => this.part, (v) => {
        this.part = v;
        a.click();
        this.d.draw();
      }, '.tabs'),
      el('div.scroll.stack', {}, ...rows.filter((x): x is HTMLElement => x !== null))
    );
  }

  private controls(): HTMLElement[] {
    const { a } = this.d;
    const tune = button('TUNE HOW IT FEELS', () => {
      a.click();
      this.tuning = true;
      this.d.step(1);
    }, '', 'sliders');
    if (ui.device === 'mouse') return [...controlRows(a), tune, ...keyList((kind) => a.click(kind))];
    return [
      ...controlRows(a),
      ui.device === 'pad'
        ? null
        : el('div.pair', {}, button('MOVE BUTTONS', () => a.movePads(), '', 'hand'), button('BUTTONS AS BEFORE', () => {
            a.forgetPads();
            a.click('back');
            this.d.toast('The buttons are back in their places');
          })),
      tune
    ].filter((x) => x !== null);
  }

  private save(): (HTMLElement | null)[] {
    const { a } = this.d;
    const p = a.profile();
    const c = a.cloud();
    let sure = false;
    const wipe = button('START OVER', () => {
      if (!sure) {
        sure = true;
        wipe.querySelector('span')!.textContent = `${press().toUpperCase()} AGAIN: EVERYTHING IS DELETED`;
        return a.click('deny');
      }
      a.wipe();
    }, '.bad');
    const facts: [string, number][] = [
      ['Raids survived', p.raidsCompleted],
      ['Raids lost', p.raidsKia],
      ['Wardens destroyed', p.arcKills],
      ['Lifters met', p.rivalEncounters]
    ];
    return [
      el('p.hint', {}, 'Your progress is saved on this device by itself.'),
      el('p.hint', {}, c.off ? 'This test copy cannot reach the cloud save.' : c.name ? `Signed in as ${c.name}. A copy is kept in the cloud too.` : 'Sign in with Google to keep a copy in the cloud and to play on another device.'),
      c.text ? el('p.hint.warn', {}, c.text) : null,
      c.off ? null : c.name ? button('SIGN OUT', () => a.signOut()) : button(c.busy ? 'ONE MOMENT …' : 'SIGN IN WITH GOOGLE', () => a.signIn(), '.go', 'google'),
      el('div.record', {}, ...facts.flatMap(([k, v]) => [el('span', {}, k), el('b', {}, money(v))])),
      wipe
    ];
  }

  private about(): HTMLElement[] {
    return [
      el('p.hint', {}, `${GAME.short} is made for one phone and one player.`),
      el('p.hint', {}, 'People: MakeHuman (Data Collection AB, Joel Palmius, Jonas Hauquier), CC0. Movements: Universal Animation Library by Quaternius, CC0. Surfaces, furniture and sky: Poly Haven (Greg Zaal, Jarod Guest, James Ray Cock, Rico Cilliers and others) and ambientCG, CC0. Letters: Barlow by Jeremy Tribby and Archivo by Omnibus-Type, Open Font License. Icons: Phosphor Icons, MIT. Built with three.js, MIT.'),
      el('p.hint', {}, 'Machines, guns, buildings, the valley, sounds and music were made for this game.'),
      el('a.hint', { href: `${import.meta.env.BASE_URL}licences.txt`, target: '_blank', rel: 'noopener' }, 'All licences')
    ];
  }
}
