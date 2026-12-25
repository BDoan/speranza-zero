import './ui/style.css';
import './ui/home.css';
import { Game } from './engine/game';
import { words } from './systems/faults';

const page = document.getElementById('loading')!;
const way = document.getElementById('way')!;
const note = document.getElementById('note')!;

/** Something is wrong that only loading the page again can mend. */
function stop(text: string, why = ''): void {
  page.classList.remove('gone');
  page.hidden = false;
  note.textContent = text;
  if (page.querySelector('button')) return;
  if (why) {
    const small = document.createElement('small');
    small.className = 'why';
    small.textContent = why;
    page.append(small);
  }
  const again = document.createElement('button');
  again.textContent = 'TRY AGAIN';
  again.addEventListener('click', () => location.reload());
  page.append(again);
}

async function begin(): Promise<void> {
  if (!document.createElement('canvas').getContext('webgl2')) return stop('This browser cannot draw the valley (WebGL 2 is missing).');
  const game = new Game(document.getElementById('game')!);
  // Phones take the picture memory away when it gets tight. The save is safe, so starting again is enough.
  game.stage.renderer.domElement.addEventListener('webglcontextlost', () => stop('The phone needed the memory for something else.'));
  if (import.meta.env.DEV) {
    Object.assign(window, { game });
    game.manual = new URLSearchParams(location.search).has('still');
  }
  const words = ['Greasing the cable', 'Checking the brakes', 'Waking the Wardens', 'Filling the lamps', 'Counting tokens', 'Closing the cabin door'];
  await game.load((k) => {
    way.style.transform = `scaleX(${Math.max(0.02, k).toFixed(3)})`;
    note.textContent = `${words[Math.min(words.length - 1, Math.floor(k * words.length))]} …`;
  });
  game.start();
  page.classList.add('gone');
  setTimeout(() => (page.hidden = true), 700);
}

begin().catch((e: unknown) => {
  console.error(e);
  stop('Loading stopped half way. Is the connection all right?', words(e).slice(0, 260));
});
