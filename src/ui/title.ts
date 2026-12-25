import { el } from './dom';
import { ui } from './scale';

const WAIT = ['Greasing the cable', 'Checking the brakes', 'Waking the Wardens', 'Filling the lamps', 'Counting tokens', 'Closing the cabin door'];

/**
 * The first picture, which is part of `index.html` so that it shows at once. The stripe of the logo is the loading
 * bar. When all is there the picture gives way to the moving valley behind it, and a tap lets the player in.
 */
export class Title {
  private root = document.getElementById('title')!;
  private note = document.getElementById('note')!;
  private stripes = [...this.root.querySelectorAll<SVGPathElement>('.s')];

  public progress(k: number): void {
    for (const s of this.stripes) s.style.strokeDashoffset = (1 - Math.max(0.02, Math.min(1, k))).toFixed(3);
    this.note.textContent = `${WAIT[Math.min(WAIT.length - 1, Math.floor(k * WAIT.length))]} …`;
  }

  public ready(open: () => void): void {
    this.progress(1);
    if (ui.device !== 'touch') this.root.querySelector('.tap')!.textContent = 'CLICK OR PRESS ANY KEY';
    this.root.dataset.state = 'ready';
    const go = (): void => {
      this.root.removeEventListener('click', go);
      window.removeEventListener('keydown', go);
      this.leave();
      open();
    };
    this.root.addEventListener('click', go);
    window.addEventListener('keydown', go);
  }

  /** The letters slide off, the stripe runs up its rope. */
  public leave(): void {
    this.root.dataset.state = 'leaving';
    setTimeout(() => (this.root.hidden = this.root.dataset.state === 'leaving'), 1100);
  }

  /** Something is wrong that only loading the page again can mend. */
  public broken(text: string, why = ''): void {
    this.root.hidden = false;
    this.root.dataset.state = 'broken';
    this.note.textContent = text;
    const foot = this.note.parentElement!;
    if (foot.querySelector('button')) return;
    if (why) foot.append(el('small.why', {}, why));
    foot.append(el('button', { click: () => location.reload() }, 'TRY AGAIN'));
  }
}
